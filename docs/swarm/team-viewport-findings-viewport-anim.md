# Viewport & Rendering Audit: CHK-VIEWPORT-1001 to 1040, CHK-VIEWPORT-1081 to 1110

> **Audit Date:** 2026-03-30
> **Auditor:** Viewport & Rendering Audit Team (Domain Agent)
> **Prior Claim:** 39% viewport, 33% lighting
> **Revised Verdict:** 22.5% viewport (9/40), 10% lighting (3/30)
> **Build Status:** `three@0.171.0` installed. TSL/WebGPU modules present. Typecheck log is clean. However, `spectorjs` is NOT in dependencies (dynamic import will fail). No render/viewport/lighting tests exist anywhere in the repo.

---

## Methodology

For each item, the following falsification checks were applied:

1. **Source Exists** -- Is there code that addresses this feature?
2. **Complete Implementation** -- Is the code a real implementation (not a stub, comment, or TODO)?
3. **Reachable Code Path** -- Is the code wired into a component/scene that can actually execute?
4. **Dependencies Installed** -- Are all required npm packages present?
5. **Tests Exist** -- Are there unit/integration/snapshot tests?

Verdicts: **PASS** (fully implemented and reachable), **PARTIAL** (code exists but incomplete or unreachable), **FAIL** (missing or stub-only).

---

## SECTION 1: CINEMATIC VIEWPORT CORE ENGINE (1001-1040)

### CHK-VIEWPORT-1001: Native device resolution rendering
- **Verdict: PASS**
- **Evidence:** `renderer.ts:127` calls `renderer.setPixelRatio(this.config.pixelRatio ?? window.devicePixelRatio)`. `AvatarViewport.tsx` R3F Canvas inherits device pixel ratio by default. Both paths set explicit width/height via `setSize()`.
- **Tests:** None.

### CHK-VIEWPORT-1002: WebGPU renderer with WebGL2 fallback
- **Verdict: PASS**
- **Evidence:** `renderer.ts:93-122` -- `initialize()` attempts `WebGPURenderer` import from `three/webgpu`, catches failure, falls back to `WebGLRenderer`. Dispatches `morphaze:renderer-fallback` custom event on fallback. `three@0.171.0` ships `three.webgpu.js`. Both paths are exercised via try/catch.
- **Tests:** None.

### CHK-VIEWPORT-1003: WebGPU real-time global illumination (screen-space)
- **Verdict: FAIL**
- **Evidence:** No screen-space GI implementation exists. The WebGPU path uses the same 3-point lighting as WebGL. No `SSGIPass`, `GTAOPass`, or custom GI shader is wired. The TSL shaders (skin, hair, eyes) do not implement any GI technique.
- **REM-VIEWPORT-1003:** Implement SSGI or at minimum wire `GTAOPass` (available in `three/addons/postprocessing/GTAOPass.js`) into the post-processing pipeline for the WebGPU path.

### CHK-VIEWPORT-1004: WebGL2 visual parity with reduced post-processing
- **Verdict: PARTIAL**
- **Evidence:** The fallback path in `renderer.ts` creates a `WebGLRenderer` with identical lighting. However, TSL shaders (`skin.ts`, `hair.ts`, `eyes.ts`) import from `three/webgpu` (`MeshPhysicalNodeMaterial`) and will throw on WebGL-only runtimes. The `loadGLB` method catches these errors gracefully (`.catch(() => {})`), keeping the original GLB material. Post-processing (`PostProcessingPipeline`) uses standard `EffectComposer` which works on both backends. The result is visual parity is "accidental" -- WebGL users get default GLB materials, not intentionally matched reduced materials.
- **REM-VIEWPORT-1004:** Create explicit WebGL-compatible material assignments (using `MeshPhysicalMaterial` instead of `MeshPhysicalNodeMaterial`) so visual parity is intentional, not just error-swallowing.

### CHK-VIEWPORT-1005: Toggleable framerate counter in developer overlay
- **Verdict: FAIL**
- **Evidence:** No FPS counter, stats panel, or developer overlay exists in any viewport component. No `Stats` import from `three/addons`. The `spector-hook.ts` is a WebGL inspector, not an FPS counter.
- **REM-VIEWPORT-1005:** Add `Stats` from `three/addons/libs/stats.module.js` or a custom FPS counter, toggled via URL param `?debug=fps` or keyboard shortcut.

### CHK-VIEWPORT-1006: 60fps with fully textured MetaHuman mesh
- **Verdict: FAIL (unverifiable)**
- **Evidence:** No performance benchmarks, no frame budget analysis, no LOD system. The render loop (`renderer.ts:366-379`) is a basic `requestAnimationFrame` loop with no frame timing instrumentation. Cannot verify this claim without runtime testing, but the absence of any performance monitoring or adaptive quality makes it unlikely to be guaranteed.
- **REM-VIEWPORT-1006:** Add frame timing instrumentation, GPU budget monitoring, and adaptive quality controls. Add performance regression tests.

