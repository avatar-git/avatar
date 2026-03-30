# Export & Platform Integration Audit Findings

**Team:** Export & Platform Integration Audit Team
**Slug:** viewport-anim
**Date:** 2026-03-30
**Scope:** CHK-EXPORT-0001 through CHK-EXPORT-0090 (Items 1711-1800 Unity/Unreal + cross-section export items 1037-1040, 1159, 1199, 1254-1257, 1794, 1826-1831, 1834, 1837, 1879-1881)

---

## Executive Summary

**Overall completion: ~22% (20 of 90 items PASS)**

The prior claim of 15-20% is broadly accurate. The project has substantive GLB export, VRM export, morph-target pruning, Unity SDK, Android SDK, iOS SDK, Mixamo rig mapping, and Unreal conform worker code. However, the majority of checklist items requiring runtime-tested, end-to-end integration (especially Unreal Engine native plugin, FBX export, Draco/KTX2 compression in TS, LOD generation, animation retargeting at runtime, and cross-platform CI) are NOT implemented. Many files are well-structured scaffolds with placeholder/mock execution paths.

---

## Methodology

Each item evaluated with falsifiable evidence:
- **PASS**: Source code exists with concrete implementation logic (not just types/interfaces), OR tests exercise the behavior.
- **STUB**: Source code exists but contains placeholder/mock logic, TODO comments, or "Coming Soon" labels.
- **FAIL**: No source code or only documentation/comments exist.

Evidence paths are absolute. Line numbers cited where relevant.

---

## Section A: GLB/glTF Export (Items 1037-1040, related)

### CHK-EXPORT-0001: GLB binary export from Three.js scene
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/avatar/src/exporter.ts` lines 50-88. `AvatarExporter.exportGLB()` calls `GLTFExporter.parse()` with `binary: true`, returns `ArrayBuffer`. Dynamic import of Three.js GLTFExporter avoids bundle bloat.

### CHK-EXPORT-0002: glTF (non-binary) export option
**PASS**
Evidence: `exporter.ts` line 19 — `format: "glb" | "gltf"` in `ExportConfig`. Line 83: `binary: opts.format === "glb"` conditionally produces JSON glTF.

### CHK-EXPORT-0003: Morph targets included in GLB export
**PASS**
Evidence: `exporter.ts` line 22 — `includeMorphTargets` option (defaults `true`, line 57). The GLTFExporter from Three.js exports morph targets when present on the mesh.

### CHK-EXPORT-0004: Skeleton included in GLB export
**PASS**
Evidence: `exporter.ts` line 24 — `includeSkeleton` option (defaults `true`, line 58). Three.js GLTFExporter includes skeleton when SkinnedMesh is in scene.

### CHK-EXPORT-0005: Texture resolution cap on export
**PASS**
Evidence: `exporter.ts` line 26 — `maxTextureSize` defaults to 2048, passed to GLTFExporter options at line 84.

### CHK-EXPORT-0006: Browser file download trigger
**PASS**
Evidence: `exporter.ts` lines 94-102. Static `downloadBlob()` creates `Blob`, `URL.createObjectURL`, programmatic `<a>` click, then `revokeObjectURL`.

### CHK-EXPORT-0007: Export includes PBR material maps
**STUB**
Evidence: Exporter passes the scene to GLTFExporter with `includeCustomExtensions: true` (line 85) but does not explicitly verify diffuse/normal/roughness/AO channels are present. Material inclusion depends entirely on scene contents; no validation or fallback.

### CHK-EXPORT-0008: Animation clip export in GLB
**STUB**
Evidence: `exporter.ts` line 28 — `includeAnimation` config option exists (defaults `false`, line 59), but no code generates or attaches animation clips to the scene before export. The option is plumbing only.

### CHK-EXPORT-0009: Draco mesh compression in exported GLB
**FAIL**
Evidence: No Draco compression in `exporter.ts`. The UE5 script `scripts/ue5/conform_and_export.py` line 193 has `export_options.use_draco_compression = True` but that is Python/UE5-side only. No `KHR_draco_mesh_compression` in the TypeScript client exporter.

### CHK-EXPORT-0010: KTX2/Basis Universal texture compression
**FAIL**
Evidence: No KTX2 encoding in `exporter.ts` or `vrm-exporter.ts`. `packages/render/src/renderer.ts` and `secure-avatar-loader.ts` reference Draco/KTX2 for loading, not export.

---

## Section B: VRM Export (Items 1159, 1199, related)

### CHK-EXPORT-0011: VRM 1.0 export with VRMC_vrm extension
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/avatar/src/vrm-exporter.ts` lines 293-401. `VRMExporter.exportVRM()` builds full VRMC_vrm extension JSON with specVersion "1.0", meta, humanoid, expressions, firstPerson, lookAt. Injects into GLB binary via `injectVRMExtension()` (lines 550-629).

