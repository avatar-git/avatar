# Capture & Device Adaptation Audit Findings (P1 Items 3 & 4)

**Audit Date:** 2026-03-29
**Scope:** P1 Item 3 (Capture UI truthfulness) and P1 Item 4 (Device capability adaptation in capture flow)
**Auditors:** Capture & Device Adaptation Audit Team

---

## Executive Summary

The capture UI presents fabricated quality metrics to users despite a real MediaPipe face detector running underneath. Verification scores are hardcoded constants tied to capture mode selection rather than actual ML output. The `CaptureQualityIndicator` component exists but is never rendered. Device capability detection (`FallbackStrategy`) exists in `packages/ml-core` but is never imported or consumed by any capture or pipeline code in `apps/web`. Camera resolution is hardcoded at 640x480 regardless of device tier.

---

## Findings

### CHK-CAPTURE-001: Verification score is a hardcoded constant, not computed from ML output

**What exists today:**
In `apps/web/src/hooks/useAvatarPipeline.ts` (line 672), the `verificationScore` is set as a literal value based solely on which capture mode the user selected:

```ts
verificationScore: mode === "quick" ? 75 : mode === "standard" ? 85 : 98.5,
```

This value is never derived from face detection confidence, landmark quality, image sharpness, or any other signal from the actual MediaPipe result.

**What's missing or misleading:**
The pipeline status includes a `"verifying-identity"` phase (line 664) that sets progress to 90% but performs zero computation. The score displayed to users is a predetermined number: Quick always shows 75%, Standard always shows 85%, Ultra always shows 98.5%. This is misleading -- users believe they are getting a measured quality result.

**Severity:** CRITICAL

**REM-CAPTURE-001:** Replace the hardcoded score with a real verification function that computes a composite quality metric from: (a) MediaPipe face detection confidence, (b) landmark symmetry/completeness, (c) image blur estimate (Laplacian variance), (d) lighting uniformity, (e) head pose deviation from target angle. The `"verifying-identity"` pipeline phase should execute this function. If full verification is not ready, display the raw MediaPipe confidence score (already returned as `FaceDetectionResult.confidence`) and label it honestly (e.g., "Detection Confidence" rather than "Likeness").

---

### CHK-CAPTURE-002: AvatarReveal likeness score is a hardcoded placeholder

**What exists today:**
In `apps/web/src/components/AvatarReveal.tsx` (line 103-105):

```ts
const likenessScore = useMemo(() => {
  return 92.3; // Placeholder -- real value from pipeline.verificationScore
}, []);
```

The component receives `result: AvatarResult` as a prop but never reads `verificationScore` from it (and the prop type does not even include it). The cinematic reveal sequence always shows "92.3%" with a dramatic animated counter and particle burst, regardless of actual input quality.

**What's missing or misleading:**
The component should receive and display the actual pipeline verification score. The empty dependency array `[]` in `useMemo` confirms this is static. The elaborate animation (counter, color coding, "Exceptional"/"Excellent"/"Good" labels) creates false confidence.

**Severity:** CRITICAL

**REM-CAPTURE-002:** Pass `verificationScore` from pipeline state into `AvatarReveal` as a prop. Remove the hardcoded 92.3. If `verificationScore` is null (e.g., Quick mode skips verification), show "Score unavailable" or skip the score reveal phase entirely rather than fabricating a number.

---

### CHK-CAPTURE-003: ViewportOverlay likeness score defaults to 98.5%

**What exists today:**
In `apps/web/src/components/editor/ViewportOverlay.tsx` (line 29):

```ts
likenessScore = 98.5,
```

The default prop value is 98.5. The component is rendered in the editor with the text "Ultra Mode -- 98.5% Likeness". No caller in `page.tsx` passes a real score to this component (grep for `likenessScore` in page.tsx returns zero results).

**What's missing or misleading:**
Every user sees "98.5% Likeness" in the editor viewport regardless of capture quality, mode, or even whether face detection succeeded. This is a vanity metric with no grounding in reality.

**Severity:** HIGH

**REM-CAPTURE-003:** Thread the actual verification score from pipeline state through to `ViewportOverlay`. Display the real capture mode (not always "Ultra Mode"). If no verification was performed, omit the badge or show "Unverified".

---

### CHK-CAPTURE-004: CaptureQualityIndicator component exists but is never rendered

**What exists today:**
`apps/web/src/components/capture/CaptureQualityIndicator.tsx` defines a component that displays sharpness, lighting, and angle scores as animated progress bars. However, searching the entire `apps/web/src` tree for any import or usage of `CaptureQualityIndicator` returns only its own export declaration. It is never imported or rendered anywhere.

**What's missing or misleading:**
The component was built to show real-time capture quality feedback but was never integrated into any capture flow (SinglePhotoCapture, ThreePhotoCapture, or UltraCapture360). There is also no code anywhere that computes blur, lighting, or angle scores to feed into it.

**Severity:** HIGH

