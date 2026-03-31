# Avatar Hybrid Architecture

## Overview

The avatar platform uses a **7-layer platform architecture** that separates concerns by computational weight and runtime responsibility.

```
USER DEVICE (Browser)          GPU SERVER                 UNREAL ENGINE
+-----------------------+     +----------------------+   +---------------------+
| Capture UX            |     | Identity Recon       |   | MetaHuman Conform   |
| Face Detection        | --> | MICA + DECA ResNet50 |-->| Mesh-to-MetaHuman   |
| Alignment / Landmarks |     | Detail Decoder       |   | Rigged Character    |
| Quality Feedback      |     | Texture Cleanup      |   | Film-Quality Rig    |
| Quick Preview         |     | Multi-Image Fusion   |   +---------------------+
+-----------------------+     +----------------------+          |
        |                              |                        v
        |                              |               +---------------------+
        +------------------------------+               | Live Link Face      |
              Upload curated images                    | Performance Capture |
                                                       | Drives Animation    |
                                                       +---------------------+
```

## Core Principles

1. **Browser = lightweight capture intelligence only.** No model > ~175MB. No PyTorch. ONNX WebGPU/WASM only.
2. **Server = identity truth.** Multi-image fusion, metric shape, fine detail, texture preparation.
3. **MetaHuman = rigged character runtime layer.** Receives pre-computed likeness. Does NOT generate identity.
4. **Live Link Face = performance capture only.** Drives animation on already-created likeness.
5. **Exact likeness must be computed BEFORE MetaHuman conform.**
6. **HuggingFace Space = prototype/demo option**, not sole production backend.

## Layer Responsibilities

### Layer 1: Developer Integration Layer

Tenant authentication, API key validation, session issuance, rate limiting, and quota enforcement. This layer exists for all integration modes: Web SDK, iOS SDK, Android SDK, hosted capture, and backend-only API.

### Layer 2: Client Capture Layer (Web SDK / iOS SDK / Android SDK)

**Models:** InsightFace det_10g + w600k_r50, 3DDFA_V2, DECA MobileNetV2 (coarse), BiSeNet (optional)

**Total download:** <250MB ONNX

**Responsibilities:**
- Camera guidance and capture UX (1/3/24 images)
- Face detection and alignment
- Head pose coverage feedback
- Image quality validation
- Quick preview (DECA MobileNetV2 coarse → FLAME mesh)
- Landmark extraction (MediaPipe 468)
- Optional face segmentation for UI masks
- Package curated image bundle + metadata for server

**Does NOT do:**
- Metric identity reconstruction
- Fine detail (wrinkles, pores)
- Photo restoration
- Multi-image fusion
- Any model > 200MB

### Layer 3: Server

**Models:** MICA, DECA ResNet50, DECA Detail Decoder, GFPGAN, Real-ESRGAN, ReStyle, + optional EMOCA/SMIRK/SPECTRE/Audio2Face/VOCA

**Responsibilities:**
- Accept curated image bundle from browser
- Run multi-image identity fusion (24 images → single canonical identity)
- MICA metric shape estimation (ArcFace ��� 300 FLAME shape params)
- DECA ResNet50 high-quality coarse reconstruction (236 FLAME params)
- DECA Detail Decoder for wrinkle/pore displacement maps
- Optional GFPGAN/ESRGAN photo restoration as preprocessing
- Texture preparation and cleanup
- Produce MetaHuman handoff package:
  - FLAME mesh (.obj, 5023 vertices)
  - Albedo texture (1024x1024)
  - Normal map (1024x1024)
  - Identity metadata JSON (params, confidence, landmarks)

**Deployment options:**
- HF Space (prototype/demo, free ZeroGPU T4)
- Dedicated GPU VM (production)
- Containerized service (scalable)
- HF Inference Endpoint (managed)

### Layer 4: Mistral AI Orchestration / QA Layer

Mistral AI reviews structured metrics from reconstruction and makes evidence-driven decisions:
- Pre-conform QA: approve, retry, reject, or request more captures
- Post-conform validation: confirm likeness, flag drift, or escalate to manual review
- Developer explanation generation: human-readable summaries for every decision

Mistral does NOT reconstruct geometry, compute FLAME params, or replace MetaHuman conform. It reasons over structured evidence only.

### Layer 5: Unreal / MetaHuman

**Responsibilities:**
- Ingest server-produced face asset package
- MetaHuman Identity Plugin: Mesh-to-MetaHuman conform
- Generate rigged runtime-ready digital human
- 713 film-quality joints, 669 blendshapes, 8-level LOD
- Unreal-native facial rig and shading pipeline

**Key distinction:** MetaHuman provides the RIG, not the LIKENESS. The server computes exact likeness first.

### Layer 6: Delivery / Retrieval / Webhook Layer

Asset packaging, signed URL generation, webhook dispatch, and developer-facing retrieval API. All assets are tenant-scoped and time-limited.

