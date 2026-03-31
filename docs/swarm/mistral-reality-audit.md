# Mistral AI Integration Reality Audit

**Auditor:** Canary Auditor (Claude Opus 4.6)
**Date:** 2026-03-30
**Scope:** All 6 Mistral API routes, pipeline integration, and gap analysis vs UE5 MetaHuman v2 Pro target
**Verdict:** The Mistral integration is **well-engineered but largely dormant**. Three of six routes are never called by the pipeline. The two that ARE called are gated behind conditions that rarely fire. Mistral cannot close the gap to MetaHuman Pro -- that gap is architectural, not parametric.

---

## 1. Mistral API Route Audit

### 1.1 `/api/mistral/validate-shape` -- REAL but rarely triggered

**File:** `apps/web/src/app/api/mistral/validate-shape/route.ts` (368 lines)

| Question | Answer |
|----------|--------|
| Actually calls Mistral API? | **YES.** Real `fetch()` to `https://api.mistral.ai/v1/chat/completions` with Bearer auth. |
| Prompt quality? | **Good.** Detailed FLAME PCA semantics (dims 0-9 face shape, 10-19 jaw, etc.), statistical thresholds (+/-1 to +/-3 sigma), contradiction detection. Well above average for LLM-as-validator prompts. |
| Response used by pipeline? | **YES, conditionally.** If `correctedShape100` is returned, it overwrites `result.flameParams.shape` at line 1479 of `useAvatarPipeline.ts`. This is real mutation. |
| Authenticated? | **YES.** Supabase JWT required (dev mode bypasses). |
| Fallback? | **YES.** `localShapeValidation()` -- heuristic threshold clamping, anatomical contradiction checks. Returns `source: "local-heuristic"` so callers know. |
| Rate limited? | **YES.** 10 req/min per IP. |

**CRITICAL GATE:** This route is only called when ALL THREE conditions are true:
1. `qualityResult.overall !== "pass"` (quality check failed/warned)
2. `process.env.NEXT_PUBLIC_ENABLE_MISTRAL_ENRICHMENT === "true"` (env var flag)
3. `result.shapeParamsAreReal === true` (DECA inference succeeded)

**Reality:** The env var `NEXT_PUBLIC_ENABLE_MISTRAL_ENRICHMENT` is **not set anywhere** in `.env`, `.env.local`, or `.env.example`. It defaults to `undefined`, which means this route is **NEVER called in any deployment**. The code exists, the route works, but the gate is permanently closed.

---

### 1.2 `/api/mistral/validate-blendshapes` -- REAL but NEVER called

**File:** `apps/web/src/app/api/mistral/validate-blendshapes/route.ts` (451 lines)

| Question | Answer |
|----------|--------|
| Actually calls Mistral API? | **YES.** Real fetch to Mistral with full ARKit 52 blendshape analysis. |
| Prompt quality? | **Excellent.** Comprehensive anatomical constraint system: eye blink/wide mutual exclusion, jaw open/mouth close conflicts, smile/frown antagonism, over-activation detection. This is genuinely useful domain knowledge. |
| Response used by pipeline? | **NO.** Zero callers in the entire `apps/web/src` tree. Grep confirms no component or hook ever POSTs to this endpoint. |
| Authenticated? | **YES.** Supabase JWT. |
| Fallback? | **YES.** Thorough local rule-based validation with 15+ specific contradiction checks. |

**Verdict:** Dead code. Well-written dead code, but dead code. The local fallback is arguably more useful than the Mistral call since it runs instantly without network latency.

---

### 1.3 `/api/mistral/suggest-pbr` -- REAL but NEVER called by pipeline

**File:** `apps/web/src/app/api/mistral/suggest-pbr/route.ts` (281 lines)

| Question | Answer |
|----------|--------|
| Actually calls Mistral API? | **YES.** Sends photo statistics (mean brightness, specular peaks, shadow ratio, skin color RGB, texture variance) to Mistral for PBR parameter optimization. |
| Prompt quality? | **Good.** Maps physical skin properties to Three.js MeshPhysicalMaterial params: roughness, clearcoat, SSS transmission, normal intensity. Relationships are physically motivated. |
| Response used by pipeline? | **NO.** The AvatarViewport uses **hardcoded** PBR values: `roughness={0.65}`, `clearcoat={0.15}`, `transmission={0.1}`. These match the `DEFAULT_PBR` in the route. Mistral's suggestions are never fetched or applied. |
| Authenticated? | **YES.** Server-side Supabase. |
| Fallback? | **YES.** Returns DEFAULT_PBR with `confidence: 0.0`. |

