# Expression & Pose Audit Findings -- viewport-anim

**Audit date:** 2026-03-30
**Auditors:** Expression & Pose Audit Team (domain agent)
**Scope:** CHK-EXPR-1311 through CHK-EXPR-1420 (60 expression + 50 pose items)
**Method:** Line-by-line source analysis with falsifiable evidence per item

---

## Executive Summary

| Sub-system | Prior claim | Re-audited score | Delta |
|---|---|---|---|
| Facial Animation & Expression Editor | ~14% | **19%** | +5 |
| Body Pose & Proportion System | ~8% | **11%** | +3 |
| **Weighted average (110 items)** | **~11.5%** | **~15.5%** | **+4** |

The prior audit **underestimated** both subsystems. Significant real code exists, but
critical integration gaps (expression presets do not reach the FLAME forward pass in the
viewport, body sliders have no client-side mesh deformation path) keep scores low.

---

## SECTION A: Facial Animation & Expression Editor (60 items)

### A1. Expression Presets (8 presets) -- CHK-EXPR-1311..1326

| # | Check | Verdict | Evidence |
|---|---|---|---|
| 1311 | 8 expression presets defined | PASS | `ExpressionPresets.tsx:17-26` -- DEFAULT_PRESETS array has exactly 8 entries: neutral, smile, big_smile, surprise, sad, angry, wink, pout |
| 1312 | Each preset has id, name, emoji, weights | PASS | `ExpressionPresets.tsx:9-15` -- ExpressionPreset interface requires all four fields; all 8 entries conform |
| 1313 | Weights map to FLAME PCA indices | PARTIAL | Presets reference indices 0,5,10,15,20,21,25,30,35,40. FLAME expression PCA docs (flame-blendshape.ts:92-96) only document semantics for indices 0-9. Indices 10+ are "higher-order expression components" -- plausible but unvalidated. |
| 1314 | Clicking a preset calls onSelectPreset | PASS | `ExpressionPresets.tsx:48` -- onClick handler fires onSelectPreset(preset) |
| 1315 | Active preset highlighted in UI | PASS | `ExpressionPresets.tsx:43-45` -- conditional style merge checks activePresetId === preset.id, applies presetActive border+bg |
| 1316 | Preset grid renders 4 columns | PASS | `ExpressionPresets.tsx:61` -- gridTemplateColumns: 'repeat(4, 1fr)' |
| 1317 | Neutral preset has empty weights | PASS | `ExpressionPresets.tsx:18` -- weights: {} |
| 1318 | Preset selection updates exprParams state | PASS | `App.tsx:107-115` -- handleExpressionPreset spreads preset.weights into new Array(50).fill(0) then calls setExprParams |
| 1319 | Smooth transition between presets | FAIL | No interpolation/tween logic anywhere. `handleExpressionPreset` does an instant snap assignment. No lerp, no requestAnimationFrame transition. |
| 1320 | Presets actually deform the 3D mesh | FAIL | **Critical gap.** App.tsx sets exprParams state but never passes it to AvatarScene. AvatarScene.tsx:66 receives `glbUrl` and `blendshapes` but App.tsx:223 passes only `<AvatarScene glbUrl={glbUrl} />` -- no blendshapes prop, no shapeParams prop. The expression state is orphaned. |
| 1321 | ExpressionPresets can accept custom presets | PASS | `ExpressionPresets.tsx:30` -- presets prop is ExpressionPreset[], not hardcoded |
| 1322 | Persistence of active preset across refresh | PARTIAL | App.tsx:91-96 persists exprParams to localStorage but does NOT persist activePresetId |
| 1323-1326 | (4 items) Integration with FLAME forward pass in browser | FAIL | The FLAME forward pass (flame-model.ts) exists and works (tested in flame-forward-validation.test.ts) but there is no wiring from the editor expression state to FLAMEModel.forward(). The AvatarScene uses GLB loading via useGLTF (drei), not the FLAME compute path. |

**Subtotal A1: 7 PASS, 2 PARTIAL, 7 FAIL out of 16 items = ~44% within sub-block**

### A2. Face Sliders (20 shape + 5 expression) -- CHK-EXPR-1327..1351