**REM-CAPTURE-004:** Implement image quality scoring functions (blur via Laplacian variance, lighting via histogram analysis, angle via MediaPipe head rotation output) and integrate `CaptureQualityIndicator` into the capture flows. At minimum, the `angleScore` can be derived directly from the existing `FaceDetectionResult.headRotation` output.

---

### CHK-CAPTURE-005: UltraCapture360 "confidence" is frame count percentage, not ML confidence

**What exists today:**
In `apps/web/src/components/capture/UltraCapture360.tsx` (line 96-97):

```ts
const pct = Math.round((captured / TOTAL_FRAMES) * 100);
setConfidence(pct);
```

The variable named `confidence` is actually just `(framesCollected / 24) * 100`. It is then displayed as "Confidence: {confidence}%" and fed to `VerificationBadge` as `score={confidence / 100}`.

**What's missing or misleading:**
Users see "Confidence: 50%" after 12 frames and "Confidence: 100%" after 24 frames. This is progress, not confidence. The label "Confidence" and the `VerificationBadge` presentation imply ML-based quality assessment. Additionally, MediaPipe head pose detection is referenced in comments (line 79: "in production, MediaPipe head pose triggers this") but not implemented -- frames are captured on an 800ms timer regardless of actual head angle.

**Severity:** HIGH

**REM-CAPTURE-005:** (a) Rename the metric to "Progress" or "Capture Progress" to be truthful. (b) Implement actual MediaPipe head pose gating: use `FaceLandmarkDetector` to estimate head rotation per frame and only auto-capture when the yaw matches the target segment angle. (c) Compute a real confidence score from captured frame coverage, face detection confidence across frames, and angular distribution quality.

---

### CHK-CAPTURE-006: ThreePhotoCapture performs no face detection or quality validation

**What exists today:**
In `apps/web/src/components/capture/ThreePhotoCapture.tsx`, when a user uploads a photo to a slot, the only check is `file.type.startsWith("image/")`. The slot is immediately marked `validated: true` (line 41) after the FileReader loads. No face detection, blur check, or angle verification is performed.

The `handleSubmit` function (line 49-63) creates `mockImages` by reading blank canvas data rather than extracting actual ImageData from the uploaded photos.

**What's missing or misleading:**
(a) The green checkmark and "validated" state imply the image was checked for a face -- it was not. (b) The submitted ImageData is blank canvas data, not the actual user photos. This means Standard mode avatar generation operates on empty input.

**Severity:** CRITICAL

**REM-CAPTURE-006:** (a) Run `FaceLandmarkDetector.detect()` on each uploaded photo (as already done in `SinglePhotoCapture`) before marking a slot as validated. (b) Draw each uploaded image to the canvas and extract real ImageData for submission. (c) Add angle validation: use head rotation from MediaPipe to verify front/left/right angles match expected poses.

---

### CHK-CAPTURE-007: No device capability detection in capture flow

**What exists today:**
`packages/ml-core/src/runtime/fallback-strategy.ts` implements a complete `FallbackStrategy.detect()` method that determines device tier (1/2/3), available GPU APIs, CPU cores, memory, and mobile status. It even dispatches a `morphaze:ep-fallback` custom event.

However, searching `apps/web/src` for any reference to `FallbackStrategy`, `DeviceCapability`, or `device.*tier` returns zero results. The fallback strategy is never imported or called anywhere in the web application.

**What's missing or misleading:**
The capture flow has no awareness of device capabilities. All devices get identical behavior regardless of whether they have WebGPU, 2GB RAM, or 16GB RAM.

**Severity:** HIGH

**REM-CAPTURE-007:** Import and call `FallbackStrategy.detect()` during pipeline initialization. Store the result in React state (or context). Use the detected tier to: (a) select ONNX execution provider, (b) adjust capture resolution, (c) show/hide ML-dependent features, (d) display a user-facing tier indicator, (e) warn Tier 3 users that photo-to-avatar ML is unavailable.

---

### CHK-CAPTURE-008: Camera resolution is hardcoded, does not adapt to device

**What exists today:**
In `apps/web/src/components/capture/WebcamFeed.tsx` (line 21):
```ts
video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }
```

In `apps/web/src/components/capture/UltraCapture360.tsx` (line 42):
```ts
video: { facingMode: "user", width: 640, height: 480 }
```

Both hardcode 640x480 regardless of device capability. The UltraCapture360 version uses exact constraints (not `ideal`), which may fail on devices that cannot provide exactly 640x480.

**What's missing or misleading:**
- Tier 1 (WebGPU) devices could capture at 1280x720 or higher for better face detection and texture quality
- Tier 3 (low-end) devices might struggle even at 640x480 and should use 320x240
- Mobile devices may prefer different aspect ratios or facing modes
- No frame rate adaptation based on device capability

**Severity:** MEDIUM

**REM-CAPTURE-008:** Create a `getCaptureConstraints(tier: DeviceCapability)` utility that returns appropriate `getUserMedia` constraints based on detected device tier. Tier 1: 1280x720 @ 30fps. Tier 2: 640x480 @ 30fps. Tier 3: 480x360 @ 15fps. Use `ideal` constraints (not exact) in all cases to allow graceful degradation.

