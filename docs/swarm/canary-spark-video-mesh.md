# Canary Report: SPARK Integration + Video-to-Mesh Pipeline Gap Audit

**Scout**: Canary Scout (Morphaze Swarm)
**Date**: 2026-03-30
**Severity**: HIGH -- the video-to-mesh pipeline is MORE complete than expected, but critical per-frame tracking and temporal FLAME fusion are missing from the P5 path.

---

## Part 1: Video-to-Mesh Gap Analysis

### What EXISTS (the pipeline is partially built)

The swarm **did** build a server-side video pipeline (P5). Here is the actual data flow:

```
VideoCapture.tsx (browser)
  Records 5-10s webcam video
  extractKeyFrames() -> 6 ImageData[] (224x224)
  onCapture(frames: ImageData[])
      |
      v
useAvatarPipeline.ts :: processPhotos(frames)
  Treats video frames as INDEPENDENT PHOTOS
  fuseMultiPhotoDECA(photos) -> fused FLAME params
  computeFLAMEMeshDirect(photos[0]) -> mesh
  Override shape params with fused values
      |
      v
  RESULT: mesh + texture from first frame
```

There is also a **server-side P5 path** in `packages/server/src/api/chat-generate.ts`:

```
POST /v1/chat/generate (with video attachment)
      |
      v
ingestVideo(buffer)                           -- packages/server/src/video/ingest.ts
  ffmpeg -> extract frames at 2fps as JPEGs
  Returns: ExtractedFrame[] + metadata
      |
      v
selectKeyFrames(frames)                       -- packages/server/src/video/frame-selector.ts
  Score each frame: sharpness, face size, yaw
  Select 8-16 diverse frames (>= 3 yaw bins)
  Crop to 112x112 (ArcFace) + 224x224 (DECA)
  NOTE: face detection uses CENTER-CROP HEURISTIC (real detector not wired yet)
      |
      v
fuseIdentity(fusionImages)                   -- packages/server/src/pipeline/identity-fusion.ts
  Per-image: ArcFace(512) + MICA(300) + DECA(236)
  Multi-image fusion: trimmed mean shape, outlier rejection
  FLAME forward pass -> 5023-vertex mesh
  Detail displacement map from best frontal
      |
      v
assemblePackage()                             -- packages/server/src/pipeline/package-assembly.ts
  Blender -> Mixamo -> GLB on R2
```

### What is MISSING (the critical gaps)

| Gap | Location | Severity | Description |
|-----|----------|----------|-------------|
| **G1: No per-frame face tracking** | Between frame-selector and identity-fusion | CRITICAL | Video frames are treated as independent photos. No temporal face tracking (landmarks, head pose, expression per frame). SPARK/SMIRK encoder is wired for live webcam (30fps) but NOT for offline video frames. |
| **G2: No temporal FLAME fusion** | `temporal-fusion.ts` exists but disconnected from P5 | HIGH | `TemporalFusionEngine` (EMA of 236-dim FLAME params over 30fps stream) is built for the live camera path only. P5 (video upload) does NOT use it -- jumps straight to static multi-photo fusion. |
| **G3: Center-crop heuristic in frame-selector** | `frame-selector.ts` lines 50-85 | MEDIUM | Face detection is a 60% center-crop. Real insightface_det ONNX wrapper not yet exported from `onnx-server.ts`. Works for selfies, fails for off-center video. |
| **G4: No expression/pose sequence analysis** | Nowhere in P5 | HIGH | Video contains temporal expression/pose information (talking, blinking, head turns). P5 discards all of this, treating each frame as a static portrait. |
| **G5: Browser VideoCapture disconnected from server P5** | `VideoCapture.tsx` -> `useAvatarPipeline.ts` | MEDIUM | Browser path extracts 6 frames and sends them to `processPhotos()` (client-side DECA fusion). Never hits the server P5 pipeline. Two completely separate paths that should converge. |
| **G6: Live stream path has no mesh output** | `live-stream-fusion.ts` | HIGH | Accumulates SPARK tracking frames and detects convergence, but its output is `LiveSessionState` -- raw FLAME params. There is no call to FLAME forward pass or mesh construction. |

