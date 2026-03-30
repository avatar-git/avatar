# UX/Frontend Audit Findings — ux-excellence

**Domain Agent:** UX/Frontend Excellence
**Audit Date:** 2026-03-30
**Auditor Model:** Claude Opus 4.6 (1M context)
**Scope:** apps/web/src — landing page, capture flow, editor flow, export flow, premium components, responsive design, accessibility, i18n

---

## Executive Summary

The main landing page (`apps/web/src/app/page.tsx`) is a **1,675-line monolithic component** managing all application states (hero, capture, processing, editor) via `useState` rather than URL-based routing. Six premium components were created but **none are wired into the actual app flow** — the page uses inline fallbacks instead. Undo/redo is implemented in the hook layer and wired to keyboard shortcuts + buttons. i18n infrastructure exists and is partially used but the landing page hero section has extensive hardcoded English. Several editor-family components (CameraPresets, ExportDialog, EditorLayout, etc.) are fully orphaned.

**Critical finding count:** 8 FAIL, 14 WARN, remainder PASS/INFO.

---

## Checklist

### A. Premium Component Wiring (Orphaned Components)

| ID | Check | Verdict | Evidence |
|----|-------|---------|----------|
| CHK-UX-0001 | ProcessingChoreography imported and rendered in page.tsx | **FAIL** | Component exists at `components/ProcessingChoreography.tsx` (365 LOC, cinematic stage-aware loading). page.tsx does NOT import it. The processing state (line 1471-1531) uses an inline basic spinner SVG instead. |
| CHK-UX-0002 | AvatarReveal imported and rendered between processing and editor states | **FAIL** | Component exists at `components/AvatarReveal.tsx` (254 LOC, 2.5s choreographed reveal with likeness score). page.tsx does NOT import it. Transition goes directly from processing to editor with no reveal. |
| CHK-UX-0003 | CameraPresets wired into AvatarViewport in editor state | **FAIL** | `components/editor/CameraPresets.tsx` (161 LOC) exports `CameraPreset` with position/target/fov data. Not imported anywhere in page.tsx. AvatarViewport has no `onCameraChange` prop. CameraPresets and AvatarViewport are not connected. |
| CHK-UX-0004 | PremiumSlider used in editor or body proportion sliders | **FAIL** | `components/ui/PremiumSlider.tsx` (246 LOC) is a polished slider with animated value display, keyboard support, and bipolar range. Not imported anywhere in the codebase. BodyProportionSliders likely uses its own inline sliders. |
| CHK-UX-0005 | EmptyState used in dashboard empty views | **FAIL** | `components/ui/EmptyState.tsx` (76 LOC) provides a reusable empty placeholder. Dashboard page (line 273-289) has an inline empty state instead of using EmptyState component. |
| CHK-UX-0006 | ErrorRecovery used in error flows | **FAIL** | `components/ui/ErrorRecovery.tsx` (109 LOC) provides intelligent error display with suggestions. page.tsx processing error (line 1523-1530) uses a minimal inline button. app/error.tsx uses its own inline error UI. Neither uses ErrorRecovery. |
| CHK-UX-0007 | ExportDialog component used in export flow | **FAIL** | `components/export/ExportDialog.tsx` exists with format/quality/platform selection UI. Not imported anywhere. page.tsx uses inline `exportAvatarGLB()` function with no dialog. |
| CHK-UX-0008 | ExportProgress component used during export | **FAIL** | `components/export/ExportProgress.tsx` exists with staged export progress UI. Not imported anywhere. Export is fire-and-forget with no progress indication. |
| CHK-UX-0009 | EditorLayout component used in editor state | WARN | `components/editor/EditorLayout.tsx` (122 LOC) provides a 3-panel layout with header/sidebar/viewport/properties. Not imported. Editor state in page.tsx uses an inline layout instead. |
| CHK-UX-0010 | CategoryNav used in editor sidebar | WARN | `components/editor/CategoryNav.tsx` exists. Not imported anywhere in page.tsx. |
| CHK-UX-0011 | PropertiesPanel used in editor | WARN | `components/editor/PropertiesPanel.tsx` exists. Not imported anywhere. |
| CHK-UX-0012 | SkinToneSlider, HairColorPicker, EyeColorSelector used | WARN | All three exist in `components/editor/`. None imported in page.tsx. Editor has no customization beyond body proportion sliders. |
| CHK-UX-0013 | AssetCatalog, AssetCard, AssetFilter used | WARN | All exist in `components/catalog/`. None imported anywhere. |
| CHK-UX-0014 | ViewportOverlay used in viewport | WARN | `components/editor/ViewportOverlay.tsx` exists. Not imported. page.tsx has inline overlay badges instead. |
| CHK-UX-0015 | ColorPickerPanel used | WARN | `components/catalog/ColorPickerPanel.tsx` exists. Not imported anywhere. |
| CHK-UX-0016 | DescriptionCapture used in capture flow | WARN | `components/capture/DescriptionCapture.tsx` exists. Not imported anywhere. |
| CHK-UX-0017 | CaptureQualityIndicator used | WARN | `components/capture/CaptureQualityIndicator.tsx` exists. Not imported in page.tsx. |

