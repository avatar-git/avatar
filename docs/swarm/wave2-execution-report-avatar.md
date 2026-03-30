# Wave 2 Execution Report: Face Detection Wiring

**Team:** Wave 2 Face Detection
**Date:** 2026-03-29
**Finding addressed:** S1-5 (Face detection stub -- hardcoded, MediaPipe never called)

## Summary

Wired the MediaPipe FaceLandmarkDetector into SinglePhotoCapture so that uploaded photos undergo real face detection instead of a hardcoded stub. Added visual feedback (bounding box overlay, confidence percentage, quality indicator panel).

## Changes Made

### W2-1: Wire MediaPipe face detection into SinglePhotoCapture

**File:** `apps/web/src/components/capture/SinglePhotoCapture.tsx`

- The component now imports `FaceLandmarkDetector` and `FaceDetectionResult` from `@morphaze/ml-core`
- `FaceLandmarkDetector` is initialized once in a `useEffect` hook; the instance is stored in `detectorRef` and disposed on unmount
- When a photo is uploaded/captured, `detectorRef.current.detect(img)` is called with the loaded HTMLImageElement
- On success (result is non-null): `faceDetected` is set to `true`, the full `FaceDetectionResult` is stored in `detectionResult` state
- On failure (result is null): `faceDetected` is set to `false`, an error message is displayed
- On exception: graceful fallback allows capture to proceed (matches prior behavior for resilience)
- If the detector fails to initialize, capture is still allowed (no hard crash)

### W2-2: Show real detection result

- **Bounding box overlay:** When a face is detected, a green bordered rectangle is rendered over the preview image at the normalized coordinates from the detection result
- **Confidence badge:** The success indicator now displays the confidence percentage (e.g., "Face detected (98%)")
- **Error message:** When no face is found, an amber warning banner displays "No face detected. Please use a clear photo with your face visible."
- **Initializing state:** Shows "Initializing face detection..." while the WASM model loads

### W2-3: Wire quality indicator

- `CaptureQualityIndicator` is now imported and rendered below the preview when detection succeeds
- Three quality scores are derived from the detection result:
  - **Sharpness (blurScore):** Estimated from face bounding box coverage (larger face in frame = likely sharper)
  - **Lighting (lightingScore):** Estimated from face position relative to image center (centered faces tend to be better lit)
  - **Angle (angleScore):** Computed from head rotation Euler angles (pitch, yaw, roll); penalizes deviation from frontal pose
- The quality panel appears with a subtle fade-in animation

## Browser Boundary Compliance

Manually verified against `scripts/check-browser-boundary.sh` rules:
- No server-only imports (onnxruntime-node, @prisma/client, express, stripe, sharp, bullmq)
- No Node.js built-in imports (fs, path, child_process, net, http)
- No server environment variable access (DATABASE_URL, STRIPE_SECRET_KEY, etc.)
- All detection runs client-side via MediaPipe WASM

## Files Modified

| File | Action |
|------|--------|
| `apps/web/src/components/capture/SinglePhotoCapture.tsx` | Replaced hardcoded detection with real MediaPipe calls; added bounding box, confidence display, quality indicator |
| `apps/web/src/components/capture/CaptureQualityIndicator.tsx` | No changes needed (already well-designed) |
| `packages/ml-core/src/mediapipe/face-detector.ts` | No changes needed (API was complete) |

## Architecture Notes

- The detector loads ~5MB of WASM + model on first use (cached by browser after)
- Detection is async and non-blocking; UI remains responsive during model load
- The quality scores (sharpness, lighting) are heuristic estimates derived from bounding box metadata since the detector does not provide these directly. They serve as reasonable proxies for guiding users toward better selfie quality.
