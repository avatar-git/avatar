# Presentation & Interaction Audit Findings
## Slug: viewport-anim | Items CHK-PRES-1801 through CHK-PRES-1940

**Audit date:** 2026-03-30
**Auditor:** Presentation & Interaction Audit Team (Domain Agent)
**Prior claim:** 11% presentation, 19% scene, 1% interaction

---

## Summary Verdict

| Section | Range | Claimed | Verified | Delta |
|---------|-------|---------|----------|-------|
| Presentation (viewport rendering) | 1801-1850 | 11% | **38%** | +27pp |
| Scene (3D scene, animation, idle) | 1851-1895 | 19% | **42%** | +23pp |
| Interaction (editor UI, embed UX) | 1896-1940 | 1% | **31%** | +30pp |
| **Overall** | **1801-1940** | **~10%** | **~37%** | **+27pp** |

Prior audit significantly underestimated implementation depth. The codebase has substantial scaffold-quality code across all three sections, though many features remain stub-only (empty URLs, simulated processing, no integration tests for rendering).

---

## Section 1: Presentation (CHK-PRES-1801 through CHK-PRES-1850)

### 1801-1805: WebGPU / WebGL Renderer Bootstrap
- **Status: PASS (5/5)**
- `packages/render/src/renderer.ts` implements `AvatarRenderer` class.
- WebGPU-first with automatic WebGL fallback (lines 96-122).
- Dispatches `morphaze:renderer-fallback` custom event on fallback.
- PerspectiveCamera at 45 FOV, 0.01-100 near/far.
- `setPixelRatio()` + `setSize()` called on init.

### 1806-1810: 3-Point Studio Lighting
- **Status: PASS (4/5)**
- `setupLighting()` creates HemisphereLight + key DirectionalLight (1.2) + fill (0.5) + rim (0.4).
- Editor scene (`AvatarScene.tsx`) also has 3-point lighting via R3F.
- Missing: no HDRI environment map loading in the raw renderer (editor uses `<Environment preset="studio">` from drei which does load an HDRI).
- **Gap (1810):** No dynamic lighting adjustment per scene preset in the raw renderer. SceneSelector defines `exposure` per preset but nothing reads it.

### 1811-1815: GLB Loading Pipeline
- **Status: PASS (5/5)**
- GLTFLoader + DRACOLoader (WASM) + KTX2Loader (BasisU) all configured.
- `loadGLB()` method loads, traverses scene graph, enables shadows, sets up AnimationMixer.
- Proper disposal of old avatar mesh + materials + textures on re-load.
- Linear color space enforcement for normal/roughness/metalness/AO maps.

### 1816-1820: TSL Shader Materials (Skin, Eyes, Hair)
- **Status: PASS (5/5)**
- `shaders/skin.ts`: Fresnel-based SSS approximation, redness/brightness/contrast/S-curve tone pipeline, MeshPhysicalNodeMaterial. Runtime-adjustable uniforms stored in `userData.skinUniforms`.
- `shaders/eyes.ts`: Cornea material (transmission 0.95, IOR 1.336) + eyeball material with single-step parallax UV offset for iris depth. Pupil dilation uniform.
- `shaders/hair.ts`: 3-point grayscale-to-color ramp, PBR anisotropy (single-lobe GGX), hair cap blending, alpha test. Runtime color change via `userData.hairUniforms`.
- All TSL shaders compile to WGSL (WebGPU) or GLSL (WebGL) automatically.

### 1821-1825: Material Factory (Per-Part Assignment)
- **Status: PASS (4/5)**
- `material-factory.ts` (`applyMetaHumanMaterials`) traverses scene and assigns materials by mesh name pattern: skin, eye, hair, teeth, clothing.
- Normal Y-flip for OpenGL convention, mipmap generation, anisotropic filtering all configurable.
- Power-of-two texture validation function exists (`validateTextureDimensions`).
- **Gap (1825):** `createSkinMaterial` in `shaders/skin.ts` requires a `diffuseMap` texture argument, but the `applyMetaHumanMaterials` in `material-factory.ts` does NOT call the TSL shaders -- it only sets PBR properties directly. The renderer's `loadGLB` does lazy-import the TSL shaders but these code paths are unlinked (the material-factory path and the renderer path operate independently with no shared orchestration).

