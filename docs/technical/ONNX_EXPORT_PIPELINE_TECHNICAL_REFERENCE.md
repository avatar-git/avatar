# ONNX Export Pipeline — Technical Reference

**Classification:** Internal Technical Document
**Audience:** ML Engineers, Platform Architects, Production Teams, Legal/Compliance
**Scope:** Complete specification of the model export pipeline, its downstream MetaHuman integration constraints, capture requirements, licensing governance, and production readiness criteria.

---

## 1. System Overview

The ONNX Export Pipeline is an artifact production system — not a one-off notebook task. It transforms 23 research-grade ML models (17GB of heterogeneous PyTorch, TensorFlow, and pre-built ONNX weights) into a controlled set of versioned, validated inference artifacts suitable for two distinct runtime targets:

1. **Browser runtime** (WebGPU / WASM via ONNX Runtime Web): ≤250MB total, latency-sensitive, runs on consumer hardware
2. **Server runtime** (CUDA / CPU via ONNX Runtime Node): multi-GB acceptable, GPU-accelerated, runs on T4/A100

The pipeline runs on a Google Colab T4 GPU instance as its build environment. It is NOT the production runtime — it is the CI/CD equivalent for ML model artifacts.

**Critical scope note:** This export pipeline produces ONNX and binary artifacts for browser/server inference, but these artifacts are only one stage in a broader identity-to-avatar pipeline. Downstream MetaHuman workflows impose additional constraints on capture quality, facial-region fidelity, and topology semantics — especially for template-mesh conform and animation solving. Sections 12-21 specify these downstream requirements.

### System Boundaries

| Boundary | Upstream | This Pipeline | Downstream |
|----------|----------|---------------|------------|
| **Input** | PyTorch/TF checkpoints + FLAME pkl | Export + validate + package | — |
| **Output** | — | Versioned ONNX + binary artifacts on R2 | Browser runtime, Server runtime, Mistral QA |
| **Consumers** | — | — | Browser ML worker, Server identity-fusion, Unreal conform |
| **Non-goals** | — | Does NOT run inference in production. Does NOT perform MetaHuman conform. Does NOT capture photos. | — |

### Failure Ownership

| Failure Domain | Owner |
|----------------|-------|
| Export fails (dependency, OOM, ONNX error) | ML Engineering |
| Artifact missing at runtime | Platform Engineering (manifest validation) |
| Inference produces bad geometry | ML Engineering (parity test gap) |
| MetaHuman conform rejects mesh | Pipeline + Unreal Integration (topology mismatch) |
| Identity not preserved post-conform | QA Engineering (likeness validation) |

### Architecture

```
vendor/weights/ (17GB PyTorch/TF/ONNX)
    ↓
[Export Notebook: 34 cells, 16 code, 18 markdown]
    ↓
models/onnx_export/ (validated ONNX + FLAME binaries)
    ↓
[R2 Upload: browser/ + server/ prefixes]
    ↓
Runtime: Browser (WebGPU/WASM) | Server (CUDA/CPU)
```

### Gold Standard Export Architecture (v2)

The export pipeline has been refactored from a monolithic notebook into a modular Python package:

```
scripts/export/
├── config.py                # ExportConfig dataclass + profile loader
├── registry.py              # 21-model registry with profiles + license metadata
├── manifest.py              # Artifact manifest with SHA256 + lineage
├── validation.py            # 5-layer validation stack
├── upload.py                # Versioned R2 upload + promotion
├── requirements-export.txt  # Pinned dependencies (no drift)
├── utils/
│   ├── model_loading.py     # safe_load_state_dict (replaces all blind strict=False)
│   ├── hashes.py            # SHA256 file hashing
│   └── env.py               # Environment snapshot capture
├── exporters/
│   ├── base.py              # BaseExporter ABC with standard validate_onnx()
│   ├── deca_coarse.py       # Exact ResnetEncoder from vendor/DECA
│   ├── deca_detail.py       # Split: E_detail encoder + D_detail decoder
│   ├── smirk.py             # Exact vendor/smirk/src/smirk_encoder.py
│   ├── mica.py              # Exact MappingNetwork from vendor/MICA
│   ├── emoca.py             # Introspected ResnetEncoder from checkpoint
│   ├── arcface.py           # Copy pre-built ONNX
│   ├── audio2face.py        # Copy pre-built ONNX
│   └── [8 more exporters]
└── golden_inputs/           # Curated test images for semantic validation
```

**Key improvements over v1 notebook:**
- **No blind `strict=False`** — all loads use `safe_load_state_dict()` with coverage logging
- **Exact vendor architectures** — SMIRK, MICA, EMOCA use actual vendor code, not approximations
- **Profile-driven** — `browser_min` (7 models) / `server_core` (14 models) / `full_release` (21 models)
- **5-layer validation** — graph check → load coverage → numerical parity → semantic → downstream
- **Manifest with SHA256** — every artifact hashed, versioned, rollback-safe
- **No floating git clones** — all vendor code already local

---

## 2. Execution Environment

### Hardware

**Primary (local):** Apple M4 (10-core GPU, 16GB unified RAM, MPS backend)
- PyTorch MPS for model loading; ONNX export runs on CPU (tracing)
- All 20/21 models export successfully (VOCA TF1 excluded)
- Run: `./scripts/export/run_local.sh --profile full_release`

**Alternative (cloud):** NVIDIA Tesla T4 (16GB VRAM, Google Colab)
- **RAM:** 12.7GB system (Colab free tier)
- **Disk:** ~100GB ephemeral (Colab scratch)

### Software Stack

| Package | Version | Purpose |
|---------|---------|---------|
| `torch` | ≥2.0 | PyTorch model loading + ONNX export |
| `torchvision` | ≥0.15 | Image transforms, pretrained backbones |
| `onnx` | ≥1.14 | ONNX graph representation + checker |
| `onnxruntime` | ≥1.16 | CPU inference for parity validation |
| `numpy` | ≥1.24 | Tensor manipulation |
| `scipy` | ≥1.10 | Sparse matrix operations (BFM→FLAME) |
| `ibug.face_detection` | latest | Face detection wrapper |
| `ibug.face_reconstruction` | latest | DECA coarse predictor (MIT ibug reimplementation) |
| `gfpgan` | ≥1.3 | GFPGAN face restoration model |
| `basicsr` | ≥1.4 | Super-resolution framework (Real-ESRGAN) |
| `facexlib` | ≥0.3 | Face utility library |
| `realesrgan` | ≥0.3 | Real-ESRGAN inference |
| `huggingface_hub` | ≥0.19 | HuggingFace model download |
| `boto3` | ≥1.28 | Cloudflare R2 upload (S3-compatible) |
| `pyyaml` | ≥6.0 | EMOCA config parsing |
| `chumpy` | ≥0.70 | FLAME pickle deserialization (legacy NumPy arrays) |
| `insightface` | ≥0.7 | InsightFace model zoo (ArcFace) |
| `timm` | ≥0.9 | PyTorch Image Models (SMIRK backbones) |
| `tf2onnx` | ≥1.14 | TensorFlow→ONNX conversion (VOCA) |
| `tensorflow` | ≥2.13 | VOCA TF1-compat checkpoint loading |
| `gdown` | ≥4.7 | Google Drive file download |

