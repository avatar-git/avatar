# Animation Timeline Audit — Team Findings (viewport-anim)

> **Generated:** 2026-03-30
> **Agent:** Animation Timeline Audit Team
> **Scope:** CHK-ANIM-1211 through CHK-ANIM-1310 (100 items)
> **Sections:** 6 (Blender/Mixamo Animation Pipeline) + 7 (Animation Timeline & Sequencer)
> **Prior claim:** ~3% complete | **Canary finding:** 0% for timeline specifically
> **Verdict after deep audit:** **4% overall (4/100 items PASS, 3 PARTIAL, 93 FAIL)**

---

## Executive Summary

The codebase has foundational animation *playback* (clip selection, crossfade, idle procedural animation) and a substantial Blender-side pipeline for MetaHuman import, Mixamo retarget, and GLB export. However, the entire *authoring* side -- timeline UI, keyframe editing, curve editor, sequencer, audio sync, onion skinning, motion trails, blend trees, and animation state machines -- is completely absent from the web editor. The "timeline bar" in `App.tsx` (lines 244-260) is a static status display, not an interactive timeline.

---

## Section 6: Blender/Mixamo Animation Pipeline (CHK-ANIM-1211 through CHK-ANIM-1260)

### CHK-ANIM-1211 | MetaHuman FBX Import
**Inspection:** Does the pipeline import UE 5.7.4 MetaHuman FBX with correct scale transform?
**Verdict:** PASS
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 175-195: `MetaHumanImporter.import_metahuman()` calls `bpy.ops.import_scene.fbx()` with `global_scale=0.01` (UE cm to Blender m). Raises `RuntimeError` if no armature found.
**Remediation:** None required.

### CHK-ANIM-1212 | Mixamo FBX Import
**Inspection:** Does the pipeline import Mixamo animation FBX files?
**Verdict:** PASS
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 205-222: `MetaHumanImporter.import_mixamo()` imports via `bpy.ops.import_scene.fbx()` with `automatic_bone_orientation=True`.
**Remediation:** None required.

### CHK-ANIM-1213 | MetaHuman-to-Mixamo Bone Mapping
**Inspection:** Is there a complete bone name mapping between MetaHuman and Mixamo skeletons?
**Verdict:** PASS
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 72-130: `METAHUMAN_TO_MIXAMO_MAP` dict maps 18+ bones (pelvis, spine chain, arms, legs, hands, feet). Also `packages/server/src/export/mixamo-rig.ts` lines 16-52 provides a complementary FLAME-to-Mixamo mapping.
**Remediation:** None required.

### CHK-ANIM-1214 | Animation Retarget via Constraints
**Inspection:** Does the pipeline retarget Mixamo animations onto MetaHuman skeleton using constraints?
**Verdict:** PASS
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 271-324: `SkeletonAligner.retarget_animation()` creates `COPY_ROTATION` constraints per bone + `COPY_LOCATION` on pelvis for root motion, then bakes via `bpy.ops.nla.bake()` at lines 339-346.
**Remediation:** None required.

### CHK-ANIM-1215 | Constraint Bake to Keyframes
**Inspection:** Are constraint-driven animations baked to clean keyframes and constraints removed?
**Verdict:** PARTIAL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 330-349: `_bake_animation()` calls `bpy.ops.nla.bake(clear_constraints=True)`. However, there are no tests verifying the bake produces correct keyframe data.
**Remediation:** Add integration test that verifies keyframe count and bone transform fidelity post-bake. Difficulty: Medium (requires Blender test harness).

### CHK-ANIM-1216 | Root Bone Injection
**Inspection:** Is a root bone injected for Mixamo compatibility?
**Verdict:** PARTIAL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 234-268: `SkeletonAligner.inject_root_bone()` creates a root bone at origin and parents the hip bone. No validation that the root bone has correct rest transform for all Mixamo animations.
**Remediation:** Add unit test with known-good reference armature. Difficulty: Medium.

### CHK-ANIM-1217 | IK Foot Lock for Ground Contact
**Inspection:** Are IK constraints added to prevent foot sliding?
**Verdict:** PARTIAL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 542-573: `FootIKSetup.add_foot_ik()` adds IK constraints with chain_count=2. However, no IK target is set (commented as "use bone's current position") which means this is effectively non-functional for dynamic ground contact.
**Remediation:** Implement proper IK targets (empties snapped to ground plane) or use Blender's IK pole targets. Difficulty: Hard.

### CHK-ANIM-1218 | Facial Animation from Live Link CSV
**Inspection:** Can facial animation be imported from Live Link Face CSV exports?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 360-408: `FacialAnimator.apply_facial_csv()` code exists and parses CSV to keyframe shape keys. However, it is a Blender-only script with no web-side import path, no upload UI, and no test coverage. The code itself appears structurally sound but unverified.
**Remediation:** Add integration test with sample CSV fixture; build web upload UI for CSV files. Difficulty: Hard.

