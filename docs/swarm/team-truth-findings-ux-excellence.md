# Product Truth + ML Pipeline Audit Findings

**Domain Agent:** ux-excellence (PRODUCT_TRUTH + ML_PIPELINE)
**Audit Date:** 2026-03-30
**Auditor Model:** Claude Opus 4.6 (1M context)
**Severity Scale:** CRITICAL / HIGH / MEDIUM / LOW / INFO

---

## Executive Summary

The Morphaze avatar product has **three CRITICAL product-truth violations** where the software actively misleads users:

1. **Shape parameters are PSEUDO-RANDOM**, not derived from the user's photo via ML inference. The avatar does NOT match the user's face.
2. **Verification scores are HARDCODED** (75% / 85% / 98.5%) based solely on which capture mode the user selects. No actual identity verification runs.
3. **Face detection has a silent fallback** that unconditionally sets `faceDetected(true)` on any error, meaning users can proceed with non-face images.

Additionally, the landing page claims ("photorealistic 3D avatars from a single selfie", "52 ARKit Weights", "ONNX Runtime") describe capabilities that are **not connected in the live pipeline**. Well-engineered ML modules (DECA encoder, ArcFace identity encoder, MediaPipe detector, FLAME forward model, tiered verification loop, DreamID verifier) exist in `packages/` but are **never invoked** by the actual `useAvatarPipeline` hook that powers the product.

---

## CRITICAL Findings

### CHK-TRUTH-0001 | CRITICAL | Shape Parameters Are Pseudo-Random, Not Photo-Derived

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` lines 182-194
**Evidence:**
```typescript
const seed = hashImageData(photo);
for (let i = 0; i < Math.min(10, NUM_SHAPE); i++) {
  shapeParams[i] = pseudoRandom(seed + i) * 1.5 - 0.75; // [-0.75, 0.75]
}
exprParams[0] = 0.1;  // Slight smile
exprParams[1] = 0.05;
```
**Finding:** The `computeFLAMEMeshDirect()` function (the ONLY function called by `processPhoto()`) generates shape params from a hash of sampled pixel values fed through `Math.sin()`. Only 10 of 100 shape params are set, and they are bounded to [-0.75, 0.75] (well below the typical DECA range of [-3, 3]). Expression is hardcoded to a slight smile. The result is a near-template mesh with minor random perturbation that does NOT match the user's facial geometry.

**Impact:** The core product promise ("Create photorealistic 3D avatars from a single selfie") is false. Every user gets essentially the same generic face mesh with trivial random noise.

**Remediation:**
1. Connect `DECACoarseEncoder` (at `packages/ml-core/src/deca/coarse-encoder.ts`) to the pipeline. The encoder is fully implemented with proper ONNX inference, image preprocessing, and FLAME param decomposition.
2. Use `FaceLandmarkDetector.cropFace()` to extract a 224x224 face crop from the photo.
3. Feed the crop through `DECACoarseEncoder.preprocessImage()` then `.encode()` to get real FLAME parameters.
4. Pass those params to the FLAME forward model instead of random values.

---

### CHK-TRUTH-0002 | CRITICAL | Verification Scores Are Hardcoded Per Mode

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` line 672
**Evidence:**
```typescript
verificationScore: mode === "quick" ? 75 : mode === "standard" ? 85 : 98.5,
```
**Finding:** The verification score displayed to the user is a constant chosen by capture mode selection, NOT computed by any identity comparison. No ArcFace encoding, no cosine similarity, no verification loop runs. The user sees "98.5% likeness" (Ultra mode) regardless of whether the avatar looks anything like them.

**Impact:** Users are shown fabricated quality metrics. This is consumer deception. The `TieredVerifier` class (at `packages/ml-core/src/identity/tiered-verification.ts`) with its DreamID verification loop, gradient-based shape optimization, and escalation chain is fully implemented but never called.

**Remediation:**
1. After generating FLAME params (from real DECA inference), run `TieredVerifier.verify()` with the selfie and shape params.
2. Use the identity similarity score from ArcFace as the displayed likeness percentage.
3. If the score is below threshold, run the optimization loop (already implemented) to improve shape params.
4. Display the real computed score, not a constant.

---

### CHK-TRUTH-0003 | CRITICAL | Face Detection Fallback Silently Accepts Any Image