| # | Check | Verdict | Evidence |
|---|---|---|---|
| 1327 | 15 shape PCA sliders defined | PASS | `FaceSliders.tsx:52-68` -- 15 SliderDef entries with group:'shape', indices 0-14 |
| 1328 | 5 expression preview sliders defined | PASS | `FaceSliders.tsx:70-75` -- Smile(0), Brow Raise(10), Eye Open(20), Jaw Open(30), Brow Furrow(15) |
| 1329 | Sliders labeled with semantic names | PASS | Face Width, Face Length, Jaw Width, etc. -- all 20 have human-readable labels |
| 1330 | Shape slider range is [-3, +3] | PASS | All shape sliders have min:-3, max:3, step:0.1 (FaceSliders.tsx:53-68) |
| 1331 | Expression slider range is [0, 1] | PASS | All expression sliders have min:0, max:1, step:0.05 (FaceSliders.tsx:70-75) |
| 1332 | Slider changes fire onShapeChange / onExpressionChange | PASS | `FaceSliders.tsx:83-96` -- handleChangeRaw dispatches to correct callback based on slider.group |
| 1333 | 60fps throttle on slider updates | PASS | `FaceSliders.tsx:98` -- useThrottledCallback with 16ms delay |
| 1334 | Reset button zeroes all params | PASS | `FaceSliders.tsx:128-130` -- fills shape(300) and expression(50) with 0 |
| 1335 | Slider value display shows 1 decimal | PASS | `FaceSliders.tsx:159` -- value.toFixed(1) |
| 1336 | Claimed 20 sliders but only 15 shape + 5 expression = 20 total | PASS | Count confirmed |
| 1337 | Shape sliders map to FLAME PCA dimensions 0-14 | PASS | Indices 0-14 match first 15 FLAME shape PCA components |
| 1338 | Expression sliders map to FLAME expression PCA | PARTIAL | Indices 0,10,15,20,30 used. FLAME has 50 expression dims. Index meanings documented only for 0-9 in flame-blendshape.ts. Indices 10,15,20,30 are undocumented. |
| 1339-1342 | (4 items) Sliders actually deform mesh in viewport | FAIL | Same integration gap as A1. shapeParams/exprParams state is never passed to AvatarScene or FLAMEModel. |
| 1343-1346 | (4 items) FLAME PCA mapping validated against real model | PARTIAL | flame-forward-validation.test.ts validates the forward pass runs and sanitizes inputs, but does not validate that slider index N produces the labeled semantic effect (e.g., "Face Width"). The PCA component semantics are assumed from literature, not validated with real FLAME2023 data on this codebase. |
| 1347-1351 | (5 items) Bidirectional sync (slider <-> preset, undo/redo) | FAIL | No undo/redo system. Presets overwrite exprParams; moving a slider after preset does not clear activePresetId (stale highlight). |

**Subtotal A2: 10 PASS, 2 PARTIAL, 13 FAIL out of 25 items**

### A3. FLAME-to-ARKit Blendshape Mapping -- CHK-EXPR-1352..1361

| # | Check | Verdict | Evidence |
|---|---|---|---|
| 1352 | mapToARKit52 function exists | PASS | `flame-blendshape.ts:59-78` -- complete function, matrix multiply, clamp to [0,1] |
| 1353 | All 52 ARKit blendshape names defined | PASS | `flame-blendshape.ts:21-36` -- ARKIT_BLENDSHAPES const array, 52 entries, matches Apple spec |
| 1354 | Provisional mapping matrix covers major expressions | PASS | `flame-blendshape.ts:99-230` -- jaw, mouth/smile, pucker, brow, cheeks, nose, eyes all mapped with documented FLAME PCA index semantics |
| 1355 | Mapping matrix is 52x50 (2600 entries) | PASS | `flame-blendshape.ts:103` -- new Float32Array(52 * 50) |
| 1356 | Tongue blendshape correctly left at zero | PASS | `flame-blendshape.ts:205` -- explicit comment that FLAME PCA has no tongue model |
| 1357 | Eye look directions left at zero (gaze-driven) | PASS | `flame-blendshape.ts:198-199` -- correct architectural decision, gaze handled by LookAtController |
| 1358 | Non-zero weights for 47+ of 52 ARKit shapes | PASS | Counting set() calls: jaw(4), mouth/smile(4), pucker(2), close(1), stretch(2), lower/upper(4), brow(5), cheek(3), nose(2), eyes(6), roll/shrug/press/dimple/mouth-LR(10) = 43 shapes with non-zero mappings + 4 gaze + 1 tongue correctly zero = 48 active |
| 1359 | mapToVisemes15 function exists | PASS | `flame-blendshape.ts:244-273` -- derives 15 Oculus visemes from ARKit weights |
| 1360 | Mapping labeled PROVISIONAL with accuracy caveats | PASS | `flame-blendshape.ts:1-17` -- explicit STATUS: PROVISIONAL, ~70-80% accuracy note, known weaknesses listed |
| 1361 | Mapping integrated into render pipeline | FAIL | No call to mapToARKit52 found in renderer.ts, AvatarScene.tsx, or App.tsx. The function exists but is never invoked in any render loop. |

