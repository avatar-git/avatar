# Performance & Mobile Audit Findings — viewport-anim

**Team:** Performance & Mobile Audit
**Slug:** viewport-anim
**Date:** 2026-03-30
**Prior claim:** 40% performance, 30% mobile
**Revised estimate:** ~45% performance, ~25% mobile

---

## Methodology

Full codebase sweep across: `packages/render/`, `packages/workers/`, `apps/web/src/`, `apps/web/public/`, `capacitor.config.ts`. Patterns searched: LOD, FPS monitoring, dynamic resolution, virtualization, memory dispose, responsive breakpoints, touch/gesture, safe-area insets, PWA completeness, worker architecture, GPU resource management, animation throttling, lazy loading, network-adaptive loading.

---

## CHK-PERF Checklist (40 items)

### A. Level of Detail (LOD) System

| ID | Check | Status | Evidence / Notes |
|----|-------|--------|-----------------|
| CHK-PERF-0001 | LOD system for mesh geometry (multi-resolution) | MISSING | No `THREE.LOD`, no distance-based geometry swap. Single-resolution FLAME mesh (~5023 verts) used everywhere. |
| CHK-PERF-0002 | LOD for Gaussian splat density | MISSING | `gaussian-avatar.ts` initializes one Gaussian per FLAME face with no adaptive culling or density reduction by distance. |
| CHK-PERF-0003 | LOD for texture resolution (mip chains / KTX2 levels) | PARTIAL | KTX2Loader is configured in `renderer.ts:145-159` for compressed textures, but no explicit mip-level selection based on viewport size or device tier. |
| CHK-PERF-0004 | LOD for shader complexity (material tier downgrade) | PARTIAL | Premium TSL shaders (skin/hair/eyes) load lazily with `.catch(() => {})` fallback to default material in `renderer.ts:229-248`. No intermediate quality tier. Binary full-premium or fallback-basic. |

### B. FPS Monitoring & Frame Budget

| ID | Check | Status | Evidence / Notes |
|----|-------|--------|-----------------|
| CHK-PERF-0005 | FPS counter / performance overlay | MISSING | No Stats.js, no custom FPS meter, no `performance.now()` delta tracking in any render loop. |
| CHK-PERF-0006 | Frame budget monitoring (16ms target) | MISSING | Render loops in `renderer.ts:367-379` and `avatar-editor/page.tsx:189-194` are bare `requestAnimationFrame` with no budget checks. |
| CHK-PERF-0007 | Adaptive quality based on FPS drops | MISSING | No code detects sustained low FPS to reduce quality. |
| CHK-PERF-0008 | Render loop pause on tab hidden (Page Visibility API) | MISSING | No `visibilitychange` listener. Render loops continue burning GPU when tab is backgrounded. |

### C. Dynamic Resolution Scaling

| ID | Check | Status | Evidence / Notes |
|----|-------|--------|-----------------|
| CHK-PERF-0009 | Pixel ratio capping | PARTIAL | `avatar-editor/page.tsx:161` caps at `Math.min(window.devicePixelRatio, 2)`. But `renderer.ts:127` uses raw `window.devicePixelRatio` uncapped -- inconsistent. |
| CHK-PERF-0010 | Dynamic resolution scaling based on GPU load | MISSING | No runtime resolution adjustment. Static pixel ratio set once at init. |
| CHK-PERF-0011 | Resolution scale for mobile vs. desktop | MISSING | Same pixel ratio logic for all devices. No device-tier detection. |

### D. Virtualization (List/Grid)

| ID | Check | Status | Evidence / Notes |
|----|-------|--------|-----------------|
| CHK-PERF-0012 | react-virtual / @tanstack/virtual-core for asset lists | MISSING | No virtualization library in dependencies or imports. `AssetCatalog.tsx`, `CategoryNav.tsx` render all items. |
| CHK-PERF-0013 | Viewport-based lazy rendering of UI panels | MISSING | Editor panels (`PropertiesPanel`, `CategoryNav`) always render full content regardless of visibility. |

