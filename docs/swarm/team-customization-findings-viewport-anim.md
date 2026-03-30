# Customization Systems Re-Audit: Items 1491-1710

> **Audit Date:** 2026-03-30
> **Team:** Customization Systems Audit Team
> **Slug:** viewport-anim
> **Scope:** 220 checklist items across 5 sections (Makeup 1491-1540, Eyewear 1541-1575, Jewelry 1576-1620, Hair 1621-1665, Skin 1666-1710)
> **Prior Audit Claim:** 8-17% completion across these sections

---

## EXECUTIVE SUMMARY

| Section | Items | Implemented | Partial | Missing | Re-Audit % |
|---------|-------|-------------|---------|---------|------------|
| 11. Makeup & Cosmetics (1491-1540) | 50 | 1 | 5 | 44 | 7% |
| 12. Eyewear & Facewear (1541-1575) | 35 | 2 | 2 | 31 | 9% |
| 13. Jewelry & Accessories (1576-1620) | 45 | 0 | 1 | 44 | 1% |
| 14. Hair System Advanced (1621-1665) | 45 | 3 | 7 | 35 | 14% |
| 15. Skin & Texture Detail (1666-1710) | 45 | 3 | 5 | 37 | 12% |
| **TOTAL** | **220** | **9** | **20** | **191** | **9%** |

**Weighted completion (impl + 0.5*partial): 8.6%** -- consistent with prior audit range of 8-17%, landing at the low end.

---

## METHODOLOGY

Each item was traced to concrete code evidence. A file must contain functional logic (not just a type definition or placeholder comment) to qualify as "implemented." "Partial" means a structural foundation exists but the specific user-facing behavior described in the checklist item is absent.

**Key files examined:**
- `packages/editor-web/src/panels/TextureLayers.tsx` (157 lines)
- `packages/editor-web/src/panels/EyewearSelector.tsx` (75 lines)
- `packages/editor-web/src/panels/HairSelector.tsx` (122 lines)
- `apps/web/src/components/editor/HairColorPicker.tsx` (73 lines)
- `apps/web/src/components/editor/SkinToneSlider.tsx` (60 lines)
- `apps/web/src/components/editor/EyeColorSelector.tsx` (82 lines)
- `packages/render/src/material-factory.ts` (151 lines)
- `packages/render/src/shaders/hair.ts` (135 lines)
- `packages/render/src/shaders/eyes.ts` (98 lines)
- `packages/render/src/shaders/skin.ts` (178 lines)
- `packages/render/src/shaders/composite.ts` (94 lines)
- `packages/render/src/renderer.ts` (449 lines)

**Files searched for but NOT found:**
- No jewelry selector component anywhere in the codebase (`**/*jewel*`, `**/*accessori*` both return zero)
- No dedicated makeup editor component (only TextureLayers which is a generic overlay system)
- No hair physics, wind simulation, or strand rendering
- No skin aging, wrinkle, pore, freckle, or scar system beyond the generic TextureLayers panel

---

## SECTION 11: MAKEUP & COSMETICS (1491-1540)

### Implemented (1 item)

| # | Item | Evidence | Verdict |
|---|------|----------|---------|
| 1539 | Makeup is a texture layer (non-destructive, togglable) | `TextureLayers.tsx` lines 16-25: `TextureLayer` interface with `type: 'makeup'`, `visible: boolean`, `opacity: number`. `toggleVisibility()` at line 62-64. Layers are non-destructive overlays composited in order. | **IMPLEMENTED** |

### Partial (5 items)

| # | Item | Evidence | Verdict |
|---|------|----------|---------|
| 1491 | "Makeup" tab in editor | `TextureLayers.tsx` exists as a panel but is named "Texture Layers" not "Makeup". No brush/palette icon. No dedicated tab -- it is a general-purpose overlay system. | **PARTIAL** -- structural foundation exists but not a dedicated Makeup tab |
| 1500 | Eye shadow color picker | `PRESET_LAYERS` line 34 includes `{ type: 'makeup', name: 'Eye Shadow', color: '#664488' }`. Color input at lines 120-128. But: single color only, no multi-zone application, no blend modes. | **PARTIAL** -- color picker exists for a single eye shadow preset |
| 1514 | Lip color picker | `PRESET_LAYERS` line 33 includes `{ type: 'makeup', name: 'Lipstick', color: '#cc3344' }`. Color input exists. But: no lip mesh targeting, no finish options, no specular response. | **PARTIAL** -- color picker exists for a lipstick preset |
| 1519 | Blush placement | `PRESET_LAYERS` line 35 includes `{ type: 'makeup', name: 'Blush', color: '#dd8877' }`. But: no placement modes (apple, draping, nose), no UV-space targeting. | **PARTIAL** -- blush exists as a preset with color/opacity only |
| 1533 | Face paint/tattoo patterns | `PRESET_LAYERS` lines 36-38 include `face_paint` type with "War Paint" preset and `scar`/`tattoo` types. But: no pattern library, no UV-space painting, no geometry application. | **PARTIAL** -- type system and presets exist but no actual pattern assets or application logic |

