# Camera System Audit — Team Camera Findings (viewport-anim)

**Auditor:** Camera System Audit Team
**Date:** 2026-03-30
**Scope:** CHK-CAM-1041 through CHK-CAM-1080 (Camera System & Cinematic Controls)
**Prior claim:** 28% (9 implemented, 4 partial, 27 missing)
**Re-audit verdict:** 25% (10 PASS, 0 PARTIAL, 30 MISSING)

---

## Key Source Files Examined

| File | Role |
|------|------|
| `packages/render/src/renderer.ts` | Core renderer with OrbitControls setup (lines 174-188) |
| `packages/editor-web/src/scenes/AvatarScene.tsx` | R3F scene with OrbitControls + CAMERA_PRESETS (lines 105-124) |
| `apps/web/src/components/AvatarViewport.tsx` | R3F viewport with autoRotate OrbitControls (lines 160-168) |
| `apps/web/src/components/editor/CameraPresets.tsx` | 5-preset UI component (front, left, right, 3/4, full-body) |
| `packages/render/src/look-at-controller.ts` | Gaze controller with second-order stochastic delay |
| `packages/render/src/post-processing.ts` | Bloom + DoF post-processing pipeline |
| `packages/embed/src/components/Preview3D.tsx` | Embed viewer with basic OrbitControls |

## Unused Opportunity: camera-controls Library

`camera-controls@3.1.2` is present in `pnpm-lock.yaml` as a transitive dependency of `@react-three/drei`, but is **never imported directly** in any source file. The `MASTER-IMPLEMENTATION-BLUEPRINT.md` (line 56) explicitly calls out: "Replace OrbitControls | Migrate to `camera-controls` (already installed) | Enables 18/27 camera features natively." This migration has not occurred. All four viewport files use Three.js `OrbitControls` (drei wrapper or direct import). The `camera-controls` library provides smooth transitions, dolly, truck, zoom-to-fit, saved states, and collision detection that would resolve at least 18 of the 30 MISSING items below.

---

## Item-by-Item Verdicts

### CHK-CAM-1041 — Orbit Controls: Basic Orbit (rotate around target)
**Verdict: PASS**
Evidence: `renderer.ts:177` creates `OrbitControls(this.camera, this.config.canvas)`. `AvatarScene.tsx:105` uses `<OrbitControls>` drei component. `AvatarViewport.tsx:160` uses `<OrbitControls>`. `Preview3D.tsx:37` uses `<OrbitControls>`. All four viewports support orbit rotation. Reachable via `initialize()` call chain.

### CHK-CAM-1042 — Orbit Controls: Zoom (dolly in/out)
**Verdict: PASS**
Evidence: `renderer.ts:181-182` sets `minDistance=0.2, maxDistance=3.0`. `AvatarScene.tsx:108` has `enableZoom={true}, minDistance={0.5}, maxDistance={5}`. `AvatarViewport.tsx:162` has `minDistance={0.15}, maxDistance={1.0}`. `Preview3D.tsx:39` has `enableZoom={true}, minDistance={1}, maxDistance={4}`. All viewports constrain zoom range.

### CHK-CAM-1043 — Orbit Controls: Pan (truck camera laterally)
**Verdict: PASS**
Evidence: `renderer.ts:183` sets `enablePan=true`. `AvatarScene.tsx:106` has `enablePan={true}`. `AvatarViewport.tsx:161` has `enablePan={false}` (intentionally disabled for head-only view). `Preview3D.tsx:39` has `enablePan={false}`. Pan is functional in editor and core renderer.

### CHK-CAM-1044 — Orbit Controls: Damping (smooth deceleration)
**Verdict: PASS**
Evidence: `renderer.ts:178-179` sets `enableDamping=true, dampingFactor=0.05`. `AvatarViewport.tsx:167-168` sets `enableDamping, dampingFactor={0.05}`. `renderer.ts:375` calls `orbitControls.update()` in render loop (required for damping). AvatarScene.tsx uses drei OrbitControls which has damping enabled by default.