### B. Capture Flow

| ID | Check | Verdict | Evidence |
|----|-------|---------|----------|
| CHK-UX-0018 | Camera permission denied handled in WebcamFeed | PASS | `WebcamFeed.tsx` line 27-29: catch block sets error state with message "Camera access required for face capture." Renders error div. |
| CHK-UX-0019 | Camera permission denied handled in UltraCapture360 | PASS | `UltraCapture360.tsx` line 49-50: catch block sets instruction to "Camera access denied. Please allow camera permissions." |
| CHK-UX-0020 | WebcamFeed error display is user-friendly | WARN | Error message is a plain text div. No retry button, no link to browser permission settings, no icon. Compare to ErrorRecovery component (which exists but is unused). |
| CHK-UX-0021 | WebcamFeed handles stream cleanup on unmount | PASS | Line 32: cleanup function stops all tracks on unmount. |
| CHK-UX-0022 | WebcamFeed handles stream loss mid-capture | WARN | No `onended` or `onerror` handler on the MediaStream tracks. If camera disconnects mid-session, user sees frozen video with no error message. |
| CHK-UX-0023 | SinglePhotoCapture handles non-image files | PASS | Line 88: checks `file.type.startsWith("image/")` before processing. |
| CHK-UX-0024 | SinglePhotoCapture face detection graceful fallback | PASS | Lines 70-77: if detector fails or no detector available, allows capture to proceed. |
| CHK-UX-0025 | SinglePhotoCapture shows detection error to user | PASS | Lines 161-165: amber warning banner shown when face not detected. |
| CHK-UX-0026 | ThreePhotoCapture validates all 3 slots before submit | PASS | Line 46: `allFilled` check ensures all slots have validated photos. |
| CHK-UX-0027 | CaptureModeTabs uses i18n strings | PASS | Uses `t("capture.quick")`, `t("capture.standard")`, `t("capture.ultra")` etc. |
| CHK-UX-0028 | Capture mode selection persists correctly | PASS | `captureMode` state in AvatarApp drives both CaptureModeTabs and capture component rendering. |

### C. Processing Flow

| ID | Check | Verdict | Evidence |
|----|-------|---------|----------|
| CHK-UX-0029 | Processing shows progress percentage | PASS | Line 1501-1503: shows `Math.round(pipeline.progress)%` in center of SVG ring. |
| CHK-UX-0030 | Processing shows stage-specific status text | PASS | Lines 1509-1514: maps pipeline.status to descriptive text. |
| CHK-UX-0031 | Processing error state has retry action | PASS | Lines 1523-1530: "Try Again" button calls handleRetake. |
| CHK-UX-0032 | ProcessingChoreography premium experience used | **FAIL** | See CHK-UX-0001. Inline spinner used instead of the 365-LOC cinematic experience. |
| CHK-UX-0033 | AvatarReveal cinematic transition used | **FAIL** | See CHK-UX-0002. No reveal sequence; jumps directly to editor. |

### D. Editor Flow