**File:** `apps/web/src/components/capture/SinglePhotoCapture.tsx` lines 69-77
**Evidence:**
```typescript
} catch (err) {
  console.warn("[Morphaze] Face detection failed, allowing capture:", err);
  setFaceDetected(true); // Graceful fallback
  setDetectionError(null);
}
} else {
  // Detector not available, allow capture
  setFaceDetected(true);
}
```
**Finding:** If MediaPipe face detection throws any error, the component silently sets `faceDetected(true)` and hides the error. Also if the detector fails to initialize (line 30-33), `detectorReady` is set to true anyway, meaning face detection is silently disabled. A user could upload a photo of a tree and proceed to "Create Avatar."

**Impact:** The green "Face detected" badge and the enabled "Create Avatar" button represent false confirmations that a face was found.

**Remediation:**
1. On detection error, set `faceDetected(false)` and show a user-friendly error: "Face detection is temporarily unavailable. Please try again."
2. On detector init failure, clearly indicate to the user that quality may be reduced: "Running in basic mode -- face detection unavailable."
3. Do NOT enable the "Create Avatar" button unless a face is genuinely confirmed or the user explicitly acknowledges reduced quality.

---

## HIGH Findings

### CHK-TRUTH-0004 | HIGH | DECA Encoder Exists But Is Not Connected to Pipeline

**Files:**
- `packages/ml-core/src/deca/coarse-encoder.ts` (fully implemented, 122 lines)
- `packages/ml-core/src/deca/param-decomposer.ts` (fully implemented, 71 lines)
- `packages/ml-core/src/runtime/onnx-loader.ts` (fully implemented, 218 lines)

**Finding:** A complete DECA coarse encoder exists with proper ONNX Runtime Web integration, image preprocessing (RGBA HWC to RGB CHW normalized), and FLAME parameter decomposition (236-dim: shape100 + tex50 + expr50 + pose6 + cam3 + light27). However, `useAvatarPipeline.ts` imports NONE of these -- it uses the local `computeFLAMEMeshDirect()` function with pseudo-random params instead.

**Remediation:** Import `DECACoarseEncoder` in `useAvatarPipeline.ts` and invoke `.load()` during initialization and `.encode()` during `processPhoto()`.

---

### CHK-TRUTH-0005 | HIGH | Identity Encoder (ArcFace) Exists But Is Never Used

**File:** `packages/ml-core/src/identity/identity-encoder.ts` (142 lines, fully implemented)

**Finding:** Complete ArcFace ONNX adapter with 112x112 input preprocessing, L2 normalization, cosine similarity computation -- faithfully ported from InsightFace source. The `IdentityEncoder` is referenced by `DreamIDVerifier` and `TieredVerifier` but the hook never instantiates any of these.

**Remediation:** Integrate into the pipeline after mesh generation to compute real likeness scores.

---

### CHK-TRUTH-0006 | HIGH | DreamID Verification Loop Exists But Is Never Called

**File:** `packages/ml-core/src/identity/dreamid-verifier.ts` (289 lines)

**Finding:** A complete identity verification and optimization loop with zeroth-order gradient optimization (finite differences), momentum SGD, ArcFace comparison, multi-view verification. All of this code is dead in production.

**Remediation:** Wire into the pipeline after DECA inference completes.

---

### CHK-TRUTH-0007 | HIGH | TieredVerifier (Quick/Standard/Ultra/Server) Never Instantiated

**File:** `packages/ml-core/src/identity/tiered-verification.ts` (397 lines)

**Finding:** Elaborate tiered system with corrective actions per loop, escalation chain, ReStyle integration, progress callbacks. The CaptureModeTabs UI references the same tiers (>=75%, >=85%, >=98.5%) but the thresholds are cosmetic -- the hook hardcodes the scores.

**Remediation:** Connect to pipeline; use real verification scores from TieredVerifier.

---

### CHK-TRUTH-0008 | HIGH | Pipeline Orchestrator (packages/avatar/src/pipeline.ts) Never Used

**File:** `packages/avatar/src/pipeline.ts` (224 lines)

**Finding:** A proper `AvatarPipeline` class exists that coordinates Web Workers for ML inference and mesh building. It creates `mlWorker` and `meshWorker`, posts messages for face detection, FLAME param prediction, mesh construction, and texture generation. The React hook does NOT use this class -- it directly calls `computeFLAMEMeshDirect()` on the main thread.

**Remediation:** Either use `AvatarPipeline` class directly or port its worker-based architecture into the hook.

---

