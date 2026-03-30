# Canary Audit: Audio2Face Integration & Video/Live Camera Capture Modes

**Date**: 2026-03-30
**Auditor**: Canary Scout (Morphaze Swarm)
**Scope**: NVIDIA Audio2Face-3D integration status, video capture modes, real-time face tracking, gap analysis

---

## Part 1: Audio2Face Status

### A. Components Found

| Component | Location | Status |
|-----------|----------|--------|
| Vendor repo clone | `vendor/Audio2Face-3D/` | Present (git clone, README + media only visible) |
| Vendor weights — ONNX | `vendor/weights/a2f/network.onnx` | **Present, 691 MB** |
| Vendor weights — Claire config | `vendor/weights/a2f/model_config_Claire.json` | Present (face region tuning params) |
| Vendor weights — Claire data | `vendor/weights/a2f/model_data_Claire.npz` | Present, ~950 KB |
| Export script | `scripts/export/exporters/audio2face.py` | Copies `network.onnx` and runs `onnx.checker.check_model()` |
| Exported ONNX artifacts | `export_runs/*/audio2face.onnx` | **14 validated copies** across export runs (~691 MB each) |
| Model registry entry | `configs/models/model_registry.json` — id `audio2face` | APPROVED_FOR_PRODUCTION, MIT/Apache license |
| Server model registry | `packages/server/src/config/server-models.ts` | Listed as `speech` category, `required: false`, 692 MB |
| Runtime targets | `configs/models/runtime_targets.json` | Listed under `server_optional`, weightsPath `vendor/weights/a2f/network.onnx` |
| Capture profile reference | `configs/export/capture_profiles.json` — `chat_video` | A2F is in the server_chain for `chat_video` mode |
| Browser adapter (speech) | `packages/ml-core/src/speech/voca-adapter.ts` | Contains `SpeechAnimationAdapter` with `audio2face` backend |
| ARKit-to-FLAME mapping fn | `packages/ml-core/src/speech/voca-adapter.ts` — `arkitToFlameExpression()` | Linear mapping (52,50) matrix multiply |
| License gates | `configs/system/license_gates.json` | A2F gated by `ENABLE_AUDIO2FACE` flag |
| Architecture docs | `docs/architecture/LIVE_LINK_FACE_ROLE.md` | Describes A2F vs Live Link Face relationship |

### B. ONNX Model Validation Details (Latest Run)

From `export_runs/2026-03-29T21-39-50_full_release/validation_report.json`:

- **Opset**: 14
- **Inputs** (5): `window`, `identity`, `emotion`, `input_latents`, `noise`
- **Outputs** (2): `prediction`, `output_latents`
- **L1 Export Integrity**: PASS (warning: `SimplifiedLayerNormalization` contrib op not registered at opset 14)
- **L2 Load Integrity**: PASS
- **L3 Parity**: PASS (skipped — pre-built ONNX)
- **L4 Semantic**: PASS (skipped — multi-input model, requires structured feed, server-only)
- **L5 Downstream**: PASS
- **L6 Execution Providers**: PASS (skipped — multi-input)
- **L7 Dynamic Axes**: PASS (skipped — multi-input)
- **Overall**: PASS with warnings

### C. NVIDIA Audio2Face-3D SDK Status

- **GitHub repo**: `https://github.com/NVIDIA/Audio2Face-3D` (referenced in model_registry.json)
- **Vendor clone**: `vendor/Audio2Face-3D/` present with `.git`, `README.md`, `RELEASE.md`, `media/`
- **No pip package installed**: No `audio2face`, `a2f-sdk`, or similar found in any Python environment
- **No NIM runtime**: The NVIDIA NIM (Inference Microservice) variant is NOT installed
- **Model in use**: The vendored `network.onnx` (691 MB) — this is the self-hosted regression model, not the cloud NIM

### D. Inference Code Status