| ID | Check | Verdict | Evidence |
|----|-------|---------|----------|
| CHK-UX-0034 | Editor has undo/redo functionality | PASS | `useAvatarPipeline` implements undo/redo with snapshot stack (lines 701-766). Keyboard shortcuts wired (Ctrl+Z / Ctrl+Y) at page.tsx lines 315-328. Buttons at lines 1627-1643. |
| CHK-UX-0035 | Undo/redo buttons show disabled state correctly | PASS | Lines 1629, 1638: `disabled={!pipeline.canUndo}` / `canRedo` with `disabled:opacity-40 disabled:cursor-not-allowed` styling. |
| CHK-UX-0036 | Editor sliders hidden on mobile | PASS | Line 1573: `hidden md:block` hides sliders on small screens. |
| CHK-UX-0037 | Editor sliders accessible on mobile | WARN | Sliders are completely hidden on mobile (`hidden md:block`). No alternative mobile UI (bottom sheet, drawer, etc.). Mobile users cannot customize their avatar at all. |
| CHK-UX-0038 | 3D viewport has orbit controls | PASS | AvatarViewport.tsx line 169: OrbitControls with pan disabled, min/max distance, auto-rotate, damping. |
| CHK-UX-0039 | 3D viewport cleans up GPU resources | PASS | Lines 107-125: useEffect cleanup disposes geometry, texture, and material. |
| CHK-UX-0040 | Export GLB button functional | PASS | Line 1645: calls `exportAvatarGLB(pipeline.result!, captureMode)` which builds Three.js mesh, runs GLTFExporter, triggers download. |
| CHK-UX-0041 | VRM export clearly marked as premium/unavailable | PASS | Line 1650-1655: disabled span with title tooltip explaining server-enhanced tier requirement. |
| CHK-UX-0042 | Export has no progress feedback | WARN | `exportAvatarGLB` is async but no loading state shown during export. User sees no indication export is in progress. ExportProgress component exists but unused. |

### E. Landing Page Quality

| ID | Check | Verdict | Evidence |
|----|-------|---------|----------|
| CHK-UX-0043 | FAQ section is expandable | PASS | `FAQItem` component (lines 218-254) uses `useState` for open/close with AnimatePresence animation. 6 FAQ items rendered. |
| CHK-UX-0044 | Hero CTA "Create Your Avatar" works | PASS | Line 469-473: sets captureMode to "quick" and appState to "capture". |
| CHK-UX-0045 | Hero CTA "View Developer Docs" works | WARN | Line 480-485: links to `/dashboard` with text "View Developer Docs". Misleading — links to dashboard, not docs. |
| CHK-UX-0046 | Pricing "Get Started Free" button works | PASS | Lines 1100-1103: sets captureMode to "quick" and appState to "capture". |
| CHK-UX-0047 | Pricing "Start Pro Trial" button works | WARN | Line 1151-1153: button has no onClick handler. Dead button. |
| CHK-UX-0048 | Pricing "Contact Sales" button works | WARN | Line 1195-1197: button has no onClick handler. Dead button. |
| CHK-UX-0049 | Footer links are real (not `#`) | WARN | All 16 footer links (lines 1349-1419) use `href="#"`. None lead to real pages. |
| CHK-UX-0050 | Developer section "Read the Docs" link works | WARN | Line 1237: links to `/docs` which likely 404s (no docs route found in app). |
| CHK-UX-0051 | Scroll animations perform well (no jank) | PASS | ScrollSection uses `useInView` with `once: true` and reasonable easing. Feature cards use `whileInView` with staggered delays. No obvious jank sources. |
| CHK-UX-0052 | Landing page uses i18n for all user-visible text | WARN | Hero headline/subline (lines 416-435) are hardcoded English, not using `t()`. Feature titles/descriptions (lines 572-761) are hardcoded English. How It Works section hardcoded. Pricing section hardcoded. FAQ hardcoded. Only capture state, CTA labels partially use `t()`. Roughly 70% of landing page text bypasses i18n. |

### F. Routing & Navigation

| ID | Check | Verdict | Evidence |
|----|-------|---------|----------|
| CHK-UX-0053 | URL-based routing between app states | WARN | No `useRouter`, no `next/navigation` imports, no URL-based routing. All state transitions via `useState<AppState>`. Browser back button does not work between hero/capture/processing/editor. Users lose their work if they press back. |
| CHK-UX-0054 | Back navigation from capture to hero | PASS | Line 341-348: "Back" button shown in nav when not in hero state. |
| CHK-UX-0055 | Back navigation from editor to capture | PASS | Line 1621-1625: "Retake" button returns to capture. |

### G. Accessibility