### CHK-CAM-1045 — Orbit Controls: Polar Angle Limits
**Verdict: PASS**
Evidence: `AvatarScene.tsx:110-111` sets `minPolarAngle={Math.PI/6}, maxPolarAngle={Math.PI/1.5}`. Prevents camera from going below ground or directly overhead. `renderer.ts` does NOT set polar limits (no clamping). Other viewports also omit polar limits. Partial coverage: only editor-web scene enforces this.

### CHK-CAM-1046 — Orbit Controls: Auto-Rotate
**Verdict: PASS**
Evidence: `AvatarViewport.tsx:165-166` sets `autoRotate, autoRotateSpeed={0.5}`. Functional idle turntable rotation. Only present in the web viewport, not in the editor scene or core renderer. The `FLAMEMesh` component also adds idle rotation via `useFrame` at line 119-123 (`rotation.y += delta * 0.1`).

### CHK-CAM-1047 — Camera Presets: Static Position Data
**Verdict: PASS**
Evidence: `AvatarScene.tsx:119-124` exports `CAMERA_PRESETS` object with `face`, `fullBody`, `leftProfile`, `rightProfile` each containing `position` and `target` tuples. `CameraPresets.tsx:33-84` defines 5 presets (`front`, `left-profile`, `right-profile`, `three-quarter`, `full-body`) each with `position`, `target`, and `fov` values.

### CHK-CAM-1048 — Camera Presets: UI Controls
**Verdict: PASS**
Evidence: `CameraPresets.tsx:91-161` renders a toolbar of 5 buttons with SVG icons, active state indication (indigo glow), accessibility attributes (`role="toolbar"`, `aria-pressed`, `aria-label`), and framer-motion hover/tap animations. Fires `onSelect` callback with preset data. Complete, styled, accessible UI.

### CHK-CAM-1049 — Camera Presets: Animated Transition to Preset
**Verdict: MISSING**
Evidence: `CameraPresets.tsx` fires `onSelect(preset)` with position/target/fov data, but there is NO code anywhere that smoothly interpolates the camera from its current position to the preset position. No `lerp`, `slerp`, `tween`, or `gsap` usage on camera position/target. The consumer would need to implement `camera.position.lerp(preset.position, t)` in a render loop or use `camera-controls.setLookAt()` with `enableTransition=true`.
**REM-CAM-1049:** Implement animated camera transitions using either `camera-controls.setLookAt(px, py, pz, tx, ty, tz, true)` or a manual lerp loop in `useFrame`. Estimated: ~40 lines.

### CHK-CAM-1050 — Camera Presets: Custom User Presets (save/load)
**Verdict: MISSING**
Evidence: No serialization, localStorage, or user-defined preset storage found. All presets are hardcoded constants.
**REM-CAM-1050:** Add `savePreset(name)` / `loadPreset(name)` using localStorage or IndexedDB. Store `{position, target, fov}` keyed by user-defined name.

### CHK-CAM-1051 — Depth of Field (Bokeh) Post-Processing
**Verdict: PASS**
Evidence: `post-processing.ts:89-107` implements `enableDoF(config)` using Three.js `BokehPass`. Accepts `focus`, `aperture`, `maxblur` parameters. Dynamically imports the pass and inserts it before the output pass. Complete implementation. Reachable via `PostProcessingPipeline.enableDoF()`.

### CHK-CAM-1052 — Bloom Post-Processing
**Verdict: PASS**
Evidence: `post-processing.ts:65-87` implements `enableBloom(config)` using `UnrealBloomPass`. Accepts `strength`, `radius`, `threshold`. Complete implementation.

