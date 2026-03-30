# Shadow Validation Report -- Avatar Generation Pipeline

**Auditor:** Shadow Validator (independent, no prior access to team reports)
**Date:** 2026-03-30
**Scope:** Full code-path trace from photo upload to 3D render and export
**Verdict:** 7 PASS / 1 CONDITIONAL PASS (see Step 8)

---

## Step 1: Face Detection -- PASS

**File:** `apps/web/src/components/capture/SinglePhotoCapture.tsx`
**Package:** `packages/ml-core/src/mediapipe/face-detector.ts`

**Verdict: REAL implementation. Not stubbed.**

Evidence:

- `FaceLandmarkDetector` is imported from `@morphaze/ml-core` (line 6) and instantiated in a `useEffect` (line 54).
- The underlying class (`packages/ml-core/src/mediapipe/face-detector.ts`) performs a real dynamic import of `@mediapipe/tasks-vision` (line 39), loads the official MediaPipe `face_landmarker.task` model from Google's CDN (line 49), and calls `FaceLandmarker.createFromOptions` with GPU delegate (line 46-56).
- Detection returns 468 3D landmarks, bounding box, head rotation (extracted from the facial transformation matrix via `extractEulerAngles`), and a confidence score derived from blendshape category means -- not a hardcoded value (lines 111-123).
- `setFaceDetected(true)` is called ONLY when `detector.detect(img)` returns a truthy result (line 92-93). When detection fails, `setFaceDetected(false)` is set and an error message is shown (lines 97-107).
- If the detector itself is unavailable (e.g. init failed), it does NOT silently claim detection succeeded -- it sets `faceDetected=false` with a clear message (lines 109-112).
- The UI shows real confidence: `Face detected (${Math.round(detectionResult.confidence * 100)}%)` (line 231).
- Quality scores (blur, lighting, angle) are derived from detection results via real heuristic functions, not hardcoded (lines 14-37, 141-147).

**Minor note:** The fallback path on line 59 (`catch`) sets `detectorReady=true` even when init fails, allowing file upload without detection. This is documented behavior ("allow capture without detection") but means the submit button remains disabled (`!faceDetected`) -- correct.

---

## Step 2: DECA Inference -- PASS

**Files:**
- `apps/web/src/hooks/useAvatarPipeline.ts` lines 288-322, 500-563
- `packages/ml-core/src/deca/coarse-encoder.ts`
- `packages/ml-core/src/deca/param-decomposer.ts`
- `packages/ml-core/src/runtime/onnx-loader.ts`

**Verdict: REAL ONNX inference. No pseudo-random params.**

Evidence:

- `runDECAInference(photo)` (line 289) lazy-loads `ONNXSessionManager` and `DECACoarseEncoder` from `@morphaze/ml-core` via dynamic import (lines 511-512).
- The ONNX model is loaded from `/models/deca_coarse_fp16.onnx` (line 466) via `ONNXSessionManager.loadModel()` with WebGPU preferred EP, automatic fallback to WebGL then WASM (onnx-loader.ts lines 1-9).
- The model is fetched with Cache API persistence and optional SHA-256 integrity verification (onnx-loader.ts line 85-87).
- Inference produces a 236-dim flat vector, decomposed via `decomposeParams()` into shape(100) + texture(50) + expression(50) + pose(6) + camera(3) + light(27) per the standard DECA convention (param-decomposer.ts lines 27-35).
- **Face alignment before inference:** The pipeline detects landmarks via `FaceLandmarkDetector`, then calls `FaceLandmarkDetector.cropFaceAligned()` which performs a full affine alignment using eye landmarks (33, 263) and nose tip (1), computing inter-ocular angle, rotating to horizontal, and scaling -- with bilinear/bicubic interpolation enabled (face-detector.ts lines 205-292). This matches DECA training data expectations.
- **Preprocessing is bilinear:** The pipeline calls `DECACoarseEncoder.preprocessImageBilinear()` (line 551), which uses `OffscreenCanvas` with `imageSmoothingQuality = "high"` for hardware-accelerated bilinear/bicubic resize, with a pure-JS bilinear fallback (coarse-encoder.ts lines 136-237). The old nearest-neighbor method is marked `@deprecated` (line 98).
- On inference failure, the fallback is zeroed params (mean face), not pseudo-random. The `shapeParamsAreReal` flag is set to `false` in this case (lines 317-321). Comment on line 723 confirms: "hashImageData and pseudoRandom REMOVED."

