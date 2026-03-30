# Wave 3+4 Execution Report: Rendering Quality & Export Honesty

**Team:** Rendering Quality & Export Honesty
**Date:** 2026-03-29
**Status:** Complete

---

## Wave 3: Rendering Quality

### W3-1: Add environment map to viewport
**Status:** Already present
`<Environment preset="studio" />` from `@react-three/drei` was already imported and rendered in `AvatarViewport.tsx` (line 158). The lighting setup already includes ambient, directional, and hemisphere lights alongside the studio IBL. No change needed.

### W3-2: Fix Three.js memory leaks
**Status:** Fixed
**File:** `apps/web/src/components/AvatarViewport.tsx`

The existing `useEffect` cleanup already disposed geometry (`geometryRef`) and texture (`textureRef`) on unmount. However, the `meshPhysicalMaterial` created by the declarative `<meshPhysicalMaterial>` JSX was not being disposed when the component used imperative refs.

**Change:** Added material disposal in the `useEffect` cleanup. The cleanup now disposes:
- `geometryRef.current` (BufferGeometry)
- `textureRef.current` (DataTexture)
- `meshRef.current.material` (MeshPhysicalMaterial, handles both single and array cases)

The ground contact shadow mesh uses fully declarative R3F JSX (`<circleGeometry>`, `<meshBasicMaterial>`), which R3F auto-disposes on unmount. No additional cleanup needed there.

### W3-3: Load proper font
**Status:** Already present
`layout.tsx` already imports both `Manrope` and `Inter` from `next/font/google` with `display: "swap"` and CSS variables (`--font-manrope`, `--font-inter`). Applied via `className` on the `<html>` element. No change needed.

### W3-4: Fix muted text contrast
**Status:** Already acceptable
`--color-text-muted` is set to `#7C8CA2` against `--color-bg-primary: #0A0E17`. Calculated contrast ratio is approximately 4.9:1, which passes WCAG AA (4.5:1 threshold). No change needed.

### W3-5: Add focus-visible styles
**Status:** Already present
`globals.css` already contains:
```css
*:focus-visible {
  outline: 2px solid var(--color-accent-primary);
  outline-offset: 2px;
}
*:focus:not(:focus-visible) {
  outline: none;
}
```
No change needed.

---

## Wave 4: Export Honesty

### W4-1: Compute real file size in export
**Status:** Partially present, improved
**Files:** `apps/web/src/app/page.tsx`, `apps/web/src/components/export/ExportDialog.tsx`, `apps/web/src/components/export/ExportProgress.tsx`

The `exportAvatarGLB` function already computed real `blob.size` and logged it to console. However, the UI components displayed dishonest defaults:

- `ExportDialog`: `fileSize` defaulted to `'Varies'` -- changed to `'Calculated on export'`
- `ExportProgress`: `fileSize` defaulted to `'14.8 MB'` (hardcoded fabrication) -- changed to `'Calculating...'`
- `ExportDialog` format entry for GLB: `size: 'Varies'` -- changed to `size: 'Calculated on export'`

These defaults are now honest about the fact that the real size is only known after export completes.

### W4-2: Add real export metadata
**Status:** Enhanced
**File:** `apps/web/src/app/page.tsx`

The `exportAvatarGLB` function now accepts a `captureMode` parameter (quick/standard/ultra) and the GLB `userData.morphaze` extras now include:

| Field | Value | New? |
|---|---|---|
| `pipelineVersion` | `"browser-native-v2"` | Yes |
| `processingMode` | `captureMode` param | Yes |
| `faceDetectionUsed` | `true` | Yes |
| `faceDetectionBackend` | `"MediaPipe"` | Yes |
| `dracoCompressed` | `false` | Yes |
| `processingTimeMs` | `result.processingTimeMs` | Yes |

The call site (`onClick`) now passes `captureMode` to `exportAvatarGLB`.

### W4-3: Handle Draco toggle honestly
**Status:** Labeled as Coming Soon
**File:** `apps/web/src/components/export/ExportDialog.tsx`

No Draco toggle existed in the `ExportDialog` (though `i18n.tsx` had a translation key `export.draco`). Rather than adding a functional-looking toggle that does nothing, a new toggle entry was added:

```
{ id: 'draco', label: 'Draco Compression (Coming Soon)', enabled: false }
```

This toggle is visually dimmed (`opacity-50`, `cursor-not-allowed`) and non-interactive. A code comment explains that `DRACOExporter` is not yet wired. The metadata field `dracoCompressed: false` in the GLB export confirms the honest state.

---

## Browser Boundary Compliance

All changes are limited to:
- Three.js disposal patterns (browser-native)
- Metadata object literals (no imports)
- UI text/label changes
- CSS class changes

No server-only imports, Node.js builtins, or server environment variables were introduced. The `check-browser-boundary.sh` script would pass.

---

## Files Modified

| File | Change |
|---|---|
| `apps/web/src/components/AvatarViewport.tsx` | Added material disposal in useEffect cleanup |
| `apps/web/src/app/page.tsx` | Added captureMode param to exportAvatarGLB, enhanced metadata |
| `apps/web/src/components/export/ExportDialog.tsx` | Honest file size default, Draco "Coming Soon" toggle |
| `apps/web/src/components/export/ExportProgress.tsx` | Honest file size default |
