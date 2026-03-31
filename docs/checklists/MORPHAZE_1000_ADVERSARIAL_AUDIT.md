# Morphaze — 1000-Item Adversarial Engineering Audit Checklist

**Audit method:** This checklist was generated after deep inspection of the Morphaze repository, including runtime boundaries, model-loading paths, worker architecture, storage adapters, deployment files, shader implementations, ONNX session management, and Unreal integration points. Items are tuned to 10 confirmed contradictions between browser-first claims and actual implementation: (1) server-mandatory ML inference, (2) silent WASM fallback masking WebGPU claims, (3) pervasive Unreal/MetaHuman coupling in browser packages, (4) CPU degradation without user visibility, (5) hidden server dependency for all identity reconstruction. Each item targets a specific subsystem, failure mode, and strategic consequence.

---

## 1. Strategy Conformity and Runtime Ownership (Items 1–60)

1. Trace the complete data flow from camera capture to final avatar mesh and determine whether any mandatory step—identity embedding, coarse reconstruction, metric shape estimation, or detail decoding—executes exclusively on a server process, because if so the browser-first hot path claim is structurally false and the normal user path silently depends on cloud GPU availability.

2. Inspect whether `packages/ml-browser/src/index.ts` FORBIDDEN_IN_BROWSER set blocks MICA, DECA ResNet50, and GFPGAN from browser loading, and if those models are simultaneously required by `packages/server/src/api/reconstruct.ts` for identity reconstruction, then the browser cannot independently produce an avatar and the server is not optional but mandatory.

3. Audit whether any deployment mode defined in `configs/system/deployment_modes.json` allows a complete avatar creation flow—from photo input to downloadable GLB—without any server-side ONNX inference call, because if every mode requires server ML then "browser-first" is a positioning statement, not an architectural reality.

4. Determine whether the `packages/sdk/src/client.ts` method `createAvatar()` can complete its full pipeline—prepare, upload, reconstruct, stream, getAssets—without invoking any server endpoint that performs GPU-accelerated model inference, since a client SDK that orchestrates server inference is a thin client, not a browser-first system.

5. Examine whether `packages/server/src/inference/onnx-server.ts` MODE_MODELS mapping for "quick" mode still requires ArcFace, MICA, and DECA_R50 server inference, because if the cheapest reconstruction tier already mandates three GPU models on the server, then there is no browser-only tier and every user session incurs server GPU cost.

6. Interrogate whether the FLAME forward pass in `packages/flame/src/flame-model.ts` can produce a complete 5023-vertex mesh with identity-preserving shape from browser-computed DECA MobileNetV2 output alone, or whether MICA's 300-dim shape (server-only) is required for acceptable likeness, since if MICA is needed then browser coarse reconstruction produces visibly inferior output.

7. Inspect whether `packages/server/src/api/deep-stack.ts` is the sole path to a production-ready GLB file with skeleton, materials, and Draco compression, and whether the browser-side `packages/avatar/src/exporter.ts` can independently produce an equivalent artifact, because if only Deep Stack produces shippable output then the server is the true production runtime.

8. Audit whether the `packages/editor-web/src/App.tsx` editor shell can display, customize, and export a meaningful avatar without having first received server-reconstructed mesh data, because an editor that only visualizes server output is a viewer, not a browser-first creation tool with local-first editing authority.

9. Trace whether `packages/ml-core/src/runtime/fallback-strategy.ts` silently downgrades from WebGPU (Tier 1) to WASM CPU (Tier 2) without any user-visible notification, performance warning, or quality disclaimer, because invisible degradation allows the system to claim GPU inference while actually delivering CPU execution to the majority of deployed users.

10. Determine whether the `packages/ml-core/src/runtime/onnx-loader.ts` session cache maintains GPU residency for inference outputs or whether tensors are materialized to CPU memory between inference and post-processing, since hidden CPU round-trips introduce latency spikes that silently break the browser-first real-time promise.

11. Inspect whether any browser-side code in `packages/ml-browser/`, `packages/ml-core/`, or `packages/sdk/` contains `fetch()` calls to server inference endpoints (e.g., `/identity/reconstruct`, `/api/predict`) that are invoked during the default avatar creation flow, because such calls prove the browser delegates critical intelligence to the server.

12. Examine whether the `DEPLOYMENT_MODE=demo_hf_space` configuration—documented as the zero-cost browser-only mode—still requires calls to the HuggingFace Space for ReStyle or GFPGAN preprocessing, because if so then even the "browser-only" mode depends on external GPU compute and is not truly local-first.

13. Audit whether `packages/server/src/pipeline/identity-fusion.ts` fuseIdentity() can be invoked from browser-side code or is exclusively a server-side function, because if identity fusion—the core value-producing algorithm—runs only on the server, then the browser performs no identity-critical computation.

14. Interrogate whether the `packages/render/src/renderer.ts` WebGPURenderer initialization at lines 94-115 includes any telemetry or fallback tracking that would reveal what percentage of actual user sessions achieve WebGPU versus WebGL versus canvas2d, because without this data the WebGPU claim is unfalsifiable.

15. Determine whether `packages/server/src/middleware/quota.ts` BILLABLE_ENDPOINTS includes reconstruction and conform paths but excludes any browser-only path, because if all billable operations require server participation then the billing model itself proves the server is the revenue-generating runtime.

16. Inspect whether `packages/flame/src/flame-blendshape.ts` ARKit 52 mapping matrix is pre-computed and shipped as a static binary or whether it requires server-side calibration per avatar, because if calibration is needed then real-time browser expression control depends on a prior server step.

17. Trace whether the `packages/ml-core/src/tracking/spark-adapter.ts` SPARK/SMIRK encoder can produce FLAME parameters that feed directly into browser-side mesh deformation without any server round-trip for parameter refinement, since a tracking adapter that sends data to a server for processing is not client-side real-time tracking.

18. Examine whether `packages/server/src/api/stream.ts` SSE infrastructure is only used for server-initiated progress events or whether it also carries data that the browser needs to render its viewport, because if the viewport depends on streamed server data then rendering is server-driven, not browser-first.

19. Audit whether the `packages/sdk/src/AvatarEditor.ts` iframe postMessage protocol includes commands that trigger server-side computation (e.g., "regenerate", "enhance", "conform") or only local viewport operations, because server-triggering commands embedded in the editor prove the editor is a server frontend.

20. Determine whether removing the Express server entirely—setting all server endpoints to 503—would allow a user to open the editor, load a previously cached avatar, customize it with face/body sliders, apply animations, and export a GLB, because if this fails then the browser is not self-sufficient even for editing.

21. Inspect whether `packages/server/src/workers/blender-pool.ts` warm Blender instances are required for any operation in the default user flow, or only for the optional Deep Stack lane, because Blender dependency in the hot path contradicts browser-first architecture.

22. Interrogate whether `configs/system/license_gates.json` commercial model list includes any model that runs exclusively on the server, and whether production mode blocks all browser-safe models, because if production-safe models are server-only then no browser-only production deployment is possible.

23. Examine whether the `packages/server/src/api/chat-generate.ts` unified chat endpoint can route any pipeline (P3A text-to-FLAME, P4 text+photo) entirely through browser computation, or whether all six pipelines require server participation, since six-of-six server dependency is total server dependence.

24. Audit whether `packages/server/src/lib/hf-space-client.ts` restyleViaSpace() and gfpganViaSpace() are called in any default flow, because HuggingFace Space calls are remote GPU inference masquerading as "free" and still constitute cloud compute dependency.

25. **DECEPTION PROBE**: Inspect whether the repository's architecture documents (`docs/architecture/AVATAR_HYBRID_ARCHITECTURE.md`, `docs/architecture/RUNTIME_RESPONSIBILITY_MATRIX.md`) claim browser-first ML inference while the actual RUNTIME_RESPONSIBILITY_MATRIX assigns MICA, DECA R50, GFPGAN, EMOCA, SMIRK, SPECTRE, Audio2Face, VOCA, and 8 other models exclusively to "Server" — meaning 14 of 23 models (61%) are server-only, contradicting any browser-first claim.

26. Determine whether `packages/render/src/shaders/skin.ts` SSS shader runs on all viewport sessions or only when WebGPU is available, because if SSS requires WebGPU and 95% of users get WebGL fallback, then the premium skin finishing claim applies to 5% of sessions.

27. Trace whether `packages/server/src/api/websocket.ts` Live Link Face handler processes ARKit blendshapes on the server before forwarding to the browser, or passes them through transparently, because server-side blendshape processing adds latency and contradicts client-side animation control.

28. Inspect whether `packages/avatar/src/metahuman-deformer.ts` shape-to-MetaHuman mapping can execute in a browser Web Worker or requires Node.js-specific APIs, since a deformer that only runs on Node.js prevents browser-side MetaHuman-grade mesh deformation.

29. Examine whether the R2 model manifest at `releases/current.json` is fetched by the browser at startup and whether a manifest version mismatch triggers model re-download, because without version-aware loading the browser may run stale or incompatible models silently.

30. Audit whether `packages/server/src/lib/job-store.ts` Prisma-backed persistence stores job results that the browser must fetch to display the completed avatar, because if the browser cannot render without querying the job store then persistence is a server-side runtime dependency.

31. Interrogate whether any browser-loaded ONNX model uses opset 17 features that ONNX Runtime Web's WebGPU provider does not support, causing silent CPU fallback for specific operators within an otherwise GPU-accelerated graph, since per-operator fallback is invisible and breaks throughput claims.

32. Determine whether `packages/render/src/material-factory.ts` per-part materials (skin SSS, eye clearcoat, hair alpha) degrade gracefully on WebGL or produce visual artifacts, because material breakage on the majority fallback renderer undermines premium finishing claims.

33. Trace whether the Service Worker in `packages/sdk/src/sw-loader.ts` correctly intercepts all ONNX model fetches and serves from IndexedDB cache, or whether certain models bypass the cache and always hit the network, since cache misses on 166MB ArcFace would cause 30+ second load times.

34. Inspect whether `packages/render/src/post-processing.ts` EffectComposer with UnrealBloomPass and BokehPass functions on WebGL2 or only on WebGPU, because post-processing that fails on the majority renderer means premium viewport presentation is a minority experience.

35. Examine whether `packages/editor-web/src/panels/FaceSliders.tsx` slider changes trigger synchronous FLAME forward pass recomputation in the main thread or dispatch to a Web Worker, because main-thread FLAME with 5023 vertices and 300 shape components will cause visible UI jank above 16ms frame budget.

36. Audit whether the `packages/workers/src/ml.worker.ts` ML Web Worker maintains ONNX sessions across inference calls or re-creates sessions per call, since session re-creation incurs 200-500ms overhead that makes interactive editing feel unresponsive.

37. Determine whether `packages/ml-core/src/runtime/webgpu-session.ts` GPU device is lost and recovered gracefully when the browser tab backgrounds and foregrounds, because GPU device loss without recovery causes silent inference failures that corrupt subsequent avatar operations.

38. Interrogate whether the 250MB browser model budget in `packages/ml-browser/src/index.ts` includes only FP32 sizes or accounts for FP16 variants, because if FP16 is the actual deployed format then the budget is effectively 125MB and the architecture may be under-provisioned.

39. Examine whether `packages/sdk/src/model-store.ts` IndexedDB model cache includes integrity checks (SHA-256 verification after read), because corrupted cached models would produce incorrect inference results without any visible error.

40. Inspect whether the Progressive Loading phases (Phase 1: capture-ready, Phase 2: preview, Phase 3: full) defined in `scripts/export/registry.py` PRECACHE_PHASES actually correspond to functional boundaries where the user can do meaningful work, or whether Phase 1 alone is insufficient for any useful operation.

41. Trace whether the browser DECA MobileNetV2 coarse encoder output (236-dim FLAME params) is sufficient for the editor to display a recognizable face without server refinement from MICA's 300-dim shape, because if MBV2 output produces unrecognizable faces then "browser coarse reconstruction" is misleading.

42. Audit whether `packages/render/src/secure-avatar-loader.ts` XOR+AES-GCM decryption runs in a Web Worker or on the main thread, because main-thread decryption of multi-MB GLBs will freeze the UI and create a perceptibly broken experience.

43. Determine whether the `packages/server/src/privacy/erasure-handler.ts` eraseUserData() deletes R2 assets that were loaded into browser IndexedDB/Cache API, or whether browser-cached biometric data survives server-side erasure, creating a GDPR compliance gap.

44. Inspect whether `packages/server/src/pipeline/pre-conform-validation.ts` eight pre-conform checks run on the API server or could execute in the browser before upload, because browser-side validation would save a server round-trip and strengthen the browser-first architecture.

45. Examine whether `packages/editor-web/src/scenes/AvatarScene.tsx` Three.js scene setup includes resource cleanup (geometry disposal, texture disposal, material disposal) on avatar swap, because WebGPU memory leaks accumulate across editing sessions and cause OOM crashes.

46. Interrogate whether the `packages/render/src/animation-controller.ts` independent body+face layer architecture actually prevents animation conflicts when Mixamo skeletal animations and ARKit morph targets modify overlapping bones (neck, jaw), since conflict produces visual glitches.

47. Audit whether `packages/flame/src/flame-blendshape.ts` mapToARKit52() uses a dense 52×50 matrix multiplication or a sparse lookup, because dense matrix multiply on 52×50 floats per frame is wasteful and a sparse mapping would be 10x faster for real-time use.

48. Determine whether the `packages/render/src/look-at-controller.ts` gaze slerp speeds (eye 0.15, head 0.08, neck 0.04) produce smooth tracking at 60fps or whether frame-rate drops cause jerky gaze jumps, since variable-framerate slerp without delta-time scaling is a common animation bug.

49. Trace whether `packages/render/src/idle-animation.ts` blink/breathe/saccade timers use `performance.now()` or `Date.now()`, because `Date.now()` can jump on system clock changes and NTP adjustments, causing animation timing glitches.

50. **DECEPTION PROBE**: Inspect whether the `docs/deployment/hf-space-architecture.md` states "All ML inference runs here — zero server GPU cost" while `packages/server/src/inference/onnx-server.ts` loads 6+ ONNX models for server-side inference, proving that server GPU is required for production quality and the "zero server GPU cost" claim applies only to a degraded demo mode.

51. Examine whether `scripts/export/registry.py` CAPTURE_MODE_REQUIREMENTS for `chat_realtime` includes SMIRK (server-only model), meaning real-time chat mode cannot function without server GPU despite being positioned as a browser-first feature.

52. Audit whether `packages/server/src/api/reconstruct.ts` returns a complete FLAME mesh in its response or only parameters that the browser must forward-pass into geometry, because parameter-only responses require browser FLAME computation while mesh responses create server rendering dependence.

53. Inspect whether the `packages/ml-core/src/tracking/spark-adapter.ts` temporal smoothing (EMA alpha=0.3) is sufficient to mask WASM inference latency spikes on CPU-fallback devices, or whether smoothing parameters tuned for WebGPU produce visible jitter on WASM.

54. Determine whether `packages/render/src/gaussian-avatar.ts` Gaussian splatting rendering requires WebGPU compute shaders or works on WebGL2, because if splatting is WebGPU-only then this premium rendering feature is unavailable to 95% of users.

55. Trace whether `packages/server/src/transfer/expression-retarget.ts` ExpressionRetargeter runs on the server for Live Link Face sessions, meaning real-time expression transfer has server-induced latency, or whether retargeting runs client-side.

56. Examine whether `packages/server/src/api/batch.ts` batch processing endpoint routes jobs to GPU workers that compete for resources with the default user flow, because shared GPU contention between batch and interactive paths violates premium lane isolation.

57. Audit whether `packages/server/src/billing/stripe-integration.ts` reportUsage() meters server-side inference calls, confirming that server inference is the monetized operation and browser execution is not the product's revenue-generating path.