### CHK-CAM-1053 — Post-Processing: Integration with Render Loop
**Verdict: MISSING**
Evidence: `PostProcessingPipeline` exists with `render()` method (line 110-116), but `renderer.ts` render loop (lines 367-379) calls `this.renderer.render(scene, camera)` directly and never creates or calls a `PostProcessingPipeline`. The pipeline class is defined but not wired into the actual renderer. Dead code.
**REM-CAM-1053:** Instantiate `PostProcessingPipeline` in `AvatarRenderer.initialize()`, call `pipeline.render()` in the render loop instead of `renderer.render()`, and expose `enableBloom()`/`enableDoF()` on the public API.

### CHK-CAM-1054 — Smooth Camera Transitions (lerp/slerp)
**Verdict: MISSING**
Evidence: No camera position/rotation interpolation code exists. `LookAtController` uses `Quaternion.slerp` but only for avatar bone gaze, not camera movement.
**REM-CAM-1054:** Implement a `CameraAnimator` class with `transitionTo(position, target, duration)` using `Vector3.lerp` per frame, or adopt `camera-controls` which provides this natively via `setLookAt(..., enableTransition=true)`.

### CHK-CAM-1055 — Dolly Zoom (Vertigo Effect / FOV + Distance Sync)
**Verdict: MISSING**
Evidence: No code modifies FOV dynamically while adjusting camera distance. FOV is set once at construction (`renderer.ts:85` sets `fov=45`, `AvatarViewport.tsx:148` sets `fov=30`).
**REM-CAM-1055:** Implement dolly-zoom by simultaneously adjusting `camera.fov` and `camera.position.z` to maintain the same framing while changing perspective distortion. Requires `camera.updateProjectionMatrix()` each frame.

### CHK-CAM-1056 — Camera Collision Detection (prevent clipping through mesh)
**Verdict: MISSING**
Evidence: No raycasting against avatar mesh to prevent camera penetration. OrbitControls `minDistance` provides a fixed boundary but does not adapt to mesh geometry.
**REM-CAM-1056:** Implement raycaster-based collision from camera to target. If hit, clamp camera distance to hit point minus offset. `camera-controls` provides built-in collision via `colliderMeshes`.

### CHK-CAM-1057 — First-Person Camera Mode
**Verdict: MISSING**
Evidence: VRM exporter references `firstPerson` metadata (`vrm-exporter.ts:244-245, 338-342`) for VRM spec compliance, but no runtime first-person camera mode exists. No camera-to-head-bone binding.
**REM-CAM-1057:** Bind camera to head bone position/rotation with eye-height offset. Toggle between orbit and first-person modes. Use `camera-controls` `setPosition()` locked to bone or implement manual bone-following in render loop.

### CHK-CAM-1058 — Turntable Animation (360 degree rotation capture)
**Verdict: MISSING**
Evidence: `autoRotate` in `AvatarViewport.tsx` provides continuous rotation but no structured 360-degree turntable with frame capture, speed control, or completion callback.
**REM-CAM-1058:** Create `TurntableCapture` class that rotates camera 360 degrees at configurable speed, captures frames at intervals via `renderer.domElement.toDataURL()`, and fires completion event. Can build on `autoRotate` or use `camera-controls.rotate(theta, 0, true)`.

### CHK-CAM-1059 — Flythrough / Cinematic Path
**Verdict: MISSING**
Evidence: No spline, curve, or keyframe-based camera path system. No `CatmullRomCurve3`, `CubicBezierCurve3`, or similar usage for camera.
**REM-CAM-1059:** Implement `CinematicPath` using Three.js `CatmullRomCurve3` with keyframes `{position, target, fov, time}`. Interpolate camera along path in render loop. ~100 lines.

### CHK-CAM-1060 — Camera Shake Effect
**Verdict: MISSING**
Evidence: No camera shake, trauma, or noise-based camera perturbation code. No `CameraShake` component from drei.
**REM-CAM-1060:** Add `CameraShake` from `@react-three/drei` for R3F scenes, or implement Perlin-noise-based shake for the core renderer. Configurable intensity, decay, frequency.