### E. Memory & GPU Resource Management

| ID | Check | Status | Evidence / Notes |
|----|-------|--------|-----------------|
| CHK-PERF-0014 | Geometry dispose on avatar swap | PRESENT | `renderer.ts:204-213` and `renderer.ts:303-313` dispose geometry + materials + textures on avatar replacement. |
| CHK-PERF-0015 | Texture dispose on avatar swap | PRESENT | Material `.map?.dispose()` called before reassignment in both `loadGLB` and `loadAvatar`. |
| CHK-PERF-0016 | Renderer dispose on unmount | PRESENT | `renderer.ts:431-448` disposes renderer, loaders, controls, mesh. `avatar-editor/page.tsx:206-211` cleanup in useEffect return. |
| CHK-PERF-0017 | AvatarViewport geometry/texture cleanup | PRESENT | `AvatarViewport.tsx:51-53` disposes previous geometry; `AvatarViewport.tsx:83-85` disposes previous texture; unmount cleanup at lines 107-116. |
| CHK-PERF-0018 | Worker transferable buffers (zero-copy) | PRESENT | `mesh.worker.ts:96-103` and `ml.worker.ts:142-153` use `transfer` arrays for zero-copy ArrayBuffer transfer. |
| CHK-PERF-0019 | Draco/KTX2 loader disposal | PRESENT | `renderer.ts:443-444` calls `dracoLoader?.dispose()` and `ktx2Loader?.dispose()`. |
| CHK-PERF-0020 | Worker termination on pipeline teardown | MISSING | No `worker.terminate()` calls found. Workers may persist after pipeline is done, leaking threads + memory. |
| CHK-PERF-0021 | ObjectURL / Blob revocation after use | MISSING | `exportAvatarGLB` in `page.tsx` creates Blobs/DataURLs via FileReader but never revokes them. |
| CHK-PERF-0022 | Canvas element cleanup (off-screen canvases in texture.worker) | MISSING | `renderer.ts:344-349` creates `document.createElement("canvas")` for texture baking but never removes it from memory. |

### F. Web Workers Architecture

| ID | Check | Status | Evidence / Notes |
|----|-------|--------|-----------------|
| CHK-PERF-0023 | ML inference off main thread | PRESENT | `ml.worker.ts` runs ONNX inference in dedicated worker. |
| CHK-PERF-0024 | Mesh construction off main thread | PRESENT | `mesh.worker.ts` runs FLAME forward pass in dedicated worker. |
| CHK-PERF-0025 | Texture processing off main thread | PRESENT | `texture.worker.ts` handles inpainting, compositing, blur in worker. |
| CHK-PERF-0026 | Decryption off main thread | PRESENT | `decrypt-worker.ts` exists for encrypted asset decryption. |
| CHK-PERF-0027 | SharedArrayBuffer for worker communication | PARTIAL | COOP/COEP headers set in `next.config.ts:27-35` enabling SharedArrayBuffer, but no code actually uses SharedArrayBuffer/Atomics for inter-worker comms. |
| CHK-PERF-0028 | OffscreenCanvas for worker-side rendering | MISSING | No OffscreenCanvas usage. All rendering on main thread. `OffscreenCanvas` found only in ML adapter files for image preprocessing, not for rendering. |

### G. Animation & Render Performance

| ID | Check | Status | Evidence / Notes |
|----|-------|--------|-----------------|
| CHK-PERF-0029 | Animation mixer update in render loop | PRESENT | `renderer.ts:371` updates mixer each frame. |
| CHK-PERF-0030 | OrbitControls damping (smooth interaction) | PRESENT | Damping enabled with factor 0.05 in `renderer.ts:179` and `AvatarViewport.tsx:167`. |
| CHK-PERF-0031 | Post-processing single-pass optimization | PRESENT | `composite.ts` implements single-pass 4-effect pipeline (bloom+contrast+LUT+vignette) avoiding multiple render target switches. |
| CHK-PERF-0032 | Throttling of morph target updates | MISSING | `updateMorphTargets` in `renderer.ts:405-417` applies every call with no throttle. 52 blendshapes updated per invocation. |
| CHK-PERF-0033 | `prefers-reduced-motion` respect | MISSING | No `matchMedia('(prefers-reduced-motion: reduce)')` check anywhere. All CSS animations and Three.js animations play unconditionally. |