58. Interrogate whether `packages/server/src/lib/license-guard.ts` assertModelLicensed() blocks MICA in production mode, and if so whether the production avatar quality (without MICA's 300-dim shape) is materially different from development quality, because a production-degraded experience contradicts premium claims.

59. Determine whether `apps/web/prisma/schema.prisma` Avatar model's `inputMode` enum includes a value representing browser-only creation (no server reconstruction), or whether all input modes assume server participation in the creation pipeline.

60. Inspect whether the `packages/server/src/index.ts` exports include any function that browser-side code directly imports via shared package, creating a compile-time dependency between browser bundles and server modules that would break tree-shaking and reveal architectural coupling.

---

## 2. Browser Capture Pipeline (Items 61–95)

61. Inspect whether `packages/ml-browser/` camera capture implementation uses `getUserMedia()` with explicit resolution constraints (1280×720 minimum) and frame rate targets (30fps minimum), or whether it accepts any device default, since low-resolution input produces inferior face detection and degrades all downstream reconstruction quality.

62. Trace whether face detection via InsightFace det_10g ONNX runs on every captured frame or only on keyframes selected by temporal subsampling, because running 16MB detection on every 30fps frame at WASM speed would consume the entire frame budget and freeze the UI.

63. Examine whether `packages/ml-core/src/tracking/spark-adapter.ts` startTracking() captures frames from the `<video>` element using `OffscreenCanvas` in a Web Worker or `drawImage()` on the main thread, since main-thread video capture at 30fps competes with Three.js rendering for the 16ms frame budget.

64. Audit whether the face crop logic in `packages/ml-core/` centers the face in a 224×224 or 112×112 square with consistent aspect ratio, or whether variable-aspect crops cause ONNX model input shape mismatches that produce NaN outputs.

65. Determine whether the browser capture pipeline validates head pose coverage (frontal, ±30° left/right) before allowing reconstruction submission, or whether it accepts arbitrarily bad captures that will fail server-side validation, wasting a server round-trip.

66. Inspect whether `packages/sdk/src/client.ts` prepareImage() WebP compression at quality 0.85 preserves sufficient facial detail for DECA parameter estimation, or whether compression artifacts degrade coarse reconstruction quality measurably.

67. Trace whether multi-image capture (3-image, 24-image modes) validates cross-image identity consistency in the browser using ArcFace embedding comparison, or whether inconsistent images (different people) are uploaded and rejected only on the server.

68. Examine whether the browser capture flow provides real-time face detection feedback (bounding box overlay, quality score) during capture, or whether users operate blind until post-capture validation reveals the image was unusable.

69. Audit whether `packages/ml-browser/` loads MediaPipe face mesh (468 landmarks) as a WASM module with SIMD optimization, or whether it falls back to non-SIMD execution that is 4x slower and makes real-time landmark feedback impractical.

70. Determine whether captured frames are stored in browser memory as raw pixel arrays or compressed JPEG/WebP, because raw pixel storage of 24 frames at 1280×720×4 bytes = 88MB of RAM, which would cause mobile browser OOM.

71. Inspect whether the `packages/sdk/src/video-utils.ts` createAvatarFromVideo() extracts frames using the browser's VideoDecoder API or falls back to canvas drawImage(), since VideoDecoder provides hardware-accelerated decoding while canvas is CPU-only.

72. Trace whether video frame extraction respects the video's actual framerate or assumes 30fps, because a 60fps video processed at 30fps would skip half the frames and miss optimal head pose coverage.

73. Examine whether the browser capture pipeline applies any image preprocessing (histogram equalization, white balance, gamma correction) before ONNX inference, or whether it passes raw camera output that varies wildly across devices, because model accuracy depends on consistent input normalization.

74. Audit whether `packages/ml-browser/` detection pipeline handles mirrored selfie camera output (horizontal flip) correctly, since mirrored face detection produces left-right swapped landmarks that corrupt all downstream reconstruction.

75. **DECEPTION PROBE**: Determine whether the browser capture pipeline claims to perform "face geometry bootstrap" but actually only runs face detection (bounding box) and alignment (2D landmarks), delegating all 3D geometry estimation to the server, because detection+alignment is fundamentally different from geometry estimation.

76. Inspect whether browser-side DECA MBV2 inference produces all 236 FLAME parameters (shape, texture, expression, pose, camera, lighting) or only a subset, because partial parameter estimation requires server completion and is not standalone coarse reconstruction.

77. Trace whether the captured face crop normalization (mean subtraction, variance scaling) matches the exact preprocessing used during DECA MBV2 training, because normalization mismatch causes systematic parameter bias that degrades reconstruction fidelity.

78. Examine whether multiple sequential inferences on the same face image produce identical FLAME parameters or whether floating-point non-determinism in WebGPU/WASM causes parameter drift, since parameter instability would make the editor sliders unreliable.

79. Audit whether the browser stores the original uncropped capture alongside the model-ready crop, because original-resolution images are needed for server-side texture projection and losing them forces re-capture.

80. Determine whether `packages/sdk/src/client.ts` uploadFramesBatch() retry logic (exponential backoff, 3 retries) handles partial upload failure gracefully, or whether a single failed frame in a 24-frame batch requires re-uploading all 24 frames.

81. Inspect whether the browser capture pipeline estimates image sharpness (Laplacian variance) before submission, because blurry images produce poor DECA reconstruction and server-side rejection after upload wastes bandwidth.

82. Trace whether the capture quality feedback (sharpness, face coverage, expression neutrality) is computed from browser-side inference or is subjective heuristic approximation, because inaccurate quality feedback misleads users into accepting bad captures.

83. Examine whether browser-side face detection handles partial face occlusion (hair, hands, mask) gracefully by reporting occlusion percentage, or whether occluded detections produce incorrect bounding boxes that corrupt downstream alignment.

84. Audit whether the camera capture component properly releases the MediaStream on unmount or page navigation, because unreleased camera streams cause the browser camera indicator to remain active, concerning privacy-aware users.

85. Determine whether the browser capture supports both front-facing and rear-facing cameras with correct coordinate system handling (mirror compensation), since many mobile apps incorrectly process rear camera captures.

86. Inspect whether `packages/ml-core/` face landmark detection provides temporal stability across consecutive video frames, or whether landmarks jitter frame-to-frame causing the capture quality indicator to flicker between "good" and "bad" rapidly.

87. Trace whether the capture pipeline enforces minimum face pixel coverage (face must occupy >25% of frame), because small faces in wide-angle captures produce insufficient detail for accurate FLAME parameter estimation.

88. Examine whether the browser capture handles varying lighting conditions by adjusting exposure metadata or preprocessing, because indoor fluorescent lighting produces color temperature shifts that degrade texture projection quality.

89. Audit whether `packages/sdk/src/client.ts` setCaptureMode() actually changes capture behavior (frame count, quality thresholds, pose requirements), or whether it only sets a tracking header with no functional effect on the capture pipeline.

90. Determine whether the capture UI provides a real-time face mesh overlay (468-point wireframe) that gives users confidence the system sees their face correctly, or whether the overlay is absent and users have no visual confirmation of detection quality.

91. Inspect whether video capture mode (`packages/sdk/src/video-utils.ts`) handles device rotation during capture, maintaining consistent face orientation regardless of whether the user rotates their phone mid-recording.

92. Trace whether the face crop coordinates are preserved as metadata alongside each uploaded frame, so the server can verify crop consistency without re-running detection, because redundant server-side detection is wasted compute.

93. Examine whether the browser capture pipeline gracefully handles camera permission denial by displaying a clear explanation and alternative (file upload), rather than silently failing or showing a generic error.

94. Audit whether the capture pipeline validates that the uploaded frames actually contain faces (re-verifying after compression), because aggressive WebP compression could corrupt face regions and produce false positives in detection.

95. Determine whether `packages/ml-browser/` progressive model loading (Phase 1 capture-ready models = 35MB) completes before camera activation, or whether the user sees a camera feed before the detection model is ready, creating a confusing "camera works but detection doesn't" state.

---

## 3. MediaPipe / Landmark / Geometry Bootstrap (Items 96–130)

96. Inspect whether MediaPipe Face Mesh WASM module in `packages/ml-core/` uses the "full" model (478 landmarks with iris) or "lite" model (468 without iris), because iris landmarks are needed for accurate eye-gaze direction estimation in the premium finishing lane.

97. Trace whether the 468/478 MediaPipe landmarks are converted to FLAME-compatible 68-point landmark format in the browser, or whether this conversion happens on the server, because server-side conversion means the browser cannot independently validate face geometry.

98. Examine whether the browser-side landmark detection runs at the same resolution as the face crop (224×224) or at a different resolution, since resolution mismatch between landmark detection and DECA input causes spatial misalignment.

99. Audit whether the MediaPipe face mesh provides depth estimates (z-coordinates) that the browser uses for head pose estimation, or whether head pose is derived only from 2D landmark positions, because 2D-only pose estimation has a well-known front-parallel ambiguity.

100. **DECEPTION PROBE**: Determine whether the architecture documents claim "face geometry bootstrap in browser" while the actual implementation only runs 2D face detection (bounding box) and 2D landmark alignment, with no 3D geometry estimation occurring client-side—because detection and alignment are fundamentally not "geometry bootstrap."

101. Inspect whether `packages/ml-core/src/tracking/` provides a unified interface for both MediaPipe landmarks and InsightFace det_10g bounding boxes, or whether the two detection systems have incompatible coordinate spaces that require manual reconciliation.

102. Trace whether the 3DDFA_V2 model in the browser produces 62-dim BFM parameters from the same face crop used by DECA MBV2, or whether it requires a separately cropped 120×120 input, since crop inconsistency between models causes spatial misalignment in parameter fusion.

103. Examine whether the BFM-to-FLAME correspondence array (2084 floats at `bfm_to_flame.bin`) correctly maps 3DDFA_V2 BFM vertex indices to FLAME topology, or whether the mapping is approximate and introduces geometric noise at boundary regions.

104. Audit whether face landmarks are temporally filtered (Kalman filter, exponential moving average) in video/camera capture mode to prevent jitter, or whether raw per-frame landmarks create unstable head pose estimates that confuse the capture quality feedback system.

105. Determine whether the browser-side geometry bootstrap produces enough information for the editor to display a rough face shape preview within 500ms of first detection, or whether the user stares at a blank viewport until full DECA inference completes.

106. Inspect whether MediaPipe Face Mesh WASM binary is loaded from R2 CDN with Service Worker caching, or whether it's fetched from Google's CDN on every page load, introducing a third-party network dependency and potential privacy concern.

107. Trace whether landmark detection handles faces at oblique angles (>45° yaw) with graceful degradation of accuracy, or whether side-view faces produce grossly incorrect landmarks that corrupt the pose coverage estimation.

108. Examine whether the geometry bootstrap provides face segmentation boundaries (face outline, jaw contour) that the capture UI uses to guide framing, or whether the user receives no spatial guidance about optimal face positioning.

109. Audit whether the browser-side landmark system detects and reports when multiple faces are present in the frame, directing the user to isolate a single face, because multi-face frames cause ambiguous identity embedding.

110. Determine whether the MediaPipe → FLAME landmark conversion preserves semantic meaning (left eye center, nose tip, chin) or performs a blind nearest-neighbor mapping that loses facial region semantics needed for texture projection.

111. Inspect whether the face mesh from MediaPipe provides a dense UV parameterization that could be used for browser-side texture projection, or whether the mesh is topology-only without UV coordinates, limiting browser-side rendering quality.

112. Trace whether the browser geometry bootstrap outputs a confidence score per landmark, allowing downstream processing to weight reliable landmarks more heavily, or whether all landmarks are treated equally regardless of occlusion or detection uncertainty.

113. Examine whether the 3DDFA_V2 browser model handles non-frontal faces (30°-60° yaw) with sufficient accuracy for BFM parameter estimation, or whether the model's accuracy degrades sharply beyond 15° causing unreliable geometry for side-view captures.

114. Audit whether the browser-side face alignment uses a rigid or similarity transform (rotation + translation + scale), or whether it applies affine or projective transforms that introduce perspective distortion into the aligned crop.

115. Determine whether the geometry bootstrap pipeline handles eyeglasses detection and adjusts landmark positions accordingly, because glasses occlude the eye region and cause systematic landmark error around the orbital area.

116. Inspect whether the browser-side head pose estimation is accurate enough (±5° yaw/pitch) for the capture coverage system to correctly classify views as frontal versus left-profile versus right-profile, because pose classification errors produce false coverage completeness.

117. Trace whether multiple landmark systems (MediaPipe 468, InsightFace 106, 3DDFA 68) are fused into a single consistent landmark set, or whether each system operates independently with potentially contradictory results.

118. Examine whether the browser-side geometry bootstrap handles low-light conditions where face detection confidence drops below threshold, providing user guidance to improve lighting rather than silently failing.

119. Audit whether the landmark pipeline runs on iOS Safari's WebAssembly implementation without hitting Safari-specific memory limits (2GB cap), because landmark plus DECA inference combined may exceed Safari's WASM memory ceiling.

120. Determine whether `packages/ml-core/src/runtime/fallback-strategy.ts` correctly detects Safari's WASM SIMD support (available since Safari 16.4) or incorrectly classifies it as non-SIMD, causing unnecessary performance degradation on Apple devices.

121. Inspect whether the browser sends raw landmark coordinates to the server alongside uploaded frames, enabling the server to skip redundant landmark detection and reducing server compute cost.

122. Trace whether the geometry bootstrap provides enough data for the editor to display an approximate textured face mesh (even low quality) without any server interaction, because immediate visual feedback is critical for user confidence.

123. Examine whether the face geometry from MediaPipe is consistent across different device cameras (front/rear, wide/telephoto), or whether lens distortion correction is needed but not applied, causing systematic geometric error.

124. Audit whether the browser-side pipeline handles rapid head movement gracefully with motion blur detection, pausing landmark detection during blur rather than producing incorrect landmarks from blurred frames.

125. **DECEPTION PROBE**: Determine whether "MediaPipe-style face geometry bootstrap" actually means the codebase uses Google's MediaPipe or a different library, and whether the MediaPipe branding is used to imply quality while a less accurate substitute is deployed.

126. Inspect whether the browser geometry bootstrap pipeline has a total initialization time under 2 seconds on a mid-range mobile device, because a slow bootstrap creates a dead period between app load and first useful interaction.

127. Trace whether landmark temporal stability is measured quantitatively (standard deviation of stationary face landmarks across 30 frames) and whether there is a quality threshold below which the system warns the user.

128. Examine whether the face detection handles dark skin tones with equal accuracy as light skin tones, because known demographic bias in face detection models could produce systematically worse capture guidance for certain user populations.

129. Audit whether the browser-side geometry pipeline produces a semantic face region map (forehead, cheeks, lips, nose, eyes) from landmarks alone, or whether region segmentation requires BiSeNet inference, because BiSeNet is 51MB and may not be loaded in Phase 1.

130. Determine whether the capture pipeline's head pose estimation accounts for camera intrinsic parameters (focal length, principal point) or assumes a default camera model, since incorrect camera intrinsics cause systematic pose estimation error on ultra-wide lenses.

---

## 4. Identity Embedding and Likeness Locking (Items 131–165)

131. Inspect whether the ArcFace w600k_r50 ONNX model (166MB) is loaded in the browser and produces identity embeddings client-side, or whether identity embedding is exclusively a server operation, because if the browser has no identity representation then it cannot verify likeness locally.

132. Trace whether the 512-dim ArcFace embedding is used to constrain FLAME shape parameter optimization during server-side reconstruction, or whether shape estimation (MICA) operates independently of identity embedding, since unconstrained shape estimation may drift from true likeness.

133. Examine whether multi-image identity consistency checking (cosine similarity > 0.75 across views) runs in the browser before upload to reject mixed-identity batches early, or whether the server performs all consistency checking after expensive upload.

134. Audit whether the identity embedding is stored persistently per avatar (in Supabase) and used for post-reconstruction verification, or whether the embedding is transient and lost after the reconstruction job completes, preventing future likeness regression detection.

135. Determine whether `packages/server/src/pipeline/identity-fusion.ts` outlier rejection uses the identity embedding to detect and remove frames where the face expression distorts identity (e.g., extreme grimace), or whether outlier rejection is blind to identity.

136. Inspect whether the browser-side ArcFace inference uses the same normalization ([-1, 1] range on 112×112 crop) as the server-side ArcFace, because normalization mismatch between browser and server would produce incomparable embeddings.

137. Trace whether the identity embedding is L2-normalized to unit sphere before cosine similarity comparison, or whether unnormalized embeddings are compared, since unnormalized comparison produces incorrect similarity scores.

138. Examine whether the system uses identity embedding to detect when a user's avatar reconstruction has drifted from their actual appearance (e.g., after aggressive slider editing), providing a "likeness warning" when shape parameters diverge too far from the identity-locked region.

139. Audit whether identity embeddings are encrypted or hashed before persistent storage, because raw 512-dim face embeddings are biometric data under GDPR/BIPA and storing them in plaintext creates regulatory exposure.

140. Determine whether the MICA mapping network (ArcFace 512-dim → FLAME 300-dim shape) preserves identity-discriminative information in the 300-dim output, or whether the dimensionality reduction loses subtleties that ArcFace captured, causing face-shape averaging.

141. Inspect whether the `packages/server/src/api/from-embeddings.ts` endpoint validates that submitted embeddings are genuine ArcFace outputs (correct L2 norm, reasonable value distribution), or whether it accepts arbitrary 512-dim vectors, enabling adversarial input attacks.

142. Trace whether HMAC verification in `from-embeddings.ts` covers the embedding values themselves (not just metadata), because HMAC that excludes embedding content allows embedding substitution without detection.

143. Examine whether identity embedding comparison uses timing-safe comparison for any authentication-adjacent operations, or whether standard comparison reveals embedding similarity through timing side-channels.

144. Audit whether the system can detect and reject AI-generated face images (deepfakes, GAN outputs) at the identity embedding stage, because synthetic faces may produce valid embeddings but violate terms of service.

145. Determine whether the browser-side identity embedding is used to enable cross-session avatar editing (recognize returning user from new photo), or whether each editing session starts from scratch, losing the "identity-locked" continuity.

146. Inspect whether ArcFace embedding extraction handles face accessories (glasses, earrings, hats) by training-time augmentation robustness, or whether accessories cause systematic embedding shift that breaks cross-image consistency.

147. Trace whether the identity embedding dimension (512) is documented as a stable API contract, or whether future model updates might change dimensionality, breaking stored embeddings and requiring migration.

148. Examine whether identity embedding comparison thresholds (same-person > 0.75, different-person < 0.3) are calibrated on a diverse dataset or inherited from academic benchmarks that may not reflect the target user population.

149. Audit whether the `packages/sdk/src/client.ts` reconstructFromEmbeddings() mobile path (72KB payload) includes sufficient identity information for server-side likeness reconstruction, or whether the compressed representation loses identity fidelity.

150. **DECEPTION PROBE**: Determine whether "identity embedding and likeness locking" implies the browser locks identity before server involvement, when in reality ArcFace (166MB) may not be loaded in browser Phase 1 (capture-ready = 35MB), meaning identity locking only occurs server-side after upload.

151. Inspect whether the identity embedding is used to prevent unauthorized avatar creation from someone else's photos, or whether any uploaded photo produces an avatar regardless of identity authorization.

152. Trace whether identity embedding cosine similarity is computed in the browser using a fast SIMD-optimized dot product, or whether the computation uses naive JavaScript that is too slow for real-time cross-image comparison during capture.

153. Examine whether identity embedding extraction handles varying head poses consistently (embedding should be pose-invariant), or whether non-frontal poses produce systematically different embeddings that break cross-view consistency checking.

154. Audit whether the ArcFace model's license (Apache 2.0 for code, but InsightFace weights may have separate restrictions) is correctly classified in `configs/system/license_gates.json`, because weight-level restrictions differ from code-level licenses.

155. Determine whether the identity embedding is included in the exported GLB metadata, enabling downstream consumers (Unity, Unreal) to verify avatar authenticity against the original identity, or whether the embedding is lost at export.

156. Inspect whether the system handles identical twins (near-identical embeddings) by using additional distinguishing features, or whether twins produce effectively identical avatars due to embedding indistinguishability.

157. Trace whether the `packages/server/src/pipeline/identity-fusion.ts` trimmed-mean fusion of multiple ArcFace embeddings actually improves identity representation over single-image embedding, or whether averaging degrades discriminative power.

158. Examine whether the identity verification endpoint compares reconstructed avatar renders against original photos using the same ArcFace model, enabling quantitative likeness scoring that the UI could display to the user.

159. Audit whether the browser includes any mechanism to revoke or rotate identity embeddings when a user requests data deletion, ensuring GDPR right-to-erasure extends to cached embeddings in browser storage.

160. Determine whether the ArcFace ONNX model on R2 CDN is the same version used during identity-fusion training, or whether model version mismatch between export and inference causes systematic embedding drift.

161. Inspect whether the system's identity embedding comparison handles age variation (user looks older than 5-year-old photo), since ArcFace embeddings have known degradation for large age gaps.

162. Trace whether the identity locking process produces a human-interpretable confidence score ("95% likeness match") that the UI displays, or whether likeness is a binary pass/fail without graduation.

163. Examine whether identity embeddings from different ArcFace model versions (different training data, different architectures) are compatible, or whether upgrading the ArcFace model invalidates all stored embeddings.

164. Audit whether the system preserves identity embedding provenance (which model version, which input image, which preprocessing) in metadata, enabling debugging when likeness regressions are reported.

165. Determine whether the identity embedding space has been audited for demographic bias (accuracy variation across age, gender, ethnicity), and whether bias mitigation is documented and measurable.

---

## 5. Client-Side Coarse Reconstruction (Items 166–200)

166. Inspect whether DECA MobileNetV2 browser inference produces 236 FLAME parameters that include all six groups (shape[100], texture[50], expression[50], pose[6], camera[3], lighting[27]), or whether the browser model outputs only a subset, requiring server completion for the remaining parameters.

167. Trace whether the browser FLAME forward pass uses the correct parameter layout (shape[0:100], tex[100:150], expr[150:200], pose[200:206], cam[206:209], light[209:236]) matching the technical reference document, or whether a stale layout causes shape/expression confusion.

168. Examine whether the browser-side DECA MBV2 inference produces shape parameters with sufficient identity discrimination that two different people produce visibly different face shapes, or whether MBV2's limited capacity produces generic faces that all look similar.

169. Audit whether the browser FLAME model loads all required binary data (v_template, shapedirs, posedirs, J_regressor, weights, faces) from R2 CDN before attempting a forward pass, or whether missing data causes silent fallback to a placeholder mesh.

170. Determine whether the browser FLAME forward pass computes pose-corrective blendshapes (posedirs) or skips them for performance, because omitting pose correctives causes visible mesh artifacts when the jaw opens or the head tilts.

171. Inspect whether the browser FLAME computation runs in a Web Worker (`packages/workers/src/mesh.worker.ts`) to prevent main-thread blocking, because FLAME with 5023 vertices × 300 shape params × 3 coords = 4.5M multiply-adds takes 5-15ms on mobile, which competes with rendering.

172. Trace whether the browser stores the coarse reconstruction result (236 FLAME params + mesh vertices) in IndexedDB for offline editing, or whether the result is ephemeral and lost on page refresh, requiring re-capture.

173. Examine whether the browser coarse reconstruction provides a real-time preview during capture (updating mesh as the user moves), or whether reconstruction only occurs after capture completion, missing the opportunity for interactive guidance.

174. Audit whether DECA MBV2 inference handles non-neutral expressions in input photos (smiling, frowning) by separating expression from identity shape, or whether expression leaks into shape parameters, causing "smiling shape" artifacts.

175. **DECEPTION PROBE**: Determine whether "client-side coarse reconstruction" actually produces a visible 3D face mesh in the viewport or only generates 236 floating-point parameters that require additional server steps (texture projection, detail refinement) before anything meaningful is displayed to the user.

176. Inspect whether the browser FLAME mesh rendering uses the correct UV coordinates for texture mapping, or whether UV misalignment causes textures to appear shifted or stretched on the mesh surface.

177. Trace whether the browser coarse reconstruction handles partial face images (cropped forehead, covered chin) by producing reasonable FLAME parameters for visible regions, or whether partial faces cause catastrophic parameter estimation failure.

178. Examine whether the browser FLAME forward pass implements Linear Blend Skinning (LBS) for pose deformation, or whether it applies only shape and expression blendshapes without pose, causing a frozen-pose mesh.

179. Audit whether the browser coarse reconstruction output is deterministic (same input always produces same FLAME params), or whether WebGPU non-determinism produces different reconstructions across runs, confusing users.

180. Determine whether the DECA MBV2 coarse encoder has been fine-tuned or distilled specifically for browser deployment, or whether it's the standard research model that may not be optimized for real-time interactive use.

181. Inspect whether the browser mesh update pipeline (params → FLAME forward → geometry buffer update → Three.js render) achieves <33ms total latency for interactive slider editing, or whether the pipeline is too slow for responsive editing.

182. Trace whether the browser correctly initializes FLAME shape parameters to zero (average face) before inference, or whether uninitialized parameters cause garbage output on the first frame.

183. Examine whether the browser coarse reconstruction provides per-parameter confidence or uncertainty estimates, enabling the editor to indicate which facial features are reliable versus uncertain.

184. Audit whether the browser FLAME shapedirs (5023×3×100 or ×300) are loaded as a single binary or split across multiple files, since a single 18MB binary fetch blocks rendering until complete while split files enable progressive loading.

185. Determine whether the browser FLAME computation correctly handles batch size > 1 for temporal smoothing in video mode, or whether each frame is processed independently without batch optimization.

186. Inspect whether the coarse reconstruction provides sufficient quality for the user to decide whether to proceed with server refinement, or whether MBV2 quality is so low that users cannot evaluate their avatar before committing to server processing.

187. Trace whether the browser FLAME forward pass output (5023 vertices) is directly renderable by Three.js, or whether additional vertex processing (normal computation, tangent generation) is needed, because additional processing adds latency.

188. Examine whether the browser mesh includes pre-computed vertex normals from the FLAME model, or whether normals are computed per-frame from face geometry, since per-frame normal computation on 5023 vertices adds 2-5ms.

189. Audit whether the browser FLAME forward pass supports expression blendshape animation (mouth open, eye blink) independently of identity shape, enabling interactive expression preview without re-running coarse reconstruction.

190. Determine whether the browser DECA MBV2 model handles extreme lighting conditions (backlit, single harsh spotlight) by producing reasonable lighting parameters, or whether the model fails on non-studio lighting.

191. Inspect whether the browser coarse reconstruction pipeline provides error recovery when ONNX inference fails (GPU device lost, WASM OOM), automatically retrying with a reduced model or degraded mode rather than showing an opaque error.

192. Trace whether the browser FLAME mesh faces use the correct winding order (counter-clockwise for Three.js front-face) and whether inverted faces cause rendering artifacts (invisible face regions, inside-out normals).

193. Examine whether the browser stores multiple coarse reconstruction attempts (e.g., from different photos) and provides a comparison UI, or whether each new reconstruction overwrites the previous, losing the user's exploration history.

194. Audit whether the browser FLAME computation uses Float32 throughout or downcasts to Float16 for performance, because Float16 shapedirs would introduce quantization noise in mesh vertex positions visible as surface roughness.

195. Determine whether the browser coarse reconstruction produces camera parameters (scale, translation) that correctly position the mesh in the Three.js scene, or whether the mesh appears at an arbitrary position/scale requiring manual adjustment.

196. Inspect whether the DECA MBV2 coarse encoder input requires ImageNet normalization (mean=[0.485,0.456,0.406], std=[0.229,0.224,0.225]) or custom normalization, and whether the browser preprocessing applies the exact correct normalization.

197. Trace whether the browser coarse reconstruction is fast enough (<500ms including ONNX inference + FLAME forward + render) to provide interactive feedback during multi-image capture, or whether reconstruction latency makes feedback impractical.

198. Examine whether the browser stores the raw DECA MBV2 output (236 params) alongside the derived FLAME mesh, enabling the server to skip coarse inference and only run refinement (MICA + detail) on the pre-computed parameters.

199. Audit whether the browser coarse reconstruction handles profile views (>60° yaw) at all, or whether the DECA MBV2 model produces garbage for non-frontal inputs, since profile captures are common in multi-image mode.

200. Determine whether the browser coarse reconstruction's texture parameter output (50-dim PCA) is used to generate a rough face texture for preview, or whether texture is blank until server-side texture projection, making the preview mesh unrecognizable.

---

## 6. Client-Side Premium Finishing (Items 201–250)

201. Inspect whether the browser-side "premium finishing" constitutes a materially meaningful perceptual improvement over coarse reconstruction output, measurable by LPIPS, FID, or human preference study, or whether "premium" is a marketing label applied to basic post-process color grading.

202. Trace whether `packages/render/src/shaders/skin.ts` pre-integrated SSS implementation produces visible subsurface scattering under varying lighting angles, or whether the SSS effect is only perceptible under a single studio lighting setup, making it a demo-only feature.

203. Examine whether the skin SSS shader applies correctly to all skin regions (forehead, cheeks, nose, ears, neck) with anatomically plausible scattering radii, or whether a uniform scattering parameter produces unnatural results on thin-skin regions (ears, nose bridge).

204. Audit whether `packages/render/src/shaders/eyes.ts` cornea refraction (IOR 1.336) produces visible iris distortion that enhances realism, or whether the refraction is too subtle to perceive at viewport resolution, making it a wasted GPU computation.

205. Determine whether the eye shader's pupil dilation parameter is dynamically responsive to scene lighting (dilate in dark scenes, constrict in bright), or whether pupil size is static, missing an opportunity for embodied realism.

206. Inspect whether `packages/render/src/shaders/hair.ts` Kajiya-Kay anisotropic specular produces plausible hair sheen on the Three.js viewport, or whether the anisotropic highlight looks artificial compared to path-traced hair rendering.

207. Trace whether the hair color ramp (grayscale → 3-point RGB) in the hair shader can faithfully reproduce natural hair color variations (highlights, lowlights, gray roots), or whether the ramp produces flat, unnatural coloring.

208. Examine whether the "premium finishing" pipeline includes any face region segmentation that applies different rendering treatments to different facial zones (e.g., higher SSS on forehead, more specular on nose tip), or whether a single uniform shader is applied everywhere.

209. Audit whether the premium finishing produces results that are visually distinguishable from MetaHuman's Lumen-lit rendering in side-by-side comparison at 1080p, because if the difference is obvious then "MetaHuman-grade" is an unsupported claim.

210. Determine whether Three.js TSL shaders compile to efficient WGSL on WebGPU and GLSL on WebGL without shader compilation stalls, or whether shader compilation causes visible frame drops on first render.

211. Inspect whether the skin shader handles self-shadowing (nose shadow on cheek, brow shadow on eye) through shadow mapping or ambient occlusion, or whether the face appears flat without depth cues.

212. Trace whether the eye shader includes sclera vasculature (subtle red veins) and limbal ring darkening, or whether eyes appear as uniform white spheres that fall into uncanny valley territory.

213. Examine whether the lip rendering includes moisture/gloss variation (center more glossy, corners drier), or whether lips have uniform material properties that look artificial.

214. Audit whether the teeth rendering (if visible) includes translucency and proper occlusion behind lips, or whether teeth clip through lip geometry during expression animation.

215. Determine whether the "premium finishing" is a one-shot post-process applied once, or whether it runs continuously during editing so users can see finishing quality in real-time.

216. Inspect whether the finishing pipeline maintains temporal stability during animation (no flickering, no shimmer), or whether per-frame noise in shader evaluation causes visible temporal artifacts.

217. Trace whether finishing quality degrades gracefully on lower-tier devices (reduced SSS samples, simplified eye model) while maintaining recognizable premium quality, or whether fallback produces visibly ugly output.

218. Examine whether the browser premium finishing preserves identity-specific features (moles, freckles, skin texture) that were captured in the original photo, or whether finishing smooths away distinguishing details.

219. Audit whether the finishing pipeline handles diverse skin tones with correct subsurface scattering parameters (dark skin scatters differently than light skin), because a single set of SSS parameters produces unrealistic results on certain skin tones.

220. Determine whether the "MetaHuman-grade" claim is supported by any quantitative benchmark comparing Morphaze browser output to actual MetaHuman rendered output using standardized metrics (LPIPS, SSIM, FID, or human evaluation).

221. Inspect whether the finishing pipeline applies ambient occlusion to concavities (eye sockets, nostrils, behind ears) to ground the face in the scene, or whether the face appears to float without spatial context.

222. Trace whether the finishing pipeline includes any form of global illumination approximation (light probes, reflection maps) that makes the avatar respond to scene environments, or whether lighting is baked and static.

223. Examine whether the Three.js rendering achieves consistent 60fps during premium finishing on a mid-range laptop (Intel UHD Graphics), or whether the GPU shaders are too expensive for mainstream hardware.

224. Audit whether finishing quality is configurable (low/medium/high) to accommodate device capability, or whether there is only one quality level that either works well on high-end or poorly on low-end.

225. **DECEPTION PROBE**: Inspect whether the "premium finishing" code paths in `packages/render/src/shaders/` are actually invoked during the default rendering pipeline, or whether they exist as dead code that is imported but never called in the render loop, making premium finishing a repository fiction.

226. Determine whether the finishing pipeline's skin shader correctly handles the transition between face and neck, where skin properties change, or whether an abrupt material boundary creates a visible seam.

227. Trace whether the finishing pipeline uses screen-space reflections or environment reflections for eye corneas, because flat eyes without reflections are the single most common uncanny valley indicator.

228. Examine whether the hair shader handles alpha transparency correctly with proper depth sorting, or whether alpha-blended hair produces sorting artifacts (hair visible through itself, incorrect occlusion).

229. Audit whether the finishing pipeline renders at the viewport's native resolution or at a reduced internal resolution that is upscaled, because low-resolution rendering with upscaling produces visible blur that contradicts premium quality.

230. Determine whether the rendering pipeline includes any form of anti-aliasing (MSAA, FXAA, TAA) appropriate for the WebGPU/WebGL backend, because aliased edges on face contours are extremely noticeable.

231. Inspect whether the premium viewport includes depth-of-field as an artistic choice or as a permanent effect, because forced DoF during editing interferes with the user's ability to evaluate face details.

232. Trace whether bloom post-processing enhances the premium appearance or introduces halo artifacts around high-contrast edges (face against dark background), because bloom halos are a common real-time rendering defect.

233. Examine whether the finishing pipeline handles specular highlights on oily skin zones (T-zone: forehead, nose) differently from matte zones (cheeks), or whether specular is uniform.

234. Audit whether the finishing pipeline is GPU-memory efficient enough to maintain quality when multiple Three.js scenes are open (editor preview + embed widget), or whether multi-scene usage causes GPU memory exhaustion.

235. Determine whether the Three.js tone mapping (ACES filmic, Reinhard, or linear) is correctly configured for the premium finishing pipeline, because incorrect tone mapping crushes highlights or lifts shadows, ruining the digital-human appearance.

236. Inspect whether the environment lighting integration uses a high-dynamic-range (HDR) environment map, or whether standard-dynamic-range maps produce flat, unrealistic lighting on the avatar.

237. Trace whether the skin shader's Fresnel rim lighting intensity is view-angle-dependent (stronger at grazing angles), or whether it's a constant additive term that produces an unnatural glowing outline.

238. Examine whether the finishing pipeline handles the ear-to-head transition correctly where the mesh is thinnest, because SSS on thin geometry produces visible light leakage that looks like glowing ears.

239. Audit whether the finishing pipeline produces consistent results across Chrome, Firefox, and Safari WebGPU/WebGL implementations, or whether vendor-specific shader compilation differences cause visual inconsistencies.

240. Determine whether the premium finishing stack can be described as a "digital human rendering pipeline" with a straight face by comparing it to state-of-the-art browser-based digital human renderers (e.g., MetaHuman web viewer, Facebook Codec Avatars demo).

241. Inspect whether the finishing pipeline includes any form of micro-detail (pore-level normal mapping, skin imperfection maps) that contributes to realism, or whether the skin surface is smooth and plastic-looking.

242. Trace whether the eye rendering handles different eye colors correctly through iris texture or procedural generation, or whether all avatars have the same eye color regardless of the input photo.

243. Examine whether the lip shader handles the vermillion border (lip-skin transition) with appropriate color shift and translucency change, or whether lips abruptly change material at the border.

244. Audit whether the finishing pipeline handles facial hair (stubble, beard, mustache) as a rendering element, or whether facial hair is completely absent from the browser rendering, limiting realism for male avatars.

245. Determine whether the browser premium finishing produces output that would be acceptable as a profile picture, video conference avatar, or social media representation, or whether quality is only acceptable as a "tech demo."

246. Inspect whether the shader pipeline uses physically-based units (radiometric) for lighting calculations, or whether ad-hoc intensity values produce inconsistent appearance under different lighting conditions.

247. Trace whether the premium finishing handles the interior of the mouth (teeth, tongue, gums) when the jaw is open during expression animation, or whether the mouth interior is a black void.

248. Examine whether the rendering pipeline handles the transition between hair and skin at the hairline with appropriate softness, or whether a hard-edge alpha cutoff creates an unrealistic hair-skin boundary.

249. Audit whether the finishing pipeline's Three.js shaders are profiled for GPU time per frame, with budget allocation per shader pass, or whether shader optimization is ad-hoc without measurement.

250. Determine whether the premium finishing pipeline produces output that survives screenshot comparison with MetaHuman at 1:1 zoom without immediately revealing the rendering as non-MetaHuman quality.

---

## 7. WebGPU Renderer and Rendering Architecture (Items 251–295)

251. Inspect whether `packages/render/src/renderer.ts` WebGPURenderer initialization is guarded by `navigator.gpu` feature detection with proper async adapter request, or whether it assumes WebGPU availability and crashes on unsupported browsers.

252. Trace whether the WebGPU → WebGL fallback preserves all visual features (SSS, bloom, DoF, alpha hair) or whether the WebGL path drops features without notifying the user, creating a degraded experience that users blame on the product.

253. Examine whether Three.js version 0.171.0 WebGPU support is production-stable or experimental, and whether known WebGPU bugs in this version affect rendering correctness on any major browser.

254. Audit whether the DRACOLoader WASM decoder binary is served from R2 with appropriate cache headers, or whether it's loaded from Three.js CDN, introducing a third-party dependency that could break if the CDN is unavailable.

255. Determine whether the KTX2Loader BasisU transcoder targets the appropriate compressed texture format per platform (BC7 on desktop, ASTC on mobile, ETC2 on older mobile), because incorrect format selection causes visual artifacts or fallback to uncompressed textures.

256. Inspect whether Three.js OrbitControls damping factor (default 0.05-0.25) is tuned for avatar inspection, or whether default values produce either sluggish or oversensitive rotation that makes close-up face inspection frustrating.

257. Trace whether the renderer creates only one GPU device and shares it between Three.js and ONNX Runtime Web, or whether two separate GPU devices compete for GPU memory, because dual-device allocation halves available VRAM.

258. Examine whether the renderer handles window resize events correctly by updating canvas size, camera aspect ratio, and render target dimensions, or whether resize produces stretched/squished rendering.

259. Audit whether the rendering pipeline uses requestAnimationFrame for the render loop or setInterval, because setInterval doesn't synchronize with display refresh and causes tearing/judder.

260. Determine whether the renderer preserves drawing buffer between frames (preserveDrawingBuffer: true for screenshots) or clears it (preserveDrawingBuffer: false for performance), and whether this choice affects screenshot capture functionality.

261. Inspect whether the GLTF loader correctly handles PBR metallic-roughness workflow materials from the loaded GLB, or whether materials load with default values, losing the authored material appearance.

262. Trace whether shadow mapping is enabled for the 3-point studio lighting setup, and whether shadow resolution and bias are sufficient to prevent shadow acne and peter-panning artifacts on the face mesh.

263. Examine whether the renderer implements proper sRGB color management (texture color space, output encoding), or whether incorrect gamma causes washed-out or over-saturated colors.

264. Audit whether the GLB loader handles animation clip loading and creates proper Three.js AnimationClips, or whether animations are present in the GLB but ignored during loading.

265. Determine whether the renderer disposes of GPU resources (textures, geometries, materials) when swapping avatars, or whether resource accumulation causes GPU memory leaks that eventually crash the tab.

266. Inspect whether the EffectComposer post-processing pipeline operates at the full viewport resolution or at a reduced resolution, because sub-native rendering produces visible blur artifacts on retina displays.

267. Trace whether the renderer correctly handles device pixel ratio > 1 (retina displays) by rendering at the native hardware resolution, or whether it renders at logical pixel resolution and lets the browser scale, producing blurry output on HiDPI screens.

268. Examine whether the Three.js scene graph is optimized for the avatar use case (single character, simple lighting) or whether it includes unnecessary complexity (multiple cameras, render passes, unused lights) that wastes draw calls.

269. Audit whether the rendering pipeline achieves 60fps on an M1 MacBook Air in WebGL mode (the actual deployed path for most users), or whether it only achieves 60fps on high-end discrete GPUs in WebGPU mode.

270. Determine whether the renderer produces artifacts when the browser tab is backgrounded and foregrounded (lost context, corrupted textures), because GPU context loss without recovery causes black viewports.

271. Inspect whether morph target (blendshape) updates in the renderer use direct GPU buffer writes or require full geometry re-upload per frame, because re-upload of 5023 vertices at 60fps is 0.9GB/s of transfer bandwidth.

272. Trace whether the renderer correctly handles GLTF morph targets with more than 8 simultaneous active blendshapes, since Three.js has a default morph influence limit that may truncate ARKit 52 to the first 8.

273. Examine whether the renderer's environment map (for reflections and IBL) is a proper HDR format or LDR, because LDR environment lighting produces flat, unrealistic illumination that undermines premium finishing.

274. Audit whether the renderer handles transparent background rendering (for compositing use cases), or whether the background is always opaque, limiting avatar usage in video conference overlays.

275. **DECEPTION PROBE**: Inspect whether the Three.js renderer actually instantiates `WebGPURenderer` in production builds, or whether a build-time flag or runtime condition always selects `WebGLRenderer`, making the WebGPU renderer cosmetic code that is never executed.

276. Determine whether the renderer includes any GPU occupancy profiling (GPU timing queries, frame time breakdown) that would reveal whether the rendering pipeline is GPU-bound or CPU-bound.

277. Trace whether the renderer handles varying viewport sizes (embed widget 300×300 versus fullscreen 2560×1440) without quality degradation, because fixed-resolution render targets produce either wasted GPU work or insufficient quality.

278. Examine whether the renderer's depth buffer precision (24-bit or 32-bit) is sufficient to prevent z-fighting between near-parallel face surfaces (eyelids against eyeball, lips against teeth).

279. Audit whether the renderer handles high refresh rate displays (90Hz, 120Hz, 144Hz) by producing frames at the display's native rate, or whether it is capped at 60fps regardless of display capability.

280. Determine whether the Three.js scene includes frustum culling for the avatar mesh, or whether the entire mesh is submitted to the GPU even when only the face is visible in a close-up view.

281. Inspect whether the renderer correctly handles different aspect ratios (16:9, 4:3, 1:1) by adjusting camera field of view and framing, or whether non-16:9 viewports show distorted or poorly framed avatars.

282. Trace whether the renderer applies viewport-size-dependent quality scaling (more expensive shaders on large viewports, simplified on small), or whether the same shader complexity applies at all sizes.

283. Examine whether the renderer uses instanced rendering for any repeated geometry (e.g., hair strands, if applicable), or whether each element is a separate draw call.

284. Audit whether the renderer handles GLTF extensions (KHR_draco_mesh_compression, KHR_texture_basisu, KHR_materials_pbrSpecularGlossiness) correctly, or whether unsupported extensions cause silent material/mesh loading failures.

285. Determine whether the renderer includes a performance telemetry system that reports frame time, draw call count, and GPU memory usage, enabling automated performance regression detection across releases.

286. Inspect whether the renderer handles HDR display output (Display P3 color space, extended brightness) when available, or whether it assumes sRGB output on all displays.

287. Trace whether the Three.js camera near/far plane values are set appropriately for the avatar viewing distance (typically 0.3-3m), because inappropriate near/far planes cause depth buffer precision loss that manifests as z-fighting.

288. Examine whether the renderer produces consistent visual output across Chromium, Firefox, and Safari WebGPU/WebGL implementations, or whether browser-specific GLSL/WGSL compilation differences cause visual divergence.

289. Audit whether the renderer handles GPU thermal throttling on mobile devices (reduced GPU clock under sustained load), maintaining visual quality by reducing frame rate rather than producing corrupted frames.

290. Determine whether the rendering pipeline includes any form of level-of-detail (LOD) for the avatar mesh, reducing polygon count at far viewing distances, or whether the full 5023/9976 mesh is always rendered regardless of screen coverage.

291. Inspect whether the renderer correctly handles the "transparent" background option in `SceneSelector.tsx`, rendering with premultiplied alpha to enable compositing over arbitrary page content.

292. Trace whether the 3-point lighting setup in the renderer is configurable through the UI (SceneSelector), or whether lighting changes require code modification, limiting the user's ability to evaluate avatar appearance under different conditions.

293. Examine whether the renderer handles very long editing sessions (>1 hour) without GPU memory fragmentation causing performance degradation, because memory fragmentation is a common WebGPU issue.

294. Audit whether the renderer includes any screenshot or video capture capability that operates at a higher resolution than the viewport, enabling marketing-quality output from browser sessions.

295. Determine whether the WebGPU renderer path includes any compute shader usage for mesh processing or post-effects, or whether it only uses WebGPU for rasterization, underutilizing the WebGPU compute capability that distinguishes it from WebGL.

---

## 8. ONNX Runtime Web + WebGPU Execution Correctness (Items 296–335)

296. Inspect whether `packages/ml-core/src/runtime/onnx-loader.ts` creates ONNX Runtime Web sessions with the WebGPU execution provider explicitly specified, or whether it defaults to WASM and WebGPU is never actually selected.

297. Trace whether ONNX Runtime Web inference outputs (Float32Array) are retained on GPU memory or immediately copied to CPU heap, because GPU→CPU copy after every inference call negates the performance benefit of WebGPU execution.

298. Examine whether ONNX Runtime Web's WebGPU session supports the opset versions used in exported models (opset 11 for ArcFace/BiSeNet, opset 17 for DECA/SMIRK), or whether opset mismatch causes fallback to CPU or inference failure.

299. Audit whether concurrent ONNX sessions (face detection + landmark + DECA running simultaneously) share a single WebGPU device, or whether each session creates its own device, exhausting GPU memory.

300. **DECEPTION PROBE**: Determine whether `packages/ml-core/src/runtime/onnx-loader.ts` line 115 comment "WebGL EP for ONNX is less mature than WASM" means that in practice the system NEVER uses WebGPU for ONNX inference and always falls back to WASM, making all "GPU inference" claims false for ONNX execution.

301. Inspect whether ONNX Runtime Web's graph optimization level is set to "all" for production, or whether optimization is disabled for debugging, causing 2-5x slower inference.

302. Trace whether ONNX Runtime Web handles model loading from IndexedDB (ArrayBuffer) correctly, or whether it requires a URL/file path, since IndexedDB cache serves ArrayBuffers.

303. Examine whether the WebGPU execution provider in ONNX Runtime Web supports all operators used in the exported ONNX models (Conv, BatchNorm, Resize, Gather), or whether unsupported operators fall back to CPU mid-graph.

304. Audit whether ONNX session creation is lazy (on first inference) or eager (at model load time), because eager creation with GPU shader compilation can take 5-10 seconds and must complete before any inference.

305. Determine whether ONNX Runtime Web's memory usage grows monotonically during repeated inference calls due to GPU buffer leaks, or whether memory is properly reclaimed between inferences.

306. Inspect whether the system profiles ONNX inference latency per model per execution provider (WebGPU vs WASM vs CPU), producing data that validates or contradicts the WebGPU performance claims.

307. Trace whether the FP16 model variants on R2 (deca_coarse_mbv2_fp16.onnx, etc.) actually run in FP16 precision on WebGPU, or whether ONNX Runtime Web upcasts to FP32 internally, negating the size advantage.

308. Examine whether ONNX Runtime Web's WebGPU provider correctly handles dynamic batch dimensions in exported models, or whether dynamic shapes cause per-inference shape inference overhead.

309. Audit whether the system validates that ONNX model outputs have expected shapes before using them (e.g., DECA output must be [1, 236]), because shape mismatches from model version updates would produce silent corruption.

310. Determine whether ONNX Runtime Web sessions are properly closed when navigating away from pages that use ML inference, or whether abandoned sessions leak GPU memory.

311. Inspect whether the WASM execution provider uses SIMD instructions (WASM SIMD) when available, or whether it falls back to scalar WASM, because SIMD provides 4x speedup that separates "usable" from "unusable" performance.

312. Trace whether the WASM SIMD detection in `packages/ml-core/src/runtime/fallback-strategy.ts` uses WebAssembly.validate() with the correct SIMD module bytes, or whether detection is unreliable on certain browser versions.

313. Examine whether ONNX Runtime Web handles GPU device loss (caused by tab backgrounding or GPU driver crash) by automatically recreating the session, or whether device loss causes permanent inference failure requiring page reload.

314. Audit whether the system measures and reports ONNX inference memory usage (GPU and CPU) per model, enabling capacity planning for the combined model set within browser memory limits.

315. Determine whether ONNX Runtime Web's threading configuration (numThreads for WASM provider) is set based on device capability, or whether it defaults to single-threaded execution, underutilizing multi-core CPUs.

316. Inspect whether ONNX model warm-up (first inference is 5-10x slower due to compilation) is handled by running a dummy inference during initialization, or whether the user's first avatar operation suffers warm-up latency.

317. Trace whether the system handles ONNX Runtime Web version upgrades (new features, fixed bugs, breaking changes) through a version pinning strategy, or whether CDN-served ONNX Runtime can change without notice.

318. Examine whether ONNX models are loaded as protobuf binary (.onnx) or as the ONNX Runtime optimized format (.ort), because the .ort format loads faster and uses less memory.

319. Audit whether the inference pipeline handles NaN or Inf values in model outputs by detecting and rejecting corrupted results, or whether NaN propagates through FLAME computation and produces an invisible/corrupted mesh.

320. Determine whether the WebGPU execution provider reports its supported operators and precision modes, enabling the system to make informed decisions about model variant selection (FP32 vs FP16).

321. Inspect whether ONNX Runtime Web correctly handles the InsightFace det_10g model's non-standard input (640×640 with dynamic batch), or whether input tensor creation for this model is a special case with potential bugs.

322. Trace whether the system loads ONNX models sequentially or in parallel, because parallel loading can exhaust GPU memory during session creation, while sequential loading is slower but safer.

323. Examine whether ONNX Runtime Web's WebGPU provider supports the Resize operator (used in BiSeNet for upsampling), or whether Resize falls back to CPU, splitting the BiSeNet graph across GPU and CPU.

324. Audit whether the system includes integration tests that verify ONNX inference output correctness in the browser (comparing browser output to Python reference output), or whether browser inference is assumed correct without validation.

325. Determine whether ONNX Runtime Web's memory allocator reuses GPU buffers across inference calls for the same model, or whether it allocates fresh buffers each time, causing memory fragmentation.

326. Inspect whether the system handles ONNX model download failures (network timeout, corrupted file) with retry logic and integrity verification (SHA-256 check), or whether a corrupted download produces silent inference failure.

327. Trace whether ONNX Runtime Web can share GPU buffers with Three.js WebGPU renderer for direct tensor→texture transfer, or whether data must round-trip through CPU memory, adding 5-10ms of copy latency.

328. Examine whether the WASM provider's memory limit is configured to prevent exceeding the browser's per-tab WASM memory ceiling (2GB on 32-bit browsers, 4GB on 64-bit), because exceeding the limit causes an unrecoverable crash.

329. Audit whether the system includes a model compatibility matrix (which ONNX opset × which execution provider × which browser = supported/unsupported), enabling confident deployment decisions.

330. Determine whether ONNX Runtime Web's profiling API is used to measure per-operator execution time, identifying bottleneck operators that could be optimized or replaced.

331. Inspect whether the system handles the case where WebGPU is detected but ONNX Runtime Web's WebGPU provider fails to initialize (e.g., insufficient GPU memory), gracefully falling back to WASM without user-visible error.

332. Trace whether ONNX model inputs are pre-allocated as GPU tensors (IOBinding) or created as CPU tensors that are then uploaded, because pre-allocation avoids per-inference copy overhead.

333. Examine whether ONNX Runtime Web correctly handles the SMIRK encoder's multi-output topology (expression_params, pose_params, jaw_params, shape_params, cam, eyelid_params), or whether multi-output parsing has edge cases that produce incorrectly sliced tensors.

334. Audit whether the system uses ONNX Runtime Web's execution configuration to disable unnecessary graph optimizations for small models (3DDFA at 3MB doesn't benefit from extended optimization).