### CHK-TRUTH-0009 | HIGH | Landing Page Claims "photorealistic 3D avatars from a single selfie"

**File:** `apps/web/src/app/page.tsx` line 423

**Finding:** The hero section states: "Create photorealistic 3D avatars from a single selfie." The product does not create photorealistic avatars -- it generates a near-template FLAME mesh with random noise and projects the user's photo as a texture. The geometry does not resemble the user.

**Remediation:** Either make the claim true (connect ML pipeline) or change copy to accurately describe current capabilities: "Generate a 3D face mesh from a selfie template."

---

### CHK-TRUTH-0010 | HIGH | Feature Pill "52 ARKit Weights" Is Misleading

**File:** `apps/web/src/app/page.tsx` line 437

**Finding:** The landing page shows "52 ARKit Weights" as a feature badge. In reality:
- `computeFLAMEMeshDirect()` returns `blendshapes: new Map()` (empty map, line 279).
- The GLB export creates 3 synthetic morph targets ("jawOpen", "eyeBlinkLeft", "eyeBlinkRight") with epsilon-scale deltas (`1e-6`) purely to survive export (page.tsx lines 79-95).
- No real ARKit blendshape weights are computed from the FLAME model.

**Remediation:** Either implement real ARKit blendshape mapping from FLAME expression parameters or remove the claim.

---

### CHK-TRUTH-0011 | HIGH | ViewportOverlay Defaults to 98.5% Likeness

**File:** `apps/web/src/components/editor/ViewportOverlay.tsx` line 30

**Evidence:**
```typescript
likenessScore = 98.5,
```
**Finding:** The viewport overlay defaults to showing "Ultra Mode -- 98.5% Likeness" unless explicitly overridden. This prop default means even if the score is not passed, users see a fabricated metric.

**Remediation:** Set default to `null` or `0` and only display when a real score is computed.

---

### CHK-TRUTH-0012 | HIGH | Export Claims "2.4M Polygons" -- Actual Count Is ~30K

**File:** `apps/web/src/components/export/ExportDialog.tsx` line 83

**Evidence:**
```typescript
polygons = '2.4M',
```
**Finding:** The FLAME model has 9,976 triangles (faces.bin = 59,856 bytes / 6 bytes per face). At ~30K triangles total, the "2.4M POLYGONS" stat in the export dialog is inflated by ~80x.

**Remediation:** Compute actual polygon count from the mesh data: `result.faces.length / 3`.

---

### CHK-TRUTH-0013 | HIGH | VRM and FBX Export Listed as "Coming Soon" -- May Be Misleading

**File:** `apps/web/src/components/export/ExportDialog.tsx` lines 48-49

**Finding:** VRM and FBX formats are shown in the export dialog as "Coming Soon" and are non-clickable. While labeled correctly as coming soon, their presence in the export UI could give users the impression the product is close to supporting them.

**Remediation:** INFO-level. Acceptable if roadmap is genuine. Consider removing if no timeline exists.

---

### CHK-TRUTH-0014 | HIGH | "Browser-Native Processing" Claim Partially True

**File:** `apps/web/src/app/page.tsx` line 564

**Evidence:** "No GPU server required. Full avatar pipeline runs in your browser via WebGPU and ONNX Runtime."

**Finding:** While the FLAME forward model does run in-browser (it is pure math), the actual ML inference (DECA, ArcFace) does NOT run because it is not connected. The pipeline uses `Math.sin()` pseudo-random, not ONNX Runtime. The claim of "WebGPU and ONNX Runtime" processing is false for the current implementation.

**Remediation:** Connect ONNX models to make this claim true, or change copy to "FLAME mesh generation runs in your browser."

---

## MEDIUM Findings

### CHK-TRUTH-0015 | MEDIUM | No DECA ONNX Model File Present

**Finding:** `models/` contains only `tddfa_mb1.onnx` (3DDFA alignment model). No `deca_coarse_fp16.onnx` or ArcFace model exists locally. The `DECACoarseEncoder` references a model URL that would be fetched from Cloudflare R2, but there is no evidence the model is hosted.

**Remediation:** Export and host the DECA MobileNetV2 ONNX model (~10MB). The encoder code is ready to consume it.

---