### The IDEAL pipeline (what needs to be built)

```
Video (5-30s)
      |
      v
[1] ingestVideo() -- DONE (ffmpeg frame extraction)
      |
      v
[2] detectFaces() per frame -- GAP: needs real insightface_det wired
      |
      v
[3] SPARK/SMIRK encoder per frame -- GAP: spark-adapter is browser-only
      -> expression(50) + pose(6) + shape(100) + camera(3) + eyelids(2)
      |
      v
[4] Temporal FLAME fusion -- GAP: TemporalFusionEngine exists but for live path
      -> EMA convergence on shape, select neutral expression
      -> Angle coverage tracking (yaw bins)
      |
      v
[5] Identity fusion with MICA/ArcFace -- DONE (identity-fusion.ts)
      -> Uses best frontal + diverse angle frames
      |
      v
[6] FLAME forward -> mesh -- DONE (in identity-fusion)
[7] Detail + texture -- DONE (detail-refine + texture-projection)
[8] Package assembly -- DONE (Blender -> GLB)
```

**Steps 3 and 4 are the critical missing pieces.** The existing `SPARKAdapter` in `packages/ml-core/src/tracking/spark-adapter.ts` does per-frame SMIRK encoding at 30fps in the browser, but:
- It targets live webcam `HTMLVideoElement`, not offline video frame buffers
- It has no batch mode for processing N pre-extracted frames
- The ONNX model URL must be configured (not hardcoded)
- Server-side Python SPARK (vendor/SPARK) is not invoked by any JS code

---

## Part 2: SPARK Integration Status

### Vendor Code: PRESENT

`vendor/SPARK/` is a shallow git clone of `https://github.com/KelianB/SPARK` (main branch). It contains both subprojects:

| Component | Path | Purpose |
|-----------|------|---------|
| **MultiFLARE** | `vendor/SPARK/MultiFLARE/` | Multi-video 3D face avatar reconstruction (FLAME mesh + texture + deformations) |
| **TrackerAdaptation** | `vendor/SPARK/TrackerAdaptation/` | Adapt DECA/EMOCA/SMIRK encoders to person-specific MultiFLARE avatar |

### Model Registry Entry: PRESENT

In `configs/models/model_registry.json`, SPARK is registered:

```json
{
  "id": "spark",
  "name": "SPARK Real-Time Monocular Capture",
  "repoUrl": "https://github.com/kelianB/SPARK",
  "license": "CC-BY-NC-SA 4.0",
  "status": "APPROVED_FOR_RESEARCH_ONLY",
  "featureFlag": "ENABLE_SPARK",
  "runtimeBackend": "onnx-webgpu",
  "inputShape": "(1, 3, 224, 224)",
  "outputShape": "(1, 161)",
  "browserConsumer": "packages/ml-core/src/tracking/spark-adapter.ts"
}
```

**License warning**: CC-BY-NC-SA 4.0 = non-commercial only. Cannot be used in production SaaS without relicensing.

### TypeScript Adapter: FULLY BUILT

`packages/ml-core/src/tracking/spark-adapter.ts` (457 lines) is a complete adapter:

- Maps SPARK's `EncodedValues` (from `common_types.py`) to TypeScript `SPARKTrackingFrame`
- Runs SMIRK encoder via ONNX Runtime Web (WebGPU)
- Preprocesses frames: RGBA -> (1, 3, 224, 224) float32 normalized
- Parses all 6 output tensors: expression(50), pose(6), shape(100), camera(3), eyelids(2)
- Temporal smoothing: EMA for expression/pose, running average for shape
- Center-crop face detection (same heuristic limitation as frame-selector)

### Live Stream Fusion: BUILT

