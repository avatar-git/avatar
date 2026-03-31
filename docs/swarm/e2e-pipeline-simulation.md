# End-to-End Pipeline Simulation Report

**Scenario:** 1080x1920 high-quality frontal selfie, "ultra" mode, Mistral enrichment enabled.

---

## Step 1: Photo Upload

**Source:** `apps/web/src/components/capture/SinglePhotoCapture.tsx`

### What happens

1. User drops/selects a JPEG/PNG (1080x1920, ~2-5 MB).
2. `FileReader.readAsDataURL()` converts to base64 data URL.
3. An `<img>` element loads the data URL at **full resolution** for preview.
4. A **hidden canvas** is created at **224x224** pixels.
5. The image is center-cropped to square (1080x1080 from the 1080x1920 source) and drawn to the 224x224 canvas via `ctx.drawImage(img, sx, sy, size, size, 0, 0, 224, 224)`.
6. MediaPipe face detection runs on the **full-resolution** `<img>` element (not the 224 canvas).
7. On "Create Avatar" click, `ctx.getImageData(0, 0, 224, 224)` is extracted from the 224x224 canvas and passed to the pipeline.

### Data shapes

| Stage | Resolution | Format |
|-------|-----------|--------|
| Input file | 1080x1920 | JPEG/PNG |
| Preview display | Full res | base64 data URL |
| Face detection input | Full res img element | HTMLImageElement |
| Pipeline input | **224x224** | ImageData (RGBA) |

### Quality LOST

**CRITICAL LOSS: 1080x1920 is downsampled to 224x224 before entering the ML pipeline.** The initial center-crop-and-resize happens in `processImage()` at line 80-86, BEFORE face detection results are available. This means:
- The face is NOT aligned or landmark-guided at this stage.
- The crop is a simple center-square extraction (portrait photos lose top/bottom).
- Resolution drops from ~1 megapixel to 50,176 pixels (~20x reduction).

However, `runDECAInference()` at line 593-598 performs a SECOND alignment pass: it creates a fresh canvas from the 224x224 ImageData, re-runs FaceLandmarkDetector, and calls `cropFaceAligned()` to produce a properly aligned 224x224 crop. This partially recovers quality, but the source data is already 224x224 -- there is no access to the original high-res image inside `computeFLAMEMeshDirect()`.

### Where Mistral could help
- Cannot help here. This is a data pipeline issue (resolution loss at the boundary).

### Recommendation
Pass the **full-resolution** ImageData (or at minimum a 512x512 crop) to `computeFLAMEMeshDirect()`, then let the DECA preprocessor downsample to 224x224 internally. The texture projector would benefit enormously from a high-res source image.

---

## Step 2: Face Detection

**Source:** `packages/ml-core/src/mediapipe/face-detector.ts`

### What happens

1. MediaPipe FaceLandmarker loads via WASM + GPU delegate (~5 MB cached).
2. Runs on the full-resolution `<img>` element (line 92 in SinglePhotoCapture).
3. Returns **468 3D face landmarks** (x,y,z normalized [0,1]).
4. Also returns: face bounding box, head rotation (pitch/yaw/roll from 4x4 transformation matrix), blendshapes (52 ARKit categories), confidence score.
5. Quality scores computed: blur (from bbox size), lighting (from bbox center), angle (from head rotation).

### Data shapes

| Output | Shape | Notes |
|--------|-------|-------|
| landmarks | 468 x {x,y,z} | Normalized [0,1] |
| boundingBox | {x,y,w,h} | Normalized |
| headRotation | {pitch,yaw,roll} | Radians |
| confidence | scalar | 0-1 |

### `cropFaceAligned()` details (line 205-297)

