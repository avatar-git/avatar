# EXPORT + 3D_VIEWPORT Audit Findings -- ux-excellence

> **Date:** 2026-03-30 | **Agent:** EXPORT + 3D_VIEWPORT Domain Agent
> **Slug:** ux-excellence | **Branch:** main
> **Files Audited:** 12 source files across `apps/web/`, `packages/avatar/`, `packages/embed/`, `packages/editor-web/`

---

## Checklist

| ID | Area | Verdict | Summary |
|----|------|---------|---------|
| CHK-3D-0001 | Viewport | PASS | R3F Canvas initializes with correct camera (fov=30, near=0.01, far=10, pos=[0,0,0.45]) |
| CHK-3D-0002 | Viewport | PASS | Geometry built from flat Float32Array/Uint32Array with correct stride (position=3, uv=2, index=1) |
| CHK-3D-0003 | Viewport | PASS | Vertex normals computed from face indices via `computeVertexNormals()` |
| CHK-3D-0004 | Viewport | WARN | `meshPhysicalMaterial` uses clearcoat+sheen (realistic skin) but no subsurface scattering approximation; skin rendering is good-enough for web |
| CHK-3D-0005 | Viewport | PASS | DataTexture created with sRGB color space, flipY=true, RGBA format -- correct for photo-projected textures |
| CHK-3D-0006 | Viewport | PASS | Resource cleanup on unmount: geometry, texture, and material all disposed in useEffect return |
| CHK-3D-0007 | Viewport | WARN | Both `useFrame` idle rotation (0.1 rad/s) AND OrbitControls `autoRotate` (0.5 speed) are active simultaneously -- causes conflicting rotations; user drag will fight the useFrame rotation |
| CHK-3D-0008 | Viewport | PASS | OrbitControls: pan disabled, distance clamped [0.15, 1.0], damping enabled |
| CHK-3D-0009 | Viewport | FAIL | **No error boundary around R3F Canvas.** WebGL context loss, shader compilation failure, or GPU OOM will crash the entire page. Next.js `error.tsx` exists at app level but does not catch R3F-internal errors gracefully. |
| CHK-3D-0010 | Viewport | FAIL | **No WebGPU/WebGL detection or fallback messaging.** Comment says "WebGPU renderer with automatic WebGL 2.0 fallback" but Canvas uses default R3F WebGL renderer. No `gl` renderer type switch, no WebGPU adapter probing, no user-facing fallback message. The doc comment is a lie. |
| CHK-3D-0011 | Viewport | WARN | `castShadow` on mesh and directional light, but no shadow map configuration (size, type, bias). Default shadow map (512x512) may produce visible artifacts. |
| CHK-3D-0012 | Viewport | WARN | `receiveShadow` on ground plane but no shadow map type set on Canvas `gl` config. Shadows may not render depending on Three.js defaults. |
| CHK-3D-0013 | Viewport | PASS | Environment preset "studio" from Drei provides reasonable IBL for skin rendering |
| CHK-3D-0014 | Viewport | WARN | No loading/suspense state for Canvas. Heavy environment map download will show blank frame. Should use `<Suspense fallback={...}>` inside Canvas. |
| CHK-3D-0015 | Viewport | PASS | DoubleSide rendering on material prevents backface culling issues with FLAME mesh |
| CHK-3D-0016 | Export-GLB | PASS | `AvatarExporter` class correctly uses dynamic import for GLTFExporter to avoid bundle bloat |
| CHK-3D-0017 | Export-GLB | FAIL | **`AvatarExporter.exportGLB` ignores `includeMorphTargets` and `includeSkeleton` config flags.** The config is accepted and defaulted but never used -- GLTFExporter.parse is called on the raw scene with no filtering. The config options are decorative. |
| CHK-3D-0018 | Export-GLB | WARN | `AvatarExporter.downloadBlob` does not call `document.body.appendChild(a)` before `a.click()`. Some browsers (Safari) require the anchor to be in the DOM for download to trigger. The inline export in `page.tsx` does this correctly. |
| CHK-3D-0019 | Export-GLB | FAIL | **Inline `exportAvatarGLB` in page.tsx has contradictory metadata.** Line 35 comment says "Does NOT include: morph target geometry". Line 167 sets `morphTargetGeometryIncluded: true`. Line 87 creates epsilon morph deltas (1e-6) that are functionally zero. The GLB contains morph target geometry in name only -- all deltas are effectively zero except one vertex. This is misleading to downstream consumers. |
| CHK-3D-0020 | Export-GLB | WARN | Only 3 of 52 ARKit morph targets included as geometry in GLB export (jawOpen, eyeBlinkLeft, eyeBlinkRight). UI claims "52 ARKit Weights" but only weight metadata exists as JSON in extras -- no actual morph target geometry for the remaining 49 shapes. |
| CHK-3D-0021 | Export-GLB | PASS | Idle animation clip correctly structured with NumberKeyframeTrack for breathing (jaw) and blink (eyes), 4s duration, 30fps sampling |
| CHK-3D-0022 | Export-GLB | WARN | GLB texture hardcoded to 512x512 resolution. ExportDialog UI offers "Ultra 4K" and "Max 8K" quality levels but quality selection has zero effect on actual export -- no texture upscaling or resolution parameterization exists. |
| CHK-3D-0023 | Export-GLB | WARN | No Draco compression. `dracoCompressed: false` is set in metadata. For web delivery the uncompressed GLB could be 2-3x larger than necessary. |
| CHK-3D-0024 | Export-GLB | PASS | `MeshStandardMaterial` used for export (not `meshPhysicalMaterial` from viewport) -- better GLB compatibility across engines |
| CHK-3D-0025 | Export-VRM | WARN | `VRMExporter` class is fully implemented (631 LOC) with correct VRM 1.0 spec compliance (VRMC_vrm extension, humanoid bone mapping, expression mapping, GLB post-processing). However, **it is never called from any UI or API endpoint**. The ExportDialog marks VRM as "Coming Soon" and page.tsx shows "VRM (Premium)" as disabled. |
| CHK-3D-0026 | Export-VRM | PASS | Humanoid bone mapping covers all 55 VRM 1.0 bones (Mixamo naming convention). Required bone validation is present with console.warn for missing bones. |
| CHK-3D-0027 | Export-VRM | PASS | ARKit-to-VRM expression mapping is comprehensive: 18 presets + 52 custom expressions. Weight combining logic is reasonable. |
| CHK-3D-0028 | Export-VRM | WARN | `injectVRMExtension` correctly parses GLB binary format and injects extension JSON. However, it copies the binary chunk as raw bytes without re-validating bin chunk header (length+type). If the original GLB has trailing padding or multiple bin chunks, the copy may be malformed. |
| CHK-3D-0029 | Export-VRM | WARN | Spring bone extension is a stub: returns empty arrays for colliders, colliderGroups, and springs. Functionally a no-op but declared as a feature. |
| CHK-3D-0030 | Export-FBX | FAIL | **No FBX export implementation exists anywhere in the codebase.** No FBX serializer, no reference to fbx2gltf or any FBX SDK. Three.js does not include an FBX exporter. UI shows "FBX (Coming Soon)" in ExportDialog and "FBX (Game Engine)" in editor ExportDialog. The editor dialog lets users click FBX and trigger `onExport('fbx')` which will silently do nothing useful. |
| CHK-3D-0031 | Export-Format | FAIL | **ExportPanel (embed) allows clicking all three format buttons (GLB/VRM/FBX) with no guard.** The `onExport` callback receives format string but no handler validates it. VRM and FBX clicks will invoke the callback with unsupported format strings. |
| CHK-3D-0032 | glTF-Transform | FAIL | **@gltf-transform/core, /extensions, and /functions are listed as dependencies in both `packages/avatar/package.json` and `apps/web/package.json` but are NEVER imported or used in any source file.** Zero references in any `.ts`/.tsx` file. These are phantom dependencies adding ~500KB to install. |
| CHK-3D-0033 | Mesh-Topology | PASS | FLAME 2023 topology (5023 vertices, 9976 faces) is correctly documented in pipeline types and VRM exporter. `AvatarResult` types specify `Uint16Array` for faces (valid since 5023 < 65535). |
| CHK-3D-0034 | Mesh-Topology | PASS | Index conversion in AvatarViewport handles Uint16/Int32/Uint32 input correctly (converts to Uint32Array) |
| CHK-3D-0035 | Texture | WARN | TextureProjector defaults to 512x512. No path to generate higher resolutions. "Ultra 4K" and "Max 8K" quality options in ExportDialog UI are misleading -- max actual texture is 512x512. |
| CHK-3D-0036 | Texture | PASS | Mirror symmetry fill and skin tone gap filling documented and configured in TextureProjector |
| CHK-3D-0037 | Morph-Prune | PASS | `morph-target-pruner.ts` correctly prunes MetaHuman 669+ morphs down to ARKit 52. Handles multiple naming conventions (raw, Face_ prefixed, lowercase). Rebuilds dictionary and influences. |
| CHK-3D-0038 | R3F-Cleanup | PASS | Material disposal handles both single and array materials. Geometry and texture refs tracked via useRef for cleanup. |
| CHK-3D-0039 | R3F-Cleanup | WARN | Canvas `gl` config does not set `preserveDrawingBuffer: true`. Screenshot/thumbnail capture from the viewport will return blank images. |
| CHK-3D-0040 | Export-UX | FAIL | **Three separate export UI implementations exist with inconsistent feature claims.** (1) `apps/web/src/components/export/ExportDialog.tsx` -- glassmorphic, VRM/FBX "Coming Soon", quality/platform selectors. (2) `packages/editor-web/src/export/ExportDialog.tsx` -- minimal, all 3 formats clickable, no "Coming Soon" guard. (3) `packages/embed/src/components/ExportPanel.tsx` -- bare buttons, all 3 formats clickable. Only the web ExportDialog properly marks VRM/FBX as unavailable. |

---

## Critical Findings Summary

### CRITICAL (immediate remediation required)

1. **CHK-3D-0019: Metadata lies about morph target inclusion.** The GLB extras claim `morphTargetGeometryIncluded: true` but the actual morph deltas are epsilon (1e-6) on a single vertex. Downstream tools (Unity GLTFast, Blender) that rely on this metadata will expect usable blendshapes and find none. The code comment on line 35 contradicts the metadata on line 167 within the same function.

2. **CHK-3D-0030/0031: FBX export does not exist but UI implies it does.** Two of three export dialogs allow users to select and trigger FBX export. No FBX serializer exists. Users will experience silent failures or empty downloads.

3. **CHK-3D-0032: Phantom glTF-Transform dependencies.** Three @gltf-transform packages declared in two package.json files are never used. This bloats install time and falsely implies mesh optimization is happening.

4. **CHK-3D-0010: WebGPU claim is false.** The AvatarViewport docstring claims "WebGPU renderer with automatic WebGL 2.0 fallback" but the code uses standard R3F Canvas which is WebGL-only. No WebGPU adapter probing exists.

### HIGH (should remediate before ship)

5. **CHK-3D-0009: No R3F error boundary.** GPU context loss crashes the entire page.

6. **CHK-3D-0017: AvatarExporter config flags are decorative.** `includeMorphTargets` and `includeSkeleton` are accepted but ignored.

7. **CHK-3D-0022/0035: Quality tier UI is decorative.** "Ultra 4K" and "Max 8K" selections have no effect on export output. Texture is always 512x512.

8. **CHK-3D-0040: Three inconsistent export UIs.** Only the web ExportDialog properly guards VRM/FBX. The other two allow triggering unsupported formats.

### MEDIUM (improve before GA)

9. **CHK-3D-0007: Dual rotation conflict.** useFrame rotation + autoRotate fight each other.
10. **CHK-3D-0020: Only 3/52 ARKit morph targets have geometry.** UI claims 52.
11. **CHK-3D-0023: No Draco compression.** Unnecessary bandwidth cost.
12. **CHK-3D-0025: VRM exporter exists but is never wired up.** 631 LOC of dead code.
13. **CHK-3D-0014: No Canvas suspense/loading state.**
14. **CHK-3D-0039: No preserveDrawingBuffer for screenshots.**

---

## Remediation Entries

### REM-3D-001: Fix morph target metadata honesty
- **Priority:** P0
- **Checklist refs:** CHK-3D-0019, CHK-3D-0020
- **Action:** Change `morphTargetGeometryIncluded` to `false` for browser-native tier. Change comment text and UI text to consistently say "ARKit weight metadata only (no morph target geometry)". Remove epsilon morph targets from the 3-shape idle animation or document them as "idle animation only, not full blendshapes."
- **Files:** `apps/web/src/app/page.tsx` (lines 35, 87, 167)

### REM-3D-002: Guard FBX export across all UIs
- **Priority:** P0
- **Checklist refs:** CHK-3D-0030, CHK-3D-0031, CHK-3D-0040
- **Action:** Add disabled/coming-soon state to FBX option in `packages/editor-web/src/export/ExportDialog.tsx` and `packages/embed/src/components/ExportPanel.tsx`. Validate format string in `onExport` callbacks. Show toast/error if unsupported format selected.
- **Files:** `packages/editor-web/src/export/ExportDialog.tsx`, `packages/embed/src/components/ExportPanel.tsx`, `apps/web/src/components/export/ExportDialog.tsx`

### REM-3D-003: Remove phantom glTF-Transform dependencies or wire them up
- **Priority:** P1
- **Checklist refs:** CHK-3D-0032
- **Action:** Either remove `@gltf-transform/*` from both `package.json` files, or implement Draco compression / mesh optimization using the library. Recommend: keep deps, add a post-export optimization pass using `@gltf-transform/functions` (dedup, prune, compress).
- **Files:** `packages/avatar/package.json`, `apps/web/package.json`

### REM-3D-004: Fix WebGPU documentation claim
- **Priority:** P1
- **Checklist refs:** CHK-3D-0010
- **Action:** Either (a) remove the WebGPU claim from the docstring, or (b) implement WebGPU detection with `navigator.gpu?.requestAdapter()` and pass `frameloop` / `gl` config to Canvas accordingly. At minimum, add a user-visible badge showing "WebGL" or "WebGPU" renderer mode.
- **Files:** `apps/web/src/components/AvatarViewport.tsx` (line 10-11)

### REM-3D-005: Add R3F error boundary
- **Priority:** P1
- **Checklist refs:** CHK-3D-0009
- **Action:** Wrap the `<Canvas>` in a React error boundary that catches WebGL context loss and shader errors. Display a graceful fallback UI with retry button. Consider using `@react-three/drei` `useDetectGPU` for capability detection.
- **Files:** `apps/web/src/components/AvatarViewport.tsx`

### REM-3D-006: Make AvatarExporter config flags functional
- **Priority:** P1
- **Checklist refs:** CHK-3D-0017
- **Action:** Before calling `GLTFExporter.parse`, strip morph targets from geometry if `includeMorphTargets === false` and remove skeleton/bones if `includeSkeleton === false`. Or remove the config options if they will never be implemented.
- **Files:** `packages/avatar/src/exporter.ts`

### REM-3D-007: Remove or disable decorative quality tiers
- **Priority:** P2
- **Checklist refs:** CHK-3D-0022, CHK-3D-0035
- **Action:** Either implement texture upscaling for Ultra/Max quality tiers, or remove the quality selector from ExportDialog. If keeping: grey out Ultra/Max with "requires server tier" labels.
- **Files:** `apps/web/src/components/export/ExportDialog.tsx`

### REM-3D-008: Fix dual rotation conflict
- **Priority:** P2
- **Checklist refs:** CHK-3D-0007
- **Action:** Remove `useFrame` rotation or remove `autoRotate` from OrbitControls. They conflict. Recommend: keep `autoRotate` on OrbitControls (it respects user interaction) and remove the `useFrame` rotation.
- **Files:** `apps/web/src/components/AvatarViewport.tsx` (lines 128-132)

### REM-3D-009: Wire up VRM exporter or remove dead code
- **Priority:** P2
- **Checklist refs:** CHK-3D-0025
- **Action:** The VRMExporter is well-implemented. Wire it to the export UI behind a feature flag or premium tier gate. Requires: skinned mesh with Mixamo skeleton (server-side). For browser-native tier, keep "Coming Soon."
- **Files:** `packages/avatar/src/vrm-exporter.ts`, `apps/web/src/components/export/ExportDialog.tsx`

### REM-3D-010: Add Canvas suspense and preserveDrawingBuffer
- **Priority:** P3
- **Checklist refs:** CHK-3D-0014, CHK-3D-0039
- **Action:** Add `<Suspense fallback={<LoadingSpinner />}>` inside Canvas for Environment map loading. Add `preserveDrawingBuffer: true` to `gl` config if screenshot/thumbnail capture is needed.
- **Files:** `apps/web/src/components/AvatarViewport.tsx`

---

## Pheromone Trail (files examined)

```
apps/web/src/components/AvatarViewport.tsx          -- 187 LOC, R3F viewport
apps/web/src/components/export/ExportDialog.tsx      -- 311 LOC, glassmorphic export UI
apps/web/src/components/export/ExportProgress.tsx    -- 215 LOC, progress ring
apps/web/src/components/editor/ViewportOverlay.tsx   -- 80 LOC, HUD badges
apps/web/src/app/page.tsx                            -- ~1670 LOC, inline GLB export
apps/web/src/app/error.tsx                           -- 72 LOC, app-level error page
packages/avatar/src/exporter.ts                      -- 103 LOC, AvatarExporter class
packages/avatar/src/vrm-exporter.ts                  -- 650 LOC, VRM 1.0 exporter
packages/avatar/src/morph-target-pruner.ts           -- 117 LOC, ARKit 52 pruner
packages/avatar/src/texture.ts                       -- TextureProjector (512x512 default)
packages/avatar/src/pipeline.ts                      -- AvatarResult types
packages/embed/src/components/ExportPanel.tsx         -- 64 LOC, bare export panel
packages/editor-web/src/export/ExportDialog.tsx       -- 111 LOC, editor export dialog
packages/avatar/package.json                          -- phantom @gltf-transform deps
apps/web/package.json                                 -- phantom @gltf-transform deps
```

---

## Blackboard Knowledge Post

### For cross-team consumption:

1. **GLB export works but overpromises.** The browser-native tier produces a valid GLB with mesh + texture + idle animation. But morph target geometry is fake (epsilon deltas), quality tiers are decorative, and metadata contradicts itself.

2. **VRM exporter is real code, not a stub.** 631 LOC with correct VRM 1.0 spec implementation. Needs a skinned mesh input (server-tier only). Can be shipped for premium users with minimal wiring.

3. **FBX is vapor.** No implementation exists. Three.js has no FBX exporter. Would require either server-side conversion (fbx2gltf reverse) or a WASM FBX SDK. Should be removed from UI or honestly labeled "Requires server processing."

4. **@gltf-transform is a phantom dependency.** Installed but never imported. Represents missed optimization opportunity (Draco compression, mesh dedup, texture resize).

5. **The 3D viewport is solid for the current scope** but lacks error handling for GPU failures. The dual-rotation bug (useFrame + autoRotate) should be fixed before user testing.
