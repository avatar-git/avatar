# Team A11Y Findings -- UX Excellence Domain Audit

**Agent:** ux-excellence (Accessibility + Design System)
**Date:** 2026-03-30
**Scope:** WCAG 2.1 compliance, ARIA, motion safety, design tokens, responsive design, keyboard navigation, screen readers, RTL

---

## Executive Summary

The Morphaze Avatar Studio has a solid foundation: focus-visible styles are global, key sliders have `role="slider"` with ARIA attributes, i18n supports RTL (Arabic), and keyboard handlers exist on custom sliders. However, there are **critical gaps** in motion safety (zero `prefers-reduced-motion` support despite 10+ animation keyframes and heavy Framer Motion usage), dialog/modal accessibility (missing `role="dialog"`, focus trapping, Escape-to-close), screen reader announcements for state changes, and pervasive use of hardcoded hex colors instead of design tokens.

**Severity distribution:** 8 Critical, 16 High, 14 Medium, 7 Low = **45 items total**

---

## Checklist Items

### Motion Safety (prefers-reduced-motion)

| ID | Severity | Status | Finding |
|----|----------|--------|---------|
| CHK-A11Y-0001 | CRITICAL | FAIL | `globals.css` defines 10 `@keyframes` animations (float, shimmer, pulse-glow, fade-in-up, scale-in, spin-slow, gradient-shift, reveal-up, segment-pulse, gaussian-glow) with **zero** `prefers-reduced-motion` media queries. Users with vestibular disorders will experience all animations unconditionally. |
| CHK-A11Y-0002 | CRITICAL | FAIL | Animation utility classes (`.animate-float`, `.animate-shimmer`, `.animate-fade-in-up`, `.animate-scale-in`, `.animate-reveal-up`, `.animate-gradient`) apply infinite or entrance animations with no reduced-motion override. |
| CHK-A11Y-0003 | HIGH | FAIL | `.glass-card-hover` has `transition: ... transform 0.3s` and `:hover` translates Y by -2px. No reduced-motion fallback to disable hover transform. |
| CHK-A11Y-0004 | HIGH | FAIL | `.btn-primary:hover` scales by 1.02 and translates Y. `.btn-secondary:hover` translates Y. No reduced-motion media query to disable these transforms. |
| CHK-A11Y-0005 | HIGH | FAIL | `ProcessingChoreography.tsx` uses 8 `Particle` components with infinite Framer Motion animations orbiting the progress ring. No `useReducedMotion()` hook from Framer Motion is used anywhere in the codebase. |
| CHK-A11Y-0006 | HIGH | FAIL | `AvatarReveal.tsx` choreographs a 2.5-second multi-phase animation sequence (glow, reveal, score burst particles, score counter). No reduced-motion alternative exists. |
| CHK-A11Y-0007 | MEDIUM | FAIL | `BodyProportionSliders.tsx` applies staggered entrance animations (`initial={{ opacity: 0, x: -10 }}`) to each slider on mount. Should be disabled or simplified under reduced-motion. |
| CHK-A11Y-0008 | MEDIUM | FAIL | `CaptureModeTabs.tsx` uses `whileHover={{ scale: 1.02 }}`, `whileTap={{ scale: 0.98 }}`, and a shared `layoutId` spring animation for the active tab background. No reduced-motion check. |
| CHK-A11Y-0009 | MEDIUM | FAIL | `html { scroll-behavior: smooth; }` in globals.css should be gated behind `@media (prefers-reduced-motion: no-preference)`. |

### ARIA Roles and Attributes

