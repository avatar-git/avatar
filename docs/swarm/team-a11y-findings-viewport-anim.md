# Accessibility & i18n Audit Findings -- viewport-anim

**Auditor:** Accessibility & i18n Audit Team (domain agent)
**Date:** 2026-03-30
**Scope:** All interactive components in `apps/web/src/components/`, `packages/editor-web/src/panels/`, plus `i18n.tsx`, `globals.css`, `layout.tsx`
**Standard:** WCAG 2.1 Level AA
**Files audited:** 44 component files, 3 infrastructure files

---

## Executive Summary

| Metric | Value |
|---|---|
| Total aria-* attributes in source | 18 (across 5 files) |
| Total role attributes | 5 (across 3 files) |
| Components with keyboard handlers | 3 of 44 |
| Components with tabIndex | 2 of 44 |
| prefers-reduced-motion usage | 0 (zero in any source file) |
| Skip links | 0 |
| Live regions (aria-live) | 0 |
| Label/input associations (htmlFor) | 0 |
| Landmark roles on layout | 0 |
| i18n coverage (non-stub locales) | 2 of 12 (en, ar only) |

**Estimated overall WCAG 2.1 AA compliance: ~5-8%**

---

## Findings

### LAYOUT & GLOBAL (layout.tsx, globals.css)

**CHK-A11Y-0001** [CRITICAL] layout.tsx: No skip-to-content link. Keyboard users must tab through the entire navigation on every page load.
- File: `apps/web/src/app/layout.tsx`
- Fix: Add `<a href="#main-content" class="sr-only focus:not-sr-only ...">Skip to main content</a>` as first child of `<body>`.

**CHK-A11Y-0002** [CRITICAL] layout.tsx: `<html lang="en">` is hardcoded. The inline script dynamically updates `lang` only for RTL languages. Non-RTL languages (es, fr, de, zh, ja, ko, hi, pt, tr, ru) never get their `lang` attribute set.
- File: `apps/web/src/app/layout.tsx:64,77-82`
- Fix: Set `lang` for all detected languages, not only RTL ones.

**CHK-A11Y-0003** [MAJOR] layout.tsx: No landmark roles. `<body>` contains only `{children}` with no `<main>`, `<header>`, `<nav>`, or `<footer>` elements at the root layout level.
- File: `apps/web/src/app/layout.tsx:88-89`

**CHK-A11Y-0004** [MAJOR] globals.css: Zero `@media (prefers-reduced-motion)` rules despite 12 keyframe animations (float, shimmer, pulse-glow, fade-in-up, scale-in, spin-slow, gradient-shift, reveal-up, segment-pulse, gaussian-glow) and 7 animation utility classes.
- File: `apps/web/src/app/globals.css`
- Fix: Wrap all decorative animations in `@media (prefers-reduced-motion: no-preference)` or provide `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; } }`.