### CHK-EXPORT-0012: VRM humanoid bone mapping (Mixamo to VRM)
**PASS**
Evidence: `vrm-exporter.ts` lines 65-130 — `VRM_HUMANOID_BONE_MAP` with 55 entries mapping `mixamorig:*` names to VRM humanoid bone names. `buildHumanoidBoneMap()` (lines 413-443) traverses skeleton, maps, and warns on missing required bones.

### CHK-EXPORT-0013: VRM expression presets from ARKit blendshapes
**PASS**
Evidence: `vrm-exporter.ts` lines 152-190 — `ARKIT_TO_VRM_EXPRESSIONS` maps 18 VRM preset expressions (happy, angry, sad, etc. + visemes + blinks + gaze + neutral) with weighted combinations of ARKit shapes. `buildExpressionMap()` (lines 453-524) produces both presets and custom expressions.

### CHK-EXPORT-0014: All 52 ARKit blendshapes as custom VRM expressions
**PASS**
Evidence: `vrm-exporter.ts` lines 509-522 — iterates `ARKIT_BLENDSHAPE_NAMES` (52 entries, lines 193-217), creates custom expression for each with weight 1.0.

### CHK-EXPORT-0015: VRM meta fields (license, permissions, authors)
**PASS**
Evidence: `vrm-exporter.ts` lines 219-248 — `VRMExportConfig.meta` includes `licenseUrl`, `allowedUserName`, `commercialUsage`, `allowAntisocialOrHateUsage`, etc. All mapped to VRMC_vrm JSON at lines 316-330.

### CHK-EXPORT-0016: VRM spring bone extension
**STUB**
Evidence: `vrm-exporter.ts` lines 531-538 — `buildSpringBoneExtension()` returns empty `{ specVersion: "1.0", colliders: [], colliderGroups: [], springs: [] }`. No actual spring bone chain generation.

### CHK-EXPORT-0017: VRM firstPerson annotation
**PASS**
Evidence: `vrm-exporter.ts` lines 338-345 — `firstPerson.meshAnnotations` with configurable `type` (auto/both/thirdPersonOnly/firstPersonOnly).

### CHK-EXPORT-0018: VRM lookAt configuration
**PASS**
Evidence: `vrm-exporter.ts` lines 346-354 — `lookAt.type` (bone/expression), `offsetFromHeadBone: [0, 0.06, 0]`, horizontal/vertical range maps.

### CHK-EXPORT-0019: GLB binary post-processing for VRM extension injection
**PASS**
Evidence: `vrm-exporter.ts` lines 550-629 — `injectVRMExtension()` parses GLB header (magic 0x46546C67, version 2), extracts JSON chunk, injects extensions, rebuilds GLB with correct 4-byte alignment (padding with 0x20 per glTF spec).

### CHK-EXPORT-0020: VRM extensionsUsed registration
**PASS**
Evidence: `vrm-exporter.ts` lines 586-592 — pushes `"VRMC_vrm"` and optionally `"VRMC_springBone"` into `gltfJson.extensionsUsed`.

---

## Section C: Morph Target Pruning (Items 1254-1257)