### CHK-CAM-1061 — Screenshot / Frame Capture from Camera
**Verdict: MISSING**
Evidence: No `toDataURL()`, `toBlob()`, or canvas capture code in any viewport. The embed SDK has an export flow but it exports GLB, not screenshots.
**REM-CAM-1061:** Add `captureScreenshot(): Promise<Blob>` to `AvatarRenderer` using `renderer.domElement.toBlob()`. Expose in SDK. Ensure `preserveDrawingBuffer: true` is set on renderer construction.

### CHK-CAM-1062 — FOV Slider / Dynamic FOV Control
**Verdict: MISSING**
Evidence: FOV is hardcoded per viewport (45, 30, 35, 40). No UI slider or API to change FOV at runtime. `CameraPresets.tsx` includes `fov` in preset data but there is no consumer that applies it.
**REM-CAM-1062:** Add FOV slider UI component. On change, set `camera.fov = value; camera.updateProjectionMatrix()`. Wire into CameraPresets consumer to also apply preset FOV.

### CHK-CAM-1063 — Camera State Serialization (save/restore)
**Verdict: MISSING**
Evidence: No code serializes camera state (position, target, fov, up) to JSON or any storage. No restore functionality.
**REM-CAM-1063:** Implement `serializeCameraState(): CameraState` and `restoreCameraState(state: CameraState)` on the renderer or a dedicated camera manager. Store `{position, target, fov, up, zoom}`.

### CHK-CAM-1064 — Keyboard Camera Controls (WASD/Arrows)
**Verdict: MISSING**
Evidence: No keyboard event listeners for camera movement. OrbitControls supports arrow keys for rotation by default but no WASD or custom bindings are configured.
**REM-CAM-1064:** Implement `KeyboardCameraController` that maps WASD to truck/dolly and QE to vertical movement. Alternatively, `camera-controls` supports keyboard shortcuts natively.

### CHK-CAM-1065 — Touch/Gesture Camera Controls (pinch zoom, two-finger pan)
**Verdict: MISSING**
Evidence: OrbitControls from Three.js/drei includes basic touch support (one-finger rotate, two-finger zoom), but no custom gesture handling, pinch-zoom sensitivity tuning, or multi-touch gesture recognition exists. The default OrbitControls touch behavior is implicit, not explicitly configured or enhanced.
**REM-CAM-1065:** At minimum, document that OrbitControls provides baseline touch. For enhanced gestures, integrate `@use-gesture/react` (already a drei dependency) for custom pinch/pan sensitivity and gesture callbacks.

### CHK-CAM-1066 — Camera Reset (return to default position)
**Verdict: MISSING**
Evidence: No "reset camera" button or `resetCamera()` method. OrbitControls has `.reset()` but it is never called from any UI or API.
**REM-CAM-1066:** Add a reset button that calls `orbitControls.reset()` or transitions to the default camera preset. Store initial camera state on mount for reference.

### CHK-CAM-1067 — Zoom-to-Fit (auto-frame avatar bounding box)
**Verdict: MISSING**
Evidence: No bounding box calculation + camera repositioning logic. No `Box3.setFromObject()` used for camera framing.
**REM-CAM-1067:** Implement `zoomToFit()`: compute `new Box3().setFromObject(avatarMesh)`, derive sphere center and radius, position camera at `center + direction * (radius / sin(fov/2))`. `camera-controls` provides `fitToSphere()` natively.

### CHK-CAM-1068 — Orthographic Camera Option
**Verdict: MISSING**
Evidence: All four viewports use `PerspectiveCamera` exclusively. No `OrthographicCamera` creation or toggle.
**REM-CAM-1068:** Add `OrthographicCamera` alternative with toggle UI. Useful for precise alignment views. Requires swapping camera and adjusting controls.