### CHK-TRUTH-0016 | MEDIUM | Texture Projection Uses Default Camera Params

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` line 260

**Evidence:**
```typescript
const cameraParams = { scale: 1.0, tx: 0, ty: 0 };
```
**Finding:** Texture projection uses hardcoded orthographic camera parameters instead of the DECA-predicted camera (scale, tx, ty). Since DECA inference does not run, there are no predicted camera params. This means the photo-to-UV mapping is approximate at best.

**Remediation:** Once DECA is connected, pass the predicted `camera` params to `projectTextureUV()`.

---

### CHK-TRUTH-0017 | MEDIUM | FLAME Data Loaded Twice Redundantly

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` lines 162-168, 639-646

**Finding:** `computeFLAMEMeshDirect()` loads FLAME binary data, then `processPhoto()` immediately loads the same data again for the cache. IndexedDB caching mitigates the network cost but there is unnecessary duplication.

**Remediation:** Refactor to load once and share the ArrayBuffers.

---

### CHK-TRUTH-0018 | MEDIUM | Skeleton Joint Count Is 0 in Export

**File:** `apps/web/src/components/export/ExportDialog.tsx` line 83

**Evidence:**
```typescript
joints = 0,
```
**Finding:** The export dialog shows "Skeleton: None" (joints=0). The FLAME model has 5 joints (root, neck, jaw, left_eye, right_eye) with LBS weights, but the GLB export does not include a skeleton. This is technically accurate but undercuts the product's claims of avatar utility.

**Remediation:** INFO-level for now. Export skeleton data from FLAME if skeletal animation is desired.

---

### CHK-TRUTH-0019 | MEDIUM | ProcessingChoreography Shows "Verifying Identity" Stage

**File:** `apps/web/src/components/ProcessingChoreography.tsx` lines 69-75

**Finding:** The processing animation includes a "Verifying Identity" stage with the description "Validating likeness accuracy." No identity verification actually occurs. The status is set to "verifying-identity" in the hook (line 664) for non-quick modes but no verification runs -- just a state update followed by setting a hardcoded score.

**Remediation:** Remove the "Verifying Identity" stage from the choreography until real verification is implemented, or add a disclaimer.

---

### CHK-TRUTH-0020 | MEDIUM | "Fitting Parameters" Stage Does Not Fit Parameters

**File:** `apps/web/src/components/ProcessingChoreography.tsx` line 47

**Finding:** The "Fitting Parameters" stage description says "Computing 3D shape from 2D features." The pipeline never transitions to `predicting-params` as a real ML step -- it just sets the status string (hook line 629) and then calls `computeFLAMEMeshDirect()` which uses random params.

**Remediation:** Connect DECA inference to make this stage meaningful.

---

### CHK-TRUTH-0021 | MEDIUM | Idle Animation Morph Targets Are Epsilon-Scale Fakes

**File:** `apps/web/src/app/page.tsx` lines 76-95

**Evidence:**
```typescript
const deltas = new Float32Array(vertexCount * 3);
deltas[1] = 1e-6; // minimal non-zero to survive export
```
**Finding:** The GLB export creates "idle animation" morph targets (jawOpen, eyeBlinkLeft, eyeBlinkRight) but they are zero-vectors with a single 1e-6 value to prevent culling. The animation data (breathing cycle) references these morph targets but they produce no visible deformation.

**Remediation:** Compute real morph target deltas from FLAME expression blendshapes. The FLAME model data (`exprdirs.bin`) contains the actual expression basis vectors.

---

### CHK-TRUTH-0022 | MEDIUM | Gaussian Splatting Toggle in ViewportOverlay Is Non-Functional

**File:** `apps/web/src/components/editor/ViewportOverlay.tsx` line 47

**Finding:** The viewport shows a "Gaussian Splatting ON/OFF" toggle. There is no Gaussian splatting implementation in the codebase. The toggle is purely cosmetic.

**Remediation:** Remove the toggle until Gaussian splatting is implemented, or label as "Coming Soon."

---

### CHK-TRUTH-0023 | MEDIUM | FLAME Forward Model Is Correct (Positive Finding)

**Files:**
- `packages/flame/src/flame-model.ts` (300 lines)
- `packages/flame/src/flame-ops.ts` (401 lines)

**Finding (PASS):** The FLAME forward model implementation is mathematically sound. Correctly implements:
- Shape blendshapes via PCA coefficients x shapedirs
- Expression blendshapes via PCA coefficients x exprdirs
- Joint regression via J_regressor
- Rodrigues rotation (axis-angle to rotation matrix)
- Pose-dependent corrective blendshapes
- Linear Blend Skinning (LBS) with forward kinematics
- Parameter sanitization (NaN/Inf replacement, clamping to +/-5 for shape, +/-pi for pose)