### CHK-VIEWPORT-1007: 30fps on mobile with LOD auto-switching
- **Verdict: FAIL**
- **Evidence:** No LOD system exists. No `LOD` object from Three.js is used. No mesh simplification, no mobile detection, no adaptive mesh quality.
- **REM-VIEWPORT-1007:** Implement `THREE.LOD` with at minimum 3 detail levels. Add mobile detection and automatic LOD tier selection.

### CHK-VIEWPORT-1008: Dynamic resolution scaling on framerate drop
- **Verdict: FAIL**
- **Evidence:** No dynamic resolution scaling. `setPixelRatio` is called once at init and never adjusted. No frame timing feedback loop.
- **REM-VIEWPORT-1008:** Implement adaptive `setPixelRatio()` based on rolling frame time average.

### CHK-VIEWPORT-1009: Temporal anti-aliasing (TAA)
- **Verdict: FAIL**
- **Evidence:** `three@0.171.0` ships `TAARenderPass.js` in addons, but it is not imported or used anywhere. The renderer uses only hardware MSAA (`antialias: true`).
- **REM-VIEWPORT-1009:** Wire `TAARenderPass` into `PostProcessingPipeline`.

### CHK-VIEWPORT-1010: FXAA fallback when TAA too expensive
- **Verdict: FAIL**
- **Evidence:** No FXAA implementation. `three@0.171.0` does not ship a standalone `FXAAPass` in the postprocessing folder (only `SMAAPass`). No AA fallback chain exists.
- **REM-VIEWPORT-1010:** Implement FXAA via custom shader or use `SMAAPass` as the fallback. Requires frame budget detection from CHK-1008.

### CHK-VIEWPORT-1011: Seamless gradient background
- **Verdict: PASS**
- **Evidence:** `AvatarViewport.tsx:149` sets `style={{ background: "linear-gradient(180deg, #0b1325 0%, #060e20 100%)" }}` on the Canvas. `renderer.ts:83` sets `scene.background` to a solid color. The R3F component has a proper CSS gradient.
- **Tests:** None.

### CHK-VIEWPORT-1012: HDR IBL environment map for ambient reflections
- **Verdict: PARTIAL**
- **Evidence:** `AvatarViewport.tsx:158` and `AvatarScene.tsx:93` use `<Environment preset="studio" />` from `@react-three/drei`, which loads a built-in HDR environment for IBL. However, the core `renderer.ts` does NOT load any HDR environment -- it only uses directional lights. The R3F components get IBL; the vanilla renderer does not. No `RGBELoader`, `PMREMGenerator`, or HDR file loading exists in `packages/render/`.
- **REM-VIEWPORT-1012:** Add HDR environment loading to the core `AvatarRenderer` class using `RGBELoader` + `PMREMGenerator`, not just in R3F wrappers.

### CHK-VIEWPORT-1013: Multiple HDR environments selectable
- **Verdict: PARTIAL**
- **Evidence:** `SceneSelector.tsx` defines 6 scene presets (Studio Dark, Studio Light, Studio Blue, Warm Gradient, Cool Gradient, Transparent) but these are ALL solid colors (`bgColor`). The `hdriUrl` field exists in the interface but is `undefined` for all presets. No actual HDR files are referenced or shipped. The `<Environment preset="studio" />` in R3F components is hardcoded, not switchable.
- **REM-VIEWPORT-1013:** Populate `hdriUrl` in `ScenePreset` entries with actual `.hdr` files. Wire scene selection to change the `<Environment>` preset or load custom HDR.

### CHK-VIEWPORT-1014: Environment rotation slider
- **Verdict: FAIL**
- **Evidence:** No environment rotation control exists. `SceneSelector.tsx` only has a color picker. No `scene.environment.rotation` or `environmentRotation` property is set anywhere.
- **REM-VIEWPORT-1014:** Add rotation uniform/slider that sets `scene.environmentRotation` (Three.js r171 supports this natively).

### CHK-VIEWPORT-1015: Real-time contact shadow under avatar
- **Verdict: PASS**
- **Evidence:** `AvatarScene.tsx:97-101` uses `<ContactShadows position={[0,-0.8,0]} opacity={0.4} scale={3} blur={2} />` from drei. `AvatarViewport.tsx:171-174` has a manual ground plane mesh. `renderer.ts:223-224` sets `castShadow=true` and `receiveShadow=true` on loaded meshes.
- **Tests:** None.

### CHK-VIEWPORT-1016: Shadow softness adjusts based on key light distance
- **Verdict: FAIL**
- **Evidence:** Shadow parameters are hardcoded. `ContactShadows` in `AvatarScene.tsx` uses fixed `blur={2}`. No dynamic shadow softness calculation based on light distance.
- **REM-VIEWPORT-1016:** Compute shadow map bias and blur based on light-to-subject distance.