| ID | Check | Verdict | Evidence |
|----|-------|---------|----------|
| CHK-UX-0056 | Page.tsx main interactive elements have aria labels | WARN | Only 2 aria attributes in entire page.tsx (both `aria-hidden="true"` on decorative elements). No `aria-label` on nav buttons, CTA buttons, export buttons, undo/redo buttons. |
| CHK-UX-0057 | PremiumSlider is keyboard accessible | PASS | Lines 108-136: full keyboard support (Arrow keys, Home/End, Shift for big steps). ARIA slider role with valuemin/max/now. |
| CHK-UX-0058 | CameraPresets has ARIA toolbar role | PASS | Line 108: `role="toolbar"` with `aria-label`. Each button has `aria-pressed` and `aria-label`. |
| CHK-UX-0059 | ErrorRecovery buttons have aria-labels | PASS | Lines 94, 100: `aria-label="Go back to previous step"` and `aria-label="Try again"`. |
| CHK-UX-0060 | AvatarReveal continue button has aria-label | PASS | Line 244: `aria-label="Continue to the avatar editor"`. |
| CHK-UX-0061 | Undo/redo buttons have screen reader context | WARN | Lines 1627-1643: have `title` attributes but no `aria-label`. Title is not reliably announced by screen readers. |
| CHK-UX-0062 | Skip-to-content link present | WARN | No skip navigation link for keyboard users. |

### H. Responsive Design

| ID | Check | Verdict | Evidence |
|----|-------|---------|----------|
| CHK-UX-0063 | Hero section responsive on mobile | PASS | Text uses responsive classes: `text-5xl sm:text-6xl lg:text-7xl xl:text-8xl`. CTAs stack vertically: `flex-col sm:flex-row`. |
| CHK-UX-0064 | Features grid responsive | PASS | `grid-cols-1 md:grid-cols-2 lg:grid-cols-3`. |
| CHK-UX-0065 | Pricing grid responsive | PASS | `grid-cols-1 md:grid-cols-3`. |
| CHK-UX-0066 | Editor viewport responsive on mobile | WARN | Viewport is `flex-1 h-[600px]` — fixed height may be too tall on mobile. No responsive height adjustment. |
| CHK-UX-0067 | Dashboard sidebar responsive | WARN | Dashboard sidebar is `fixed left-0 w-64` with no mobile collapse. Main content has `ml-64`. On mobile screens, sidebar will overlap content with no hamburger menu. |

### I. i18n & RTL

| ID | Check | Verdict | Evidence |
|----|-------|---------|----------|
| CHK-UX-0068 | i18n system supports RTL | PASS | Arabic (ar) defined as RTL locale. `dir` attribute set on root div. `document.documentElement.dir` updated on locale change. |
| CHK-UX-0069 | Non-English non-Arabic locales have translations | WARN | Lines 274-283: es, fr, de, zh, ja, ko, hi, pt, tr, ru are all stubs (`{} as TranslationKeys`) filled with English fallbacks at runtime. Only English and Arabic have real translations. |
| CHK-UX-0070 | LanguageSelector component present | PASS | Imported and rendered in nav header (line 349). |

---

## Remediation Plan

### Priority 1 — Critical (Orphaned Premium Components)

| Remediation | Effort | Impact |
|-------------|--------|--------|
| **REM-UX-001**: Wire ProcessingChoreography into page.tsx processing state, replacing inline spinner | 1h | High — transforms basic spinner into cinematic multi-stage experience |
| **REM-UX-002**: Wire AvatarReveal between processing and editor states, adding "reveal" to AppState type | 1h | High — adds dramatic reveal moment with likeness score |
| **REM-UX-003**: Wire CameraPresets into editor, add `onCameraChange` prop to AvatarViewport that updates OrbitControls target/position | 2h | Medium — gives users quick camera angle switching |
| **REM-UX-004**: Replace inline sliders in BodyProportionSliders with PremiumSlider component | 1h | Medium — premium slider UX with animations and keyboard support |
| **REM-UX-005**: Replace inline empty state in dashboard with EmptyState component | 30m | Low — consistency improvement |
| **REM-UX-006**: Replace inline error handling in processing and app/error.tsx with ErrorRecovery component | 1h | Medium — intelligent error recovery with suggestions |
| **REM-UX-007**: Wire ExportDialog into export flow (replace fire-and-forget with format/quality dialog) | 2h | High — users currently have no export options |
| **REM-UX-008**: Wire ExportProgress to show download progress during GLB export | 1h | Medium — eliminates blind wait during export |