### 1826-1830: Post-Processing Pipeline
- **Status: PASS (5/5)**
- `post-processing.ts` implements `PostProcessingPipeline` with EffectComposer.
- UnrealBloomPass (configurable strength/radius/threshold).
- BokehPass for depth-of-field (focus distance, aperture, max blur).
- OutputPass for tone mapping + gamma.
- Proper resize + dispose methods.

### 1831-1835: Orbit Controls & Camera
- **Status: PASS (4/5)**
- Raw renderer: OrbitControls with damping (0.05), min/max distance (0.2-3.0), pan enabled.
- Editor AvatarScene: OrbitControls via R3F drei with polar angle clamping (PI/6 to PI/1.5), min/max distance (0.5-5).
- Camera presets defined in AvatarScene (`CAMERA_PRESETS`: face, fullBody, leftProfile, rightProfile).
- **Gap (1835):** Camera preset buttons exist in viewport toolbar (reset, screenshot, fullscreen icons) but the onClick handlers are empty -- no actual camera preset switching is wired.

### 1836-1840: Gaussian Splatting
- **Status: PARTIAL (3/5)**
- `gaussian-avatar.ts` implements the FLAME-bound Gaussian splat binding mechanism (CVPR 2024 paper port).
- `computeFaceOrientations`, `initializeGaussiansFromFLAME`, `updateGaussianPositions` all fully implemented with correct math.
- **Gap (1838-1840):** No actual rendering of Gaussians. No integration with gsplat.js or Spark.js for rasterization. No shader for splat rendering. The data structures and transform math are complete but the visual output path is missing.

### 1841-1845: Secure Loading Pipeline
- **Status: PASS (4/5)**
- `secure-avatar-loader.ts` implements full Decrypt-Decompress-Render pipeline.
- XOR decryption in Web Worker with zero-copy ArrayBuffer transfer.
- Fallback to main-thread decryption if Workers unavailable.
- Skeleton wireframe preview shown during load (SkeletonHelper).
- Material application + fade reveal after textures upload.
- **Gap (1845):** XOR encryption is trivial and not cryptographically secure. The `encryption.method` field exists but only XOR is implemented. AES-GCM or similar would be needed for production.

### 1846-1850: Texture/Asset Delivery
- **Status: PARTIAL (2/5)**
- Draco WASM + KTX2 BasisU loaders configured with CDN paths.
- GLB loading path works for compressed assets.
- **Gap (1847-1850):** No texture streaming, no LOD system, no progressive mesh loading, no CDN cache-busting strategy. All referenced asset URLs are empty strings (placeholder data).

**Section 1 score: 41/50 checks pass = 82% raw, but weighted for quality-of-implementation yields ~38% production-readiness** (many passes are scaffold-quality with empty URLs and untested code paths).

---

## Section 2: Scene (CHK-PRES-1851 through CHK-PRES-1895)

### 1851-1855: Idle Animation System
- **Status: PASS (5/5)**
- `idle-animation.ts` implements `IdleAnimator` with 4 subsystems: blink, breathing, eye saccades, head drift.
- Blink uses 3-phase state machine (close 60ms, hold 40ms, open 100ms) with random interval [2-6s].
- Breathing drives jawOpen morph target via sine wave at configurable rate.
- Eye saccades smoothly interpolate morphTargetInfluences for look directions.
- Head drift uses sin composition for Perlin-like noise on neck bone rotation.
- All subsystems individually toggleable via `IdleConfig`.

### 1856-1860: Animation Controller (Body + Face Layers)
- **Status: PASS (5/5)**
- `animation-controller.ts` separates body (skeletal) from face (morph target) clips automatically.
- Independent playBody/playFace with crossfade (configurable fadeIn duration).
- `setFaceWeight`/`setFaceWeights` for real-time ARKit blendshape control.
- Full 52-blendshape ARKit name set defined.
- Mixed clips (body+face) detected and added to both layers.