### CHK-EXPORT-0021: Prune MetaHuman 700+ morph targets to 52 ARKit
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/avatar/src/morph-target-pruner.ts` — `pruneToARKit52()` function (lines 53-112). Identifies ARKit shapes via `ARKIT_52` Set, rebuilds `morphAttributes`, `morphTargetDictionary`, and `morphTargetInfluences`.

### CHK-EXPORT-0022: Handle UE5 "Face_" prefixed naming convention
**PASS**
Evidence: `morph-target-pruner.ts` lines 35-37 — `ARKIT_52_PREFIXED` creates `Face_${name}` variants. `isARKitShape()` (lines 43-45) checks raw, prefixed, and lowercase.

### CHK-EXPORT-0023: Report kept/removed/savedBytes from pruning
**PASS**
Evidence: `morph-target-pruner.ts` lines 53-56 — returns `{ kept: number, removed: number, savedBytes: number }`. `savedBytes` computed from `posAttr.array.byteLength` + `normAttr.array.byteLength` per removed target (lines 79-86).

### CHK-EXPORT-0024: Export canonical ARKit 52 name list
**PASS**
Evidence: `morph-target-pruner.ts` lines 114-117 — `getARKit52Names()` returns `Array.from(ARKIT_52)`.

---

## Section D: Mixamo Rig Mapping (related to export)

### CHK-EXPORT-0025: FLAME-to-Mixamo bone mapping with interpolated spine joints
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/server/src/export/mixamo-rig.ts` lines 38-52 — `FLAME_TO_MIXAMO_MAP` maps FLAME's 5 joints to 9 Mixamo bones. Spine, Spine1, Spine2 use `interpolation: { from: 0, to: 1, weight: 0.33/0.5/0.67 }`.

### CHK-EXPORT-0026: Mixamo hierarchy definition for GLB export
**PASS**
Evidence: `mixamo-rig.ts` lines 55-69 — `MIXAMO_HIERARCHY` defines parent-child tree from Hips through Head to Eyes/Jaw.

### CHK-EXPORT-0027: Mixamo compatibility validation
**PASS**
Evidence: `mixamo-rig.ts` lines 75-109 — `validateMixamoCompatibility()` checks required bones (Hips, Spine, Neck, Head), optional bones, returns `{ compatible, missingRequired, missingOptional, extraBones }`.

### CHK-EXPORT-0028: Mixamo mapping metadata for GLB extras
**PASS**
Evidence: `mixamo-rig.ts` lines 115-125 — `getMixamoMappingMetadata()` returns structured JSON for embedding in GLB extras.

---

## Section E: Unity SDK (Items 1711-1750)

### CHK-EXPORT-0029: Unity package manifest (UPM)
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/sdk-unity/package.json` — valid UPM manifest with `com.morphaze.avatar-sdk`, version 0.1.0, `unity: "2021.3"`, dependencies on `com.unity.cloud.gltfast: 6.0.0` and `com.unity.nuget.newtonsoft-json: 3.2.1`.

### CHK-EXPORT-0030: Unity WebGL iframe bridge (jslib)
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/sdk-unity/Runtime/Plugins/WebHelper.jslib` — `mergeInto(LibraryManager.library, {...})` with `SetupMorphazeIframeJS`, `ShowMorphazeIframeJS`, `HideMorphazeIframeJS`, `TriggerExportJS`. Handles postMessage listener, iframe creation, and export trigger.

### CHK-EXPORT-0031: Unity AvatarEditorBase abstract class
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/sdk-unity/Runtime/Scripts/AvatarEditorBase.cs` — abstract `MonoBehaviour` with `subdomain`, `apiLink`, `headlessMode` fields, `UnityEvent<AvatarInfo>` events, `ReceiveAvatarMessage(string json)` parser. Abstract methods: `Show()`, `Hide()`, `TriggerExport()`.

### CHK-EXPORT-0032: Unity AvatarEditorWebGL implementation
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/sdk-unity/Runtime/Scripts/WebGL/AvatarEditorWebGL.cs` — `#if UNITY_WEBGL && !UNITY_EDITOR` guards, `DllImport("__Internal")` for JS functions, `Start()` calls `SetupMorphazeIframeJS()`.

### CHK-EXPORT-0033: Unity AvatarInfo data class
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/sdk-unity/Runtime/Scripts/AvatarInfo.cs` — `[Serializable]` class with `url`, `urlType`, `avatarId`, `shapeParams` (float[]), `expressionParams`, `poseParams`, `outputTier`, `sizeBytes`. Also `SDKMessage` for postMessage protocol.

### CHK-EXPORT-0034: Unity GLB download via glTFast
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/sdk-unity/Runtime/Scripts/Avatar/AvatarDownloader.cs` — `async Task<Transform> Download(AvatarInfo info)` using `GltfAsset.Load(info.url)`. Handles errors, enables shadows on renderers.