**Verdict:** The route exists. The helper to compute `PhotoStats` exists (`apps/web/src/lib/photo-stats.ts`). But nobody wires them together. The viewport material is static.

---

### 1.4 `/api/mistral/detect-features` -- REAL but NEVER called by pipeline

**File:** `apps/web/src/app/api/mistral/detect-features/route.ts` (359 lines)

| Question | Answer |
|----------|--------|
| Actually calls Mistral API? | **YES.** Sends per-region texture stats (forehead, cheeks, nose, chin variance) to Mistral for skin feature identification (wrinkles, pores, scars, moles). |
| Prompt quality? | **Good.** Dermatologist-informed: high variance = wrinkles/scars, age > 40 = nasolabial folds, maps features to normal map bumpScale and frequency suggestions. |
| Response used by pipeline? | **NO.** Zero callers. The `TextureRegionStats` helper in `photo-stats.ts` has a docstring saying "for detect-features API" but nobody calls `computeTextureRegionStats()` either. |
| Authenticated? | **YES.** Server-side Supabase. |
| Fallback? | **YES.** Returns default pore regions for cheeks, forehead, nose. |

**Verdict:** Another well-written dead endpoint. Its output (per-region normal map parameters) would need a renderer that supports per-region normal map intensity, which the current AvatarViewport does not.

---

### 1.5 `/api/mistral/texture-guidance` -- REAL but NEVER called by pipeline

**File:** `apps/web/src/app/api/mistral/texture-guidance/route.ts` (349 lines)

| Question | Answer |
|----------|--------|
| Actually calls Mistral API? | **YES.** Analyzes texture projection coverage (per-region: frontal, profiles, eyes, mouth) and suggests improvements + inpainting strategy. |
| Prompt quality? | **Adequate.** Less specialized than the other prompts but reasonable UV texture projection expertise. |
| Response used by pipeline? | **NO.** Zero callers in any component, hook, or page. |
| Authenticated? | **YES.** Server-side Supabase + rate limiting. |
| Fallback? | **YES.** Deterministic `analyzeLocally()` with region-priority analysis and camera adjustment suggestions. |

**Verdict:** Dead. The local fallback here is actually quite competent -- it could run client-side without any API call.

---

### 1.6 `/api/mistral/retry-guidance` -- REAL and ACTUALLY CALLED

**File:** `apps/web/src/app/api/mistral/retry-guidance/route.ts` (337 lines)

| Question | Answer |
|----------|--------|
| Actually calls Mistral API? | **YES.** Sends quality check results + pipeline params to Mistral for failure diagnosis and retry suggestions. |
| Prompt quality? | **Good.** Maps failure modes to actionable user guidance: "Your photo seems slightly angled. Try a straight-on selfie with even lighting." |
| Response used by pipeline? | **PARTIALLY.** Called at line 1434 of `useAvatarPipeline.ts` when quality check warns/fails. The `retryGuidance` object is stored in state and available to UI. However, the response's `paramCorrections` (shapeClampMax, expressionDamping) are **NOT applied** to the pipeline. Only the `userMessage` string is used for display. |
| Authenticated? | **YES.** Server-side Supabase. |
| Fallback? | **YES.** Deterministic analysis with issue-specific guidance. |
| Gate? | `qualityResult.overall !== "pass" && result.shapeParamsAreReal` -- runs automatically when quality fails, no env var gate. |

**Verdict:** This is the most "alive" Mistral integration. It fires automatically on quality failures. But it is advisory only -- Mistral suggests parameter corrections that are never applied.

---

## 2. Data Flow Trace

### What actually happens in `useAvatarPipeline.ts`:

```
Photo → DECA ONNX inference → FLAME params (shape100, expr50, pose6, camera3)
      → FLAME forward pass (v_template + blendshapes)
      → Texture projection (photo → UV space)
      → Normal map + AO map generation
      → Quality check (browser-side hard rules)
      → [OPTIONAL] Mistral QA review via /api/avatar/qa (fire-and-forget, result logged only)
      → [OPTIONAL] Mistral retry-guidance (fires on quality fail, userMessage stored)
      → [GATED+DEAD] Mistral validate-shape (gated by unset env var, would apply corrections)
      → State update → UI render
```