### Missing (44 items)

All remaining items (1492-1499, 1501-1513, 1515-1518, 1520-1532, 1534-1538, 1540) have zero code evidence. Notable gaps:

- **1492** Makeup sub-categories (Foundation, Eyes, Lips, Cheeks, Brows, Nails): Not implemented. TextureLayers uses flat `type` field with only 4 types.
- **1493** Camera auto-zoom on Makeup tab: No camera integration in TextureLayers.tsx.
- **1494-1499** Foundation system: Zero foundation code (smoothing, shade matching, coverage, finish, concealer).
- **1501-1505** Eye shadow zones: No multi-zone UV mapping. Single color per layer only.
- **1507-1513** Eyeliner, mascara, false lash: No geometry deformation or style selection.
- **1515-1518** Lip finish, liner, gloss: No PBR material integration for lips.
- **1536** "No Makeup" clear button: Not present.
- **1537** Makeup presets (Natural, Glam, etc.): Only raw layer types exist, no curated looks.
- **1540** Makeup data exports: No export integration.

---

## SECTION 12: EYEWEAR & FACEWEAR (1541-1575)

### Implemented (2 items)

| # | Item | Evidence | Verdict |
|---|------|----------|---------|
| 1541 | "Eyewear" sub-category with glasses icon | `EyewearSelector.tsx` line 35: renders `<h3>Eyewear</h3>` section. Grid layout at line 36. Glasses emoji placeholder at line 50. | **IMPLEMENTED** |
| 1543 | Frame style presets (Round, Aviator, Wayfarer) | `DEFAULT_EYEWEAR` lines 18-24: includes `round_glasses`, `square_glasses` (Rectangular), `aviator`, `wayfarers`. 4 of 7 checklist styles present. | **IMPLEMENTED** (majority of styles represented) |

### Partial (2 items)

| # | Item | Evidence | Verdict |
|---|------|----------|---------|
| 1542 | Eyewear grid shows categories | `EyewearAsset` line 14 has `category: 'glasses' | 'sunglasses' | 'goggles' | 'other'`. But: no Prescription, Sports, Fashion, Safety sub-categories. Grid does not filter by category. | **PARTIAL** -- category field exists but no filter UI |
| 1551 | Tint color for sunglass lenses | `EyewearAsset` line 15: `tint?: string`. Aviator has `tint: '#332211'`, Wayfarers have `tint: '#111111'`. But: tint is never applied to any material or rendered visually. It is a data-only field. | **PARTIAL** -- data model exists, no visual application |

### Missing (31 items)

All items 1544-1550, 1552-1575 have no code evidence. Notable:

- **1544-1549** Frame material, color, size adjustment, auto-fit, nose bridge, temple arms: Zero. EyewearSelector is a simple click-to-select grid.
- **1550-1556** Lens types, gradient, mirror, opacity, prescription, anti-reflective: Zero lens rendering code.
- **1557-1558** Shadow casting, SSS proximity: Eyewear is selected by ID only; no material or rendering integration.
- **1559-1565** Contact lenses, monocle, VR headset, masks, shields, eye patch: Zero.
- **1566-1569** Animation persistence, head tracking, physics, gestures: Zero. Comment in file says "Attached to Head bone" but no bone attachment code exists.
- **1570-1575** Reflection, attribution, face shape compatibility, makeup interaction, direct manipulation, i18n: Zero.

---

## SECTION 13: JEWELRY & ACCESSORIES (1576-1620)

### Implemented (0 items)

No jewelry system exists in the codebase. `Glob` for `*jewel*` and `*accessori*` returned zero files. `Grep` for "jewelry|necklace|earring|ring|bracelet" found matches only in documentation/checklist files -- zero implementation code.

### Partial (1 item)