### Layer 7: Live Link Face

**Responsibilities:**
- Real-time facial performance capture (ARKit 52 blendshapes)
- Drive MetaHuman facial animation
- NOT responsible for identity generation

## Data Flow

```
1. Browser: User captures 1/3/24 images
   ├── InsightFace: detect + align + embed
   ├── 3DDFA_V2: rough BFM params
   ├── DECA MobileNetV2: quick FLAME preview
   └── Output: image bundle + alignment + landmarks + preview

2. Server: Identity reconstruction (async job)
   ├── Optional: GFPGAN/ESRGAN photo cleanup
   ├── MICA: metric identity shape (300 dims)
   ├── DECA ResNet50: coarse reconstruction (236 dims)
   ├── Multi-image fusion: average across views
   ├── DECA Detail: wrinkle/pore displacement map
   ├── Texture projection: photos → UV albedo
   └── Output: FLAME mesh + texture + metadata package

3. Unreal: MetaHuman conform (async)
   ├── Load FLAME mesh + texture
   ├── Mesh-to-MetaHuman conform
   ├── Generate rigged UE asset
   └── Output: production-ready MetaHuman character

4. Live Link Face: Animation (real-time)
   ├── Capture facial performance
   ├── Map to MetaHuman blendshapes
   └── Output: animated character
```

## HuggingFace Usage Policy

| Use Case | Allowed | Notes |
|----------|---------|-------|
| Demo/prototype UI | Yes | HF Space with Gradio |
| Internal tooling | Yes | Development workflows |
| Low-volume serving | Yes | Free ZeroGPU adequate |
| Model storage | Yes | HF Hub for weights |
| Inference Endpoint | Yes | If architecturally appropriate |
| **Sole production backend** | **No** | Not scalable for full reconstruction + Unreal orchestration |

The architecture must remain portable to dedicated GPU VMs, containerized services, or any cloud GPU provider.

## Latency Targets

| Stage | Target | Notes |
|-------|--------|-------|
| Browser feedback | <200ms | Detection + alignment |
| Capture validation | Near-real-time | Pose/quality checks |
| Server quick accept | <1s | Acknowledge image bundle |
| Full identity reconstruction | Async (10-30s) | Background job |
| MetaHuman conform | Async (1-5min) | UE processing |
| Live Link animation | 30fps real-time | Performance capture |

### Browser Deployment Tiers
| Tier | Models | Memory | Target Devices |
|------|--------|--------|----------------|
| Tier A: Full Local Assist | InsightFace det+arcface, 3DDFA, DECA MBV2, BiSeNet, MediaPipe | ~250MB ONNX | Desktop Chrome/Edge, flagship mobile |
| Tier B: Light Assist | InsightFace det, 3DDFA, MediaPipe | ~25MB ONNX | Mid-range mobile, Safari |
| Tier C: Capture Only | MediaPipe only (or none) | <5MB | Low-end devices, thermal throttle detected |

Selection: automatic via `navigator.deviceMemory`, GPU capability probe, and thermal state monitoring. Progressive model loading — start with Tier C, upgrade if device allows.

### Server Acceptance Gates
Before forwarding to reconstruction:
- Minimum usable photos: 3 (STANDARD), 12 (ULTRA), 1 (QUICK)
- Frontal coverage: at least 1 near-frontal view (|yaw| < 15°)
- 45° coverage: at least 1 left and 1 right for STANDARD+
- ArcFace inter-image similarity: mean cosine > 0.7 (same person check)
- Landmark variance: mean < 5px across frontal views
- Image quality: sharpness > 0.4, no heavy occlusion on >50% of frames

### Conform Validation Block
After MetaHuman conform, measure:
- Input→output ArcFace similarity: must be > 0.80
- Landmark drift: mean < 3mm across 68 FLAME landmarks
- Regional mesh drift heatmap: flag regions with >5mm deviation
- Texture alignment: UV projection error < 2px on control points
- If conform quality is below threshold → route to NEEDS_MANUAL_REVIEW, not silently accepted

### Failure States
Every layer produces typed failure codes:
| Code | Layer | Meaning |
|------|-------|---------|
| CAPTURE_INSUFFICIENT | Browser | Not enough usable views or quality too low |
| CAPTURE_IDENTITY_MISMATCH | Browser | ArcFace says multiple people in photo set |
| RECONSTRUCTION_UNSTABLE | Server | Cross-view fusion variance too high |
| RECONSTRUCTION_LOW_CONFIDENCE | Server | Overall confidence < 0.7 |
| HANDOFF_REJECTED | Server | Package fails MetaHuman-readiness checks |
| CONFORM_DRIFT_HIGH | Unreal | Post-conform identity similarity < threshold |
| CONFORM_FAILED | Unreal | Unreal plugin error or mesh import failure |
| ANIMATION_DEVICE_UNSUPPORTED | Live Link | Device lacks required depth camera |