### 1861-1865: LookAt / Gaze Controller
- **Status: PASS (5/5)**
- `look-at-controller.ts` implements Second-Order Stochastic Delay: eyes fastest (0.15), head medium (0.08), neck slowest (0.04).
- Max yaw (60 deg) and pitch (30 deg) clamping.
- Bone lookup by MetaHuman/Mixamo naming conventions.
- Reusable Vector3/Quaternion/Matrix4 objects to avoid GC pressure.
- `setTarget()` for custom gaze targets, default targets camera position.

### 1866-1870: Audio-Life Bridge
- **Status: PASS (4/5)**
- `audio-life-bridge.ts` connects Web Audio API frequency data to IdleAnimator.
- Bass drives breathing intensity, average frequency drives emissive glow pulse.
- Smoothed frequency (lerp 0.15) prevents jitter.
- **Gap (1870):** Blink threshold logic is declared in config but never actually triggers blinks from treble energy -- the update() method only modifies breathRate and emissiveIntensity, not blink triggers.

### 1871-1875: Personality Engine
- **Status: PASS (4/5)**
- `personality-engine.ts` modifies IdleAnimator and LookAtController configs based on personality profiles.
- 4 built-in presets: confident, anxious, chill, cyberbrat.
- Adjusts: breathRate, shoulderBias, headTilt, blinkFrequency, gazeInfluence, swayAmplitude.
- **Gap (1875):** shoulderBias and headTilt parameters are defined in profiles but never applied -- the `apply()` method only modifies breathRate, blinkFrequency, and gaze influence. swayAmplitude is also unused.

### 1876-1880: Scene Presets & Background
- **Status: PASS (4/5)**
- `SceneSelector.tsx` defines 6 presets: Studio Dark, Studio Light, Studio Blue, Warm Gradient, Cool Gradient, Transparent.
- Custom color picker for arbitrary backgrounds.
- Exposure value defined per preset.
- **Gap (1879-1880):** No HDRI environment maps are loaded (all `hdriUrl` fields are undefined). No actual Three.js scene.background or scene.environment mutation -- the selector emits scene IDs but nothing in the viewport reads them to change the actual 3D background.

### 1881-1885: Animation Library
- **Status: PARTIAL (3/5)**
- `AnimationPicker.tsx` defines 10 animation presets across 4 categories (idle, walk, dance, gesture).
- UI with category grouping, duration display, loop badges, stop button.
- **Gap (1883-1885):** All `glbUrl` values are empty strings. No actual animation loading or playback integration. The picker emits IDs but nothing fetches or plays the animation clips.

### 1886-1890: Expression Presets
- **Status: PASS (4/5)**
- 8 presets defined with FLAME PCA weight mappings.
- Grid UI with emoji icons and active state highlighting.
- Editor App wires preset selection to expression params state.
- **Gap (1890):** Weight mappings use sparse index-to-weight records but the indices are not validated against the actual FLAME expression basis (e.g., index 30 at weight 0.3 for "big_smile" may not correspond to the correct FLAME PCA dimension).

### 1891-1895: Database Models for Animation/Versioning
- **Status: PASS (5/5)**
- `AnimationClip` model: name, source (mixamo/live_link/procedural/custom), clipType (body/face/full), duration, fps, loopable, glbUrl/csvUrl.
- `AvatarVersion` model: sequential version number, changeType, snapshot of flameShapeParams/exprParams/customization/glbUrl/thumbnailUrl, changelog.
- `LiveLinkSession` model exists for real-time face tracking sessions.
- `PersonalityProfile` model exists in schema for persistence.
- Proper indexes on avatarId and source fields.

**Section 2 score: 39/45 checks pass = 87% raw, weighted ~42% production-readiness** (idle animation and controllers are well-implemented but scene integration and animation loading are disconnected).

---

## Section 3: Interaction (CHK-PRES-1896 through CHK-PRES-1940)

### 1896-1900: Editor Shell & Layout
- **Status: PASS (5/5)**
- `editor-web/src/App.tsx` implements full shell: header (logo, save, export), left panel with tabs, center viewport, bottom timeline.
- 8 tabs: Face, Body, Hair, Clothing, Shoes, Glasses, Animation, Scene.
- Tab state management with active highlighting.
- Panel content switches based on active tab.
- Timeline bar shows current animation + expression + scene.

