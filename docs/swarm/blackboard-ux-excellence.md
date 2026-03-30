# Blackboard — UX Excellence Agent
**Posted:** 2026-03-30

## KEY FINDINGS FOR OTHER AGENTS

### For Architecture Agent
- `page.tsx` is 1,675 lines with all app state in a single `useState`. Needs decomposition into route-based pages or at minimum extracted state machine.
- 17 premium components are orphaned (created but never imported). This represents significant wasted implementation effort.
- No Next.js routing used — entire app is a single-page useState-driven SPA despite being in a Next.js App Router project.

### For ML/Pipeline Agent
- `useAvatarPipeline.ts` hook is the central pipeline coordinator. It has undo/redo via snapshot stacks. Shape updates go through `updateShape(index, value)`.
- FLAME assets loaded from `/models/flame/` CDN with IndexedDB caching and `/api/flame/` fallback.
- Pipeline status enum: idle | initializing | detecting-face | predicting-params | building-mesh | generating-texture | verifying-identity | complete | error.
- `ProcessingChoreography.tsx` was built to visualize these stages but is NOT wired in.

### For Testing Agent
- Undo/redo buttons have `data-testid="undo-btn"` and `data-testid="redo-btn"`.
- `exportAvatarGLB` function is a standalone async function (not a hook) — testable in isolation.
- WebcamFeed has no mock-friendly abstraction for `navigator.mediaDevices.getUserMedia`.

### For Security Agent
- Dashboard generates API keys client-side with `crypto.randomUUID()` — these are mock/demo values, not real secrets.
- i18n translations are bundled client-side (no dynamic loading), so all locale strings ship to every user.
- No CSP headers observed in layout or config.

### For Performance Agent
- AvatarViewport uses Three.js with proper GPU resource cleanup on unmount (geometry, texture, material disposal).
- Landing page has 8 Framer Motion particle animations running simultaneously in ProcessingChoreography (but this component is unused).
- All 6 landing page sections use scroll-triggered animations with `once: true` — good for performance.
- Lazy loading used for AvatarViewport (`lazy(() => import(...))`).

## COMPONENT DEPENDENCY MAP

```
page.tsx (1675 LOC)
  IMPORTS:
    - CaptureModeTabs        (capture/CaptureModeTabs.tsx)
    - SinglePhotoCapture     (capture/SinglePhotoCapture.tsx)
    - ThreePhotoCapture      (capture/ThreePhotoCapture.tsx)
    - UltraCapture360        (capture/UltraCapture360.tsx)
    - LanguageSelector       (ui/LanguageSelector.tsx)
    - BodyProportionSliders  (editor/BodyProportionSliders.tsx)
    - AvatarViewport         (AvatarViewport.tsx) [lazy]
    - useAvatarPipeline      (hooks/useAvatarPipeline.ts)
    - I18nProvider, useTranslation, useI18n (lib/i18n.tsx)

  ORPHANED (not imported by anything):
    - ProcessingChoreography (ProcessingChoreography.tsx)
    - AvatarReveal           (AvatarReveal.tsx)
    - CameraPresets          (editor/CameraPresets.tsx)
    - PremiumSlider          (ui/PremiumSlider.tsx)
    - EmptyState             (ui/EmptyState.tsx)
    - ErrorRecovery          (ui/ErrorRecovery.tsx)
    - ExportDialog           (export/ExportDialog.tsx)
    - ExportProgress         (export/ExportProgress.tsx)
    - EditorLayout           (editor/EditorLayout.tsx)
    - CategoryNav            (editor/CategoryNav.tsx)
    - PropertiesPanel        (editor/PropertiesPanel.tsx)
    - SkinToneSlider         (editor/SkinToneSlider.tsx)
    - HairColorPicker        (editor/HairColorPicker.tsx)
    - EyeColorSelector       (editor/EyeColorSelector.tsx)
    - ViewportOverlay        (editor/ViewportOverlay.tsx)
    - AssetCatalog           (catalog/AssetCatalog.tsx)
    - AssetCard              (catalog/AssetCard.tsx)
    - AssetFilter            (catalog/AssetFilter.tsx)
    - ColorPickerPanel       (catalog/ColorPickerPanel.tsx)
    - DescriptionCapture     (capture/DescriptionCapture.tsx)
    - CaptureQualityIndicator(capture/CaptureQualityIndicator.tsx)
```
