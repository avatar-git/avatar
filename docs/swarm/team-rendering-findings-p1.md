# Team Rendering Findings -- P1 Premium Finishing Audit

**Scope:** P1 Item 7 -- Premium finishing incomplete as full browser-native architecture
**Date:** 2026-03-29
**Auditor:** Premium Finishing & Rendering Audit Team

---

## Summary

The rendering pipeline has solid foundations (TSL shaders, WebGPU with WebGL fallback, 3-point lighting, PBR materials) but has critical gaps in: (a) DECA detail decoder output never reaching the browser renderer, (b) no displacement/normal map generation from detail codes, (c) the composite post-processing shader being a stub with no GPU implementation, (d) no region-aware rendering controls, and (e) no temporal coherence handling for animated avatars. The AvatarViewport component duplicates renderer logic and does not use any premium shaders.

---

## Findings

### CHK-RENDER-001: Skin shader is Fresnel-approximation only, not pre-integrated SSS
**Severity:** MEDIUM
**File:** `packages/render/src/shaders/skin.ts`
**Detail:** The skin shader uses a Fresnel rim-light term multiplied by a subsurface color. This is explicitly noted in comments as "NOT a pre-integrated LUT-based SSS (Penner 2011)." True subsurface scattering requires either a pre-integrated diffusion profile LUT texture or screen-space SSS. The current approach produces visible rim glow but lacks the characteristic soft light bleed through ears, nostrils, and thin skin regions.
**Remediation (REM-RENDER-001):** Implement pre-integrated skin BRDF LUT (Penner 2011 / Jimenez 2015) as a TSL texture lookup. Generate a 2D LUT encoding scattering profiles indexed by NdotL and curvature. Apply per-pixel curvature estimation from the normal map for spatially-varying SSS.

---

### CHK-RENDER-002: DECA detail decoder output not wired to browser rendering
**Severity:** HIGH
**Files:** `packages/ml-core/src/deca/detail-decoder.ts`, `packages/render/src/shaders/skin.ts`, `packages/render/src/renderer.ts`
**Detail:** The `DECADetailDecoder` class in ml-core correctly generates a 256x256 UV displacement map from the 128-dim detail code + expression + jaw pose. However, there is zero reference to displacement maps, detail textures, or the detail decoder anywhere in the `packages/render/` directory. The skin shader config (`SkinShaderConfig`) has no `displacementMap` or `detailNormalMap` property. The renderer's `loadGLB()` path does not apply displacement. The Prisma schema stores `flameDetailCode` (Json field for Float32[128]) but the rendering pipeline never consumes it.
**Remediation (REM-RENDER-002):** Add `displacementMap` and `detailNormalMap` fields to `SkinShaderConfig`. In the skin shader, convert the 256x256 displacement Float32Array to a Three.js `DataTexture`, compute a tangent-space normal map from the displacement via Sobel/central-difference, and apply it as an additional normal perturbation layered on top of the base normal map. Wire `DECADetailDecoder.decode()` output into the renderer via an `applyDetailMap(displacementData: Float32Array)` method on `AvatarRenderer`.

---