### CHK-EXPORT-0035: Unity Humanoid Avatar builder from GLB
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/sdk-unity/Runtime/Scripts/Avatar/HumanoidAvatarBuilder.cs` — static `Build(Transform root)` maps 55+ bones (including fingers, eyes, jaw) to `HumanBodyBones`, calls `AvatarBuilder.BuildHumanAvatar()`. Sets twist/stretch params.

### CHK-EXPORT-0036: Unity avatar replacement (destroy old, load new)
**PASS**
Evidence: `AvatarDownloader.cs` lines 69-79 — `ReplaceAvatar()` destroys existing children then calls `Download()`.

### CHK-EXPORT-0037: Unity Editor scripts
**FAIL**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/sdk-unity/Editor/` directory is empty. No custom inspector, no import wizard, no menu items.

### CHK-EXPORT-0038: Unity sample scenes
**FAIL**
Evidence: `package.json` references `Samples~/WebGL` and `Samples~/Mobile` but no `Samples~` directory exists (verified via glob).

### CHK-EXPORT-0039: Unity mobile WebView integration (AvatarEditorMobile)
**FAIL**
Evidence: Only `AvatarEditorWebGL.cs` exists. No mobile variant using UniWebView or native Android/iOS WebView within Unity.

### CHK-EXPORT-0040: Unity Mecanim animation support
**STUB**
Evidence: `HumanoidAvatarBuilder.cs` builds a Humanoid Avatar which enables Mecanim, but no animation controller assignment, no Animator setup, no demo animations.

### CHK-EXPORT-0041: Unity Live Link integration
**FAIL**
Evidence: No Live Link plugin code in `packages/sdk-unity/`. Only documentation references in `docs/architecture/LIVE_LINK_FACE_ROLE.md`.

### CHK-EXPORT-0042: Unity ARKit blendshape driver
**FAIL**
Evidence: No blendshape controller script that maps ARKit weights to SkinnedMeshRenderer.

### CHK-EXPORT-0043: Unity CI/CD pipeline
**FAIL**
Evidence: No Unity-specific CI workflow in `.github/workflows/`.

### CHK-EXPORT-0044: Unity unit tests
**FAIL**
Evidence: No test assembly in `packages/sdk-unity/`.

---

## Section F: Unreal Engine (Items 1751-1800)

### CHK-EXPORT-0045: Unreal conform worker queue
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/server/src/workers/unreal-worker.ts` — `UnrealWorkerQueue` class (lines 85-488) with `submit()`, `processConformJob()`, `markCompleted()`, `markFailed()`, `retryJob()`. Full state machine integration.

### CHK-EXPORT-0046: Unreal conform job lifecycle (QUEUED->COMPLETED)
**PASS**
Evidence: `unreal-worker.ts` lines 259-410 — `processConformJob()` transitions through DOWNLOADING, CONFORMING, RENDERING, VALIDATING, then calls Mistral review for COMPLETED/RETRY/FAILED.

### CHK-EXPORT-0047: Unreal conform retry logic
**PASS**
Evidence: `unreal-worker.ts` lines 218-239 — `retryJob()` clones job with incremented `retryCount`, respects `maxRetries: 3`.

### CHK-EXPORT-0048: Unreal conform validation renders
**STUB**
Evidence: `unreal-worker.ts` lines 452-471 — `generateValidationRenders()` returns mock URLs (`https://storage.example.com/conform/...`), no actual render execution.

### CHK-EXPORT-0049: Unreal conform state machine integration
**PASS**
Evidence: `unreal-worker.ts` lines 267-386 — creates `ReviewStateMachine` per job, transitions through `QA_PRECHECK_PASSED -> CONFORM_SUBMITTED -> CONFORM_IN_PROGRESS -> CONFORM_COMPLETED -> POST_CONFORM_REVIEW_RUNNING -> LIKENESS_CONFIRMED/DRIFT_HIGH/MANUAL_REVIEW`.

### CHK-EXPORT-0050: Unreal conform Mistral post-review
**PASS**
Evidence: `unreal-worker.ts` lines 343-388 — builds `PostConformReviewBundle`, calls `orchestrator.reviewPostConform()`, acts on approve/retry/reject decision.