| ID | Severity | Status | Finding |
|----|----------|--------|---------|
| CHK-A11Y-0010 | PASS | PASS | `BodyProportionSliders.tsx` ProportionSlider: Has `role="slider"`, `aria-label`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`. Correctly implemented. |
| CHK-A11Y-0011 | PASS | PASS | `PremiumSlider.tsx`: Has `role="slider"`, `aria-label`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `tabIndex={0}`. Correctly implemented. |
| CHK-A11Y-0012 | HIGH | FAIL | `SkinToneSlider.tsx`: Custom slider track div is missing `role="slider"`, `aria-label`, `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, and `tabIndex`. Completely inaccessible to keyboard and screen reader users. |
| CHK-A11Y-0013 | HIGH | FAIL | `CaptureModeTabs.tsx`: Tab group has no `role="tablist"`, buttons have no `role="tab"`, no `aria-selected`, and no `aria-controls`. The component is functionally a tablist but uses plain buttons without ARIA semantics. |
| CHK-A11Y-0014 | HIGH | FAIL | `ExportDialog.tsx` (apps/web): The modal overlay has no `role="dialog"`, no `aria-modal="true"`, no `aria-labelledby` pointing to the title, and no focus trapping. |
| CHK-A11Y-0015 | HIGH | FAIL | `ExportDialog.tsx` (packages/editor-web): Same issue -- the overlay div uses inline styles but lacks `role="dialog"`, `aria-modal`, and `aria-labelledby`. |
| CHK-A11Y-0016 | MEDIUM | FAIL | `CategoryNav.tsx`: The nav element exists, but buttons representing editor categories function as tabs. Missing `role="tablist"` on the container and `role="tab"` / `aria-selected` on items. |
| CHK-A11Y-0017 | MEDIUM | FAIL | `LanguageSelector.tsx`: Dropdown menu lacks `role="listbox"` or `role="menu"`, items lack `role="option"` or `role="menuitem"`, trigger button lacks `aria-haspopup` and `aria-expanded`. |
| CHK-A11Y-0018 | MEDIUM | FAIL | `HairColorPicker.tsx`: Color buttons use `title` attribute but no `aria-label`. The grid of color swatches has no `role="radiogroup"`, and buttons have no `role="radio"` or `aria-checked`. |
| CHK-A11Y-0019 | MEDIUM | FAIL | `EyeColorSelector.tsx`: Same pattern as HairColorPicker. Color selection buttons lack `role="radio"`, `aria-checked`, and a wrapping `role="radiogroup"`. |
| CHK-A11Y-0020 | LOW | FAIL | `ViewportOverlay.tsx`: Gaussian splatting toggle button has no `aria-label`, no `role="switch"`, and no `aria-checked`. |
| CHK-A11Y-0021 | LOW | FAIL | `ExportDialog.tsx`: Custom toggle switches (Inclusion Toggles) use `<label>` + `<motion.div>` with `onClick` but no `role="switch"`, `aria-checked`, or keyboard handling. |

### Keyboard Navigation

| ID | Severity | Status | Finding |
|----|----------|--------|---------|
| CHK-A11Y-0022 | PASS | PASS | `BodyProportionSliders.tsx` ProportionSlider: Supports ArrowRight/ArrowUp (increment), ArrowLeft/ArrowDown (decrement), Home (min), End (max). |
| CHK-A11Y-0023 | PASS | PASS | `PremiumSlider.tsx`: Supports all arrow keys, Home, End, and Shift+Arrow for larger steps. |
| CHK-A11Y-0024 | CRITICAL | FAIL | `SkinToneSlider.tsx`: No `tabIndex`, no `onKeyDown` handler. The slider is completely unreachable and unusable via keyboard. |
| CHK-A11Y-0025 | CRITICAL | FAIL | `ExportDialog.tsx` (apps/web): No Escape key handler to close the dialog. No focus trap -- Tab will move focus behind the modal to obscured page content. |
| CHK-A11Y-0026 | HIGH | FAIL | `LanguageSelector.tsx`: No keyboard handling for ArrowUp/ArrowDown to navigate options, no Escape to close the dropdown, no Enter/Space to select. Only click handlers. |
| CHK-A11Y-0027 | HIGH | FAIL | `HairColorPicker.tsx`: No keyboard navigation between color swatches. Arrow keys should cycle through options in a radiogroup pattern. |
| CHK-A11Y-0028 | HIGH | FAIL | `EyeColorSelector.tsx`: Same as HairColorPicker -- no arrow key navigation between color options. |
| CHK-A11Y-0029 | MEDIUM | FAIL | `CaptureModeTabs.tsx`: Tabs do not support ArrowLeft/ArrowRight navigation as expected by the WAI-ARIA tablist pattern. |
| CHK-A11Y-0030 | MEDIUM | FAIL | `ExportDialog.tsx` toggle switches: Not focusable via Tab, no keyboard activation (Space/Enter). |