### Feature Flags (26 total)

The notebook gates every export with a boolean flag, allowing selective re-export:

```python
ENABLE_DECA = True
ENABLE_DECA_DETAIL = True
ENABLE_3DDFA = True
ENABLE_FACE_SEG = True
ENABLE_SMIRK = True
ENABLE_INSIGHTFACE = True
ENABLE_MICA = True
ENABLE_GFPGAN = True
ENABLE_ESRGAN = True
ENABLE_VOCA = True
ENABLE_AUDIO2FACE = True
ENABLE_EMOCA = True
ENABLE_FLAME_DATA = True
ENABLE_FLAME_CONVERTER = True
ENABLE_BFM2FLAME = True
# ... and 11 more for experimental models
```

### Dependency Pinning (Gold Standard)

All dependencies are pinned in `scripts/export/requirements-export.txt`:
```
torch==2.3.1
torchvision==0.18.1
onnx==1.16.1
onnxruntime==1.18.0
numpy==1.26.4
scipy==1.12.0
timm==1.0.7
...
```

The notebook is now a thin widget UI over the `scripts/export/` module — it does not contain export logic itself.

### Safe State Dict Loading

All 10 instances of blind `strict=False` have been replaced with `safe_load_state_dict()`:

```python
from scripts.export.utils.model_loading import safe_load_state_dict

report = safe_load_state_dict(model, state_dict, name="deca_coarse", min_coverage=0.98)
# Raises RuntimeError if coverage < 98%
# Logs: matched/missing/unexpected key counts
```

---

## 3. Weight Sources and Provenance

All source weights reside at `vendor/weights/` (17GB total, 23 model directories).

### Weight Acquisition Strategy

| Method | Models | Reliability |
|--------|--------|-------------|
| **Direct URL (curl/wget)** | BiSeNet (HuggingFace), GFPGAN (GitHub), Real-ESRGAN (GitHub), EMOCA (MPI), InsightFace (GitHub), INFERNO (MPI) | High — public URLs, no auth |
| **gdown (Google Drive)** | DECA, SMIRK, ReStyle, SPECTRE, FaceFormer, SplattingAvatar | Medium — Google Drive rate limits |
| **huggingface_hub** | Audio2Face-3D (NVIDIA), BiSeNet (alt) | High — authenticated HF API |
| **Pre-existing in repo** | 3DDFA_V2, VOCA | Symlinked from vendor repos |
| **N/A (no standalone weights)** | SPARK, Metrical-tracker | Framework-only, use other models at runtime |

### Weight Integrity

Each model in `models/onnx_export/manifest.json` carries:
- Filename
- ONNX opset version
- Input/output tensor shapes and names
- Source checkpoint path
- Export script reference
- Status (exported / pending_export)

Runtime validation (`validateModelManifest()` in `onnx-server.ts`) checks file existence and reports missing models at startup.

---

## 4. Model-by-Model Technical Specification

### 4.1 DECA Coarse Encoder [BROWSER]

**Cell 4 — 236-Dimensional FLAME Parameter Regression**

| Property | Value |
|----------|-------|
| **Architecture** | MobileNetV2 backbone → FC head → 236 dims |
| **Training Data** | VGGFace2, BUPT-Balancedface, FLAME-fitted 2D-to-3D |
| **License** | MIT (ibug reimplementation) |
| **Source Weights** | `vendor/weights/deca/FLAME/flame_mbv2_coarse.pth` (12MB) |
| **Input** | `image`: Float32 (1, 3, 224, 224), normalized [0,1] → ImageNet mean/std |
| **Output** | `params`: Float32 (1, 236) |
| **ONNX Opset** | 17 |
| **Quantization** | FP32 (10MB) + optional FP16 (5MB) |
| **Validation** | `onnx.checker.check_model()` + max diff < 1e-4 vs PyTorch |

**Output Decomposition (236 dimensions):**

| Dims | Count | Meaning |
|------|-------|---------|
| 0–99 | 100 | Shape PCA coefficients (identity geometry) |
| 100–149 | 50 | Texture PCA coefficients (albedo appearance) |
| 150–199 | 50 | Expression PCA coefficients (facial expression) |
| 200–205 | 6 | Pose (3 global rotation + 3 jaw) |
| 206–208 | 3 | Camera (scale, tx, ty) — orthographic projection |
| 209–235 | 27 | Spherical harmonics lighting (9 × 3 RGB) |

The DECA encoder is the primary entry point for the reconstruction pipeline. A single 224×224 face crop yields enough parameters to reconstruct a complete 3D FLAME head mesh.

**Neural Architecture Detail:**

MobileNetV2 (Sandler et al., 2018) consists of inverted residual blocks with linear bottlenecks. The ibug reimplementation replaces the ImageNet classification head with a linear regressor: `features → AdaptiveAvgPool2d(1) → Flatten → Linear(1280, 236)`.

The coarse encoder operates in a single forward pass — no iterative refinement. This makes it suitable for real-time browser inference at ~100ms on WebGPU.

**Alternative:** ResNet50 backbone (`flame_res50_coarse.pth`, 99MB) provides higher reconstruction quality at ~200ms latency. The ResNet50 variant is classified as SERVER-only due to its 10× larger file size.

---

### 4.2 DECA Detail Decoder [SERVER]

**Cell 6 — UV Displacement Map Generation**

| Property | Value |
|----------|-------|
| **Architecture** | StyleGAN2-based generator (D_detail) |
| **Training Data** | FLAME-fitted face pairs with detail supervision |
| **License** | MIT (research, via ibug) |
| **Source Weights** | `vendor/weights/deca/deca_model.tar` (414MB, contains E_flame + E_detail + D_detail) |
| **Input** | `detail_code`: Float32 (1, 181) — 128 detail latent + 50 exp + 3 jaw = 181 |
| **Output** | `displacement`: Float32 (1, 1, 256, 256) |
| **ONNX Opset** | 17 |
| **Size** | ~5MB (decoder only) |

**Architecture Detail:**

The detail decoder (D_detail) is a truncated StyleGAN2 generator that converts a 128-dimensional detail latent code into a 256×256 single-channel UV-space displacement map. This map encodes micro-geometry: wrinkles, pores, and skin texture cues that are too fine for the coarse parametric model.

The input detail code comes from a separate detail encoder (E_detail, ResNet50-based) that processes the same 224×224 face crop. In the export pipeline, only D_detail is exported — E_detail's output is embedded in the DECA params.

The displacement map is applied in UV space to the FLAME mesh surface normal direction, adding ~0.1-2mm of surface detail that significantly improves photorealism under close-up viewing conditions.