The binary FLAME data files are present and correctly sized (5023 vertices, 9976 faces, 100 shape params, 50 expression params). This implementation would produce correct results IF given real FLAME parameters from DECA.

---

### CHK-TRUTH-0024 | MEDIUM | MediaPipe Face Detector Implementation Is Correct (Positive Finding)

**File:** `packages/ml-core/src/mediapipe/face-detector.ts` (194 lines)

**Finding (PASS):** The `FaceLandmarkDetector` correctly initializes MediaPipe FaceLandmarker with proper configuration (GPU delegate, 468 landmarks, blendshapes enabled, transformation matrices). The `detect()` method processes results correctly and the `cropFace()` static method properly extracts face regions with padding. The code is wired into `SinglePhotoCapture.tsx` and DOES run when MediaPipe initializes successfully. The bug is only in the error fallback path.

---

### CHK-TRUTH-0025 | MEDIUM | DECA Coarse Encoder Implementation Is Correct (Positive Finding)

**File:** `packages/ml-core/src/deca/coarse-encoder.ts` (122 lines)

**Finding (PASS):** The encoder correctly creates ONNX tensors, runs inference, and decomposes the 236-dim output vector. Image preprocessing (RGBA HWC to RGB CHW normalized [0,1]) is correct per DECA conventions. This code would work if connected to a hosted ONNX model.

---

### CHK-TRUTH-0026 | MEDIUM | ArcFace Identity Encoder Is Correctly Ported (Positive Finding)

**File:** `packages/ml-core/src/identity/identity-encoder.ts` (142 lines)

**Finding (PASS):** Faithfully ports InsightFace ArcFace preprocessing: 112x112 input, (pixel - 127.5) / 127.5 normalization, 512-dim L2-normalized output. Cosine similarity computation matches the vendor code.

---

### CHK-TRUTH-0027 | MEDIUM | Texture Projection Algorithm Is Geometrically Sound (Positive Finding)

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` lines 300-408

**Finding (PASS):** The `projectTextureUV()` function correctly implements:
- Orthographic projection of 3D FLAME vertices to 2D image space
- Backface culling via cross product
- Triangle rasterization in UV-texture space
- Barycentric coordinate interpolation
- Photo pixel sampling and UV-map writing

The algorithm would produce good textures with accurate camera params from DECA.

---

### CHK-TRUTH-0028 | MEDIUM | Non-Commercial License Models Used in Production Path

**File:** `packages/ml-browser/src/index.ts` lines 160-196

**Finding:** The ArcFace model (`insightface_arcface` / w600k_r50) is listed in NON_COMMERCIAL_MODELS. The `assertCommercialSafe()` guard exists but is only a runtime check. If identity verification is connected, the product would need a commercial InsightFace license.

**Remediation:** Obtain InsightFace commercial license before deploying ArcFace, or use an open-license alternative.

---

## LOW Findings

### CHK-TRUTH-0029 | LOW | hashImageData Samples Too Sparsely

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` lines 443-451

**Finding:** The hash function samples every 1000th pixel (stride 4000 in RGBA data). For a 224x224 image (200,704 bytes), this yields only ~50 samples. Different face photos could produce the same hash, leading to identical "random" shape params.

**Remediation:** Irrelevant once real DECA inference is connected. If pseudo-random params are kept as a fallback, use a denser hash.

---

### CHK-TRUTH-0030 | LOW | pseudoRandom Function Has Poor Distribution

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` lines 454-457

**Evidence:**
```typescript
function pseudoRandom(seed: number): number {
  let x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}
```
**Finding:** This is a common GLSL shader hash function used for procedural noise. It has known clustering at certain seed ranges and is inappropriate for generating face shape parameters.

**Remediation:** Irrelevant once real inference is connected.

---

### CHK-TRUTH-0031 | LOW | IndexedDB Cache Version Not Bumped Between Schema Changes

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` line 65

**Finding:** `FLAME_CACHE_VERSION = 1` with no migration logic. If the cache schema changes, stale data could persist.

**Remediation:** Add version bump logic or cache invalidation.

---