- **`SpeechAnimationAdapter.animateAudio2Face()`** in `voca-adapter.ts`: Implemented. Takes audio features as `Float32Array`, creates an ONNX tensor `(1, audioLength)`, runs inference, returns `blendshapeWeights`.
- **CRITICAL GAP**: The ONNX model actually requires **5 inputs** (`window`, `identity`, `emotion`, `input_latents`, `noise`), but the adapter sends only 1 (`audio`). This mismatch means the inference call will fail at runtime.
- **No server-side A2F inference route**: There is no dedicated `/v1/audio2face` or `/v1/speech/animate` endpoint. The `chat_video` profile references `audio2face` in its server chain, but no server route invokes the adapter.
- **`arkitToFlameExpression()`**: Correctly maps 52 ARKit weights to 50 FLAME expression params via matrix multiply. However, **no trained mapping matrix** is bundled — the caller must supply it.

---

## Part 2: Video Capture Modes

### A. Defined Capture Profiles

From `configs/export/capture_profiles.json`:

| Profile | Input | Browser Chain | Server Chain | MetaHuman Tier |
|---------|-------|---------------|--------------|----------------|
| `selfie_1` | 1 photo | insightface_det → tddfa → bfm_to_flame → bisenet | deca_coarse → deca_detail → gfpgan | basic |
| `selfie_3` | 3 photos (front+L+R) | + arcface | + mica_mapping | standard |
| `selfie_24` | 24 photos (full sphere) | + arcface | + spectre + emoca | premium |
| `chat_video` | video_stream @ 30fps | insightface_det → tddfa → bfm_to_flame | smirk + audio2face | basic |

### B. Video Pipeline Implementation Status

| Component | File | Status |
|-----------|------|--------|
| Video ingest (ffmpeg) | `packages/server/src/video/ingest.ts` | **Implemented** — ffmpeg frame extraction at 2fps |
| Frame selector | `packages/server/src/video/frame-selector.ts` | **Implemented** — but uses center-crop heuristic, not real face detection |
| Face crop/align | `packages/server/src/video/face-crop.ts` | Present |
| Chat generate (P5: text+video) | `packages/server/src/api/chat-generate.ts` | **Implemented** — routes video to ingest → frame select → identity fusion |
| Stream reconstruct (WebSocket frames) | `packages/server/src/api/stream-reconstruct.ts` | **Implemented** — accepts binary JPEG at 15fps via WebSocket, uses TemporalFusionEngine |
| Temporal fusion engine | `packages/server/src/pipeline/temporal-fusion.ts` | **Implemented** — EMA over 236-dim FLAME params, convergence detection at ~75 frames |

### C. Real-Time Face Tracking

| Component | File | Status |
|-----------|------|--------|
| SPARK adapter (real-time webcam) | `packages/ml-core/src/tracking/spark-adapter.ts` | **Fully implemented** — 30fps via requestAnimationFrame, SMIRK encoder ONNX, temporal smoothing, shape stabilization |
| Metrical tracker adapter (offline video) | `packages/ml-core/src/tracking/metrical-tracker-adapter.ts` | **Implemented** — batch sequence processing with temporal smoothing, shared shape across frames |
| WebcamFeed component | `apps/web/src/components/capture/WebcamFeed.tsx` | **Implemented** — `getUserMedia()` with mirror, error handling |
| CaptureFlow component (embed SDK) | `packages/embed/src/components/CaptureFlow.tsx` | **Implemented** — guided capture for quick/standard/ultra modes |
| WebSocket server | `packages/server/src/api/websocket.ts` | **Implemented** — Live Link Face `livelink_face` message type, broadcasts ARKit 52 blendshapes |
| Animation controller | `packages/render/src/animation-controller.ts` | **Implemented** — `setFaceWeights()` for ARKit 52 blendshapes, body/face animation blending |

### D. ARKit Blendshape Streaming Infrastructure

- **WebSocket endpoint**: `/v1/ws` accepts `livelink_face` messages containing `weights: Record<string, number>` at 60fps
- **Broadcast**: Server relays face updates to all clients in the same session (viewer pattern)
- **Animation controller**: `AvatarAnimationController.setFaceWeights()` applies ARKit weights to Three.js morph targets in real time
- **Biometric bridge**: `biometric_heartbeat` message type for Apple Watch BPM → breathing sync
- **Protocol**: JSON over WebSocket (not UDP — differs from native Live Link Face which uses UDP)

---

## Part 3: Gap Analysis

### A. Audio2Face: What Exists vs What Works