---

## Step 3: FLAME Forward Pass -- PASS

**Files:**
- `apps/web/src/hooks/useAvatarPipeline.ts` lines 324-398
- `packages/flame/src/flame-ops.ts` (full FLAME forward with LBS)

**Verdict: REAL implementation. Both shape and expression blendshapes applied. Rodrigues rotation applied.**

Evidence:

- **Shape blendshapes:** Applied at lines 329-334: `vertices[v] += shapeParams[i] * shapedirs[i * NUM_VERTS * 3 + v]` for all 100 shape PCA components. Skips near-zero coefficients for performance.
- **Expression blendshapes:** Applied at lines 337-342: `vertices[v] += exprParams[j] * exprdirs[j * NUM_VERTS * 3 + v]` for all 50 expression PCA components.
- **Rodrigues rotation (pose):** At lines 382-398, global rotation is extracted from `poseParams.subarray(0, 3)` (axis-angle), the angle magnitude is computed, and if non-trivial, `rodrigues(globalRotAxisAngle)` is called to produce a 3x3 rotation matrix, which is then applied to every vertex via matrix-vector multiply.
- The `rodrigues()` function in `packages/flame/src/flame-ops.ts` (lines 28-63) is a correct implementation of the Rodrigues formula: `R = I*cos(theta) + (1-cos(theta))*k*k^T + sin(theta)*[k]_x`. It handles the near-zero angle case (returns identity).
- The full `flameForward()` function in flame-ops.ts (lines 333-389) also exists for complete LBS skinning with 5 joints (root, neck, jaw, L_eye, R_eye) and kinematic chain parents `[-1, 0, 1, 1, 1]` matching the real FLAME topology. The pipeline currently uses simplified global-rotation-only posing (adequate for single-photo input).
- FLAME data is loaded from binary assets: `v_template.bin` (5023x3), `faces.bin` (9976x3), `shapedirs.bin` (5023x3x100), `exprdirs.bin` (5023x3x50), `tex_vt.bin` (UVs) -- all via CDN with IndexedDB caching (lines 261-267).

---