---

### CHK-CAPTURE-009: Face detection confidence is always hardcoded to 1.0

**What exists today:**
In `packages/ml-core/src/mediapipe/face-detector.ts` (line 116):

```ts
confidence: 1.0,
```

The `FaceDetectionResult` includes a `confidence` field, but it is hardcoded to 1.0 rather than derived from MediaPipe's actual detection confidence. MediaPipe returns face detection scores and blendshape confidences, but these are ignored.

**What's missing or misleading:**
Any downstream consumer relying on `confidence` for quality gating will always see perfect confidence. This undermines the entire quality scoring pipeline.

**Severity:** HIGH

**REM-CAPTURE-009:** Extract the actual detection confidence from MediaPipe's result. The `faceLandmarks` detection includes implicit confidence (presence of landmarks), and `faceBlendshapes[0].categories` scores can be averaged for expression confidence. At minimum, use the presence/absence + landmark count ratio as a basic confidence metric. Ideally, use the face detection score from the underlying model.

---

### CHK-CAPTURE-010: Pipeline shape params use seeded random values, not ML inference

**What exists today:**
In `apps/web/src/hooks/useAvatarPipeline.ts` (lines 186-193 of `computeFLAMEMeshDirect`):

```ts
// Seed with slight random variation so it doesn't look like generic template
// In production, these come from ONNX inference on the photo
const seed = hashImageData(photo);
for (let i = 0; i < Math.min(10, NUM_SHAPE); i++) {
  shapeParams[i] = pseudoRandom(seed + i) * 1.5 - 0.75;
}
```

The FLAME shape parameters are generated from a hash of the photo pixels, not from ML inference (DECA/SMIRK encoder). The pipeline claims status `"predicting-params"` but performs no prediction.

**What's missing or misleading:**
The UI shows a "Predicting Parameters" phase during processing, but the actual computation is a pseudo-random number generator seeded by an image hash. Different photos will produce different (deterministic) meshes, creating the illusion of personalization, but the output has no geometric relationship to the actual face in the photo.

**Severity:** CRITICAL

**REM-CAPTURE-010:** This is a known placeholder documented in code comments. Until ONNX DECA/SMIRK inference is integrated: (a) rename the pipeline phase from "predicting-params" to "generating-mesh" or similar honest label, (b) add a visible disclaimer that shape customization is parametric/random until ML encoder is deployed, (c) prioritize ONNX encoder integration to close this gap.

---

## Summary Table

| CHK ID | Description | Severity | Status |
|---|---|---|---|
| CHK-CAPTURE-001 | Verification score hardcoded per mode (75/85/98.5) | CRITICAL | Open |
| CHK-CAPTURE-002 | AvatarReveal always shows 92.3% likeness | CRITICAL | Open |
| CHK-CAPTURE-003 | ViewportOverlay defaults to 98.5% Likeness | HIGH | Open |
| CHK-CAPTURE-004 | CaptureQualityIndicator built but never rendered | HIGH | Open |
| CHK-CAPTURE-005 | Ultra confidence is frame count, not ML confidence | HIGH | Open |
| CHK-CAPTURE-006 | ThreePhotoCapture has no face detection + submits blank data | CRITICAL | Open |
| CHK-CAPTURE-007 | FallbackStrategy never imported in web app | HIGH | Open |
| CHK-CAPTURE-008 | Camera resolution hardcoded 640x480 on all devices | MEDIUM | Open |
| CHK-CAPTURE-009 | Face detection confidence hardcoded to 1.0 | HIGH | Open |
| CHK-CAPTURE-010 | Shape params are pseudo-random, not ML-inferred | CRITICAL | Open |

**CRITICAL: 4 | HIGH: 5 | MEDIUM: 1 | LOW: 0**

---

## Key File References

| File | Role |
|---|---|
| `apps/web/src/hooks/useAvatarPipeline.ts` | Pipeline orchestration, hardcoded scores |
| `apps/web/src/components/capture/SinglePhotoCapture.tsx` | Only capture flow with real face detection |
| `apps/web/src/components/capture/ThreePhotoCapture.tsx` | No face detection, submits blank ImageData |
| `apps/web/src/components/capture/UltraCapture360.tsx` | Timer-based capture, fake confidence metric |
| `apps/web/src/components/capture/CaptureQualityIndicator.tsx` | Dead code -- never imported |
| `apps/web/src/components/capture/VerificationBadge.tsx` | Displays whatever score it receives (no fault here) |
| `apps/web/src/components/AvatarReveal.tsx` | Hardcoded 92.3% likeness |
| `apps/web/src/components/editor/ViewportOverlay.tsx` | Defaults to 98.5% Likeness |
| `apps/web/src/components/capture/WebcamFeed.tsx` | Hardcoded 640x480 resolution |
| `packages/ml-core/src/mediapipe/face-detector.ts` | Real MediaPipe impl, confidence hardcoded to 1.0 |
| `packages/ml-core/src/runtime/fallback-strategy.ts` | Real device detection, never consumed by web app |