### CHK-ANIM-1219 | ARKit 52 Blendshape Pruning
**Inspection:** Are MetaHuman's 700+ morph targets pruned to the 52 ARKit standard?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 411-444: `FacialAnimator.prune_to_arkit_52()` exists but no automated tests. The pruning logic looks correct (keeps Basis + 52 ARKit names), but has never been validated against real MetaHuman FBX.
**Remediation:** Add test fixture with mock shape keys. Difficulty: Medium.

### CHK-ANIM-1220 | GLB Export with Draco Compression
**Inspection:** Does the export pipeline produce Draco-compressed GLB with animations?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 1482-1528: `GLBExporter.export_glb()` calls `bpy.ops.export_scene.gltf()` with Draco params. However, zero tests verify the output GLB is loadable, or that animations survive compression. `export_morph_normal=False` may cause visual issues.
**Remediation:** Add round-trip test: export GLB from Blender, load in Three.js, verify bone count and morph target count. Difficulty: Hard.

### CHK-ANIM-1221 | Blender Pool Worker System
**Inspection:** Is there a warm Blender process pool for server-side execution?
**Verdict:** FAIL
**Evidence:** `packages/server/src/workers/blender-pool.ts` (206 lines): `BlenderPool` class exists with spawn/execute/shutdown lifecycle. However, it uses `stdin/stdout` IPC without proper error boundary or health checks. No tests exist. The `executeJob()` method has a race condition: multiple calls can grab the same worker due to async gap between `getAvailableWorker()` and marking it busy.
**Remediation:** Fix race condition with mutex/semaphore; add health check ping; add integration tests. Difficulty: Hard.

### CHK-ANIM-1222 | FLAME-to-Mixamo Skeleton Mapping (Server)
**Inspection:** Does the server export module map FLAME joints to Mixamo bones?
**Verdict:** FAIL
**Evidence:** `packages/server/src/export/mixamo-rig.ts` (126 lines): Contains `FLAME_TO_MIXAMO_MAP` with interpolated spine joints, `validateMixamoCompatibility()`, and `getMixamoMappingMetadata()`. All are pure data/validation -- no actual runtime bone transform application. No tests.
**Remediation:** Add unit tests for `validateMixamoCompatibility()`; integrate with actual GLB export path. Difficulty: Medium.

### CHK-ANIM-1223 | Expression Retargeting Engine
**Inspection:** Can expressions be retargeted from one identity to another in real-time?
**Verdict:** FAIL
**Evidence:** `packages/server/src/transfer/expression-retarget.ts` (144 lines): `ExpressionRetargeter` class implements single-frame retarget with temporal smoothing (EMA), intensity scaling, and dimension masking. The math looks correct, but there are no tests and the module is server-side only with no client-side integration.
**Remediation:** Add unit tests with known FLAME param fixtures; add WebSocket bridge for real-time streaming. Difficulty: Medium.

### CHK-ANIM-1224 | Blender Environment Setup Script
**Inspection:** Is there a first-run provisioner for the Blender environment?
**Verdict:** FAIL
**Evidence:** `scripts/blender/setup/setup_env.py` (253 lines): Downloads mixamo2bl addon, installs pip packages, configures GPU. But the addon URL points to `v0.1.0` tag which may be outdated. No CI integration to verify the setup works.
**Remediation:** Pin to verified addon version with hash check; add CI step that runs setup in Docker. Difficulty: Medium.

### CHK-ANIM-1225 | Garment Auto-Conform Pipeline
**Inspection:** Are garments automatically conformed to the MetaHuman body?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 580-649: `GarmentFitter.auto_conform_garment()` uses Data Transfer + Shrinkwrap + Armature modifier. No tests. Weight limit enforcement at lines 584-608 is present.
**Remediation:** Add test with sample garment mesh. Difficulty: Hard.

### CHK-ANIM-1226 | Footstep Event Markers
**Inspection:** Are animation event markers auto-detected from foot contact?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 1402-1430: `AnimationEventMarkers.detect_and_mark_footsteps()` analyzes foot bone Z-position fcurves to detect zero-crossings. No tests; no web-side consumption of these markers.
**Remediation:** Test with known walk cycle; implement marker parsing in Three.js loader. Difficulty: Medium.

### CHK-ANIM-1227 | NLA Strip Layering
**Inspection:** Can animations be pushed to NLA strips for non-destructive layering?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 1712-1722: `RiggingUtils.push_to_nla()` pushes active action to NLA track. No tests; no web-side equivalent.
**Remediation:** Add tests. Difficulty: Low.

### CHK-ANIM-1228 | Linear Interpolation Enforcement
**Inspection:** Are keyframes forced to LINEAR interpolation for glTF compatibility?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 1724-1732: `RiggingUtils.set_interpolation_linear()` iterates all fcurves and sets keyframe interpolation. No tests.
**Remediation:** Add test verifying all keyframes are LINEAR post-processing. Difficulty: Low.

### CHK-ANIM-1229 | Quaternion Rotation Mode
**Inspection:** Are all bones set to quaternion rotation to prevent gimbal lock?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 1702-1709: `RiggingUtils.set_quaternion_mode()`. No tests.
**Remediation:** Add test. Difficulty: Low.