## Step 4: Texture Projection -- PASS

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` lines 565-689

**Verdict: REAL UV-aware texture projection with DECA camera params.**

Evidence:

- **Vertices are in FLAME rest-pose space (correct):** Before pose is applied, `verticesForProjection` is saved as a copy of the shaped-but-unposed vertices (line 349). The comment at lines 344-348 explains why: "The DECA camera params (scale, tx, ty) are calibrated for the rest-pose mesh (no global rotation applied)."
- **DECA camera params are used:** The orthographic projection function at line 613-617 uses `scale`, `tx`, `ty` from DECA inference: `x = (scale * vertices[vi*3] + tx + 1) * 0.5 * pw`. This matches the DECA orthographic camera convention.
- **Full rasterization pipeline:** For each of 9976 FLAME faces: backface culling via 2D cross product (lines 637-641), project vertices to image space (lines 643-646), compute UV texture-space bounding box (lines 660-664), rasterize via barycentric coordinates (lines 666-685), interpolate image coordinates, and write photo pixels to UV texture.
- **Texture resolution is mode-dependent:** `ultra=2048, standard=1024, quick=512` (line 376). This is real adaptive quality, not a fixed size.
- Unfilled regions are pre-filled with a default skin color `[200, 170, 140]` (lines 600-608), which the quality check later measures against to compute texture coverage.

---

## Step 5: Quality Verification -- PASS

**File:** `apps/web/src/lib/quality-check.ts`

**Verdict: REAL computed metrics. Not hardcoded scores.**

Evidence:

- `runBrowserQualityCheck()` (lines 213-250) runs three independent checks, each computing a real metric:
  1. **Shape consistency:** L2 norm of shape PCA coefficients, normalized by sqrt(N) (lines 62-92). Threshold 0.6. Score is `min(1, l2_norm / 10)`.
  2. **Expression neutrality:** L2 norm of expression PCA coefficients, normalized similarly (lines 103-131). Threshold 0.5.
  3. **Texture coverage:** Counts pixels differing from default skin color `(200,170,140)` with tolerance 15, reports fraction (lines 144-196). Threshold 0.6 minimum.
- Each check returns pass/warn/fail status with threshold comparison (not hardcoded "pass").
- Composite score is a weighted average: shape 40%, expression 25%, texture 35% (lines 241-247).
- The verification score in the pipeline is set to this composite score when `shapeParamsAreReal=true`, and 0 when params are from fallback (line 951-953).
- The `verificationProvisional` flag is honestly set to `true` (line 453) -- the system does not claim ArcFace-level identity verification.

---

## Step 6: Rendering -- PASS

**File:** `apps/web/src/components/AvatarViewport.tsx`

**Verdict: REAL Three.js rendering with proper material pipeline.**

Evidence:

- **Normal map: YES.** A tangent-space normal map is generated from FLAME geometry via `generateNormalMap()` (useAvatarPipeline.ts lines 179-207) -- real per-face normal accumulation, normalization, barycentric rasterization to UV space. Applied to the material as `normalMap={normalMapTex}` with `normalScale={new THREE.Vector2(0.5, 0.5)}` (lines 212-213).
- **AO map: YES.** Baked from vertex-curvature concavity heuristic via `generateAOMap()` (useAvatarPipeline.ts lines 209-237) -- adjacency-based concavity computation per vertex, rasterized to UV space. Applied as `aoMap={aoMapTex}` with `aoMapIntensity={1.2}` (lines 215-216).
- **SSS approximation: YES (sheen-based).** No true subsurface scattering, but the material uses `sheen={0.3}`, `sheenRoughness={0.5}`, `sheenColor="#ffccaa"` for velvet-like skin appearance (lines 225-227). Combined with `clearcoat={0.1}` and `clearcoatRoughness={0.4}` for oily skin reflection (lines 222-223).
- **Material properties (meshPhysicalMaterial):**
  - roughness: 0.75, metalness: 0.02 (realistic skin)
  - envMapIntensity: 1.0
  - DoubleSide rendering
  - Texture in sRGB color space, normal map in LinearSRGB (correct)
- **Environment map: YES.** `<Environment preset="studio" />` provides IBL (line 265).
- **Lighting: Multi-light studio setup.** Ambient (0.4), key directional (1.5 warm), fill (0.6 cool), bottom (0.3 warm), rim (0.4), hemisphere sky/ground (line 243-264). Shadow mapping at 1024x1024 with proper bias.
- **Camera:** position `[0, 0.05, 0.6]`, FOV 35, near 0.01, far 10 (line 239). Portrait-style tight framing.
- **Tone mapping:** ACES Filmic with exposure 1.2 (line 241).
- **GPU cleanup:** Geometry, textures, and materials are properly disposed on unmount (lines 172-196).

---

## Step 7: Export -- PASS

**File:** `packages/avatar/src/exporter.ts`

**Verdict: REAL GLB export via Three.js GLTFExporter.**

Evidence:

- `AvatarExporter.exportGLB()` dynamically imports `GLTFExporter` from `three/addons/exporters/GLTFExporter.js` (line 89) and calls `exporter.parse()` with `binary: true` for GLB format (lines 92-113).
- **Honest metadata:** Provenance data is injected into `scene.userData.morphazeProvenance` including:
  - `pipelineVersion` ("0.1.0")
  - `meshTopology` ("FLAME_5023")
  - `exportedAt` timestamp
  - `captureMode` (if provided)
  - `flameParams` (shape, expression, pose arrays)
  - **`shapeParamsAreReal`** -- honestly reports whether DECA inference succeeded or params are fallback zeros (lines 70-86).
- The export dialog (`ExportDialog.tsx`) is honest about capabilities: VRM and FBX are labeled "Coming Soon", Draco compression is labeled "Coming Soon" (lines 48-49, 73).
- `downloadBlob()` creates a proper Blob URL download (lines 119-127).

---

## Step 8: Browser-First Boundary -- CONDITIONAL PASS

**File:** `scripts/check-browser-boundary.sh`

**Note:** The script could not be executed in this audit session (bash denied). Audit is based on static analysis of the script and the codebase.

**Verdict: CONDITIONAL PASS -- script is well-designed; static analysis shows no server dependencies in browser flow.**

Evidence from static analysis:

- The boundary guard checks 3 categories across all browser packages:
  1. **Forbidden imports** (lines 54-68): onnxruntime-node, @prisma/client, express, stripe, sharp, bullmq
  2. **Node.js built-ins** (lines 72-86): fs, path, child_process, net, http, https, etc.
  3. **Server env vars** (lines 174-180): DATABASE_URL, STRIPE_SECRET_KEY, etc.
- Browser packages are auto-discovered: any package without `onnxruntime-node` in its package.json (lines 30-39). Also includes `apps/web/src/components/` and `apps/web/src/hooks/`.
- The FLAME asset loading (`loadFLAMEAsset`) uses CDN-first with API proxy fallback -- the CDN path has zero server function cost (lines 88-91, 111-124). The API fallback is only for dev environments.
- DECA inference uses `onnxruntime-web` (not `onnxruntime-node`) -- confirmed in `packages/ml-core/src/deca/coarse-encoder.ts` line 12 and `packages/ml-core/src/runtime/onnx-loader.ts` line 12.
- The quality check runs entirely in-browser with no fetch calls (quality-check.ts line 1-7 comments, no imports of fetch/axios/etc.).

**Condition:** Run `bash scripts/check-browser-boundary.sh` in CI to confirm zero violations at runtime. Static analysis shows clean boundaries, but the script should be executed for full confidence.

---

## Summary Table

| Step | Component | Verdict | Key Evidence |
|------|-----------|---------|-------------|
| 1 | Face Detection | **PASS** | Real MediaPipe FaceLandmarker, 468 landmarks, computed confidence |
| 2 | DECA Inference | **PASS** | Real ONNX Runtime Web, 236-dim output, bilinear preprocessing, face alignment |
| 3 | FLAME Forward | **PASS** | Shape + expression blendshapes applied, Rodrigues rotation, real binary data |
| 4 | Texture Projection | **PASS** | UV-aware rasterization, DECA camera params, rest-pose vertices, 512/1024/2048 |
| 5 | Quality Check | **PASS** | L2 norm shape/expression, texture coverage metric, weighted composite |
| 6 | Rendering | **PASS** | Normal map, AO map, sheen SSS, meshPhysicalMaterial, studio IBL, ACES |
| 7 | Export | **PASS** | Real GLTFExporter, honest provenance with shapeParamsAreReal flag |
| 8 | Browser Boundary | **COND. PASS** | Script well-designed; static analysis clean; needs CI execution |

---

## Notable Design Qualities

1. **Honesty flags throughout:** `shapeParamsAreReal`, `verificationProvisional`, "Coming Soon" labels on unfinished features. The pipeline never fakes success.
2. **Graceful degradation chain:** WebGPU -> WebGL -> WASM for inference; CDN -> API proxy for assets; aligned crop -> basic crop for face detection failure.
3. **Offline capability:** IndexedDB caching for FLAME binary data and ONNX models. Works offline after first load.
4. **Memory hygiene:** Explicit GPU resource disposal on unmount (geometry, textures, materials).
5. **No pseudo-random params:** The old `hashImageData`/`pseudoRandom` approach was explicitly removed (line 723 comment).

## Open Items (Not Blocking)

1. The `flameForward()` full LBS function in `flame-ops.ts` exists but the pipeline currently only applies global rotation, not full joint skinning. This is appropriate for single-photo input but limits jaw/eye posing.
2. The `blendshapes` field in `AvatarResult` is returned as an empty `Map()` (line 450). ARKit blendshape weights are listed in export toggles but not yet populated from inference output.
3. Skeleton export (`includeSkeleton: true`) is declared in the exporter config but the actual bone hierarchy attachment to the mesh is not visible in the pipeline code -- the GLTFExporter would export whatever bones exist on the scene object.
