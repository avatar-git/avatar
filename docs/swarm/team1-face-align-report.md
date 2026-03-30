# Team 1: Face Alignment & Preprocessing Report

**Date:** 2026-03-30
**Team:** Face Alignment & Preprocessing (Morphaze Avatar Pipeline)
**Status:** COMPLETE

---

## Problem Statement

The face photo was NOT aligned before DECA inference, and the resize used nearest-neighbor interpolation (causing aliasing). DECA was trained on aligned face crops -- unaligned input produces incorrect shape/expression parameters, which is the single most critical quality bottleneck in the pipeline.

## Changes Made

### Task 1: Face Alignment via MediaPipe Landmarks

**File:** `packages/ml-core/src/mediapipe/face-detector.ts`

Added `cropFaceAligned()` static method to `FaceLandmarkDetector`. This method:

1. Extracts 3 key landmarks from MediaPipe's 468-landmark set:
   - Left eye center (landmark 33)
   - Right eye center (landmark 263)
   - Nose tip (landmark 1) for vertical centering
2. Computes the angle between the two eyes
3. Computes a face center point (weighted blend of eye midpoint and nose tip)
4. Uses inter-ocular distance as scale reference (eyeDist / 0.3 = face width)
5. Applies a 2D affine transformation via Canvas `setTransform()` that:
   - Rotates to make the eye line horizontal
   - Centers the face in the output
   - Scales to fill 224x224 with 30% padding around the face
6. Uses Canvas `imageSmoothingQuality = "high"` for bilinear/bicubic interpolation

The existing `cropFace()` method is preserved for backward compatibility.

### Task 2: Bilinear Resize Preprocessing

**File:** `packages/ml-core/src/deca/coarse-encoder.ts`

Added `preprocessImageBilinear()` static method alongside the original `preprocessImage()`:

- **Canvas path** (primary): Uses `OffscreenCanvas` + `drawImage()` with `imageSmoothingQuality = "high"` for hardware-accelerated bilinear/bicubic resize. Falls back to `document.createElement("canvas")` when `OffscreenCanvas` is unavailable.
- **Pure-JS fallback**: For environments without Canvas support (e.g., test runners), implements manual bilinear interpolation sampling 4 neighboring pixels per output pixel with center-aligned coordinate mapping.
- Both paths output Float32Array in RGB CHW layout normalized to [0,1], matching the existing interface.

The original `preprocessImage()` is preserved but marked `@deprecated`.

### Task 3: Pipeline Integration

**File:** `apps/web/src/hooks/useAvatarPipeline.ts`

In `runDECAInference()`, before calling `_decaEncoder.encode()`:

1. Creates a temporary canvas from the input ImageData
2. Instantiates `FaceLandmarkDetector`, runs detection to get 468 landmarks
3. If landmarks are sufficient (>= 264, meaning right eye landmark is present), calls `cropFaceAligned()` to produce an aligned 224x224 face crop
4. Passes the aligned crop (or original photo as fallback) to `preprocessImageBilinear()`
5. The entire alignment is wrapped in try/catch -- failures fall back to unaligned photo, preserving the previous behavior

New pipeline flow:
```
photo -> MediaPipe detect -> 468 landmarks -> cropFaceAligned -> 224x224 aligned -> preprocessImageBilinear -> DECA encode -> FLAME params
```

## Backward Compatibility

- `cropFace()` -- preserved, unchanged
- `preprocessImage()` -- preserved, marked @deprecated
- `runDECAInference()` -- alignment failure falls back to unaligned input (identical to previous behavior)
- No new dependencies -- uses only existing `@morphaze/ml-core` exports

## Browser Boundary Compliance

- No Node.js built-in imports (fs, path, child_process, etc.)
- No server-only packages (onnxruntime-node, @prisma/client, etc.)
- Uses `OffscreenCanvas` (available in all modern browsers and Web Workers) with `document.createElement("canvas")` fallback
- All computation runs in the main thread as specified

## Expected Impact

- Face rotation correction: tilted heads are straightened before inference
- Proper scale/centering: face fills the 224x224 input as DECA training data expects
- Bilinear interpolation eliminates aliasing artifacts from nearest-neighbor resize
- Net effect: significantly more accurate shape and expression parameter prediction