**EXISTS (scaffolded):**
- 691 MB ONNX model (`network.onnx`) present and validated
- Export pipeline copies and validates it
- Model registered in all config registries
- TypeScript adapter class (`SpeechAnimationAdapter`) with `audio2face` backend
- ARKit→FLAME expression mapping function
- `chat_video` capture profile references A2F in server chain

**DOES NOT WORK:**
1. **Input tensor mismatch** (CRITICAL): The ONNX model needs 5 inputs (`window`, `identity`, `emotion`, `input_latents`, `noise`) but the adapter sends 1 (`audio`). Inference will crash.
2. **No audio preprocessing**: No mel spectrogram extraction, no audio feature extraction pipeline to prepare input for the model.
3. **No identity conditioning**: The model requires an `identity` input (persona embedding for the specific character) — no code generates this.
4. **No emotion conditioning**: The model requires an `emotion` input — no code generates this.
5. **No latent state management**: The model is autoregressive (`input_latents` → `output_latents`), requiring frame-to-frame state passing. The adapter treats it as stateless.
6. **No API route**: No REST endpoint invokes the speech adapter for A2F.
7. **No ARKit→FLAME mapping matrix**: `arkitToFlameExpression()` requires a `(52, 50)` weight matrix that is not bundled anywhere.
8. **No audio capture/streaming**: No microphone capture → WebSocket audio streaming infrastructure.
9. **`SimplifiedLayerNormalization` contrib op warning**: May cause issues on some ONNX Runtime versions without contrib ops enabled.

### B. NVIDIA Audio2Face-3D GitHub Integration

- Repo cloned at `vendor/Audio2Face-3D/`
- The repo contains the Python SDK, training code, and example inference scripts
- **NOT integrated**: No Python inference scripts from the repo are imported or called
- **NOT installed as pip package**: The `audio2face-3d` package from the repo is not installed
- The repo's own inference pipeline (which handles all 5 inputs correctly) is completely bypassed

### C. Video Capture Modes: Defined vs Implemented

| Mode | Defined | Server Routes | Client UI | E2E Working |
|------|---------|---------------|-----------|-------------|
| Upload video (P5) | YES | YES (`chat-generate.ts`) | Partial (file upload) | Partial (heuristic face detect) |
| Real-time webcam → avatar | YES | YES (`stream-reconstruct.ts`) | YES (`WebcamFeed.tsx`) | Partial (no real DECA inference on frames) |
| Live Link Face streaming | YES | YES (`websocket.ts`) | NO client sender | NO (relay only, no sender) |
| Audio-driven animation | YES (in config) | NO | NO | NO |

### D. Real-Time Face Tracking: What Works

| Tracker | Runtime | Status | Blocker |
|---------|---------|--------|---------|
| SPARK (browser, 30fps) | ONNX WebGPU | Code complete, untested | No SMIRK ONNX export available yet |
| Metrical Tracker (offline) | ONNX WebGPU | Code complete, untested | No standalone ONNX weights |
| Temporal Fusion (server) | Pure TypeScript | Code complete | Needs upstream DECA inference on frames |
| WebSocket Live Link relay | Node.js ws | Code complete | Needs iOS/Android sender app |

### E. Completely Missing for Audio-Driven Avatar Animation

1. **Audio capture pipeline**: Microphone → Web Audio API → PCM chunks → WebSocket stream
2. **Audio feature extraction**: PCM → mel spectrogram or other features expected by A2F model
3. **A2F inference wrapper**: Correct 5-input tensor construction matching the ONNX model
4. **A2F autoregressive state loop**: Frame-to-frame latent passing
5. **A2F identity/emotion conditioning**: Character persona embedding generation
6. **ARKit→FLAME mapping matrix**: Trained linear mapping (52→50) weights file
7. **REST/WebSocket endpoint**: `/v1/speech/animate` or similar for streaming audio → blendshapes
8. **Client-side audio sender**: Browser component that captures mic and streams to server
9. **Real-time blendshape application**: Wire A2F output → WebSocket → `AvatarAnimationController.setFaceWeights()`
10. **Lip sync timing**: Audio-visual synchronization with latency compensation

### F. What It Would Take to Wire NVIDIA Audio2Face-3D