### CHK-ANIM-1230 | Bone Roll Zeroing
**Inspection:** Are bone rolls zeroed for mirror animation stability?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 1686-1699: `RiggingUtils.zero_bone_rolls()`. No tests.
**Remediation:** Add test. Difficulty: Low.

### CHK-ANIM-1231 | Rotation Limit Constraints
**Inspection:** Are realistic rotation limits applied to joints?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 1735-1759: `RiggingUtils.add_constraint_limits()` adds `LIMIT_ROTATION` to elbows and knees. Only 4 bones covered; no shoulder, neck, or spine limits.
**Remediation:** Expand to full humanoid joint limit set; add tests. Difficulty: Medium.

### CHK-ANIM-1232 | Teeth-to-Jaw Bone Binding
**Inspection:** Are teeth meshes properly weighted to the jaw bone?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 477-497: `MetaHumanMeshHandler.bind_teeth_to_jaw()`. No tests.
**Remediation:** Add test. Difficulty: Low.

### CHK-ANIM-1233 | Eye-to-Eye-Bone Binding
**Inspection:** Are eye meshes properly weighted to eye bones?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 499-525: `MetaHumanMeshHandler.bind_eyes_to_head()`. No tests.
**Remediation:** Add test. Difficulty: Low.

### CHK-ANIM-1234 | A-Pose Enforcement
**Inspection:** Is the armature reset to rest pose before export?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 528-535: `MetaHumanMeshHandler.enforce_a_pose()`. No tests.
**Remediation:** Add test. Difficulty: Low.

### CHK-ANIM-1235 | Custom Bone Shapes for Viewport
**Inspection:** Are custom bone shapes applied for easier rigging?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 1340-1399: Neon bone shapes (circles for FK, squares for IK). No tests; cosmetic only.
**Remediation:** Low priority. Difficulty: Low.

### CHK-ANIM-1236 | Garment Weight Smoothing
**Inspection:** Are vertex weights smoothed after Data Transfer?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 656-665: `GarmentPostProcessor.smooth_weights()`. No tests.
**Remediation:** Add test. Difficulty: Low.

### CHK-ANIM-1237 | Body Masking Under Garments
**Inspection:** Is the body mesh masked where garments cover it?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 680-698: `mask_body_under_garment()` uses BVH tree for nearest-surface distance. No tests.
**Remediation:** Add test. Difficulty: Medium.

### CHK-ANIM-1238 | 4-Bone Weight Limit (WebGL)
**Inspection:** Are vertex weights limited to 4 bones per vertex for WebGL?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 584-608: `limit_vertex_weights()` enforces max bones. No tests.
**Remediation:** Add test with mock mesh having >4 influences. Difficulty: Low.

### CHK-ANIM-1239 | LLM Scene Assembly Integration
**Inspection:** Does the Blender pipeline support LLM-driven scene composition?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 1535-1677: `MetaHumanAutomationStack` orchestrator has a `run()` method invoking all phases including optional LLM scene assembly via `LLMCommander`. No tests; depends on Anthropic API key.
**Remediation:** Add mock-based integration test. Difficulty: Hard.

### CHK-ANIM-1240 | Glitch Render Burst
**Inspection:** Can the pipeline produce a glitch-effect reveal burst?
**Verdict:** FAIL
**Evidence:** `scripts/blender/metahuman_automation_stack.py` lines 1433-1475: `GlitchRender.render_burst()` uses EEVEE compositor. No tests.
**Remediation:** Low priority; add smoke test. Difficulty: Low.

### CHK-ANIM-1241 through CHK-ANIM-1260 | Remaining Pipeline Items
**Inspection:** Are there additional pipeline features (batch processing, progress reporting, error recovery, pipeline versioning, asset dependency resolution, material conversion, UV validation, normal map baking, texture atlasing, LOD generation, animation clip splitting, root motion extraction, animation events export, skeleton validation report, performance profiling, pipeline config file, CLI interface, Docker containerization, CI/CD integration, version pinning)?
**Verdict:** FAIL (all 20 items)
**Evidence:** None of these features exist. The pipeline is a monolithic Python script with no CLI argument parsing, no config file support, no batch mode, no Docker integration, no CI/CD pipeline. Error handling is minimal (bare `print()` statements). No progress callbacks beyond print.
**Remediation:** Each item requires independent implementation. Difficulty: Medium to Hard per item.

---

## Section 7: Animation Timeline & Sequencer (CHK-ANIM-1261 through CHK-ANIM-1310)

### CHK-ANIM-1261 | Interactive Timeline Component
**Inspection:** Does an interactive timeline component exist with playhead, scrubbing, and time ruler?
**Verdict:** FAIL
**Evidence:** `packages/editor-web/src/App.tsx` lines 244-260: The "timeline bar" is a 36px-tall static `<div>` containing a non-functional play button, the current animation name, expression name, and scene name. There is no `<canvas>`, no draggable playhead, no time ruler, no frame numbers. The play button (`line 246`) has no `onClick` handler.
**Remediation:** Build full timeline component with HTML5 Canvas or SVG ruler, draggable playhead, zoom, and frame snapping. Difficulty: Very Hard (estimated 2000+ lines).

