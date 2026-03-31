# Final Recommendations: Path to UE5 MetaHuman-Grade Ultrarealistic Avatars

**Date:** 2026-03-30
**Based on:** Canary reality audit + E2E pipeline simulation + 30+ agent swarm iterations
**Goal:** Avatars indistinguishable from real people, comparable to UE5.7.4 MetaHuman v2 Pro

---

## The Honest Assessment

**Current quality level:** A 5023-vertex floating head with photo-projected texture. Acceptable for mobile apps. Not close to MetaHuman.

**Current MetaHuman parity score: 2/10**

**The #1 insight:** The codebase contains production-quality code that is NOT connected to the browser pipeline. The gap is INTEGRATION, not intelligence. Fixing the wiring delivers more visual improvement than any amount of AI tuning.

---

## Critical Path: 5 Tier-1 Fixes (Days, Not Weeks)

### Fix 1: FULL-RESOLUTION TEXTURE PROJECTION (Impact: MASSIVE)

**The problem:** The original 1080p photo is reduced to 224x224 before entering the pipeline. Texture projection uses this 224px image to create a "2048px" texture — but it only has 224px of real detail.

**The fix:**
- Pass the FULL-RESOLUTION photo to `computeFLAMEMeshDirect()` alongside the 224x224 crop
- Use the 224x224 crop ONLY for DECA inference
- Use the full-res photo for texture projection (projectTextureUV)
- This immediately gives 5-10x more texture detail

**Where Mistral helps:** After the high-res texture is projected, `detect-features` can analyze the detail and drive normal map perturbation for pores/wrinkles.

### Fix 2: WIRE TSL SKIN SHADER INTO BROWSER (Impact: MASSIVE)

**The problem:** `packages/render/src/shaders/skin.ts` has multi-layer SSS, wrinkle maps, Fresnel scattering, thickness-driven transmission, and curvature scatter. The browser uses `meshPhysicalMaterial` with hardcoded values.

**The fix:**
- Import the TSL skin shader into AvatarViewport.tsx
- Replace `<meshPhysicalMaterial>` with the TSL `MeshPhysicalNodeMaterial`
- Pass the normal map, AO map, and texture to the shader

**Where Mistral helps:** `suggest-pbr` tunes the shader parameters per-photo — roughness, SSS strength, sheen, clearcoat all become adaptive.

### Fix 3: WIRE TSL EYE SHADER + EYE GEOMETRY (Impact: HIGH)

**The problem:** `packages/render/src/shaders/eyes.ts` has cornea IOR 1.336, iris parallax, pupil dilation, sclera veins, and tear film. The browser renders eyes as the same flat material as skin.

**The fix:**
- Extract eye region vertices from FLAME mesh (FLAME_masks has eye indices)
- Add separate sphere geometry for eye globes (existing in teeth-generator or procedurally)
- Apply the TSL eye shader to eye geometry
- Pupil dilation from Mistral `detect-features` (lighting analysis)

### Fix 4: WIRE TEETH/TONGUE GENERATOR (Impact: HIGH)

**The problem:** `packages/render/src/teeth-generator.ts` generates upper/lower dental arches (28 teeth), gums, and tongue with PBR materials. The browser shows an empty mouth.

**The fix:**
- Instantiate teeth generator when jaw blendshape > 0.1
- Position relative to FLAME jaw joint
- Apply enamel material (IOR 1.63, SSS gums, wet tongue clearcoat)
- Tongue responds to `tongueOut` ARKit blendshape

### Fix 5: APPLY DECA LIGHTING COEFFICIENTS (Impact: MEDIUM-HIGH)

**The problem:** DECA outputs 27 SH lighting coefficients from the photo. They are stored in `flameParams.light` then discarded.

**The fix:**
- Convert SH coefficients to a dominant light direction + color
- Adjust the Three.js directional light to match the photo's lighting
- This makes the 3D render match the photo's lighting conditions
- Creates the "wow" moment where the avatar looks like it was lit the same way

**Where Mistral helps:** `suggest-pbr` already outputs `envMapIntensity` and lighting recommendations. Wire them after this fix.

---

## Mistral's ACTUAL Role (After Integration)

Once the render pipeline is wired, Mistral becomes a **tuning layer** that adapts the quality per-user:

| Route | What It Tunes | When It Fires |
|-------|--------------|---------------|
| `validate-shape` | Corrects anatomically implausible DECA shape output | On quality check failure |
| `suggest-pbr` | Adapts skin material per-photo (roughness, SSS, clearcoat) | After reconstruction |
| `detect-features` | Identifies pores/wrinkles → drives wrinkle map activation | After high-res texture projection |
| `validate-blendshapes` | Fixes contradictory expressions | After ARKit mapping |
| `texture-guidance` | Suggests UV re-projection when coverage is low | After texture projection |
| `retry-guidance` | Tells user exactly what went wrong and how to fix it | On quality failure |

**Estimated Mistral contribution to quality:** 5-15% improvement on top of the integrated pipeline.
**Estimated integration contribution:** 300-500% improvement. This is where the gains are.

---

## Immediate Action Items

### 1. Enable Mistral (5 minutes)
Add to `.env` and `apps/web/.env.local`:
```
NEXT_PUBLIC_ENABLE_MISTRAL_ENRICHMENT=true
```
This activates `validate-shape` corrections on quality failures.

### 2. Wire suggest-pbr into AvatarViewport (1-2 hours)
After `computeFLAMEMeshDirect()` returns, call `suggest-pbr` with photo stats.
Apply returned PBR values to the material instead of hardcoded defaults.

### 3. Wire detect-features into normal map (2-3 hours)
After texture projection, call `detect-features`.
Use the returned skin features to modulate normal map intensity per-region.

### 4. Pass full-res photo to texture projector (2-3 hours)
Refactor `SinglePhotoCapture.tsx` and `useAvatarPipeline.ts`:
- Keep 224x224 crop for DECA
- Pass original ImageData (full-res) to texture projection
- Immediate 5-10x texture detail improvement

### 5. Wire TSL shaders (1-2 days)
Replace `meshPhysicalMaterial` with TSL skin/eye shaders from `packages/render`.
This is the single highest-impact change for photorealism.

---

## Quality Projection

| Stage | Score | Visual Result |
|-------|-------|---------------|
| Before this session | 1/10 | Random mesh with pixel hash, no face detection |
| After DECA+texture fixes | 3/10 | Photo-derived mesh with UV-projected texture |
| After HD texture+materials | 4/10 | Bilinear projection, mipmaps, SSS, normal maps |
| **After Tier 1 integration** | **6-7/10** | TSL shaders, teeth, eyes, high-res texture, DECA lighting |
| After subdivision + wrinkles | 7-8/10 | 20K+ vertices, expression-driven wrinkle maps |
| After strand hair + full rig | 8-9/10 | Production-quality digital human |
| MetaHuman v2 Pro parity | 10/10 | Requires scanned assets, full FACS, ray-traced SSS |

**The biggest single jump is Tier 1 integration (from 4/10 to 6-7/10).** This is what should be built next.
