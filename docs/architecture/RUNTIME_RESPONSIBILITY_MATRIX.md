# Runtime Responsibility Matrix

## Model-to-Layer Assignment

| # | Model | Layer | Responsibility | Input | Output | Latency | Status |
|---|-------|-------|---------------|-------|--------|---------|--------|
| — | InsightFace det_10g | Browser | Face detection | (1,3,640,640) | bboxes + scores | <50ms | Production |
| — | InsightFace w600k_r50 | Browser | Identity embedding (matching) | (1,3,112,112) | (1,512) | <100ms | Production |
| 4 | 3DDFA_V2 | Browser | Fast alignment + BFM params | (1,3,120,120) | (1,62) BFM | <50ms | Production |
| 5 | BiSeNet | Browser | Face segmentation (UI mask) | (1,3,512,512) | (1,19,512,512) | <100ms | Optional |
| 1 | DECA MobileNetV2 | Browser | Quick preview FLAME params | (1,3,224,224) | (1,236) | <100ms | Production |
| — | MediaPipe Face Mesh | Browser | 468 3D landmarks | camera frame | (468,3) | <30ms | Production |
| 6 | MICA (ArcFace+Mapping) | **Server** | Metric identity shape | (1,512)→(1,300) | shape | ~500ms | Production |
| 2 | DECA ResNet50 | **Server** | High-quality coarse recon | (1,3,224,224) | (1,236) | ~200ms | Production |
| 3 | DECA Detail Decoder | **Server** | Wrinkle/pore displacement | (1,181) | (1,1,256,256) | ~100ms | Production |
| 13 | GFPGAN v1.4 | **Server** | Photo restoration | (1,3,512,512) | (1,3,512,512) | ~500ms | Optional |
| 14 | Real-ESRGAN x4plus | **Server** | Super-resolution (4x) | (1,3,H,W) | (1,3,4H,4W) | ~300ms | Optional |
| 16 | ReStyle pSp | **Server** | GAN inversion preprocess | (256,256) | cleaned + W+ | ~500ms | Production |
| 8 | EMOCA v2 | **Server** | Emotion-aware encoding | (1,3,224,224) | (1,236) | ~200ms | Optional |
| 9 | SMIRK ×3 | **Server** | Expression refinement | (1,3,224,224) | (6),(300),(55) | ~150ms | Optional |
| 17 | SPECTRE | **Server** | Speech-aware expression | temporal | (1,236) | ~300ms | Optional |
| 15 | Audio2Face-3D | **Server** | Lip sync → ARKit 52 | audio | (52,) | ~100ms | Optional |
| 12 | VOCA | **Server** | Speech → vertex offsets | audio | (5023,3) | ~200ms | Optional |
| 11 | SPARK | **Server** | Real-time tracking adapt | video | FLAME params | 30fps | Experimental |
| 18 | INFERNO/EMICA | **Server** | Combined reconstruction | images | FLAME mesh | ~2s | Experimental |
| 19 | GaussianAvatars | **Server** | Gaussian splatting avatar | 24 frames | .ply | minutes | Experimental |
| 21 | FaceFormer | **Server** | Transformer speech anim | audio | (5023,3) | ~500ms | Experimental |
| 22 | Metrical-tracker | **Server** | Video face tracking | video | per-frame FLAME | ~1s/frame | Experimental |
| 20 | CoMA | **Server** | Expression autoencoder | mesh | latent | ~50ms | Experimental |
| 23 | SplattingAvatar | **Server** | Gaussian from mono video | video | .ply | minutes | Experimental |
| — | MetaHuman conform | **Unreal** | Mesh → rigged character | FLAME mesh + tex | UE asset | async | Production |
| — | Live Link Face | **Unreal** | Performance capture | camera | ARKit 52 | 30fps | Production |

## Browser Budget

| Model | ONNX Size | Notes |
|-------|-----------|-------|
| InsightFace det_10g | 16MB | Face detection |
| InsightFace w600k_r50 | 167MB | Identity matching |
| 3DDFA_V2 | 3MB | Fast alignment |
| DECA MobileNetV2 coarse | 10MB | Quick preview |
| BiSeNet | 5MB | Optional segmentation |
| FLAME data (binaries) | 15MB | Mesh topology + basis |
| **Total** | **~216MB** | Cached by Service Worker |

## Server Reconstruction Pipeline (ordered)