Used inside `runDECAInference()` to align the face before DECA:
- Extracts eye centers (landmarks 33 and 263) and nose tip (landmark 1).
- Computes inter-ocular angle and distance.
- Applies affine transform: rotation to make eyes horizontal + scale so face fills 224x224 + padding.
- Uses `imageSmoothingQuality = "high"` for bilinear/bicubic interpolation.
- Fills out-of-bounds with neutral gray (#808080).

### Quality LOST
- The 468 landmarks are well-established and accurate. No significant loss here.
- The face alignment is proper (DECA was trained on aligned crops).
- **Minor loss:** the alignment operates on the already-downsampled 224x224 input, not the original photo.

### Where Mistral could help
- Cannot help. Landmark detection is a specialized vision model task.

---

## Step 3: DECA Inference

**Source:** `apps/web/src/hooks/useAvatarPipeline.ts` (lines 545-612)

### What happens

1. DECA ONNX model loaded: `deca_coarse_fp16.onnx` (MobileNetV2 backbone, ~10 MB, FP16).
2. **Input:** 224x224 aligned face crop, preprocessed to RGB CHW float32 tensor via `DECACoarseEncoder.preprocessImageBilinear()`.
3. **Inference:** ONNX Runtime Web (WebGPU preferred, WASM fallback). ~50-200ms.
4. **Output:** 236-dimensional FLAME parameter vector.

### 236-dim decomposition

| Parameter | Dims | Description |
|-----------|------|-------------|
| shape | 100 | Identity PCA coefficients (who you are) |
| expression | 50 | Expression PCA coefficients (what face you're making) |
| pose | 6 | Head rotation: global_rot(3) + jaw_rot(3) axis-angle |
| camera | 3 | Weak perspective: [scale, tx, ty] |
| light | 27 | Spherical harmonics (9 x 3 RGB channels) |
| **Total** | **236** | **Note: 50 texture dims exist but are not used** |

### Are these photo-specific?

**YES.** When DECA inference succeeds (`shapeParamsAreReal = true`), the shape/expression/pose/camera params are directly derived from the input photo via the trained encoder. This is real ML inference, not random generation.

**Fallback:** If ONNX fails, ALL params are zeroed (`shapeParamsAreReal = false`), producing the FLAME mean face. The UI shows an explicit warning: "The avatar shown is a generic template."

### NaN guard
Line 324-326: All output arrays are checked for NaN/Infinity. If any are found, the entire inference is rejected and falls back to neutral template.

### Quality LOST

- **Moderate loss:** DECA coarse encoder with MobileNetV2 backbone is a lightweight model. The original DECA uses ResNet50 (which is available as `deca_coarse_r50.onnx` in export_runs but NOT loaded by default). MobileNetV2 trades accuracy for speed.
- **FP16 quantization:** The model is FP16 (`deca_coarse_fp16.onnx`), which introduces small precision loss vs FP32.
- **No detail encoder:** DECA has a "detail" stage that predicts per-vertex displacement for wrinkles/pores. The pipeline uses COARSE only -- no detail encoder runs. This means the mesh surface is smooth.
- **100 shape dims:** FLAME supports up to 300 shape PCA components. Only 100 are used, discarding fine identity variation in higher-order components.

### Where Mistral could help
- **validate-shape** (exists, fires on quality failure): Can detect anatomically implausible PCA values and suggest corrections. This is valuable as a safety net but cannot add information that DECA missed.
- Cannot help with the fundamental resolution/model-quality issue.

---

## Step 4: FLAME Forward Pass

**Source:** `packages/flame/src/flame-model.ts`, `packages/flame/src/flame-ops.ts`

### What happens

In `computeFLAMEMeshDirect()` (line 360-438):

1. **Shape blendshapes:** `v = v_template + sum(shape[i] * shapedirs[i])` for i in 0..99.
2. **Expression blendshapes:** `v += sum(expr[j] * exprdirs[j])` for j in 0..49.
3. **Save rest-pose vertices** for texture projection (line 385).
4. **Global rotation** via Rodrigues formula applied to all vertices (lines 422-438).
5. **Viewport normalization:** center + scale to fit [-1,1] bounding box (lines 440-461).

Note: The pipeline does NOT run the full `FLAMEModel.forward()` which includes:
- Joint regression (J_regressor)
- Full 5-joint LBS skinning (root, neck, jaw, left_eye, right_eye)
- Pose-dependent corrective blendshapes (posedirs)

Instead, it does a **simplified forward pass**: blendshapes + global rotation only. No jaw articulation via LBS, no pose correctives.

### Data shapes

| Output | Shape | Details |
|--------|-------|---------|
| vertices | 5023 x 3 | Float32Array (15,069 floats) |
| faces | 9976 x 3 | Uint32Array (29,928 indices) |
| uvs | 5023 x 2 | Float32Array from tex_vt.bin |
| joints | not computed | Skipped in simplified pass |

### Quality LOST

- **Pose correctives skipped:** The `posedirs` matrix (36 x 15069) is loaded but NOT applied in `computeFLAMEMeshDirect()`. This means jaw rotation does not produce the correct chin/neck deformation.
- **LBS skinning skipped:** No joint-based skinning. The jaw rotation from DECA pose params is not applied via LBS, only global rotation is.
- **5023 vertices** is the fundamental FLAME topology limit. This is adequate for face shape but noticeably low-poly at close range (especially around the lips, nostrils, and eye contours).
- **No subdivision:** No Loop/Catmull-Clark subdivision is applied. The mesh is rendered at native FLAME resolution.

### Where Mistral could help
- Cannot help. This is pure linear algebra. No LLM can improve a forward pass.
- The `FLAMEModel.forward()` class exists and does the full pass -- the issue is that `computeFLAMEMeshDirect()` does a shortcut.

---

## Step 5: Texture Projection

**Source:** `apps/web/src/hooks/useAvatarPipeline.ts` (lines 956-1113)

### What happens

1. **Texture size:** 2048x2048 for ultra mode (line 416).
2. **Source:** 224x224 photo ImageData (the aligned face crop).
3. For each of 9976 FLAME triangles:
   a. **Backface culling:** skip rear-facing triangles (2D cross product check).
   b. **Project 3D vertices to 2D** using DECA orthographic camera: `x = (scale * V.x + tx + 1) * 0.5 * width`.
   c. **Rasterize in UV space:** compute UV-space bounding box, iterate pixels.
   d. **Barycentric interpolation** to find corresponding 2D image pixel.
   e. **Bilinear sampling** from 224x224 source (4-pixel weighted average, lines 1052-1063).
   f. Write to 2048x2048 texture.
4. **Gap filling:** compute average color of projected pixels, fill all unwritten pixels with that average (lines 1088-1110). No mirror fill in this implementation.
5. **Coverage tracking:** count written pixels, attach `coveragePercent` to result.

### Camera params driving projection

DECA orthographic camera: `[scale, tx, ty]` -- 3 floats predicting the weak-perspective transform from 3D FLAME space to 2D image space. These are photo-specific from DECA inference.

### Coverage estimate

For a well-lit frontal selfie: **~30-50% coverage** of the 2048x2048 UV map. Reasons:
- Only front-facing triangles project (backface culling removes ~half).
- FLAME UV layout includes ears, back of head, neck -- none visible in a frontal photo.
- The remaining ~50-70% is filled with the average projected color (a flat skin tone).

### Quality LOST

- **CRITICAL: 224x224 source projected to 2048x2048 target.** Each source pixel covers ~84 target pixels in the UV map (2048/224 ~= 9.1x in each dimension, so 9.1^2 ~= 84x). Even with bilinear interpolation, the result is heavily upsampled and blurry. The 2048px texture resolution is wasted -- the effective detail is ~224px.
- **No mirror symmetry** in the `projectTextureUV` function (unlike the `TextureProjector` class in `packages/avatar/src/texture.ts` which has `mirrorFill`).
- **Flat fill for ~50-70% of UV space:** back of head, ears, neck are all a single averaged color.
- **No delighting:** the photo's lighting bakes into the albedo texture. Shadows, highlights, and ambient color from the capture environment persist in the texture.
- **No inpainting:** no neural inpainting fills occluded regions (under nose, sides of face, etc.).

### Where Mistral could help
- **texture-guidance** route exists (`/api/mistral/texture-guidance`) -- could suggest strategies.
- **suggest-pbr** route could compensate by adjusting material params for the baked lighting.
- Cannot fix the fundamental 224-to-2048 upsampling problem. That needs a neural super-resolution model or higher-res source.

---

## Step 6: Normal Map + AO Map

**Source:** `apps/web/src/hooks/useAvatarPipeline.ts` (lines 208-266)

### Normal Map (generateNormalMap)

1. Computes **per-face normals** from cross products of edge vectors.
2. Accumulates into **per-vertex normals** (area-weighted average).
3. Normalizes each vertex normal.
4. Rasterizes into UV-space texture via barycentric interpolation.
5. Encodes as tangent-space: `R = nx*0.5+0.5, G = ny*0.5+0.5, B = nz*0.5+0.5`.
6. Default: `(128, 128, 255)` = flat normal pointing outward.

**Resolution:** 2048x2048 (same as albedo, ultra mode).

### AO Map (generateAOMap)

1. Computes per-vertex normals (same as normal map).
2. Builds adjacency graph from faces.
3. For each vertex: computes average neighbor position, measures how much the neighbor centroid points "inward" relative to the vertex normal.
4. Formula: `ao = max(0, min(1, 1 - dot(normal, towardNeighborCentroid) * 3))`.
5. Rasterizes to UV space via barycentric interpolation.

**Resolution:** 2048x2048.

### Quality LOST

- **Normal map is from FLAME geometry only, NOT from the photo.** It captures the macro shape (nose bridge, brow ridge, cheekbones) but has NO skin-level detail (pores, wrinkles, scars, moles). With 5023 vertices / 9976 faces, the normal map is very smooth.
- **AO is a crude concavity heuristic,** not ray-traced or screen-space AO. It approximates darkness in eye sockets, nostrils, and under the chin, but misses self-shadowing and fine crevices.
- Both maps block the main thread (~200-500ms at 2048px). TODO comment at line 207 acknowledges this.
- **No displacement map, no detail normals from DECA detail encoder.**

### Where Mistral could help
- Cannot help. Normal/AO generation is geometry processing.
- A DECA detail encoder (which exists in the export pipeline as `deca_detail_encoder.onnx` and `deca_detail_decoder.onnx`) could add wrinkle-level normals. This is an ML model, not an LLM task.

---

## Step 7: Quality Check

**Source:** `apps/web/src/lib/quality-check.ts`, pipeline lines 1379-1457

### Browser-side hard rules (instant, no server)

| Check | Metric | Pass | Warn | Fail |
|-------|--------|------|------|------|
| shapeConsistency | L2 norm of shape(100) / 10 | <= 0.48 | <= 0.6 | > 0.6 |
| expressionNeutrality | L2 norm of expr(50) / 7.07 | <= 0.4 | <= 0.5 | > 0.5 |
| textureCoverage | fraction of non-default UV pixels | >= 0.7 | >= 0.6 | < 0.6 |

Composite score: `shape_inv * 0.4 + expr_inv * 0.25 + tex * 0.35`.

### ArcFace identity verification (standard/ultra modes)

1. Computes 512-dim L2-normalized embedding of the selfie crop.
2. Renders avatar face from texture center crop (112x112).
3. Computes ArcFace embedding of avatar render.
4. Cosine similarity between selfie and avatar embeddings.
5. Maps 0.2-0.8 similarity range to 0-100 display score.

### Mistral retry-guidance (fires when quality != "pass")

**When it fires:** quality check returns "warn" or "fail" AND `shapeParamsAreReal == true`.
**What it sends:** quality result, shape params, expression params, camera params, texture coverage, retry count, capture mode.
**What it returns:** diagnosis, suggested action (retry/new_photo/accept/escalate), param corrections (shapeClampMax, expressionDamping, cameraScaleAdjust), capture guidance text, user message.
**What happens with the response:** Stored in `retryGuidance` state. Displayed to user. **The suggested parameter corrections are NOT automatically applied** -- they are advisory only.

### Mistral validate-shape (fires when quality != "pass" AND enrichment enabled)

**When it fires:** `qualityResult.overall !== "pass" && NEXT_PUBLIC_ENABLE_MISTRAL_ENRICHMENT === "true" && shapeParamsAreReal`.
**What it sends:** shape100 array (100 floats).
**What it returns:** normalcyScore, issues array, correctedShape100 (100 floats), confidence.
**What happens with the response:** If `correctedShape100` is returned, it **DOES overwrite** `result.flameParams.shape` (line 1479). **BUT this happens AFTER the mesh is already computed.** The corrected shape is stored in state but NOT used to recompute the mesh, texture, normal map, or AO map. The mesh the user sees is from the ORIGINAL uncorrected shape.

### Quality LOST at this step

- Retry guidance corrections are advisory -- not applied.
- Shape validation corrections are applied to the params object but NOT re-rendered into the mesh. This is a **logic bug** or incomplete implementation.

### Where Mistral helps (and where it does not)

- **Helps:** Diagnoses quality issues, provides human-readable retry guidance, validates anatomical plausibility of shape params.
- **Does NOT help:** Cannot improve texture resolution, add detail normals, or fix the mesh topology. Cannot replace DECA inference or ArcFace verification.

---

## Step 8: Three.js Rendering

**Source:** `apps/web/src/components/AvatarViewport.tsx` (lines 47-252)

### Geometry

- `THREE.BufferGeometry` from raw vertex/face/UV arrays.
- `computeVertexNormals()` called (Three.js smooth normals from face topology).
- No subdivision, no tessellation.

### Material: `meshPhysicalMaterial`

| Property | Value | Notes |
|----------|-------|-------|
| map (albedo) | DataTexture 2048x2048 | From texture projection |
| normalMap | DataTexture 2048x2048 | From FLAME geometry |
| normalScale | (1.0, 1.0) | Full strength |
| aoMap | DataTexture 2048x2048 | From concavity heuristic |
| aoMapIntensity | 1.2 | Slightly boosted |
| roughness | 0.65 | Moderate skin roughness |
| metalness | 0.02 | Near-zero (skin is dielectric) |
| clearcoat | 0.15 | Subtle oil/sebum layer |
| clearcoatRoughness | 0.3 | |
| sheen | 0.3 | Velvet-like skin scattering approximation |
| sheenColor | #ffccaa | Warm skin tint |
| sheenRoughness | 0.5 | |
| transmission | 0.1 | SSS approximation (ears, nostrils) |
| thickness | 0.5 | SSS depth |
| attenuationColor | #ff9977 | Warm red-orange (blood/tissue) |
| attenuationDistance | 0.3 | |
| ior | 1.4 | Skin index of refraction |
| envMapIntensity | 1.2 | Boosted environment reflection |
| side | DoubleSide | Prevents holes from backface |

### Texture settings

- `generateMipmaps = true` (trilinear filtering)
- `minFilter = LinearMipmapLinearFilter` (high quality)
- `anisotropy = 16` (max anisotropic filtering)
- `colorSpace = SRGBColorSpace` (correct for albedo)
- Normal/AO maps use `LinearSRGBColorSpace` (correct for data textures)

### Lighting

- Ambient: 0.4 intensity, #b1c4de (cool blue)
- Key directional: 1.5 intensity, #fff5ee (warm), with shadow maps 1024x1024
- Fill directional: 0.6 intensity, #c4d4ff (cool blue from left)
- Studio HDRI environment map (`Environment preset="studio"`)
- ACES Filmic tone mapping, exposure 1.1

### Canvas settings

- DPR: [1, 2] (retina support)
- Antialiasing: enabled
- Shadows: enabled
- FOV: 35 (portrait lens)
- Subtle idle Y-rotation animation

### What is MISSING

| Component | Status | Impact |
|-----------|--------|--------|
| **Teeth** | Not rendered | Open mouth shows void |
| **Tongue** | Not rendered | Interior is hollow |
| **Eyes (eyeballs)** | Not rendered | Eye sockets are textured flat |
| **Eye moisture/cornea** | Not rendered | No specular eye highlight |
| **Eyelashes** | Not rendered | No lashes |
| **Eyebrows** | Texture only | No 3D brow geometry/cards |
| **Hair** | Not rendered | No hair system at all |
| **Ears** | Mesh exists but poorly textured | Back of ear is flat color |
| **Neck/body** | Mesh stops at FLAME boundary | Floating head |
| **Roughness map** | Not present | Uniform roughness everywhere |
| **Specular map** | Not present | Uniform specularity |
| **Displacement map** | Not present | No micro-detail |
| **Wrinkle/detail normals** | Not present | Smooth surface |

---

## Step 9: Mistral Enhancement

### Routes that could fire

| Route | Trigger | Actually fires? | Effect |
|-------|---------|-----------------|--------|
| `/api/mistral/retry-guidance` | quality != "pass" | Yes, on failure | Advisory text only |
| `/api/mistral/validate-shape` | quality != "pass" + enrichment enabled | Yes, conditional | Overwrites shape params but does NOT re-render mesh |
| `/api/mistral/suggest-pbr` | Not called in processPhoto | **No** | Never invoked by the pipeline |
| `/api/mistral/detect-features` | Not called in processPhoto | **No** | Never invoked by the pipeline |
| `/api/mistral/texture-guidance` | Not called in processPhoto | **No** | Never invoked by the pipeline |
| `/api/mistral/validate-blendshapes` | Not called in processPhoto | **No** | Never invoked by the pipeline |
| `/api/avatar/qa` | shapeParamsAreReal == true | Yes | Logs result, does not change output |

### Critical finding: suggest-pbr is NOT wired in

The `suggest-pbr` route exists with a complete Mistral prompt and PBR parameter schema (roughness, clearcoat, sheen, SSS, normal intensity, env map intensity). It accepts photo stats (brightness, specular peaks, shadow ratio, skin color, texture variance) and returns photo-adaptive material parameters.

**But it is never called.** The `AvatarViewport.tsx` material uses hardcoded values. The pipeline hook does not fetch PBR suggestions. The photo stats computation exists (`apps/web/src/lib/photo-stats.ts`) but is not invoked in the generation flow.

### Critical finding: validate-shape correction is applied but NOT re-rendered

Line 1479: `result.flameParams.shape = new Float32Array(shapeValidation.correctedShape100)`. This modifies the shape params stored in the result object, but the `vertices` array was computed at line 336 using the ORIGINAL uncorrected shape. The mesh, texture, normal map, and AO map are NOT recomputed with the corrected shape.

---

## Final Answer: What Does the User SEE?

### The answer is **(A) with cosmetic upgrades** -- closer to A than C.

The user sees:

1. **A 5023-vertex FLAME mesh** -- no subdivision, no teeth, no eyes, no hair, no body. A floating head.
2. **A 2048x2048 texture** -- but effectively ~224px of real data, bilinear-upsampled. About 30-50% of UV space has photo data; the rest is flat averaged skin color. Lighting from the capture environment is baked in (no delighting).
3. **Smooth geometry normals** -- from 9976-face FLAME topology, NOT from skin detail. No pores, wrinkles, or micro-surface detail.
4. **A crude AO map** -- darkened eye sockets and nostrils from vertex concavity, not ray-traced.
5. **A good PBR material** -- MeshPhysicalMaterial with clearcoat, sheen, SSS transmission. This is the strongest visual element.
6. **Studio lighting + HDRI environment** -- ACES tone mapping. This makes even simple geometry look acceptable.

### The gap between A and B (MetaHuman-grade)

| Feature | Current Pipeline | MetaHuman-Grade | Gap |
|---------|-----------------|-----------------|-----|
| Vertex count | 5,023 | ~28,000+ (face only) | 5.6x |
| Texture resolution (effective) | ~224px | 4096px captured | 18x |
| Teeth | None | Full dental model | Missing entirely |
| Eyes | Flat texture | Separate eyeball mesh + cornea shader | Missing entirely |
| Hair | None | Groom/strand system | Missing entirely |
| Skin detail normals | Smooth FLAME geometry | Multi-layer (macro + meso + micro) | Missing entirely |
| Wrinkle maps | None | Corrective wrinkle blend normals | Missing entirely |
| Roughness map | Uniform 0.65 | Spatially varying (oily T-zone, dry cheeks) | Missing entirely |
| Eyelashes | None | Card/strand-based | Missing entirely |
| Body | Floating head | Full SMPL-X body or clothed avatar | Missing entirely |
| Delighting | No | Full SH delighting of albedo | Missing entirely |
| Sub-surface scattering | Transmission hack (0.1) | Full screen-space SSS | Approximated |
| Pose correctives | Skipped | Full posedir + LBS skinning | Partially implemented (code exists) |
| Expression correctives | DECA coarse only | Corrective blendshapes per expression | Missing |

---

## Where Mistral Makes the Biggest Difference (Ranked)

### High Impact (should implement)

1. **Wire up `suggest-pbr` in the pipeline.** The route exists. Photo stats computation exists. The material uses hardcoded values. Connecting these three things would make every avatar look notably better by adapting roughness/SSS/sheen to the actual photo's skin characteristics. Cost: ~200ms extra latency, one Mistral API call.

2. **Re-render mesh after `validate-shape` correction.** The corrected shape is computed but thrown away. Adding a re-render pass after Mistral shape correction would fix anatomically implausible reconstructions.

3. **Wire up `suggest-pbr` results into AvatarViewport.** The material properties need to be dynamic, not hardcoded in JSX. Pass PBR params as props.

### Medium Impact (valuable)

4. **Use Mistral for texture gap-fill strategy selection.** Different gap-fill approaches (mirror, inpaint, gradient blend) work better for different faces. Mistral could select the strategy based on detected face features.

5. **Use `retry-guidance` param corrections automatically** (not just advisory). If Mistral suggests `expressionDamping: 0.5`, actually apply it and re-run.

### Low Impact (Mistral cannot fix these)

6. **Texture resolution bottleneck (224px source).** Needs architecture change (pass high-res image to pipeline), not an LLM.
7. **Missing teeth/eyes/hair.** Needs dedicated 3D models and shaders.
8. **Detail normals.** Needs the DECA detail encoder (exists in `export_runs/` as `deca_detail_encoder.onnx` + `deca_detail_decoder.onnx`).
9. **Mesh topology (5023 verts).** Needs subdivision or a higher-resolution template.
10. **Full LBS skinning / pose correctives.** Code exists in `FLAMEModel.forward()` -- just needs to be called.

---

## Summary

The pipeline is architecturally sound but operates well below its potential due to:

1. **224px bottleneck** -- the single largest quality limiter.
2. **Simplified forward pass** -- skips pose correctives and LBS that are already implemented.
3. **Unwired Mistral routes** -- 4 of 6 Mistral enhancement routes exist but are never called.
4. **Shape correction not re-rendered** -- Mistral corrects params that are then ignored.
5. **Missing face components** -- no teeth, eyes, or hair.
6. **No DECA detail encoder** -- exists in export_runs but not loaded in the browser pipeline.

The rendering layer (material, lighting, tone mapping) is actually quite good. The weaknesses are all upstream: data resolution, ML model capacity, and incomplete pipeline wiring.