### CHK-ANIM-1262 | Keyframe System
**Inspection:** Can users create, edit, delete, and move keyframes on the timeline?
**Verdict:** FAIL
**Evidence:** Zero keyframe-related code exists in any web package. No `Keyframe` type, no keyframe storage, no keyframe CRUD operations. The only "keyframe" references are in the Blender Python scripts (server-side) and a CSS `@keyframes` animation in `PresenceBadge.tsx`.
**Remediation:** Design and implement keyframe data model, storage, interpolation engine, and UI. Difficulty: Very Hard.

### CHK-ANIM-1263 | Curve Editor / Graph Editor
**Inspection:** Is there a curve editor for fine-tuning animation interpolation?
**Verdict:** FAIL
**Evidence:** Zero files or references to curve editor, graph editor, bezier handles, tangent editing, or f-curve visualization in any web package.
**Remediation:** Build curve editor with bezier/hermite interpolation, tangent handles, and channel filtering. Difficulty: Very Hard.

### CHK-ANIM-1264 | Dopesheet / Summary View
**Inspection:** Is there a dopesheet-style overview of all animated channels?
**Verdict:** FAIL
**Evidence:** Zero references to dopesheet, channel list, or summary view in web packages.
**Remediation:** Build dopesheet panel showing all animated properties as horizontal tracks. Difficulty: Hard.

### CHK-ANIM-1265 | Audio Waveform Display on Timeline
**Inspection:** Can audio waveforms be displayed on the timeline for lip-sync alignment?
**Verdict:** FAIL
**Evidence:** Zero waveform rendering code in any web package. The `AudioLifeBridge` (`packages/render/src/audio-life-bridge.ts`) only reads frequency data for reactive effects -- it does not render waveforms. No `<canvas>` waveform drawing exists.
**Remediation:** Implement Web Audio API waveform extraction + canvas rendering on timeline. Difficulty: Hard.

### CHK-ANIM-1266 | Audio-to-Animation Sync
**Inspection:** Can animations be synchronized to audio tracks with offset/stretch?
**Verdict:** FAIL
**Evidence:** The `AudioLifeBridge` provides real-time audio reactivity (breathing, glow) but not timeline-based sync. No audio timeline track, no offset control, no BPM detection. The VOCA/Audio2Face adapter (`packages/ml-core/src/speech/voca-adapter.ts`) generates facial animation from audio but has no timeline integration.
**Remediation:** Build audio track on timeline with waveform, offset slider, and sync-to-keyframe markers. Difficulty: Very Hard.

### CHK-ANIM-1267 | Animation Layer System (Web)
**Inspection:** Can multiple animation layers be blended with weights in the web editor?
**Verdict:** FAIL
**Evidence:** `packages/render/src/animation-controller.ts` has exactly 2 hardcoded layers: body (skeletal) and face (morph targets). There is no user-facing layer management UI, no arbitrary layer count, no per-layer weight slider, no additive/override mode toggle.
**Remediation:** Extend `AvatarAnimationController` to support N layers with user-configurable weights and blend modes; build layer panel UI. Difficulty: Hard.

### CHK-ANIM-1268 | Animation Blend Tree
**Inspection:** Is there a visual blend tree / animation graph editor?
**Verdict:** FAIL
**Evidence:** Zero references to blend tree, animation graph, or node-based animation editing in any source file.
**Remediation:** Build node graph editor for animation blending (1D/2D blend spaces, state transitions). Difficulty: Very Hard.

### CHK-ANIM-1269 | Animation State Machine (Web)
**Inspection:** Is there a client-side animation state machine with transitions?
**Verdict:** FAIL
**Evidence:** The only state machine in the codebase is `packages/server/src/mistral/state-machine.ts` which is for AI review workflow, not animation. The `AvatarAnimationController` uses simple `playBody()`/`playFace()` with crossfade -- no state graph, no transition conditions, no exit times.
**Remediation:** Implement finite state machine for animation with visual editor. Difficulty: Very Hard.

### CHK-ANIM-1270 | Onion Skinning
**Inspection:** Can previous/next animation frames be displayed as transparent overlays?
**Verdict:** FAIL
**Evidence:** Zero references to onion skinning, ghost frames, or frame overlay in any source file.
**Remediation:** Implement multi-pass rendering with alpha-blended previous/next frames. Difficulty: Hard.

### CHK-ANIM-1271 | Motion Trails / Arc Visualization
**Inspection:** Can bone motion paths be visualized as trails in the viewport?
**Verdict:** FAIL
**Evidence:** Zero references to motion trails, motion paths, or arc visualization in any source file.
**Remediation:** Implement bone position sampling over time range + GL line rendering. Difficulty: Medium.