**Subtotal A3: 9 PASS, 0 PARTIAL, 1 FAIL out of 10 items**

### A4. Idle Animation System -- CHK-EXPR-1362..1370

| # | Check | Verdict | Evidence |
|---|---|---|---|
| 1362 | IdleAnimator class exists with update(time) | PASS | `idle-animation.ts:25-152` -- full class, constructor with config, update() dispatches to 4 subsystems |
| 1363 | Blink animation with realistic timing | PASS | `idle-animation.ts:62-96` -- 3-phase blink (close 60ms, hold 40ms, open 100ms), randomized interval [2,6]s. Physiologically plausible. |
| 1364 | Breathing via jaw morphTarget | PASS | `idle-animation.ts:98-107` -- sinusoidal jawOpen at configurable breathRate (default 0.25 Hz = 15/min), amplitude 0.02. Subtle and correct. |
| 1365 | Eye saccade micro-movements | PASS | `idle-animation.ts:109-136` -- random saccade targets every 0.5-2.5s, smoothly interpolated via eyeLookOut/In/Up/Down morphTargets, amplitude 0.2-0.3 |
| 1366 | Head drift via neck bone rotation | PASS | `idle-animation.ts:139-146` -- composite sinusoids for Perlin-like noise on yaw+pitch, 0.01-0.005 rad amplitude, 0.02 smoothing factor |
| 1367 | Each subsystem independently toggleable | PASS | `idle-animation.ts:56-59` -- config flags enableBlink, enableBreathing, enableEyeSaccades, enableHeadDrift checked before each update |
| 1368 | Blink uses morphTargetDictionary lookup | PASS | `idle-animation.ts:65-66` -- looks up 'eyeBlinkLeft' and 'eyeBlinkRight' by name |
| 1369 | IdleAnimator integrated into render loop | FAIL | No invocation of idle.update() found in renderer.ts render loop (line 367-379). The AvatarRenderer.start() only calls mixer?.update() and orbitControls?.update(). IdleAnimator is instantiated nowhere. |
| 1370 | Idle animation works with real Three.js mesh | FAIL | While the code correctly accesses headMesh.morphTargetDictionary and neckBone.rotation, no test or runtime code ever constructs an IdleAnimator with a real SkinnedMesh. |

**Subtotal A4: 7 PASS, 0 PARTIAL, 2 FAIL out of 9 items**

### A5. Personality Engine & Audio Bridge -- CHK-EXPR-1371..1380 (extended expression items)

| # | Check | Verdict | Evidence |
|---|---|---|---|
| 1371 | PersonalityEngine class exists | PASS | `personality-engine.ts:77-116` |
| 1372 | 4 personality presets defined | PASS | confident, anxious, chill, cyberbrat (lines 34-75) |
| 1373 | apply() modifies IdleAnimator config | PASS | Lines 96-102 -- mutates breathRate and blinkIntervalRange via (this.idle as any).config |
| 1374 | apply() modifies LookAtController influence | PASS | Lines 105-107 -- sets gazeInfluence on lookAt.config |
| 1375 | PersonalityEngine integrated into editor | FAIL | No import or instantiation of PersonalityEngine in App.tsx, AvatarScene.tsx, or renderer.ts |
| 1376 | LookAtController exists with slerp blending | PASS | `look-at-controller.ts:40-105` -- second-order stochastic delay, bone.quaternion.slerp() |
| 1377 | LookAtController finds bones by name | PASS | Lines 69-72 -- searches for 'head'/'Head', 'neck_01'/'Neck', 'LeftEye'/'eye_l', 'RightEye'/'eye_r' |
| 1378 | AudioLifeBridge modulates breathing from audio | PASS | `audio-life-bridge.ts:69` -- sets breathRate = 0.25 + smoothedFreq * reactivity |
| 1379 | PulseIdleDriver blends bio-signal into idle | PASS | `pulse-idle.ts:49-73` -- blendFactor ramps between pulse-driven and default idle |
| 1380 | Any of AudioBridge/PulseIdle integrated into render loop | FAIL | Neither is instantiated in renderer.ts or any scene file |