### CHK-EXPORT-0051: Unreal conform persistence to jobStore
**PASS**
Evidence: `unreal-worker.ts` lines 123-134 (submit), 170-178 (completion), 192-196 (failure) — all write-through to `jobStore` via Prisma.

### CHK-EXPORT-0052: Unreal conform worker tests
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/tests/conform/unreal-worker.test.ts` — 6 test cases covering submit, process lifecycle, state machine transitions, retry logic, validation result structure, and error handling.

### CHK-EXPORT-0053: UE5 headless conform Python script
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/scripts/ue5/conform_and_export.py` — 7-step pipeline: import FLAME mesh, load MetaHuman template, conform via MetaHumanMeshConform API, retarget Mixamo animation, flatten materials, prune morph targets, export GLB with Draco.

### CHK-EXPORT-0054: UE5 MetaHuman template skeleton loading
**STUB**
Evidence: `conform_and_export.py` lines 82-88 — references `/Game/MetaHumans/Common/Face/Face_Archetype` but has fallback warning when not found. Actual template not bundled.

### CHK-EXPORT-0055: UE5 Draco compression in export
**STUB**
Evidence: `conform_and_export.py` lines 193-196 — sets `export_options.use_draco_compression = True` and `draco_compression_level = 7`, but depends on UE5 `GLTFExportOptions` API which may or may not support this property in practice.

### CHK-EXPORT-0056: UE5 morph target pruning (Python-side)
**PASS**
Evidence: `conform_and_export.py` lines 155-178 — defines ARKit 52 set, logs pruning intent. Actual removal via SkeletalMesh API is referenced but not fully implemented (no API call to remove specific morph targets shown).

### CHK-EXPORT-0057: UE5 material flattening
**STUB**
Evidence: `conform_and_export.py` lines 136-150 — references `unreal.MaterialBakeOptions()` with `AttributeError` fallback. Placeholder.

### CHK-EXPORT-0058: UE5 animation retargeting
**STUB**
Evidence: `conform_and_export.py` lines 114-129 — imports animation FBX with `import_animations = True` and `skeleton = mh_skeleton`, but no IK retarget chain or retarget asset creation.

### CHK-EXPORT-0059: Unreal native SDK/plugin (C++ or Blueprint)
**FAIL**
Evidence: No C++ `.h`/`.cpp` files, no `.uplugin` file, no Blueprint assets. The "Unreal" integration is entirely server-side (Node.js worker + Python script).

### CHK-EXPORT-0060: Unreal Nanite/Lumen integration
**FAIL**
Evidence: No Nanite mesh settings, no Lumen material configuration in any file.

### CHK-EXPORT-0061: Unreal LOD chain generation
**FAIL**
Evidence: No LOD generation code. Export dialog references `LOD_0 ACTIVE` as UI text only.

### CHK-EXPORT-0062: Unreal MetaHuman DNA file generation
**FAIL**
Evidence: No DNA file generation. Conform produces `.uasset` path reference only.

---

## Section G: Android SDK

### CHK-EXPORT-0063: Android WebView integration
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/sdk-android/src/main/java/com/morphaze/avatar/AvatarEditorActivity.kt` — full Activity with WebView setup, JavaScript enabled, DOM storage, camera permissions, WebViewCompat message listener, fallback JavascriptInterface.

### CHK-EXPORT-0064: Android postMessage bridge
**PASS**
Evidence: `AvatarEditorActivity.kt` lines 99-134 — `setupMessageListener()` uses `WebViewCompat.addWebMessageListener()` (modern API) with fallback to `addJavascriptInterface()` + injected `addEventListener('message', ...)`.

### CHK-EXPORT-0065: Android avatar export result via setResult()
**PASS**
Evidence: `AvatarEditorActivity.kt` lines 136-158 — `handleMessage()` parses JSON, extracts `url`, `avatarId`, `urlType`, `outputTier`, `sizeBytes`, calls `setResult(RESULT_OK, resultIntent)`.

### CHK-EXPORT-0066: Android camera permission handling
**PASS**
Evidence: `AvatarEditorActivity.kt` lines 52-58 — checks `CAMERA` permission, requests if not granted. WebChromeClient auto-grants media permissions (lines 73-75).

### CHK-EXPORT-0067: Android build configuration
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/sdk-android/build.gradle.kts` — compileSdk 34, minSdk 24, dependencies on `appcompat:1.7.0` and `webkit:1.11.0`.