### H. PWA & Offline

| ID | Check | Status | Evidence / Notes |
|----|-------|--------|-----------------|
| CHK-PERF-0034 | Service worker with cache strategies | PRESENT | `sw.js` implements cache-first (models), network-first (API), stale-while-revalidate (static) strategies. |
| CHK-PERF-0035 | Web app manifest with icons | PRESENT | `manifest.json` has 192px + 512px icons, standalone display, proper theme colors. |
| CHK-PERF-0036 | SW precaching of critical assets | PARTIAL | Only `"/"` and `"/embed/avatar-editor"` precached. ONNX models (~45MB) not precached -- fetched on demand. Good for first-load but no background prefetch. |
| CHK-PERF-0037 | Manifest `screenshots` for install prompt | MISSING | `manifest.json` has empty `screenshots: []`. Required for enhanced install UI on Android. |
| CHK-PERF-0038 | Network-aware loading (navigator.connection) | MISSING | No use of `navigator.connection.effectiveType` or `saveData` to adjust model loading strategy. |

### I. Mobile & Responsive

| ID | Check | Status | Evidence / Notes |
|----|-------|--------|-----------------|
| CHK-PERF-0039 | Responsive breakpoints in editor layout | CRITICAL GAP | `EditorLayout.tsx` uses fixed `w-[280px]` left sidebar and `w-[320px]` right panel with `fixed` positioning. No responsive collapse. `hidden md:flex` only on nav links. On mobile, sidebars overlap the viewport entirely. |
| CHK-PERF-0040 | Touch event handling for 3D viewport | PRESENT | OrbitControls from Three.js handles touch natively (pinch-zoom, rotate). Enabled in both `renderer.ts` and `AvatarViewport.tsx`. |
| CHK-PERF-0041 | Safe area insets (notch/dynamic island) | MISSING | No `env(safe-area-inset-*)` usage. No `viewport-fit=cover` in viewport meta. Fixed headers and sidebars will be occluded by notch on iOS. |
| CHK-PERF-0042 | Viewport meta tag | PRESENT | `layout.tsx:39-44` sets `width: "device-width"`, `initialScale: 1`, `maximumScale: 1`. The `maximumScale: 1` prevents pinch-zoom on text -- accessibility concern but valid for 3D canvas. |
| CHK-PERF-0043 | Mobile-first CSS approach | MISSING | CSS in `globals.css` targets desktop first. No `@media` queries for mobile. Tailwind breakpoints used sparingly (only `md:` for nav hide in `EditorLayout`). |
| CHK-PERF-0044 | Capacitor native plugin usage | PARTIAL | `capacitor.config.ts` declares Camera, Haptics, Share, Filesystem, SplashScreen plugins but no code in `apps/web/src/` actually calls Capacitor APIs. Configuration-only, no integration. |
| CHK-PERF-0045 | Touch target sizes (48px minimum) | MISSING | Toggle buttons in `ViewportOverlay.tsx:48` are `w-8 h-4` (32x16px). Settings/help buttons in `EditorLayout.tsx:57-61` are 20x20 SVGs with no padding. Well below 48px WCAG minimum. |

### J. Code Splitting & Lazy Loading