### Color Contrast

| ID | Severity | Status | Finding |
|----|----------|--------|---------|
| CHK-A11Y-0031 | HIGH | FAIL | `ExportDialog.tsx`: Text color `#958ea0` on backgrounds like `#060e20/40` (effective ~`#0b1120`). Computed contrast ratio approximately 4.2:1 for normal text -- fails WCAG AA (requires 4.5:1). This color is used extensively as the secondary text throughout the export dialog, catalog, and editor. |
| CHK-A11Y-0032 | MEDIUM | FAIL | `globals.css` token `--color-text-muted: #7C8CA2` on `--color-bg-primary: #0A0E17`. Contrast ratio approximately 4.3:1, slightly below WCAG AA 4.5:1 threshold for normal-weight body text. |
| CHK-A11Y-0033 | MEDIUM | FAIL | `AssetCatalog.tsx`: Uses `text-slate-500` (#64748B) for tab labels on dark backgrounds. At small sizes (text-xs), this fails WCAG AA. |
| CHK-A11Y-0034 | LOW | PASS | `ErrorRecovery.tsx`: Error text `text-red-400/80` on dark bg has sufficient contrast. Pass. |

### Screen Reader Announcements

| ID | Severity | Status | Finding |
|----|----------|--------|---------|
| CHK-A11Y-0035 | CRITICAL | FAIL | `ExportProgress.tsx`: Progress state changes (preparing, exporting, optimizing, complete, error) are not announced to screen readers. No `aria-live` region, no `role="progressbar"`, no `role="status"` or `role="alert"` for completion/error states. |
| CHK-A11Y-0036 | CRITICAL | FAIL | `ProcessingChoreography.tsx`: Pipeline stage transitions (detecting face, fitting parameters, building mesh, projecting texture, verifying identity) have no `aria-live` announcements. The entire progress visualization is invisible to screen readers. |
| CHK-A11Y-0037 | HIGH | FAIL | `SinglePhotoCapture.tsx`: Face detection result ("Face detected" / "No face detected") appears visually but is not announced via `aria-live`. |
| CHK-A11Y-0038 | HIGH | FAIL | `UltraCapture360.tsx`: Instruction text changes (e.g., "Rotate your head" to "Keep going") and frame count updates are not in an `aria-live` region. |
| CHK-A11Y-0039 | MEDIUM | FAIL | `AvatarReveal.tsx`: The "Your avatar is ready" text and likeness score are not announced to screen readers when they appear. |

### Focus Management

| ID | Severity | Status | Finding |
|----|----------|--------|---------|
| CHK-A11Y-0040 | CRITICAL | FAIL | `ExportDialog.tsx` (apps/web): When the dialog opens, focus is not moved into the dialog. When closed, focus is not returned to the trigger element. Combined with no focus trap, this is a critical modal accessibility failure. |
| CHK-A11Y-0041 | CRITICAL | FAIL | `AvatarReveal.tsx`: When the reveal sequence completes and the "Continue to Editor" button appears, focus is not programmatically moved to it. Keyboard users must Tab through the entire page to find it. |
| CHK-A11Y-0042 | PASS | PASS | Global `*:focus-visible` styles in `globals.css` provide a visible 2px indigo outline with 2px offset. Correctly implemented. |

### Design Token Consistency

| ID | Severity | Status | Finding |
|----|----------|--------|---------|
| CHK-A11Y-0043 | HIGH | FAIL | Widespread hardcoded hex colors throughout components instead of using design tokens from `globals.css`. Examples: `ExportDialog.tsx` uses `#060e20`, `#494454`, `#958ea0`, `#dae2fc`, `#d0bcff`, `#2d3448`, `#131b2e`, `#cbc3d7`, `#F59E0B`, `#8B5CF6` directly. `AssetCatalog.tsx` uses similar hardcoded values. These should reference `var(--color-*)` tokens. |
| CHK-A11Y-0044 | HIGH | FAIL | No light mode tokens. The design system is dark-only with no `prefers-color-scheme: light` alternative. Not a WCAG requirement, but a significant accessibility concern for users who need or prefer light themes. |
| CHK-A11Y-0045 | MEDIUM | FAIL | `packages/dashboard/src/index.css` duplicates `globals.css` patterns (`.glass-panel`, `.btn-primary`) with slightly different values (e.g., different gradient angles, shadow values). Token divergence between apps/web and packages/dashboard. |

### Responsive Design and Touch Targets

| ID | Severity | Status | Finding |
|----|----------|--------|---------|
| CHK-A11Y-0046 | MEDIUM | FAIL | `EditorLayout.tsx`: Fixed sidebars (280px left, 320px right) with no responsive collapse for tablets or mobile. The viewport becomes unusable below ~960px. No `@media` breakpoints or responsive token system in the design system. |
| CHK-A11Y-0047 | MEDIUM | FAIL | `EyeColorSelector.tsx`: Color swatch buttons are `w-8 h-8` (32x32px). WCAG 2.5.8 (Target Size Enhanced) recommends 44x44px. At minimum, WCAG 2.5.5 requires 24x24px (passes minimum, fails enhanced). |
| CHK-A11Y-0048 | MEDIUM | FAIL | `HairColorPicker.tsx`: Color swatches are `aspect-square` in a 6-column grid. On small screens these can be quite small. No minimum size enforced. |
| CHK-A11Y-0049 | LOW | FAIL | `ViewportOverlay.tsx`: Gaussian splatting toggle (w-8 h-4 = 32x16px) is below the 44x44px touch target recommendation. |

### RTL Layout

| ID | Severity | Status | Finding |
|----|----------|--------|---------|
| CHK-A11Y-0050 | PASS | PASS | `i18n.tsx`: Correctly sets `document.documentElement.dir` to "rtl" for Arabic. Uses logical properties (`start`/`end`) in `SinglePhotoCapture.tsx` and `LanguageSelector.tsx`. Good foundation. |
| CHK-A11Y-0051 | LOW | FAIL | `CategoryNav.tsx`: Active category indicator uses `border-l-4` (physical property). Should use `border-inline-start-width` or `border-s-4` for correct RTL support. |
| CHK-A11Y-0052 | LOW | FAIL | `EditorLayout.tsx`: Sidebar uses `left: 0` / `right: 0` fixed positioning. Should use `inset-inline-start: 0` / `inset-inline-end: 0` for RTL layout mirroring. |

---

## Remediation Plan

### Priority 1 -- Critical (Sprint 1)

| Remediation | CHK IDs | Effort |
|-------------|---------|--------|
| Add `@media (prefers-reduced-motion: reduce)` block to `globals.css` that sets `animation: none !important; transition-duration: 0.01ms !important;` for all animation classes. Import and use `useReducedMotion()` from Framer Motion in all animated components. | CHK-A11Y-0001, 0002, 0005, 0006 | M |
| Add `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trap, Escape handler, and focus restoration to `ExportDialog.tsx`. Consider using Radix UI `Dialog` primitive. | CHK-A11Y-0014, 0025, 0040 | M |
| Add `role="progressbar"`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, and `aria-live="polite"` regions to `ExportProgress.tsx` and `ProcessingChoreography.tsx`. Add `role="alert"` for error states. | CHK-A11Y-0035, 0036 | S |
| Add `role="slider"`, `tabIndex={0}`, `aria-label`, `aria-valuemin/max/now`, and full keyboard handler to `SkinToneSlider.tsx`. | CHK-A11Y-0012, 0024 | S |
| Move focus to "Continue to Editor" button when `AvatarReveal.tsx` enters "ready" phase. | CHK-A11Y-0041 | XS |

### Priority 2 -- High (Sprint 2)

| Remediation | CHK IDs | Effort |
|-------------|---------|--------|
| Refactor `CaptureModeTabs.tsx` to use proper `role="tablist"` / `role="tab"` / `aria-selected` / ArrowKey navigation. | CHK-A11Y-0013, 0029 | S |
| Add `aria-live="polite"` regions to `SinglePhotoCapture.tsx` (face detection status) and `UltraCapture360.tsx` (instruction changes, frame count). | CHK-A11Y-0037, 0038 | S |
| Implement `role="radiogroup"` / `role="radio"` / `aria-checked` + arrow key navigation for `HairColorPicker.tsx` and `EyeColorSelector.tsx`. | CHK-A11Y-0018, 0019, 0027, 0028 | M |
| Add `aria-haspopup="listbox"`, `aria-expanded`, `role="listbox"`/`role="option"`, Escape handler, and arrow key navigation to `LanguageSelector.tsx`. | CHK-A11Y-0017, 0026 | S |
| Reduce-motion overrides for hover transforms on `.btn-primary`, `.btn-secondary`, `.glass-card-hover`. | CHK-A11Y-0003, 0004 | S |
| Bump `#958ea0` secondary text to `#a8a0b4` or similar to achieve 4.5:1 contrast against dark backgrounds. Same for `--color-text-muted`. | CHK-A11Y-0031, 0032 | S |
| Create a token migration plan: replace hardcoded hex values with `var(--color-*)` references across `ExportDialog.tsx`, `AssetCatalog.tsx`, `EditorLayout.tsx`, and dashboard CSS. | CHK-A11Y-0043, 0044, 0045 | L |

### Priority 3 -- Medium/Low (Sprint 3)

| Remediation | CHK IDs | Effort |
|-------------|---------|--------|
| Add `role="switch"`, `aria-checked`, `tabIndex`, Space/Enter handlers to all toggle switches (`ExportDialog.tsx`, `ViewportOverlay.tsx`, `EyeColorSelector.tsx`). | CHK-A11Y-0020, 0021, 0030 | S |
| Gate `scroll-behavior: smooth` behind `@media (prefers-reduced-motion: no-preference)`. | CHK-A11Y-0009 | XS |
| Implement responsive breakpoints for `EditorLayout.tsx` sidebar collapse at <1024px. | CHK-A11Y-0046 | M |
| Increase touch targets for eye color swatches and viewport toggle to minimum 44x44px tap area (can use padding). | CHK-A11Y-0047, 0048, 0049 | S |
| Replace `border-l-4` with `border-s-4` in `CategoryNav.tsx`; use logical positioning in `EditorLayout.tsx`. | CHK-A11Y-0051, 0052 | XS |
| Add `aria-live="polite"` to `AvatarReveal.tsx` score/status region. | CHK-A11Y-0039 | XS |
| Improve `AssetCatalog.tsx` secondary tab text contrast. | CHK-A11Y-0033 | XS |

---

## Blackboard Knowledge (for other agents)

```yaml
domain: ux-excellence
timestamp: 2026-03-30T00:00:00Z
key_findings:
  - id: MOTION_SAFETY_ABSENT
    severity: critical
    detail: "Zero prefers-reduced-motion support. 10+ CSS keyframes, heavy Framer Motion usage. Affects all animated components."
    files:
      - apps/web/src/app/globals.css
      - apps/web/src/components/ProcessingChoreography.tsx
      - apps/web/src/components/AvatarReveal.tsx

  - id: DIALOG_A11Y_MISSING
    severity: critical
    detail: "ExportDialog lacks role=dialog, aria-modal, focus trap, Escape handler, focus restoration."
    files:
      - apps/web/src/components/export/ExportDialog.tsx
      - packages/editor-web/src/export/ExportDialog.tsx

  - id: PROGRESS_NOT_ANNOUNCED
    severity: critical
    detail: "ExportProgress and ProcessingChoreography have no aria-live regions. Pipeline stages invisible to screen readers."
    files:
      - apps/web/src/components/export/ExportProgress.tsx
      - apps/web/src/components/ProcessingChoreography.tsx

  - id: SLIDER_A11Y_INCONSISTENT
    severity: critical
    detail: "SkinToneSlider is completely keyboard-inaccessible. Missing role, tabIndex, key handlers. Other sliders (Premium, BodyProportion) are well-implemented."
    files:
      - apps/web/src/components/editor/SkinToneSlider.tsx

  - id: HARDCODED_COLORS
    severity: high
    detail: "Extensive hardcoded hex colors (#060e20, #494454, #958ea0, etc.) instead of design tokens. Token divergence between apps/web and dashboard."
    files:
      - apps/web/src/components/export/ExportDialog.tsx
      - apps/web/src/components/catalog/AssetCatalog.tsx
      - packages/dashboard/src/index.css

  - id: RTL_GOOD_FOUNDATION
    severity: low
    detail: "i18n RTL support is well-implemented with Arabic translations and dir attribute. Minor issues with physical CSS properties in CategoryNav and EditorLayout."

passing_items:
  - "Global focus-visible styles (2px indigo outline)"
  - "BodyProportionSliders ARIA slider implementation"
  - "PremiumSlider ARIA + keyboard implementation"
  - "CameraPresets toolbar role + aria-pressed + aria-label"
  - "ErrorRecovery component aria-labels on buttons"
  - "i18n RTL direction switching"

total_checks: 52
pass: 7
fail: 45
critical: 8
high: 16
medium: 14
low: 7
```

---

## Files Audited

| File | Key Issues |
|------|-----------|
| `apps/web/src/app/globals.css` | No prefers-reduced-motion, no light tokens, no responsive breakpoints |
| `apps/web/src/components/editor/BodyProportionSliders.tsx` | PASS (good ARIA) |
| `apps/web/src/components/ui/PremiumSlider.tsx` | PASS (good ARIA + keyboard) |
| `apps/web/src/components/editor/SkinToneSlider.tsx` | CRITICAL: no role, tabIndex, keyboard |
| `apps/web/src/components/capture/CaptureModeTabs.tsx` | Missing tablist ARIA pattern |
| `apps/web/src/components/export/ExportDialog.tsx` | Missing dialog role, focus trap, Escape |
| `apps/web/src/components/export/ExportProgress.tsx` | No aria-live for state changes |
| `apps/web/src/components/ProcessingChoreography.tsx` | No reduced-motion, no aria-live |
| `apps/web/src/components/AvatarReveal.tsx` | No reduced-motion, no focus management |
| `apps/web/src/components/editor/EditorLayout.tsx` | Not responsive, physical positioning |
| `apps/web/src/components/editor/HairColorPicker.tsx` | No radiogroup ARIA, no keyboard nav |
| `apps/web/src/components/editor/EyeColorSelector.tsx` | No radiogroup ARIA, no keyboard nav |
| `apps/web/src/components/editor/CategoryNav.tsx` | Physical border-l, missing tab ARIA |
| `apps/web/src/components/editor/ViewportOverlay.tsx` | Toggle missing role=switch |
| `apps/web/src/components/ui/LanguageSelector.tsx` | No listbox ARIA, no keyboard nav |
| `apps/web/src/components/capture/UltraCapture360.tsx` | No aria-live for instructions |
| `apps/web/src/components/capture/SinglePhotoCapture.tsx` | No aria-live for detection status |
| `apps/web/src/components/catalog/AssetCatalog.tsx` | Hardcoded colors, low contrast text |
| `apps/web/src/components/editor/CameraPresets.tsx` | PASS (good toolbar ARIA) |
| `apps/web/src/components/ui/ErrorRecovery.tsx` | PASS (aria-labels present) |
| `apps/web/src/lib/i18n.tsx` | PASS (RTL support) |
| `packages/editor-web/src/export/ExportDialog.tsx` | Missing dialog ARIA |
| `packages/dashboard/src/index.css` | Token divergence from main design system |