335. Determine whether ONNX Runtime Web's WebGPU shader compilation cache persists across page loads, or whether shaders are recompiled on every page load, causing a 5-10 second warm-up delay.

---

## 9. GPU-Resident Inference / Tensor Transfer Boundaries (Items 336–365)

336. Inspect whether ONNX inference output tensors from DECA MBV2 (236 floats) are kept as GPU-resident Float32Array or immediately transferred to CPU heap, because a 236-float GPU→CPU copy is negligible but establishes a pattern that scales poorly for larger outputs.

337. Trace whether the FLAME forward pass computation (matrix multiplications on 5023×3×300 shapedirs) runs on GPU via WebGPU compute shaders or on CPU via JavaScript typed arrays, because CPU FLAME computation is the bottleneck that prevents real-time interactive editing.

338. Examine whether the texture projection (UV → pixel color lookup) runs on GPU via fragment shader or on CPU via pixel iteration, because CPU texture projection on 1024×1024 textures takes 50-100ms which is too slow for interactive preview.

339. Audit whether the identity embedding comparison (512-dim dot product) uses GPU SIMD or CPU scalar math, because while a single dot product is fast on CPU, batched comparison across 24 images benefits from GPU parallelism.

340. Determine whether the BiSeNet segmentation output (19×512×512 float32 = 19MB) is transferred from GPU to CPU for post-processing, because 19MB transfer at ~1GB/s takes 19ms which is a significant fraction of the frame budget.

