# Photo-to-MetaHuman Architecture

## The Core Truth

**We do not use MetaHuman to guess or invent the user's face.**

We use our own multi-image reconstruction pipeline to recover the real user's likeness in high detail. Then we use MetaHuman Identity / Mesh-to-MetaHuman to conform that reconstructed identity into a rigged, animatable MetaHuman.

## Why This Order Matters

If you ask MetaHuman Creator alone to generate a face from photos, it will produce a MetaHuman-like approximation. The result drifts toward generic MetaHuman aesthetics.

If you first reconstruct the person's actual face with high fidelity — preserving their exact proportions, asymmetries, and detail — then feed that faithful mesh into MetaHuman conform, you get the closest possible likeness in MetaHuman form.

**The quality bottleneck is NOT MetaHuman conform.**
**The bottleneck is how accurately we reconstruct the face BEFORE MetaHuman sees it.**

## End-to-End Flow

```
24 Real Photos
    ↓ [Browser: capture guidance, quality checks, alignment]
    ↓
Curated Image Bundle + Metadata
    ↓ [Upload to server]
    ↓
Server Identity Reconstruction
    ├── MICA: metric shape (300 FLAME dims, identity-preserving)
    ├── DECA ResNet50: coarse params (236 FLAME dims)
    ├── Multi-image fusion: robust average across views
    ├── DECA Detail: wrinkle/pore displacement map
    ├── Texture projection: photos → UV albedo
    └── Package assembly: mesh + texture + landmarks + metadata
    ↓
High-Fidelity Identity Package
    ↓ [Handoff to Unreal]
    ↓
MetaHuman Identity / Mesh-to-MetaHuman Conform
    ├── Ingest FLAME mesh + texture
    ├── Conform to MetaHuman topology
    ├── Bind rig (713 joints, 669 blendshapes)
    ├── Apply textures (skin SSS, eyes, etc.)
    └── Output: production-ready MetaHuman
    ↓
Rigged MetaHuman Character
    ↓ [Live Link Face for animation]
    ↓
Animated Digital Human
```

## What Makes a Face Package "MetaHuman-Ready"

The identity package must be optimized for conform quality:

| Requirement | Why |
|-------------|-----|
| Clean FLAME topology (5023 verts) | MetaHuman conform expects consistent mesh |
| Neutral expression | Conform works best without expression bias |
| Near-frontal canonical pose | Reduces pose-dependent artifacts |
| Stable landmarks | Conform uses landmark correspondence |
| Clean albedo (no shadows) | Prevents baked lighting in MetaHuman material |
| Face region properly segmented | No neck/clothing in texture |
| Identity-preserving shape | MICA produces metrically accurate proportions |
| Detail displacement map | Maps to MetaHuman normal/displacement layer |

## Photos Are the Source of Truth

The user's actual photos determine the final likeness. Everything downstream — reconstruction, conform, rig — serves to operationalize what the photos show.

This means:
- Capture quality directly impacts final result
- More views = better reconstruction = better MetaHuman
- Browser UX must guide users to provide good coverage
- Server must extract maximum identity information from each photo

### Known Loss Points After Reconstruction
Even with a perfect identity package, MetaHuman conform introduces some likeness loss:
| Region | Risk | Mitigation |
|--------|------|------------|
| Eye shape/spacing | MetaHuman eye rig may not match exact proportions | Validate post-conform eye landmark positions |
| Lip thickness/shape | Conform may average toward MetaHuman template lips | Compare lip contour pre/post conform |
| Nose bridge depth | 3D depth may flatten during conform | Check profile-view render similarity |
| Face asymmetry | Conform may symmetrize slightly | Measure left-right landmark distance delta |
| Skin texture detail | Material transfer may lose pore-level detail | Compare displacement map application |
| Jawline definition | Template jaw may override reconstructed jaw | Compare mandible contour pre/post |

Mitigation strategy: run ArcFace on rendered pre-conform and post-conform images. If similarity drops > 0.15, flag for manual review or parameter adjustment.

### SDK Capture Modes

| Mode | Images | Use Case | Expected Output Tier |
|------|--------|----------|---------------------|
| Ultra | 24 guided images | Highest fidelity, MetaHuman conform | MetaHuman-Conformed |
| Standard | 3-9 images | Consumer apps | Standard 3D Avatar |
| Fast | 3 images (front, left, right) | Quick onboarding | Standard 3D Avatar |
| Single | 1 frontal photo | Fastest, lowest fidelity | Preview |

### SDK Integration Modes

| Mode | Description |
|------|-------------|
| Native UI Components | SDK provides full capture UI (camera, guidance, progress) |
| Headless SDK | Developer owns UI, SDK provides analysis + upload |
| Hosted Capture Webview | Redirect to platform-hosted capture page |
| Backend-Only API | Developer handles capture, sends images via API |

### Mistral AI Review Step

After reconstruction and before MetaHuman conform, Mistral AI reviews the identity package:
1. Evaluates structured quality metrics (ArcFace similarity, shape consistency, landmarks)
2. Decides: approve for conform, retry reconstruction, or request more captures
3. Generates developer-facing explanation with reason code
4. If approved: submits to Unreal MetaHuman conform worker
5. After conform: reviews post-conform likeness validation
6. Generates final approval or escalation decision