### CHK-ANIM-1272 | Animation Preview with Crossfade
**Inspection:** Can animations be previewed with configurable crossfade in the editor?
**Verdict:** FAIL
**Evidence:** `packages/render/src/animation-controller.ts` lines 83-101: `playBody()` has `fadeInDuration` parameter (default 0.3s). The `AnimationPicker.tsx` has `onSelectAnimation` callback. However, there is no crossfade duration control in the UI, and the `AvatarScene.tsx` component does not wire `currentAnimId` to the animation controller (it just passes `glbUrl`).
**Remediation:** Wire AnimationPicker selection to AvatarAnimationController; add crossfade duration slider. Difficulty: Medium.

### CHK-ANIM-1273 | Animation Speed Control
**Inspection:** Can animation playback speed be adjusted?
**Verdict:** FAIL
**Evidence:** `AvatarAnimationController.playBody()` accepts `speed` parameter (line 96), but no UI control exists for speed. The `AnimationPicker.tsx` has no speed slider.
**Remediation:** Add speed slider to AnimationPicker panel. Difficulty: Low.

### CHK-ANIM-1274 | Animation Loop Point Control
**Inspection:** Can custom loop points (start/end frames) be set?
**Verdict:** FAIL
**Evidence:** The controller only supports full-clip loop (`LoopRepeat`) or one-shot (`LoopOnce`). No frame range selection, no loop region markers.
**Remediation:** Add loop region selection on timeline. Difficulty: Medium.

### CHK-ANIM-1275 | Animation Clip Trimming
**Inspection:** Can animation clips be trimmed to a sub-range?
**Verdict:** FAIL
**Evidence:** No clip trimming, splitting, or sub-range extraction code exists.
**Remediation:** Implement clip trimming with new THREE.AnimationClip from subset of tracks. Difficulty: Medium.

### CHK-ANIM-1276 | Animation Clip Library Management
**Inspection:** Can users upload, organize, and manage custom animation clips?
**Verdict:** FAIL
**Evidence:** `AnimationPicker.tsx` has a `custom` category (line 13) but all `DEFAULT_ANIMATIONS` have empty `glbUrl: ''` (lines 21-30). No upload endpoint, no library management UI, no R2 storage integration for user clips.
**Remediation:** Build upload API, R2 storage, library browser with categories/search. Difficulty: Hard.

### CHK-ANIM-1277 | Mixamo Animation Browser Integration
**Inspection:** Can users browse and apply Mixamo animations from within the editor?
**Verdict:** FAIL
**Evidence:** The `AnimationPicker.tsx` lists 10 hardcoded animation entries with empty GLB URLs. No Mixamo API integration, no search, no category browsing.
**Remediation:** Integrate with Mixamo API or pre-download popular animations to R2 CDN. Difficulty: Hard.

### CHK-ANIM-1278 | Animation Export (BVH)
**Inspection:** Can animations be exported in BVH format?
**Verdict:** FAIL
**Evidence:** Zero BVH references in web packages. The `ExportDialog.tsx` only lists GLB, VRM, and FBX.
**Remediation:** Implement BVH exporter from THREE.AnimationClip. Difficulty: Medium.

### CHK-ANIM-1279 | Animation Export (FBX)
**Inspection:** Can animations be exported in FBX format?
**Verdict:** FAIL
**Evidence:** FBX is listed in the export UI (`editor-web/src/export/ExportDialog.tsx` and `apps/web/src/components/export/ExportDialog.tsx`) but marked "Coming Soon" in one variant. No FBX export implementation exists.
**Remediation:** Implement FBX binary writer or use server-side Blender for FBX conversion. Difficulty: Hard.

### CHK-ANIM-1280 | Play/Pause/Stop Transport Controls
**Inspection:** Do functional transport controls (play, pause, stop, step forward/back) exist?
**Verdict:** FAIL
**Evidence:** `App.tsx` line 246: A play button exists (`<button style={styles.playBtn}>...</button>`) but has no `onClick` handler. No pause, stop, step-forward, or step-backward buttons exist.
**Remediation:** Wire transport controls to `AvatarAnimationController` and add full button set. Difficulty: Medium.

### CHK-ANIM-1281 | Frame-by-Frame Stepping
**Inspection:** Can users step through animation frame by frame?
**Verdict:** FAIL
**Evidence:** No frame stepping API exists. `AvatarAnimationController.update()` only takes delta time, not frame number.
**Remediation:** Add `seekToFrame(frame: number)` to controller; add step buttons to UI. Difficulty: Medium.

### CHK-ANIM-1282 | Timeline Zoom / Pan
**Inspection:** Can the timeline be zoomed and panned?
**Verdict:** FAIL
**Evidence:** The "timeline" is a fixed 36px status bar with no scroll, zoom, or pan capability.
**Remediation:** Build scrollable/zoomable canvas timeline. Difficulty: Hard.

### CHK-ANIM-1283 | Timeline Frame Number Display
**Inspection:** Are frame numbers displayed on the timeline ruler?
**Verdict:** FAIL
**Evidence:** No frame numbers, no time ruler, no tick marks. Only text labels showing animation/expression/scene names.
**Remediation:** Build time ruler with frame/time display. Difficulty: Medium.