### CHK-TRUTH-0032 | LOW | Saved Avatar State Stores Full Texture as JSON Array

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` lines 488-495

**Finding:** A 512x512 RGBA texture (1MB) is converted to a JSON number array (`Array.from(texture)`) and stored in IndexedDB as a UTF-8 encoded string. This inflates storage by ~3x vs storing the raw ArrayBuffer.

**Remediation:** Store texture as ArrayBuffer directly in IndexedDB.

---

### CHK-TRUTH-0033 | LOW | shapedirs Index Order May Be Transposed

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` line 203 vs `packages/flame/src/flame-model.ts` line 188

**Finding:** The hook indexes shapedirs as `shapedirs[i * NUM_VERTS * 3 + v]` (param-major), while the FLAME model class indexes as `shapedirs[(vi * 3 + axis) * N_S + d]` (vertex-major). These imply different memory layouts. Only one can be correct for the exported binary data.

**Remediation:** Verify the binary layout of `shapedirs.bin` against the export script. The FLAME model class layout matches the documented export format.

---

### CHK-TRUTH-0034 | LOW | Capture Mode "Quick" Skips Verification Stage UI

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` lines 663-665

**Evidence:**
```typescript
if (mode !== "quick") {
  setState((s) => ({ ...s, status: "verifying-identity", progress: 90 }));
}
```
**Finding:** Quick mode skips the "verifying identity" progress stage but still hardcodes a score of 75. The user sees a score without any verification UI step.

**Remediation:** Low priority. Will be fixed when real verification is connected.

---

## INFO Findings

### CHK-TRUTH-0035 | INFO | FLAME Binary Data Is Genuine and Correctly Sized

**Evidence:** `models/flame/` contains all required FLAME 2023 Open binary files:
- `v_template.bin`: 60,276 bytes = 5023 * 3 * 4 (Float32) -- CORRECT
- `shapedirs.bin`: 6,027,600 bytes = 5023 * 3 * 100 * 4 -- CORRECT
- `exprdirs.bin`: 3,013,800 bytes = 5023 * 3 * 50 * 4 -- CORRECT
- `posedirs.bin`: 2,169,936 bytes = 36 * 15069 * 4 -- CORRECT
- `faces.bin`: 59,856 bytes = 9976 * 3 * 2 (Int16) -- CORRECT
- `J_regressor.bin`: 100,460 bytes = 5 * 5023 * 4 -- CORRECT
- `lbs_weights.bin`: 100,460 bytes = 5023 * 5 * 4 -- CORRECT
- `parents.bin`: 20 bytes = 5 * 4 (Int32) -- CORRECT

**Finding (PASS):** The FLAME model data is genuine and correctly sized for FLAME 2023 Open topology.

---

### CHK-TRUTH-0036 | INFO | 3DDFA ONNX Model Present

**Finding:** `models/tddfa_mb1.onnx` exists (3DDFA V2 MobileNet backbone). This is the alignment model referenced in the progressive load plan but not used in the current pipeline.

---

### CHK-TRUTH-0037 | INFO | FLAME Forward Model (flame-model.ts) Uses Correct FLAMEModelData

**Finding:** The `FLAMEModel.forward()` method correctly accepts `FLAMEModelData` with all binary arrays and performs the standard FLAME forward pass including shape blendshapes, expression blendshapes, joint regression, Rodrigues rotation, pose corrective blendshapes, and LBS skinning.

---

### CHK-TRUTH-0038 | INFO | ONNX Session Manager Has Integrity Verification

**File:** `packages/ml-core/src/runtime/onnx-loader.ts` lines 195-208

**Finding (PASS):** SHA-256 integrity verification is implemented for downloaded ONNX models. Models are only cached after integrity verification passes. This is a good security practice.

---

### CHK-TRUTH-0039 | INFO | Device Capability Detection Is Well-Structured

**File:** `packages/ml-core/src/runtime/fallback-strategy.ts`

**Finding (PASS):** Proper three-tier fallback (WebGPU -> WebGL -> WASM) with device memory and GPU probe detection. Ready for use once ML pipeline is connected.

---

### CHK-TRUTH-0040 | INFO | Progressive Model Loading Strategy Is Sound

**File:** `packages/ml-browser/src/index.ts` lines 91-108

**Finding (PASS):** Well-designed 6-phase progressive loading that starts with MediaPipe (~5MB), adds detection, alignment, preview, and full identity models based on device tier. Not connected to the pipeline.

---

### CHK-TRUTH-0041 | INFO | Commercial License Guard Exists

**File:** `packages/ml-browser/src/index.ts` lines 174-196

**Finding (PASS):** Runtime guard blocks non-commercial models (InsightFace, MICA, SMIRK, etc.) in production unless explicitly whitelisted. Good governance practice.

---

### CHK-TRUTH-0042 | INFO | Undo/Redo System Works for Shape Editing

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` lines 695-766