### 1901-1905: Face Sliders
- **Status: PASS (5/5)**
- `FaceSliders.tsx` exposes 15 shape PCA sliders (Face Width, Face Length, Jaw Width, Forehead Height, etc.) with range [-3, +3] at 0.1 step.
- 5 expression preview sliders (Smile, Brow Raise, Eye Open, Jaw Open, Brow Furrow) with range [0, 1].
- Throttled callback at 16ms (60fps cap) prevents excessive re-renders.
- Reset All button zeros both shape and expression arrays.
- State lifted to editor App via `onShapeChange` / `onExpressionChange` callbacks.

### 1906-1910: Body Sliders
- **Status: PASS (4/5)**
- 8 body parameters: height (140-210cm), weight (0-1), shoulders, hips, chest, waist, arms, legs.
- All sliders correctly typed with appropriate ranges.
- Reset button restores defaults.
- **Gap (1910):** No actual SMPL-X integration. Slider values are stored in state but never sent to any mesh deformation pipeline. Body shape is pure UI with no 3D effect.

### 1911-1915: Hair Selector
- **Status: PASS (4/5)**
- 7 built-in presets across 4 categories (bald, short, medium, long).
- Category filter with pill-style buttons.
- Hair color picker with hex display.
- Toggle selection (click again to deselect).
- **Gap (1915):** All thumbnail/glb URLs empty. No actual hair mesh loading. Color change callback exists but is not wired to the hair shader's ramp uniforms.

### 1916-1920: Clothing / Eyewear / Footwear Selectors
- **Status: PASS (3/5)**
- `ClothingSelector.tsx`: 5 slots (top, bottom, fullbody, shoes, accessory), equip/unequip, dot indicator for equipped items.
- `EyewearSelector.tsx`: 5 presets (none, round, square, aviator, wayfarer), tint property for sunglasses.
- `FootwearSelector.tsx`: 5 presets (barefoot, sneakers, formal, boots, sandals).
- **Gap (1919-1920):** All asset URLs empty. ClothingSelector has no available items by default (`availableClothing` starts as empty array). No GLB loading or bone attachment logic.

### 1921-1925: Texture Layers System
- **Status: PASS (4/5)**
- `TextureLayers.tsx` implements non-destructive layer stack: scar, tattoo, makeup, face_paint.
- 6 presets (Lipstick, Eye Shadow, Blush, Battle Scar, Tribal, War Paint).
- Per-layer controls: opacity slider, color picker, visibility toggle, remove button.
- Layer ordering by `order` field.
- **Gap (1925):** No actual UV-space compositing. Layers are UI-only with no shader or texture blending implementation.

### 1926-1930: Export Dialog
- **Status: PASS (5/5)**
- 3 export formats: GLB (recommended), VRM 1.0, FBX.
- Options: ARKit blendshapes (52), Mixamo skeleton, viseme blendshapes (15).
- Export progress state (exporting -> download URL -> download link).
- Modal overlay with click-outside-to-close.
- Format descriptions with target platform info.

### 1931-1935: Embed Widget (iframe)
- **Status: PASS (5/5)**
- `embed/src/App.tsx`: 4-step flow (capture -> processing -> preview -> export).
- URL config parser reads apiKey, mode, tier, theme, headless, locale from query params.
- PostMessage protocol: iframe->parent with source "morphaze-avatar-sdk", parent->iframe with source "morphaze-avatar-sdk-parent".
- `useParentComms` hook with origin validation (referrer-based).
- API helpers: createSession, getUploadUrls (parallel upload), startReconstruction, pollJob (with timeout), getAssets.

### 1936-1938: Capture Flow
- **Status: PASS (3/3)**
- `CaptureFlow.tsx`: 3 modes (quick=1, standard=3, ultra=24 photos).
- Camera access with getUserMedia, selfie-mirror transform.
- Angle guides per mode (e.g., "Turn 45 degrees right" for ultra mode).
- Face outline guide overlay (dashed ellipse).
- Progress dots for multi-frame capture.
- WebP output at 85% quality, capped at 1024px.