`packages/server/src/pipeline/live-stream-fusion.ts` consumes SPARK frames over binary WebSocket at 30Hz. Wire protocol is defined (280 bytes/frame). Accumulates shape, tracks yaw coverage, detects convergence.

### Weights: NOT PRESENT

`vendor/weights/spark/` does not exist. The model registry says `"presentLocally": true` but no `localPath` is set. The actual ONNX export of the SMIRK encoder has not been performed.

---

## Part 3: KelianB Repository Assessment

### Repositories

| Repo | URL | Purpose | Relevance |
|------|-----|---------|-----------|
| **SPARK** | https://github.com/KelianB/SPARK | Self-supervised personalized real-time monocular face capture (SIGGRAPH Asia 2024) | CRITICAL -- already vendored |
| **MonoFaceCompute** | https://github.com/KelianB/MonoFaceCompute | Preprocessing monocular face videos for SPARK input | HIGH -- needed for video data pipeline |
| **CVDL-Project** | https://github.com/KelianB/CVDL-Project | Computer Vision / Deep Learning project | LOW -- academic project |
| **KelianB-IMTA** | https://github.com/KelianB-IMTA | Alternate account (academic institution) | LOW |

### SPARK Architecture Deep Dive

SPARK is a **two-stage** system:

**Stage 1: MultiFLARE** -- Offline avatar reconstruction from multiple videos
- Input: Multiple monocular videos of a person (preprocessed by MonoFaceCompute)
- Process: Jointly optimizes FLAME mesh, per-vertex displacements, neural shader, blendshapes
- Output: Canonical mesh + deformer network + appearance model
- Training: ~3000 iterations on RTX A4000/A5000
- Key files: `Avatar.py`, `train.py`, `export_mesh.py`

**Stage 2: TrackerAdaptation** -- Real-time tracking via transfer learning
- Input: Pre-trained MultiFLARE avatar + encoder backbone (DECA/EMOCA/SMIRK)
- Process: Fine-tunes the encoder to predict FLAME params that match the person's MultiFLARE avatar
- Output: Person-specific real-time tracker (runs at 30fps)
- Key files: `wrapper.py` (FaceTrackerWrapper), `face_encoder.py`, `face_decoder.py`

### Dependencies

- PyTorch (training)
- FLAME 2020 model (parametric head model -- already in repo at `models/flame_raw/`)
- SMIRK encoder (already in model registry)
- EMOCA/DECA (already in model registry)
- Basel Face Model texture (BFM_to_FLAME conversion)
- nvdiffrast (differentiable rendering)
- MediaPipe (landmark detection)
- MonoFaceCompute (video preprocessing)

---

## Part 4: Mistral AI Integration for Video

### Current Mistral Architecture

`packages/server/src/mistral/orchestrator.ts` implements a 3-stage review system:

| Stage | Checkpoint | Tools Available | Video-Relevant? |
|-------|-----------|-----------------|-----------------|
| **1. Capture Review** | Are the photos sufficient? | `check_angle_coverage`, `assess_image_quality`, `request_more_photos` | YES -- can evaluate video frame selection quality |
| **2. Identity Package** | Is reconstruction good? | `compare_identity_embeddings`, `inspect_texture_quality`, `check_landmark_stability` | YES -- works on fusion output regardless of source |
| **3. Post-Conform** | Did MetaHuman conform preserve likeness? | `compare_pre_post_conform`, `measure_regional_drift` | YES -- same |

### Video-Specific Gaps in Mistral

| Gap | Description | Recommended Tool |
|-----|-------------|-----------------|
| **M1: No video quality assessment** | Mistral cannot evaluate video-specific issues (motion blur, frame rate, lighting changes across frames) | `assess_video_quality` tool |
| **M2: No frame selection review** | Mistral cannot verify that selected frames have sufficient angular diversity | Extend `check_angle_coverage` to accept video frame metadata |
| **M3: No temporal consistency check** | No tool to verify that tracked FLAME params are temporally smooth | `check_temporal_consistency` tool |
| **M4: No pose coverage guidance** | During video recording, Mistral could guide the user ("turn left more", "hold still") | Real-time guidance via WebSocket |