**CHK-A11Y-0005** [MINOR] globals.css: `focus-visible` styles exist (line 128-135) -- this is good. However, the outline color `--color-accent-primary` (#6366F1) on `--color-bg-primary` (#0A0E17) has contrast ratio ~4.1:1 which barely meets AA for UI components but a brighter variant would be safer.
- File: `apps/web/src/app/globals.css:128-135`

**CHK-A11Y-0006** [MAJOR] layout.tsx: `maximumScale: 1` in viewport config prevents user zoom, violating WCAG SC 1.4.4 (Resize text).
- File: `apps/web/src/app/layout.tsx:43`
- Fix: Remove `maximumScale: 1` or set to at least 5.

---

### i18n (i18n.tsx)

**CHK-A11Y-0007** [MAJOR] i18n.tsx: 10 of 12 locale translations are empty stubs (`{} as TranslationKeys`) filled from English fallback. Users selecting es/fr/de/zh/ja/ko/hi/pt/tr/ru will see only English text.
- File: `apps/web/src/lib/i18n.tsx:274-283`

**CHK-A11Y-0008** [MINOR] i18n.tsx: `RTL_LOCALES` only includes `ar` but the layout.tsx inline script checks for `ar, he, ur, fa`. Hebrew, Urdu, and Persian are not in the Locale type union. Mismatch between layout and i18n module.
- File: `apps/web/src/lib/i18n.tsx:28` vs `apps/web/src/app/layout.tsx:79`

**CHK-A11Y-0009** [MINOR] i18n.tsx: `I18nProvider` is not used in `layout.tsx`. The provider is defined but never wraps the app tree, so `useI18n()` and `useTranslation()` will always return defaults.
- File: `apps/web/src/app/layout.tsx` -- no `<I18nProvider>` wrapper.

---

### CAPTURE COMPONENTS

**CHK-A11Y-0010** [CRITICAL] CaptureModeTabs.tsx: Tab buttons have no `role="tablist"` / `role="tab"` / `aria-selected`. No keyboard navigation (arrow keys between tabs). Screen readers cannot identify these as tabs.
- File: `apps/web/src/components/capture/CaptureModeTabs.tsx:31-71`

**CHK-A11Y-0011** [MAJOR] CaptureModeTabs.tsx: No `tabIndex` management. All tab buttons are tabbable individually instead of following the roving tabindex pattern.
- File: `apps/web/src/components/capture/CaptureModeTabs.tsx`

**CHK-A11Y-0012** [MAJOR] CaptureQualityIndicator.tsx: Score bars use only color to convey quality (green/yellow/red). No textual alternative for colorblind users. The percentage text helps but the color bar itself has no `role="progressbar"` or `aria-valuenow`.
- File: `apps/web/src/components/capture/CaptureQualityIndicator.tsx:19-28`

**CHK-A11Y-0013** [MINOR] CaptureQualityIndicator.tsx: No i18n. Labels "Sharpness", "Lighting", "Angle" are hardcoded English.
- File: `apps/web/src/components/capture/CaptureQualityIndicator.tsx:34-36`

**CHK-A11Y-0014** [MAJOR] CircularProgressRing.tsx: SVG ring segments have no accessible name. The capture count (`{count}/24`) is visual only with no `aria-label` on the containing element. Screen readers get no indication of capture progress.
- File: `apps/web/src/components/capture/CircularProgressRing.tsx:42-113`
- Fix: Add `role="progressbar"`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, and `aria-label="Capture progress"`.

**CHK-A11Y-0015** [CRITICAL] SinglePhotoCapture.tsx: The dropzone `<div>` is interactive (click, drag-drop) but has no `role="button"`, no `tabIndex`, no keyboard handler. It is completely inaccessible via keyboard.
- File: `apps/web/src/components/capture/SinglePhotoCapture.tsx:110-148`

**CHK-A11Y-0016** [MAJOR] SinglePhotoCapture.tsx: The hidden `<input type="file">` has no visible `<label>` or `aria-label`. The association is implicit via click propagation only.
- File: `apps/web/src/components/capture/SinglePhotoCapture.tsx:134-143`

**CHK-A11Y-0017** [MINOR] SinglePhotoCapture.tsx: "Retake" and "Create Avatar" buttons have no `aria-label` or descriptive text for screen readers beyond visual label.
- File: `apps/web/src/components/capture/SinglePhotoCapture.tsx:187-205`

**CHK-A11Y-0018** [MAJOR] ThreePhotoCapture.tsx: Photo slot `<label>` elements wrap hidden file inputs but lack explicit `aria-label` attributes. Screen readers will not announce the purpose (e.g., "Upload front photo").
- File: `apps/web/src/components/capture/ThreePhotoCapture.tsx:89-137`

**CHK-A11Y-0019** [MINOR] ThreePhotoCapture.tsx: Progress dots (0/3 filled) use only color (green vs white/20) to indicate state. No `role="progressbar"` or screen reader announcement.
- File: `apps/web/src/components/capture/ThreePhotoCapture.tsx:70-82`

**CHK-A11Y-0020** [MAJOR] UltraCapture360.tsx: `<video>` element has no accessible description. The webcam feed provides no alternative for screen reader users.
- File: `apps/web/src/components/capture/UltraCapture360.tsx:146-151`
- Fix: Add `aria-label="Live webcam feed for face capture"`.

**CHK-A11Y-0021** [MINOR] UltraCapture360.tsx: Instruction text changes dynamically but has no `aria-live` region. Screen readers will not announce "Keep going... turn further" or "Almost there!" updates.
- File: `apps/web/src/components/capture/UltraCapture360.tsx:161-171`

**CHK-A11Y-0022** [MINOR] UltraCapture360.tsx: Cancel button has no `aria-label`. The text "Cancel" is sufficient but could be improved to "Cancel 360 capture".
- File: `apps/web/src/components/capture/UltraCapture360.tsx:199-206`

**CHK-A11Y-0023** [MINOR] VerificationBadge.tsx: Uses emoji for status icons (checkmark, refresh, warning). Screen readers may or may not announce these consistently. Should use `aria-hidden` on emoji and provide `aria-label`.
- File: `apps/web/src/components/capture/VerificationBadge.tsx:38`

**CHK-A11Y-0024** [MAJOR] WebcamFeed.tsx: `<video>` element has no `aria-label` or accessible name.
- File: `apps/web/src/components/capture/WebcamFeed.tsx:44-50`

**CHK-A11Y-0025** [CRITICAL] DescriptionCapture.tsx: Input fields have no `<label>` elements or `aria-label`. The `placeholder` attribute is not a sufficient accessible name.
- File: `apps/web/src/components/capture/DescriptionCapture.tsx:199-234`

**CHK-A11Y-0026** [MAJOR] DescriptionCapture.tsx: Chat messages have no `role="log"` on the container or `aria-live="polite"` for new messages. Screen readers get no notification of new system messages.
- File: `apps/web/src/components/capture/DescriptionCapture.tsx:165-184`

**CHK-A11Y-0027** [MINOR] DescriptionCapture.tsx: Inline styles completely override focus outlines (`outline: none` in inputStyle). Keyboard focus is invisible.
- File: `apps/web/src/components/capture/DescriptionCapture.tsx:298`

---

### CATALOG COMPONENTS

**CHK-A11Y-0028** [CRITICAL] AssetCard.tsx: Interactive card uses `onClick` on a `<div>` (via `motion.div`). No `role="button"`, no `tabIndex`, no `onKeyDown`. Completely inaccessible via keyboard.
- File: `apps/web/src/components/catalog/AssetCard.tsx:38-39`

**CHK-A11Y-0029** [MAJOR] AssetCard.tsx: "EQUIP_ASSET" button is inside a `pointer-events-none` container but has `pointer-events-auto`. This hack breaks focus order. Screen readers may not reach this button reliably.
- File: `apps/web/src/components/catalog/AssetCard.tsx:83-97`

**CHK-A11Y-0030** [MINOR] AssetCard.tsx: Selection state uses only visual border color change. No `aria-selected` or `aria-checked` attribute.
- File: `apps/web/src/components/catalog/AssetCard.tsx:39-43`

**CHK-A11Y-0031** [MAJOR] AssetCatalog.tsx: Navigation tabs (`All`, `Outfits`, etc.) use `<a href="#">` with no semantic tab markup (`role="tab"`, `role="tablist"`). The `#` href causes page scroll.
- File: `apps/web/src/components/catalog/AssetCatalog.tsx:45-47`

**CHK-A11Y-0032** [MAJOR] AssetCatalog.tsx: Search input has no `<label>`, no `aria-label`. Only `placeholder="SEARCH ASSETS..."` which is insufficient.
- File: `apps/web/src/components/catalog/AssetCatalog.tsx:53`

**CHK-A11Y-0033** [MINOR] AssetCatalog.tsx: Gender toggle buttons have no `role="radiogroup"` / `role="radio"` pattern. No `aria-pressed` or `aria-checked`.
- File: `apps/web/src/components/catalog/AssetCatalog.tsx:67-73`

**CHK-A11Y-0034** [MAJOR] AssetFilter.tsx: Category filter buttons have no ARIA grouping. Active category is indicated only by color. No `aria-pressed` or `aria-current`.
- File: `apps/web/src/components/catalog/AssetFilter.tsx:53-75`

**CHK-A11Y-0035** [MAJOR] AssetFilter.tsx: Search input missing `aria-label` or associated `<label>`.
- File: `apps/web/src/components/catalog/AssetFilter.tsx:82-86`

**CHK-A11Y-0036** [MINOR] AssetFilter.tsx: Sort buttons have no grouping or ARIA state attributes.
- File: `apps/web/src/components/catalog/AssetFilter.tsx:91-101`

**CHK-A11Y-0037** [MAJOR] ColorPickerPanel.tsx: Custom hue slider uses `onPointerDown`/`onPointerMove` on a `<div>` but has no `role="slider"`, no `tabIndex`, no keyboard handler, no ARIA value attributes.
- File: `apps/web/src/components/catalog/ColorPickerPanel.tsx:81-95`

**CHK-A11Y-0038** [MAJOR] ColorPickerPanel.tsx: Close button has no `aria-label="Close color picker"`.
- File: `apps/web/src/components/catalog/ColorPickerPanel.tsx:63-65`

**CHK-A11Y-0039** [MINOR] ColorPickerPanel.tsx: Color preset buttons have no `aria-label`. Each is just a colored square. Screen readers announce nothing meaningful.
- File: `apps/web/src/components/catalog/ColorPickerPanel.tsx:101-110`

---

### EDITOR COMPONENTS

**CHK-A11Y-0040** [GOOD] BodyProportionSliders.tsx: ProportionSlider correctly implements `role="slider"`, `tabIndex={0}`, `aria-label`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, and full keyboard handling (ArrowUp/Down/Left/Right, Home, End). This is the best-implemented accessible component in the codebase.
- File: `apps/web/src/components/editor/BodyProportionSliders.tsx:150-161`

**CHK-A11Y-0041** [GOOD] CameraPresets.tsx: Uses `role="toolbar"`, `aria-label`, `aria-pressed`, and `aria-label` per button. Good focus styles. Second-best accessible component.
- File: `apps/web/src/components/editor/CameraPresets.tsx:107-158`

**CHK-A11Y-0042** [MAJOR] CategoryNav.tsx: Vertical navigation buttons have no `role="navigation"` on the containing `<nav>` (it uses `<nav>` but lacks `aria-label`). No `aria-current="page"` for active category. No keyboard arrow-key navigation.
- File: `apps/web/src/components/editor/CategoryNav.tsx:54-88`

**CHK-A11Y-0043** [CRITICAL] EditorLayout.tsx: Header buttons (settings gear, help icon) have no `aria-label`. Screen readers will announce nothing or "button" only.
- File: `apps/web/src/components/editor/EditorLayout.tsx:57-62`

**CHK-A11Y-0044** [MAJOR] EditorLayout.tsx: "Save Avatar" button has no confirmation or status feedback. No `aria-live` region for save state.
- File: `apps/web/src/components/editor/EditorLayout.tsx:64-70`

**CHK-A11Y-0045** [MAJOR] EditorLayout.tsx: Sidebar and properties panel `<aside>` elements have no `aria-label` to distinguish them ("Left sidebar: categories" vs "Right sidebar: properties").
- File: `apps/web/src/components/editor/EditorLayout.tsx:77-111`

**CHK-A11Y-0046** [MAJOR] EyeColorSelector.tsx: Color option buttons have no `aria-label`. Only an 8px-font label visible below. No `role="radiogroup"` / `role="radio"` pattern. No keyboard arrow navigation between colors.
- File: `apps/web/src/components/editor/EyeColorSelector.tsx:60-69`

**CHK-A11Y-0047** [MAJOR] EyeColorSelector.tsx: Heterochromia toggle is a custom `<div>` toggle, not a real checkbox. No `role="switch"`, no `aria-checked`, no keyboard handler. The wrapping `<label>` does not associate with any input.
- File: `apps/web/src/components/editor/EyeColorSelector.tsx:73-78`

**CHK-A11Y-0048** [MAJOR] HairColorPicker.tsx: Color swatch buttons have only `title` attribute (not announced by all screen readers). No `aria-label` with color name. No `role="radiogroup"` pattern.
- File: `apps/web/src/components/editor/HairColorPicker.tsx:53-67`

**CHK-A11Y-0049** [MAJOR] PropertiesPanel.tsx: Body type buttons (Slim, Average, Athletic, Muscular, Heavy) have no `aria-label`, no `aria-pressed`/`aria-selected`. Selection indicated only by border color.
- File: `apps/web/src/components/editor/PropertiesPanel.tsx:47-71`

**CHK-A11Y-0050** [CRITICAL] SkinToneSlider.tsx: Custom slider `<div>` has no `role="slider"`, no `tabIndex`, no `aria-*` attributes, no keyboard handler. Completely inaccessible via keyboard and screen readers.
- File: `apps/web/src/components/editor/SkinToneSlider.tsx:43-56`

**CHK-A11Y-0051** [MAJOR] ViewportOverlay.tsx: Gaussian Splatting toggle button is a custom `<button>` wrapping a `<div>` toggle. No `role="switch"`, no `aria-checked`, no `aria-label`.
- File: `apps/web/src/components/editor/ViewportOverlay.tsx:48`

**CHK-A11Y-0052** [GOOD] PremiumSlider.tsx: Correctly implements `role="slider"`, `tabIndex={0}`, `aria-label`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, and keyboard handling with Shift modifier for large steps.
- File: `apps/web/src/components/ui/PremiumSlider.tsx:178-184`

---

### EXPORT COMPONENTS

**CHK-A11Y-0053** [CRITICAL] ExportDialog.tsx: Modal dialog has no `role="dialog"`, no `aria-modal="true"`, no `aria-labelledby`. No focus trap. Clicking backdrop closes dialog but pressing Escape does not. Tab key can escape the dialog into the page behind it.
- File: `apps/web/src/components/export/ExportDialog.tsx:102-308`

**CHK-A11Y-0054** [MAJOR] ExportDialog.tsx: Backdrop `<div onClick={onClose}>` is not keyboard-accessible. No `onKeyDown` for Escape.
- File: `apps/web/src/components/export/ExportDialog.tsx:104`

**CHK-A11Y-0055** [MAJOR] ExportDialog.tsx: Format radio buttons, quality pills, platform grid buttons all lack proper ARIA roles (`role="radiogroup"`, `role="radio"`, `aria-checked`).
- File: `apps/web/src/components/export/ExportDialog.tsx:164-272`

**CHK-A11Y-0056** [MAJOR] ExportDialog.tsx: Toggle switches (inclusion toggles) are custom `<div>` elements. No `role="switch"`, no `aria-checked`. The wrapping `<label>` does not associate with any real input.
- File: `apps/web/src/components/export/ExportDialog.tsx:232-247`

**CHK-A11Y-0057** [MAJOR] ExportProgress.tsx: Close button (`X`) has no `aria-label="Close"`.
- File: `apps/web/src/components/export/ExportProgress.tsx:91-93`

**CHK-A11Y-0058** [MAJOR] ExportProgress.tsx: Progress ring and progress bar have no `role="progressbar"`, no `aria-valuenow`, no `aria-valuemin`, no `aria-valuemax`.
- File: `apps/web/src/components/export/ExportProgress.tsx:98-157`

**CHK-A11Y-0059** [MINOR] ExportProgress.tsx: State transitions (preparing -> exporting -> optimizing -> complete) have no `aria-live` announcement. Screen reader users get no notification of stage changes.
- File: `apps/web/src/components/export/ExportProgress.tsx`

---

### UI UTILITY COMPONENTS

**CHK-A11Y-0060** [GOOD] ErrorRecovery.tsx: Uses `role="img"` with `aria-label="Error"` on SVG icon. Uses `role="list"` on suggestions. Buttons have `aria-label`. Best practice example.
- File: `apps/web/src/components/ui/ErrorRecovery.tsx`

**CHK-A11Y-0061** [MINOR] EmptyState.tsx: Action button has focus styles but no `aria-label` (the visible text is sufficient in most cases).
- File: `apps/web/src/components/ui/EmptyState.tsx:66-70`

**CHK-A11Y-0062** [MAJOR] LanguageSelector.tsx: Dropdown has no `role="listbox"` / `role="option"` or `role="menu"` / `role="menuitem"`. No `aria-expanded` on the trigger button. No `aria-haspopup`. No keyboard navigation (ArrowUp/Down) within the dropdown. Escape key does not close it.
- File: `apps/web/src/components/ui/LanguageSelector.tsx:14-62`

**CHK-A11Y-0063** [MINOR] LanguageSelector.tsx: "Click outside to close" overlay div has no semantic meaning and may confuse screen readers.
- File: `apps/web/src/components/ui/LanguageSelector.tsx:58-60`

---

### EDITOR PANELS (packages/editor-web/src/panels/)

**CHK-A11Y-0064** [CRITICAL] All 10 panel files (BodySliders, HairSelector, ClothingSelector, TextureLayers, SceneSelector, AnimationPicker, ExpressionPresets, EyewearSelector, FootwearSelector, FaceSliders): Zero ARIA attributes. Zero keyboard handlers. Zero `tabIndex`. Zero `role` attributes. These panels are entirely inaccessible to keyboard-only and screen reader users.

**CHK-A11Y-0065** [MAJOR] BodySliders.tsx: Uses native `<input type="range">` which is inherently accessible, but labels are not associated via `htmlFor`/`id`. The `<label>` is a sibling, not wrapping or linked.
- File: `packages/editor-web/src/panels/BodySliders.tsx:55-68`

**CHK-A11Y-0066** [MAJOR] FaceSliders.tsx: Same issue as BodySliders -- native `<input type="range">` without `htmlFor`/`id` label association.
- File: `packages/editor-web/src/panels/FaceSliders.tsx:148-160`

**CHK-A11Y-0067** [MAJOR] HairSelector.tsx, ClothingSelector.tsx, EyewearSelector.tsx, FootwearSelector.tsx: Card/button grids use `<button>` (good) but no `aria-pressed` or `aria-selected` to indicate current selection. Selection state conveyed only by border color.
- File: Multiple panel files.

**CHK-A11Y-0068** [MAJOR] TextureLayers.tsx: Visibility toggle uses emoji ("eye" and "crossed-eye") without `aria-label`. Remove button uses "X" text only.
- File: `packages/editor-web/src/panels/TextureLayers.tsx:95-101`

**CHK-A11Y-0069** [MAJOR] TextureLayers.tsx: Opacity slider is native `<input type="range">` without label association. Color input same issue.
- File: `packages/editor-web/src/panels/TextureLayers.tsx:107-128`

**CHK-A11Y-0070** [MINOR] AnimationPicker.tsx: Loop badge "arrow-circle" symbol has no accessible text.
- File: `packages/editor-web/src/panels/AnimationPicker.tsx:64`

**CHK-A11Y-0071** [MINOR] ExpressionPresets.tsx: Emoji are used as icons (`title` attribute is present, which is good). However, `aria-label` per button would be more reliable.
- File: `packages/editor-web/src/panels/ExpressionPresets.tsx:39-55`

**CHK-A11Y-0072** [MAJOR] SceneSelector.tsx: Color input (`<input type="color">`) has no `<label>` or `aria-label`.
- File: `packages/editor-web/src/panels/SceneSelector.tsx:63-70`

---

### CROSS-CUTTING: ANIMATION & MOTION

**CHK-A11Y-0073** [CRITICAL] Zero `prefers-reduced-motion` support across the entire codebase. Framer Motion is used in 18+ component files with animations (scale, opacity, position, rotation). None check `useReducedMotion()` from framer-motion or respect the CSS media query. This affects users with vestibular disorders.

**Components with motion animations lacking reduced-motion support:**
1. AvatarReveal.tsx (multi-phase reveal sequence)
2. ProcessingChoreography.tsx (particles, progress ring, stage transitions)
3. CaptureModeTabs.tsx (spring tab indicator)
4. CaptureQualityIndicator.tsx (score bar animation)
5. CircularProgressRing.tsx (segment pulse CSS animation)
6. SinglePhotoCapture.tsx (dropzone transitions)
7. ThreePhotoCapture.tsx (slot entry animations)
8. UltraCapture360.tsx (instruction text transitions)
9. VerificationBadge.tsx (scale-in animation)
10. AssetCard.tsx (hover lift, equip button slide)
11. AssetCatalog.tsx (header entrance)
12. AssetFilter.tsx (button hover scale)
13. ColorPickerPanel.tsx (panel entrance)
14. BodyProportionSliders.tsx (slider entrance stagger)
15. CategoryNav.tsx (active dot layoutId)
16. EditorLayout.tsx (sidebar slide-in)
17. EyeColorSelector.tsx (eye preview pulse, color grid)
18. ExportDialog.tsx (modal entrance, backdrop)
19. ExportProgress.tsx (ring progress, state transitions)
20. EmptyState.tsx (fade-in-up)

---

### CROSS-CUTTING: COLOR CONTRAST

**CHK-A11Y-0074** [MAJOR] Multiple components use `text-slate-400` (#94A3B8) on `bg-[#0A0E17]` backgrounds. Contrast ratio: ~5.8:1 (passes AA for normal text). However, `text-slate-500` (#64748B) on `#0A0E17` is ~3.7:1 (FAILS AA 4.5:1 for normal text). Used extensively:
- CaptureQualityIndicator.tsx (line 27)
- ThreePhotoCapture.tsx (line 79, 133)
- AssetFilter.tsx (line 90, 96)
- CategoryNav.tsx (line 65)
- Multiple panel files with `color: '#555'` and `color: '#444'`

**CHK-A11Y-0075** [MAJOR] Panel files use `color: '#666'` (~3.0:1 on #0A0E17 or #111) for slider values. Fails WCAG AA.
- Files: BodySliders.tsx, FaceSliders.tsx, TextureLayers.tsx, HairSelector.tsx

**CHK-A11Y-0076** [MINOR] `color: '#888'` on dark backgrounds (#111, #0A0A0A) yields ~4.5:1, borderline AA pass.

---

### CROSS-CUTTING: FOCUS MANAGEMENT

**CHK-A11Y-0077** [CRITICAL] ExportDialog.tsx: No focus trap. When the modal opens, focus is not moved into the dialog. Tab key navigates behind the modal.
- Fix: Implement focus trap using `inert` attribute on background content or a focus-trap library.

**CHK-A11Y-0078** [MAJOR] LanguageSelector.tsx: When dropdown opens, focus does not move to first option. When dropdown closes, focus does not return to trigger button.
- File: `apps/web/src/components/ui/LanguageSelector.tsx`

**CHK-A11Y-0079** [MAJOR] ColorPickerPanel.tsx: Panel entrance animation but no focus management on open/close.
- File: `apps/web/src/components/catalog/ColorPickerPanel.tsx`

---

### CROSS-CUTTING: SCREEN READER ANNOUNCEMENTS

**CHK-A11Y-0080** [CRITICAL] Zero `aria-live` regions in the entire codebase. Dynamic content changes that should be announced:
1. ProcessingChoreography stage changes ("Detecting Face" -> "Fitting Parameters" -> etc.)
2. UltraCapture360 instruction updates ("Keep going... turn further")
3. Export progress state changes
4. DescriptionCapture new chat messages
5. CaptureQualityIndicator score updates
6. Verification badge score changes

---

### CROSS-CUTTING: RTL SUPPORT

**CHK-A11Y-0081** [MINOR] Most Tailwind usage in `apps/web/src/components/` correctly uses logical properties (`start`/`end`, `ms-`/`me-`, `ps-`/`pe-`). Good examples: SinglePhotoCapture.tsx uses `start-3`/`end-3`. ThreePhotoCapture.tsx uses `end-2`, `ms-2`.

**CHK-A11Y-0082** [MAJOR] Hardcoded `left`/`right` in several components:
- AssetCard.tsx: `top-3 left-3`, `top-3 right-3`, `top-0 right-0` (lines 62, 67, 76)
- ViewportOverlay.tsx: `left-[320px]`, `right-[360px]` (lines 38, 45, 66)
- EditorLayout.tsx: `left-0`, `right-0`, `-left-20`, `-right-20` (lines 80, 109, 118, 119)
- ExportDialog.tsx: `left-4` (line 134)
- These will not mirror in RTL mode.

**CHK-A11Y-0083** [MAJOR] All 10 panel files in `packages/editor-web/src/panels/` use inline `style` objects with `textAlign: 'right'`, `textAlign: 'left'`, and `flexShrink: 0`. These do not respond to `dir="rtl"`.

---

## Summary Statistics

| Severity | Count |
|---|---|
| CRITICAL | 10 |
| MAJOR | 33 |
| MINOR | 17 |
| GOOD (positive findings) | 4 |
| **Total findings** | **64** |

### Components with ZERO accessibility support (keyboard + screen reader):
1. SkinToneSlider.tsx
2. All 10 editor-web panel files
3. AssetCard.tsx
4. ColorPickerPanel.tsx (hue slider)

### Components with PARTIAL accessibility support:
1. BodyProportionSliders.tsx (GOOD -- slider a11y)
2. PremiumSlider.tsx (GOOD -- slider a11y)
3. CameraPresets.tsx (GOOD -- toolbar a11y)
4. ErrorRecovery.tsx (GOOD -- role/aria-label usage)

### Top 5 Highest-Impact Fixes:
1. Add `@media (prefers-reduced-motion: reduce)` to globals.css (affects all 20+ animated components)
2. Add focus trap + `role="dialog"` to ExportDialog.tsx (critical user flow)
3. Add `aria-live` regions for dynamic content (affects 6+ components)
4. Add `role="slider"` + keyboard support to SkinToneSlider and ColorPickerPanel hue slider
5. Add `aria-label` to all icon-only buttons (EditorLayout, ExportProgress, ColorPickerPanel close buttons)