| Step | Model | Purpose | Required |
|------|-------|---------|----------|
| 1 | GFPGAN/ESRGAN | Photo cleanup (if low quality) | Optional |
| 2 | InsightFace w600k_r50 | Identity embedding extraction | Yes |
| 3 | MICA | Metric shape (300 dims, identity-preserving) | Yes |
| 4 | DECA ResNet50 | Coarse FLAME params (236 dims) | Yes |
| 5 | Multi-image fusion | Average params across 24 views | Yes |
| 6 | DECA Detail Decoder | Wrinkle/pore displacement map | Yes |
| 7 | Texture projection | Photo → UV albedo map | Yes |
| 8 | Package assembly | Mesh + texture + metadata | Yes |

## MetaHuman Handoff Package

```
metahuman_package/{session_id}/
├── mesh.obj                    # FLAME mesh (5023 vertices, 9976 faces)
├── albedo_1024.png             # Projected face texture
├── normal_1024.png             # Normal map from detail decoder
├── displacement_256.exr        # Wrinkle/pore displacement
├── identity.json               # FLAME params, confidence, landmarks
├── params/
│   ├── shape_300.bin           # MICA shape (300 dims)
│   ├── expression_50.bin       # Expression params
│   ├── pose_6.bin              # Head pose
│   └── camera_3.bin            # Camera params
└── metadata.json               # Pipeline version, model versions, timing
```

### Hardware Assumptions for Latency Targets
| Context | Hardware | Notes |
|---------|----------|-------|
| Browser Tier A | Desktop w/ discrete GPU, 8GB+ RAM | WebGPU preferred |
| Browser Tier B | Mobile w/ 4GB RAM | WASM fallback |
| Browser Tier C | Low-end mobile, 2GB RAM | Minimal or no local inference |
| Server warm | NVIDIA T4 (16GB VRAM) | Models pre-loaded |
| Server cold | NVIDIA T4 | +5-30s model loading |
| Unreal worker | Workstation w/ UE5.4+ | 32GB RAM recommended |

### Browser Loading Strategy
| Phase | Models Loaded | Memory | When |
|-------|--------------|--------|------|
| Cold first visit | None | 0 MB | Page load |
| Capture start | MediaPipe (WASM, <5MB) | 5 MB | Camera permission granted |
| Detection ready | + InsightFace det (16MB) | 21 MB | Lazy-loaded after MediaPipe ready |
| Alignment ready | + 3DDFA (3MB) | 24 MB | After first face detected |
| Preview ready | + DECA MBV2 (10MB) | 34 MB | After alignment stable |
| Full local | + ArcFace (167MB) + BiSeNet (5MB) | 206 MB | Only if Tier A device |
| Warmed (cached) | All from Service Worker cache | 0 MB net download | Subsequent visits |

### Server Pipeline Orchestration Rules
| Rule | Detail |
|------|--------|
| Optional step activation | Only if `pipeline_config` requests it OR auto-triggered by low input quality |
| Parallel execution | ArcFace + MICA can run in parallel; DECA coarse depends on alignment |
| Partial failure | If optional step (GFPGAN) fails, skip and continue. If core step (MICA) fails, abort job. |
| Retry policy | Core steps: 2 retries with 5s backoff. Optional: no retry. |
| Package downgrade | If detail decoder fails, produce package without displacement (mark DEGRADED) |
| Timeout | Per-step: 60s. Total job: 5 minutes. Unreal conform: 10 minutes. |

### Platform Service Responsibilities

| Service | Layer | Responsibility | Sync/Async | Developer Visible | Tenant Isolated |
|---------|-------|---------------|-----------|------------------|----------------|
| Developer Auth | Integration | API key validation, tenant resolution | Sync | Yes (API) | Yes |
| Session Service | Capture | Session creation, upload URLs | Sync | Yes (API) | Yes |
| Upload Service | Capture | Image receipt, validation | Sync | Yes (API) | Yes |
| Reconstruction Service | Server | Identity pipeline orchestration | Async | Via job status | Yes |
| Mistral QA Service | Orchestration | Quality review, decision making | Sync (internal) | Via reason codes | Yes |
| Unreal Worker | Conform | MetaHuman conform execution | Async | Via job status | Yes |
| Asset Service | Delivery | Packaging, signed URLs, CDN | Sync | Yes (API) | Yes |
| Webhook Service | Delivery | Event dispatch to developers | Async | Yes (webhooks) | Yes |
| Billing Service | Platform | Usage metering, quota enforcement | Sync | Yes (dashboard) | Yes |
| Audit Service | Platform | Decision logging, compliance | Async | Enterprise only | Yes |
