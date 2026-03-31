# Output Products and Tiers

## Product Philosophy

The platform produces a canonical identity reconstruction. Different developers need different output formats and quality levels. Output tiers define what the developer receives.

## Output Tiers

### Tier 0: Preview
- **What:** Quick approximate preview render (2D image or low-poly mesh)
- **Latency:** <3 seconds
- **Use case:** Immediate feedback during capture, onboarding UX
- **Assets:** 256px preview render (PNG), optional low-poly GLB
- **Models used:** Browser-side DECA MobileNetV2 only
- **Billing:** Free (included in session)

### Tier 1: Standard 3D Avatar
- **What:** Reconstructed 3D head mesh with projected texture
- **Latency:** 10-30 seconds
- **Use case:** Consumer apps, social platforms, gaming
- **Assets:**
  - GLB mesh (FLAME topology, 5023 verts)
  - Albedo texture (1024x1024 PNG)
  - Normal map (1024x1024 PNG)
  - Identity metadata JSON
  - Confidence report
- **Models used:** MICA + DECA ResNet50 + texture projection
- **Billing:** Per-reconstruction (metered)

### Tier 2: MetaHuman-Ready Identity Package
- **What:** Full identity package optimized for MetaHuman conform
- **Latency:** 15-45 seconds
- **Use case:** Unreal Engine developers, film/VFX, high-fidelity apps
- **Assets:** Everything in Tier 1, plus:
  - Displacement map (256x256 EXR)
  - MICA shape params (300 dims)
  - Full FLAME params (236 dims)
  - Landmark correspondences (68 FLAME + 468 MediaPipe)
  - View coverage analysis
  - ArcFace identity embedding
- **Models used:** Full server pipeline (MICA + DECA R50 + Detail + ReStyle)
- **Billing:** Premium per-reconstruction

### Tier 3: MetaHuman-Conformed Character
- **What:** Fully rigged MetaHuman character with user's likeness
- **Latency:** 1-5 minutes (async)
- **Use case:** Production digital humans, Unreal projects
- **Assets:** Everything in Tier 2, plus:
  - Conformed MetaHuman UE asset package
  - Rigged skeletal mesh (713 joints, 669 blendshapes)
  - MetaHuman materials (skin SSS, eyes, hair groom)
  - LOD levels (8)
  - Conform quality report
- **Models used:** Full pipeline + Unreal MetaHuman conform worker
- **Billing:** Premium per-conform (higher than Tier 2)

### Tier 4: Animation-Ready Package
- **What:** Tier 3 + animation mapping metadata
- **Latency:** 1-5 minutes + animation setup
- **Use case:** Virtual production, live streaming, VTubing
- **Assets:** Everything in Tier 3, plus:
  - ARKit 52 blendshape mapping
  - Audio2Face compatibility metadata
  - Live Link Face configuration preset
  - VRM export (optional, for VTubing platforms)
- **Billing:** Enterprise per-character

## Asset Format Options

| Format | Platforms | When |
|--------|----------|------|
| GLB | Web (Three.js), Unity, Unreal | Default for Tier 1-2 |
| USDZ | iOS AR Quick Look | On request |
| FBX | Unity, Blender, Maya | On request |
| VRM 1.0 | VSeeFace, VTube Studio | Tier 4 or on request |
| OBJ + MTL | Universal fallback | On request |
| UE Asset Package | Unreal Engine | Tier 3-4 |

## Developer Output Configuration

Developers can configure per-app:
```json
{
  "defaultOutputTier": "standard",
  "enabledFormats": ["glb", "usdz"],
  "textureResolution": 1024,
  "includeDisplacement": false,
  "includeIdentityMetadata": true,
  "assetRetentionDays": 30,
  "metahumanConformEnabled": false
}
```

## Pricing Model

| Tier | Price Point | Notes |
|------|-------------|-------|
| Preview | Free | Included in session |
| Standard | $ | Per-reconstruction |
| MetaHuman-Ready | $$ | Per-reconstruction |
| MetaHuman-Conformed | $$$ | Per-conform job |
| Animation-Ready | $$$$ | Per-character |

Volume discounts available for Pro and Enterprise plans.