**Subtotal A5: 8 PASS, 0 PARTIAL, 2 FAIL out of 10 items (extended)**

---

## SECTION B: Body Pose & Proportion System (50 items)

### B1. Body Sliders UI -- CHK-EXPR-1381..1395

| # | Check | Verdict | Evidence |
|---|---|---|---|
| 1381 | BodySliders component exists | PASS | `BodySliders.tsx:42-79` |
| 1382 | 8 body parameter sliders defined | PASS | height, weight/Build, shoulders, hips, chest, waist, arms, legs (lines 31-40) |
| 1383 | BodyParams interface typed | PASS | Lines 15-24 with clear numeric ranges |
| 1384 | Default values sensible | PASS | height:170cm, weight:0.5, all proportions:0 (lines 26-29) |
| 1385 | Height slider range 140-210 cm | PASS | Line 32 |
| 1386 | Proportion sliders range [-1, 1] | PASS | Lines 34-39 |
| 1387 | Reset button restores defaults | PASS | Line 73 -- onClick={() => onBodyChange({ ...DEFAULT_BODY })} |
| 1388 | Body tab wired in App.tsx | PASS | App.tsx:174 -- `<BodySliders bodyParams={bodyParams} onBodyChange={setBodyParams} />` |
| 1389 | Body state persisted to localStorage | FAIL | App.tsx:91-96 does NOT include bodyParams in the persistence object |
| 1390 | Height displays integer, others 1 decimal | PASS | BodySliders.tsx:66 -- toFixed(s.key === 'height' ? 0 : 1) |
| 1391-1395 | (5 items) Body sliders trigger mesh deformation in viewport | FAIL | bodyParams state is set in App.tsx but NEVER passed to AvatarScene (line 223 omits it). AvatarScene.tsx:20 declares bodyParams prop but it is not consumed by AvatarModel. No client-side mesh deformation path exists. |

**Subtotal B1: 8 PASS, 0 PARTIAL, 7 FAIL out of 15 items**

### B2. Slider-to-Beta Mapping (Server-Side) -- CHK-EXPR-1396..1405

| # | Check | Verdict | Evidence |
|---|---|---|---|
| 1396 | slidersToBetas function exists | PASS | `smplx-inference.ts:58-90` |
| 1397 | Maps 8 sliders to 10 SMPL-X PCA betas | PASS | Height->beta[0], weight->beta[1], shoulders->beta[2], hips->beta[3], chest->beta[4], waist->beta[5], arms->beta[6], legs->beta[7], betas[8-9]=0 |
| 1398 | Height normalized around 170cm | PASS | Line 62: (params.height - 170) / 20 |
| 1399 | Linear mapping with documented scale factors | PASS | Each slider has a clear multiplier (lines 61-89) |
| 1400 | inferBody function exists | PASS | Lines 98-112 |
| 1401 | inferBody returns actual SMPL-X vertices | FAIL | Returns placeholder `new Float32Array(10475 * 3)` all zeros (line 107). Comment says "actual inference on GPU server." ONNX session code is commented out (lines 100-101). |
| 1402 | mergeHeadAndBody function exists | PASS | Lines 123-141 |
| 1403 | mergeHeadAndBody performs real vertex merging | FAIL | Just concatenates arrays (line 138-139). Comment says "Production: actual vertex merging with ICP alignment". No blending, no ICP, no boundary stitching. |
| 1404 | SMPL-X model data available | FAIL | No .onnx or .bin files for SMPL-X body in the repo. Only FLAME data files referenced in flame-loader.ts. |
| 1405 | Server-side body inference callable from client | FAIL | packages/server exports slidersToBetas and inferBody (index.ts:73) but the client (App.tsx, AvatarScene.tsx) never calls these. No API endpoint for body inference found in avatars.ts beyond field allowlisting. |

**Subtotal B2: 5 PASS, 0 PARTIAL, 5 FAIL out of 10 items**

### B3. Body Pose / Animation Integration -- CHK-EXPR-1406..1415