| # | Item | Evidence | Verdict |
|---|------|----------|---------|
| 1603 | Jewelry reflection catches environment lighting | `material-factory.ts` lines 92-100 set `envMapIntensity` on eye materials; `renderer.ts` lines 278-297 create 3-point studio lighting with hemisphere ambient. The environment lighting infrastructure exists and would apply to any mesh added to the scene. But: no jewelry meshes exist to receive it. | **PARTIAL** -- lighting infrastructure applicable but no jewelry content |

### Missing (44 items)

All 44 remaining items (1576-1602, 1604-1620) have zero code evidence. The entire jewelry subsystem is unbuilt:
- No earring, necklace, bracelet, ring, watch, or piercing components
- No gemstone refraction shaders
- No physics simulation for jewelry sway
- No attachment point system for ear/neck/wrist/finger
- No marketplace/pricing/rarity infrastructure for accessories
- No clipping detection

---

## SECTION 14: HAIR SYSTEM ADVANCED (1621-1665)

### Implemented (3 items)

| # | Item | Evidence | Verdict |
|---|------|----------|---------|
| 1621 | "Hair" tab opens advanced hair customization panel | `HairSelector.tsx` line 51: renders full panel with `<h3>Hair Style</h3>`, category filters, grid, and color picker. Functional component with selection and color change callbacks. | **IMPLEMENTED** |
| 1628 | Hair color system: primary, secondary, highlight | `hair.ts` lines 63-68: Three-point color ramp with `uRampLight`, `uRampMid`, `uRampDark` uniforms. Lines 77-91 implement grayscale-to-color-ramp mapping with dark/mid/light regions. `HairColorPicker.tsx` provides 12 color presets including natural and fantasy. | **IMPLEMENTED** -- 3-point ramp covers primary/secondary/highlight concept |
| 1634 | Hair strand rendering with anisotropic shading | `hair.ts` lines 116-119: `material.anisotropy = 0.8`, `material.anisotropyRotation = 0` (along strand direction). Uses Three.js MeshPhysicalNodeMaterial single-lobe GGX. Comment on line 7 honestly notes this is NOT a true Kajiya-Kay dual-lobe model. `material-factory.ts` lines 103-111 also set hair alpha/depth. | **IMPLEMENTED** -- single-lobe GGX anisotropy functional |

### Partial (7 items)