### Routes that are CALLED automatically:
| Route | When | Impact |
|-------|------|--------|
| `/api/mistral/retry-guidance` | Quality check warns/fails + DECA succeeded | Advisory only: `userMessage` shown to user. `paramCorrections` ignored. |
| `/api/avatar/qa` | DECA succeeded (always) | Fire-and-forget: result logged to console, not used in state. |

### Routes that are NEVER called:
| Route | Reason |
|-------|--------|
| `/api/mistral/validate-shape` | Gated by `NEXT_PUBLIC_ENABLE_MISTRAL_ENRICHMENT` which is never set |
| `/api/mistral/validate-blendshapes` | No caller exists anywhere |
| `/api/mistral/suggest-pbr` | No caller exists anywhere |
| `/api/mistral/detect-features` | No caller exists anywhere |
| `/api/mistral/texture-guidance` | No caller exists anywhere |

### Mistral's actual impact on pipeline output:
**Near zero.** The only route that WOULD modify pipeline state (validate-shape, which overwrites `flameParams.shape`) is gated behind an env var that is never enabled. All other routes are either uncalled or advisory-only.

---

## 3. Gap Analysis: Current State vs UE5 MetaHuman v2 Pro

| Feature | MetaHuman Pro | Current Morphaze | Gap | Severity |
|---------|--------------|------------------|-----|----------|
| **Teeth rendering** (32 teeth, gums, tongue) | Full dental rig with individual tooth geometry, enamel translucency, wet saliva layer | **Procedural teeth generator exists** (`packages/render/src/teeth-generator.ts`): upper/lower arches, 28 teeth (14+14), gums, tongue. PBR materials with IOR 1.63 enamel, SSS gums, wet clearcoat tongue. | Geometry is procedural capsules/spheres, not scanned. No per-tooth morphology. No saliva dynamics. Code exists but **not wired to browser pipeline** (only in `packages/render`). | MEDIUM -- code exists, needs integration |
| **Tongue animation** | Blendshape-driven with 4+ tongue shapes | Tongue mesh exists in teeth-generator. `tongueOut` is in ARKit 52 blendshapes. | Only `tongueOut` shape. No tongue curl, left/right, up/down. Tongue mesh is static ellipsoid, not deformed by blendshapes. | HIGH |
| **Eye rendering** (cornea, iris, sclera, pupil dilation) | Multi-layer material: cornea IOR 1.336, iris parallax, pupil dilation, sclera veins, tear film | **TSL eye shader exists** (`packages/render/src/shaders/eyes.ts`): cornea material with IOR 1.336, iris parallax, pupil dilation, sclera veins, limbal ring, tear film iridescence. Uses `MeshPhysicalNodeMaterial`. | Shader is production-quality on paper but runs only in the `packages/render` pipeline, **not the browser `AvatarViewport`**. Browser uses `meshPhysicalMaterial` with basic properties. No separate eye geometry in browser pipeline. | HIGH -- shader exists, not integrated |
| **Hair** (strand-based groom) | Full Groom pipeline (Alembic/USD), strand-level simulation | **Card-based procedural hair** (`packages/render/src/hair-generator.ts`): Catmull-Rom spline ribbons with alpha cards. Multiple hairstyle presets. | Cards, not strands. No physics simulation. No Alembic/USD groom import. This is a generation behind MetaHuman. | VERY HIGH |
| **Skin** (multi-layer SSS, pore-level detail) | 5-layer skin shader: epidermis, dermis, subcutaneous, oil, moisture | **TSL skin shader exists** (`packages/render/src/shaders/skin.ts`): multi-layer normals (UDN blending), wrinkle maps, Fresnel SSS, thickness-driven transmission, curvature scatter, per-region roughness, specular maps. | Shader is impressive but browser uses **static `meshPhysicalMaterial`** with hardcoded `roughness=0.65, clearcoat=0.15, transmission=0.1`. The TSL skin shader is not loaded in the browser. | HIGH -- code exists, not wired |
| **Facial animation** (52 ARKit + FACS) | Full FACS rig with corrective shapes, secondary dynamics | ARKit 52 mapping exists (`mapToARKit52` from `@morphaze/flame`). Blendshapes computed from DECA expression params. | No corrective shapes. No secondary dynamics (jiggle, skin sliding). Blendshapes are mapped but actual mesh deformation via blendshapes is **not implemented in browser** -- only the initial expression from photo is applied. | HIGH |
| **Lighting sync** (IBL from photo) | Dynamic HDR environment map estimated from input photo | DECA outputs 27 light coefficients (SH). Pipeline stores them in `flameParams.light`. | Light coefficients are **stored but never applied**. Viewport uses default Three.js lighting. `envMapIntensity` is available in suggest-pbr defaults but never fetched. | HIGH |
| **Topology** (50K+ vertices) | LOD 0: 50K+, LOD 4: 5K | **5,023 vertices** (FLAME base topology). 9,976 faces. | 10x below MetaHuman LOD 0. FLAME topology is inherently low-poly. No subdivision, no displacement, no LOD system. This is approximately MetaHuman LOD 3-4. | VERY HIGH |
| **Wrinkle maps** (dynamic, expression-driven) | Per-expression wrinkle activation maps, normal map blending per blendshape | TSL skin shader has `wrinkleMap` support. | Wrinkle maps are supported in the shader code but: (a) no wrinkle textures exist in the asset pipeline, (b) no expression-to-wrinkle activation logic exists, (c) browser doesn't use the TSL shader. | VERY HIGH |
| **Subsurface scattering** (true profile) | Ray-traced SSS with measured skin profiles | TSL shader: Fresnel rim + thickness-map transmission + curvature scatter. Browser: `transmission=0.1` only. | Approximation, not true SSS. Acceptable for real-time but far from ray-traced profiles. The TSL version is decent; the browser version is minimal. | MEDIUM |