341. Inspect whether the browser-side FLAME shapedirs matrix (5023×3×100 = 6MB float32) is loaded as a GPU buffer for compute shader multiplication, or whether it resides in CPU memory forcing CPU-side computation.

342. Trace whether the SPARK adapter's per-frame ONNX inference (SMIRK encoder at 30fps) keeps inference outputs GPU-resident for direct Three.js morph target updates, or whether each frame's 61 floats round-trip through CPU.

343. Examine whether the post-processing pipeline (bloom, DoF, tone mapping) operates on GPU-resident render targets, or whether any pass requires CPU readback, because readback stalls the entire GPU pipeline.

344. Audit whether Three.js geometry buffer updates (mesh vertex positions after FLAME computation) use buffer sub-data update or full buffer re-upload, because full re-upload of 5023×3×4 = 60KB per frame is wasteful but still fast.

345. Determine whether the system uses WebGPU compute shaders for any operation that could benefit from GPU parallelism (FLAME forward pass, expression blending, normal computation), or whether all non-rendering computation runs on CPU.

346. Inspect whether GPU memory is shared between ONNX Runtime Web and Three.js through a common WebGPU device, or whether they operate on separate devices with separate memory pools, halving effective GPU memory.

347. Trace whether the progressive model loading (Phase 1-2-3) prioritizes GPU memory allocation for models that will be used first, or whether loading order is arbitrary and may exhaust GPU memory before critical models are loaded.

348. Examine whether the system monitors GPU memory usage and warns when approaching limits, or whether it blindly loads models until the GPU runs out of memory and crashes.

349. Audit whether the ONNX Runtime Web session keeps intermediate activation tensors in GPU memory between layers, or whether it copies them to CPU between operations, because CPU round-trips per layer multiply inference latency by 10x.

350. **DECEPTION PROBE**: Determine whether any marketing or documentation claims "GPU-resident inference and post-processing" while the actual runtime always executes ONNX inference on WASM CPU and only uses GPU for Three.js rendering, making "GPU-resident inference" a false claim about the compute pipeline.

351. Inspect whether the system implements double-buffering for FLAME mesh updates (compute new mesh in background buffer, swap on completion), or whether single-buffered updates cause visible tearing during interactive editing.

352. Trace whether the hair color ramp shader receives its input parameters through GPU uniform buffers or through JavaScript uniform setting, because JavaScript uniform updates trigger GPU pipeline flushes.

353. Examine whether the idle animation system (blink, breathe, saccade) updates morph target weights through batch GPU buffer writes or through individual per-target CPU-side updates, because 52 individual updates cause 52 GPU pipeline flushes per frame.

354. Audit whether the system uses WebGPU storage buffers to pass FLAME parameters directly from ONNX output to Three.js shader uniforms, avoiding CPU-side parameter marshaling.

355. Determine whether the ArcFace embedding (512×float32 = 2KB) is stored in GPU memory for rapid similarity comparison, or whether each comparison requires CPU-side computation, limiting throughput for multi-image batches.

356. Inspect whether texture loading from R2 CDN creates GPU-resident compressed textures (DDS, KTX2) that never decompress to CPU memory, or whether textures are decompressed to CPU RGBA arrays before uploading to GPU.

357. Trace whether the GLTF loader's Draco decompression happens in a Web Worker with the decompressed mesh uploaded directly to GPU, or whether decompressed data passes through the main thread.

358. Examine whether the system uses GPU timestamps (WebGPU timestamp queries) to measure actual GPU execution time, or whether it measures only CPU-side submission time, which hides GPU pipeline stalls.

359. Audit whether the system handles GPU out-of-memory by reducing model quality (switching to INT8 variants) rather than crashing, because graceful memory management is essential for devices with limited VRAM.

360. Determine whether the WebGPU device adapter request specifies `powerPreference: "high-performance"` to select discrete GPU over integrated GPU on dual-GPU systems, because selecting integrated GPU severely limits performance.

361. Inspect whether the system handles the transition from GPU-resident inference (WebGPU) to CPU-only inference (WASM fallback) by adjusting quality expectations and disabling GPU-dependent features, or whether fallback produces incorrect rendering.

362. Trace whether the system uses mapped GPU buffers for host-visible data (e.g., reading back inference results for display), or whether it creates staging buffers for every read operation.

363. Examine whether GPU memory is released when models are unloaded (e.g., switching from capture mode to edit mode), or whether stale models retain GPU memory indefinitely.

364. Audit whether the total GPU memory footprint of all browser-loaded models plus Three.js renderer fits within 2GB (typical mobile GPU limit), or whether the combined allocation exceeds mobile GPU capabilities.

365. Determine whether the system includes a GPU memory budget allocator that tracks consumption across ONNX sessions, Three.js renderer, and texture storage, preventing over-allocation before it causes a crash.

---

## 10. Viewport/Editor Architecture (Items 366–400)

366. Inspect whether `packages/editor-web/src/App.tsx` 8-tab editor shell with 5 existing + 5 new panels (SceneSelector, AnimationPicker, ExpressionPresets, EyewearSelector, FootwearSelector) can render all panels without JavaScript bundle size exceeding 500KB gzipped.

367. Trace whether face slider changes in `FaceSliders.tsx` trigger synchronous FLAME recomputation on every slider `onChange` event (potentially 100+ events per second during drag), or whether updates are debounced/throttled to a sustainable rate.

368. Examine whether the editor maintains undo/redo history for parameter changes (shape, expression, hair, clothing), or whether accidental slider changes are irreversible, forcing users to manually restore previous values.

369. Audit whether the AvatarScene Three.js component properly handles React re-renders without recreating the entire scene graph, because React re-rendering a Three.js canvas causes visible flicker and resource reallocation.

370. Determine whether the editor's ExportDialog supports real GLB export that includes the current mesh, skeleton, materials, and morph targets, or whether export produces a placeholder file with metadata only.

371. Inspect whether the editor preserves state across browser refresh (localStorage or sessionStorage) so users don't lose 30 minutes of customization to an accidental page reload.

372. Trace whether the editor's animation playback (AnimationPicker) integrates with the idle animation system, properly blending Mixamo skeletal animation with procedural blink/breathe, or whether enabling animation disables idle.

373. Examine whether the editor's scene background changes (SceneSelector) affect the Three.js environment lighting (IBL from HDRI), or whether background is purely visual and lighting remains static, causing material mismatch.

374. Audit whether the editor handles multiple simultaneous panel state changes (e.g., changing hair while adjusting face shape) without race conditions that produce inconsistent avatar state.

375. **DECEPTION PROBE**: Determine whether the editor's panels (FaceSliders, BodySliders, HairSelector, ClothingSelector, etc.) are actually wired to Three.js viewport updates, or whether slider changes only update React state without affecting the rendered avatar, making the editor a non-functional UI shell.

376. Inspect whether the editor's expression preset buttons (ExpressionPresets.tsx) animate smoothly from current expression to target expression, or whether preset selection causes an abrupt snap between expressions.

377. Trace whether the editor's toolbar Screenshot button produces a high-resolution PNG of the current viewport, or whether it captures at screen resolution which may be insufficient for marketing use.

378. Examine whether the editor's clothing/hair/eyewear asset selectors load 3D assets on-demand from R2, or whether they pre-load all assets, potentially downloading 100+ MB of assets the user never selects.

379. Audit whether the editor's bottom timeline bar with play/pause controls is functional or decorative, because a non-functional timeline creates false expectations about animation editing capability.

380. Determine whether the editor handles very large avatar meshes (>100K vertices from MetaHuman conform) with the same performance as FLAME meshes (5K vertices), or whether editor performance degrades with mesh complexity.

381. Inspect whether the editor provides keyboard shortcuts for common operations (undo: Ctrl+Z, export: Ctrl+E, reset camera: Home), or whether all interaction requires mouse clicks.

382. Trace whether the editor's viewport camera automatically frames the avatar face when switching between full-body and close-up views, or whether users must manually navigate the camera.

383. Examine whether the editor includes a visual diff between "before customization" and "after customization" states, enabling users to evaluate their changes objectively.

384. Audit whether the editor handles browser window resize by reflowing panels and viewport proportionally, or whether small windows produce overlapping/truncated UI.

385. Determine whether the editor integrates with the SDK's postMessage protocol to report changes to the parent page (for embed use cases), or whether the editor is standalone without embed communication.

386. Inspect whether the editor's save functionality persists the avatar state to Supabase (allowing cross-device editing), or whether save is local-only (browser storage).

387. Trace whether the editor provides a "share" feature that generates a URL to view the avatar (read-only), enabling users to show their creation without giving edit access.

388. Examine whether the editor handles concurrent editing by multiple users on the same avatar (collaborative editing), or whether it assumes single-user access and allows conflicting edits.

389. Audit whether the editor's asset selectors (hair, clothing, eyewear, footwear) display accurate thumbnails of 3D assets, or whether thumbnails are placeholder images that don't represent the actual 3D appearance.

390. Determine whether the editor includes accessibility features (keyboard navigation, screen reader support, color contrast compliance), or whether it's unusable for users with disabilities.

391. Inspect whether the editor's dark theme (#0a0a0a background) provides sufficient contrast for all UI elements (sliders, labels, buttons), because low contrast reduces usability in bright ambient lighting.

392. Trace whether the editor loads and initializes within 3 seconds on a mid-range mobile device, or whether heavy JavaScript bundles and asset loading cause unacceptable wait times.

393. Examine whether the editor's panel scroll behavior (vertical scrolling within each tab) uses native overflow scrolling or custom scroll implementation, because custom scrolling often conflicts with touch gestures on mobile.

394. Audit whether the editor includes loading states for each panel (skeleton screens, spinners) during asset loading, or whether panels appear blank while assets load, confusing users.

395. Determine whether the editor handles iOS Safari's viewport height quirks (100vh includes URL bar), or whether the bottom timeline bar is hidden behind the Safari URL bar on iPhone.

396. Inspect whether the editor's color picker (in SceneSelector custom color) supports recent/favorite colors, or whether users must manually enter hex values for repeated color selections.

397. Trace whether the editor provides visual feedback when the avatar is "thinking" (processing a heavy operation like FLAME recomputation), or whether the UI freezes without indication.

398. Examine whether the editor handles touch events for mobile devices (pinch-to-zoom on viewport, swipe between tabs), or whether it's desktop-only with mouse-dependent interactions.

399. Audit whether the editor can be embedded in an iframe with configurable initial state (pre-selected avatar, locked panels), or whether it always starts from a blank state.

400. Determine whether the editor's performance remains stable during extended sessions (>100 slider interactions, >10 hair swaps, >5 animation changes), or whether memory leaks cause progressive slowdown.

---

## 11. Skin, Eye, Lip, Mouth, and Hair Finishing Quality (Items 401–435)

401. Inspect whether skin SSS in `shaders/skin.ts` uses a pre-integrated BRDF lookup texture or runtime scattering calculation, because runtime calculation at full resolution is too expensive for 60fps while pre-integrated may lack accuracy for varying skin thicknesses.

402. Trace whether the SSS scattering radius adapts to the avatar's face proportions, or whether a fixed radius produces unrealistic scattering on larger or smaller faces.

403. Examine whether the eye shader implements caustic patterns on the iris from corneal refraction, or whether the iris appears uniformly lit, missing a key realism indicator.

404. Audit whether lip shading includes moisture variation across the lip surface (center wetter, edges drier) with Fresnel-dependent gloss, or whether lips have uniform material properties.

405. Determine whether the hair shader handles varying hair density (thin at temples, thick at crown) through opacity variation, or whether hair density is uniform everywhere.

406. Inspect whether the skin shader handles the transition between face and ear lobe correctly (ears are thinner with more visible SSS), or whether ears use the same parameters as cheeks.

407. Trace whether eye sclera rendering includes subtle red vascular patterns, or whether sclera appears as flat white surfaces that look artificial.

408. Examine whether the mouth interior (when visible during jaw animation) has any rendering treatment (dark cavity, teeth surface, tongue), or whether the mouth interior is a black void.

409. Audit whether the nose rendering includes subtle translucency at the nostrils and nasal bridge, where skin is thinnest and SSS is most visible.

410. Determine whether the eyebrow rendering handles hair-skin blending at the brow boundary, or whether eyebrows are hard-edged cutouts pasted onto the skin.

411. Inspect whether the hair shader produces correct shadow self-occlusion (hair casts soft shadows on the face), or whether hair and face are independently lit without shadow interaction.

412. Trace whether the skin shader includes a roughness map that varies across facial regions (oily T-zone versus dry cheeks), or whether roughness is uniform, producing a plastic appearance.

413. Examine whether the eye shader renders the tear meniscus (liquid line at lower eyelid) that adds significant realism to close-up eye rendering.

414. Audit whether the lip shader handles the Cupid's bow highlight (specular highlight on the philtral columns) that is a strong realism cue.

415. Determine whether the skin pore detail is represented through normal mapping, displacement mapping, or not at all, because pore-less skin is the primary "CG character" tell at close range.

416. Inspect whether the hair rendering handles backlighting correctly (rim light through thin hair creates a glow effect), or whether hair is opaque to all light.

417. Trace whether the skin color map includes undertone variation (warm/cool zones, hemoglobin concentration patterns), or whether skin color is uniform from a single texture sample.

418. Examine whether the eye rendering handles the caruncle (inner eye corner pink tissue) as a distinct material, or whether it's rendered as plain skin.