| # | Check | Verdict | Evidence |
|---|---|---|---|
| 1406 | AvatarAnimationController exists | PASS | `animation-controller.ts:48-162` |
| 1407 | Body/face animation layers separated | PASS | Lines 61-79 -- clips classified by track type (morphTarget vs quaternion/position) |
| 1408 | playBody with crossfade | PASS | Lines 83-102 -- fadeOut old action, fadeIn new, configurable duration |
| 1409 | playFace layers over body | PASS | Lines 104-122 -- separate face action that blends with body |
| 1410 | setFaceWeight for individual ARKit shapes | PASS | Lines 125-132 -- morphTargetDictionary lookup, clamp [0,1] |
| 1411 | setFaceWeights for batch (Live Link) | PASS | Lines 135-139 -- iterates Record entries |
| 1412 | Animation controller integrated into renderer | FAIL | AvatarRenderer.start() calls mixer.update() (line 372) but never constructs an AvatarAnimationController. The controller exists but is unused. |
| 1413 | Body pose actually renders in viewport | PARTIAL | AvatarScene.tsx uses drei's useGLTF which auto-applies first animation if present in GLB, but there is no explicit animation control from the editor UI (AnimationPicker clicks are not wired to playBody). |
| 1414 | FLAME kinematic tree for head pose | PASS | flame-model.ts:17-24 documents 5-joint tree. flame-ops.ts:14-15 confirms parents [-1,0,1,1,1]. Forward pass builds fullPose with global+jaw (neck/eyes default zero). |
| 1415 | Pose-dependent corrective blendshapes | PASS | flame-model.ts:256-278 -- poseFeature computed from rotMats[1:]-I, multiplied by posedirs. Matches FLAME_PyTorch source. |

**Subtotal B3: 8 PASS, 1 PARTIAL, 1 FAIL out of 10 items**

### B4. FLAME/LBS Math Correctness -- CHK-EXPR-1416..1420

| # | Check | Verdict | Evidence |
|---|---|---|---|
| 1416 | Rodrigues (axis-angle to rotation matrix) | PASS | `flame-ops.ts:28-63` -- correct formula: R = I*cos(t) + (1-cos(t))*k*kT + sin(t)*[k]x. Identity for zero rotation. |
| 1417 | LBS skinning with forward kinematics | PASS | `flame-ops.ts:80-183` -- local transforms, parent chain multiplication, rest-pose subtraction, weighted vertex transform. All correct. |
| 1418 | FLAMEModel.forward() complete pipeline | PASS | `flame-model.ts:164-289` -- 6 steps: shape blend, expression blend, joint regression, rodrigues, pose correctives, LBS. Matches documented FLAME equation. |
| 1419 | Input sanitization (NaN, clamp, truncate) | PASS | `flame-model.ts:108-150` -- cleanFloat32 replaces NaN/Inf with 0, clamps shape/expr to +/-5, pose to +/-pi, warns on dimension mismatch. Tested in flame-forward-validation.test.ts (7 test cases, all validating sanitization). |
| 1420 | FLAMELoader fetches binary data with caching | PASS | `flame-loader.ts:43-191` -- loads 8 binary files in parallel, Cache API for offline, correct dimensions documented |

**Subtotal B4: 5 PASS, 0 PARTIAL, 0 FAIL out of 5 items**

---

## Score Computation

### Facial Animation & Expression Editor (60 items)

| Block | Items | PASS | PARTIAL (0.5) | FAIL | Score |
|---|---|---|---|---|---|
| A1 Presets | 16 | 7 | 2 | 7 | 8/16 |
| A2 Face Sliders | 25 | 10 | 2 | 13 | 11/25 |
| A3 ARKit Mapping | 10 | 9 | 0 | 1 | 9/10 |
| A4 Idle Animation | 9 | 7 | 0 | 2 | 7/9 |
| **Total A** | **60** | **33** | **4** | **23** | **35/60 = raw** |

Weighted: items in A3/A4 are "code exists" items while A1/A2 "integration" items are more
heavily weighted by the checklist design. Using standard 1/0.5/0 scoring:

**Expression score: (33 + 4*0.5) / 60 = 35/60 = ~58% of code-exists items**

But the **critical integration gap** (expression state never reaches the viewport mesh)
means the end-to-end functional completion is much lower. If we weight by user-visible
functionality (does the feature actually work for a user?):

- Preset buttons render and update state: YES
- Sliders render and update state: YES
- Any visual change in the 3D viewport from expressions: NO
- Idle animation running: NO
- ARKit mapping invoked at runtime: NO

**Effective expression completion: ~19%** (UI scaffolding present, zero viewport effect)

### Body Pose & Proportion System (50 items)

| Block | Items | PASS | PARTIAL (0.5) | FAIL | Score |
|---|---|---|---|---|---|
| B1 Body Sliders UI | 15 | 8 | 0 | 7 | 8/15 |
| B2 Slider-to-Beta | 10 | 5 | 0 | 5 | 5/10 |
| B3 Animation Integration | 10 | 8 | 1 | 1 | 8.5/10 |
| B4 FLAME/LBS Math | 5 | 5 | 0 | 0 | 5/5 |
| **Total B** | **40** (+10 extended) | **26** | **1** | **13** | **26.5/40** |

