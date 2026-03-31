# Live Link Face Role

## What Live Link Face Does

Live Link Face is Epic's app for capturing facial performance in real-time using iPhone TrueDepth camera (ARKit). It produces 52 ARKit blendshape weights at 60fps.

**It drives animation on an already-created MetaHuman character.**

## What Live Link Face Does NOT Do

- Does NOT generate identity or likeness
- Does NOT create mesh geometry
- Does NOT replace the multi-image reconstruction pipeline
- Does NOT compute FLAME parameters
- Does NOT build the face structure

## When It Enters the Pipeline

```
1. Photos captured (browser)
2. Identity reconstructed (server)
3. MetaHuman conformed (Unreal)
4. ──► Live Link Face captures performance (HERE)
5. MetaHuman animated with captured performance
```

Live Link Face enters ONLY after steps 1-3 are complete. The MetaHuman character must already exist with the user's likeness before Live Link Face can animate it.

## Integration

- **Input**: Camera feed from iPhone TrueDepth or compatible Android
- **Output**: 52 ARKit blendshape weights per frame at 60fps
- **Target**: MetaHuman character's 669 blendshapes (mapped via standard ARKit→MetaHuman conversion)
- **Latency**: Real-time (<16ms per frame)
- **Offline**: Supported on iOS with depth data for higher quality

## Relationship to Audio2Face

Audio2Face-3D also produces ARKit 52 blendshape weights, but from audio input instead of camera. Both can drive MetaHuman animation:

| Source | Input | Output | Use Case |
|--------|-------|--------|----------|
| Live Link Face | Camera (ARKit) | 52 blendshapes @ 60fps | Real-time performance capture |
| Audio2Face-3D | Audio waveform | 52 blendshapes @ ~30fps | Speech-driven lip sync |

Both are post-identity animation tools. Neither creates the user's likeness.

### Animation Runtime Contract
| Property | Value |
|----------|-------|
| Supported devices | iPhone X+ (TrueDepth), iPad Pro 2018+, Android ARCore (limited) |
| Protocol | UDP (Live Link) or WebSocket (custom bridge) |
| Frame rate | 60fps (iOS), 30fps (Android) |
| Blendshape count | 52 (ARKit standard) |
| Calibration | Per-session neutral pose capture recommended |
| Dropped frames | Interpolate from last 2 known frames, flag if gap > 100ms |
| Smoothing | Configurable per-blendshape exponential smoothing (default α=0.3) |

### Android Capability Tiers
| Tier | Capability | Devices |
|------|-----------|---------|
| Full | ARKit-equivalent depth + blendshapes | iPhone X+, iPad Pro |
| Partial | ARCore face mesh (468 points, no depth) | Pixel 6+, Galaxy S21+ |
| Unsupported | No face tracking | Older devices |
| Fallback | Audio2Face lip-sync only | Any device with mic |

### SDK Animation Exposure
- Standard SDK: static avatar only (no Live Link)
- Premium SDK: audio-driven animation via Audio2Face
- Enterprise SDK: Live Link Face integration + custom blendshape mapping

### Mapping Ownership
- ARKit 52 → MetaHuman blendshapes: uses Epic's standard mapping (Live Link Face plugin)
- Custom per-template mappings stored at `r2://avatar-assets/metahuman/{template_id}/arkit_mapping.json`
- Mapping regenerated when MetaHuman template is updated

## Platform Product Tier Exposure

| SDK Tier | Live Link Support | Notes |
|----------|------------------|-------|
| Standard SDK | No | Static avatar generation only |
| Premium SDK | Audio-driven animation metadata | Audio2Face blendshape mapping |
| Enterprise SDK | Full Live Link Face integration | Custom blendshape mapping, UE project support |

Live Link Face is NOT required for standard avatar generation via SDK. It is a premium downstream animation feature for developers building Unreal-integrated products.