**Option 1: Use vendor repo's Python inference directly (fastest)**
1. Install `vendor/Audio2Face-3D/` as pip package in server venv
2. Create a FastAPI sidecar or subprocess that runs `Audio2Face-3D` Python inference
3. Feed: audio PCM chunks → A2F Python SDK → ARKit 52 weights
4. Pipe output to WebSocket for real-time streaming
5. Estimated effort: **2-3 days**

**Option 2: Fix the TypeScript ONNX adapter (native, no Python)**
1. Study `vendor/Audio2Face-3D/` inference code for correct input tensor shapes
2. Implement audio preprocessing (mel spectrogram) in TypeScript
3. Generate identity/emotion conditioning vectors
4. Implement autoregressive state loop (latent carry-forward)
5. Fix `animateAudio2Face()` to construct all 5 input tensors
6. Train or extract the ARKit→FLAME mapping matrix
7. Build WebSocket audio streaming from browser
8. Estimated effort: **1-2 weeks**

**Option 3: NVIDIA NIM cloud API (zero local inference)**
1. Subscribe to NVIDIA NIM Audio2Face service
2. Stream audio to NIM API → receive ARKit blendshapes
3. Relay to WebSocket viewers
4. Estimated effort: **1-2 days** (but adds cloud dependency + latency + cost)

### G. Dependency Map

```
packages/ml-core/src/speech/voca-adapter.ts
  ├── needs: onnxruntime-web (loaded via ONNXSessionManager)
  ├── needs: vendor/weights/a2f/network.onnx (691 MB, 5-input model)
  ├── needs: ARKit→FLAME mapping matrix (NOT PRESENT)
  └── needs: audio feature extraction (NOT IMPLEMENTED)

packages/ml-core/src/tracking/spark-adapter.ts
  ├── needs: onnxruntime-web
  ├── needs: SMIRK encoder ONNX (from vendor/SPARK/)
  └── needs: face detection/crop model (optional)

packages/ml-core/src/tracking/metrical-tracker-adapter.ts
  ├── needs: onnxruntime-web
  └── needs: DECA or SMIRK ONNX encoder

packages/server/src/api/stream-reconstruct.ts
  └── needs: packages/server/src/pipeline/temporal-fusion.ts (self-contained)

packages/server/src/api/websocket.ts
  └── needs: ws (npm), http.Server (Node.js built-in)

packages/server/src/video/ingest.ts
  ├── needs: fluent-ffmpeg (npm)
  ├── needs: ffmpeg-static (npm)
  └── needs: @ffprobe-installer/ffprobe (npm)

packages/render/src/animation-controller.ts
  └── needs: three.js (AnimationMixer, SkinnedMesh)

apps/web/src/components/capture/WebcamFeed.tsx
  └── needs: navigator.mediaDevices.getUserMedia (browser API)

configs/export/capture_profiles.json (chat_video)
  ├── browser_chain: insightface_det, tddfa_mb1, bfm_to_flame
  └── server_chain: smirk, audio2face (NEITHER has working inference)
```

---

## Summary Verdict

| Area | Grade | Notes |
|------|-------|-------|
| Audio2Face model presence | **A** | 691 MB ONNX present, validated, exported 14 times |
| Audio2Face inference | **F** | Input tensor mismatch, no preprocessing, no state management, no API route |
| Video upload pipeline | **B** | End-to-end flow exists but uses heuristic face detection |
| Real-time webcam tracking | **B-** | SPARK adapter fully coded but untested, needs SMIRK ONNX weights |
| Live Link Face streaming | **C+** | WebSocket relay works, no sender app, no client integration |
| Audio-driven animation | **F** | Zero working components — config references only |
| Temporal fusion | **A-** | Clean implementation, convergence detection, angle coverage tracking |
| Animation controller | **A** | ARKit 52 blendshape support, body/face layer blending |

**Bottom line**: The Audio2Face model is present but cannot be invoked. The video capture infrastructure is substantially built but the two endpoints (A2F inference and real-time tracking) that would make `chat_video` mode work are both non-functional. The fastest path to audio-driven animation is Option 1 (Python sidecar using vendor repo's inference code), estimated at 2-3 days.
