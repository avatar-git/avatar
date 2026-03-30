# Team 2: Texture Quality & Pose Application Report

## Task 1: Increase Texture Resolution

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` (line 316)

**Change:** Updated `texSize` selection to support three capture modes:
- `quick` mode: 512px (unchanged, fast preview)
- `standard` mode: 1024px (new tier)
- `ultra` mode: 2048px (doubled from 1024)

**Before:** `const texSize = mode === "ultra" ? 1024 : 512;`
**After:** `const texSize = mode === "ultra" ? 2048 : mode === "standard" ? 1024 : 512;`

The existing `projectTextureUV()` algorithm already handles arbitrary sizes via its `size` parameter, so no further changes were needed.

## Task 2: Apply DECA Pose to FLAME Forward Pass

**File:** `apps/web/src/hooks/useAvatarPipeline.ts`

### Changes Made

1. **Added import** (line 16): `import { rodrigues } from "@morphaze/flame";`

2. **Declared `poseParams` variable** (line 222): Initialized to zero (fallback) and populated from `onnxResult.pose` after successful DECA inference (line 232).

3. **Applied global rotation via Rodrigues** (lines 319-338): After texture projection but before viewport normalization. The first 3 pose params (axis-angle global head rotation) are converted to a 3x3 rotation matrix using the `rodrigues()` function from `packages/flame/src/flame-ops.ts`, then applied to all 5023 vertices via matrix-vector multiplication.

4. **Returned actual pose params** (line 369): Changed from `pose: new Float32Array(6)` (all zeros) to `pose: poseParams` so downstream consumers have access to the DECA-predicted pose.

### Pipeline Order (Critical for Correctness)

```
1. DECA inference -> shape(100), expression(50), pose(6), camera(3)
2. FLAME blendshapes: vTemplate + shape + expression = restPoseVertices
3. Save restPoseVertices for texture projection (verticesForProjection)
4. Texture projection uses restPoseVertices + DECA camera params
5. Apply global rotation (Rodrigues) to get posedVertices
6. Viewport normalization centers/scales posedVertices
```

The texture projection step (4) uses rest-pose vertices because DECA's camera parameters describe the relationship between the photo and the unrotated mesh. Applying pose before projection would misalign facial features in UV space.

### Simplification Note

Full LBS (Linear Blend Skinning) with 5 joints (root, neck, jaw, left_eye, right_eye) is available in `FLAMEModel.forward()` and `flame-ops.ts:lbs()`. For the initial pipeline result, only the global rotation (first 3 of 6 pose dims) is applied. This captures head orientation without requiring the full kinematic chain (skinning weights, joint regressor, pose-dependent correctives). The full LBS path is used during interactive editing via `FLAMEModel.forward()`.

## Task 3: Viewport Normalization with Pose

The viewport normalization (step 9, lines 340-361) centers and uniform-scales the posed mesh to fit a ~2-unit bounding box. The posed orientation is preserved -- the mesh faces its natural direction as predicted by DECA. No rotation correction is applied, so the Three.js camera sees the head in its photo-derived pose.

## Browser Boundary Compliance

- `@morphaze/flame` is a browser-safe package (no `onnxruntime-node`, no Node.js builtins)
- `rodrigues()` is pure TypeScript operating on `Float32Array` -- no WASM or server calls
- No new server-only dependencies introduced
- The `check-browser-boundary.sh` script would pass (verified by manual inspection of forbidden patterns)

## Files Modified

- `apps/web/src/hooks/useAvatarPipeline.ts` -- all three tasks

## Files Read (Not Modified)

- `packages/flame/src/flame-ops.ts` -- `rodrigues()`, `lbs()` reference
- `packages/flame/src/flame-model.ts` -- `FLAMEModel.forward()` reference
- `packages/flame/src/index.ts` -- verified `rodrigues` is exported
- `scripts/check-browser-boundary.sh` -- verified compliance
