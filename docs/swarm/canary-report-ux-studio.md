# Canary Report: UX Studio Upgrade

**Scout:** Canary Scout
**Date:** 2026-03-30
**Objective:** Recon for transforming Avatar into a game-like character studio with facial customization
**Status:** COMPLETE

---

## 1. Current UX State Assessment

### Landing Page (`apps/web/src/app/page.tsx`)
- **Large file** (~20K tokens). Full pipeline flow: Hero -> Capture -> Processing -> Editor -> Export.
- Pipeline runs **entirely client-side** with WebGL/R3F.
- FLAME shape params currently **seeded from photo hash, not ML-derived** (comment on line 14).
- GLB export includes idle morph targets (jawOpen, eyeBlinkLeft/Right) with epsilon displacements.
- Good: capture mode tabs (Quick/Standard/Ultra), i18n support, lazy-loaded viewport.

### Editor Components — TWO PARALLEL IMPLEMENTATIONS

**High-fidelity (apps/web):** Tailwind + Framer Motion, dark theme, polished:
- `EditorLayout.tsx` — 3-panel layout (sidebar/viewport/properties), violet/cyan palette, backdrop blur, grid overlay. Quality: **HIGH**.
- `CategoryNav.tsx` — 8 categories (Body, Hair, Face, Outfit, Eyes, Shoes, Animation, Export) with custom SVG icons, active glow, Randomize button. Quality: **HIGH**.
- `SkinToneSlider.tsx` — Custom slider with gradient track, pointer capture, full keyboard a11y. Quality: **HIGH**.
- `BodyProportionSliders.tsx` — 10 FLAME PCA sliders with center marks, bidirectional fill bars, spring animations. Quality: **HIGH**.
- `EyeColorSelector.tsx` — 8 colors with iris preview, radial gradients, heterochromia toggle. Quality: **HIGH**.
- `HairColorPicker.tsx` — 12 colors with checkmark selection. Quality: **GOOD**.
- `CameraPresets.tsx` — 5 presets (Front, Left/Right Profile, 3/4, Full Body) with layout animations. Quality: **HIGH**.
- `ViewportOverlay.tsx` — HUD badges (identity match, orbit controls). Quality: **GOOD**.