### What Mistral CAN Already Do for Video

1. **Capture review** already checks angle coverage -- video frames with yaw estimates can feed directly into `check_angle_coverage`
2. **Identity package review** works on the fusion output regardless of whether it came from photos or video frames
3. **The dual-review pattern** (deterministic hard rules + Mistral soft review) is sound and extensible

---

## Part 5: Consolidated Gap Analysis

### A. The EXACT Pipeline: Video Frames -> ??? -> 3D Mesh

```
WHAT EXISTS:                              WHAT IS MISSING:

[Browser VideoCapture]
  6 frames @ 224x224 ----+
                         |
[Server Video Ingest]    |
  ffmpeg @ 2fps ----+    |
                    |    |
                    v    v
              frame-selector              [G3] Real face detection (not center-crop)
              8-16 scored frames
                    |                     [G1] Per-frame SPARK/SMIRK encoding
                    |                     [G4] Temporal expression/pose analysis
                    |                     [G2] TemporalFusionEngine integration
                    v
              identity-fusion -------->   DONE (ArcFace + MICA + DECA + trimmed mean)
                    |
              FLAME forward() -------->   DONE (5023 vertices)
                    |
              detail + texture -------->  DONE
                    |
              package assembly -------->  DONE (Blender -> GLB)
```

### B. Where SPARK Fits

SPARK fills gaps G1 and G2:

1. **SMIRK Encoder** (from TrackerAdaptation) provides per-frame FLAME params at 30fps. This replaces the "treat each frame as independent photo" approach.
2. **MultiFLARE** provides the gold-standard multi-video avatar reconstruction. This is the offline equivalent of what the current pipeline approximates with multi-photo DECA fusion.
3. **TrackerAdaptation** enables person-specific fine-tuning -- the tracker learns to predict FLAME params that match a specific person's face geometry.

Integration points:
- **Short-term**: Use SMIRK encoder ONNX export for per-frame tracking in P5 (offline video), feeding temporal-fusion.ts
- **Medium-term**: Run MonoFaceCompute preprocessing + MultiFLARE training as a server-side "premium" pipeline for high-quality avatars
- **Long-term**: TrackerAdaptation for per-user real-time tracking

### C. KelianB Repos Needed

| Priority | Repo | Why |
|----------|------|-----|
| P0 | **SPARK** (already vendored) | Core tracking + reconstruction system |
| P1 | **MonoFaceCompute** | Required preprocessing for MultiFLARE input (face detection, cropping, MediaPipe landmarks per frame) |
| P2 | SMIRK (georgeretsi/smirk) | Encoder backbone used by SPARK -- already in model registry |

### D. Mistral Integration with Video

Mistral's role in the video pipeline:
1. **Pre-capture**: Could provide real-time guidance during video recording (pose prompts exist in VideoCapture.tsx but are static, not AI-driven)
2. **Post-frame-selection**: Review frame diversity, reject poor selections
3. **Post-fusion**: Existing identity package review works unchanged
4. **Video-specific tools needed**: `assess_video_quality`, `check_temporal_consistency`

### E. Recommended Implementation Order