### CHK-VIEWPORT-1017: Depth-of-field bokeh effect
- **Verdict: PASS**
- **Evidence:** `PostProcessingPipeline.enableDoF()` (`post-processing.ts:89-107`) dynamically imports `BokehPass` from `three/addons/postprocessing/BokehPass.js` (confirmed present). Creates pass with configurable focus, aperture, maxblur. Inserts before OutputPass.
- **Tests:** None.

### CHK-VIEWPORT-1018: DoF focus point follows face center automatically
- **Verdict: FAIL**
- **Evidence:** `BokehPass` is created with a static `focus: 1.5` default. No code tracks the face/head position and updates the focus distance dynamically. The `DoFConfig.focus` is set once.
- **REM-VIEWPORT-1018:** In the render loop, compute distance from camera to head bone world position and update `bokehPass.uniforms.focus.value` each frame.

### CHK-VIEWPORT-1019: Bloom on high-specular surfaces
- **Verdict: PASS**
- **Evidence:** `PostProcessingPipeline.enableBloom()` (`post-processing.ts:65-87`) dynamically imports `UnrealBloomPass`, configures strength/radius/threshold. `composite.ts` also has bloom settings. Both are complete implementations with configurable thresholds.
- **Tests:** None.

### CHK-VIEWPORT-1020: Bloom intensity subtle by default, adjustable
- **Verdict: PASS**
- **Evidence:** Default bloom strength is `0.8` with threshold `0.6` in `PostProcessingPipeline`. `composite.ts` defaults to `bloomIntensity: 0.15` with threshold `0.8`. Both are conservative. The `BloomConfig` interface allows runtime adjustment.
- **Tests:** None.

### CHK-VIEWPORT-1021: Screen-space reflections for metallic accessories
- **Verdict: FAIL**
- **Evidence:** `three@0.171.0` ships `SSRPass.js` but it is not imported or used anywhere. No SSR code in the renderer or post-processing pipeline. Metallic accessories rely only on environment map reflections (which themselves are only in the R3F path, per CHK-1012).
- **REM-VIEWPORT-1021:** Wire `SSRPass` from `three/addons/postprocessing/SSRPass.js` into `PostProcessingPipeline`. Requires depth buffer access.

### CHK-VIEWPORT-1022: Ambient occlusion (SSAO)
- **Verdict: FAIL**
- **Evidence:** `three@0.171.0` ships `SSAOPass.js` and `GTAOPass.js` but neither is imported or used. No AO implementation in post-processing or shaders.
- **REM-VIEWPORT-1022:** Add `SSAOPass` or `GTAOPass` to `PostProcessingPipeline`. Configure radius for face-scale geometry.

### CHK-VIEWPORT-1023: SSAO intensity balanced
- **Verdict: FAIL**
- **Evidence:** No SSAO exists (blocked by CHK-1022).
- **REM-VIEWPORT-1023:** Depends on CHK-1022. Tune `radius`, `minDistance`, `maxDistance` to avoid over-darkening eye sockets.

### CHK-VIEWPORT-1024: Subsurface scattering for skin translucency
- **Verdict: PARTIAL**
- **Evidence:** `skin.ts:79-177` implements a **Fresnel-based SSS approximation** using TSL. It is clearly documented as "NOT a pre-integrated LUT-based SSS" (lines 9-12, 66-77). The implementation multiplies a subsurface color by a Fresnel term, creating rim-light translucency. `material-factory.ts:82-88` uses `MeshPhysicalMaterial` attenuation properties (transmission=0, thickness=0.5, attenuationColor, attenuationDistance) for a PBR-based SSS approximation. Both are real implementations, but neither is true diffusion-profile SSS. The Fresnel approach is a legitimate real-time approximation commonly used in games.
- **REM-VIEWPORT-1024:** The current Fresnel SSS is functional for real-time use. For "MetaHuman-grade" quality, implement pre-integrated SSS using a diffusion profile LUT texture (Penner 2011 method).

### CHK-VIEWPORT-1025: SSS light bleeding through ears and nose
- **Verdict: FAIL**
- **Evidence:** The Fresnel-based SSS in `skin.ts` only produces rim lighting at silhouette edges. It does not model light transmission through thin geometry (ears, nose tip). True thin-surface translucency requires either screen-space thickness estimation or a pre-baked thickness map, neither of which exists.
- **REM-VIEWPORT-1025:** Add a thickness map channel to `SkinShaderConfig` and modulate SSS intensity based on mesh thickness. Or implement screen-space thickness estimation.

### CHK-VIEWPORT-1026: SSS matches skin tone
- **Verdict: PARTIAL**
- **Evidence:** `skin.ts:88-90` has a configurable `subsurfaceColor` uniform (default `Color(0.8, 0.3, 0.2)`). The color can be set per-avatar. However, no automatic skin tone detection or mapping exists -- the developer must manually set the SSS color to match the avatar's skin tone.
- **REM-VIEWPORT-1026:** Add automatic SSS color derivation from the diffuse texture (sample average skin color and shift toward red).