### CHK-RENDER-003: No wrinkle/pore detail in any rendering path
**Severity:** HIGH
**Files:** `packages/render/src/shaders/skin.ts`, `packages/render/src/renderer.ts`
**Detail:** Searching for "wrinkle", "pore", "detail", and "displacement" across `packages/render/` and `apps/web/` yields zero hits in rendering code. The checklist items (1668: pore detail map intensity slider, 1671: wrinkles deepen with expression) are entirely unimplemented. The skin shader applies tone correction and Fresnel rim but has no mechanism for micro-geometry detail.
**Remediation (REM-RENDER-003):** Implement expression-driven dynamic wrinkle maps. Create a wrinkle map atlas (forehead, nasolabial, crow's feet, chin) driven by ARKit blendshape weights. Blend wrinkle normal perturbations proportional to expression intensity (e.g., `browInnerUp` drives forehead wrinkles). This requires a `WrinkleMapController` that maps blendshape weights to wrinkle map blend factors.

---

### CHK-RENDER-004: Composite post-processing shader is a CPU stub, not a GPU pass
**Severity:** MEDIUM
**File:** `packages/render/src/shaders/composite.ts`
**Detail:** The composite shader is described as a "single-pass 4-effect pipeline" (Avaturn approach) but the implementation is entirely CPU-side JavaScript math functions (`applyBrightnessContrast()`, `computeVignette()`). These operate on individual pixel values, not as GPU shader nodes. The code comments state "In Three.js r171+, this would be used with the pass system" but no TSL node graph is implemented. The actual `PostProcessingPipeline` in `post-processing.ts` uses the multi-pass `EffectComposer` approach instead, contradicting the single-pass design.
**Remediation (REM-RENDER-004):** Rewrite `composite.ts` as a proper TSL node-based post-processing pass using `tslFn`, `screenUV`, and `texture` nodes. Implement bloom extraction, brightness/contrast, LUT color grading, and vignette as a single fullscreen quad shader. Integrate with the renderer's post-processing path, replacing or augmenting the `EffectComposer` pipeline.

---

### CHK-RENDER-005: Post-processing pipeline not integrated into renderer
**Severity:** MEDIUM
**Files:** `packages/render/src/renderer.ts`, `packages/render/src/post-processing.ts`
**Detail:** The `AvatarRenderer` class renders directly via `this.renderer.render(this.scene, this.camera)` in its render loop (line 377). The `PostProcessingPipeline` class exists but is never instantiated or called from the renderer. There is no public API to enable post-processing effects (bloom, DoF) on the avatar renderer. The render loop has no hook point for the composer.
**Remediation (REM-RENDER-005):** Integrate `PostProcessingPipeline` into `AvatarRenderer`. Add `enablePostProcessing()` method that initializes the pipeline. Modify the render loop to call `this.postProcessing.render()` when enabled, falling back to direct render otherwise. Expose bloom/DoF controls via the renderer API.

---

### CHK-RENDER-006: AvatarViewport.tsx duplicates renderer and ignores premium shaders
**Severity:** HIGH
**File:** `apps/web/src/components/AvatarViewport.tsx`
**Detail:** The React component uses `@react-three/fiber` Canvas with inline `meshPhysicalMaterial` (line 127-139) instead of the TSL skin/hair/eye shaders from `packages/render`. It creates its own lighting setup (lines 153-158) that differs from the renderer's 3-point setup. It does not use `AvatarRenderer`, `PostProcessingPipeline`, or any material from `material-factory.ts`. The premium shader pipeline (skin SSS, eye cornea refraction, hair anisotropy) is entirely bypassed. This means the actual user-facing rendering has none of the premium features.
**Remediation (REM-RENDER-006):** Replace the inline R3F material with the TSL shaders. Either: (a) integrate `AvatarRenderer` as a custom R3F component using `useThree()` to access the renderer/scene, or (b) create R3F wrapper components (`<SkinMaterial>`, `<EyeMaterial>`, `<HairMaterial>`) that call `createSkinMaterial()` etc. and attach to meshes via `attach="material"`. Ensure the viewport uses the same lighting model as the renderer.

---

### CHK-RENDER-007: No region-aware rendering controls
**Severity:** MEDIUM
**Files:** `packages/render/src/shaders/skin.ts`, `packages/render/src/material-factory.ts`
**Detail:** The skin shader applies uniform tone correction (redness, brightness, contrast) across the entire face. There is no per-region segmentation (forehead, cheeks, nose, chin, lips, ears). The material factory applies the same `roughness=0.55, clearcoat=0.15` to all skin meshes. Real faces have spatially-varying properties: oilier T-zone (lower roughness), drier cheeks (higher roughness), thinner skin on eyelids and ears (more SSS), and redder lips. No region mask texture is referenced anywhere.
**Remediation (REM-RENDER-007):** Add a UV-space region mask texture (R=forehead, G=cheeks, B=nose, A=chin, second texture for lips/ears) to `SkinShaderConfig`. Use the mask to modulate roughness, SSS intensity, redness correction, and clearcoat per-region. Provide per-region uniform sliders for artistic control.

---

### CHK-RENDER-008: No temporal coherence or stability handling for animation
**Severity:** HIGH
**Files:** `packages/render/src/renderer.ts`, `packages/render/src/animation-controller.ts`
**Detail:** Searching for "temporal", "coherence", "stability", "jitter", "flicker" in `packages/render/` yields only smoothing in the pulse-mapper (bio-reactive) and audio-life-bridge (audio-driven). The main animation controller and renderer have no temporal anti-aliasing (TAA), no morph target weight smoothing, no velocity-based motion blur, and no jitter mitigation for blendshape transitions. Rapid blendshape changes (e.g., live tracking or audio-driven lip sync) will produce visually jarring frame-to-frame jumps. The Gaussian avatar path (`gaussian-avatar.ts`) also has no temporal coherence -- it recomputes positions from scratch each frame with no smoothing.
**Remediation (REM-RENDER-008):** Implement: (a) Exponential moving average (EMA) smoothing on blendshape weight updates in `AvatarAnimationController.setFaceWeight()` with configurable alpha (default 0.3). (b) TAA pass in the post-processing pipeline using Three.js `TAARenderPass` or a custom jitter-based approach. (c) Velocity buffer for motion-blur support on rapid head/body movement. (d) Frame-to-frame position interpolation in `updateGaussianPositions()` for the Gaussian avatar path.

---

### CHK-RENDER-009: Eye shader does not apply limbal ring or sclera veining
**Severity:** LOW
**File:** `packages/render/src/shaders/eyes.ts`
**Detail:** The eye shader config has `limbalRingDarkness` and `scleraTexture` fields, and the comments describe "limbal ring" and "sclera red veining." However, the `createEyeMaterial()` function stores `uLimbalDarkness` as a uniform but never applies it in the color node graph. The sclera texture is accepted in the config but never sampled. The pupil dilation uniform modulates parallax depth but there is no visual pupil rendering (no dark circle that expands/contracts).
**Remediation (REM-RENDER-009):** Implement limbal ring as a radial distance-from-iris-center darkening term in the TSL node graph. Sample and blend the sclera texture for the eye white region. Add a pupil mask (distance-based circle in UV space) that darkens with `uPupilDilation` controlling the radius.

---

### CHK-RENDER-010: Hair shader uses single-lobe GGX, not Kajiya-Kay
**Severity:** LOW
**File:** `packages/render/src/shaders/hair.ts`
**Detail:** The hair shader correctly uses Three.js `anisotropy` for stretched highlights but this is a single-lobe GGX model, not the industry-standard Kajiya-Kay dual-lobe model used in film and game production (Marschner 2003). The current approach lacks the characteristic primary specular (shifted toward root) and secondary specular (shifted toward tip, colored by hair pigment) that make hair look realistic. This is explicitly acknowledged in comments.
**Remediation (REM-RENDER-010):** For premium tier, implement a custom TSL Kajiya-Kay dual-lobe specular node. Use tangent direction from the hair strand direction (stored as vertex attribute or derived from UV). Primary lobe: narrow, white, shifted rootward. Secondary lobe: broad, colored by hair pigment, shifted tipward. This requires custom `tslFn` nodes since Three.js built-in anisotropy does not support dual-lobe.

---

### CHK-RENDER-011: Renderer loadAvatar() raw path uses plain MeshPhysicalMaterial
**Severity:** MEDIUM
**File:** `packages/render/src/renderer.ts` (lines 302-358)
**Detail:** The `loadAvatar(data: AvatarMeshData)` method (raw vertex data path) creates a plain `MeshPhysicalMaterial` with hardcoded `color: 0xddbbaa, roughness: 0.6`. It does not use any TSL shaders. The comment says "upgrade to TSL in Phase 2 integration" but this has not happened. Only the `loadGLB()` path attempts to apply premium shaders, and even there the async import pattern means shader application is fire-and-forget with no error reporting.
**Remediation (REM-RENDER-011):** Apply `createSkinMaterial()` in the `loadAvatar()` path when texture data is available. Make the GLB path's shader application synchronous or awaited so failures are surfaced. Add a `materialUpgradeStatus` property to report which premium shaders were successfully applied.

---

### CHK-RENDER-012: No IBL/environment map in the standalone renderer
**Severity:** LOW
**File:** `packages/render/src/renderer.ts`
**Detail:** The `AvatarRenderer` uses directional + hemisphere lights but has no HDR environment map (IBL). The comment in the class header says "HDR environment lighting (photo studio IBL)" but `setupLighting()` only creates directional lights. In contrast, `AvatarViewport.tsx` uses `<Environment preset="studio" />` from drei. Without IBL, PBR materials (especially eyes with high clearcoat and hair with anisotropy) will lack realistic reflections and ambient lighting.
**Remediation (REM-RENDER-012):** Load a photo studio HDR environment map (e.g., from Polyhaven or bundled as KTX2) and set it as `scene.environment`. Use `PMREMGenerator` to generate prefiltered mipmaps for specular reflections. Provide a `setEnvironment(hdrUrl: string)` API.

---

## Priority Summary

| Severity | Count | Findings |
|----------|-------|----------|
| HIGH     | 4     | CHK-RENDER-002, 003, 006, 008 |
| MEDIUM   | 4     | CHK-RENDER-001, 004, 005, 007, 011 |
| LOW      | 3     | CHK-RENDER-009, 010, 012 |

### Critical Path (HIGH items)

1. **CHK-RENDER-006** -- AvatarViewport bypasses all premium shaders. Users see plain PBR, not the TSL pipeline. This is the single most impactful fix: connect the existing shaders to the actual UI.
2. **CHK-RENDER-002** -- DECA detail decoder output (wrinkles/pores as displacement) never reaches the GPU. The ML pipeline produces this data but rendering discards it.
3. **CHK-RENDER-003** -- No wrinkle/pore detail in any form. Combined with CHK-RENDER-002, this means zero micro-geometry detail in the browser.
4. **CHK-RENDER-008** -- No temporal coherence. Animated avatars (lip sync, expressions) will exhibit jitter and popping without smoothing.

---

## Architecture Observation

There are two parallel rendering paths that have diverged:

1. **`AvatarRenderer`** (packages/render) -- Standalone Three.js class with TSL shader integration via `loadGLB()`, but no post-processing integration and no R3F support.
2. **`AvatarViewport`** (apps/web) -- React Three Fiber component with inline materials and drei helpers, but no premium shader usage.

These need to be unified. The recommended approach is to make `AvatarRenderer` the canonical rendering engine and create R3F bridge components that delegate to it, rather than maintaining two independent rendering stacks.