419. Audit whether the finishing quality holds up at 4K resolution (3840×2160), or whether shader precision or texture resolution causes visible artifacts at high resolution.

420. Determine whether the finishing pipeline handles ethnic diversity in skin rendering (different melanin distributions, different subsurface scattering characteristics), or whether a single "average skin" shader is used for all users.

421. Inspect whether eyelash rendering exists at all, or whether eyelashes are absent, which is extremely noticeable in close-up views.

422. Trace whether the finishing produces convincing results under both warm (3200K) and cool (6500K) lighting, or whether the shader is tuned for neutral lighting only.

423. Examine whether the skin shader handles age-related skin changes (wrinkles, age spots, skin laxity) that may be present in the input photo.

424. Audit whether the hair shader supports multiple hair types (straight, wavy, curly, coily) through different rendering parameters, or whether a single hair type is assumed.

425. **DECEPTION PROBE**: Determine whether the "premium finishing quality" claim is backed by any A/B comparison study, user survey, or quantitative perceptual metric (LPIPS < 0.15 vs MetaHuman reference), or whether "premium" is an unsubstantiated marketing adjective.

426. Inspect whether the skin finishing handles tattoos, birthmarks, or skin conditions visible in the input photo.

427. Trace whether the lip color adapts to the user's natural lip color from the input photo, or whether a default lip color is applied.

428. Examine whether the eye color extraction from the input photo is accurate enough to reproduce heterochromia or unusual iris patterns.

429. Audit whether the finishing quality is perceptually consistent across different scene backgrounds (dark studio, bright outdoors), or whether the avatar looks good only in the default scene.

430. Determine whether the finishing pipeline applies any form of face symmetry enforcement that might overcorrect natural asymmetry, reducing likeness fidelity.

431. Inspect whether the teeth rendering (when jaw is open) includes proper translucency and color variation (slightly yellow, whiter at edges).

432. Trace whether the finishing pipeline handles facial piercings, jewelry, or face paint visible in the input photo.

433. Examine whether the rendering pipeline correctly handles the eye catchlight (specular reflection of the light source visible in the cornea), which is critical for life-like eyes.

434. Audit whether the finishing quality improves perceptibly with WebGPU versus WebGL, justifying the WebGPU positioning, or whether the quality difference is imperceptible.

435. Determine whether the finishing pipeline's quality is documented with before/after comparison images in the repository, enabling objective quality assessment.

---

## 12. Breathing, Idle Micro-Motion, and Premium Embodiment (Items 436–465)

436. Inspect whether `packages/render/src/idle-animation.ts` blink animation (3-phase: 0.06s close, 0.04s hold, 0.1s open) produces a natural-looking blink, or whether the fixed timing looks robotic regardless of context.

437. Trace whether the breathing animation (sinusoidal jaw open at 15 breaths/min) is subtle enough to be subconsciously perceived without being consciously noticed, because overly visible breathing looks like panting.

438. Examine whether eye saccades (random target ±15°H, ±10°V) include microsaccades (tiny 0.5° movements) that occur even during fixation, because eyes that are perfectly still look dead.

439. Audit whether the Perlin-like head drift uses independent frequency components for yaw, pitch, and roll, or whether all axes are correlated, producing unrealistic synchronized oscillation.

440. Determine whether the idle animation system respects the current expression (e.g., doesn't blink during a squint expression preset, doesn't breathe during a held-breath pose).

441. Inspect whether the idle animation weights are correctly blended with user-set expression weights through additive blending, or whether idle animation overwrites expression settings.

442. Trace whether the idle animation timing is stochastic (varied blink interval, breathing irregularity) or perfectly periodic, because perfect periodicity is immediately detectable as artificial.

443. Examine whether the idle animation handles extended stillness (user not interacting for >30 seconds) by adding occasional weight shifts or gaze changes, preventing the avatar from appearing frozen.

444. Audit whether the idle animation system continues running during export/screenshot, or whether it can be paused to capture a clean frame without motion blur.

445. Determine whether the idle animation affects skeleton bones (neck, spine) or only morph targets (face), because body-level micro-motion (weight shift, shoulder drift) is important for full-body avatars.

446. Inspect whether the saccade animation includes smooth pursuit movements (slow tracking) in addition to ballistic saccades (rapid jumps), because eyes that only jump without smooth tracking look mechanical.

447. Trace whether the blink rate adapts to the avatar's current activity (faster during rapid gaze changes, slower during steady fixation), or whether blink rate is constant.

448. Examine whether the breathing animation is visible on the chest/abdomen for full-body avatars, or whether it only affects the jaw, which is anatomically incorrect.

449. Audit whether the micro-motion system handles transitions between active tracking (SPARK live camera mode) and idle mode seamlessly, without a visible snap between tracked and procedural motion.

450. **DECEPTION PROBE**: Determine whether the idle animation system constitutes "premium embodiment" as claimed, or whether it's a minimal procedural animation system (blink + breathe + saccade) that any game engine idle system provides, making "premium" an overclaim.

451. Inspect whether the micro-motion is coordinated across multiple body parts (eye saccade triggers subtle head turn, breathing affects shoulder position), or whether each system operates independently without natural coordination.

452. Trace whether the idle animation parameters (blink interval range, saccade amplitude, breathing rate) are empirically calibrated from human observation data, or whether they are arbitrarily chosen values.

453. Examine whether the idle animation handles the interaction between morph targets and skeleton deformation correctly, or whether double-deformation causes mesh artifacts (e.g., jaw opens too far because both morph and bone contribute).

454. Audit whether the idle animation system has per-character variation (different blink patterns, different breathing rhythms per avatar), or whether all avatars have identical micro-motion, making them look like copies.

455. Determine whether the idle animation includes involuntary micro-expressions (brief flashes of emotion) that add psychological realism, or whether the face remains emotionally neutral between expressions.

456. Inspect whether the idle system handles the transition from one expression preset to another with emotional blending (e.g., smile fading naturally), or whether expression changes are instant.

457. Trace whether the gaze controller handles attention switching between multiple targets (e.g., camera → something to the side → back to camera) with natural eye-head-neck coordination delays.

458. Examine whether the blink animation deforms the eyelid mesh smoothly (curved eyelid surface following the eyeball) or linearly (flat eyelid cutting through the eyeball), because linear interpolation produces mesh intersection.

459. Audit whether the idle animation frame rate is tied to the rendering frame rate, or whether it runs at a fixed rate that may not align with the display, causing motion judder.

460. Determine whether the micro-motion system includes any personality parameters (energetic vs calm, confident vs shy) that affect motion characteristics.

461. Inspect whether the saccade system avoids anatomically impossible eye positions (extreme divergent gaze, eyes rolling up completely), which would produce disturbing visual artifacts.

462. Trace whether the breathing system modulates speech-like mouth movements when no actual speech is occurring, or whether the mouth remains completely still during non-speaking idle, which looks unnatural.

463. Examine whether the idle system handles the "uncanny valley of motion" — movements that are too slow look like slow-motion, too fast look twitchy — by keeping motion parameters within the natural human range.

464. Audit whether the idle animation is disabled or reduced during heavy GPU operations (ONNX inference, mesh loading) to prevent frame drops, or whether it runs regardless and causes stuttering.

465. Determine whether the idle animation system is documented with video comparisons showing avatar with and without micro-motion, demonstrating the perceptual improvement that justifies the "premium embodiment" label.

---

## 13. ARKit / Viseme / Animation-Ready Outputs (Items 466–495)

466. Inspect whether `packages/flame/src/flame-blendshape.ts` mapToARKit52() mapping matrix is derived from training data (paired FLAME expressions and ARKit recordings), or whether it's a hand-tuned approximation that may not accurately represent all 52 blendshapes.

467. Trace whether the ARKit blendshape weights output from the mapping are clamped to [0, 1] range and mutually consistent (e.g., eyeBlinkLeft + eyeSquintLeft <= 1.0), or whether overconstrained weights produce mesh artifacts.

468. Examine whether the 15 Oculus viseme generation from ARKit weights accurately represents all English phonemes, or whether the mapping is approximate, producing incorrect mouth shapes for certain sounds.

469. Audit whether the exported avatar GLB includes the ARKit 52 blendshapes as named morph targets that Unity's SkinnedMeshRenderer and Unreal's MorphTarget system can directly consume.

470. Determine whether the ARKit blendshape names in the exported GLB exactly match Apple's ARKit face anchor naming convention (e.g., "eyeBlinkLeft" not "eye_blink_left"), because naming mismatches break standard face tracking integrations.

471. Inspect whether the viseme generation handles coarticulation (blending between consecutive phonemes), or whether each viseme is applied independently, producing choppy mouth animation.

472. Trace whether the ARKit mapping produces symmetric results for symmetric blendshapes (eyeBlinkLeft intensity equals eyeBlinkRight intensity for symmetric input), or whether asymmetric mapping artifacts produce lopsided expressions.

473. Examine whether the animation export includes a rest pose that is explicitly neutral (zero weights on all blendshapes), or whether the rest pose has non-zero blendshape residual.

474. Audit whether the exported morph targets have correct vertex deltas (position offsets from rest pose), not absolute positions, because absolute positions prevent proper blending in game engines.

475. **DECEPTION PROBE**: Determine whether "ARKit-ready outputs" means the blendshapes are actually tested with Apple's ARKit face tracking system and produce correct facial animation, or whether "ARKit-ready" merely means 52 blendshapes exist with approximately correct names, without validation.

476. Inspect whether the viseme output timing is synchronized with audio input (for Audio2Face or VOCA use cases), or whether visemes are generated independently of audio, producing unsynchronized lip movement.

477. Trace whether the blendshape weights are temporally smoothed for animation export (preventing jitter between keyframes), or whether raw frame-by-frame weights produce noisy animation curves.

478. Examine whether the exported blendshapes include corrective shapes (shapes that activate to fix artifacts when multiple blendshapes are combined), or whether extreme combinations produce mesh self-intersection.

479. Audit whether the mapping handles the ARKit tongue-related blendshapes (tongueOut) correctly, or whether tongue blendshapes are zeroed because FLAME doesn't model the tongue.

480. Determine whether the viseme weights are suitable for real-time lip sync in Unity (latency < 100ms from audio to viseme), or whether the generation introduces latency that desynchronizes audio and animation.

481. Inspect whether the animation export pipeline includes the blendshape normals (for correct lighting during animation), or whether normals are only present for the rest pose and animation produces lighting artifacts.

482. Trace whether the ARKit mapping handles asymmetric face inputs (one eye more open than the other in the captured expression), preserving asymmetry in the mapped blendshapes.

483. Examine whether the 52 ARKit blendshapes cover all needed expressions for VTubing applications (Live2D integration, VSeeFace compatibility), or whether missing blendshapes limit VTubing utility.

484. Audit whether the exported GLB's morph target weights are normalized to the same scale as ARKit (0.0 = neutral, 1.0 = maximum), or whether a different scale breaks standard integration.

485. Determine whether the blendshape export handles secondary motion (jiggle on cheeks, skin sliding on skull) or only primary deformation, because missing secondary motion makes animation look rigid.

486. Inspect whether the viseme-to-ARKit reverse mapping exists (ARKit weights → viseme) for applications that receive ARKit input and need to display visemes.

487. Trace whether the ARKit mapping matrix is versioned and included in the manifest, enabling consumers to detect when the mapping changes and re-calibrate their integration.

488. Examine whether the exported avatar includes animation clips (idle, walk, talk) alongside blendshapes, or whether consumers must provide their own skeletal animation.

489. Audit whether the blendshape export is tested with the three major target engines (Unity, Unreal, Godot) and documented with integration guides.

490. Determine whether the ARKit blendshape order in the exported GLB matches the canonical ARKit order, or whether reordering is needed, because order-dependent systems would break.

