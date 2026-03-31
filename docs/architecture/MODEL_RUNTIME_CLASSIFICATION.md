# Model Runtime Classification

Every model in the inventory classified by runtime layer.

| # | Model | Browser | Server | Unreal | Notebook Only | Optional | Reason |
|---|-------|---------|--------|--------|---------------|----------|--------|
| 1 | DECA MobileNetV2 | **Yes** | — | — | — | No | 10MB ONNX, <100ms, ideal for quick browser preview |
| 2 | DECA ResNet50 | — | **Yes** | — | — | No | 99MB, high-quality coarse recon, server identity pipeline |
| 3 | DECA Detail Decoder | — | **Yes** | — | — | No | 414MB checkpoint, generates displacement maps |
| 4 | 3DDFA_V2 | **Yes** | — | — | — | No | 3MB ONNX, fast alignment + BFM params |
| 5 | BiSeNet | **Yes** | — | — | — | Yes | 5MB ONNX, face segmentation for UI masks |
| 6-7 | MICA | — | **Yes** | — | — | No | 482MB sharded, metric identity shape, server core |
| 8 | EMOCA v2 | — | **Yes** | — | — | Yes | 395MB, emotion-aware, improves expression quality |
| 9 | SMIRK ×3 | — | **Yes** | — | — | Yes | 145MB, expression refinement, complements DECA |
| 10 | InsightFace buffalo_l | **Yes** (det+arcface) | **Yes** (full pack) | — | — | No | det_10g+w600k in browser; full pack on server |
| 11 | SPARK | — | **Yes** | — | — | Yes | Framework, no weights, uses DECA/EMOCA/SMIRK at runtime |
| 12 | VOCA | — | **Yes** | — | — | Yes | TF checkpoint, speech animation, server speech pipeline |
| 13 | GFPGAN v1.4 | — | **Yes** | — | — | Yes | 336MB, photo restoration preprocessing |
| 14 | Real-ESRGAN x4plus | — | **Yes** | — | — | Yes | 64MB, super-resolution preprocessing |
| 15 | Audio2Face-3D | — | **Yes** | — | — | Yes | 692MB ONNX, NVIDIA lip-sync, server speech pipeline |
| 16 | ReStyle pSp | — | **Yes** | — | — | No | 913MB, GAN inversion, server preprocessing (HF Space) |
| 17 | SPECTRE | — | **Yes** | — | — | Yes | 151MB sharded, speech-aware expression, enhances quality |
| 18 | INFERNO/EMICA | — | — | — | **Yes** | Yes | 2.4G, combined pipeline, reference/experimental only |
| 19 | GaussianAvatars | — | — | — | **Yes** | Yes | 8.8G training data, per-subject, research |
| 20 | CoMA | — | — | — | **Yes** | Yes | 75MB TF, expression autoencoder, research |
| 21 | FaceFormer | — | **Yes** | — | — | Yes | 801MB, transformer speech, alternative to VOCA |
| 22 | Metrical-tracker | — | — | — | **Yes** | Yes | No weights, optimization-based, reference |
| 23 | SplattingAvatar | — | — | — | **Yes** | Yes | 608MB, per-subject Gaussian, research |
| — | MetaHuman conform | — | — | **Yes** | — | No | UE5 Mesh-to-MetaHuman, runtime rig layer |
| — | Live Link Face | — | — | **Yes** | — | No | Performance capture only, drives animation |
| — | MediaPipe Face Mesh | **Yes** | — | — | — | No | Built-in, 468 landmarks, <30ms |

## Summary