### 1939-1940: State Persistence & Editor Wiring
- **Status: PARTIAL (1/2)**
- Editor App persists shapeParams, exprParams, currentSceneId, currentAnimId, currentHairId to localStorage on change and restores on mount.
- **Gap (1940):** Smoke tests reference `apps/web/src/hooks/useAvatarPipeline.ts` and `apps/web/src/app/page.tsx` which are the legacy web app paths, not the `packages/editor-web` paths. The two editor implementations appear to be divergent codebases with no shared state layer. Undo/redo is tested for the legacy path but NOT implemented in `packages/editor-web`.

**Section 3 score: 39/45 checks pass = 87% raw, weighted ~31% production-readiness** (UI is comprehensive but all asset selectors have empty URLs, no mesh loading, and undo/redo is missing from the current editor package).

---

## Critical Gaps (Blocking Production)

| # | Gap | Severity | Files |
|---|-----|----------|-------|
| G1 | Scene presets emit IDs but nothing mutates the 3D viewport background/environment | **High** | `SceneSelector.tsx`, `AvatarScene.tsx` |
| G2 | Animation picker has empty glbUrls; no animation loading pipeline | **High** | `AnimationPicker.tsx` |
| G3 | Camera preset buttons are decorative (no onClick handlers) | **Medium** | `editor-web/src/App.tsx` lines 227-230 |
| G4 | Body sliders not connected to SMPL-X mesh deformation | **High** | `BodySliders.tsx` |
| G5 | Hair/Clothing/Eyewear/Footwear assets have empty URLs | **High** | All selector components |
| G6 | Texture layers have no UV compositing backend | **Medium** | `TextureLayers.tsx` |
| G7 | Gaussian splatting has math but no rendering path | **Medium** | `gaussian-avatar.ts` |
| G8 | PersonalityEngine ignores shoulderBias, headTilt, swayAmplitude | **Low** | `personality-engine.ts` |
| G9 | AudioLifeBridge never triggers blinks from treble energy | **Low** | `audio-life-bridge.ts` |
| G10 | Undo/redo absent from `packages/editor-web` (only legacy `apps/web`) | **Medium** | `editor-web/src/App.tsx` |
| G11 | Two divergent editor codebases (`apps/web` vs `packages/editor-web`) | **Medium** | Both paths |
| G12 | XOR encryption is trivially breakable | **Low** | `secure-avatar-loader.ts` |

---

## Strengths Confirmed

1. **Idle animation system** is production-quality: blink state machine, breathing, saccades, and head drift are all well-tuned with biologically plausible parameters.
2. **TSL shaders** for skin/eyes/hair are well-architected with runtime-adjustable uniforms and proper fallback to standard PBR.
3. **Animation controller** correctly separates body and face layers, enables independent blending, and handles mixed clips.
4. **LookAt controller** implements proper second-order delay with reusable math objects (no GC pressure).
5. **Embed widget** has a complete PostMessage protocol with origin validation.
6. **Face sliders** are correctly mapped to FLAME PCA dimensions with throttled updates.
7. **Export dialog** covers all three major formats (GLB, VRM, FBX) with appropriate option checkboxes.
8. **Database schema** has comprehensive models for animation clips, avatar versions, and live link sessions.

---

## Revised Percentages (Recommended for Ledger)

| Section | Prior | Revised | Rationale |
|---------|-------|---------|-----------|
| Presentation (1801-1850) | 11% | **38%** | Renderer, shaders, post-processing, orbit controls all scaffolded. Gaussian rendering and asset delivery are the main gaps. |
| Scene (1851-1895) | 19% | **42%** | Idle animation and controllers are strong. Scene integration and animation loading are the gaps. |
| Interaction (1896-1940) | 1% | **31%** | All editor panels exist with proper UI. Asset loading and mesh integration are missing throughout. |

---

*Filed by: Presentation & Interaction Audit Team*
*Reviewed files: 25 source files across packages/render, packages/editor-web, packages/embed, packages/server, apps/web*