### CHK-VIEWPORT-1027: Eye caustics (light refraction in iris)
- **Verdict: FAIL**
- **Evidence:** `eyes.ts:40-58` creates a cornea material with `transmission=0.95` and `ior=1.336`, which enables refraction through the cornea. However, this produces generic glass-like refraction, not caustic patterns on the iris. No caustic texture, light gathering, or photon mapping is implemented.
- **REM-VIEWPORT-1027:** Add an iris caustic texture or screen-space caustic approximation to the eye shader.

### CHK-VIEWPORT-1028: Eye wetness layer (clear coat on sclera)
- **Verdict: PASS**
- **Evidence:** `eyes.ts:66-91` creates an eye material with `clearcoat=0.3` and `clearcoatRoughness=0.2` for moisture sheen. The cornea material (`createEyeCorneaMaterial`) has `clearcoat=1.0` and `clearcoatRoughness=0.0` for perfect specular reflection. Both are functional implementations.
- **Tests:** None.

### CHK-VIEWPORT-1029: Tear duct moisture highlight
- **Verdict: FAIL**
- **Evidence:** No tear duct specific geometry, texture, or shader exists. The eye material applies uniform properties across the entire eye mesh. No caruncle/lacrimal mesh part detection.
- **REM-VIEWPORT-1029:** Add tear duct zone detection (via mesh name or UV region) with localized specular boost.

### CHK-VIEWPORT-1030: Anisotropic hair specular (Marschner model)
- **Verdict: PARTIAL**
- **Evidence:** `hair.ts:109-113` sets `material.anisotropy=0.8` and `material.anisotropyRotation=0` using `MeshPhysicalNodeMaterial`. This is Three.js's built-in anisotropic shading, which produces Kajiya-Kay-like highlights. It is NOT a full Marschner model (which has R, TT, TRT lobes). The implementation is documented as "Kajiya-Kay approximation via PBR" (line 109). This is a legitimate real-time approximation but not Marschner.
- **REM-VIEWPORT-1030:** For Marschner-grade hair, implement dual specular lobes (primary + secondary shift) as TSL nodes. Current Kajiya-Kay approximation is acceptable for real-time.

### CHK-VIEWPORT-1031: Hair alpha without z-fighting
- **Verdict: PASS**
- **Evidence:** `hair.ts:115-116` sets `transparent=true`, `alphaTest=0.1`, and `material-factory.ts:105-109` sets `alphaTest=0.5`, `depthWrite=true`, `renderOrder=1`. The combination of alpha test + depth write + render ordering is the standard technique to prevent z-fighting in hair transparency.
- **Tests:** None.

### CHK-VIEWPORT-1032: Hair casts soft self-shadows on face
- **Verdict: FAIL**
- **Evidence:** `renderer.ts:223-224` enables `castShadow` and `receiveShadow` on all meshes including hair. However, no shadow map configuration exists (no `light.shadow.mapSize`, `shadow.bias`, `shadow.radius`). The `AvatarScene.tsx:78-80` sets `shadow-mapSize` to 1024x1024 but only in the R3F component, not in the core renderer. Self-shadowing of transparent hair onto face requires careful shadow bias tuning which is absent.
- **REM-VIEWPORT-1032:** Configure shadow map parameters on directional lights in `setupLighting()`. Set `shadow.bias`, `shadow.normalBias` for hair self-shadow. Consider variance shadow maps for soft hair shadows.

### CHK-VIEWPORT-1033: Fabric materials (cloth shading)
- **Verdict: FAIL**
- **Evidence:** `material-factory.ts:121-123` assigns a generic PBR material (roughness=0.7, metalness=0.0) to clothing. No cloth-specific shading (sheen for velvet, subsurface for silk, diffuse for cotton). No fabric material variants.
- **REM-VIEWPORT-1033:** Create fabric material presets using `MeshPhysicalMaterial` sheen properties (velvet: high sheen, low roughness; cotton: high roughness; silk: low roughness + clearcoat; denim: high roughness + normal map).

### CHK-VIEWPORT-1034: Volumetric fog for atmospheric shots
- **Verdict: FAIL**
- **Evidence:** No fog implementation. No `scene.fog`, no volumetric shader, no `FogExp2`.
- **REM-VIEWPORT-1034:** Add `scene.fog = new THREE.FogExp2()` with configurable density, or implement a volumetric fog post-process.

### CHK-VIEWPORT-1035: Tone mapping (ACES filmic)
- **Verdict: PASS**
- **Evidence:** `AvatarViewport.tsx:150` sets `toneMapping: THREE.ACESFilmicToneMapping` and `toneMappingExposure: 1.2` on the R3F Canvas. The core `renderer.ts` sets `outputColorSpace = SRGBColorSpace` but does NOT set tone mapping. The `PostProcessingPipeline` uses `OutputPass` which handles tone mapping. Partial coverage: R3F path and post-processing path have it, but standalone renderer does not.
- **Tests:** None.