---

## 4. What Can Mistral Text API Actually Do for This?

### Mistral CAN help with:
- **Parameter validation:** Checking FLAME shape/expression coefficients for anatomical plausibility. This is genuinely useful -- a text LLM can reason about whether dim[10]=4.2 is anatomically extreme. The `validate-shape` prompt demonstrates this well.
- **Blendshape contradiction detection:** Flagging mutually exclusive ARKit activations (blink + wide open). Though the local rule-based fallback does this better and faster.
- **PBR parameter suggestion:** Given photo statistics (brightness, specular peaks), suggesting material values. This is an informed lookup table, not magic -- but it works.
- **Failure diagnosis:** When quality fails, providing human-readable explanations and actionable retry guidance. This is the most natural LLM application here.
- **Texture coverage analysis:** Determining which face regions need re-capture or inpainting.

### Mistral CANNOT help with:
- **Generating geometry.** A text LLM cannot produce 50K vertices, dental scans, or strand-based groom data. No amount of Mistral prompting creates a MetaHuman-quality mesh.
- **Running neural networks.** DECA, MICA, ArcFace, GFPGAN -- these are specialized vision models. Mistral cannot replace them.
- **Creating textures.** Photo-to-UV projection is a geometric algorithm. Mistral can suggest parameters but cannot execute rasterization.
- **Real-time rendering.** Shaders, materials, GPU compute -- all outside Mistral's domain.
- **Solving the topology gap.** Going from 5K to 50K vertices requires subdivision surface algorithms or learned upsampling networks, not LLM text generation.
- **Hair simulation.** Strand physics, groom interpolation, and card generation are GPU-bound tasks.

### Honest assessment:
Mistral's role in this pipeline is **marginal quality assurance** -- a soft review layer that can catch obviously bad parameters and provide user-facing guidance. It is NOT a path to MetaHuman-level quality. The architecture of the pipeline (FLAME base mesh, DECA encoder, UV projection) determines the quality ceiling. Mistral operates within that ceiling, not above it.

---

## 5. Critical Missing Pieces for MetaHuman-Level Quality

Ranked by feasibility (most feasible first):

### Tier 1: Wire existing code (days, not weeks)

1. **Integrate TSL skin shader into browser AvatarViewport.** The `packages/render/src/shaders/skin.ts` is already written with multi-layer normals, wrinkle maps, Fresnel SSS, thickness transmission, and curvature scatter. The browser viewport uses a basic `meshPhysicalMaterial` with hardcoded values. Swap it. This alone would be the single biggest visual improvement.

2. **Integrate TSL eye shader into browser.** `packages/render/src/shaders/eyes.ts` has cornea IOR, iris parallax, pupil dilation, and tear film. Currently unused in browser. Requires adding separate eye sphere geometry to the FLAME mesh.

3. **Wire teeth/tongue generator to browser pipeline.** `packages/render/src/teeth-generator.ts` generates mouth interior geometry. Currently only available in the server-side render package. Attach to FLAME jaw bone for open-mouth avatars.