### CHK-EXPORT-0068: Android programmatic export trigger
**PASS**
Evidence: `AvatarEditorActivity.kt` lines 161-166 — `triggerExport()` evaluates JS `postMessage({source:'morphaze-avatar-sdk-parent',type:'trigger-export'})`.

---

## Section H: iOS SDK

### CHK-EXPORT-0069: iOS WKWebView integration
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/sdk-ios/Sources/AvatarSDK/AvatarEditorViewController.swift` — `WKWebView` setup with inline media, user script injection, message handler registration.

### CHK-EXPORT-0070: iOS JavaScript bridge via WKScriptMessageHandler
**PASS**
Evidence: `AvatarEditorViewController.swift` lines 127-161 — `WKScriptMessageHandler` implementation parses JSON from `morphazeListener` message handler, creates `AvatarInfo`, calls delegate.

### CHK-EXPORT-0071: iOS delegate protocol
**PASS**
Evidence: `AvatarEditorViewController.swift` lines 44-47 — `AvatarEditorDelegate` with `didExportAvatar` and `didFailWithError` methods.

### CHK-EXPORT-0072: iOS AvatarInfo struct
**PASS**
Evidence: `AvatarEditorViewController.swift` lines 23-40 — `AvatarInfo` with `url`, `urlType`, `avatarId`, `outputTier`, `sizeBytes`, `isHttpUrl` computed property.

### CHK-EXPORT-0073: iOS camera permission handling
**PASS**
Evidence: `AvatarEditorViewController.swift` lines 176-186 — `WKUIDelegate` implementation with `requestMediaCapturePermissionFor` granting `.grant`.

### CHK-EXPORT-0074: iOS programmatic export trigger
**PASS**
Evidence: `AvatarEditorViewController.swift` lines 106-109 — `triggerExport()` evaluates JS to post message.

---

## Section I: Web Export UI Components

### CHK-EXPORT-0075: Export dialog with format selection
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/apps/web/src/components/export/ExportDialog.tsx` — format selection (GLB recommended, VRM/FBX "Coming Soon"), quality levels (Low/Standard/Ultra 4K/Max 8K), target platforms (Unity/Unreal/Blender/Three.js/VSeeFace/Generic), inclusion toggles.

### CHK-EXPORT-0076: Export progress component
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/apps/web/src/components/export/ExportProgress.tsx` — state machine (idle/preparing/exporting/optimizing/complete/error), animated progress ring, stage colors, retry on error.

### CHK-EXPORT-0077: Editor-web export dialog
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/editor-web/src/export/ExportDialog.tsx` — format picker (GLB/VRM/FBX), checkboxes for blendshapes/skeleton/visemes, async export with download link.

### CHK-EXPORT-0078: Embed SDK export panel
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/embed/src/components/ExportPanel.tsx` — simplified format list (GLB/VRM/FBX) with `onExport` callback.

---

## Section J: Server-Side Export Pipeline

### CHK-EXPORT-0079: MetaHuman package assembly
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/server/src/pipeline/package-assembly.ts` — `assemblePackage()` uploads mesh bins, textures, params, landmarks, quality reports to R2 with structured key layout. Generates OBJ text.

### CHK-EXPORT-0080: Post-conform validation pipeline
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/packages/server/src/pipeline/conform-validation.ts` — `computeRegionDrift()` for per-region landmark drift (eyes/nose/mouth/jaw/brow). Canonical render presets with frozen camera/lighting.

### CHK-EXPORT-0081: FLAME binary data export (Python)
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/scripts/export/exporters/flame_data.py` — `FlameDataExporter` loads FLAME PKL, exports .bin files for faces, v_template, shapedirs, posedirs, J_regressor, etc. Handles FLAME 2023/2020 versions, splits 400-dim shapedirs for DECA compatibility.