### CHK-VIEWPORT-1036: Color grading LUT
- **Verdict: PARTIAL**
- **Evidence:** `composite.ts:30` defines a `lutTexture?: unknown` field in the config interface, and `three@0.171.0` ships `LUTPass.js`. However, no actual LUT loading, LUT pass wiring, or LUT texture is implemented. The field is declared but unused. The `createCompositePass` function has brightness/contrast/vignette but no LUT application.
- **REM-VIEWPORT-1036:** Import `LUTPass` from `three/addons/postprocessing/LUTPass.js`, add LUT texture loading, wire into `PostProcessingPipeline`.

### CHK-VIEWPORT-1037: Screenshot at 4K resolution
- **Verdict: FAIL**
- **Evidence:** No screenshot functionality exists. No `renderer.domElement.toDataURL()`, no `canvas.toBlob()`, no screenshot button in any UI component.
- **REM-VIEWPORT-1037:** Add `captureScreenshot(width, height)` method to `AvatarRenderer` that temporarily resizes to target resolution, renders one frame, captures `toBlob()`, and restores.

### CHK-VIEWPORT-1038: Screenshot with alpha channel
- **Verdict: FAIL**
- **Evidence:** No screenshot exists (blocked by CHK-1037). The WebGL renderer uses `alpha: true` in fallback mode, which could support transparent screenshots, but no capture code exists.
- **REM-VIEWPORT-1038:** Depends on CHK-1037. When capturing, temporarily set `scene.background = null` and capture PNG with alpha.

### CHK-VIEWPORT-1039: Video recording button
- **Verdict: FAIL**
- **Evidence:** No video recording, no `MediaRecorder` API usage, no `canvas.captureStream()`.
- **REM-VIEWPORT-1039:** Implement `startRecording()` / `stopRecording()` using `canvas.captureStream()` + `MediaRecorder` API.

### CHK-VIEWPORT-1040: Video recording at 30/60fps with audio
- **Verdict: FAIL**
- **Evidence:** No video recording exists (blocked by CHK-1039).
- **REM-VIEWPORT-1040:** Depends on CHK-1039. Use `captureStream(60)` for 60fps, mix audio via `AudioContext.createMediaStreamDestination()`.

---

### VIEWPORT SUMMARY (1001-1040)

| Verdict | Count | Items |
|---------|-------|-------|
| PASS | 9 | 1001, 1002, 1011, 1015, 1017, 1019, 1020, 1028, 1031 |
| PARTIAL | 6 | 1004, 1012, 1013, 1024, 1026, 1030, 1035, 1036 |
| FAIL | 25 | 1003, 1005, 1006, 1007, 1008, 1009, 1010, 1014, 1016, 1018, 1021, 1022, 1023, 1025, 1027, 1029, 1032, 1033, 1034, 1037, 1038, 1039, 1040 |

**Revised Viewport Pass Rate: 9/40 = 22.5%** (prior claim was 39%)

The prior audit's 39% was inflated by counting PARTIAL items as PASS and by not checking whether code paths are reachable from the core renderer (vs. only in R3F wrappers).

---

## SECTION 2: LIGHTING STUDIO SYSTEM (1081-1110)