**Finding (PASS):** Linear undo/redo history (50 snapshots) for shape PCA slider edits. Correctly captures snapshots before edits and allows reversal. Uses Float32Array copies for immutability.

---

### CHK-TRUTH-0043 | INFO | State Persistence via IndexedDB Works

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` lines 830-900

**Finding (PASS):** Avatar state survives page refresh via IndexedDB persistence. Restores shape params, expression params, texture, and UV data on mount.

---

### CHK-TRUTH-0044 | INFO | "Multi-Format Export" Pill -- Only GLB Works

**File:** `apps/web/src/app/page.tsx` line 439

**Finding:** "Multi-Format Export" is listed as a feature but only GLB export is functional. VRM and FBX are "Coming Soon."

**Remediation:** Change pill to "GLB Export" or "Multi-Format Export (GLB, VRM planned)."

---

### CHK-TRUTH-0045 | INFO | "WebGPU Rendering" Feature Pill -- Three.js Rendering Is Correct

**Finding (PASS):** The Three.js-based 3D viewport does use WebGPU when available via Three.js's WebGPURenderer. This claim is accurate for the rendering side, though misleading in combination with the ML processing claims.

---

### CHK-TRUTH-0046 | INFO | "Privacy-First" Claim -- Partially True

**Finding (CONDITIONAL PASS):** The current implementation does run computation client-side (no photos sent to server). However, the "full avatar pipeline" claim is misleading since no real ML runs. The privacy claim is technically true for the current (non-functional) pipeline.

---

### CHK-TRUTH-0047 | INFO | Export Quality Levels (Low/Standard/Ultra 4K/Max 8K) Are Cosmetic

**File:** `apps/web/src/components/export/ExportDialog.tsx` lines 52-57

**Finding:** The quality selector does not affect the exported GLB. Texture is always 512x512 regardless of selected quality.

**Remediation:** Wire quality level to texture resolution or mesh subdivision.

---

### CHK-TRUTH-0048 | INFO | Export Platform Selector Does Not Affect Output

**File:** `apps/web/src/components/export/ExportDialog.tsx` lines 59-66

**Finding:** Unity, Unreal, Blender, Three.js, VSeeFace, Generic -- all produce the same GLB file.

**Remediation:** At minimum, adjust export settings per platform (coordinate system, scale, material properties).

---

### CHK-TRUTH-0049 | INFO | "52 ARKit Weights (metadata)" Toggle Label Is Misleading

**File:** `apps/web/src/components/export/ExportDialog.tsx` line 69

**Finding:** The toggle says "52 ARKit Weights (metadata)" but the word "metadata" is doing a lot of work. The blendshape Map is empty; only 3 epsilon-scale morph targets exist. "Metadata" implies the weights are stored as data rather than as functional morph targets.

**Remediation:** Clarify that this embeds weight metadata, not functional blendshape geometry.

---

### CHK-TRUTH-0050 | INFO | CaptureModeTabs Correctly Labeled as Tiers

**File:** `apps/web/src/components/capture/CaptureModeTabs.tsx`

**Finding (PASS):** The tier labels (>=75%, >=85%, >=98.5%) accurately describe the TARGET thresholds from the TieredVerifier config. The issue is that these targets are never pursued -- the scores are just hardcoded to match.

---

### CHK-TRUTH-0051 | INFO | AvatarReveal Shows Animated Likeness Counter

**File:** `apps/web/src/components/AvatarReveal.tsx` lines 25-49

**Finding:** The reveal sequence animates a score counter from 0 to the target. Since the target is hardcoded (75/85/98.5), this animation creates the false impression that a real computation determined the score.

**Remediation:** Will be fixed when real scores are computed.

---

### CHK-TRUTH-0052 | INFO | Slider Editing (updateShape) Works Correctly

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` lines 777-812

**Finding (PASS):** The shape PCA slider editing path correctly recomputes FLAME vertices from cached blendshape data in ~5-10ms. The math is correct (blendshape application + centering + scaling).

---

### CHK-TRUTH-0053 | INFO | Well-Engineered Corrective Actions Never Execute