### CHK-ANIM-1284 | Timeline Markers / Cue Points
**Inspection:** Can users place markers on the timeline for reference?
**Verdict:** FAIL
**Evidence:** `AnimationEventMarkers` exists in Blender script but no web-side marker system.
**Remediation:** Implement marker data model and timeline UI. Difficulty: Medium.

### CHK-ANIM-1285 | Multi-Track Timeline
**Inspection:** Does the timeline support multiple tracks (body, face, audio, markers)?
**Verdict:** FAIL
**Evidence:** No multi-track layout exists. The status bar shows body and face labels but not as separate tracks.
**Remediation:** Build multi-track timeline with vertical stacking. Difficulty: Very Hard.

### CHK-ANIM-1286 | Animation Recording (Pose-to-Keyframe)
**Inspection:** Can users record poses to keyframes by manipulating the avatar?
**Verdict:** FAIL
**Evidence:** No recording system, no pose capture, no keyframe insertion from viewport interaction.
**Remediation:** Implement pose recording with configurable sample rate. Difficulty: Hard.

### CHK-ANIM-1287 | Undo/Redo for Animation Edits
**Inspection:** Is there an undo/redo system for animation editing operations?
**Verdict:** FAIL
**Evidence:** No undo/redo system exists in the editor at all. No command pattern, no history stack.
**Remediation:** Implement command pattern with history stack for all editor operations. Difficulty: Hard.

### CHK-ANIM-1288 | Animation Clipboard (Copy/Paste Keyframes)
**Inspection:** Can keyframes be copied and pasted between frames/tracks?
**Verdict:** FAIL
**Evidence:** No clipboard system exists.
**Remediation:** Implement keyframe serialization and clipboard operations. Difficulty: Medium.

### CHK-ANIM-1289 | Procedural Idle Animation System
**Inspection:** Does a procedural idle animation system exist with blink, breathing, saccades, head drift?
**Verdict:** FAIL (on integration)
**Evidence:** `packages/render/src/idle-animation.ts` (152 lines): `IdleAnimator` class implements blink (with close/hold/open phases), breathing (jaw open via sine), eye saccades (random targets with lerp), and head drift (composite sine). The code is structurally sound. However, it is never instantiated anywhere in the editor. `AvatarScene.tsx` does not create or wire an `IdleAnimator`. No tests exist.
**Remediation:** Wire `IdleAnimator` to `AvatarScene`; add toggle in UI; add unit tests. Difficulty: Medium.

### CHK-ANIM-1290 | Personality Engine Integration
**Inspection:** Does the personality engine modify idle behavior based on profiles?
**Verdict:** FAIL (on integration)
**Evidence:** `packages/render/src/personality-engine.ts`: `PersonalityEngine` class with presets (confident, anxious, etc.) exists but is never imported or instantiated in any UI component. No tests.
**Remediation:** Wire to editor; add personality selector UI. Difficulty: Medium.

### CHK-ANIM-1291 | Audio-Reactive Avatar Behavior
**Inspection:** Does audio input drive avatar behavior (breathing, glow)?
**Verdict:** FAIL (on integration)
**Evidence:** `packages/render/src/audio-life-bridge.ts` (78 lines): `AudioLifeBridge` modulates breathing rate and emissive glow from audio frequency data. Never instantiated in any UI. No tests.
**Remediation:** Wire to editor with microphone/audio file input; add tests. Difficulty: Medium.

### CHK-ANIM-1292 | Speech-Driven Facial Animation
**Inspection:** Can speech audio drive facial animation (lip sync)?
**Verdict:** FAIL (on integration)
**Evidence:** `packages/ml-core/src/speech/voca-adapter.ts` (211 lines): Supports VOCA, Audio2Face, and FaceFormer backends via ONNX. Includes `arkitToFlameExpression()` mapping function. However, no model files are bundled, no UI exists to trigger speech animation, and the adapter is never imported in any render or editor code.
**Remediation:** Bundle a default model; wire to audio input; add UI controls. Difficulty: Very Hard.

### CHK-ANIM-1293 | Animation Controller - Body/Face Independent Blending
**Inspection:** Can body and face animations blend independently?
**Verdict:** FAIL (on integration)
**Evidence:** `packages/render/src/animation-controller.ts` lines 48-162: `AvatarAnimationController` correctly separates body clips (skeleton tracks) from face clips (morph target tracks) and plays them independently. However, it is never instantiated in `AvatarScene.tsx`. The `playBody()` and `playFace()` methods work in isolation but are dead code in the current editor.
**Remediation:** Wire `AvatarAnimationController` into `AvatarScene` render loop; connect to `AnimationPicker`. Difficulty: Medium.

