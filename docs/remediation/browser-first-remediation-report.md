# Browser-First Remediation Report

> Changes implemented to align the codebase with the premium browser-native finishing strategy.
> Date: 2026-03-29

---

## What Was Fixed

### 1. Output Tier Architecture (P0 STRATEGIC)
**File:** `configs/platform/output_tiers.json`
- Replaced `standard` (server-required) as default with new `browser_native` tier
- `browser_native` tier: `requiresServerGPU: false`, `requiresUnreal: false`, `isBrowserComplete: true`
- Renamed old `standard` to `server_enhanced` with honest `requiresServerGPU: true`
- Added `runtimeOrigin`, `requiresServerGPU`, `requiresUnreal`, `isBrowserComplete` fields to ALL tiers
- Removed `animation_ready` tier (was dependent on non-functional blendshape output)
- Version bumped to 2.0.0

### 2. Deployment Mode Decoupling (P0 STRATEGIC)
**File:** `configs/system/deployment_modes.json`
- `production_backend` now sets `unreal_worker: false` (was `true`)
- Added `default_tier: "browser_native"` to production modes
- Renamed `unreal_worker_enabled` to `production_with_unreal` for clarity
- Unreal is now explicitly opt-in, never default

### 3. FLAME Hot-Path Localization (P1 STRATEGIC)
**File:** `apps/web/src/hooks/useAvatarPipeline.ts`
- FLAME binary data now loaded from `/models/flame/` (static CDN rewrite to R2) instead of `/api/flame/` (Vercel Function)
- Added IndexedDB persistent caching (`morphaze-flame-cache` database)
- Loading chain: IndexedDB cache → CDN/R2 static → API proxy fallback
- After first load, FLAME computation works offline

### 4. ARKit 52 Mapping Matrix (P0 BLOCKER)
**File:** `packages/flame/src/flame-blendshape.ts`
- Replaced zero-initialized `Float32Array(52 * 50)` with a real provisional mapping
- 42 of 52 ARKit shapes now have non-zero FLAME expression mappings
- Based on documented FLAME expression PCA semantics (jaw, smile, brow, cheek, nose, eyes)
- Gaze-related shapes (eyeLookDown/In/Out/Up) correctly remain at zero (driven by pose, not expression)
- `tongueOut` correctly remains zero (FLAME PCA does not model tongue)
- Clearly labeled as PROVISIONAL with instructions for replacement by learned matrix

**File:** `packages/workers/src/mesh.worker.ts`
- Replaced `new Float32Array(52 * 50)` with `getProvisionalARKitMapping()`
- Worker now produces non-zero blendshape weights from FLAME expressions

### 5. Browser GLB Export (P0 BLOCKER)
**File:** `apps/web/src/app/page.tsx`
- Implemented `exportAvatarGLB()` using Three.js `GLTFExporter`
- Produces valid glTF 2.0 binary file with mesh, texture, normals, UVs
- Includes `userData.morphaze` metadata: version, runtimeOrigin, tier, ARKit weights
- Wired to Export GLB button with browser download trigger
- VRM export honestly labeled as "VRM (Premium)" — disabled in browser-native tier

### 6. Product Claim Hygiene (P1 TRUTHFULNESS)
**File:** `apps/web/src/app/page.tsx`
- **Removed:** "669 Blendshapes" badge (ARKit mapping is provisional, not 669)
- **Removed:** "Gaussian Splatting" badge (code exists but is not integrated)
- **Added:** "ARKit 52 Blendshapes" (truthful — 52 shapes with provisional mapping)
- **Added:** "Browser-Native Export" (truthful — GLB export now works)
- **Changed:** "WebGPU" → "WebGPU Accelerated" (more precise)
- **Changed footer:** removed "Works offline" + "MetaHuman" claims, replaced with "Browser-native • Optional server enhancement"

### 7. Schema Runtime Origin (P1 SCHEMA)
**File:** `apps/web/prisma/schema.prisma`
- Added `runtimeOrigin RuntimeOrigin @default(BROWSER)` field to Avatar model
- Added `BROWSER_COMPLETE` status to `AvatarStatus` enum
- Added `RuntimeOrigin` enum: `BROWSER`, `SERVER`, `UNREAL`
- Browser-generated avatars are now distinguishable from server/Unreal-generated

### 8. Skin Shader Documentation (P1 QUALITY)
**File:** `packages/render/src/shaders/skin.ts`
- Corrected header from "Pre-Integrated SSS (Penner 2011 LUT-based)" to "Fresnel-Based Subsurface Approximation"
- Added explicit note that this is NOT LUT-based SSS
- Documented what would be needed for true pre-integrated SSS

### 9. ArcFace License Safety (P0 LEGAL)
**File:** `packages/ml-browser/src/index.ts`
- Added `NON_COMMERCIAL_MODELS` set listing all non-commercial model weights
- Added `assertCommercialSafe()` function that blocks NC models in `NODE_ENV=production`
- Bypass available via `MORPHAZE_ALLOW_NC_MODELS=true` for licensed deployments
- ArcFace (`insightface_arcface`) explicitly listed as non-commercial

---

## What Remains Unresolved

| Issue | Reason | Recommended Action |
|-------|--------|--------------------|
| ArcFace commercial license | Legal negotiation required with InsightFace/Buffalo | Contact InsightFace for commercial license OR replace with CosFace/FaceNet (Apache 2.0) |
| MICA non-commercial license | MPI license requires negotiation | Contact MPI for commercial terms OR develop alternative identity-to-shape mapping |
| True pre-integrated SSS | Requires LUT texture + shader rewrite | Implement Penner 2011 LUT-based SSS in skin shader |
| Iris parallax mapping | Requires depth texture + parallax shader nodes | Add parallax offset mapping to eye iris material |
| GPU tensor residency | ONNX→CPU→GPU round-trip is architectural | Investigate ONNX Runtime WebGPU output tensor reuse with Three.js |
| ONNX/Three.js device sharing | Separate GPU devices | Investigate shared `GPUDevice` between ONNX RT and Three.js renderer |
| Learned ARKit mapping matrix | Requires paired FLAME/ARKit training data | Train linear regression on ARKit-tracked → FLAME-fit paired sequences |
| GLB morph target geometry | Requires mesh delta computation per shape | Compute vertex deltas for each ARKit shape and include in GLB export |

---

## What Was Intentionally Gated or Downgraded

| Feature | Action | Rationale |
|---------|--------|-----------|
| VRM export | Labeled "VRM (Premium)" and disabled | Requires server-side processing not available in browser tier |
| Gaussian Splatting | Badge removed from landing page | Code exists but is not integrated into viewport |
| 669 Blendshapes | Badge removed, replaced with "ARKit 52" | Only 52 ARKit shapes mapped; 669 was aspirational MetaHuman count |
| "Works offline" claim | Removed from footer | Partially true (after cache) but misleading for first visit |
| "MetaHuman" footer reference | Removed | Browser tier does not produce MetaHuman output |

---

## Legal/Deployment Caveats

1. **ArcFace weights (w600k_r50)** are non-commercial. The `assertCommercialSafe()` guard will block them in production. Identity embedding in the browser-native tier currently does NOT use ArcFace (only DECA MBV2 for shape). Server-enhanced tier needs ArcFace — commercial license or alternative model required before server tier launch.

2. **FLAME 2023 Open** is CC-BY-4.0 (commercial OK with attribution). Attribution is present in the footer.

3. **Provisional ARKit mapping** is functional but approximate. For animation-critical use cases (Live Link Face, game integration), a learned mapping from paired data should replace it.