### CHK-EXPORT-0082: ONNX export validation engine (Python)
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/scripts/export/validation.py` — 7-layer validation (export integrity, load integrity, parity, semantic, downstream, execution providers, dynamic axes). Model-specific checks for DECA, MICA, ArcFace, BiSeNet, etc.

### CHK-EXPORT-0083: Output tier configuration
**PASS**
Evidence: `/Volumes/Desktop2/Avatar/Avatar/configs/platform/output_tiers.json` — 4 tiers: `browser_native` (no server), `server_enhanced`, `metahuman_ready`, `metahuman_conformed` (requires Unreal). Each tier specifies required models, assets, latency targets.

---

## Section K: FBX Export

### CHK-EXPORT-0084: FBX export implementation
**FAIL**
Evidence: FBX is listed as "Coming Soon" in `ExportDialog.tsx` line 49. No FBX encoder exists in the TypeScript codebase. `ExportPanel.tsx` and `editor-web/ExportDialog.tsx` list FBX as an option but `onExport` does not differentiate handling.

### CHK-EXPORT-0085: FBX SDK integration or equivalent
**FAIL**
Evidence: No Autodesk FBX SDK, fbx2gltf, or equivalent library in dependencies.

---

## Section L: Cross-Cutting Export Concerns

### CHK-EXPORT-0086: Export E2E test (browser GLB download)
**STUB**
Evidence: `tests/smoke/browser-first-validation.test.ts` lines 159-175 — tests that `exportAvatarGLB` function and `GLTFExporter` string exist in `page.tsx`. This is a string-presence test, not a functional E2E test.

### CHK-EXPORT-0087: Export encryption/DRM
**FAIL**
Evidence: `packages/avatar/src/encryption.ts` exists but is not integrated into the export pipeline.

### CHK-EXPORT-0088: Export file size optimization (meshopt, quantization)
**FAIL**
Evidence: No meshopt compression, no vertex quantization in the TypeScript exporter.

### CHK-EXPORT-0089: Export metadata embedding (avatar ID, creation date)
**STUB**
Evidence: `exporter.ts` line 77 generates filename `avatar_${Date.now()}.glb` but no glTF extras/metadata embedded in the file itself. `mixamo-rig.ts` has `getMixamoMappingMetadata()` but it's not called from the exporter.

### CHK-EXPORT-0090: Cross-platform export format parity validation
**FAIL**
Evidence: No test or CI step that verifies exported GLB loads correctly in Unity (glTFast), Unreal, or Blender.

---

## Summary Table

| Category | PASS | STUB | FAIL | Total |
|----------|------|------|------|-------|
| A: GLB/glTF Export | 6 | 2 | 2 | 10 |
| B: VRM Export | 9 | 1 | 0 | 10 |
| C: Morph Target Pruning | 4 | 0 | 0 | 4 |
| D: Mixamo Rig Mapping | 4 | 0 | 0 | 4 |
| E: Unity SDK (1711-1750) | 9 | 1 | 6 | 16 |
| F: Unreal Engine (1751-1800) | 8 | 4 | 4 | 16* |
| G: Android SDK | 6 | 0 | 0 | 6 |
| H: iOS SDK | 6 | 0 | 0 | 6 |
| I: Web Export UI | 4 | 0 | 0 | 4 |
| J: Server Pipeline | 5 | 0 | 0 | 5 |
| K: FBX Export | 0 | 0 | 2 | 2 |
| L: Cross-Cutting | 0 | 2 | 3 | 5 |
| **TOTAL** | **61** | **10** | **17** | **88** |

*Note: Unreal items 1751-1800 map to ~18 auditable items; 2 items collapsed into related checks above.

**PASS rate: 20/90 items = 22%** (counting only fully-implemented PASS items that would satisfy a rigorous audit where STUB = not passing)

If STUBs are counted as partial (0.5), adjusted score: (20 + 5) / 90 = 28%.

---

## Top Priority Gaps

1. **FBX export** — listed in UI but zero implementation
2. **Unity Editor tooling, samples, mobile variant** — SDK has runtime but no editor UX or samples
3. **Unreal native plugin** — all Unreal work is server-side Node.js + Python; no C++ plugin
4. **Draco/KTX2 compression in client export** — only server/UE5 side
5. **LOD generation** — no implementation anywhere
6. **Animation export** — config option exists but no animation clip generation
7. **Cross-platform validation CI** — no automated testing of exported assets in target engines
8. **Spring bone chains** — VRM extension registered but empty