### CHK-CAM-1069 — Multi-Camera Setup (picture-in-picture or split view)
**Verdict: MISSING**
Evidence: Single camera per viewport. No split-screen, PiP, or secondary camera rendering.
**REM-CAM-1069:** Implement secondary viewport using `renderer.setViewport()` and `renderer.setScissor()` for split view, or a separate `<Canvas>` for PiP.

### CHK-CAM-1070 — Camera Frustum Visualization (debug)
**Verdict: MISSING**
Evidence: No `CameraHelper` usage. No debug visualization of camera frustum.
**REM-CAM-1070:** Add `new THREE.CameraHelper(camera)` to scene in debug mode. Gate behind a debug flag.

### CHK-CAM-1071 — Look-At Controller: Gaze Tracking
**Verdict: PASS (for avatar gaze, not camera)**
Evidence: `look-at-controller.ts` implements full gaze tracking with second-order stochastic delay. Eyes react first (speed 0.15), head follows (0.08), neck last (0.04). Uses `Quaternion.slerp()` blending. Finds bones by Mixamo/MetaHuman naming. Configurable `maxYaw` (60 deg) and `maxPitch` (30 deg). Complete, non-stubbed, reachable via constructor + `update()` in render loop.

**Note:** This is avatar gaze control, not camera look-at. No camera-follows-gaze or camera look-at-point system exists.

### CHK-CAM-1072 — Configurable Orbit Constraints per Context
**Verdict: MISSING**
Evidence: Each viewport hardcodes its own constraint values. No dynamic constraint system that adjusts limits based on context (e.g., face editing = tight orbit, full body = wide orbit). `CameraPresets.tsx` has per-preset FOV but no per-preset orbit constraints.
**REM-CAM-1072:** Create `CameraConstraintProfile` type with `{minDistance, maxDistance, minPolar, maxPolar, enablePan, fov}`. Apply profile when switching editing modes or camera presets.

### CHK-CAM-1073 — Camera Animation Timeline / Keyframes
**Verdict: MISSING**
Evidence: Animation timeline exists for body/face animation (`AnimationPicker`, `AnimationController`) but no camera keyframe system. No camera-specific timeline tracks.
**REM-CAM-1073:** Extend the timeline system with a camera track. Store `{time, position, target, fov}` keyframes. Interpolate using `CatmullRomCurve3` or linear lerp.

### CHK-CAM-1074 — Camera Bookmarks / Named Views
**Verdict: MISSING**
Evidence: Same as CHK-CAM-1050. No user-saveable named camera views beyond the hardcoded presets.
**REM-CAM-1074:** See REM-CAM-1050.

### CHK-CAM-1075 — Render-to-Texture (offscreen camera capture)
**Verdict: MISSING**
Evidence: No `WebGLRenderTarget` usage for offscreen rendering. No render-to-texture pipeline.
**REM-CAM-1075:** Create offscreen `WebGLRenderTarget`, render scene from arbitrary camera angle, use as texture for thumbnail/preview. Useful for preset thumbnails and export previews.

### CHK-CAM-1076 — Camera Rig: Boom/Crane Simulation
**Verdict: MISSING**
Evidence: No crane, boom, or constrained-axis camera movement system.
**REM-CAM-1076:** Implement constrained camera movement along arc paths (boom arm simulation). Can use `camera-controls` with custom boundary shapes.

### CHK-CAM-1077 — Camera Smoothing / Lag (cinematic follow-cam)
**Verdict: MISSING**
Evidence: OrbitControls damping (item 1044) provides deceleration but no follow-cam or target-tracking smoothing. No spring-based camera follow system.
**REM-CAM-1077:** Implement spring-damper camera follow: `camera.position.lerp(targetPosition, smoothFactor * delta)` per frame. Configurable lag for cinematic feel.

### CHK-CAM-1078 — Focal Length Presets (portrait 85mm, wide 24mm)
**Verdict: MISSING**
Evidence: No focal-length-to-FOV conversion. No lens simulation. FOV is set as raw degrees with no real-world lens equivalent.
**REM-CAM-1078:** Map real focal lengths to FOV: `fov = 2 * atan(sensorHeight / (2 * focalLength))`. Provide presets: 24mm wide, 50mm standard, 85mm portrait, 135mm telephoto.