491. Inspect whether the FLAME-to-ARKit mapping preserves the perceptual intensity of expressions (a smile that's 50% in FLAME should look 50% in ARKit), or whether intensity is distorted.

492. Trace whether the viseme generation produces clean mouth closure for silence (lips fully closed, no residual opening), because a slightly open mouth during silence is a common animation artifact.

493. Examine whether the export includes jaw bone rotation curves alongside morph target weights, because some engines use bone-based jaw animation instead of morph targets.

494. Audit whether the ARKit mapping handles edge cases (extreme eye closure, maximum jaw open, extreme cheek puff) without producing self-intersecting mesh geometry.

495. Determine whether the system validates that all 52 ARKit blendshapes produce visually distinct deformations, or whether some blendshapes have negligible visual effect, indicating mapping quality issues.

---

## 14. Export Packaging and Portability (Items 496–525)

496. Inspect whether the browser-side export (`packages/avatar/src/exporter.ts`) produces a GLB file that opens correctly in glTF Validator (Khronos reference), or whether the file contains non-standard extensions that break interoperability.

497. Trace whether the exported GLB includes all necessary data for standalone use (mesh, skeleton, materials, textures, blendshapes, animation), or whether it references external resources that are unavailable offline.

498. Examine whether the Draco mesh compression in the exported GLB uses quantization levels that preserve facial detail (position quantization >= 14 bits), or whether aggressive compression causes visible surface aliasing.

499. Audit whether the exported GLB file size is reasonable for target use cases (< 5MB for web, < 15MB for game engine, < 50MB for VFX), or whether uncompressed textures bloat the file.

500. **DECEPTION PROBE**: Determine whether the export dialog claims "GLB, FBX, VRM" formats but only GLB actually works, with FBX and VRM producing empty files or errors, because non-functional format options mislead users about export capability.

501. Inspect whether the exported skeleton uses a widely compatible bone hierarchy (Mixamo naming or Unity Humanoid naming), or whether custom bone names require manual retargeting in every target engine.

502. Trace whether the exported materials use standard glTF PBR metallic-roughness workflow, or whether custom material extensions break rendering in engines that expect standard PBR.

503. Examine whether the exported textures are embedded in the GLB binary or referenced as external URLs, because external texture references fail when the GLB is loaded offline.

504. Audit whether the export metadata includes FLAME parameter values, identity embedding, pipeline version, and creation timestamp, enabling future re-processing or debugging.

505. Determine whether the exported GLB round-trips correctly (export from Morphaze → import into Blender → export from Blender → import into Unity), or whether data is lost at each conversion step.

506. Inspect whether the export preserves UV coordinates that are compatible with texture projection tools, or whether UV layout differs from the standard FLAME UV template.

507. Trace whether the exported skeleton bind pose matches the A-pose or T-pose expected by animation retargeting systems, or whether an incompatible bind pose causes twisted limbs when animation is applied.

508. Examine whether the export includes the mesh topology information needed for subdivision surface rendering in DCC tools, or whether the flat triangle mesh prevents smooth subdivision.

509. Audit whether the VRM export format (when implemented) includes VRM-specific metadata (license, author, character name, expression presets), or whether it's a renamed GLB without VRM semantic data.

510. Determine whether the FBX export (when implemented) preserves morph targets through the FBX format conversion, because FBX morph target support varies across versions and importers.

511. Inspect whether the export handles mesh level-of-detail (LOD 0: full resolution, LOD 1-4: decimated) for game engine use, or whether only the highest detail mesh is exported.

512. Trace whether the exported GLB includes vertex colors (if used for face region masking), or whether vertex color data is stripped during export, losing metadata that could be useful for downstream processing.

513. Examine whether the export pipeline computes and embeds mesh tangent vectors, because missing tangents cause incorrect normal mapping in engines that don't auto-compute tangents.

514. Audit whether the export includes animation clip boundaries and loop markers that enable seamless loop playback in game engines.

515. Determine whether the export file naming convention is predictable and machine-parseable (e.g., `{avatar_id}_{format}_{version}.glb`), enabling automated batch processing.

516. Inspect whether the export pipeline handles very large exports (high-poly MetaHuman mesh + 4K textures + all blendshapes) without browser memory exhaustion.

517. Trace whether the export includes copyright/license metadata that downstream consumers can read, documenting the avatar's creation pipeline and license terms.

518. Examine whether the exported GLB is compatible with web-based 3D viewers (<model-viewer>, Sketchfab, Poly Pizza) without modification.

519. Audit whether the export pipeline validates the output file (glTF validation, file size sanity check) before presenting it to the user for download.

520. Determine whether the export supports selective inclusion (export mesh only, export with/without animation, export with/without blendshapes), or whether it's all-or-nothing.

521. Inspect whether the exported textures use appropriate compression (JPEG for albedo, PNG for normal maps with alpha), or whether all textures use the same format regardless of content type.

522. Trace whether the export handles the case where the user has not applied any customization (all sliders at zero), producing a valid default avatar rather than an error.

523. Examine whether the export pipeline runs in a Web Worker to prevent main thread blocking during file generation, or whether large exports freeze the UI.

524. Audit whether the export includes a manifest file or metadata block that lists all included assets, enabling automated asset management in production pipelines.

525. Determine whether the browser-side export can produce a file without any server interaction, or whether export triggers a server request for final packaging, violating the local-first principle.

---

## 15. Schema Design and Cross-Runtime Contracts (Items 526–555)

526. Inspect whether the FLAME parameter layout (shape[0:100], tex[100:150], expr[150:200], pose[200:206], cam[206:209], light[209:236]) is documented as a versioned API contract, or whether layout changes would silently break all consumers.

527. Trace whether the Prisma schema at `apps/web/prisma/schema.prisma` Avatar model stores FLAME parameters as structured fields or as opaque JSON, because JSON storage prevents type safety and query optimization.

528. Examine whether the schema contracts between browser and server use shared TypeScript types (from a common package), or whether types are independently defined in each package, enabling silent schema drift.

529. Audit whether the MetaHumanTemplate schema's shapeCentroid (Float32[100]) uses the same coordinate space as FLAME shape parameters, or whether a coordinate system mismatch causes incorrect template selection.

530. Determine whether the API response schemas include versioning (`api_version: "v1"`) that enables backward-compatible evolution, or whether schema changes break existing SDK consumers.

531. Inspect whether the identity embedding schema (512-dim Float32Array) includes the ArcFace model version that produced it, enabling consumers to detect incompatible embeddings from different model versions.

532. Trace whether the export package schema (mesh, textures, params, landmarks, quality) is documented as a formal specification, or whether consumers must reverse-engineer the package structure.

533. Examine whether the job status schema (PENDING, PROCESSING, COMPLETED, FAILED) includes sub-states or progress percentages that enable meaningful progress display, or whether status changes are coarse-grained.

534. Audit whether the WebSocket message schema (livelink_face, biometric_heartbeat) includes message version and schema validation, or whether malformed messages cause server crashes.

535. Determine whether the FLAME binary data schema (faces.bin, v_template.bin, etc.) includes type/shape metadata in the manifest, or whether consumers must hard-code array shapes.

536. Inspect whether the ARKit blendshape weight schema preserves the ordering and naming convention across all export formats (GLB, FBX, VRM), or whether format-specific serialization reorders blendshapes.

537. Trace whether the R2 asset path schema (`avatars/{userId}/{avatarId}/`) is enforced by the API or convention-only, because convention-only paths can be violated by implementation bugs.

538. Examine whether the Prisma schema's AvatarExportJob model stores the export configuration (format, compression, included features) that produced the exported file, enabling reproducible exports.

539. Audit whether the BillingEvent schema captures enough detail (model used, inference duration, output size) for accurate usage-based billing, or whether billing is approximate.

540. Determine whether the schema evolution strategy is additive-only (new fields always optional), or whether required field additions would break existing API consumers.

541. Inspect whether the AnalyticsConsent schema correctly models the legal requirement for granular consent (separate consent per purpose), or whether it uses a single boolean.

542. Trace whether the MonthlyQuota schema handles timezone correctly (quota period in UTC? user timezone? org timezone?), because timezone bugs cause incorrect quota enforcement.

543. Examine whether the ApiKey schema's permissions array uses a defined vocabulary, or whether arbitrary strings are accepted, enabling permission values that no code path checks.

544. Audit whether the GeoEvent schema's country field uses ISO 3166-1 alpha-2 codes consistently, or whether mixed formats (full names, alpha-3, numeric) prevent reliable geographic analysis.

545. Determine whether the RateLimitBucket schema's composite key format ("{orgId}:{endpoint_group}") handles colons in orgId, or whether colons in orgId would corrupt the key.

546. Inspect whether the CacheEntry schema's contentHash (SHA-256) is computed consistently (same algorithm, same input normalization) across all producers, or whether hash mismatch causes cache misses.

547. Trace whether the WebhookEndpoint schema's event filtering (which events to receive) is enforced server-side or just a client preference, because unenforced filters waste webhook delivery bandwidth.

548. Examine whether the Membership schema's role values ("owner", "admin", "member", "viewer") have a documented privilege hierarchy with clear permission boundaries.

549. Audit whether the PersonalityProfile schema stores expression presets in a format that is portable across avatar versions, or whether profile data is tightly coupled to a specific mesh topology.

550. **DECEPTION PROBE**: Determine whether the schema layer claims cross-runtime portability (browser, server, Unity, Unreal) while actually containing Node.js-specific types (Buffer, Stream) that prevent browser compilation, proving the schema is not truly cross-runtime.

551. Inspect whether the animation clip schema preserves timing information (keyframe timestamps, loop boundaries) that enable seamless playback across different frame rates.

552. Trace whether the deep-stack job schema includes all information needed to reproduce the pipeline output (input params, model versions, pipeline configuration), enabling deterministic rebuilds.

553. Examine whether the pre-conform validation schema defines explicit pass/fail thresholds, or whether thresholds are buried in code and not queryable by API consumers.

554. Audit whether the schema for the optional Unreal lane (ConformInput, ConformOutput) is defined independently of the browser-first lane, ensuring lane isolation at the schema level.

555. Determine whether schema validation middleware (zod, joi, or TypeScript runtime checks) is applied to all API endpoints, or whether invalid request payloads reach the pipeline and cause cryptic errors.

---

## 16. Backend Control Plane and Lightweight Cloud Placement (Items 556–585)

556. Inspect whether the Vercel serverless deployment at `apps/web/` handles long-running requests (SSE streams lasting 30+ seconds) within Vercel's function timeout limits, or whether timeouts cause premature stream disconnection.

557. Trace whether the Express server at `packages/server/` is intended to run on Vercel Serverless Functions or a separate persistent process, because serverless cold starts (5-10 seconds) make model warm-up impractical.

558. Examine whether Supabase free tier (500MB database, 1GB storage, 50K MAU) is sufficient for the target user base, or whether early adoption would exceed free tier limits and require paid upgrade.

559. Audit whether the API control plane (auth, sessions, quota, billing) can run entirely on Vercel serverless without persistent state, or whether in-memory job stores require a persistent server process.

560. Determine whether the backend handles CORS correctly for cross-origin SDK embedding, or whether restrictive CORS blocks legitimate third-party integrations.

561. Inspect whether the rate limiting middleware at `packages/server/src/middleware/rate-limit.ts` works on serverless (shared token bucket requires shared state), or whether each serverless instance has its own bucket, defeating rate limiting.

562. Trace whether the quota enforcement at `packages/server/src/middleware/quota.ts` deferred increment (res.on('finish')) works correctly on serverless platforms where the response object may not emit 'finish', causing quota leaks.

563. Examine whether the API's auth middleware correctly validates both API keys and Supabase JWT tokens, supporting both SDK integration (API key) and web app (JWT) authentication flows.

564. Audit whether the backend properly gates premium features (MetaHuman conform, batch processing) behind plan-based entitlement checks, or whether feature gating is bypassed.

565. Determine whether the backend includes request logging with correlation IDs that enable tracing a user's request through capture → upload → reconstruct → export, or whether debugging requires manual log correlation.

566. Inspect whether the backend's health check endpoint returns meaningful status (database connectivity, model readiness, R2 accessibility), or whether it returns 200 OK regardless of actual health.

567. Trace whether the SSE streaming endpoint handles client disconnection gracefully (cleaning up listeners, freeing resources), or whether abandoned SSE connections leak memory.

568. Examine whether the backend handles concurrent requests from the same user correctly (two simultaneous reconstructions), or whether concurrent requests corrupt shared state.

569. Audit whether the backend's error responses follow a consistent format (error code, message, correlation ID) across all endpoints, enabling SDK consumers to handle errors programmatically.

570. Determine whether the backend includes request validation (body schema, header requirements, file size limits) for all endpoints, or whether some endpoints accept arbitrary payloads.

571. Inspect whether the backend's Stripe webhook handler validates webhook signatures before processing, or whether unsigned webhooks are accepted, enabling fake billing events.

572. Trace whether the backend handles database connection failures gracefully (circuit breaker, retry, degraded mode), or whether a Supabase outage crashes the entire API.

573. Examine whether the backend's GDPR erasure endpoint actually executes deletion within the required timeframe (30 days), or whether deletion is queued indefinitely.

574. Audit whether the backend's security headers (CSP, HSTS, X-Frame-Options, X-Content-Type-Options) are correctly configured for all response types, not just HTML.

575. **DECEPTION PROBE**: Determine whether the backend claims "lightweight API only" while actually running ONNX Runtime Node for server-side ML inference, making it a heavy GPU-dependent backend that contradicts the lightweight control plane positioning.

576. Inspect whether the backend handles API version deprecation by returning warnings in response headers, or whether version changes break existing integrations without notice.

577. Trace whether the backend's Sentry integration captures structured error context (user ID, org ID, avatar ID, model version), or whether errors are generic and unhelpful for debugging.

578. Examine whether the backend properly enforces org-level data isolation (tenant A cannot access tenant B's avatars), or whether tenant isolation is incomplete.

579. Audit whether the backend's presigned URL generation for R2 includes appropriate expiry times and path constraints, or whether overly broad URLs enable unauthorized access.

580. Determine whether the backend includes admin endpoints for operational tasks (force-expire jobs, clear cache, disable model), or whether operations require direct database manipulation.

581. Inspect whether the backend's WebSocket server handles connection limits (maximum connections per org), or whether a single malicious client can exhaust server connection capacity.

582. Trace whether the backend's job store cleanup runs automatically (expired job deletion), or whether abandoned jobs accumulate indefinitely consuming storage.

583. Examine whether the backend handles graceful shutdown (drain active connections, complete in-progress jobs), or whether process termination causes data loss.

584. Audit whether the backend's analytics tracking respects consent settings (no tracking without consent, no PII in analytics), or whether tracking occurs regardless of consent.

585. Determine whether the backend's error handling prevents information leakage (stack traces, internal paths, model versions) in production error responses.

---

## 17. R2 / Asset / Model Distribution Strategy (Items 586–615)

586. Inspect whether R2 bucket `avatar-studio-assets` has public access configured for model/asset delivery, or whether every browser request requires a presigned URL, adding API latency to every asset load.

587. Trace whether R2 `releases/current.json` is fetched by the browser to determine the active model version, and whether the browser correctly handles version transitions without mixing old and new model files.

588. Examine whether R2 assets include appropriate `Cache-Control: immutable` headers for versioned files, enabling browser and CDN caching without revalidation.

589. Audit whether the R2 free tier limit (10GB storage, 1M Class A operations, 10M Class B operations) is sufficient for the current release (1.9GB) plus user avatar storage, or whether organic growth would exceed the free tier.

590. Determine whether ONNX model files on R2 are served with correct Content-Type headers (application/octet-stream or application/onnx), or whether incorrect MIME types cause browser handling issues.

591. Inspect whether the R2 asset versioning strategy (immutable versioned paths: `releases/{version}/{tier}/{model}.onnx`) prevents cache poisoning from stale CDN edge nodes.

592. Trace whether the browser model loader validates file integrity (SHA-256 check against manifest) after download, or whether corrupted downloads cause silent inference failures.

593. Examine whether the R2 promotion mechanism (`current.json` → `previous.json`) supports atomic rollback, or whether a failed promotion can leave the system in an inconsistent state.

594. Audit whether user avatar assets on R2 (`avatars/{userId}/`) are stored with per-user access control, or whether knowing a user's ID enables unauthorized access to their avatar files.

595. Determine whether R2 asset deletion (GDPR erasure) is immediate or eventual, because eventual deletion may violate regulatory requirements for timely data removal.

596. Inspect whether the R2 CDN caches assets at edge locations geographically close to users, or whether all requests hit the origin region, adding latency for distant users.

597. Trace whether the browser handles R2 asset download failures (network timeout, 503 error) with retry logic, or whether a single failure during model loading produces an unrecoverable error state.

598. Examine whether the FLAME binary data on R2 (32 files totaling ~70MB) is loaded as individual files or as a single bundle, because 32 individual HTTP requests have significant overhead.

599. Audit whether the R2 bucket has lifecycle rules for automatic cleanup of old release versions, or whether all historical releases accumulate indefinitely.

600. **DECEPTION PROBE**: Determine whether "R2 free tier, zero cost" is sustainable given that each user session downloads 200-450MB of ONNX models, and whether 10M Class B operations (GET requests) per month is sufficient for projected traffic.

601. Inspect whether the Service Worker model cache in the browser correctly invalidates when `releases/current.json` changes, or whether stale cached models persist indefinitely after a model upgrade.

602. Trace whether the R2 upload pipeline for user avatars includes server-side virus/malware scanning, or whether uploaded GLB files could contain malicious payloads.

603. Examine whether the R2 presigned URL generation uses the minimum necessary expiry time (15 minutes for upload, 4 hours for download), or whether overly long expiry creates security exposure.

604. Audit whether the R2 bucket has CORS configuration that allows browser-direct downloads, or whether all downloads must be proxied through the API, adding latency and server load.

605. Determine whether the model manifest on R2 includes enough information for the browser to determine which models to download based on device capability (WebGPU → FP16, WASM → INT8, CPU → skip).

606. Inspect whether R2 object metadata includes content hash (ETag) that the browser can use for conditional requests (If-None-Match), avoiding re-downloading unchanged models.

607. Trace whether the R2 asset structure supports multiple concurrent release versions (blue-green deployment), or whether deployment requires in-place replacement of the active release.

608. Examine whether large ONNX models (ArcFace 166MB, Audio2Face 691MB) are served with HTTP range request support, enabling resume on interrupted downloads.

609. Audit whether the R2 bucket access logs are captured for monitoring download patterns, error rates, and bandwidth usage, or whether operational blindness prevents issue detection.

610. Determine whether the R2 asset distribution includes a fallback CDN for high-availability, or whether a Cloudflare outage would make all model assets unavailable.

611. Inspect whether the browser caches FLAME binary data (rarely changes) separately from ONNX models (may change on update), using different cache TTL strategies.

612. Trace whether the R2 upload for user avatar GLBs includes duplicate detection (content-addressed storage), or whether re-uploading the same avatar creates duplicate objects.

613. Examine whether the R2 bucket enforces maximum object size limits appropriate for avatar files (<100MB), preventing abuse through oversized uploads.

614. Audit whether the R2 asset delivery path from browser perspective (browser → Cloudflare edge → R2 origin) achieves p95 latency under 500ms for a 10MB ONNX model.

615. Determine whether the R2 asset structure supports selective model download (browser downloads only needed models for current tier), or whether the browser must download all models regardless of capability.

---

## 18. Jobs, Async Orchestration, and Premium Lane Isolation (Items 616–650)

616. Inspect whether `packages/server/src/lib/job-store.ts` Prisma-backed persistence survives server restarts, or whether the in-memory fallback Map silently activates and jobs are lost, creating the illusion of persistence without reality.

617. Trace whether the job queue processes browser-first lane jobs (coarse reconstruction) and optional Unreal lane jobs (MetaHuman conform) through the same queue, or whether dedicated queues ensure premium lane isolation.

618. Examine whether a failed Unreal conform job causes any disruption to the browser-first user flow, or whether premium lane failures are completely invisible to browser-only users.

619. Audit whether job priority differentiation exists (interactive user sessions > batch jobs > background processing), or whether all jobs compete equally for compute resources.

620. Determine whether the Deep Stack pipeline (`deep-stack.ts`) blocks the API response until Blender completes, or whether it returns immediately with a job ID and processes asynchronously.

621. Inspect whether concurrent job execution (two users reconstructing simultaneously) is handled with proper resource isolation, or whether shared Blender pool instances corrupt each other's state.

622. Trace whether the SSE streaming for job progress handles reconnection (client disconnects and reconnects), resuming progress from the current state rather than restarting.

623. Examine whether job timeout handling kills stuck processes (Blender, UE5) and releases resources, or whether timeout only sets status without cleaning up.

624. Audit whether the job lifecycle emits enough events (created, queued, processing, stage transitions, completed, failed) for monitoring dashboards to display real-time pipeline status.

625. **DECEPTION PROBE**: Determine whether "job persistence" via `job-store.ts` is actually operational, or whether it was created during this session but never wired into the main request handlers (reconstruct.ts still uses `new Map<string, Job>()`), making persistence a file that exists but doesn't execute.

626. Inspect whether the job store includes garbage collection for completed jobs (30-day archive, then delete), or whether completed jobs accumulate indefinitely.

627. Trace whether the async pipeline handles partial failure recovery (e.g., Blender export succeeds but R2 upload fails), allowing retry from the failed stage rather than re-running the entire pipeline.

628. Examine whether the job store's update method is atomic (no partial updates visible to concurrent readers), or whether race conditions can produce inconsistent job state.

629. Audit whether the premium lane (Unreal conform) has separate cost accounting from the browser-first lane, enabling accurate per-lane cost tracking.

630. Determine whether the system enforces per-org concurrency limits (MAX_ORG_CONCURRENCY=10 in batch.ts), preventing a single tenant from monopolizing compute resources.

631. Inspect whether the BlenderPool warm instances are reused correctly between jobs (clean state between jobs), or whether residual Blender scene state from a previous job affects the next job.

632. Trace whether the pipeline orchestration supports cancellation (user cancels reconstruction mid-processing), releasing resources immediately rather than completing the cancelled job.

633. Examine whether the job store handles duplicate submissions (same user, same images) by detecting content-addressed duplicates and returning cached results.

634. Audit whether the pipeline metrics (processing time per stage, queue wait time, total latency) are captured and accessible for optimization analysis.

635. Determine whether the chat-generate endpoint's async pipeline (`chat-generate.ts`) properly handles server shutdown during processing, either completing the current job or marking it for retry.

636. Inspect whether the video ingest pipeline (`video/ingest.ts`) cleans up temporary frame files when the job completes or fails, or whether temp files accumulate.

637. Trace whether the premium lane (UE5 conform) can be completely disabled without affecting the browser-first pipeline, or whether disabling conform breaks other functionality.

638. Examine whether the job store supports listing jobs by status, enabling admin endpoints that show all pending/failed jobs for operational triage.

639. Audit whether the pipeline handles downstream service failure (R2 unavailable) by marking the job as retriable rather than permanently failed.

640. Determine whether the system includes dead letter queues for repeatedly failing jobs, preventing infinite retry loops that waste resources.

641. Inspect whether the job notification system (SSE events, webhooks) guarantees at-least-once delivery, or whether events can be lost during network partitions.

642. Trace whether the Deep Stack pipeline's Blender integration handles Blender version upgrades gracefully, or whether a Blender update breaks the pipeline without clear error messages.

643. Examine whether the job store's Prisma queries are optimized with appropriate indexes, or whether listing active jobs performs full table scans.

644. Audit whether the pipeline supports replay (re-run a completed job with the same inputs to verify reproducibility), enabling debugging and quality regression testing.

645. Determine whether the batch processing endpoint implements backpressure (rejecting new jobs when queue is full), or whether unbounded queue growth causes memory exhaustion.

646. Inspect whether the job store correctly handles concurrent updates to the same job (two pipeline stages updating progress simultaneously), using optimistic locking or last-write-wins.

647. Trace whether the pipeline metrics include queue wait time (time between job creation and processing start), enabling SLA monitoring.

648. Examine whether the pipeline includes circuit breakers for external dependencies (R2, Supabase, Blender), preventing cascade failures when a dependency is unhealthy.

649. Audit whether the job store includes backup/restore capability, enabling disaster recovery from job store corruption.

650. Determine whether the pipeline orchestration supports priority escalation (automatically promote a job that's been queued too long), preventing starvation of low-priority jobs.

---

## 19. Cost Architecture and Hidden GPU-Cost Leak Detection (Items 651–680)

651. Inspect whether the system tracks per-request cost (server CPU time, GPU time if applicable, R2 bandwidth, Supabase queries), or whether cost is only measured at the infrastructure level, making per-user cost invisible.

652. Trace whether any API endpoint silently calls the HuggingFace Space (which uses shared GPU), and whether those calls are accounted for in cost projections, because "free" GPU is still a dependency.

653. Examine whether the browser-first architecture actually reduces server compute cost to near-zero, or whether server-side inference (MICA, DECA, GFPGAN) is still required for production-quality output, making GPU cost proportional to user volume.

654. Audit whether the R2 bandwidth cost for serving 200-450MB of ONNX models per user session is factored into cost projections, because 10,000 users × 450MB = 4.5TB of egress per month (Cloudflare R2 free tier: 10GB storage, bandwidth free).

655. Determine whether the Supabase free tier (500MB database, 50K monthly active users) is sufficient for projected growth, or whether crossing free tier limits creates unexpected cost escalation.

656. Inspect whether the Blender headless pipeline running on the M4 Mac (zero cost in Phase 1) creates an operational bottleneck where a single machine processes all avatar generation, limiting throughput to serial execution.

657. Trace whether the system includes cost monitoring dashboards that would alert when usage approaches free tier limits, or whether limit exceedance produces surprise bills.

658. Examine whether the "zero cloud GPU cost" claim accounts for the HuggingFace Space's shared GPU usage, which is free but rate-limited and unreliable, or whether the claim is accurate.

659. Audit whether the system's cost model accounts for Vercel serverless function execution time, which is billed per millisecond on paid tiers, or whether long-running SSE connections would cause unexpected Vercel bills.

660. Determine whether the Deep Stack pipeline on the M4 Mac can process avatars at a rate sufficient for the target user base, or whether a queue backlog of hours would develop with even modest traffic.

661. Inspect whether the system includes cost projections for scaling from Phase 1 (zero cost) to Phase 2 (GPU instances), documenting the exact traffic threshold that triggers paid infrastructure.

662. Trace whether the Mistral AI API calls (for QA review) have a cost ceiling per request, or whether complex tool-calling loops could generate unbounded API costs.

663. Examine whether the Stripe billing integration correctly meters usage at the granularity needed for accurate overage billing, or whether metering gaps cause revenue leakage.

664. Audit whether the system's caching strategy (IndexedDB for models, Supabase for jobs, R2 for assets) minimizes redundant computation and data transfer, or whether cache misses cause repeated expensive operations.

665. Determine whether the optional Unreal lane's cost (A100 at $3/hr) is accurately billed to the requesting customer, or whether Unreal costs are absorbed as platform overhead.

666. Inspect whether the system handles the transition from free tier to paid tier for each service (Supabase, Vercel, R2) with advance warning, or whether services suddenly degrade when limits are hit.

667. Trace whether the browser-side model caching reduces repeat-visit bandwidth to near-zero (only manifest check), or whether cache invalidation causes full model re-download on every update.

668. Examine whether the HuggingFace Space auto-sleep (15 minutes) causes acceptable cold-start delay (30-60 seconds) for occasional users, or whether the delay makes the preprocessing step feel broken.

669. Audit whether the system includes usage analytics that differentiate between browser-side compute (free) and server-side compute (paid), enabling accurate cost attribution per feature.

670. Determine whether the API rate limiting is calibrated to prevent cost-generating abuse (rapid reconstruction requests), or whether rate limits are too generous and allow cost-escalating usage patterns.

671. Inspect whether the system's cost architecture assumes unlimited browser compute (user's hardware), or whether extremely heavy browser processing (long ONNX inference, large FLAME computation) causes user devices to overheat or drain battery rapidly.

672. Trace whether the system accounts for the indirect cost of user device degradation (fan noise, battery drain, thermal throttling) caused by intensive browser-side GPU computation, which affects user satisfaction.

673. Examine whether the Blender pool's resource usage on the M4 Mac (CPU, RAM, disk) is monitored, or whether runaway Blender processes could make the development machine unusable.

674. Audit whether the R2 model storage (1.9GB current release) grows linearly with each release (keeping all versions), or whether old versions are cleaned up to stay within the 10GB free tier.

675. **DECEPTION PROBE**: Determine whether the "zero cost" deployment claim includes the cost of the M4 Mac hardware ($1,599+), developer time for manual Blender processing, and HuggingFace Space usage, which while individually free, constitute real operational dependency.

676. Inspect whether the system includes a cost simulation tool that projects monthly cost based on user volume, feature usage, and infrastructure scaling, enabling business planning.

677. Trace whether the browser-first strategy effectively shifts GPU cost from the platform to the user, and whether this cost transfer is transparent or hidden from the user.

678. Examine whether the system's free tier users receive materially worse output quality than paid users, or whether quality is uniform and the cost difference is only in throughput/features.

679. Audit whether the system includes cost anomaly detection (sudden spike in API calls, unusual R2 bandwidth), enabling rapid response to cost-generating incidents.

680. Determine whether the system's architecture allows for cost reduction over time (model compression, caching improvements, pipeline optimization), or whether costs are fixed and scale linearly with users.

---

## 20. Optional Unreal Lane Architecture (Items 681–710)

681. Inspect whether the Unreal conform pipeline at `packages/server/src/workers/unreal-worker.ts` is completely isolated from the browser-first pipeline, or whether shared types, shared job queues, or shared state create coupling that could propagate Unreal failures to browser users.

682. Trace whether a user who never requests MetaHuman conform encounters any Unreal-related code, configuration, or error messages during their session, because Unreal visibility in the browser path violates lane isolation.

683. Examine whether the Unreal Python script at `scripts/ue5/conform_and_export.py` can be completely removed from the repository without breaking any browser-first functionality, proving true optionality.

684. Audit whether the `packages/avatar/src/metahuman-deformer.ts` and `packages/avatar/src/metahuman-template-loader.ts` are imported by browser-side code, because browser-side MetaHuman dependencies prove Unreal coupling.

685. Determine whether the Unreal conform job queue is separate from the browser reconstruction queue, or whether a queue full of Unreal jobs could delay browser-first reconstructions.

686. Inspect whether the MetaHumanTemplate Prisma model's data (shapeCentroid, jointCount, blendshapeCount) is queried during browser-first sessions, or only during Unreal conform sessions.

687. Trace whether the browser export pipeline can produce a complete avatar without MetaHuman topology (standard FLAME mesh instead), or whether the export assumes MetaHuman mesh structure.

688. Examine whether the optional Unreal lane includes its own observability (metrics, logging, alerting) separate from the browser-first pipeline, enabling independent health monitoring.

689. Audit whether the Unreal lane's Docker image (`docker/blender-worker/Dockerfile` or a hypothetical `docker/ue5-worker/Dockerfile`) can be deployed independently of the API server, or whether deployment is coupled.

690. Determine whether the Unreal conform results are stored in the same R2 bucket/path as browser-first results, or whether lane-specific storage prevents cross-contamination.

691. Inspect whether the post-conform validation (`pipeline/post-conform-validation.ts`) runs only for Unreal output, or whether it inadvertently gates browser-first export quality.

692. Trace whether the Unreal lane adds any fields to the Prisma Avatar model that are required by the browser-first pipeline, because required Unreal fields in the base model prove coupling.

693. Examine whether the billing model differentiates between browser-first sessions (cheap, mostly client-side) and Unreal sessions (expensive, GPU-intensive), enabling accurate pricing.

694. Audit whether the optional Unreal lane can be completely disabled via configuration (ENABLE_METAHUMAN=false), and whether disabling it affects no other functionality.

695. Determine whether the system provides a clear upgrade path from browser-first output to Unreal-conformed output (same avatar, enhanced quality), or whether Unreal output requires re-creation from scratch.

696. Inspect whether the Unreal lane's API endpoints (/conform/*) require separate authorization (enterprise tier), or whether any user can trigger Unreal conform jobs.

697. Trace whether the Unreal lane's error messages are self-contained ("MetaHuman conform is an optional premium feature") or whether they reference browser-first concepts, confusing the user about what failed.

698. Examine whether the Unreal lane has documented SLAs (processing time, success rate, quality thresholds), or whether it operates without commitments.

699. Audit whether the Unreal lane produces output that is backward-compatible with the browser-first viewer (same GLB format, same blendshape names), or whether Unreal output requires a different viewer.

700. **DECEPTION PROBE**: Determine whether "optional Unreal lane" is truly optional, or whether certain features positioned as core (MetaHuman-grade blendshapes, 669 morph targets, cinematic quality) are only available through Unreal, making it the de facto premium path that users must use for advertised quality.

701. Inspect whether the Unreal lane handles version mismatches between UE5 installed and UE5 expected, providing clear error messages rather than mysterious failures.

702. Trace whether the Unreal lane includes automated testing (integration tests with sample mesh input, expected output validation), or whether it's untested beyond manual runs.

703. Examine whether the Unreal lane handles GPU memory pressure gracefully (queuing jobs when GPU is full), or whether concurrent Unreal jobs crash from GPU OOM.

704. Audit whether the Unreal lane includes cost tracking per job (GPU time, storage, bandwidth), enabling accurate per-job billing for enterprise customers.

705. Determine whether the Unreal lane's MetaHuman conform quality is actually superior to the browser-first finishing, supported by quantitative comparison (LPIPS, human eval).

706. Inspect whether the Unreal lane handles MetaHuman template updates (new template versions from Epic), or whether template updates break the conform pipeline.

707. Trace whether the Unreal lane preserves the identity embedding from the browser-first phase, enabling post-conform likeness verification against the original photos.

708. Examine whether the Unreal lane includes rollback capability (revert to browser-first output if conform quality is unacceptable).

709. Audit whether the Unreal lane documentation honestly describes its limitations (processing time, quality constraints, cost), or whether it overpromises.

710. Determine whether the Unreal lane can eventually be replaced by a browser-native equivalent (when browser GPU capability matures), or whether Unreal-specific logic is deeply embedded.

---

## 21. MetaHuman Compatibility vs Official MetaHuman Dependence (Items 711–735)

711. Inspect whether the system produces output that is compatible with MetaHuman workflows (importable into UE5 as a MetaHuman) without requiring MetaHuman-specific processing during creation, proving compatibility without dependence.

712. Trace whether the FLAME mesh (5023 vertices) can be imported into UE5's Mesh to MetaHuman workflow as-is, or whether pre-processing (topology conversion, UV remapping) is needed before MetaHuman import.

713. Examine whether the browser-first pipeline claims MetaHuman compatibility while actually producing output in a format that MetaHuman import rejects, creating false compatibility.

714. Audit whether the system's blendshape count (52 ARKit) is sufficient for MetaHuman animation, or whether MetaHuman's 669 blendshapes require additional generation that only happens in the Unreal lane.

715. Determine whether the exported skeleton hierarchy is compatible with MetaHuman's bone structure, or whether retargeting is needed, because retargeting can introduce motion artifacts.

716. Inspect whether the texture resolution and UV layout produced by the browser-first pipeline are compatible with MetaHuman's material system, or whether texture remapping is needed.

717. Trace whether the system honestly documents which MetaHuman features are unavailable without Unreal conform (groom hair, Nanite geometry, Lumen lighting), preventing user confusion.

718. Examine whether the system's "MetaHuman-grade" quality claim is qualified as "MetaHuman-grade in browser" (acknowledging rendering limitations), or whether it implies parity with UE5 MetaHuman (which would be false).

719. Audit whether the system tracks Epic's MetaHuman roadmap changes and adapts compatibility, or whether MetaHuman API changes could break the conform pipeline without notice.

720. Determine whether the system handles the case where MetaHuman creation is unavailable (Epic servers down, EULA change), gracefully falling back to browser-only output.

721. Inspect whether the MetaHuman template selection (shapeCentroid matching) actually improves conform quality, or whether template selection is arbitrary.

722. Trace whether the system validates that its output passes MetaHuman's own quality gates, or whether "compatible" output is sometimes rejected by MetaHuman import.

723. Examine whether the system documents Epic's licensing requirements for MetaHuman-derived content, informing users of any restrictions on commercial use.

724. Audit whether the system handles MetaHuman Animator (performance capture) compatibility, or whether only MetaHuman Identity (static likeness) is supported.

725. **DECEPTION PROBE**: Determine whether "MetaHuman-grade" finishing in the browser is a honest claim about rendering quality, or whether it exploits MetaHuman brand recognition to imply Epic's quality without Epic's technology.

726. Inspect whether the system's MetaHuman compatibility is tested against each UE5 major version (5.3, 5.4, 5.5), or whether compatibility is assumed without testing.

727. Trace whether MetaHuman-compatible output from the browser-first pipeline can be animated with MetaHuman Performer (facial performance capture), or whether animations require Unreal-side setup.

728. Examine whether the system handles the growing gap between Epic's MetaHuman quality (improving each UE version) and the browser-first finishing quality (limited by WebGPU), and whether this gap is honestly communicated.

729. Audit whether the system includes comparison screenshots or videos showing browser-first output next to MetaHuman output, enabling users to make informed quality expectations.

730. Determine whether the system's architecture allows future MetaHuman integration improvements without requiring browser-first pipeline changes, proving proper abstraction.

731. Inspect whether the MetaHuman conform output includes Epic's required metadata and attributions, meeting Epic's EULA requirements.

732. Trace whether the system handles MetaHuman's intellectual property correctly (not redistributing MetaHuman templates or assets without authorization).

733. Examine whether the pre-conform validation catches cases where the input mesh is incompatible with MetaHuman (non-manifold, incorrect scale, missing regions), preventing wasted GPU time.

734. Audit whether the system provides clear guidance on when MetaHuman conform adds value versus when browser-first output is sufficient.

735. Determine whether the MetaHuman compatibility layer adds complexity that hinders browser-first innovation, or whether the abstraction enables both paths to evolve independently.

---

## 22. Unreal Handoff Contracts and Topology Constraints (Items 736–760)

736. Inspect whether the ConformInput interface defines exact vertex count requirements (FLAME 5023 vs MetaHuman 28K), mesh winding order, UV layout, and normal orientation.

737. Trace whether the FLAME mesh produced by browser-first reconstruction has watertight topology (no holes, manifold edges), which is required for MetaHuman conform.

738. Examine whether the texture projection produces UV maps in FLAME's standard UV layout, compatible with MetaHuman's UV expectations.

739. Audit whether the mesh includes semantic region markers (eye region, mouth region, hair boundary) that MetaHuman conform uses for topology-sensitive operations.

740. Determine whether the handoff contract specifies texture resolution requirements (minimum 1024×1024 for albedo), preventing low-quality inputs from reaching the expensive conform stage.

741. Inspect whether the FLAME-to-MetaHuman topology transfer preserves nasolabial fold geometry (identity-critical region), or whether topology transfer smooths away these features.

742. Trace whether the handoff includes the identity embedding for post-conform verification, or whether identity information is lost at handoff.

743. Examine whether the ConformOutput interface specifies minimum quality thresholds (identity similarity ≥ 0.70, eye drift ≤ 3.5mm), enabling automated accept/reject.

744. Audit whether the topology constraints are enforced at the API level (rejecting non-conforming meshes), or whether they're documentation-only and violations cause runtime failures.

745. Determine whether the handoff format is versioned, enabling the conform worker to handle meshes from different pipeline versions.

746. Inspect whether the handoff includes teeth-pose metadata for MetaHuman animation setup, or whether teeth data is lost.

747. Trace whether the FLAME mesh normals are compatible with MetaHuman's expected normal orientation, or whether normal flipping is needed.

748. Examine whether the handoff preserves vertex color data used for face region masking.

749. Audit whether the ConformOutput includes a detailed validation report (per-region drift measurements), not just pass/fail.

750. Determine whether the topology transfer handles extreme face shapes (very wide jaw, very narrow forehead) without producing self-intersecting geometry.

751. Inspect whether the handoff contract specifies coordinate system conventions (Y-up, Z-up, left-handed, right-handed).

752. Trace whether the handoff includes FLAME parameter values alongside the mesh, enabling the conform worker to verify reconstruction quality.

753. Examine whether the handoff handles LOD requirements (multiple mesh resolutions), or only the highest resolution.

754. Audit whether the topology constraints are tested with adversarial inputs (degenerate meshes, zero-area faces).

755. Determine whether the handoff includes the original capture metadata (head poses, quality scores), enabling the conform worker to understand input quality.

756. Inspect whether the topology transfer handles face piercings or jewelry in the mesh.

757. Trace whether the handoff format is documented externally for third-party conform providers.

758. Examine whether the ConformInput/Output interfaces use Protobuf, JSON Schema, or TypeScript types, and whether type safety is maintained across the Node.js-to-UE5 boundary.

759. Audit whether the handoff includes timing constraints (maximum age of input data before it's considered stale).

760. Determine whether the handoff contract is tested end-to-end (browser → API → R2 → conform worker → R2 → API → browser) at least in simulation.

---

## 23. Blender / Mixamo / DCC Interoperability (Items 761–790)

761. Inspect whether the Mixamo addon (`ywaby/mixamo2bl`) at `scripts/blender/setup/setup_env.py` is pinned to a specific version (commit hash or tag), or whether it installs from `master` branch, risking breakage from upstream changes.

762. Trace whether the `flame_to_glb.py` Blender script's 9-bone skeleton (Hips→Spine→Neck→Head→Eyes/Jaw) is compatible with Mixamo's auto-rigger and animation retargeting, or whether custom bone names break Mixamo integration.

763. Examine whether the GLB export from Blender includes correct bone orientations that match Unity's HumanoidAvatar bone convention, or whether bone orientation mismatches cause twisted limbs.

764. Audit whether the Blender material baking (from Cycles/EEVEE nodes to glTF PBR) preserves material properties accurately, or whether conversion loses specular, roughness, or normal map detail.

765. Determine whether the Blender-exported GLB round-trips through Unity's glTFast importer correctly (mesh, skeleton, materials, morph targets all intact), or whether import produces missing or corrupted data.

766. Inspect whether the Blender skeleton scale (meters) matches the target engine's expected scale, or whether scale mismatches cause giant or microscopic avatars in Unity/Unreal.

767. Trace whether the Blender automation script handles headless execution (no display, no user interaction) reliably on macOS, or whether UI dialogs or file selectors block headless operation.

768. Examine whether the BlenderPool's stdin/stdout protocol handles Python exceptions in the automation script gracefully, or whether unhandled exceptions leave the Blender process in a corrupted state.

769. Audit whether the Blender export includes morph target normals (blendshape normals), which are needed for correct lighting during animation but often missing from GLB exports.

770. Determine whether the Blender script's mesh optimization (remove_doubles, dissolve_degenerate) preserves UV coordinates and vertex groups, or whether optimization corrupts these.

771. Inspect whether the Blender script handles non-English OS locales correctly (file paths with Unicode characters), or whether locale-sensitive path handling causes failures.

772. Trace whether the Blender script's PBR material creation produces correct glTF-compliant PBR values (metallic, roughness) that render identically across different glTF viewers.

773. Examine whether the Blender script's Draco compression preserves all vertex attributes (position, normal, UV, color, weights), or whether some attributes are dropped during compression.

774. Audit whether the Blender script handles the case where the input OBJ has no UV coordinates, producing a valid GLB with auto-generated UVs rather than crashing.

775. **DECEPTION PROBE**: Determine whether the Blender pipeline actually produces production-ready GLB files that render correctly in Three.js, or whether the Blender export has known issues (incorrect tangent space, wrong Y-up convention, missing attributes) that require post-processing.

776. Inspect whether the Blender automation handles version upgrades (4.2 → 4.3) with a version compatibility check, or whether API changes between Blender versions silently break the pipeline.

777. Trace whether the Mixamo animation retargeting handles the custom 9-bone skeleton correctly, or whether the skeleton topology doesn't match any Mixamo template.

778. Examine whether the Blender pipeline produces animation clips that loop seamlessly, or whether loop boundaries have visible pops or discontinuities.

779. Audit whether the Blender script includes error recovery (retry failed operations, skip non-critical steps), or whether any failure aborts the entire pipeline.

780. Determine whether the exported GLB is validated against the glTF specification (using glTF Validator) before delivery, or whether specification violations go undetected.

781. Inspect whether the Blender script's auto-weighting produces reasonable vertex weights for the FLAME head mesh, or whether the head-only topology confuses the auto-rigger.

782. Trace whether the Blender pipeline handles vertex count mismatches between the input mesh and expected FLAME topology, or whether non-standard meshes cause array index errors.

783. Examine whether the Blender script sets the correct glTF extensions in the exported file (KHR_draco_mesh_compression, KHR_materials_unlit if used), or whether missing extensions confuse importers.

784. Audit whether the Blender pipeline's output file size is reasonable (<5MB for head-only mesh with Draco), or whether uncompressed data produces unnecessarily large files.

785. Determine whether the Blender pipeline handles concurrent requests (two jobs at the same time in the BlenderPool), or whether concurrent access to a single Blender instance causes scene corruption.

786. Inspect whether the Blender script's coordinate system conversion (Z-up in Blender → Y-up in glTF) is handled correctly by the glTF exporter, or whether manual axis conversion is needed.

787. Trace whether the Blender pipeline measures and reports processing time per stage, enabling performance optimization and SLA monitoring.

788. Examine whether the Blender pipeline handles very high-poly input meshes (>100K vertices from MetaHuman) or only the 5K FLAME mesh, because the pipeline may need to handle both.

789. Audit whether the Blender pipeline's temporary file management (input OBJ, output GLB) handles disk space constraints, or whether accumulated temp files fill the disk.

790. Determine whether the Blender pipeline documentation includes troubleshooting guides for common failure modes (Blender crash, GPU driver issue, missing addon).

---

## 24. Deployment Topology (Items 791–820)

791. Inspect whether the Vercel deployment at `vercel.json` correctly routes API requests to serverless functions and static assets to CDN, or whether routing misconfigurations cause 404 errors for API endpoints.

792. Trace whether the deployment topology supports blue-green deployment (simultaneous old and new versions), enabling zero-downtime updates, or whether deployments cause brief outages.

793. Examine whether the deployment handles Vercel's 50MB serverless function size limit, or whether the server package exceeds this limit due to bundled ONNX Runtime Node.

794. Audit whether the deployment includes staging and production environments with separate databases and R2 buckets, or whether testing happens against production data.

795. Determine whether the deployment includes automated health checks that verify all services (Supabase, R2, HF Space) are operational after deployment.

796. Inspect whether the deployment pipeline includes automated testing (unit, integration, E2E) that gates production deployment, or whether untested code can reach production.

797. Trace whether environment variables are properly separated between deployment environments, or whether production credentials could accidentally be used in development.

798. Examine whether the deployment handles database schema migrations safely (Prisma migrate), or whether schema changes could corrupt production data.

799. Audit whether the deployment includes rollback capability (revert to previous version within minutes), or whether a bad deployment requires manual intervention.

800. **DECEPTION PROBE**: Determine whether the deployment topology described in `docs/architecture/morphaze-deployment-topology.md` matches the actual deployed configuration, or whether the documentation describes an aspirational architecture that doesn't exist.

801. Inspect whether the deployment handles SSL/TLS certificate renewal for custom domains, or whether certificate expiry could cause service outage.

802. Trace whether the deployment includes CDN cache invalidation for static assets, or whether stale cached assets cause version mismatch between frontend and API.

803. Examine whether the deployment handles Vercel's cold start latency for serverless functions, or whether initial requests after deployment are unacceptably slow.

804. Audit whether the deployment includes DDoS protection (Cloudflare, Vercel), or whether the service is vulnerable to traffic-based attacks.

805. Determine whether the deployment pipeline includes security scanning (dependency vulnerabilities, container image scan), or whether vulnerable dependencies reach production.

806. Inspect whether the deployment handles multi-region considerations (latency for non-US users, data residency for EU users), or whether it's single-region only.

807. Trace whether the deployment includes backup verification (periodically restoring from backup to verify backup integrity), or whether backups are untested.

808. Examine whether the deployment handles infrastructure-as-code (Terraform, Pulumi) for reproducible deployments, or whether infrastructure is manually configured.

809. Audit whether the deployment includes monitoring dashboards (Grafana, Datadog) that show service health, error rates, and latency, or whether operational visibility is limited to log files.

810. Determine whether the deployment pipeline handles secrets rotation (API keys, database passwords) without downtime, or whether rotation requires service restart.

811. Inspect whether the deployment includes canary releases (deploy to 1% of traffic first), or whether changes go to 100% immediately.

812. Trace whether the deployment handles database connection pooling correctly for serverless (PgBouncer via Supabase), or whether each serverless invocation creates a new connection.

813. Examine whether the deployment includes uptime monitoring (external probe every minute), or whether outages go undetected until users report them.

814. Audit whether the deployment pipeline preserves deployment history (who deployed what, when), enabling incident investigation.

815. Determine whether the deployment handles the Blender worker lifecycle (start, health check, graceful shutdown) independently of the API deployment.

816. Inspect whether the deployment includes log aggregation across services (API, Blender, HF Space), or whether logs are siloed per service.

817. Trace whether the deployment handles edge cases (deployment during high traffic, deployment during active jobs), or whether these scenarios cause data loss.

818. Examine whether the deployment includes performance benchmarks that are run before and after each deployment, detecting performance regressions.

819. Audit whether the deployment documentation is sufficient for a new engineer to deploy the system from scratch, or whether tribal knowledge is required.

820. Determine whether the deployment pipeline is itself monitored for failures (CI/CD pipeline health), or whether a broken deployment pipeline goes unnoticed.

---

## 25. Observability, Health, and Failure Analysis (Items 821–850)

821. Inspect whether Sentry error tracking is initialized at application startup with proper DSN, or whether the DSN is configured but Sentry SDK is never initialized, making error tracking a documentation fiction.

822. Trace whether error events include sufficient context (user ID, avatar ID, model version, pipeline stage, execution provider) to diagnose issues without log diving.

823. Examine whether browser-side errors (ONNX inference failure, WebGPU device loss, Three.js rendering crash) are captured and reported, or whether only server-side errors are tracked.

824. Audit whether structured logging includes correlation IDs that link a user's request through all services (browser → API → Blender → R2), enabling end-to-end request tracing.

825. Determine whether the health check endpoint at `/health` checks actual service dependencies (Supabase query, R2 head request), or whether it returns 200 OK without verifying dependencies.

826. Inspect whether the system includes performance metrics (inference latency, FLAME computation time, Three.js frame time) that enable trend analysis and anomaly detection.

827. Trace whether GPU-related failures (WebGPU device lost, WASM OOM, CUDA error) are classified and reported with enough detail to distinguish hardware issues from software bugs.

828. Examine whether the system includes user-facing error messages that explain what went wrong and what the user can do, or whether errors are opaque "Something went wrong" messages.

829. Audit whether the system includes alerting (PagerDuty, email, Slack) for critical failures (100% error rate, database unreachable), or whether failures go unnoticed until users complain.

830. Determine whether the system tracks per-model inference success rate, enabling detection of model-specific failures (e.g., BiSeNet fails on grayscale images) that affect only some users.

831. Inspect whether the system tracks session-level metrics (capture duration, customization time, export success rate), enabling product analytics that inform feature decisions.

832. Trace whether the system includes profiling capability (CPU/GPU profiling in production) for diagnosing performance issues, or whether profiling is only available in development.

833. Examine whether the system's logging is structured (JSON) with consistent field names, or whether free-text logs are unparseable by log aggregation tools.

834. Audit whether the system includes synthetic monitoring (automated test sessions every 5 minutes), providing early detection of degradation before users are affected.

835. Determine whether the system tracks R2 CDN performance (download latency, cache hit rate), enabling detection of CDN issues that affect model loading speed.

836. Inspect whether the system includes client-side performance monitoring (Time to First Avatar, Time to Interactive Editor), measuring the actual user experience.

837. Trace whether error rates are segmented by browser, device, OS, and execution provider, enabling identification of platform-specific issues.

838. Examine whether the system includes capacity metrics (active sessions, queue depth, GPU utilization) for scaling decisions.

839. Audit whether the system includes audit logging for security-sensitive operations (API key creation, data deletion, billing events).

840. Determine whether the observability stack itself is monitored (Sentry account health, analytics quota), or whether observability failures go unnoticed.

841. Inspect whether the system includes SLO definitions (99.9% availability, p95 latency < 3s), and whether SLO violations trigger alerts.

842. Trace whether the system includes incident response runbooks for common failure scenarios (database outage, R2 unavailable, Blender crash).

843. Examine whether the system's browser-side telemetry respects privacy settings (no tracking without consent, no PII in telemetry).

844. Audit whether the system includes deployment impact metrics (error rate before vs after deployment), enabling deployment quality assessment.

845. Determine whether the system tracks model quality metrics over time (likeness score trend, mesh quality trend), detecting gradual quality degradation.

846. Inspect whether the system includes cost monitoring per customer, enabling identification of customers whose usage exceeds their plan limits.

847. Trace whether the system logs enough information to reproduce any failure (input data, model version, configuration), enabling root cause analysis.

848. Examine whether the system includes chaos testing capability (injecting failures, simulating outages) for resilience validation.

849. Audit whether the system's monitoring dashboards are accessible to the team (not locked behind admin credentials that nobody remembers).

850. **DECEPTION PROBE**: Determine whether the observability setup is actually operational (Sentry capturing errors, Segment sending events, logs aggregated), or whether it's configured in code but never tested, making observability a theoretical capability.

---

## 26. Quality Gating, Realism, and Regression Strategy (Items 851–880)

851. Inspect whether the system includes a golden dataset of reference avatars (input photos + expected FLAME params + expected GLB) for regression testing, or whether quality is assessed subjectively.

852. Trace whether quality metrics (likeness score, mesh quality, texture coverage) are computed automatically on every pipeline run, or whether quality assessment requires manual inspection.

853. Examine whether the Mistral QA system's tool calls produce actionable quality signals (specific region failures, quantified drift), or whether QA is generic pass/fail without diagnostic detail.

854. Audit whether the system includes A/B testing capability for quality improvements (e.g., new ONNX model version produces better results), or whether improvements are deployed without comparative evaluation.

855. Determine whether the system tracks quality metrics over time (daily quality score), enabling detection of gradual degradation caused by model version changes or infrastructure shifts.

856. Inspect whether the pre-conform validation's 8 checks are calibrated on real-world failure data, or whether thresholds are arbitrary and may reject good inputs or accept bad inputs.

857. Trace whether the post-conform validation's identity similarity threshold (≥ 0.70) is empirically validated as the minimum acceptable likeness, or whether the threshold is set without user study validation.

858. Examine whether the system includes perceptual quality metrics (LPIPS, FID, SSIM) computed against reference renders, or whether quality is only measured through geometric metrics.

859. Audit whether the system's quality gate prevents low-quality avatars from reaching users (blocking bad output), or whether quality assessment is informational-only.

860. Determine whether the system includes demographic fairness testing (equal quality across age, gender, ethnicity), or whether quality bias exists but is unmeasured.

861. Inspect whether the Blender pipeline output is validated against the Three.js import (exported GLB loads correctly, materials render correctly, skeleton deforms correctly).

862. Trace whether the ONNX model export pipeline's parity tests (PyTorch vs ONNX output < 1e-4) are run on every export, or whether parity is checked once and assumed stable.

863. Examine whether the browser coarse reconstruction quality (MBV2) is measured against the server reconstruction quality (ResNet50), quantifying the quality gap that users experience.

864. Audit whether the system includes visual regression tests (screenshot comparison of rendered avatar), or whether rendering changes are only detected by human inspection.

865. Determine whether the system tests quality under adversarial conditions (bad lighting, extreme poses, occluded faces), or whether testing uses only ideal input.

866. Inspect whether the system includes a quality feedback mechanism (users can report bad avatars), enabling data-driven quality improvement.

867. Trace whether the export quality (GLB file correctness, material fidelity) is tested across multiple importers (Three.js, Unity, Blender, glTF Viewer).

868. Examine whether the system tracks quality at each pipeline stage (detection accuracy, alignment quality, reconstruction fidelity, texture quality), enabling isolation of quality bottlenecks.

869. Audit whether the system includes tolerance ranges for each quality metric (likeness score 0.80-0.95 = good, 0.70-0.80 = acceptable, <0.70 = reject), or whether quality assessment is binary.

870. Determine whether the system's quality benchmarks are publicly documented, enabling potential customers to evaluate quality claims before purchasing.

871. Inspect whether the system handles quality variation across different ONNX model versions, detecting when a model update degrades quality.

872. Trace whether the system includes side-by-side comparison tooling (original photo next to reconstructed avatar), enabling rapid visual quality assessment.

873. Examine whether the system's quality metrics are meaningful to end users (not just ML engineers), enabling quality-based pricing or tier differentiation.

874. Audit whether the system includes automated quality regression alerts that fire when quality metrics drop below thresholds.

875. **DECEPTION PROBE**: Determine whether any quality claims in marketing materials or documentation are supported by published benchmarks, or whether quality is asserted without evidence.

876. Inspect whether the system tracks the quality impact of browser-side processing (compression artifacts, WebP quality loss), or whether input degradation is ignored.

877. Trace whether the system includes quality comparison between different capture modes (1-photo, 3-photo, 24-photo, video), quantifying the quality benefit of more input data.

878. Examine whether the system's quality gating is applied consistently across all pipelines (P1-P6), or whether some pipelines bypass quality checks.

879. Audit whether the system preserves quality metadata in the exported avatar (quality score, confidence, pipeline version), enabling downstream quality assessment.

880. Determine whether the system includes a quality improvement roadmap with specific, measurable targets, or whether quality improvement is ad-hoc.

---

## 27. Product Promise Integrity and Overclaim Prevention (Items 881–940)

881. Inspect whether the product website claims "MetaHuman-grade" are qualified with "in browser" or "locally," or whether unqualified claims imply parity with UE5 MetaHuman that would be false.

882. Trace whether the product differentiates between "browser-first reconstruction" (coarse, MBV2 quality) and "server-enhanced reconstruction" (MICA+DECA R50 quality), or whether both are presented as equivalent.

883. Examine whether the product honestly describes the WebGPU availability situation (minority of browsers), or whether it implies universal WebGPU support.

884. Audit whether the product describes the WASM fallback experience (slower, potentially lower quality), or whether it's hidden from users.

885. Determine whether the product's "zero cloud GPU cost" claim accounts for HuggingFace Space usage, R2 bandwidth, and Supabase compute, all of which have free tier limits.

886. Inspect whether the product differentiates between what the browser can do independently versus what requires server participation, or whether it implies full browser-side capability.

887. Trace whether the product's demo mode (HF Space) is clearly labeled as a demo with limitations, or whether it's presented as the production experience.

888. Examine whether the product's pricing tiers honestly reflect the quality difference between tiers, or whether free tier output is presented as equivalent to paid.

889. Audit whether the product's export format claims (GLB, FBX, VRM) reflect actually working implementations, or whether some formats are listed but non-functional.

890. Determine whether the product's platform compatibility claims (Unity, Unreal, Blender, Maya, Cinema4D) are tested and documented, or whether compatibility is assumed.

891. Inspect whether the product's ARKit compatibility claim is tested with actual iOS ARKit face tracking, or whether it's based on naming convention only.

892. Trace whether the product's performance claims (latency, frame rate, processing time) are measured on representative hardware, or whether they're measured on high-end hardware only.

893. Examine whether the product describes the identity preservation quality honestly, or whether it claims "exact likeness" when reconstruction approximation is inevitable.

894. Audit whether the product's privacy claims (GDPR compliance, biometric data handling) are supported by implemented controls, or whether they're policy-only without enforcement.

895. Determine whether the product's uptime/availability claims are supported by monitoring data, or whether they're aspirational.

896. Inspect whether the product differentiates between "production-ready" features and "experimental" features, preventing users from depending on unstable capabilities.

897. Trace whether the product's documentation matches the current implementation, or whether stale documentation describes features that were removed or redesigned.

898. Examine whether the product's screenshots/demos use actual product output, or whether marketing materials use pre-rendered or manually enhanced images.

899. Audit whether the product's competitive claims ("better than X," "faster than Y") are supported by published benchmarks, or whether they're unsubstantiated.

900. **DECEPTION PROBE**: Determine whether the product's core value proposition ("browser-native MetaHuman-grade finishing system") is an honest description of what the product currently delivers, or whether it describes an aspiration that has not yet been achieved.

901. Inspect whether the product honestly communicates the dependency on external services (Supabase, Cloudflare, HuggingFace) that could affect availability.

902. Trace whether the product's SDK documentation accurately describes the integration effort required, or whether it understates complexity.

903. Examine whether the product's enterprise claims (SSO, SLA, SOC 2) are currently implemented or planned, and whether the distinction is clear.

904. Audit whether the product's developer experience claims (quick integration, easy customization) are validated by actual developer testing.

905. Determine whether the product's quality claims scale with the actual user base, or whether quality degrades under load due to shared resource contention.

906. Inspect whether error messages shown to users are honest about what went wrong, or whether they obscure the real issue behind generic messages.

907. Trace whether the product handles edge cases (unusual face shapes, extreme lighting, rare ethnicities) gracefully, or whether it fails unpredictably for underrepresented users.

908. Examine whether the product's billing claims (free tier limits, overage rates) are accurately enforced, or whether billing inconsistencies create customer disputes.

909. Audit whether the product's open-source dependencies are properly attributed and licensed, or whether license violations exist.

910. Determine whether the product's roadmap commitments (published timeline, promised features) are realistic given the current implementation state.

911. Inspect whether the product's "no-code" claims (asset manager, environment customization) require code for practical use.

912. Trace whether the product's animation claims (Mixamo compatible, real-time face tracking) work end-to-end, or whether they work only in isolated demos.

913. Examine whether the product's export quality claims are validated with imports into target engines, or whether export-only testing misses import-side failures.

914. Audit whether the product transparently communicates its technology stack and dependencies, or whether proprietary-sounding marketing obscures standard open-source components.

915. Determine whether the product's "premium" tier delivers measurably superior output compared to the free tier.

916. Inspect whether the product's scale claims (number of avatars, concurrent users) are tested, or whether they're theoretical.

917. Trace whether the product handles account deletion completely (all data, all assets, all analytics), or whether data remnants persist.

918. Examine whether the product's browser support matrix (Chrome, Firefox, Safari, Edge) is tested, or whether only Chrome is validated.

919. Audit whether the product's mobile experience (iOS Safari, Android Chrome) is as functional as desktop, or whether mobile is a degraded experience.

920. Determine whether the product honestly communicates its stage of development (beta, early access, production), setting appropriate user expectations.

921. Inspect whether the product's community/support promises are backed by actual support infrastructure.

922. Trace whether the product's update frequency claims are sustainable given the team size and complexity.

923. Examine whether the product's security claims are backed by penetration testing or security audit results.

924. Audit whether the product's data retention claims match actual infrastructure configuration.

925. Determine whether the product's integration partners (if any) are genuine or aspirational.

926. Inspect whether the product's user testimonials (if any) are from actual users.

927. Trace whether the product's performance improvements over time are measurable and documented.

928. Examine whether the product's competitive positioning is based on verifiable differentiators.

929. Audit whether the product's roadmap includes honest risk assessment.

930. Determine whether the product's team has the expertise to deliver on the stated vision.

931. Inspect whether the product addresses accessibility requirements.

932. Trace whether the product's localization claims match actual implementation.

933. Examine whether the product handles concurrent SDK integrations correctly.

934. Audit whether the product's API stability commitments are enforceable.

935. Determine whether the product's documentation includes honest limitations sections.

936. Inspect whether the product's example code actually works when copied.

937. Trace whether the product's quick-start guide produces a working result within the claimed time.

938. Examine whether the product's pricing is competitive for the actual delivered value.

939. Audit whether the product's terms of service accurately describe data handling practices.

940. Determine whether the product's privacy policy covers all data collection points.

---

## 28. Roadmap Viability and Remediation Priority (Items 941–1000)

941. Inspect whether the Phase 0 P0 fixes (job persistence, license gate, GDPR compliance) are actually wired into the running application, or whether they exist as library code that no endpoint calls.

942. Trace whether the Phase 1 target (single photo → downloadable GLB) is achievable within the 3-week timeline given that Deep Stack execution is still simulated and Blender pipeline is not wired.

943. Examine whether the Phase 2 cost escalation ($50-200/month for GPU instances) has been budgeted and approved, or whether cost constraints will prevent Phase 2 deployment.

944. Audit whether the Phase 3 UE5 MetaHuman conform timeline (4 weeks) is realistic given that UE5 is not installed and the conform Python script references APIs that don't exist yet.

945. Determine whether the 16-week roadmap from current state to full production is achievable by a single developer, or whether the scope requires a team.

946. Inspect whether the remediation roadmap prioritizes correctly (P0 before P1, infrastructure before features), or whether exciting features are prioritized over critical fixes.

947. Trace whether the migration triggers (daily requests > 100, cold-start p95 > 30s) are monitored with existing infrastructure, or whether there's no way to detect when migration is needed.

948. Examine whether the Phase 1 exit criteria (photo → GLB → Three.js render using only commercial models) is testable with the current tooling.

949. Audit whether the browser-first strategy's long-term viability depends on WebGPU adoption rates that may not materialize, creating strategic risk.

950. **DECEPTION PROBE**: Determine whether the remediation roadmap is a genuine engineering plan that the team intends to execute, or whether it's a theoretical document created to satisfy an audit without implementation commitment.

951. Inspect whether the roadmap accounts for technical debt accumulated during rapid prototyping (simulated Deep Stack, in-memory job stores, auto-approving QA).

952. Trace whether the roadmap includes capacity for unexpected issues (bug fixes, security patches, dependency updates), or whether it's 100% feature-packed with no slack.

953. Examine whether the roadmap's Phase 4 features (VRM export, FBX export, animation library) have defined requirements or are placeholder aspirations.

954. Audit whether the roadmap includes milestones with measurable success criteria, or whether progress is assessed subjectively.

955. Determine whether the team has the Unreal Engine expertise needed for Phase 3, or whether UE5 integration will require external help.

956. Inspect whether the roadmap accounts for the learning curve of unfamiliar technologies (WebGPU compute shaders, Blender Python API, MetaHuman conform API).

957. Trace whether the roadmap includes user validation points (user testing after Phase 1, beta users after Phase 2), or whether development proceeds without user feedback.

958. Examine whether the roadmap's cost projections account for development tool costs (GitHub, CI/CD, monitoring), or whether only infrastructure costs are considered.

959. Audit whether the roadmap includes contingency plans for major risks (WebGPU API changes, Epic EULA changes, Supabase outage).

960. Determine whether the roadmap includes documentation as a deliverable, or whether documentation is deferred indefinitely.

961. Inspect whether each roadmap phase includes regression testing for previous phases, or whether new features break existing functionality.

962. Trace whether the roadmap includes security review as a recurring activity, or whether security is a one-time Phase 3 task.

963. Examine whether the roadmap's Blender automation is achievable with the existing `metahuman_automation_stack.py`, or whether the 2,139-line script needs significant modification.

964. Audit whether the roadmap accounts for the operational burden of running the system (monitoring, maintenance, user support), or whether only feature development is planned.

965. Determine whether the roadmap includes API versioning strategy, preventing breaking changes from affecting existing SDK consumers.

966. Inspect whether the roadmap's native SDK plans (Unity, iOS, Android) are realistic given that current stubs exist but contain no implementation.

967. Trace whether the roadmap includes performance optimization as a scheduled activity, or whether performance is only addressed reactively.

968. Examine whether the roadmap's enterprise features (SSO, SOC 2, DPA) have been validated with actual enterprise prospect requirements.

969. Audit whether the roadmap includes technical writing (API docs, integration guides, troubleshooting) as a dependency for developer adoption.

970. Determine whether the roadmap accounts for market competition (Avaturn, Ready Player Me, MetaHuman) affecting feature priorities.

971. Inspect whether the roadmap's timeline accounts for the practical reality of asynchronous development (context switching, code review, deployment coordination).

972. Trace whether the roadmap includes dependency management (keeping 100+ npm packages updated), or whether dependency drift creates technical debt.

973. Examine whether the roadmap's quality goals are achievable with the current model set, or whether new models need to be trained or fine-tuned.

974. Audit whether the roadmap includes community building (documentation, examples, forums), or whether it's purely engineering-focused.

975. **DECEPTION PROBE**: Determine whether the roadmap's "zero cost" Phase 1 and Phase 1.5 are genuinely zero-cost, or whether hidden costs (developer time, M4 Mac electricity, internet bandwidth) are excluded from cost claims.

976. Inspect whether the roadmap includes automated deployment (CI/CD from Phase 3) early enough to prevent manual deployment fatigue.

977. Trace whether the roadmap's Phase 2 GPU migration has a specific target provider (Modal, Replicate, AWS, GCP), or whether provider selection is deferred.

978. Examine whether the roadmap accounts for the deprecation of Google's MetaHuman Creator web app (2026), and whether this creates an opportunity or risk.

979. Audit whether the roadmap includes a go-to-market strategy alongside the engineering plan, or whether engineering proceeds without commercial direction.

980. Determine whether the roadmap's phases are independent (failure of one phase doesn't block subsequent phases), or whether phases are tightly coupled.

981. Inspect whether the roadmap includes open-source considerations (which components to open-source, which to keep proprietary), or whether IP strategy is undefined.

982. Trace whether the roadmap includes data backup and migration planning as infrastructure matures.

983. Examine whether the roadmap accounts for regulatory changes (new biometric data laws, AI regulation) that could affect the product.

984. Audit whether the roadmap includes internalization/localization if targeting global markets.

985. Determine whether the roadmap includes accessibility as a first-class requirement, or whether it's an afterthought.

986. Inspect whether the roadmap's testing strategy scales with codebase growth (test pyramid: unit > integration > E2E).

987. Trace whether the roadmap includes architecture review checkpoints to prevent drift from the browser-first strategy.

988. Examine whether the roadmap accounts for the long-term maintenance burden of supporting multiple export formats (GLB, FBX, VRM).

989. Audit whether the roadmap includes customer feedback integration mechanisms.

990. Determine whether the roadmap's browser-first strategy is compatible with future developments in browser API capabilities (WebGPU compute, WebCodecs, WebTransport).

991. Inspect whether the roadmap accounts for model size reduction research (quantization, pruning, distillation) that could improve browser-side quality.

992. Trace whether the roadmap includes sustainability planning (what happens if the primary developer is unavailable).

993. Examine whether the roadmap's quality targets are calibrated against competitor output quality.

994. Audit whether the roadmap includes regular architecture fitness function evaluations.

995. Determine whether the roadmap accounts for the evolution of Three.js (major version updates, WebGPU backend maturity).

996. Inspect whether the roadmap includes a clear definition of "done" for each phase that prevents scope creep.

997. Trace whether the roadmap's technical decisions are documented with ADRs (Architecture Decision Records) for future reference.

998. Examine whether the roadmap accounts for the possibility that the browser-first strategy may need to be revised based on user feedback.

999. Audit whether the roadmap includes contingency for the scenario where WebGPU adoption stalls, requiring a server-first fallback strategy.

1000. Determine whether this 1000-item audit checklist itself is maintainable and useful as a living document, or whether its size makes it impractical to execute, track, and update as the system evolves.