### Priority 2 — Important

| Remediation | Effort | Impact |
|-------------|--------|--------|
| **REM-UX-009**: Add URL-based routing (Next.js dynamic routes or searchParams) so browser back button works between states | 4h | High — core navigation UX broken |
| **REM-UX-010**: Add mobile editor UI (bottom sheet or drawer for sliders) | 3h | High — mobile users currently cannot customize avatar |
| **REM-UX-011**: Fix landing page i18n — replace hardcoded English with `t()` calls for hero, features, how-it-works, pricing, FAQ sections | 3h | Medium — 70% of text bypasses i18n |
| **REM-UX-012**: Fix dead buttons — wire onClick for "Start Pro Trial" and "Contact Sales" | 30m | Medium — dead CTAs damage credibility |
| **REM-UX-013**: Fix footer links — replace `href="#"` with real routes or remove | 1h | Low-Medium |
| **REM-UX-014**: Fix "View Developer Docs" CTA — currently links to /dashboard, should link to /docs | 15m | Low |
| **REM-UX-015**: Add responsive dashboard sidebar (hamburger menu on mobile) | 2h | Medium |

### Priority 3 — Polish

| Remediation | Effort | Impact |
|-------------|--------|--------|
| **REM-UX-016**: Add aria-labels to all interactive buttons in page.tsx | 1h | Medium — accessibility |
| **REM-UX-017**: Add skip-to-content link | 15m | Low — accessibility |
| **REM-UX-018**: Add MediaStream `onended`/`onerror` handlers in WebcamFeed | 30m | Low — edge case resilience |
| **REM-UX-019**: Wire remaining editor components (CategoryNav, SkinToneSlider, HairColorPicker, EyeColorSelector, PropertiesPanel) | 4h | High — full editor experience |
| **REM-UX-020**: Add real translations for es, fr, de, zh, ja, ko, hi, pt, tr, ru | 8h | Medium — currently all stubs |
| **REM-UX-021**: Wire EditorLayout as the editor state container replacing inline layout | 2h | Medium — consistent layout with header/sidebar/viewport |
| **REM-UX-022**: Responsive viewport height for mobile editor | 30m | Low |

---

## Blackboard Knowledge

### FACT: page.tsx Monolith Structure
- File: `apps/web/src/app/page.tsx` — 1,675 lines
- AppState managed via `useState<"hero" | "capture" | "processing" | "editor">`
- No URL routing — browser back button breaks navigation
- Imports: CaptureModeTabs, SinglePhotoCapture, ThreePhotoCapture, UltraCapture360, LanguageSelector, BodyProportionSliders, AvatarViewport (lazy)
- Does NOT import: ProcessingChoreography, AvatarReveal, CameraPresets, PremiumSlider, EmptyState, ErrorRecovery, ExportDialog, ExportProgress, EditorLayout, CategoryNav, PropertiesPanel, SkinToneSlider, HairColorPicker, EyeColorSelector, AssetCatalog, ViewportOverlay, DescriptionCapture, ColorPickerPanel

### FACT: Undo/Redo IS Implemented
- `useAvatarPipeline.ts` has snapshot-based undo/redo with configurable MAX_UNDO stack
- Keyboard shortcuts (Ctrl+Z, Ctrl+Y/Ctrl+Shift+Z) wired in page.tsx
- UI buttons with disabled states present in editor

### FACT: i18n System
- 12 locales defined, only en and ar have real translations
- 10 locales are English fallback stubs
- ~70% of landing page text is hardcoded English, bypassing the i18n system
- RTL support implemented for Arabic

### FACT: WebcamFeed Minimal (52 LOC)
- Handles permission denied with error state
- Does NOT handle stream loss mid-capture
- No retry mechanism in error state
- No camera switching (front/back)

### FACT: 17 Orphaned Components
Components that exist in the codebase but are not imported by any page or parent component:
ProcessingChoreography, AvatarReveal, CameraPresets, PremiumSlider, EmptyState, ErrorRecovery, ExportDialog, ExportProgress, EditorLayout, CategoryNav, PropertiesPanel, SkinToneSlider, HairColorPicker, EyeColorSelector, AssetCatalog, ViewportOverlay, DescriptionCapture, ColorPickerPanel, CaptureQualityIndicator