**Architecture Fidelity (Gold Standard Fix):**
The v1 notebook titled "Detail Decoder" but actually exported E_detail (the encoder). The Gold Standard splits into two separate artifacts:
- `deca_detail_encoder.onnx` — ResNet50 → 128-dim detail code (E_detail)
- `deca_detail_decoder.onnx` — StyleGAN2 generator → 256×256 displacement (D_detail)

---

### 4.3 3DDFA_V2 [BROWSER]

**Cell 8 — Fast Dense Face Alignment**

| Property | Value |
|----------|-------|
| **Architecture** | MobileNetV1 backbone → FC head → 62 BFM dims |
| **Training Data** | 300W-LP, AFLW2000 |
| **License** | MIT |
| **Source Weights** | `vendor/weights/3ddfa/mb1_120x120.pth` (5MB, symlink) |
| **Input** | `input`: Float32 (1, 3, 120, 120), normalized |
| **Output** | `output`: Float32 (1, 62) |
| **ONNX Opset** | 17 |
| **Quantization** | FP32 (12MB) + INT8 (3.2MB) |

**Output Decomposition (62 dims):**

| Dims | Count | Meaning |
|------|-------|---------|
| 0–39 | 40 | BFM shape coefficients |
| 40–49 | 10 | BFM expression coefficients |
| 50–61 | 12 | Pose (rotation + translation) |

3DDFA_V2 (Guo et al., 2020) uses the Basel Face Model (BFM) rather than FLAME. Its output requires conversion via a learned BFM→FLAME mapping matrix (Cell 10) to be compatible with the rest of the pipeline. Despite this indirection, 3DDFA_V2 is the fastest face alignment model in the stack (<50ms on WebGPU) and serves as the browser-side alignment backbone.

**INT8 Quantization:**

The notebook applies dynamic INT8 quantization via `onnxruntime.quantization.quantize_dynamic()`, reducing the model from 12MB to 3.2MB with <1% accuracy loss on standard benchmarks. This is the lightest model in the browser budget.

---

### 4.4 BFM→FLAME Vertex Correspondence [BROWSER]

**Cell 10 — Cross-Morphable-Model Bridge**

| Property | Value |
|----------|-------|
| **Type** | Vertex correspondence index array (not a neural network) |
| **Source** | `vendor/BFM_to_FLAME/data/BFM_to_FLAME_corr.npz` |
| **Shape** | (2084,) float32 — vertex index mapping from BFM to FLAME topology |
| **Size** | ~8KB binary |
| **License** | MIT |

This cell exports a precomputed vertex correspondence array that maps BFM mesh vertices to their nearest FLAME mesh vertices. Values are floating-point vertex indices (range 16–5010) into the FLAME 5023-vertex mesh.

The correspondence is used at runtime to transfer 3DDFA_V2's BFM-space dense alignment onto FLAME topology, enabling the browser pipeline to use 3DDFA (fast, BFM-based) while the rest of the pipeline operates in FLAME space.

The mapping is stored as a dense `.bin` file with accompanying `_meta.json`. At ~8KB, it has negligible impact on the browser budget.

---

### 4.5 BiSeNet Face Segmentation [BROWSER]

**Cell 12 — 19-Class Semantic Segmentation**

| Property | Value |
|----------|-------|
| **Architecture** | BiSeNet (Bilateral Segmentation Network) |
| **Training Data** | CelebAMask-HQ (30K face images, 19 classes) |
| **License** | MIT |
| **Source Weights** | `vendor/weights/bisenet/79999_iter.pth` (51MB) |
| **Download** | `https://huggingface.co/vivym/face-parsing-bisenet/resolve/main/79999_iter.pth` |
| **Input** | `input`: Float32 (1, 3, 512, 512), normalized |
| **Output** | `output`: Float32 (1, 19, 512, 512) — per-pixel class logits |
| **ONNX Opset** | 11 (lower for shape-dependent `F.interpolate` compatibility with PyTorch 2.8 ONNX tracer) |
| **Size** | ~51MB ONNX (FP32), ~25MB (FP16) |

**Segmentation Classes (19):**

| ID | Region | Pipeline Use |
|----|--------|-------------|
| 0 | Background | Excluded from texture projection |
| 1 | Skin | Primary texture region |
| 2 | Left eyebrow | Landmark anchoring |
| 3 | Right eyebrow | Landmark anchoring |
| 4 | Left eye | Texture masking (occluder detection) |
| 5 | Right eye | Texture masking |
| 6 | Glasses | Occluder — excluded from projection |
| 7 | Left ear | Side coverage indicator |
| 8 | Right ear | Side coverage indicator |
| 9 | Earring | Occluder |
| 10 | Nose | Core facial region |
| 11 | Inner mouth | Core facial region |
| 12 | Upper lip | Expression region |
| 13 | Lower lip | Expression region |
| 14 | Neck | Boundary region |
| 15 | Necklace | Occluder |
| 16 | Cloth | Excluded |
| 17 | Hair | Excluded from face projection |
| 18 | Hat | Occluder |

BiSeNet's segmentation mask is used during texture projection to exclude non-skin regions (hair, glasses, clothing) from the UV albedo, preventing artifact bleeding into the face texture.

---

### 4.6 SMIRK Expression Encoders ×3 [SERVER]

**Cell 14 — Disentangled Facial Parameter Estimation**

| Property | Value |
|----------|-------|
| **Architecture** | 3× MobileNetV3 (timm backbones) |
| **Training Data** | FLAME-fitted in-the-wild video sequences |
| **License** | MIT |
| **Source Weights** | `vendor/weights/smirk/SMIRK_em1.pt` (145MB) |
| **ONNX Opset** | 17 |

SMIRK (Retsinas et al., 2024) provides three parallel lightweight encoders, each specialized for a different facial parameter domain:

**Encoder 1: Pose**
- Backbone: `tf_mobilenetv3_small_minimal_100` (576 features)
- Output: 6 dims (3 rotation + 3 camera)
- Size: ~2MB ONNX