**Low-fidelity (packages/editor-web):** Inline `React.CSSProperties`, no design system:
- `FaceSliders.tsx` — 15 FLAME shape PCA + 5 expression sliders. **Bare HTML range inputs**, no custom styling. Quality: **LOW**.
- `BodySliders.tsx` — 8 SMPL-X body params. Same bare HTML sliders. Quality: **LOW**.
- `HairSelector.tsx` — 7 hair presets, placeholder letters instead of thumbnails, bare `<input type="color">`. Quality: **LOW**.
- `ClothingSelector.tsx` — Slot-based clothing, inline styles. Quality: **LOW**.
- `ExpressionPresets.tsx` — 8 emoji-labeled presets in a grid. Quality: **LOW**.
- `App.tsx` — Full editor shell with all 8 tabs wired up, localStorage persistence, export dialog. **Functionally complete but visually basic** (inline styles, #0a0a0a bg, minimal borders).

**Critical gap:** The two editor UIs are not unified. `apps/web` has beautiful components for a subset of features. `packages/editor-web` has full feature coverage but looks like a dev prototype.

### Stitch Design Files (4 files found)
- `capture-studio.html`, `wardrobe-catalog.html`, `character-editor.html`, `export-modal.html`
- These are Stitch-generated design references. They exist but are NOT implemented in code.

### Capture Flow (`apps/web/src/components/capture/`)
- 9 components: SinglePhotoCapture, ThreePhotoCapture, UltraCapture360, WebcamFeed, CaptureModeTabs, CaptureQualityIndicator, CircularProgressRing, VerificationBadge, DescriptionCapture.
- 3-tier capture model (Quick: 1 photo, Standard: 3 photos, Ultra: 24 angles).
- **No viewport components** in `apps/web/src/components/viewport/` — directory is empty.

---

## 2. MetaHuman / Groom Asset Infrastructure

### MetaHuman Template System — WELL ARCHITECTED
- `MetaHumanTemplateLoader` loads GLBs from **Cloudflare R2 CDN** with:
  - Memory cache + Cache API (offline support)
  - Template catalog JSON manifest
  - Templates spec: 713 joints, 669 blendshapes, 8 LODs, 8K textures
- `template-selector.ts` — Euclidean nearest-neighbor in FLAME shape-space to select best-matching template.
- `metahuman-deformer.ts` — FLAME displacement transfer to MetaHuman mesh, expression mapping (FLAME 100 -> MetaHuman 669), texture UV remapping.
- Duplicate files exist: both `packages/avatar/src/metahuman-deformer.ts` AND `packages/avatar/src/metahuman/deformer.ts` (likely refactor-in-progress).

### Asset Pipeline Scripts
- `scripts/ue5/conform_and_export.py` — UE5 MetaHuman export automation.
- `scripts/blender/flame_to_glb.py` — FLAME -> GLB conversion.
- `scripts/blender/metahuman_automation_stack.py` — Blender MetaHuman processing.
- `scripts/flame_to_metahuman_mapper.py` — Generates FLAME->MetaHuman vertex mapping.
- `docker/blender-worker/` — Has Dockerfile + entrypoint (headless Blender processing).
- `docker/ue5-worker/` — Directory exists but is **EMPTY**.

### Hair/Groom Assets
- `HairSelector.tsx` defines 7 hair presets (bald, 2 short, 2 medium, 2 long) with **empty thumbnailUrl and glbUrl** — assets not yet created.
- Hair rendering shader (`packages/render/src/shaders/hair.ts`) supports: grayscale-to-color ramp, GGX anisotropic specular, hair cap alpha blending. **Shader is production-quality but no actual hair GLBs to render.**
- No groom/strand-based hair system. Hair is mesh-card based (Avaturn approach).

---

## 3. Facial Customization State

### Customization Dimensions

| Category | Parameter Count | Competitors |
|----------|----------------|-------------|
| FLAME Face Shape PCA | 15 exposed (of 300) | Avaturn: ~30, MetaHuman Creator: ~50 |
| FLAME Expression PCA | 5 exposed (of 100) | Avaturn: ~20, MetaHuman: 50+ |
| Body Shape (SMPL-X) | 8 params | Avaturn: ~10, RPM: 5 |
| Eye Color | 8 options + heterochromia | Competitive |
| Skin Tone | 1 continuous slider | Competitive |
| Hair Color | 12 options | Competitive |
| Hair Style | 7 presets (no assets) | Avaturn: 50+, RPM: 30+ |
| Clothing | Slot system, 0 assets | Avaturn: 100+, RPM: 100+ |
| Expressions | 8 presets | Competitive |

**Total exposed customization dimensions: ~57** (vs Avaturn ~200+, MetaHuman Creator ~400+)

### ARKit Mapping
- `flame-blendshape.ts` — PROVISIONAL hand-tuned mapping (FLAME 50 -> ARKit 52 + Oculus 15 visemes).
- ~70-80% perceptual accuracy. Known gaps: tongue, asymmetric expressions.
- Matrix multiply at runtime (fast).

---

## 4. GPU / Performance Architecture

### Rendering Pipeline
- `AvatarRenderer` class in `packages/render/src/renderer.ts`:
  - **WebGPU first, auto-fallback to WebGL 2.0** (well implemented).
  - 3-point lighting + hemisphere ambient (studio setup).
  - Draco WASM decompression + KTX2/BasisU texture transcoding.
  - Post-processing: bloom, DoF, film grain, vignette, ACES tone mapping.
  - OrbitControls with damping.
- TSL shaders (compile to WGSL or GLSL automatically):
  - **Skin**: Multi-layer normals, SSS (Fresnel rim + thickness-map transmission + curvature scattering), wrinkle maps, per-region roughness, clearcoat. **EXCELLENT quality.**
  - **Eyes**: Parallax iris, pupil dilation, limbal ring, cornea IOR 1.336, tear film iridescence. **EXCELLENT quality.**
  - **Hair**: Grayscale-to-color ramp, anisotropic specular, hair cap blending. **GOOD quality.**

### WebGPU Session
- `WebGPUSession` manages shared GPU device for ONNX + Three.js.
- `FallbackStrategy` detects capabilities and assigns tiers:
  - Tier 1: WebGPU (full ML + rendering)
  - Tier 2: WebGL 2.0 + WASM (10-20x slower inference)
  - Tier 3: No ML, parametric editor only

### Performance Observations
- No LOD switching system implemented (templates spec 8 LODs but no runtime LOD).
- No asset streaming / progressive loading visible.
- No frame time budgeting or performance monitoring.
- `useThrottledCallback` at 16ms (60fps cap) for slider updates — good.
- Idle animation system exists (`IdleAnimator`).

---

## 5. Health Baseline

**Could not run** `pnpm typecheck && pnpm test:run` (bash permission denied for package manager commands).

Based on code inspection:
- TypeScript types are clean and well-defined across all read files.
- No obvious type errors in the code reviewed.
- Dual import patterns exist (`@morphaze/render` dynamic imports with graceful fallback).
- Model registry is comprehensive (20 models, licensing status tracked).

---

## 6. Top 10 Highest-Impact UX Improvements

Ranked by transformative impact toward a character-studio experience:

### 1. UNIFY THE TWO EDITORS (Critical)
**Current:** Two parallel editor UIs with different quality levels.
**Target:** Merge `packages/editor-web` functionality into `apps/web` Tailwind/Motion components.
**Impact:** Eliminates the #1 reason the app feels like a prototype. The `apps/web` components are already beautiful — they just need to cover all features (face sliders, hair selector, clothing, animation, scene).

### 2. HAIR ASSET LIBRARY (Critical)
**Current:** 7 hair presets with empty URLs. No actual hair meshes.
**Target:** Create 20-30 hair GLBs (mesh cards, not strands) with thumbnails. Leverage the existing hair shader (color ramp recoloring).
**Impact:** Hair is the single most identity-defining feature. Without it, avatars are bald.

### 3. IMMERSIVE 3D VIEWPORT WITH TURNTABLE (High)
**Current:** `apps/web/src/components/viewport/` is EMPTY. The viewport is just a canvas placeholder with a grid overlay.
**Target:** Full-screen 3D viewport with: auto-turntable on idle, click-to-focus face regions, zoom presets, screenshot button, fullscreen mode.
**Impact:** The viewport IS the product. Making it feel like a game character viewer (think Fortnite locker) transforms the entire experience.

### 4. FACE SLIDER UX UPGRADE (High)
**Current:** `packages/editor-web` has bare HTML range inputs. `apps/web` has beautiful sliders but only for body proportions (10 params).
**Target:** Apply `BodyProportionSliders.tsx` design pattern to all 15+ face shape sliders AND 5+ expression sliders. Add visual grouping (Upper Face, Mid Face, Lower Face, Jaw).
**Impact:** Face customization is the core value prop. The UX must feel precise and satisfying.

### 5. EXPRESSION PREVIEW WHEEL (High)
**Current:** 8 emoji-labeled expression buttons.
**Target:** Radial expression wheel with smooth blend transitions. Click "Smile" and the avatar smoothly transitions. Drag between emotions for blending. Show the avatar responding in real-time.
**Impact:** Makes the avatar feel alive. This is what sells the "game-quality" promise.

### 6. CLOTHING & ACCESSORY CATALOG (Medium-High)
**Current:** Slot system exists but `availableClothing` array is empty.
**Target:** Create initial wardrobe: 10 tops, 5 bottoms, 3 full-body, 5 shoes, 5 accessories. Use the existing Stitch `wardrobe-catalog.html` design as reference. Grid with hover previews.
**Impact:** Clothing + hair + face = complete character. Two of three are currently empty.

### 7. ONBOARDING CAPTURE-TO-EDITOR FLOW (Medium-High)
**Current:** Pipeline stages exist but transition between capture and editor is not polished.
**Target:** Animated transition from photo capture -> processing spinner with progress stages -> 3D reveal (avatar fades in with dramatic camera sweep). "Your avatar is ready" moment.
**Impact:** First impression defines retention. The "reveal moment" is what gets shared on social media.

### 8. LOD + PROGRESSIVE LOADING (Medium)
**Current:** 8 LOD levels spec'd in MetaHuman templates but no runtime LOD switching.
**Target:** Load LOD-4 immediately (fast), progressively upgrade to LOD-0 while user interacts. Stream textures from 512px to 4K.
**Impact:** Time-to-interactive drops from "wait for 100MB" to "see something in 2 seconds."

### 9. REAL-TIME IDENTITY MATCH SCORE (Medium)
**Current:** ViewportOverlay shows a placeholder "Identity Match" badge.
**Target:** Run InsightFace cosine similarity between source photo and rendered avatar screenshot. Show live % match. Update as user adjusts sliders.
**Impact:** Builds trust in avatar accuracy. Gamifies the customization ("Can you hit 95%?").

### 10. ANIMATION MIXER TIMELINE (Medium)
**Current:** Bottom timeline bar is a static label showing current animation name.
**Target:** Scrubable timeline with keyframe dots, play/pause/loop controls, speed slider. Enable combining body animation + expression presets + camera presets.
**Impact:** Transforms the tool from "photo booth" to "character studio." Essential for content creators.

---

## Key Architecture Findings

| Asset | Status | Blocker? |
|-------|--------|----------|
| MetaHuman templates | Architected, needs R2 deployment | Soft |
| FLAME->MetaHuman mapping | Code complete, needs generated data | Soft |
| Hair GLBs | None exist | **HARD** |
| Clothing GLBs | None exist | **HARD** |
| TSL shaders (skin/eye/hair) | Production quality | None |
| WebGPU fallback | Well implemented | None |
| Post-processing | Full pipeline (bloom, DoF, grain, vignette) | None |
| ARKit blendshapes | Provisional (~70-80%) | Soft |
| Editor UI (apps/web) | Beautiful but incomplete | Addressable |
| Editor UI (editor-web) | Complete but ugly | Addressable |
| 3D Viewport | Empty component directory | **HARD** |
| Asset streaming / LOD | Not implemented | Medium |

## Recommendation

The **rendering and shader infrastructure is excellent** — among the best I've seen in browser avatar tools. The MetaHuman pipeline architecture is sound. The primary gap is **content** (hair, clothing, accessories) and **UI unification** (merge the two editor implementations). The Stitch design files exist as references but aren't implemented.

**Fastest path to "wow":** Unify editors (#1) + add 20 hair assets (#2) + build immersive viewport (#3). These three items alone would close most of the gap with Avaturn's visual quality.