### CHK-ANIM-1294 | Expression Preset Application
**Inspection:** Can expression presets be applied to the avatar?
**Verdict:** FAIL (on wiring)
**Evidence:** `packages/editor-web/src/panels/ExpressionPresets.tsx` exists and is rendered in the Face tab (App.tsx line 160-164). `handleExpressionPreset` (lines 107-115) updates `exprParams` state. However, `exprParams` is never passed to `AvatarScene` -- the scene component only receives `glbUrl`. Expression changes are stored in React state but never applied to the 3D viewport.
**Remediation:** Pass `exprParams` to `AvatarScene`; apply to morph targets in render loop. Difficulty: Medium.

### CHK-ANIM-1295 | Face Weight Real-Time Control
**Inspection:** Can individual ARKit blendshape weights be controlled in real-time?
**Verdict:** FAIL (on UI)
**Evidence:** `AvatarAnimationController.setFaceWeight()` (lines 125-132) and `setFaceWeights()` (lines 135-139) exist. No UI exposes these methods. The `FaceSliders` panel edits FLAME parameters, not ARKit weights.
**Remediation:** Add ARKit blendshape slider panel or wire FLAME params to ARKit weights. Difficulty: Medium.

### CHK-ANIM-1296 | Animation Clip Loading from CDN
**Inspection:** Can animation GLB files be loaded on demand from CDN?
**Verdict:** FAIL
**Evidence:** `AnimationPicker.tsx` line 15: `glbUrl: string` field exists on `AnimationClip` interface, but all default animations have `glbUrl: ''` (empty). No fetch/load logic exists.
**Remediation:** Implement GLB fetch + THREE.GLTFLoader for animation clips; populate CDN URLs. Difficulty: Medium.

### CHK-ANIM-1297 | Animation Thumbnail Generation
**Inspection:** Are animation thumbnails generated for the picker UI?
**Verdict:** FAIL
**Evidence:** `AnimationClip` interface has optional `thumbnail?: string` (line 17), but no thumbnail URLs exist and no generation pipeline exists.
**Remediation:** Build server-side thumbnail renderer (Blender headless or Three.js offscreen). Difficulty: Hard.

### CHK-ANIM-1298 | Look-At Controller
**Inspection:** Does a look-at controller exist for gaze direction?
**Verdict:** FAIL (on integration)
**Evidence:** `packages/render/src/look-at-controller.ts` file exists (not inspected in detail) but is never imported in editor components.
**Remediation:** Wire to editor; add gaze target selector. Difficulty: Medium.

### CHK-ANIM-1299 | Animation Timeline Keyboard Shortcuts
**Inspection:** Are keyboard shortcuts available for timeline navigation (spacebar play, arrow step)?
**Verdict:** FAIL
**Evidence:** No keyboard event handlers exist in `App.tsx` or any panel component for animation control.
**Remediation:** Add global keyboard event listeners for transport control. Difficulty: Low.

### CHK-ANIM-1300 | Animation Event System (Web)
**Inspection:** Can animation events fire callbacks at specific frames?
**Verdict:** FAIL
**Evidence:** No event system exists in the web animation controller. THREE.js has `AnimationMixer` events but they are not wired.
**Remediation:** Add event listeners on AnimationMixer for loop/finished events; build custom frame-based event system. Difficulty: Medium.

### CHK-ANIM-1301 | Timeline Snapping (Frame/Beat)
**Inspection:** Does the timeline support snapping to frames or audio beats?
**Verdict:** FAIL
**Evidence:** No timeline exists to snap to.
**Remediation:** Implement as part of timeline component. Difficulty: Medium.

### CHK-ANIM-1302 | Animation Clip Concatenation
**Inspection:** Can multiple animation clips be concatenated into a sequence?
**Verdict:** FAIL
**Evidence:** No sequencing or concatenation logic exists.
**Remediation:** Implement clip sequence data model with transition blending. Difficulty: Hard.

### CHK-ANIM-1303 | Animation Weight Painting Visualization
**Inspection:** Can bone weights be visualized on the mesh?
**Verdict:** FAIL
**Evidence:** No weight paint visualization exists in the web editor. Weight painting only exists in the Blender pipeline.
**Remediation:** Implement vertex color override shader showing bone influences. Difficulty: Hard.

### CHK-ANIM-1304 | Morph Target Direct Manipulation
**Inspection:** Can morph targets be directly manipulated by dragging on the mesh?
**Verdict:** FAIL
**Evidence:** No direct manipulation exists. Morph targets are only accessible via numeric sliders in FaceSliders panel.
**Remediation:** Implement viewport picking + drag-to-morph. Difficulty: Very Hard.

### CHK-ANIM-1305 | Animation Baking (Procedural to Keyframe)
**Inspection:** Can procedural animations be baked to keyframe data?
**Verdict:** FAIL
**Evidence:** No baking exists in web code. Baking only exists in Blender pipeline (`_bake_animation()`).
**Remediation:** Implement sampling of procedural animation state at fixed intervals to produce keyframe data. Difficulty: Hard.

