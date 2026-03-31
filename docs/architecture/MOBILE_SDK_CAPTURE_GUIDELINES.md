# Mobile SDK Capture Guidelines

## Capture Modes

### Quick Mode (1 image)
- Single frontal photo
- Minimum quality: sharpness > 0.5, face > 30% of frame
- Use case: fast onboarding, low-fidelity preview
- Expected output tier: Preview or Standard

### Standard Mode (3-9 images)
- Guided: front, left 45°, right 45°
- Optional additional: left 90°, right 90°, slight up, slight down
- Pose guidance overlay shows target angles
- Minimum quality per frame: sharpness > 0.4, face > 25% of frame
- Use case: consumer apps, social platforms
- Expected output tier: Standard

### Ultra Mode (12-24 images)
- Full guided rotation capture
- 15° angle bins around yaw axis
- Pose guidance shows coverage map (filled vs empty bins)
- Quality gate: reject blurry frames in real-time
- Expected output tier: MetaHuman-Ready or MetaHuman-Conformed

## Camera Requirements

| Platform | Minimum | Recommended |
|----------|---------|-------------|
| iOS | iPhone 8 (12MP rear) | iPhone 12+ (TrueDepth front) |
| Android | 8MP rear camera | 12MP+ with autofocus |
| Web | 720p webcam | 1080p webcam |

## Lighting Guidelines (shown to user)

- Even, diffuse lighting preferred
- Avoid strong directional light (one side bright, other dark)
- Avoid backlighting (window/lamp behind head)
- SDK provides real-time lighting quality score
- If lighting score < 0.3: show "improve lighting" prompt

## Head Pose Coverage

Target coverage for each mode:

| Angle Bin | Quick | Standard | Ultra |
|-----------|-------|----------|-------|
| Frontal (±15°) | Required | Required | Required |
| Left 30-60° | — | Required | Required |
| Right 30-60° | — | Required | Required |
| Left 60-90° | — | Optional | Required |
| Right 60-90° | — | Optional | Required |
| Up 15-30° | — | — | Recommended |
| Down 15-30° | — | — | Recommended |

## Quality Scoring (Real-Time)

Per-frame quality score computed on-device:
```
score = 0.3 * sharpness + 0.2 * faceSizeRatio + 0.2 * lightingBalance + 0.15 * faceVisibility + 0.15 * poseAccuracy
```

| Component | Method | Range |
|-----------|--------|-------|
| Sharpness | Laplacian variance | 0-1 |
| Face size ratio | Face bbox area / frame area | 0-1 (target 0.25-0.5) |
| Lighting balance | Left/right face brightness ratio | 0-1 (1.0 = balanced) |
| Face visibility | 1 - occluded landmark ratio | 0-1 |
| Pose accuracy | Distance from target angle bin center | 0-1 |

Frames with score < 0.3 are auto-rejected with user feedback.

## Accessibility

- Voice guidance option for visually impaired users
- Haptic feedback on successful frame capture
- High-contrast pose overlay option
- RTL language support
- Screen reader compatible progress indicators

## Offline Behavior

- Capture can proceed fully offline (no server needed for capture)
- Frames stored in app sandbox (encrypted)
- Upload begins when connectivity available
- Resume upload from last successful frame
- Session timeout extended while offline (no expiry until online)

## SDK Size Budget

| Platform | SDK Binary | Models (lazy) | Total |
|----------|-----------|---------------|-------|
| iOS | ~5MB | ~25MB (on-demand) | ~30MB |
| Android | ~4MB | ~25MB (on-demand) | ~29MB |
| Web | ~200KB (JS) | ~25MB (CDN cached) | ~25MB |