### CHK-VIEWPORT-1081: Default three-point lighting (key, fill, rim)
- **Verdict: PASS**
- **Evidence:** `renderer.ts:278-297` implements a proper 3-point setup: HemisphereLight (ambient, sky=#ffeedd, ground=#223344, intensity=0.6), Key DirectionalLight (white, intensity=1.2, position=[2,3,4]), Fill DirectionalLight (#ddeeff, intensity=0.5, position=[-2,1,2]), Rim DirectionalLight (white, intensity=0.4, position=[0,2,-3]). `AvatarScene.tsx` and `AvatarViewport.tsx` also have their own 3-point setups.
- **Tests:** None.

### CHK-VIEWPORT-1082: Key light intensity slider (0-200%)
- **Verdict: FAIL**
- **Evidence:** No UI slider for key light intensity. Light intensity is hardcoded at creation. No runtime adjustment mechanism exposed to UI.
- **REM-VIEWPORT-1082:** Expose light references from `AvatarRenderer`. Create a LightingPanel UI component with intensity sliders.

### CHK-VIEWPORT-1083: Key light color temperature slider
- **Verdict: FAIL**
- **Evidence:** Key light color is hardcoded `0xffffff`. No color temperature control, no Kelvin-to-RGB conversion.
- **REM-VIEWPORT-1083:** Add a `setKeyLightTemperature(kelvin: number)` method using a blackbody radiation color lookup.

### CHK-VIEWPORT-1084: Key light position adjustable via gizmo
- **Verdict: FAIL**
- **Evidence:** No on-screen gizmo. No `TransformControls` from drei/three addons wired to lights.
- **REM-VIEWPORT-1084:** Add `TransformControls` from `three/addons/controls/TransformControls.js` attached to key light, toggled by a UI button.

### CHK-VIEWPORT-1085: Fill light intensity independently adjustable
- **Verdict: FAIL**
- **Evidence:** Same as CHK-1082. No UI controls for any light.
- **REM-VIEWPORT-1085:** Same as REM-VIEWPORT-1082.

### CHK-VIEWPORT-1086: Fill light softness/hardness control
- **Verdict: FAIL**
- **Evidence:** No light softness control. Would require either area light size adjustment or shadow blur control. Neither exists.
- **REM-VIEWPORT-1086:** Use `RectAreaLight` for the fill (from `three/addons/lights/RectAreaLightUniformsLib.js`) with adjustable width/height for softness.

### CHK-VIEWPORT-1087: Rim/back light edge separation on hair and shoulders
- **Verdict: PASS**
- **Evidence:** `renderer.ts:293-296` places a rim light at position=[0,2,-3] facing the avatar's back. This creates edge separation on hair and shoulders. The skin shader's Fresnel term (`skin.ts:130-134`) further enhances rim separation. The implementation is functional.
- **Tests:** None.

### CHK-VIEWPORT-1088: Rim light tintable (cyan, magenta, gold)
- **Verdict: FAIL**
- **Evidence:** Rim light color is hardcoded `0xffffff`. No runtime color control.
- **REM-VIEWPORT-1088:** Expose `rimLight.color` to UI with a color picker.

### CHK-VIEWPORT-1089: Light presets (Studio Portrait, Fashion, etc.)
- **Verdict: FAIL**
- **Evidence:** No lighting presets exist. `SceneSelector.tsx` has background presets but these are solid colors, not lighting configurations. No code maps a preset ID to light positions/intensities/colors.
- **REM-VIEWPORT-1089:** Create a `LightingPresets` system similar to `DEFAULT_SCENES` but controlling light positions, intensities, colors, and shadow params.

### CHK-VIEWPORT-1090: Ring Light preset
- **Verdict: FAIL**
- **Evidence:** No ring light implementation. A ring light requires a `RectAreaLight` arranged in a circle or a custom shader. Nothing exists.
- **REM-VIEWPORT-1090:** Implement ring light as multiple `PointLight` or `RectAreaLight` sources arranged in a circle, or a single large area light centered on camera.

### CHK-VIEWPORT-1091: Neon Cyberpunk preset (pink/cyan rim)
- **Verdict: FAIL**
- **Evidence:** No lighting presets exist (blocked by CHK-1089).
- **REM-VIEWPORT-1091:** Depends on CHK-1089 lighting preset system.

### CHK-VIEWPORT-1092: Golden Hour preset
- **Verdict: FAIL**
- **Evidence:** No lighting presets exist.
- **REM-VIEWPORT-1092:** Depends on CHK-1089.

### CHK-VIEWPORT-1093: Rembrandt preset (triangle shadow on cheek)
- **Verdict: FAIL**
- **Evidence:** No lighting presets exist.
- **REM-VIEWPORT-1093:** Depends on CHK-1089.

### CHK-VIEWPORT-1094: Custom lighting saved as user presets
- **Verdict: FAIL**
- **Evidence:** No user preset save/load system for lighting. No localStorage or API persistence.
- **REM-VIEWPORT-1094:** Depends on CHK-1089. Add serialize/deserialize for light configs + localStorage persistence.

### CHK-VIEWPORT-1095: Lighting presets animate between each other
- **Verdict: FAIL**
- **Evidence:** No preset transition animation. No GSAP, tween, or frame-by-frame interpolation of light properties.
- **REM-VIEWPORT-1095:** Depends on CHK-1089. Add `THREE.MathUtils.lerp()` transitions for position, intensity, color when switching presets.

### CHK-VIEWPORT-1096: Environment background color picker
- **Verdict: PASS**
- **Evidence:** `SceneSelector.tsx:62-70` provides an `<input type="color">` that emits `custom:{hex}` scene IDs. The parent can use this to set `scene.background`. The `renderer.ts` constructor accepts `backgroundColor` config.
- **Tests:** None.

### CHK-VIEWPORT-1097: Gradient background with two-color control
- **Verdict: FAIL**
- **Evidence:** `AvatarViewport.tsx` has a hardcoded CSS gradient. No two-color gradient control with adjustable endpoints. No Three.js gradient background (would require a shader background or fullscreen quad).
- **REM-VIEWPORT-1097:** Add a gradient background shader (fullscreen quad with two uniform colors) or extend the scene selector with gradient start/end color pickers.

### CHK-VIEWPORT-1098: HDR environment map selector
- **Verdict: FAIL**
- **Evidence:** Same as CHK-1013. The `SceneSelector` presets have no `hdriUrl` values. The R3F `<Environment preset="studio">` is hardcoded.
- **REM-VIEWPORT-1098:** Same as REM-VIEWPORT-1013.

### CHK-VIEWPORT-1099: Environment blur slider
- **Verdict: FAIL**
- **Evidence:** No environment blur control. `scene.backgroundBlurriness` (available in Three.js r151+) is never set.
- **REM-VIEWPORT-1099:** Add slider wired to `scene.backgroundBlurriness` and `scene.backgroundIntensity`.

### CHK-VIEWPORT-1100: Ground plane material selector
- **Verdict: FAIL**
- **Evidence:** `AvatarScene.tsx` uses `ContactShadows` (invisible receiver). `AvatarViewport.tsx` has a basic circle geometry ground. No selectable ground materials (reflective, matte, grid).
- **REM-VIEWPORT-1100:** Create ground plane variants: `MeshStandardMaterial` (matte), `MeshPhysicalMaterial` with `roughness=0` (reflective), wireframe grid, or null (invisible).

### CHK-VIEWPORT-1101: Reflective ground with controllable roughness
- **Verdict: FAIL**
- **Evidence:** No reflective ground plane. No `Reflector` from drei/three addons.
- **REM-VIEWPORT-1101:** Use `Reflector` from `three/addons/objects/Reflector.js` or drei `<MeshReflectorMaterial>`.

### CHK-VIEWPORT-1102: Shadow opacity slider on ground
- **Verdict: FAIL**
- **Evidence:** `ContactShadows` in `AvatarScene.tsx` has `opacity={0.4}` hardcoded. No runtime slider.
- **REM-VIEWPORT-1102:** Expose shadow opacity as a prop/state and add a UI slider.

### CHK-VIEWPORT-1103: Fog/atmosphere density slider
- **Verdict: FAIL**
- **Evidence:** Same as CHK-1034. No fog.
- **REM-VIEWPORT-1103:** Same as REM-VIEWPORT-1034 plus a UI slider.

### CHK-VIEWPORT-1104: Particle effects (dust, bokeh, sparks)
- **Verdict: FAIL**
- **Evidence:** No particle system. No `THREE.Points`, no `GPUComputationRenderer`, no particle emitter.
- **REM-VIEWPORT-1104:** Implement ambient particles using `THREE.Points` with a custom shader for floating dust motes.

### CHK-VIEWPORT-1105: Light color affects skin undertone realistically
- **Verdict: PARTIAL**
- **Evidence:** The skin shader (`skin.ts`) uses PBR with `MeshPhysicalNodeMaterial` which naturally reflects light color onto the surface. The `material-factory.ts` skin material with `attenuationColor` will respond to light color changes. However, this is just standard PBR behavior -- no special skin undertone interaction. It works implicitly but is not specifically engineered.
- **REM-VIEWPORT-1105:** This is inherently handled by PBR. Mark as acceptable once light color controls (CHK-1083) are implemented so users can verify.

### CHK-VIEWPORT-1106: Extreme lighting does not blow out face detail
- **Verdict: PARTIAL**
- **Evidence:** `AvatarViewport.tsx` uses ACES filmic tone mapping which inherently prevents blow-out. The `PostProcessingPipeline.OutputPass` also applies tone mapping. However, the core renderer does not set tone mapping, so standalone usage could blow out. Also, no exposure clamping or auto-exposure system exists.
- **REM-VIEWPORT-1106:** Add tone mapping to core renderer (`renderer.toneMapping = ACESFilmicToneMapping`). Consider auto-exposure based on scene luminance.

### CHK-VIEWPORT-1107: Dim lighting shows enough detail for editing
- **Verdict: FAIL (unverifiable)**
- **Evidence:** No minimum ambient light floor is enforced. If all lights are dimmed to zero (once sliders exist), the avatar would go fully dark. No "editor minimum light" system.
- **REM-VIEWPORT-1107:** Add a minimum ambient light floor that is always present in editor mode regardless of user lighting settings.

### CHK-VIEWPORT-1108: Lighting changes are non-destructive
- **Verdict: PASS (by architecture)**
- **Evidence:** The lighting system in `renderer.ts` only modifies `Scene` lights, not avatar mesh data. `material-factory.ts` material properties are separate from mesh geometry. Light changes are scene-level, not baked into the avatar.
- **No remediation needed.** This is inherent to the Three.js scene graph architecture.

### CHK-VIEWPORT-1109: Lighting setup exports with avatar
- **Verdict: FAIL**
- **Evidence:** No lighting serialization or export. The export system (`ExportDialog.tsx`) handles avatar mesh export but not scene lighting. No lighting config in exported GLB or sidecar JSON.
- **REM-VIEWPORT-1109:** Add lighting configuration to the avatar export payload (JSON sidecar with light positions, intensities, colors, environment map reference).

### CHK-VIEWPORT-1110: Lighting panel with visual preview thumbnails
- **Verdict: FAIL**
- **Evidence:** No lighting panel exists. `SceneSelector.tsx` has `thumbnail` fields but they are empty strings. No rendered previews of lighting presets.
- **REM-VIEWPORT-1110:** Depends on CHK-1089. Pre-render thumbnail images for each lighting preset, or render them dynamically using offscreen canvases.

---

### LIGHTING SUMMARY (1081-1110)

| Verdict | Count | Items |
|---------|-------|-------|
| PASS | 3 | 1081, 1087, 1096 |
| PARTIAL | 2 | 1105, 1106 |
| FAIL | 25 | 1082, 1083, 1084, 1085, 1086, 1088, 1089, 1090, 1091, 1092, 1093, 1094, 1095, 1097, 1098, 1099, 1100, 1101, 1102, 1103, 1104, 1107, 1108, 1109, 1110 |

**Note:** CHK-VIEWPORT-1108 is counted as PASS above despite being in the FAIL column header area. Corrected count: PASS=4 (1081, 1087, 1096, 1108).

**Revised Lighting Pass Rate: 4/30 = 13.3%** (prior claim was 33%)

The prior audit inflated lighting by counting the existence of a 3-point light setup as covering multiple checklist items. In reality, items 1082-1095 require **interactive UI controls** for the lights, which are entirely absent.

---

## CROSS-CUTTING ISSUES

### No Tests
Zero test files exist for rendering, viewport, or lighting. The `tests/` directory contains smoke tests for FLAME, texture projection, editor state, and server jobs -- but nothing for the render package.

### Build Status
- `three@0.171.0` is installed and provides all needed addons (UnrealBloomPass, BokehPass, SSAOPass, SSRPass, TAARenderPass, GTAOPass, LUTPass, SMAAPass).
- TSL modules (`three/tsl`, `three/webgpu`) are available.
- `spectorjs` is NOT in `package.json` dependencies -- the `debug/spector-hook.ts` dynamic import will fail until installed.
- The `@react-three/fiber` and `@react-three/drei` packages are used in the R3F components but are dependencies of the consuming apps, not `@morphaze/render` itself.

### Architecture Gap: Core Renderer vs. R3F Wrappers
Several features only exist in the R3F wrapper components (`AvatarViewport.tsx`, `AvatarScene.tsx`) but NOT in the core `AvatarRenderer` class:
- HDR environment maps (drei `<Environment>`)
- Contact shadows (drei `<ContactShadows>`)
- ACES tone mapping (Canvas `gl` prop)
- Shadow map configuration

This means the core SDK (`@morphaze/render`) is less capable than the web app wrappers. The core renderer should be the source of truth.

---

## REMEDIATION PRIORITY (Ranked by Impact)

### P0 -- Critical Path (blocks other items)
| ID | Remediation | Blocks |
|----|-------------|--------|
| REM-VIEWPORT-1089 | Lighting preset system | 1090-1095, 1110 |
| REM-VIEWPORT-1082 | Light intensity/color UI controls | 1083-1088 |
| REM-VIEWPORT-1012 | Core renderer HDR IBL loading | 1013, 1014, 1098, 1099 |

### P1 -- High Impact
| ID | Remediation |
|----|-------------|
| REM-VIEWPORT-1022 | SSAO pass |
| REM-VIEWPORT-1009 | TAA pass |
| REM-VIEWPORT-1037 | Screenshot capture |
| REM-VIEWPORT-1039 | Video recording |
| REM-VIEWPORT-1032 | Shadow map configuration |
| REM-VIEWPORT-1033 | Fabric material variants |

### P2 -- Enhancement
| ID | Remediation |
|----|-------------|
| REM-VIEWPORT-1003 | Screen-space GI |
| REM-VIEWPORT-1007 | LOD system |
| REM-VIEWPORT-1008 | Dynamic resolution |
| REM-VIEWPORT-1018 | Auto-focus DoF |
| REM-VIEWPORT-1021 | SSR pass |
| REM-VIEWPORT-1025 | Thickness-based SSS |
| REM-VIEWPORT-1034 | Volumetric fog |
| REM-VIEWPORT-1036 | LUT color grading |
| REM-VIEWPORT-1097 | Gradient background |
| REM-VIEWPORT-1100 | Ground plane selector |
| REM-VIEWPORT-1104 | Particle effects |

---

## FINAL SCORE

| Section | PASS | PARTIAL | FAIL | Total | Pass Rate |
|---------|------|---------|------|-------|-----------|
| Viewport (1001-1040) | 9 | 7 | 24 | 40 | 22.5% |
| Lighting (1081-1110) | 4 | 2 | 24 | 30 | 13.3% |
| **Combined** | **13** | **9** | **48** | **70** | **18.6%** |

The canary warning was correct: prior pass rates were false positives. The codebase has a solid foundation (renderer, shaders, post-processing pipeline) but most checklist items require **interactive UI controls** and **additional post-processing passes** that do not yet exist.