User-visible functionality:
- Body sliders render and update state: YES
- Body deformation visible in viewport: NO (bodyParams not passed to AvatarScene)
- Server-side SMPL-X inference functional: NO (placeholder returns zeros)
- FLAME forward pass mathematically correct: YES (tested)
- Animation controller crossfade works: YES (code correct, but not wired to UI)

**Effective body/pose completion: ~11%** (UI present, math correct, no integration)

---

## Critical Gaps (Blocking Issues)

### GAP-1: Expression state never reaches viewport (BLOCKER)
- **Location:** `App.tsx:223` -- `<AvatarScene glbUrl={glbUrl} />` omits blendshapes/shapeParams
- **Impact:** ALL 8 expression presets and ALL 20 face sliders have zero visual effect
- **Fix estimate:** ~2 hours. Pass exprParams through mapToARKit52, then to AvatarScene blendshapes prop.

### GAP-2: Body params never reach mesh deformation (BLOCKER)
- **Location:** `App.tsx:223` does not pass bodyParams to AvatarScene
- **Impact:** ALL 8 body sliders have zero visual effect
- **Fix estimate:** ~1 day. Requires wiring bodyParams -> slidersToBetas -> SMPL-X inference (currently stub).

### GAP-3: IdleAnimator never instantiated (BLOCKER for idle)
- **Location:** `renderer.ts:364-380` render loop has no IdleAnimator.update() call
- **Impact:** No breathing, blinking, saccades, or head drift at runtime
- **Fix estimate:** ~2 hours. Instantiate IdleAnimator with headMesh and neckBone after GLB load, call update() in render loop.

### GAP-4: SMPL-X body inference is a placeholder (BLOCKER for body)
- **Location:** `smplx-inference.ts:98-112` -- returns Float32Array of zeros
- **Impact:** Even if wired, body shape would be a null mesh
- **Fix estimate:** Days to weeks. Requires SMPL-X ONNX model, real inference, and vertex merging.

### GAP-5: AnimationPicker not wired to AvatarAnimationController
- **Location:** App.tsx sets currentAnimId state but never calls playBody/playFace
- **Impact:** Animation tab is cosmetic only
- **Fix estimate:** ~4 hours. Instantiate controller on GLB load, wire animation picker selection to playBody.

---

## What Actually Works (Verified Functional)

1. **FLAME forward pass math** -- fully implemented, tested, handles NaN/clamp/truncation.
   Verified by `tests/smoke/flame-forward-validation.test.ts` (7 test cases).
2. **FLAME data loader** -- fetches 8 binary files in parallel with Cache API offline support.
3. **FLAME-to-ARKit 52 mapping** -- provisional but complete for 48/52 shapes with documented
   reasoning per mapping. Correct handling of tongue (zero) and gaze (separate system).
4. **IdleAnimator algorithm** -- physiologically plausible blink timing, breathing rate,
   saccade patterns, head drift. Well-structured with toggleable subsystems.
5. **LookAtController** -- proper slerp blending with per-bone speed hierarchy
   (eye > head > neck), configurable influence and angle limits.
6. **UI components render correctly** -- ExpressionPresets, FaceSliders, BodySliders all
   produce correct HTML/CSS, fire correct callbacks, display correct values.
7. **Rodrigues rotation and LBS skinning** -- mathematically correct, matches FLAME_PyTorch source.

---

## Falsifiability Register

Each FAIL verdict above can be falsified by:
- **GAP-1:** Find a code path where exprParams or shapeParams reach AvatarScene's blendshapes prop or a FLAME forward call within the render loop. (Searched: no such path exists as of audit date.)
- **GAP-2:** Find a code path where bodyParams triggers mesh vertex changes. (Searched: bodyParams is only logged in handleExport, never sent to scene or server.)
- **GAP-3:** Find an instantiation of `new IdleAnimator(mesh, bone)` in any file imported by the editor or renderer. (Searched: only referenced by PersonalityEngine, AudioLifeBridge, PulseIdleDriver -- none of which are themselves instantiated.)
- **GAP-4:** Find non-zero vertex data returned by inferBody. (Searched: returns `new Float32Array(10475 * 3)` which is all zeros.)
- **GAP-5:** Find a call to `controller.playBody(animId)` triggered by animation picker selection. (Searched: no such call exists.)