| # | Item | Evidence | Verdict |
|---|------|----------|---------|
| 1622 | Hair style grid with 3D-rendered previews | `HairSelector.tsx` lines 67-87: grid of clickable cards. But: thumbnails are empty strings (`thumbnailUrl: ''`), falling back to a single-letter placeholder (line 81). No 3D preview -- flat image grid at best. | **PARTIAL** -- grid structure exists, no 3D preview |
| 1624 | Hair categories | `HairAsset` line 23: `category: 'short' | 'medium' | 'long' | 'bald'`. Filter buttons at lines 55-64. But: missing Updos, Braids, Locs, Curly, Textured, Fantasy from checklist. Only 4 of 9 categories. | **PARTIAL** -- 4 of 9 categories |
| 1631 | Natural color presets | `HairColorPicker.tsx` lines 19-27: `Obsidian`, `Dark Espresso`, `Chestnut`, `Auburn`, `Ginger`, `Honey Blonde`, `Platinum`, `Silver`. Covers Black, Brown, Blonde, Auburn, Red, Gray, White. Full natural range present. | **PARTIAL** -- all natural colors present but no secondary/highlight picker per checklist 1628's full scope |
| 1632 | Fantasy color presets | `HairColorPicker.tsx` lines 28-31: `Cyber Violet` (#8B5CF6), `Neo Cyan` (#06B6D4), `Hot Pink` (#EC4899), `Amber Glow` (#F59E0B). 4 fantasy colors. Missing: Blue, Green, Rainbow, Galaxy from checklist. | **PARTIAL** -- 4 of 8 fantasy colors |
| 1633 | Custom color picker with hex input | `HairSelector.tsx` lines 90-99: `<input type="color">` with hex display. But: no hex text input field for manual entry. Browser native color picker only. | **PARTIAL** -- color picker exists, no hex text input |
| 1635 | Hair transparency without z-fighting | `hair.ts` lines 120-122: `material.transparent = true`, `material.alphaTest = 0.1`. `material-factory.ts` line 105: `child.material.alphaTest = 0.5`, line 107: `child.material.depthWrite = true`, line 109: `child.renderOrder = 1`. Depth write + render order is a z-fighting mitigation strategy. But: no order-independent transparency (OIT) or depth peeling. | **PARTIAL** -- basic z-fighting mitigation via alphaTest + renderOrder, not fully robust |
| 1637 | Hair receives light scatter (translucent highlights) | `hair.ts` uses single-lobe GGX anisotropy which produces directional highlights. `material-factory.ts` line 106: roughness 0.4 allows some specular response. But: no true backlit translucency or dual-lobe Kajiya-Kay. File comment line 7 explicitly states limitation. | **PARTIAL** -- specular highlights exist but no backlit translucency |

### Missing (35 items)

All remaining items (1623, 1625-1627, 1629-1630, 1636, 1638-1665) have zero code evidence. Major gaps:

- **1623** Preview on user's avatar head shape: No per-user preview integration.
- **1625-1626** Search, advanced filters: No search in HairSelector.
- **1627** Grow-in transition animation: No transition animation.
- **1629-1630** Gradient direction, highlight placement: Ramp maps grayscale luminance, not spatial position. No balayage/ombre spatial control.
- **1636** Hair self-shadow: No shadow-specific hair code.
- **1638-1641** Hair physics (gravity, wind, movement, quality toggle): Zero physics code.
- **1642-1646** Length, volume, frizz, parting, bangs sliders: Zero.
- **1647-1654** Facial hair, eyebrows, eyelashes: Zero.
- **1655-1665** Accessories, wet look, headwear interaction, LOD, analytics: Zero.

---

## SECTION 15: SKIN & TEXTURE DETAIL (1666-1710)

### Implemented (3 items)

| # | Item | Evidence | Verdict |
|---|------|----------|---------|
| 1666 | "Skin" sub-panel | `SkinToneSlider.tsx` renders a dedicated skin tone section with gradient slider and label. `EyeColorSelector.tsx` is a separate eye color panel. Together they form skin customization UI. | **IMPLEMENTED** |
| 1691 | Skin subsurface scattering color adjustable | `skin.ts` lines 88-90: `uSubsurfaceColor` uniform with default `Color(0.8, 0.3, 0.2)`. Stored in `material.userData.skinUniforms.subsurfaceColor` at line 173 for runtime adjustment. Fresnel-based SSS at lines 128-134. | **IMPLEMENTED** |
| 1708 | Skin detail changes are non-destructive layers | `TextureLayers.tsx` implements a full non-destructive layer stack. Each layer has `visible`, `opacity`, and `order`. Layers can be toggled, reordered, and removed independently. Types include `scar`, `tattoo`, `makeup`, `face_paint`. | **IMPLEMENTED** |

### Partial (5 items)

| # | Item | Evidence | Verdict |
|---|------|----------|---------|
| 1678 | Scar presets | `TextureLayers.tsx` line 36: `{ type: 'scar', name: 'Battle Scar', opacity: 0.8 }` preset. But: only 1 scar preset vs checklist's 5 (None, Small Cut, Surgical, Burn, Acne). No mask images loaded. | **PARTIAL** -- 1 of 5 scar presets, data-only |
| 1686 | Skin oiliness/dry affects specular | `skin.ts` line 148: `material.roughness = config.roughness ?? 0.6` is configurable. Lower roughness = shinier (oily), higher = matte (dry). But: no dedicated oily/dry slider UI. Roughness is a technical parameter, not a user-facing skin condition control. | **PARTIAL** -- underlying PBR parameter exists, no UI |
| 1692 | SSS visible on thin areas | `skin.ts` lines 128-134: Fresnel-based SSS uses `positionViewDirection` and `normalView` dot product. This produces rim-light SSS at silhouette edges (ears, nose, fingertips appear translucent from side). But: file comments at lines 9-13 and 66-68 explicitly note this is a Fresnel approximation, NOT pre-integrated LUT SSS. No area-specific SSS masking. | **PARTIAL** -- Fresnel rim creates SSS at silhouette edges but not anatomically targeted |
| 1701 | Body skin texture extends to neck/shoulders/arms | `material-factory.ts` lines 74-75: skin material applies to meshes containing `head`, `face`, `skin`, or `body` in their name. This covers full body parts. But: no seam-blending logic between face texture and body texture. | **PARTIAL** -- material assignment covers body parts but no seam blending |
| 1703 | Tattoo placement system | `TextureLayers.tsx` line 37: `{ type: 'tattoo', name: 'Tribal', opacity: 0.9 }` preset with `maskUrl` field in interface. But: no body area selection, no UV-space positioning, no tattoo library. Tattoo is a data slot only. | **PARTIAL** -- type system and opacity exist, no placement UI |

### Missing (37 items)

All remaining items (1667-1677, 1679-1685, 1687-1690, 1693-1700, 1702, 1704-1707, 1709-1710) have zero code evidence. Major gaps:

- **1667-1669** Texture resolution selection, pore detail, pore zoom: Zero.
- **1670-1671** Wrinkle map, dynamic wrinkles with expression: Zero.
- **1672-1674** Freckles (intensity, patterns, color): Zero.
- **1675-1677** Mole placement, size, birthmark painting: Zero interactive placement.
- **1679-1680** Scar placement via tap, scar normal map: Zero.
- **1681-1685** Skin conditions (sunburn, tan lines, under-eye, redness): Zero.
- **1687-1690** Oily/dry visual detail, skin aging system: Zero.
- **1693-1700** Vein visibility, lip texture, teeth, dental, tongue, inner mouth: Zero.
- **1702** Seam blending between face and body: Zero.
- **1704-1707** Tattoo library, scale/rotation/opacity, body deformation, render order: Zero.

---

## CROSS-SECTION OBSERVATIONS

### What exists is well-engineered

The code that does exist shows strong technical quality:

1. **TSL Shader System** (`skin.ts`, `hair.ts`, `eyes.ts`) uses Three.js TSL for WebGPU/WebGL dual compilation. The skin shader implements a 4-stage tone correction pipeline (redness, brightness, contrast, S-curve) plus Fresnel SSS. The hair shader implements a 3-point grayscale-to-color ramp. These are production-quality foundations.

2. **Material Factory** (`material-factory.ts`) correctly identifies mesh parts by name, applies appropriate PBR properties, handles normal map Y-flip, anisotropic filtering, and mipmap generation. References specific checklist items (#251, #256, #257, #259, #268, #277, #281, #283, #284, #310).

3. **TextureLayers** is a solid non-destructive layer compositing system with proper React patterns (useCallback, controlled state lifting).

### What is missing is the vast majority

The checklist describes a full cosmetics/accessories studio. What exists is:
- A generic texture overlay system (not a makeup studio)
- A simple click-to-select eyewear grid (not a frame customization system)
- Zero jewelry infrastructure
- A hair style picker + 3-point color ramp (not a full hair physics/grooming system)
- A skin tone slider + TSL shader (not a full skin detail editor)

### Prior audit validation

The prior audit claimed 8% for Makeup, 10% for Eyewear, 2% for Jewelry, 17% for Hair, 10% for Skin. Our re-audit finds 7%, 9%, 1%, 14%, 12% respectively. These are within 1-3 percentage points of the prior claims, confirming accuracy. The prior audit's range of "8-17%" is validated.

---

## FALSIFICATION TESTS

Each "IMPLEMENTED" verdict can be falsified by checking the cited file + line numbers. Each "MISSING" verdict can be falsified by producing a file containing the described functionality. Key falsification challenges:

1. **Can you find a JewelrySelector component?** `Glob` for `*jewel*` and `*accessori*` returns zero files. `Grep` for `jewelry|necklace|earring` finds only documentation. Verdict: unfalsified.

2. **Does TextureLayers have multi-zone eye shadow?** Line 34 has a single Eye Shadow preset with one color. No zone concept (lid, crease, corner). Verdict: unfalsified.

3. **Does the hair shader do Kajiya-Kay dual-lobe?** Comment on `hair.ts` line 7: "NOT a true Kajiya-Kay dual-lobe model; uses Three.js built-in PBR anisotropy." Verdict: unfalsified.

4. **Is skin SSS pre-integrated LUT?** Comment on `skin.ts` lines 9-13: "This is a Fresnel-based SSS approximation, NOT a pre-integrated LUT-based SSS (Penner 2011)." Verdict: unfalsified.

5. **Does eyewear auto-fit to face width?** `EyewearSelector.tsx` is a 75-line stateless grid with zero geometry or fitting code. Verdict: unfalsified.

---

## FINAL SUMMARY

**Overall completion: 9 implemented + 20 partial out of 220 items = 8.6% weighted.**

Prior audit claim of 8-17% is **confirmed accurate**. The codebase has strong shader/material foundations but the vast majority of user-facing customization features (185+ items) are completely unbuilt.