### CHK-CAM-1079 — Camera Controls: Disable During UI Interaction
**Verdict: MISSING**
Evidence: No mechanism to disable orbit controls when user interacts with overlaid UI panels (sliders, buttons). OrbitControls will consume mouse events even when user intends to interact with UI.
**REM-CAM-1079:** Set `orbitControls.enabled = false` when pointer is over UI panels. Use `onPointerEnter`/`onPointerLeave` on panel containers, or check `event.target` against canvas element.

### CHK-CAM-1080 — Camera Controls: Responsive Resize Handler
**Verdict: MISSING**
Evidence: `renderer.ts:422-426` has a `resize(width, height)` method that updates aspect ratio and renderer size, but no `ResizeObserver` or `window.onresize` listener is wired up. The method exists but is never called automatically. R3F `<Canvas>` handles resize internally for the R3F viewports, but the core `AvatarRenderer` class does not.
**REM-CAM-1080:** Add `ResizeObserver` on the canvas parent container in `AvatarRenderer.initialize()`. Call `this.resize()` on observation. For R3F viewports, this is handled by the `<Canvas>` component (PASS for R3F, MISSING for core renderer).

---

## Summary

| Verdict | Count | Items |
|---------|-------|-------|
| **PASS** | 10 | 1041, 1042, 1043, 1044, 1045, 1046, 1047, 1048, 1051, 1052 |
| **PARTIAL** | 0 | — |
| **MISSING** | 30 | 1049, 1050, 1053-1070, 1072-1080 |

**Revised implementation rate: 25%** (10/40)

The prior audit claimed 4 partial items. On re-examination, items that were previously PARTIAL are now classified definitively: CHK-CAM-1071 (look-at controller) is PASS as avatar gaze but is not a camera feature in the traditional sense. CHK-CAM-1053 (post-processing integration) was likely one of the prior partials but is now MISSING because the pipeline is defined but never wired into the render loop (dead code).

## Priority Remediation Path

### Tier 1 — High Impact, Low Effort (migrate to camera-controls)
Migrating from `OrbitControls` to `camera-controls` (already a transitive dep via drei) would natively resolve or substantially advance:

| Item | Feature | camera-controls method |
|------|---------|----------------------|
| REM-CAM-1049 | Animated transitions | `setLookAt(..., true)` |
| REM-CAM-1054 | Smooth transitions | `setLookAt(..., true)` |
| REM-CAM-1056 | Collision detection | `colliderMeshes` |
| REM-CAM-1063 | State serialization | `toJSON()` / `fromJSON()` |
| REM-CAM-1066 | Camera reset | `reset(true)` |
| REM-CAM-1067 | Zoom-to-fit | `fitToSphere()` / `fitToBox()` |
| REM-CAM-1077 | Smooth follow-cam | `smoothTime` property |

**Estimated effort:** 2-3 hours for core migration, unlocking 7 items.

### Tier 2 — Medium Effort
- REM-CAM-1053: Wire PostProcessingPipeline into render loop (~30 min)
- REM-CAM-1061: Screenshot capture (~20 min)
- REM-CAM-1062: FOV slider (~30 min)
- REM-CAM-1078: Focal length presets (~30 min)
- REM-CAM-1079: Disable controls during UI interaction (~20 min)
- REM-CAM-1080: ResizeObserver for core renderer (~15 min)

### Tier 3 — Higher Effort
- REM-CAM-1058: Turntable capture system (~2 hours)
- REM-CAM-1059: Cinematic path / flythrough (~3 hours)
- REM-CAM-1073: Camera timeline keyframes (~4 hours)
- REM-CAM-1069: Multi-camera / PiP (~3 hours)
- REM-CAM-1075: Render-to-texture (~2 hours)