```
Phase 1: Wire the existing pieces (1-2 weeks)
  [1.1] Export SMIRK encoder to ONNX (scripts/export_deca_to_onnx.py exists)
  [1.2] Add batch mode to SPARKAdapter.encodeFrame() for offline video frames
  [1.3] Wire TemporalFusionEngine into P5 path (between frame-selector and identity-fusion)
  [1.4] Connect browser VideoCapture to server P5 (currently goes to client-side processPhotos)

Phase 2: Real face detection (1 week)
  [2.1] Wire insightface_det ONNX model in onnx-server.ts
  [2.2] Replace center-crop heuristic in frame-selector.ts
  [2.3] Add 68-point landmark alignment

Phase 3: MonoFaceCompute integration (2 weeks)
  [3.1] Vendor MonoFaceCompute repo
  [3.2] Build Docker container for video preprocessing
  [3.3] Wire as preprocessing step before MultiFLARE

Phase 4: MultiFLARE premium path (3-4 weeks)
  [4.1] Dockerize MultiFLARE training
  [4.2] Build async job queue for multi-video avatar training
  [4.3] Export canonical mesh + deformer for web rendering

Phase 5: Mistral video tools (1 week)
  [5.1] Add assess_video_quality tool
  [5.2] Add check_temporal_consistency tool
  [5.3] Extend capture review to handle video frame metadata

Phase 6: TrackerAdaptation (2-3 weeks)
  [6.1] Fine-tune per-user tracker from MultiFLARE avatar
  [6.2] Export person-specific ONNX model
  [6.3] Hot-swap in SPARKAdapter for user's session
```

**Critical dependency chain**: Phase 1 unblocks the biggest gap (video frames treated as photos). Phase 2 improves quality. Phases 3-4 are the premium MultiFLARE path. Phase 6 is the SPARK endgame.

---

## License Risk Summary

| Component | License | Production OK? |
|-----------|---------|----------------|
| SPARK code | CC-BY-NC-SA 4.0 | NO -- research only |
| MultiFLARE (MPI code) | MPI Non-Commercial | NO -- research only |
| SMIRK encoder | CC-BY-NC-SA 4.0 | NO -- research only |
| FLAME 2023 Open | CC-BY-4.0 | YES -- with attribution |
| DECA (ibug) | MIT | YES |
| InsightFace models | Non-commercial | NO for pretrained weights |

**Action required**: For production deployment, either (a) negotiate commercial licenses with MPI/Technicolor/INRIA, or (b) use only the MIT/Apache-licensed components (DECA, FLAME Open) and train custom weights.

---

## Files Audited

- `apps/web/src/components/capture/VideoCapture.tsx` -- browser video capture
- `apps/web/src/hooks/useAvatarPipeline.ts` -- client-side pipeline (processPhotos)
- `packages/server/src/video/ingest.ts` -- ffmpeg frame extraction
- `packages/server/src/video/frame-selector.ts` -- frame scoring + selection
- `packages/server/src/video/face-crop.ts` -- face detection (heuristic)
- `packages/server/src/pipeline/identity-fusion.ts` -- multi-image fusion
- `packages/server/src/pipeline/temporal-fusion.ts` -- EMA convergence (live path)
- `packages/server/src/pipeline/live-stream-fusion.ts` -- SPARK frame accumulation
- `packages/server/src/api/chat-generate.ts` -- P5 pipeline orchestration
- `packages/ml-core/src/tracking/spark-adapter.ts` -- SPARK ONNX adapter
- `packages/sdk/src/video-utils.ts` -- SDK video methods
- `packages/server/src/mistral/orchestrator.ts` -- Mistral QA orchestrator
- `packages/server/src/mistral/tools.ts` -- Mistral tool definitions
- `configs/models/model_registry.json` -- SPARK registry entry
- `vendor/SPARK/README.md` -- upstream SPARK documentation
- `vendor/SPARK/MultiFLARE/train.py` -- MultiFLARE training entry
- `vendor/SPARK/TrackerAdaptation/adapt/wrapper.py` -- tracker architecture

Sources:
- [KelianB/SPARK on GitHub](https://github.com/KelianB/SPARK)
- [SPARK Project Page](https://kelianb.github.io/SPARK/)
- [SPARK Paper (arXiv)](https://arxiv.org/abs/2409.07984)
- [KelianB/MonoFaceCompute on GitHub](https://github.com/KelianB/MonoFaceCompute)
- [KelianB GitHub Profile](https://github.com/KelianB)