4. **Enable Mistral enrichment by default.** Set `NEXT_PUBLIC_ENABLE_MISTRAL_ENRICHMENT=true` in `.env` and `apps/web/.env.local`. This activates shape correction on quality failures. Also wire `suggest-pbr` and `detect-features` routes to the pipeline.

5. **Apply DECA lighting coefficients.** The pipeline extracts 27 SH light coefficients from the photo but discards them. Use them to create an approximate environment map or at minimum adjust the viewport light direction/intensity.

### Tier 2: Moderate engineering (weeks)

6. **Subdivision surface for topology uplift.** Apply 1-2 levels of Loop or Catmull-Clark subdivision to the 5,023-vertex FLAME mesh to reach ~20K-40K vertices. This is a known algorithm, implementable in a Web Worker. Displacement mapping on the subdivided mesh using the normal map would add geometric detail.

7. **Expression-driven wrinkle activation.** Create a mapping from ARKit blendshape weights to wrinkle map intensity per region (forehead wrinkles when browDown, nasolabial folds when mouthSmile). The TSL shader already supports wrinkle maps -- only the activation logic and the textures are missing.

8. **Real-time blendshape deformation in browser.** Currently the mesh is static after initial FLAME forward pass. Implement morph target animation using the ARKit 52 blendshape deltas (already computed by `mapToARKit52`). Three.js supports morph targets natively.

### Tier 3: Significant investment (months)

9. **MICA or similar high-fidelity face reconstruction.** DECA coarse encoder produces decent but not exceptional shape predictions. MICA (CVPR 2022) or HRN (ICCV 2023) produce significantly better identity preservation. These are larger models (~200MB+) but could run server-side.

10. **Strand-based hair system.** Replace card-based hair with a proper strand generator (even a simplified version like Unreal's hair cards with correct strand width tapering, proper AO, and anisotropic specular). For true MetaHuman parity, this requires a groom asset pipeline (Alembic import, guide-to-strand interpolation).

### Tier 4: Beyond current architecture (requires rethinking)

- **True SSS profile rendering** -- requires custom shader passes or WebGPU compute
- **50K+ vertex topology** -- requires either FLAME upsampling network or switching to a different base mesh (MetaHuman DNA, ICT topology)
- **Full FACS rig with corrective shapes** -- requires per-combination corrective blendshapes (combinatorial explosion)
- **Hair physics simulation** -- requires GPU particle system or Verlet integration
- **Pore-level displacement** -- requires 4K+ displacement maps and tessellation shader support

---

## 6. Summary Scorecard

| Dimension | Score | Notes |
|-----------|-------|-------|
| Mistral route code quality | **8/10** | Well-engineered: auth, rate limiting, validation, fallbacks, good prompts |
| Mistral route integration | **2/10** | 4 of 6 routes have zero callers. 1 is gated behind unset env var. 1 is advisory only. |
| Mistral pipeline impact | **1/10** | Near-zero effect on actual avatar output in any deployment |
| TSL shader code quality | **8/10** | Skin, eyes, teeth materials are well-written with real physically-based parameters |
| TSL shader integration | **1/10** | Browser viewport uses basic `meshPhysicalMaterial`, ignoring all TSL shaders |
| Teeth/tongue implementation | **6/10** | Generator exists with good anatomy but uses procedural primitives, not scanned geometry |
| Hair implementation | **4/10** | Card-based ribbons -- functional but a generation behind strand-based |
| Overall MetaHuman parity | **2/10** | FLAME 5K mesh with photo texture. Light-years from MetaHuman Pro. |

---

## 7. The Uncomfortable Truth

The codebase contains a significant amount of well-written code that is **not connected to anything**:

- 6 Mistral API routes, of which 1 fires automatically and has no effect on output
- A TSL skin shader with multi-layer SSS that the browser never loads
- A TSL eye shader with cornea refraction that the browser never loads
- A teeth/tongue generator that the browser never instantiates
- DECA lighting coefficients that are computed and discarded
- A `photo-stats.ts` module that computes stats for Mistral routes that are never called

The gap between "code that exists in packages/" and "code that runs in the browser" is the real story here. Mistral is a footnote. The primary bottleneck is **integration**, not intelligence. A text LLM cannot bridge a 10x vertex count gap or replace a multi-layer skin shader. What it can do -- validate parameters, suggest corrections, provide guidance -- it does competently in code that never executes.

**Recommendation:** Before adding any more Mistral routes or AI features, wire the existing render pipeline (`packages/render`) into the browser viewport. That single integration task would do more for visual quality than any amount of LLM parameter tuning.