### CHK-ANIM-1306 | Animation Import (GLB/FBX/BVH)
**Inspection:** Can external animation files be imported into the editor?
**Verdict:** FAIL
**Evidence:** No import UI, no file picker, no parser for animation-only files.
**Remediation:** Build file upload + THREE.GLTFLoader for GLB animations; add FBX/BVH parsers. Difficulty: Hard.

### CHK-ANIM-1307 | Lip Sync Timeline Track
**Inspection:** Is there a dedicated lip sync track on the timeline?
**Verdict:** FAIL
**Evidence:** No lip sync track, no viseme display, no phoneme alignment UI.
**Remediation:** Build phoneme detection + viseme mapping + timeline track. Difficulty: Very Hard.

### CHK-ANIM-1308 | Animation Preview Viewport Controls
**Inspection:** Does the viewport support animation-specific controls (ghost mesh, trajectory arc, bone display)?
**Verdict:** FAIL
**Evidence:** `AvatarScene.tsx` renders a basic 3D scene with no animation-specific viewport overlays.
**Remediation:** Add debug visualization options (skeleton overlay, motion trails, ghost frames). Difficulty: Hard.

### CHK-ANIM-1309 | Real-Time Performance Monitor for Animation
**Inspection:** Is there an FPS/performance overlay for animation playback?
**Verdict:** FAIL
**Evidence:** No FPS counter, no performance monitor, no stats panel. The `debug/spector-hook.ts` exists for GPU debugging but is not an animation performance monitor.
**Remediation:** Add THREE.js Stats or custom FPS/frame-time overlay. Difficulty: Low.

### CHK-ANIM-1310 | Animation Rig Validation (Web)
**Inspection:** Does the web editor validate that a loaded avatar has a compatible rig?
**Verdict:** FAIL
**Evidence:** `packages/server/src/export/mixamo-rig.ts` has `validateMixamoCompatibility()` (lines 75-108) but this is server-side only. No client-side validation exists when loading a GLB.
**Remediation:** Port validation to client; show warnings for incompatible rigs. Difficulty: Low.

---

## Summary Statistics

| Category | PASS | PARTIAL | FAIL | Total |
|----------|------|---------|------|-------|
| Section 6: Blender/Mixamo Pipeline (1211-1260) | 4 | 3 | 43 | 50 |
| Section 7: Timeline & Sequencer (1261-1310) | 0 | 0 | 50 | 50 |
| **Total** | **4** | **3** | **93** | **100** |

**Overall completion: 4% (PASS only) or 5.5% (PASS + half PARTIAL)**

---

## Difficulty Breakdown of Remediation

| Difficulty | Count | Estimated Total Effort |
|------------|-------|----------------------|
| Low | 14 | ~1-2 days each, ~20 days total |
| Medium | 28 | ~3-5 days each, ~110 days total |
| Hard | 32 | ~1-2 weeks each, ~320 days total |
| Very Hard | 19 | ~2-4 weeks each, ~570 days total |

**Total estimated effort: ~1020 developer-days (~4 FTEs for 12 months)**

---

## Critical Path Items (Must-Fix for Any Timeline Feature)

1. **Wire existing animation controller to AvatarScene** -- Without this, nothing works (CHK-ANIM-1293)
2. **Populate animation GLB URLs** -- All 10 default animations have empty URLs (CHK-ANIM-1296)
3. **Wire expression params to viewport** -- exprParams state exists but is never applied (CHK-ANIM-1294)
4. **Build minimal timeline component** -- The current "timeline" is a label bar (CHK-ANIM-1261)
5. **Add transport control handlers** -- Play button exists but has no onClick (CHK-ANIM-1280)

---

## Key Files Audited

| File | Lines | Role | Status |
|------|-------|------|--------|
| `packages/render/src/animation-controller.ts` | 162 | Body/face animation blending | Code exists, never wired |
| `packages/render/src/idle-animation.ts` | 152 | Procedural idle (blink/breathe/saccade) | Code exists, never wired |
| `packages/render/src/audio-life-bridge.ts` | 78 | Audio-reactive behavior | Code exists, never wired |
| `packages/render/src/personality-engine.ts` | ~100 | Personality-driven idle bias | Code exists, never wired |
| `packages/editor-web/src/panels/AnimationPicker.tsx` | 101 | Animation clip browser UI | Renders, but empty GLB URLs |
| `packages/editor-web/src/App.tsx` | 341 | Editor shell with "timeline" bar | Timeline is static label bar |
| `packages/server/src/export/mixamo-rig.ts` | 126 | FLAME-to-Mixamo bone mapping | Data only, no runtime use |
| `packages/server/src/transfer/expression-retarget.ts` | 144 | Expression transfer engine | Untested, server-only |
| `packages/ml-core/src/speech/voca-adapter.ts` | 211 | Speech-driven facial animation | Untested, no model bundled |
| `scripts/blender/metahuman_automation_stack.py` | ~2130 | Full Blender pipeline | Extensive but 0 tests |
| `scripts/blender/setup/setup_env.py` | 253 | Blender environment provisioner | Untested |
| `scripts/blender/flame_to_glb.py` | ~380 | FLAME mesh to rigged GLB | Server-side only |