**Encoder 2: Shape**
- Backbone: `tf_mobilenetv3_large_minimal_100` (1280 features)
- Output: 300 dims (FLAME shape — higher resolution than DECA's 100)
- Size: ~6MB ONNX

**Encoder 3: Expression**
- Backbone: `tf_mobilenetv3_large_minimal_100` (1280 features)
- Output: 55 dims (50 expression + 2 eyelid + 3 jaw)
- Size: ~6MB ONNX

The disentangled architecture prevents expression leakage into shape estimation, producing more stable identity across expressions — critical for multi-view fusion where input photos may have varying expressions.

**Architecture Fidelity (Gold Standard Fix):**
The v1 notebook incorrectly used `timm.create_model('mobilenetv2_120d')`. The Gold Standard exporter imports directly from `vendor/smirk/src/smirk_encoder.py` to use the exact backbones:
- Pose: `tf_mobilenetv3_small_minimal_100`
- Shape: `tf_mobilenetv3_large_minimal_100`
- Expression: `tf_mobilenetv3_large_minimal_100`

---

### 4.7 InsightFace ArcFace [BROWSER — Pre-built ONNX]

**Cell 16 — 512-Dimensional Identity Embedding**

| Property | Value |
|----------|-------|
| **Architecture** | ResNet50 with ArcFace margin loss |
| **Training Data** | Glint360K (360K identities, 17M images) |
| **License** | Apache 2.0 |
| **Source** | `vendor/weights/insightface/w600k_r50.onnx` (167MB) |
| **Input** | `input`: Float32 (1, 3, 112, 112), normalized [-1, 1] |
| **Output** | `output`: Float32 (1, 512), L2-normalized |
| **ONNX Opset** | 11 (pre-built by InsightFace team) |

ArcFace (Deng et al., 2019) is the identity verification backbone. It produces a 512-dimensional embedding where cosine similarity directly measures facial identity similarity:

- **Same person:** cosine > 0.5 (typically 0.7-0.95)
- **Different person:** cosine < 0.3

In the pipeline, ArcFace serves three critical roles:

1. **Cross-view identity consistency** — verify all captured photos are the same person
2. **Reconstruction quality** — compare input photos to reconstructed render
3. **Post-conform validation** — measure identity preservation through MetaHuman conform

This model is the single largest browser-side asset at 167MB. It is loaded only in Tier A (high-end devices) and is the last model in the progressive loading sequence.

---

### 4.8 MICA MappingNetwork [SERVER]

**Cell 18 — Metric Identity Shape Estimation**

| Property | Value |
|----------|-------|
| **Architecture** | MLP: Linear(512→300) → [LeakyReLU(0.2) → Linear(300→300)]×2 → output×0.25 |
| **Training Data** | FLAME-fitted 3D scans + ArcFace supervision |
| **License** | MPI Non-Commercial (research) |
| **Source Weights** | `vendor/weights/mica/archive/data.pkl` (482MB sharded) |
| **Input** | `arcface_embedding`: Float32 (1, 512) |
| **Output** | `shape_params`: Float32 (1, 300) |
| **ONNX Opset** | 17 |
| **Size** | ~1MB ONNX (MappingNetwork only) |

MICA (Zielonka et al., 2022) is the most important model for identity preservation. Unlike DECA (which reconstructs appearance), MICA reconstructs metrically accurate facial geometry:

```
Photo → ArcFace (512-dim identity) → MICA MappingNetwork → 300-dim FLAME shape
```

The 300-dimensional output provides 3× the shape resolution of DECA's 100-dim shape, capturing subtler craniofacial features: orbital rim depth, philtrum width, alar cartilage shape, and mandibular angle.

The MappingNetwork is a small MLP (~1MB). The heavy ArcFace encoder (167MB) is shared with the identity verification pipeline. The export script at `scripts/export_mica_to_onnx.py` (192 lines) extracts the `flameModel.regressor.*` keys from the sharded PyTorch checkpoint and wraps them in a standalone `torch.nn.Module` for ONNX export.

**Architecture Fidelity (Gold Standard Fix):**
The v1 notebook reconstructed MappingNetwork by substring-matching checkpoint keys. The Gold Standard exporter uses the exact architecture from `vendor/MICA/models/generator.py`: `z_dim=512, map_hidden_dim=300, map_output_dim=300, hidden=2`.

---

### 4.9 GFPGAN v1.4 [SERVER]

**Cell 20 — Face Restoration GAN**

| Property | Value |
|----------|-------|
| **Architecture** | StyleGAN2 generator with Spatial Feature Transform (SFT) |
| **Training Data** | FFHQ (70K high-quality face images) |
| **License** | Apache 2.0 |
| **Source Weights** | `vendor/weights/gfpgan/GFPGANv1.4.pth` (336MB) |
| **Input** | `input`: Float32 (1, 3, 512, 512), normalized [-1, 1] |
| **Output** | `output`: Float32 (1, 3, 512, 512), restored face |
| **Size** | ~50MB ONNX (after operator simplification) |

GFPGAN (Wang et al., 2021) is an optional preprocessing step that restores degraded face photos before reconstruction. It handles:

- Blur and defocus
- JPEG compression artifacts
- Low resolution (upscaled inputs)
- Partial occlusion recovery

The clean architecture variant (`gfpganv1_clean_arch.py`) removes custom CUDA operators, making ONNX export feasible. The export uses the facefusion ONNX variant from HuggingFace when available, with fallback to manual PyTorch export.

---

### 4.10 VOCA Speech Animation [SERVER]

**Cell 22 — Audio-Driven Facial Vertex Displacement**

| Property | Value |
|----------|-------|
| **Architecture** | TensorFlow 1.x encoder-decoder (SpeechEncoder → ExpressionLayer) |
| **Training Data** | VOCASET (12 subjects × 40 sentences, synchronized 4D scans + audio) |
| **License** | MIT |
| **Source Weights** | `vendor/weights/voca/gstep_52280.model.*` (TF checkpoint) |
| **Input** | `audio_features`: Float32 (1, T, 128, 1) — DeepSpeech features |
| **Output** | `vertex_offsets`: Float32 (1, 5023, 3, 1) — per-vertex displacement |
| **Conversion** | TensorFlow → ONNX via `tf2onnx` |

VOCA (Cudeiro et al., 2019) is a speech-driven animation model that produces per-vertex offsets for the FLAME mesh. It takes DeepSpeech audio features as input and outputs displacements applied to the neutral FLAME template.

The TF1→ONNX conversion via `tf2onnx` is the most fragile export in the pipeline due to TensorFlow 1.x legacy graph format.

---

### 4.11 Audio2Face-3D [SERVER — Pre-built ONNX]

**Cell 28 — NVIDIA Lip Sync**

| Property | Value |
|----------|-------|
| **Architecture** | Transformer + Diffusion (NVIDIA ACE SDK) |
| **Training Data** | NVIDIA proprietary high-quality facial motion capture |
| **License** | Apache 2.0 |
| **Source** | `vendor/weights/a2f/network.onnx` (692MB) |
| **Config** | `vendor/weights/a2f/model_config_Claire.json` + `model_data_Claire.npz` |
| **Input** | Audio waveform features |
| **Output** | 52 ARKit blendshape weights per frame |
| **ONNX Opset** | Native (pre-built by NVIDIA) |

Audio2Face-3D v3.0 is NVIDIA's state-of-the-art speech-to-face-animation system. It maps audio input directly to ARKit 52 blendshape weights, enabling real-time lip sync for MetaHuman characters.

The model is pre-exported as ONNX by NVIDIA — the notebook simply copies it to the export directory. No PyTorch conversion needed.

---

### 4.12 EMOCA v2 [SERVER]

**Cell 30 — Emotion-Aware Face Reconstruction**

| Property | Value |
|----------|-------|
| **Architecture** | DECA + EmoNet emotion feature loss |
| **Training Data** | AffectNet (440K+ images with emotion labels) + FLAME-fitted data |
| **License** | MPI Non-Commercial (research) |
| **Source Weights** | `vendor/weights/emoca/EMOCA_v2_lr_mse_20/` (395MB) |
| **Input** | `image`: Float32 (1, 3, 224, 224) |
| **Output** | `params`: Float32 (1, 236) — same as DECA |
| **ONNX Opset** | 17 |
| **Size** | ~25MB ONNX |

EMOCA (Danecek et al., 2022) extends DECA with emotion-aware training losses from EmoNet. The architecture is identical to DECA ResNet50, but the training incorporates valence-arousal supervision, producing more accurate expression parameters for emotionally expressive inputs.

In the pipeline, EMOCA is an optional server-side refinement — it provides a second opinion on expression estimation that can be fused with DECA's output for improved expression fidelity.

**Architecture Fidelity (Gold Standard Fix):**
The v1 notebook hard-coded `nn.Linear(2048, 284)` without verifying the checkpoint. The Gold Standard introspects the checkpoint to determine exact output size, then builds `ResnetEncoder(outsize=<introspected>)`.

---

## 5. FLAME Parametric Model Data Export

**Cell 24 — Binary Export of the FLAME 3D Morphable Face Model**

FLAME (Li et al., 2017) is the parametric face model that serves as the geometric representation for the entire pipeline. Cell 24 exports all FLAME data as compact binary arrays for browser consumption.

### FLAME Model Specification

| Property | Value |
|----------|-------|
| **Vertices** | 5,023 |
| **Faces** | 9,976 triangles |
| **Joints** | 5 (neck, jaw, left eye, right eye, global) |
| **Shape basis** | 100 (identity PCA) or 300 (MICA extended) |
| **Expression basis** | 50 (facial action PCA) |
| **Pose correctives** | 36 × 15,069 |
| **UV coordinates** | 5,118 (UV vertices differ from mesh vertices) |
| **Kinematic tree** | 5 joints, linear chain: global→neck→jaw, global→left_eye, global→right_eye |

### Exported Binary Files

| File | Shape | Dtype | Size | Content |
|------|-------|-------|------|---------|
| `v_template.bin` | (5023, 3) | float32 | 60KB | Template mesh vertex positions |
| `shapedirs.bin` | (5023×3, 100) | float32 | 6MB | Shape PCA basis vectors |
| `exprdirs.bin` | (5023×3, 50) | float32 | 3MB | Expression PCA basis vectors |
| `posedirs.bin` | (36, 15069) | float32 | 2MB | Pose-dependent corrective blendshapes |
| `J_regressor.bin` | (5, 5023) | float32 | 98KB | Joint regressor (sparse→dense) |
| `lbs_weights.bin` | (5023, 5) | float32 | 98KB | Linear blend skinning weights |
| `faces.bin` | (9976, 3) | uint16 | 58KB | Triangle face indices |
| `parents.bin` | (5,) | int32 | 20B | Kinematic tree parent indices |

### Chumpy Deserialization

FLAME models are distributed as Python pickle files containing `chumpy` arrays (a NumPy-compatible autodiff library). The export script handles this legacy format:

```python
class FlameUnpickler(pickle.Unpickler):
    def find_class(self, module, name):
        if module.startswith('chumpy'):
            return np.ndarray  # Replace chumpy with plain NumPy
        return super().find_class(module, name)
```

This ensures FLAME data can be loaded without installing the full chumpy dependency.

### FLAME Forward Pass (Mathematical Specification)

The FLAME model computes deformed vertices from parameters via:

```
v = v_template
    + Σᵢ βᵢ · shapedirs[:, i]           (shape blendshapes)
    + Σⱼ ψⱼ · exprdirs[:, j]            (expression blendshapes)
    + Σₖ fₖ(θ) · posedirs[:, k]          (pose correctives)

J = J_regressor @ v                       (joint positions)

T = Σⱼ wⱼ · Gⱼ(θ)                       (blend skinning transforms)

v_final = T @ v                           (skinned vertices)
```

Where:
- `β ∈ ℝ¹⁰⁰` — shape coefficients
- `ψ ∈ ℝ⁵⁰` — expression coefficients
- `θ ∈ ℝ⁶` — pose (axis-angle for global rotation + jaw)
- `Gⱼ(θ)` — rigid body transform from Rodrigues formula
- `wⱼ` — per-vertex skinning weights

This entire computation runs in ~5ms on server (Node.js typed arrays) and ~20ms in browser (WebGPU/WASM), making it suitable for real-time preview.

---

## 6. FLAME Version Converter

**Cell 26 — Expression Basis Bridge**

The pipeline supports multiple FLAME versions:
- FLAME 2020 (original, used by DECA/EMOCA)
- FLAME 2023 (updated topology)
- FLAME 2023 Open (CC-BY-4.0, redistributable)

Cell 26 computes a linear mapping between expression bases:

```
E_open = M @ E_2023
```

Where M is derived by solving a least-squares correspondence between the two expression spaces. This allows models trained on FLAME 2020/2023 to produce outputs compatible with the Open version used in production.

---

## 7. R2 Upload and Asset Delivery

**Cell 32 — Cloudflare R2 (S3-Compatible) Upload**

The final cell uploads all exported artifacts to Cloudflare R2 with a browser/server prefix split:

```
avatar-studio-assets/
├── models/
│   ├── browser/
│   │   ├── deca_coarse.onnx
│   │   ├── deca_coarse_fp16.onnx
│   │   ├── tddfa_mb1.onnx
│   │   ├── tddfa_mb1_int8.onnx
│   │   ├── bisenet_face_seg.onnx
│   │   └── arcface.onnx
│   └── server/
│       ├── deca_detail.onnx
│       ├── smirk_pose.onnx
│       ├── smirk_shape.onnx
│       ├── smirk_expression.onnx
│       ├── mica_mapping.onnx
│       ├── gfpgan_1.4.onnx
│       ├── emoca_encoder.onnx
│       ├── audio2face.onnx
│       └── voca.onnx
├── flame/
│   ├── v_template.bin
│   ├── faces.bin
│   ├── shapedirs.bin
│   ├── exprdirs.bin
│   ├── posedirs.bin
│   ├── J_regressor.bin
│   ├── lbs_weights.bin
│   └── [15+ more binary files]
└── data/
    ├── bfm_to_flame_matrix.bin
    └── flame_2023_to_open_mapping.bin
```

Credentials are loaded from Colab secrets or environment variables — never hardcoded:

```python
R2_ACCOUNT_ID = userdata.get('R2_ACCOUNT_ID')
R2_ACCESS_KEY = userdata.get('R2_ACCESS_KEY')
R2_SECRET_KEY = userdata.get('R2_SECRET_KEY')
```

---

## 8. Validation Protocol

Every exported ONNX model undergoes a three-stage validation:

### Stage 1: ONNX Graph Validation
```python
model_onnx = onnx.load('model.onnx')
onnx.checker.check_model(model_onnx)
```
Verifies: node operator support, tensor shapes, graph connectivity, opset compatibility.

### Stage 2: Numerical Parity
```python
# PyTorch reference
pt_output = model(test_input).cpu().numpy()

# ONNX Runtime inference
session = ort.InferenceSession('model.onnx', providers=['CPUExecutionProvider'])
onnx_output = session.run(None, {'input': test_input.numpy()})[0]

# Compare
max_diff = np.max(np.abs(pt_output - onnx_output))
assert max_diff < 1e-4, f"Parity failure: {max_diff}"
```

### Stage 3: Output Shape Verification
```python
assert onnx_output.shape == (1, 236), f"Wrong shape: {onnx_output.shape}"
```

No ONNX file is shipped unless all three stages pass.

### Stage 4: Semantic Validation (Gold Standard)

Per-model semantic checks on golden test images:

| Model | Check | Pass Criteria |
|-------|-------|---------------|
| DECA/EMOCA | 236-dim output, no NaN, plausible norms | shape[0:100] σ < 3.0, camera scale > 0 |
| SMIRK | 3 outputs with correct dims | Pose (6), Shape (300), Expression (55) |
| MICA | 300-dim shape, stable across same-person | Cosine similarity > 0.9 on same-person pair |
| ArcFace | Same-person cosine > 0.7, different < 0.4 | Identity discrimination verified |
| BiSeNet | Skin/eye/nose classes present | At least 3 semantic classes detected |
| GFPGAN | Output not all zeros, dynamic range | max > 0.5, min < -0.5 |

### Stage 5: Downstream Validation (Gold Standard)

For shape/expression models: run FLAME forward pass on exported params and verify:
- Vertices not all zeros
- Bounding box is head-sized (5-30cm)
- No NaN/Inf in output
- OBJ export opens correctly

---

## 9. Browser Budget Analysis

| Model | FP32 Size | FP16 Size | INT8 Size | Required |
|-------|-----------|-----------|-----------|----------|
| InsightFace det_10g | 16MB | — | — | Yes |
| InsightFace w600k_r50 | 167MB | — | — | Yes (Tier A only) |
| 3DDFA_V2 | 12MB | — | 3.2MB | Yes |
| DECA MobileNetV2 | 10MB | 5MB | — | Yes |
| BiSeNet | 5MB | — | — | Optional |
| BFM→FLAME matrix | 0.056MB | — | — | Yes |
| FLAME binary data | 11MB | — | — | Yes |
| **Total (Tier A)** | **~221MB** | **~216MB** | — | |
| **Total (Tier B)** | **~39MB** | — | **~30MB** | |
| **Total (Tier C)** | **~5MB** | — | — | |

With Brotli compression (~60% ratio), the effective download for Tier A is ~85-90MB. Service Worker caching ensures this is a one-time cost per user.

### Model Load Concurrency (Gold Standard)

Browser models are loaded sequentially to avoid memory pressure:
1. MediaPipe WASM (5MB) — on camera permission
2. InsightFace det (16MB) — lazy after MediaPipe
3. 3DDFA (3MB) — after first face
4. DECA MBV2 (10MB) — after alignment stable
5. ArcFace (167MB) — only Tier A, last loaded
6. BiSeNet (5MB) — optional, after ArcFace

**Cache eviction:** If device memory drops below 1GB during loading, stop at current phase and use server fallback for remaining models.

**WebGPU unsupported:** Fall back to WASM provider. If WASM also fails, fall back to server-only mode (Tier C).

---

## 10. Supporting Export Scripts

### `scripts/export_deca_to_onnx.py` (540 lines)
Eight export functions covering coarse encoder, detail decoder, and quantized variants. Uses the ibug `DecaCoarsePredictor` wrapper for clean model extraction.

### `scripts/export_mica_to_onnx.py` (192 lines)
Extracts the MappingNetwork from MICA's sharded PyTorch checkpoint. Defines the `MappingNetwork` module inline (4 layers, LeakyReLU, 0.25 output scaling) to avoid importing MICA's full dependency tree.

### `scripts/export_3ddfa_and_bfm.py` (243 lines)
Exports 3DDFA_V2 MobileNet backbone plus BFM mesh data (vertices, triangles, UV coordinates) as binary ArrayBuffers.

### `scripts/export_flame_data.py` (348 lines)
Complete FLAME parametric model export: template mesh, PCA bases, joint regressor, skinning weights, UV coordinates, face masks, MediaPipe landmark embedding. Handles chumpy pickle deserialization.

### `scripts/export_bfm_to_flame_mapping.py` (86 lines)
Computes and exports the sparse BFM→FLAME conversion matrix from pre-computed correspondence data.

---

## 11. Production Deployment Checklist

Before the exported artifacts are production-ready:

- [ ] Run `notebooks/export_all_onnx_models.ipynb` on Colab T4 (all cells pass)
- [ ] Verify `models/onnx_export/manifest.json` lists all models with correct shapes
- [ ] Upload browser models to `r2://avatar-assets/models/browser/`
- [ ] Upload server models to `r2://avatar-assets/models/server/`
- [ ] Upload FLAME data to `r2://avatar-assets/flame/`
- [ ] Verify `validateModelManifest()` passes at server startup
- [ ] Run shadow validation (`runShadowValidation('reconstruction')`) — ≥80% accuracy
- [ ] Verify browser total < 250MB ONNX
- [ ] Verify first-load time < 10s on 50Mbps connection (Tier A)
- [ ] Verify inference latency < 200ms per model on WebGPU (Tier A)
- [ ] Verify capture package includes front + slight left + slight right neutral views for MetaHuman identity workflows
- [ ] Verify teeth-pose candidate frame is captured when animation solving is a requirement
- [ ] Verify mesh handoff passes MetaHuman region checks: eyelids, nasolabial folds, ear ridges, lip seam, jawline
- [ ] Verify non-template meshes are not incorrectly routed into Template conform path
- [ ] Verify source and reconstructed renders pass identity similarity thresholds across frontal and 3/4 views
- [ ] Verify Unreal-side identity creation path is separated from performance-preparation path
- [ ] Verify artifact rollback path is tested (revert to previous version manifest)
- [ ] Verify observability: export duration, failure reason, and artifact version logged
- [ ] Run `safe_load_state_dict` coverage report — all models > 98%
- [ ] Verify SMIRK uses exact vendor backbones (not mobilenetv2_120d)
- [ ] Verify MICA MappingNetwork matches vendor/MICA/models/generator.py
- [ ] Verify DECA detail exports both encoder AND decoder
- [ ] Verify EMOCA outsize matches introspected checkpoint
- [ ] No floating git clones in export (all vendor code local)
- [ ] No blind `strict=False` in any exporter
- [ ] Golden test inputs produce stable semantic results
- [ ] Profile-based export: `browser_min` works independently
- [ ] Manifest SHA256 checksums verified after upload

---

## 12. MetaHuman Integration Constraints and Handoff Requirements

Exported artifacts are not only for generic reconstruction — they must be compatible with MetaHuman's documented identity and conform workflows.

### MetaHuman Identity Creation

A MetaHuman Identity uses a Template Mesh that is fit locally to the target volume, then sent to the MetaHuman backend for creation of the final rigged result. For template-mesh conform, the mesh must match MetaHuman Template topology, and semantic vertex/loop meaning must be preserved, especially around nasolabial folds, eyelids, and ear ridges.

### Capture Requirements for MetaHuman

For mobile/video identity, Epic recommends 3 frames/views for the neutral pose: one frontal and two slight side views. The upstream capture system must ensure:
- Neutral expression (no smile, frown, or surprise)
- Open eyes with visible sclera
- Visible brows, nose, mouth, jawline
- Minimized occlusions (no glasses, hats, or heavy makeup)
- Consistent lighting across views
- Same device class for all captures

### Template Topology Warning

**A valid FLAME mesh is NOT automatically a valid MetaHuman template-conform candidate.**

FLAME output is sufficient for reconstruction preview and server-side geometry generation, but FLAME topology is not itself equivalent to MetaHuman Template topology. Additional conform-specific constraints apply if the downstream path uses MetaHuman template-mesh workflows:
- Semantic loop placement (nasolabial folds, eyelids, ear ridges)
- Vertex density distribution
- UV seam alignment
- Normal orientation consistency

Exporting a final MetaHuman from Unreal and reusing it as the template source is not a reliable shortcut.

### MetaHuman-Sensitive Regions

| Region | Why Critical | Risk |
|--------|-------------|------|
| Orbital rim / eye spacing | Identity-defining, rig-dependent | Conform may alter proportions |
| Eyelids | Animation fidelity, blink quality | Topology must support deformation |
| Nasolabial folds | Age/expression signature | Loop placement must be semantic |
| Nose bridge and alar | Identity signature | Depth may flatten in conform |
| Philtrum and lips | Speech quality, expression | Seam stability critical |
| Chin and mandibular angle | Silhouette identity | Template jaw may override |
| Ear ridges | Side-view identity | Often undertreated in frontal-only capture |

---

## 13. Capture Requirements for MetaHuman-Compatible Reconstruction

### Required Capture Package

| Frame | Pose | Purpose |
|-------|------|---------|
| 1 | Neutral frontal (|yaw| < 5 deg) | Primary identity source |
| 2 | Neutral slight left (yaw ~30-45 deg) | Left facial volume |
| 3 | Neutral slight right (yaw ~-30 to -45 deg) | Right facial volume |

All frames must have:
- Same person, same session
- Neutral expression (mouth closed, eyes open)
- Even lighting (no strong directional shadow)
- Face fills >25% of frame
- Minimum 720p resolution
- No motion blur

### Optional Capture Package

| Frame | Purpose |
|-------|---------|
| Teeth-pose frame | 1 frame with visible incisors, mouth slightly open |
| Ear-visible capture | Left + right 90 deg for ear geometry |
| Close-up crop | Higher detail for eye/lip region |
| Short neutral video | Temporal consistency verification |

### Capture Quality Metadata

The export pipeline should preserve these per-frame signals:

```json
{
  "frameIndex": 0,
  "headPose": { "yaw": 2.1, "pitch": -1.3, "roll": 0.5 },
  "sharpness": 0.87,
  "faceVisibility": 0.94,
  "lightingBalance": 0.82,
  "teethVisible": false,
  "occlusionScore": 0.02,
  "eyesOpen": true,
  "mouthClosed": true
}
```

---

## 14. Licensing and Commercial Deployment Policy

### Per-Model License Classification

| Model | License | Commercial Use | Redistribution | Production Allowed | Risk |
|-------|---------|---------------|---------------|-------------------|------|
| DECA (ibug) | MIT | Yes | Yes | **Yes** | Low |
| 3DDFA_V2 | MIT | Yes | Yes | **Yes** | Low |
| BiSeNet | MIT | Yes | Yes | **Yes** | Low |
| InsightFace ArcFace | Apache 2.0 | Yes | Yes | **Yes** | Low |
| GFPGAN | Apache 2.0 | Yes | Yes | **Yes** | Low |
| Real-ESRGAN | BSD-3 | Yes | Yes | **Yes** | Low |
| Audio2Face-3D | Apache 2.0 | Yes | Yes | **Yes** | Low |
| SMIRK | MIT | Yes | Yes | **Yes** | Low |
| MICA | MIT | Yes | Yes | **Yes** | Low |
| EMOCA | MIT | Yes | Yes | **Yes** | Low |
| SPECTRE | MIT | Yes | Yes | **Yes** | Low |
| VOCA | MIT | Yes | Yes | **Yes** | Low |
| FLAME model | CC-BY-4.0 (Open) | Yes (with attribution) | Yes | **Yes** | Low |
| ReStyle | MIT (code) | Yes | Yes | **Yes** | Low |

---

## 15. Artifact Versioning, Promotion, and Rollback

### Versioning Strategy

All artifacts use immutable versioned paths:

```
r2://avatar-assets/models/browser/v2026-03-28/{model}.onnx
r2://avatar-assets/models/server/v2026-03-28/{model}.onnx
r2://avatar-assets/flame/v2026-03-28/{file}.bin
```

The active version is set via a pointer file:

```
r2://avatar-assets/models/browser/latest.json
→ { "version": "v2026-03-28", "sha256": "..." }
```

### Promotion Path

```
Export (Colab) → Dev (local testing) → Staging (shadow mode) → Production (latest.json updated)
```

### Rollback

To rollback: update `latest.json` to point at the previous version. All artifacts remain immutable on R2 — no deletion needed.

### Manifest Checksums

Every artifact in `manifest.json` should carry:
- `sha256` — content hash of the ONNX file
- `exportTimestamp` — ISO 8601 export time
- `sourceCheckpointHash` — SHA256 of the PyTorch/TF source
- `exportEnvironment` — Colab/Docker/local
- `legalApproved` — boolean

---

## 16. Observability, Telemetry, and Failure Taxonomy

### Export-Time Observability

Every export cell logs:
- Model ID
- Export duration (ms)
- Success/failure
- Output file size
- Parity test max diff
- ONNX opset used
- GPU memory peak (if measurable)

### Runtime Observability

Every inference call logs:
- Model ID + version
- Inference duration (ms)
- Execution provider used (CUDA/CPU/WebGPU/WASM)
- Input shape
- Output shape
- Warm/cold start indicator

### Failure Taxonomy

| Failure Code | Stage | Cause | Recovery |
|-------------|-------|-------|----------|
| EXPORT_DEPENDENCY_MISSING | Export | pip package unavailable | Pin + retry |
| EXPORT_OOM | Export | Model too large for T4 VRAM | Reduce batch, use CPU fallback |
| EXPORT_PARITY_FAIL | Export | ONNX output differs from PyTorch > 1e-4 | Debug operator mapping |
| EXPORT_ONNX_INVALID | Export | Graph check failed | Fix unsupported ops |
| RUNTIME_MODEL_MISSING | Runtime | ONNX file not found | Check manifest, re-export |
| RUNTIME_PROVIDER_FAIL | Runtime | WebGPU/CUDA unavailable | Fall back to CPU/WASM |
| RUNTIME_SHAPE_MISMATCH | Runtime | Input doesn't match expected shape | Validate preprocessing |
| RUNTIME_NAN_OUTPUT | Runtime | Model produces NaN/Inf | Check input normalization |
| GEOMETRY_ZERO_MESH | Pipeline | FLAME forward produces zeros | Check param wiring |
| GEOMETRY_DEGENERATE | Pipeline | Mesh has collapsed faces | Check shape param bounds |
| CONFORM_TOPOLOGY_REJECT | Unreal | Mesh incompatible with MetaHuman | Use correct template path |

---

## 17. MetaHuman Readiness Validation

Export validation is divided into **artifact validity** and **downstream suitability**.

### Layer A: Artifact Validity (export-time)

| Check | Tool | Pass Criteria |
|-------|------|---------------|
| ONNX graph valid | `onnx.checker.check_model()` | No errors |
| Numerical parity | PyTorch vs ONNX Runtime | max diff < 1e-4 |
| Output shape correct | Assertion | Matches manifest spec |
| File size reasonable | Size check | Within 2x of expected |

### Layer B: Runtime Validity (server startup)

| Check | Tool | Pass Criteria |
|-------|------|---------------|
| Model files exist | `validateModelManifest()` | All required models present |
| Checksum match | SHA256 comparison | Matches manifest |
| Warm inference succeeds | Test input through session | No error, output shape correct |
| Latency acceptable | Benchmark | < 500ms on T4 (server), < 200ms on WebGPU (browser) |
| Memory acceptable | Peak measurement | < 4GB VRAM per model |

### Layer C: Geometry Validity (per-job)

| Check | Tool | Pass Criteria |
|-------|------|---------------|
| Vertices not zero | Assertion | variance > 1e-6 |
| Bounding box valid | Bbox check | 5-30cm range (head-sized) |
| No NaN/Inf | Scan | Zero NaN/Inf values |
| Face count correct | Count | 9976 triangles |
| UV coverage | Area check | > 80% face region |

### Layer D: MetaHuman Suitability (pre-conform)

| Check | Method | Pass Criteria |
|-------|--------|---------------|
| Eyes open / sclera visible | Segmentation check | Both eyes detected |
| Eyelid geometry non-degenerate | Landmark stability | < 2mm variance |
| Nasolabial fold fidelity | Region depth check | Non-flat |
| Lip seam stability | Landmark check | < 1mm gap at neutral |
| Ear ridge presence | Side-view detection | Present if side capture available |
| Jaw/chin silhouette quality | Profile render check | Non-collapsed |
| Identity similarity across views | ArcFace cosine | > 0.85 across 3 views |

---

## 18. Teeth Pose and Performance-Solve Readiness

### Scope

**Teeth Pose is NOT part of ONNX export.** It is a downstream MetaHuman Identity refinement step used to improve animation solving in MetaHuman Performance. Epic documents it as an optional but strongly recommended step after creating a MetaHuman Identity, because it registers the teeth position in the head and can improve animation solving considerably.

### What the Export Pipeline Should Provide

The upstream capture and reconstruction system should optionally capture and preserve metadata for the Teeth Pose stage:

```json
{
  "teeth_pose_frame_present": true,
  "teeth_visibility_score": 0.82,
  "upper_incisors_visible": true,
  "lower_incisors_visible": false,
  "fit_teeth_candidate_frame_id": "frame_12",
  "mouth_openness": 0.35
}
```

### Gating

- **Not required** for ONNX export completion
- **Not required** for identity-only workflows
- **Strongly recommended** before MetaHuman Performance solve
- **Optional** for static avatar delivery (no animation)

### Downstream Contract

The Unreal conform worker should:
1. Check if `teeth_pose_frame_present` is true in the handoff package
2. If true: use the designated frame for Fit Teeth step
3. If false: skip Teeth Pose (animation quality may be reduced)
4. Log teeth-pose availability in the conform report

---

## 19. Mistral QA Integration

Mistral QA is not used for export parity — it is used for downstream human-face quality evaluation.

### What Mistral Reviews

| Stage | Input | Decision |
|-------|-------|---------|
| Post-reconstruction | Structured metrics (shape consistency, ArcFace similarity, landmarks, texture coverage) | Approve / Refine / Reject |
| Post-conform | ArcFace pre/post similarity, regional drift, validation renders | Approve / Retry / Manual Review |

### What Mistral Does NOT Review

- ONNX graph correctness (handled by `onnx.checker`)
- Numerical parity (handled by export validation)
- File integrity (handled by manifest checksums)

### Artifact Version Tracing

Every reconstruction job links to exact model versions used:

```json
{
  "models_used": {
    "arcface": "v2026-03-28/w600k_r50.onnx",
    "mica": "v2026-03-28/mica_mapping.onnx",
    "deca_r50": "v2026-03-28/deca_coarse_r50.onnx"
  }
}
```

This enables root-cause analysis when Mistral flags quality regressions after a model version update.

---

## 20. Operational Runbook for Model Release

### Pre-Release

1. Export all models on Colab T4 (or Docker equivalent)
2. Run parity tests — all must pass
3. Generate manifest with SHA256 checksums
4. Upload to R2 under versioned path (`v{date}/`)
5. Run shadow validation against golden corpus — ≥80% accuracy
6. Verify license approval for all models in manifest

### Release

7. Update `latest.json` pointer to new version
8. Monitor: first 100 reconstruction jobs for error rate
9. Compare: Mistral approval rate vs previous version
10. If regression detected: rollback `latest.json` to previous version

### Post-Release

11. Archive export logs and parity reports
12. Update calibration report with new threshold data
13. Run full golden corpus regression within 24 hours
14. Close release ticket with summary metrics

### Emergency Rollback

1. Update `latest.json` to point at last known-good version
2. Restart server (triggers `validateModelManifest()` on new version)
3. Verify: shadow validation passes on rolled-back version
4. Investigate: root-cause analysis on failed version
5. Do NOT delete the failed version from R2 (keep for forensics)

---

## 21. Environment Reproducibility

### Current State: Colab T4 (Fragile)

Colab provides convenient GPU access but is not deterministic:
- Package versions may drift between sessions
- Disk state is ephemeral
- No guaranteed GPU availability
- No lockfile enforcement

### Target State: Containerized Export

```dockerfile
FROM nvidia/cuda:12.1-runtime-ubuntu22.04
# Pin ALL dependencies
COPY requirements-lock.txt .
RUN pip install -r requirements-lock.txt
# Copy export scripts
COPY scripts/ /app/scripts/
COPY notebooks/ /app/notebooks/
# Copy vendor weights
COPY vendor/weights/ /app/vendor/weights/
# Run export
CMD ["python", "/app/scripts/run_full_export.py"]
```

### Requirements Lock

A `requirements-lock.txt` should pin every dependency:
```
torch==2.2.0
torchvision==0.17.0
onnx==1.15.0
onnxruntime==1.17.0
numpy==1.26.3
scipy==1.12.0
insightface==0.7.3
timm==0.9.12
...
```

### Deterministic Seeds

All export scripts should set:
```python
torch.manual_seed(42)
np.random.seed(42)
```

This ensures parity tests produce identical results across runs.