| Layer | Models | Total Size | Count |
|-------|--------|-----------|-------|
| Browser | InsightFace (det+arcface), 3DDFA, DECA MBV2, BiSeNet, MediaPipe | ~216MB ONNX | 5-6 |
| Server (core) | MICA, DECA R50, DECA Detail, ReStyle | ~1.6GB | 4 |
| Server (optional) | GFPGAN, ESRGAN, EMOCA, SMIRK, SPECTRE, A2F, VOCA, FaceFormer | ~2.7GB | 8 |
| Server (experimental) | SPARK, INFERNO, GaussianAvatars, CoMA, Metrical, Splatting | ~12.5GB | 6 |
| Unreal | MetaHuman conform, Live Link Face | N/A (UE native) | 2 |
| **Total** | | **~17GB** | **25** |

### Extended Classification (Runtime Layer × Product Role)

| # | Model | Runtime Layer | Product Role | SDK Exposed | Tier | Tenant Configurable | Billing Impact | UsedByMistralQA |
|---|-------|--------------|-------------|-------------|------|--------------------|--------------|-----------------|
| — | InsightFace det_10g | Browser | Core capture | Yes (SDK) | Standard | No | Free | No |
| — | InsightFace w600k_r50 | Browser | Core matching | Yes (SDK) | Standard | No | Free | Yes |
| 4 | 3DDFA_V2 | Browser | Core alignment | Yes (SDK) | Standard | No | Free | No |
| 5 | BiSeNet | Browser | Optional UI | Yes (SDK) | Standard | Yes (on/off) | Free | No |
| 1 | DECA MobileNetV2 | Browser | Quick preview | Yes (SDK) | Standard | Yes (on/off) | Free | No |
| 6-7 | MICA | Server | Core identity | No (internal) | Premium | No | Metered | Yes |
| 2 | DECA ResNet50 | Server | Core recon | No (internal) | Premium | No | Metered | Yes |
| 3 | DECA Detail | Server | Core detail | No (internal) | Premium | Yes (on/off) | Metered | Yes |
| 16 | ReStyle | Server | Core preprocess | No (internal) | Premium | No | Metered | No |
| 13 | GFPGAN | Server | Optional enhance | No (internal) | Premium | Yes | Metered | No |
| 14 | Real-ESRGAN | Server | Optional enhance | No (internal) | Premium | Yes | Metered | No |
| 8 | EMOCA | Server | Optional refine | No (internal) | Enterprise | Yes | Metered | No |
| 9 | SMIRK | Server | Optional refine | No (internal) | Enterprise | Yes | Metered | No |
| 17 | SPECTRE | Server | Optional speech | No (internal) | Enterprise | Yes | Metered | No |
| 15 | Audio2Face | Server | Animation | No (internal) | Enterprise | Yes | Metered | No |
| 12 | VOCA | Server | Animation | No (internal) | Enterprise | Yes | Metered | No |
| — | MetaHuman conform | Unreal | Core rig | No (internal) | Premium | No | Per-conform | No |
| — | Live Link Face | Unreal | Animation | SDK (premium) | Enterprise | No | Per-session | No |
| 18+ | Experimental models | Server/Notebook | Research | No | None | No | None | No |

### Model Maturity Levels
| Level | Meaning | Models |
|-------|---------|--------|
| Production | Tested, deployed, monitored | InsightFace, 3DDFA, DECA MBV2, MICA, DECA R50, DECA Detail |
| Production-Optional | Tested, deployable, off by default | GFPGAN, ESRGAN, BiSeNet |
| Research-Ready | Architecture understood, weights available, not production-tested | EMOCA, SMIRK, SPECTRE, ReStyle, Audio2Face, VOCA, FaceFormer |
| Experimental | Reference only, not integrated | INFERNO, GaussianAvatars, CoMA, SplattingAvatar, Metrical-tracker, SPARK |

### Mistral AI Interaction

Mistral AI does not run any models directly. It consumes structured outputs from:
- **InsightFace ArcFace**: identity similarity scores (pre and post conform)
- **MICA**: shape consistency metrics across views
- **DECA**: expression neutrality and coarse reconstruction quality
- **FLAME landmarks**: stability and drift measurements

Mistral reviews these as JSON metrics, not raw tensors or images.