**File:** `packages/ml-core/src/identity/tiered-verification.ts` lines 106-131

**Finding:** Corrective actions like `mica_identity_override`, `tempeh_reconstruction`, `restyle_reencode` are defined but the `applyCorrectiveAction()` method is a no-op switch statement (all cases either break or note "handled by pipeline"). This is architecturally sound (actions run before calling verify) but since the pipeline never calls verify, none of this executes.

---

### CHK-TRUTH-0054 | INFO | Gradient-Based Shape Optimization Is Properly Implemented

**File:** `packages/ml-core/src/identity/tiered-verification.ts` lines 335-364

**Finding (PASS):** Finite-difference gradient optimization with per-param perturbation, similarity computation, and learning-rate-scaled updates. Correctly clamps to [-3, 3] standard deviations.

---

### CHK-TRUTH-0055 | INFO | "Free forever / No sign-up required" -- Currently True

**File:** `apps/web/src/app/page.tsx` line 486

**Finding (PASS):** No authentication gates exist in the current codebase. The product is free and requires no sign-up.

---

---

## Blackboard Postings (Critical Discoveries)

### BLACKBOARD-TRUTH-001
**Severity:** CRITICAL
**Summary:** The useAvatarPipeline hook is the ONLY execution path for avatar creation. It generates FLAME shape params from a Math.sin() pseudo-random hash of sampled pixels -- NOT from ML inference. All ONNX-based ML code (DECA, ArcFace, DreamID) exists in packages/ but is dead code.

### BLACKBOARD-TRUTH-002
**Severity:** CRITICAL
**Summary:** Verification scores (75%/85%/98.5%) displayed to users are constants selected by capture mode choice. The VerificationBadge, ViewportOverlay (default 98.5%), and AvatarReveal animated counter all display these fabricated numbers.

### BLACKBOARD-TRUTH-003
**Severity:** CRITICAL
**Summary:** The face detection fallback in SinglePhotoCapture.tsx sets faceDetected=true on ANY error, meaning the green checkmark and "Create Avatar" button activate even when no face is found.

### BLACKBOARD-TRUTH-004
**Severity:** HIGH
**Summary:** All the ML infrastructure (DECA encoder, ArcFace, DreamID verifier, TieredVerifier, device capability detection, progressive model loading, ONNX session management with SHA-256 integrity checks) is well-engineered and ready to connect. The gap is ONLY in the integration layer (useAvatarPipeline.ts).

### BLACKBOARD-TRUTH-005
**Severity:** HIGH
**Summary:** The export pipeline claims 2.4M polygons (actual: ~10K triangles), 52 ARKit blendshapes (actual: 3 epsilon-scale morph targets), and multiple quality levels (actual: all produce the same 512x512 texture GLB).

---

## Remediation Priority

### P0 (Must Fix Before Any Public Launch)
1. **Connect DECA inference** to useAvatarPipeline (CHK-TRUTH-0001, 0004)
2. **Replace hardcoded verification scores** with real ArcFace similarity (CHK-TRUTH-0002, 0005, 0006, 0007)
3. **Fix face detection fallback** to not silently accept non-faces (CHK-TRUTH-0003)
4. **Remove or correct "98.5% likeness" defaults** in ViewportOverlay (CHK-TRUTH-0011)

### P1 (Should Fix Before Beta)
5. **Correct polygon count** in export dialog (CHK-TRUTH-0012)
6. **Correct or qualify "photorealistic" and "52 ARKit Weights" claims** (CHK-TRUTH-0009, 0010)
7. **Remove Gaussian Splatting toggle** until implemented (CHK-TRUTH-0022)
8. **Use DECA camera params** for texture projection (CHK-TRUTH-0016)

### P2 (Should Fix Before GA)
9. **Implement real ARKit blendshape export** from FLAME expression basis
10. **Wire quality levels** to actual texture resolution
11. **Per-platform export adjustments**
12. **Obtain InsightFace commercial license** (CHK-TRUTH-0028)

---

## Checklist Summary

| Severity | Count | Pass | Fail |
|----------|-------|------|------|
| CRITICAL | 3     | 0    | 3    |
| HIGH     | 11    | 0    | 11   |
| MEDIUM   | 14    | 6    | 8    |
| LOW      | 6     | 0    | 6    |
| INFO     | 21    | 13   | 8    |
| **Total**| **55**| **19**| **36** |