| ID | Check | Status | Evidence / Notes |
|----|-------|--------|-----------------|
| CHK-PERF-0046 | Lazy loading of heavy components | PARTIAL | `AvatarViewport` is `lazy()` imported in `page.tsx:29`. But Three.js core is eagerly imported in `avatar-editor/page.tsx:5-7` (no code splitting). |
| CHK-PERF-0047 | Dynamic import of Three.js addons | PRESENT | Renderer dynamically imports WebGPU, loaders, controls, shaders, and post-processing passes. Good tree-shaking. |
| CHK-PERF-0048 | Suspense boundaries | PARTIAL | `page.tsx` wraps `AvatarViewport` in `Suspense` but no fallback loading state for the 3D canvas area. Other heavy components lack Suspense. |

---

## Summary of Findings

### Strengths (what is working)

1. **Worker architecture is solid** -- 3 dedicated workers (ML, mesh, texture) plus decrypt worker keep the main thread free for rendering.
2. **Transferable buffers** -- Zero-copy ArrayBuffer transfer between workers and main thread.
3. **GPU resource disposal** -- Consistent geometry/material/texture/loader dispose patterns in renderer.
4. **Compressed asset delivery** -- Draco (WASM) + KTX2 (BasisU) loaders configured for compressed GLB delivery.
5. **PWA foundations** -- Service worker with multi-strategy caching, manifest, offline model caching.
6. **Dynamic shader loading** -- Premium TSL shaders load lazily with graceful fallback.
7. **Single-pass post-processing** -- Composite pass avoids multi-RT overhead.
8. **Procedural idle animation** -- Zero-file-size blink/breathe/saccade from runtime math.

### Critical Gaps

1. **No LOD system** -- Single-resolution mesh for all devices/distances. FLAME mesh is small (5023 verts), but Gaussian splat count is unbounded with no culling.
2. **No FPS monitoring** -- No frame budget tracking, no adaptive quality, no performance telemetry.
3. **No dynamic resolution** -- Pixel ratio set once, never adjusted. Inconsistent capping (2x in embed, uncapped in main renderer).
4. **No list virtualization** -- Asset catalogs and panels render all items. Will degrade with marketplace content.
5. **Editor layout is not responsive** -- Fixed-width sidebars with `fixed` positioning will completely break on mobile screens under 960px.
6. **No safe-area-inset support** -- iOS notch/Dynamic Island will occlude UI elements.
7. **No Page Visibility pause** -- GPU burns cycles when tab is backgrounded.
8. **No `prefers-reduced-motion`** -- Accessibility violation. All animations play unconditionally.
9. **Touch targets too small** -- Multiple controls under 48px minimum.
10. **Worker lifecycle management** -- Workers never terminated after pipeline completion.

### Revised Scores

| Category | Prior Claim | Revised | Rationale |
|----------|------------|---------|-----------|
| Performance | 40% | 45% | Worker architecture, dispose patterns, and compressed assets are genuine. But zero runtime adaptivity (no LOD, no FPS tracking, no dynamic resolution). |
| Mobile | 30% | 25% | PWA manifest and SW exist, Capacitor config is present, viewport meta is set. But editor layout is desktop-only, no safe areas, no responsive design, undersized touch targets, no Capacitor API integration. |

### Priority Remediation (by impact)

1. **P0**: Add Page Visibility listener to pause render loop on hidden tab
2. **P0**: Make EditorLayout responsive -- collapse sidebars on mobile, add bottom sheet pattern
3. **P0**: Add safe-area-inset CSS (`env()`) for notched devices
4. **P1**: Implement FPS monitor with adaptive quality (reduce pixel ratio, disable post-FX)
5. **P1**: Cap pixel ratio to 2 consistently across all renderers
6. **P1**: Add `prefers-reduced-motion` media query to disable CSS animations + reduce Three.js animation speed
7. **P1**: Increase touch target sizes to minimum 48x48px
8. **P2**: Add worker termination in `useAvatarPipeline` cleanup
9. **P2**: Add list virtualization for asset catalog (when marketplace grows)
10. **P2**: Implement LOD for Gaussian splat culling by camera distance
