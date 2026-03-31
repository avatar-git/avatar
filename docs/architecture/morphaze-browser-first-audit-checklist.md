# Morphaze Browser-First Strategy Conformity Audit

> 1000-item deep engineering audit checklist.
> Tests whether the repository, architecture, and infrastructure truly conform to the browser-first, zero-cloud-GPU, MetaHuman-grade finishing strategy.
> Each item is a ~50-word inspection prompt for a senior engineer.

---

## Audit Method

This checklist tests **conformity**, not existence. A code path merely existing is not evidence of strategic alignment. Each item probes whether the implementation enforces browser-first runtime placement, prevents Unreal from becoming part of the hot path, uses WebGPU as the actual compute backbone, keeps cloud GPU cost at zero for default users, and delivers perceptually premium finishing rather than cosmetic approximation.

---

## 1. STRATEGY CONFORMITY AND RUNTIME OWNERSHIP (001–040)

- [ ] 001. Inspect `configs/system/deployment_modes.json` to determine whether the `production_backend` mode hardcodes `unreal_worker: true`, which would mean the production default silently couples every avatar to Unreal conform rather than treating it as an optional premium lane, violating the zero-server-GPU-for-default-users strategy.

- [ ] 002. Verify that `configs/platform/output_tiers.json` tier `"standard"` has `"requires_server": false` and does not list server-only models like `mica` or `deca_res50` as required, because any server dependency in the standard tier forces cloud GPU into the default user path and collapses the browser-first economics.

- [ ] 003. Trace the complete data flow from photo capture in `apps/web/src/hooks/useAvatarPipeline.ts` through FLAME mesh generation to viewport rendering to verify that the entire hot path executes in-browser without any network round-trip, because a hidden fetch to a server endpoint mid-pipeline would constitute a local-first contract violation.

- [ ] 004. Audit whether `packages/ml-browser/src/index.ts` FORBIDDEN_IN_BROWSER set is enforced at runtime with a hard throw rather than a soft fallback, because a soft fallback that silently routes to server would make server participation invisible and undermine the runtime ownership boundary that keeps cloud costs at zero.

- [ ] 005. Inspect whether any API route in `apps/web/src/app/api/` performs ML inference (ONNX model loading, tensor computation) synchronously in the request handler, because server-side inference in Next.js API routes would mean the Vercel deployment carries hidden GPU-equivalent compute cost on every avatar request.

- [ ] 006. Determine whether `packages/server/src/pipeline/identity-fusion.ts` is the ONLY code path that calls ArcFace, MICA, and DECA ResNet50, or whether browser-side code also attempts to call these models and falls back to server, because dual-path inference creates ambiguous runtime ownership and unpredictable cost attribution.

- [ ] 007. Verify that the SDK `packages/sdk/src/client.ts` method `createAvatar()` has a clearly documented code path that produces a renderable avatar without ever calling `/v1/jobs/reconstruct`, proving that browser-only avatar generation is a first-class path and not merely a degraded fallback from the server-powered pipeline.

- [ ] 008. Inspect `packages/render/src/renderer.ts` to confirm the renderer initializes before any server response arrives, proving that the browser viewport renders an immediate preview from client-side FLAME computation rather than waiting for a server-produced mesh, which would make server latency part of the perceived user experience.

- [ ] 009. Audit the state machine in `useAvatarPipeline.ts` to verify that the `complete` state can be reached from browser-only inference without the pipeline ever entering a `waiting-for-server` state, because any synchronous server dependency in the state machine makes the browser path structurally dependent on API availability.

- [ ] 010. Check whether the Prisma schema `Avatar.status` enum includes a value like `BROWSER_PREVIEW` or `LOCAL_COMPLETE` that represents a fully browser-generated avatar, because if the only terminal states require server confirmation then the schema structurally prevents browser-only operation.

- [ ] 011. Verify that `configs/export/capture_profiles.json` profile `selfie_1` (single photo) lists only browser-tier models and produces a complete result without server chains, because the most common user path (single selfie) must be the cheapest path, not a gateway to server inference.

- [ ] 012. Inspect whether `packages/server/src/middleware/quota.ts` billable endpoints include any endpoint that the browser-only path calls, because if the default browser user flow hits quota-gated endpoints then free-tier users silently consume server resources and the zero-GPU-cost claim is false.

- [ ] 013. Audit `vercel.json` rewrite rules for `/models/*` to determine whether ONNX model delivery goes through Vercel Functions (adding compute cost) or directly to R2 CDN (static delivery), because model delivery through serverless functions would create hidden per-request compute costs that scale with user count.

- [ ] 014. Trace whether the FLAME binary data request path (`/api/flame/[...path]`) in Next.js routes through a Vercel Function that performs computation, or whether it is a pure proxy to R2 with caching headers, because any computation on the FLAME data path adds server cost to every browser session.

- [ ] 015. Verify that `packages/workers/src/ml.worker.ts` runs ONNX inference entirely within the Web Worker without posting messages to the main thread that trigger fetch calls to server endpoints, because a Worker that secretly calls the server would create hidden server dependency inside what appears to be a local-only computation.

- [ ] 016. Inspect whether `packages/ml-core/src/runtime/onnx-loader.ts` SessionManager stores model sessions in a way that prevents re-download on every page load, because without persistent caching the browser-first strategy imposes repeated multi-megabyte downloads that degrade UX and inflate R2 egress costs.

- [ ] 017. Determine whether the `demo_hf_space` deployment mode in `deployment_modes.json` actually produces a usable avatar with acceptable quality, or whether it silently limits to a non-functional preview, because if the browser-only mode produces unusable output then the strategy is browser-first in name only.

- [ ] 018. Audit whether any component in `apps/web/src/components/` conditionally renders a "server required" badge, upgrade prompt, or quality warning that steers users away from the browser-only path, because aggressive upselling toward server tiers would undermine the product promise of browser-native quality.

- [ ] 019. Verify that the `packages/avatar/` orchestrator package does not hardcode a server URL or API call in its core pipeline, because the orchestrator should be runtime-agnostic and capable of executing entirely in-browser when the necessary models are locally available.

- [ ] 020. Inspect whether `packages/embed/src/` iframe widget requires server-side session creation before allowing capture, because if the embed widget forces a server round-trip before the user can even take a photo then the browser-first strategy fails at the entry point.

- [ ] 021. Audit the `packages/sdk/src/types.ts` OutputTier enum to verify that at least one tier is explicitly documented as server-free, because if all defined tiers implicitly require server participation then the type system itself contradicts the browser-first architecture.

- [ ] 022. Verify that `packages/render/src/secure-avatar-loader.ts` five-stage progressive loading can operate with a locally-generated GLB (not only R2-hosted encrypted assets), because if the loader only supports encrypted CDN assets then browser-generated avatars cannot be displayed without a server round-trip.

- [ ] 023. Inspect whether the `production_backend` deployment mode's `max_output_tier` setting allows the `preview` tier, or whether it forces minimum `standard`, because if production forces a minimum tier that requires server GPU then there is no browser-only path in the actual deployed product.

- [ ] 024. Determine whether `packages/server/src/api/config.ts` dynamic platform config endpoint returns capture modes that include a browser-only option, because if the runtime config served to the SDK excludes browser-only modes then client applications cannot discover or use the browser-first path.

- [ ] 025. Audit whether the `MonthlyQuota` Prisma model tracks browser-only avatar generations separately from server-processed ones, because without separate tracking the billing system cannot verify that browser-only usage incurs zero server cost and the economic model is unauditable.

- [ ] 026. Verify that no environment variable in the system is both required for browser avatar generation AND contains a server-specific secret (API key, database URL), because if browser-side code needs server secrets to function then the local-first architecture has a fundamental dependency leak.

- [ ] 027. Inspect the `turbo.json` build graph to verify that `packages/ml-browser` does not depend on `packages/server`, because a build-time dependency would mean server code is bundled into the browser path, creating deployment coupling and potential secret exposure.

- [ ] 028. Audit whether `apps/web/next.config.ts` webpack fallbacks for `fs`, `path`, `crypto` set to `false` truly prevent server-only Node.js modules from being bundled into client code, because leaked Node.js dependencies would crash in the browser and reveal architectural boundary violations.

- [ ] 029. Verify that the Three.js bundle in `apps/web` is code-split and loaded only when the viewport is needed, not on the landing page, because eager loading of the 500KB+ Three.js library on every page load would inflate Time-to-Interactive and contradict the performance requirements of a browser-first product.

- [ ] 030. Determine whether the browser-side DECA MobileNetV2 encoder in `packages/ml-core/src/deca/coarse-encoder.ts` produces FLAME parameters of sufficient quality (≥75% likeness) to render a recognizable avatar without server refinement, because if browser-only inference produces unusable results then browser-first is not a viable product.

- [ ] 031. Inspect whether any telemetry or analytics event in the codebase fires with a payload that includes the raw face image or identity embedding, because transmitting biometric data for analytics would violate both the privacy-first promise and GDPR constraints, and would constitute hidden server data dependency.

- [ ] 032. Audit whether `packages/flame/src/flame-model.ts` FLAME forward pass implementation handles the full 300-dim MICA shape or only the 100-dim DECA shape, because if the browser FLAME pass only supports 100-dim then server-produced 300-dim shapes cannot be rendered locally without truncation and quality loss.

- [ ] 033. Verify that the `packages/render/src/post-processing.ts` EffectComposer pipeline runs entirely on the GPU (WebGL/WebGPU) without readback to CPU between passes, because CPU readback between post-processing passes would create frame-rate-destroying latency in the browser finishing pipeline.

- [ ] 034. Determine whether the `packages/ml-core/src/tracking/spark-adapter.ts` SPARK tracking can initialize and run without downloading any model from a Morphaze server (using only CDN-hosted ONNX files), because if SPARK requires a server handshake or token to download models then live tracking has a hidden server dependency.

- [ ] 035. Inspect whether the `packages/workers/src/mesh.worker.ts` mesh worker transfers output buffers to the main thread using `Transferable` zero-copy semantics, because copying 5023×3 float vertices through structured clone on every frame would create a 60KB/frame GC pressure that degrades real-time animation performance.

- [ ] 036. Audit whether the ARKit 52 blendshape mapping matrix in `packages/flame/src/flame-blendshape.ts` is populated with real coefficients or initialized as zeros (TODO), because a zero mapping matrix means the browser cannot produce animation-ready blendshape output and the ARKit/viseme promise is unfulfilled.

- [ ] 037. Verify that the browser-tier model budget (206MB for Tier A, 24MB for Tier B) is actually achievable with the current ONNX model sizes after quantization, because if the quantized models exceed the tier budgets then the progressive loading strategy is based on incorrect size estimates.

- [ ] 038. Inspect whether `packages/ml-browser/src/index.ts` tier detection uses actual device capability probing (WebGPU adapter, memory estimation) rather than user-agent sniffing, because user-agent-based tier selection would misclassify devices and either overload weak hardware or underutilize capable devices.

- [ ] 039. Determine whether the browser can produce and display an avatar entirely offline (airplane mode) after initial model caching, because if any part of the cached-model-to-avatar path requires network connectivity then the system is not truly browser-native and depends on continuous server availability.

- [ ] 040. Audit whether the `packages/sdk/src/client.ts` AvatarClient constructor requires a `baseUrl` parameter even for browser-only usage, because if the SDK structurally requires a server URL then client applications cannot use it in a server-free mode without passing a dummy URL, which is an API design failure.

---

## 2. BROWSER CAPTURE PIPELINE (041–075)

- [ ] 041. Inspect `apps/web/src/components/capture/SinglePhotoCapture.tsx` to verify that face detection validation uses the browser-local MediaPipe WASM module and not a server-side face detection endpoint, because server-side validation on the capture path would add network latency to every photo and create server dependency at the earliest user interaction.

- [ ] 042. Verify that `apps/web/src/components/capture/UltraCapture360.tsx` 24-frame guided capture runs MediaPipe head pose estimation entirely in-browser at ≥24fps, because if pose estimation drops below capture framerate the guidance system cannot provide real-time feedback and frame quality degrades.

- [ ] 043. Audit whether the webcam feed in capture components uses `getUserMedia()` with explicit resolution constraints (≥720p) and front-facing camera preference, because unconstrained camera access may select a rear camera or low resolution that produces insufficient face detail for reconstruction.

- [ ] 044. Inspect whether captured image data is processed through `OffscreenCanvas` for resize and format conversion before inference, because processing raw camera frames at native resolution (often 1080p+) through ONNX would waste GPU memory and inference time on irrelevant pixels.

- [ ] 045. Verify that the capture pipeline stores raw frames in memory as `ImageData` or `Blob` and does not prematurely upload them to the server during capture, because eager upload would consume bandwidth during an interactive session and couple the capture UX to network quality.

- [ ] 046. Determine whether the face detection bounding box from MediaPipe is used to crop and align the face image to the canonical 224×224 or 112×112 input required by DECA/ArcFace, because feeding uncropped images to these models would produce incorrect FLAME parameters and identity drift.

- [ ] 047. Audit whether the 3-photo Standard mode in `ThreePhotoCapture.tsx` validates head pose diversity (front, left-30°, right-30°) using browser-local pose estimation, because if all three photos have identical pose the multi-view fusion gains zero additional information and the mode is functionally equivalent to single-photo.

- [ ] 048. Inspect whether EXIF orientation metadata from mobile camera photos is applied before face detection, because EXIF-rotated images appear upright in the browser but have incorrect pixel layout that would misalign face crops and corrupt FLAME parameter prediction.

- [ ] 049. Verify that the capture quality indicator component (`CaptureQualityIndicator.tsx`) computes sharpness/lighting/angle scores from the actual image data using browser-side algorithms, not from a server-side quality assessment endpoint, because server-dependent quality scoring would add latency to every capture attempt.

- [ ] 050. Determine whether the Ultra 360° capture mode auto-capture trigger fires when MediaPipe head pose matches the target segment angle within ±7.5°, or whether it uses a looser threshold that would capture misaligned frames and reduce reconstruction quality.

- [ ] 051. Audit whether captured frames from the Ultra mode are stored with their associated head pose metadata (yaw, pitch, roll) so that the fusion pipeline can weight frontal views higher, because losing pose metadata at capture time prevents optimal view-weighted fusion later.

- [ ] 052. Inspect whether the capture pipeline limits total memory usage when holding 24 frames simultaneously in Ultra mode, because 24 uncompressed 1080p frames consume ~150MB of heap and could trigger browser tab crashes on memory-constrained mobile devices.

- [ ] 053. Verify that the drag-and-drop upload path in `SinglePhotoCapture.tsx` validates file type by inspecting magic bytes (not just MIME type from the OS), because MIME types can be spoofed and passing a non-image file to inference would cause undefined behavior in the ONNX pipeline.

- [ ] 054. Determine whether the capture components properly release camera streams via `MediaStreamTrack.stop()` when the user navigates away from capture, because dangling camera streams consume battery, hold the camera indicator active, and may prevent other applications from accessing the camera.

- [ ] 055. Audit whether the browser-side face alignment pipeline produces crops that match the training-time alignment of the DECA and ArcFace models (similarity transform using 5-point landmarks), because misaligned crops would produce systematically biased FLAME parameters and reduce identity accuracy.

- [ ] 056. Inspect whether the capture pipeline handles the case where multiple faces are detected in a single frame, selecting the largest or most-frontal face rather than crashing or using an arbitrary detection, because multi-face ambiguity would produce unpredictable reconstruction targeting the wrong person.

- [ ] 057. Verify that capture frame timestamps are recorded for temporal fusion in the live camera path, because without timestamps the temporal fusion engine cannot correctly weight frames by recency or detect stale frames that should be discarded.

- [ ] 058. Determine whether the capture pipeline provides a clear UX signal when camera permission is denied, including platform-specific instructions for re-enabling permission, because a silent permission failure would leave users unable to use the product with no understanding of why.

- [ ] 059. Audit whether the HEIC/HEIF image format from iPhones is decoded in-browser (via `createImageBitmap` or a WASM decoder) before processing, because HEIC files that silently fail to decode would cause iOS users to see broken capture with no error message.

- [ ] 060. Inspect whether the capture pipeline computes a per-frame occlusion score (detecting hands, hair, or objects covering the face) and warns the user before proceeding, because occluded face captures produce incomplete texture projection and identity drift in the reconstruction.

- [ ] 061. Verify that browser-side face landmark detection runs within 50ms per frame on mid-tier devices, because landmark detection is on the critical path of the capture guidance loop and latency >50ms creates visible lag between head movement and guidance feedback.

- [ ] 062. Determine whether the capture pipeline's face detection model (`insightface_det`, 16MB) is pre-loaded during page navigation before the capture modal opens, because loading a 16MB model when the user clicks "capture" would create a 2-5 second delay that feels unresponsive.

- [ ] 063. Audit whether the capture pipeline supports both front and rear cameras and correctly mirrors the front camera preview while storing unmirrored pixels for inference, because mirrored pixels would produce laterally-inverted FLAME parameters where left/right cheek features are swapped.

- [ ] 064. Inspect the frame extraction logic for P5 video uploads to verify it runs via `VideoFrame` API or canvas frame-by-frame extraction in-browser rather than requiring server-side ffmpeg, because server-side video processing would add a ~5-second upload+processing delay and server compute cost to video-based avatar creation.

- [ ] 065. Verify that the capture pipeline preserves sufficient color depth (8-bit per channel minimum) through the processing chain, because quantization to lower bit depth at any intermediate step would produce visible banding in skin tone gradients on the reconstructed texture.

- [ ] 066. Determine whether the capture flow provides an accessibility path for users who cannot use a camera (file upload, pre-existing photo), because a camera-only capture system excludes users with disabilities and those on devices without cameras.

- [ ] 067. Audit whether Progressive Web App installation allows the capture pipeline to function with the device camera in standalone mode, because if PWA mode breaks camera access the offline-capable promise is partially invalidated.

- [ ] 068. Inspect whether the capture pipeline throttles or skips frames when the device is under thermal pressure, because sustained camera+inference at maximum throughput can trigger thermal throttling on mobile devices, degrading both capture quality and device responsiveness.

- [ ] 069. Verify that WebRTC constraints specify `{ facingMode: "user" }` for webcam capture rather than relying on the default camera, because default camera selection varies across devices and may select a rear camera on tablets, producing selfie-mode failure.

- [ ] 070. Determine whether the Ultra 360° mode provides audio or haptic feedback when a segment is captured, because without multisensory confirmation users may not know a frame was captured and continue rotating past the target angle, missing coverage.

- [ ] 071. Audit whether the capture pipeline handles screen rotation (portrait ↔ landscape) during an active capture session without losing captured frames or resetting the progress, because device rotation on mobile triggers layout changes that can unmount components and lose state.

- [ ] 072. Inspect whether the capture pipeline's WebGPU texture creation for inference input uses the correct color space (sRGB) and premultiplied alpha setting, because incorrect color space would shift inference input values and systematically bias FLAME parameter prediction.

- [ ] 073. Verify that the capture pipeline handles the case where the WebGPU adapter returns `null` (unsupported hardware) by gracefully falling back to WASM inference without user-visible error, because a hard crash on WebGPU unavailability would block users with older hardware from using the product.

- [ ] 074. Determine whether the capture pipeline's WASM fallback path produces results of acceptable quality (≥60% likeness) to still be useful, or whether WASM inference is so slow or inaccurate that the fallback is functionally broken, making WebGPU a hard requirement despite being documented as optional.

- [ ] 075. Audit whether the capture pipeline sends any analytics events that include device capability tier (A/B/C) information, because without tier distribution data the team cannot make informed decisions about which capability tier to optimize for and which models to prioritize for browser deployment.

---

## 3. MEDIAPIPE / LANDMARK / GEOMETRY BOOTSTRAP (076–105)

- [ ] 076. Inspect whether `@mediapipe/tasks-vision` is loaded as a WASM module that runs without WebGPU dependency, ensuring that face landmark detection works on every browser regardless of GPU capability, because MediaPipe is the bootstrap layer that must be universally available for the capture guidance system to function.

- [ ] 077. Verify that the MediaPipe Face Mesh 468-landmark output is correctly transformed from the normalized screen coordinates (0-1 range) to pixel coordinates aligned with the camera frame, because coordinate mismatch would misalign all downstream face crops and landmark-based geometry operations.

- [ ] 078. Audit whether the `packages/flame/src/flame-loader.ts` MediaPipe-to-FLAME landmark embedding (105 landmarks via barycentric interpolation) uses the exact same landmark indices and barycentric weights as the FLAME 2023 Open reference implementation, because any deviation would produce incorrect face alignment.

- [ ] 079. Determine whether the 14 semantic vertex masks in the FLAME loader (face, lips, eyes, neck, scalp, ears) are consistent with the FLAME mesh topology, because incorrect mask indices would cause region-specific operations (texture projection, detail refinement) to affect wrong facial areas.

- [ ] 080. Inspect whether the face geometry bootstrap produces a coarse depth estimate from the 468 landmarks (z-coordinates) that is used to initialize the FLAME pose parameters, because ignoring depth during initialization forces the FLAME optimizer to recover from a flat-face prior, increasing convergence time.

- [ ] 081. Verify that MediaPipe landmark confidence scores are propagated downstream and used to weight or reject low-confidence landmarks during FLAME fitting, because using all landmarks equally regardless of confidence would allow occluded or hallucinated landmarks to corrupt the face geometry estimate.

- [ ] 082. Audit whether the 3DDFA_V2 model (3MB ONNX) and MediaPipe serve complementary roles (3DDFA for 68-point alignment, MediaPipe for 468-point mesh), or whether they duplicate functionality and waste inference budget, because redundant models consume browser memory and inference time without adding quality.

- [ ] 083. Determine whether the face detection bounding box expansion factor (typically 1.3-1.5× the tight face box) is consistent between capture-time detection and inference-time cropping, because inconsistent expansion would produce crops that include different amounts of background and shift the face position within the canonical input.

- [ ] 084. Inspect whether the landmark-based face alignment applies a similarity transform (rotation + translation + uniform scale) or an affine transform, because affine transforms introduce shear that distorts the face aspect ratio and violates the assumptions of models trained on similarity-aligned faces.

- [ ] 085. Verify that the 5-point landmark detector used for ArcFace alignment (left eye, right eye, nose tip, left mouth corner, right mouth corner) produces stable landmarks across frames in the live camera path, because landmark jitter would cause temporal instability in identity embedding and FLAME parameters.

- [ ] 086. Audit whether the browser-side face landmark pipeline runs within a requestAnimationFrame loop during live capture, or whether it uses a separate setInterval timer, because timer-based execution can drift from the render loop and create visual tearing between the landmark overlay and the camera feed.

- [ ] 087. Determine whether the face geometry bootstrap handles faces at non-frontal angles (up to ±45° yaw) with sufficient accuracy to produce usable crops for DECA inference, because rejecting all non-frontal frames would make the capture experience frustrating and limit the diversity of views available for multi-image fusion.

- [ ] 088. Inspect whether the landmark detector handles partial face visibility (face extending beyond frame edge) gracefully, or whether partial visibility causes landmark hallucination that corrupts the geometry estimate for frames captured during head rotation.

- [ ] 089. Verify that the MediaPipe WASM module size (approximately 5MB) is acceptable for the lowest capability tier (Tier C) and that it loads within 2 seconds on a 4G connection, because slow bootstrap loading would delay the moment users can start capturing and hurt first-time user experience.

- [ ] 090. Audit whether the face geometry bootstrap provides sufficient information to determine whether the captured face has enough resolution (minimum pixel density across the face region) for downstream DECA inference at 224×224, enabling a quality gate before wasting inference time.

- [ ] 091. Determine whether the landmark-to-FLAME correspondence matrix stored in `mp_lmk_*.bin` files accounts for the difference between MediaPipe's face mesh topology and FLAME's 5023-vertex topology, because a naive landmark index mapping would place FLAME vertices at incorrect positions.

- [ ] 092. Inspect whether the face blendshape coefficients from MediaPipe Face Mesh (52 blendshapes, similar to ARKit) are utilized in the browser pipeline as a fast approximation before DECA inference completes, because using MediaPipe blendshapes for instant expression preview would improve perceived responsiveness.

- [ ] 093. Verify that the face geometry bootstrap initializes the FLAME camera parameters (scale, tx, ty) from the detected face bounding box, providing a warm start for the DECA encoder rather than using zero initialization, because cold initialization increases convergence time and may produce a first-frame artifact.

- [ ] 094. Audit whether face tracking persistence (assigning consistent IDs across frames for the same face) is implemented in the browser capture pipeline, because without persistence the system may swap between faces in multi-person scenes and produce identity-inconsistent frame sequences.

- [ ] 095. Determine whether the face landmark detection handles extreme lighting conditions (backlit, very dark, or very bright) with sufficient robustness, or whether landmark detection fails silently in these conditions, because users in poor lighting should receive explicit guidance rather than corrupted captures.

- [ ] 096. Inspect whether the 3DDFA BFM-to-FLAME conversion (`bfm_to_flame` model in export registry) is applied in-browser or only server-side, because if BFM parameters cannot be converted to FLAME in-browser then 3DDFA output is unusable in the browser-only path.

- [ ] 097. Verify that the face geometry data (vertices, normals, UV coordinates) produced by the bootstrap stage is in a format directly consumable by the Three.js `BufferGeometry` constructor without additional transformation, because format conversion on the main thread would block rendering.

- [ ] 098. Audit whether the landmark-based iris detection (from MediaPipe's iris landmarks) is used to initialize eye gaze direction in the FLAME model, because ignoring iris position means the avatar's eyes default to a dead-center stare rather than matching the source photo's gaze direction.

- [ ] 099. Determine whether the face geometry bootstrap handles faces with accessories (glasses, masks, hats) robustly enough to produce usable landmarks, or whether accessory occlusion causes systematic landmark errors that propagate through the entire reconstruction pipeline.

- [ ] 100. Inspect whether the MediaPipe-to-FLAME landmark alignment uses a Procrustes analysis or similar rigid alignment method to compute the transformation between the two landmark sets, because a misalignment here would produce a systematic offset in the FLAME mesh position relative to the face.

- [ ] 101. Verify that the face segmentation model (BiSeNet, 5MB) is used in-browser to mask out background, hair, and clothing from the face region before texture projection, because projecting non-face pixels onto the mesh UV creates visible artifacts on the forehead, cheeks, and jaw.

- [ ] 102. Audit whether the face parsing output (19-class segmentation) is upsampled from the model's native resolution (512×512) to the face crop resolution without introducing aliasing at region boundaries, because jagged segmentation edges would create visible seams in the projected texture.

- [ ] 103. Determine whether the face geometry bootstrap provides a confidence map indicating which facial regions have reliable geometry and which are uncertain (e.g., occluded by hair), because passing this confidence map to the texture projection stage enables quality-aware blending that reduces artifacts.

- [ ] 104. Inspect whether the browser-side face geometry pipeline handles the first frame specially (full initialization) versus subsequent frames (incremental update), because applying full initialization on every frame would waste compute and cause temporal instability in the live tracking path.

- [ ] 105. Verify that the face geometry bootstrap can complete its full pipeline (detection + landmarks + alignment + crop) within 100ms on a mid-tier mobile device, because the bootstrap is on the critical path of the capture guidance loop and must operate at near-interactive latency.

---

## 4. IDENTITY EMBEDDING AND LIKENESS LOCKING (106–140)

- [ ] 106. Inspect whether the browser can compute an identity embedding (ArcFace or similar) locally, or whether identity computation is exclusively server-side via `packages/server/src/pipeline/identity-fusion.ts`, because if identity cannot be computed in-browser then likeness cannot be verified locally and the browser-first path cannot guarantee quality.

- [ ] 107. Verify that the ArcFace model (`insightface_arcface`, 167MB) listed in `packages/ml-browser/src/index.ts` Tier A is an ONNX file that actually exists in the model repository or R2 bucket, because a referenced but non-existent model means Tier A identity embedding is architecturally planned but not deployable.

- [ ] 108. Audit whether the identity embedding comparison (cosine similarity between source photo embedding and rendered avatar embedding) can be performed entirely in-browser, because if likeness verification requires server-side rendering and comparison then the browser cannot independently validate quality.

- [ ] 109. Determine whether the 512-dim ArcFace embedding is stored with the avatar state so that it can be used for likeness regression testing across pipeline changes, because without a stored reference embedding there is no way to detect when a code change degrades identity preservation.

- [ ] 110. Inspect whether the identity fusion pipeline's outlier rejection (cosine similarity <0.85 between views) uses the browser-computed ArcFace embedding or requires server-side recomputation, because redundant embedding computation wastes resources and adds latency.

- [ ] 111. Verify that the trimmed-mean fusion of MICA shapes in `identity-fusion.ts` (drop top/bottom 10%) actually improves identity consistency compared to simple averaging, because the trimmed mean adds complexity that is only justified if it measurably reduces shape variance across views.

- [ ] 112. Audit whether the likeness locking mechanism produces a signed or checksummed identity package that cannot be tampered with between browser computation and server refinement, because identity modification after locking would allow the server to silently change the user's face shape.

- [ ] 113. Determine whether the DECA MobileNetV2 encoder (browser-tier, 10MB) produces shape parameters that are within an acceptable distance (L2 <0.5) of the DECA ResNet50 encoder (server-tier, 99MB) for the same input, because a large quality gap means the browser preview is misleading.

- [ ] 114. Inspect whether the identity embedding is rotation-invariant (producing the same embedding regardless of head pose in the input image), or whether pose variation causes embedding drift that would make multi-view consistency checking unreliable.

- [ ] 115. Verify that the `packages/ml-core/src/identity/mica-adapter.ts` MICA mapping network output (300-dim shape) is compatible with the `packages/flame/src/flame-model.ts` FLAME forward pass input, because a dimension mismatch (MICA outputs 300, FLAME accepts 100 or 300 depending on shapedirs size) would produce a silent error.

- [ ] 116. Audit whether the identity embedding is computed from the aligned face crop (112×112 for ArcFace) using the exact same alignment transform as the model's training-time preprocessing, because misaligned input produces systematically wrong embeddings that cannot be corrected downstream.

- [ ] 117. Determine whether the system stores the pre-conform identity embedding and compares it against a post-conform embedding to detect conform-induced likeness regression, because without pre/post comparison the MetaHuman conform could silently degrade identity and nobody would know.

- [ ] 118. Inspect whether the browser-side DECA encoder's expression output (50-dim) is separated from the identity shape (100-dim) and not fused with it, because expression contamination in the shape parameters would cause the neutral-face mesh to have a permanent smile or frown.

- [ ] 119. Verify that the identity fusion selects the most-neutral expression from multi-view inputs (lowest expression magnitude) for the canonical shape, because using an expressive frame as the shape reference would bake the expression into the identity mesh permanently.

- [ ] 120. Audit whether the FLAME forward pass clamps shape parameters to a safe range (typically ±3 standard deviations) to prevent extreme deformations from corrupted inference output, because unclamped parameters could produce grotesque mesh deformations that damage user trust.

- [ ] 121. Determine whether the likeness score threshold varies by capture mode (Quick ≥75%, Standard ≥85%, Ultra ≥98.5%) and whether these thresholds are achievable with the corresponding browser-tier models, because an unachievable threshold would permanently block the browser-only path at quality gating.

- [ ] 122. Inspect whether the system provides a visual likeness comparison (source photo overlaid on rendered avatar) in the browser viewport to let users self-assess quality, because automated likeness scoring may not correlate with user perception and users need visual confirmation.

- [ ] 123. Verify that the identity embedding does not encode race, gender, or age as primary features in a way that would produce systematically lower likeness scores for underrepresented demographics, because biased embedding would create a discriminatory quality gap.

- [ ] 124. Audit whether the DreamID verifier (`packages/ml-core/src/identity/dreamid-verifier.ts`) optimization loop is designed to run in-browser or only server-side, because if DreamID requires GPU-intensive gradient computation it may only be feasible on server hardware and cannot improve likeness in the browser-only path.

- [ ] 125. Determine whether the system detects and rejects deepfake or AI-generated input images by comparing the identity embedding distribution to known synthetic image artifacts, because processing synthetic faces without detection could produce avatars that impersonate real people.

- [ ] 126. Inspect whether the multi-view identity consistency check (all views must belong to the same person) is performed before fusion begins, because fusing views of different people would produce a nonsensical composite face that resembles nobody.

- [ ] 127. Verify that the MICA shape embedding is deterministic (same input always produces same output within float precision tolerance), because non-deterministic identity encoding would make quality regression testing impossible.

- [ ] 128. Audit whether the identity locking timestamp is recorded and whether subsequent modifications to the FLAME shape parameters after locking are tracked as deltas from the locked identity, because untracked modifications could silently drift the identity without triggering re-verification.

- [ ] 129. Determine whether the 512-dim ArcFace embedding can be used to efficiently retrieve similar faces from a database (for duplicate detection or privacy compliance), or whether the embedding space is too noisy for reliable nearest-neighbor search at production scale.

- [ ] 130. Inspect whether the identity fusion handles the edge case where a user uploads photos of their face at different ages (childhood photo mixed with current photo), because age-variant photos would have inconsistent identity embeddings and the outlier rejection might discard the older photo entirely.

- [ ] 131. Verify that the InsightFace ArcFace model weights (`w600k_r50`) used in the pipeline have been verified against the official checkpoint hash, because model weight corruption would produce invalid embeddings that undermine the entire identity verification system.

- [ ] 132. Audit whether the ArcFace license (non-commercial for model weights per InsightFace model zoo) has been resolved for production use, because deploying non-commercial model weights in a commercial SaaS product would create legal liability that could force an emergency model replacement.

- [ ] 133. Determine whether an alternative commercially-licensed identity embedding model (FaceNet, CosFace, or a custom-trained model) is available as a drop-in replacement for ArcFace, because the non-commercial license risk requires a credible production fallback.

- [ ] 134. Inspect whether the identity embedding pipeline handles identical twin faces correctly by producing distinct embeddings that reflect subtle differences, or whether twins always produce identical embeddings that prevent the system from distinguishing between different people.

- [ ] 135. Verify that the identity fusion output includes a confidence score that correlates with actual likeness quality, not just the number of input views, because a confidence score derived solely from view count would report high confidence even when all views are blurry or poorly lit.

- [ ] 136. Audit whether the FLAME shape PCA basis (shapedirs) can represent the full range of human face shapes (across all ethnicities, ages, and face types), or whether the PCA basis has blind spots that systematically underrepresent certain face morphologies.

- [ ] 137. Determine whether the identity locking system prevents the server from substituting a different face's FLAME parameters after the browser has locked identity, because server-side substitution would enable an attack where the server replaces a user's face with someone else's.

- [ ] 138. Inspect whether the fusion pipeline's per-view ArcFace embedding computation reuses the already-computed embedding from the capture phase, or whether it recomputes embeddings from scratch, because redundant recomputation wastes ~200ms per view without improving quality.

- [ ] 139. Verify that the identity embedding is not included in any exported GLB file metadata, because embedding an identity vector in the exported file would enable reverse-engineering the user's biometric identity from the downloaded avatar.

- [ ] 140. Audit whether the system's likeness verification threshold accounts for the inherent quality loss of parametric face models (FLAME can only represent faces within its PCA basis), because demanding ≥98.5% likeness from a 100-dim PCA model may be mathematically impossible for faces that lie outside the principal component space.

---

## 5. CLIENT-SIDE COARSE RECONSTRUCTION (141–175)

- [ ] 141. Inspect whether `packages/workers/src/ml.worker.ts` executes the DECA MobileNetV2 ONNX model via ONNX Runtime Web with the WebGPU execution provider on capable devices, or whether it falls back to WASM by default, because WASM inference is 5-20× slower and would make the browser reconstruction feel laggy.

- [ ] 142. Verify that the FLAME forward pass in `packages/workers/src/mesh.worker.ts` executes in under 50ms for a single frame on a mid-tier CPU, because the mesh computation is on the critical path between inference output and viewport display, and >50ms would create perceptible lag.

- [ ] 143. Audit whether the FLAME `shapedirs` binary data (5.7MB) is loaded once and cached in the Worker's memory, or whether it is reloaded on every reconstruction request, because reloading 5.7MB per frame would create ~100ms I/O latency that compounds with compute time.

- [ ] 144. Determine whether the FLAME forward pass in `flame-model.ts` uses the transposed `posedirs` layout (36×15069) as documented in the binary export, or whether a layout mismatch causes incorrect pose-dependent blendshape computation that produces subtle but systematic mesh errors at non-frontal poses.

- [ ] 145. Inspect whether the DECA parameter decomposer correctly splits the 236-dim output at indices [0:100, 100:150, 150:200, 200:206, 206:209, 209:236], because an off-by-one error in the split would silently swap texture and expression coefficients, producing meshes with baked-in expressions.

- [ ] 146. Verify that the mesh worker's output vertices (5023×3) are in the correct coordinate system (FLAME uses Y-up, left-handed) and that the viewport renderer does not apply an additional coordinate transform that would flip the face upside-down or mirror left/right.

- [ ] 147. Audit whether the browser-side FLAME computation includes the LBS (Linear Blend Skinning) step with the full 5-joint kinematic tree, or whether it skips LBS and only applies shape+expression blendshapes, because skipping LBS would produce a mesh that cannot be posed (jaw open, head rotation).

- [ ] 148. Determine whether the Rodrigues rotation implementation in `flame-ops.ts` handles the edge case of zero rotation (axis-angle = [0,0,0]) without division by zero or NaN output, because zero rotation is the most common pose (frontal face) and a numerical failure here would corrupt every neutral-pose reconstruction.

- [ ] 149. Inspect whether the coarse reconstruction produces per-vertex normals or whether normals are computed by the viewport renderer, because if neither the worker nor the renderer computes normals the mesh will render with flat shading rather than the smooth shading required for realistic skin appearance.

- [ ] 150. Verify that the mesh worker transfers completed geometry to the main thread using `Transferable` semantics on the Float32Array buffers, because without zero-copy transfer the 5023×3×4 = 60KB vertex buffer would be copied via structured clone, creating unnecessary GC pressure on every frame.

- [ ] 151. Audit whether the browser-side reconstruction handles the case where DECA inference fails (returns NaN or out-of-range values) by falling back to a default neutral face rather than rendering a corrupted mesh, because inference failure should degrade gracefully, not crash the viewport.

- [ ] 152. Determine whether the texture projection in `packages/workers/src/texture.worker.ts` uses actual UV coordinates from the FLAME model or procedural spherical UVs, because the `useAvatarPipeline.ts` hook currently falls back to computed spherical UVs which produce texture distortion at the poles (top of head, chin).

- [ ] 153. Inspect whether the browser-side texture projection implements the frontal-weighted blending formula `w = cos²(yaw) × cos²(pitch)` or a simpler center-crop approach, because the current `useAvatarPipeline.ts` implementation appears to use a simple center-crop which produces inferior texture quality compared to view-weighted projection.

- [ ] 154. Verify that the coarse reconstruction pipeline completes end-to-end (capture → detect → align → infer → FLAME → texture → render) in under 3 seconds on a desktop with WebGPU, because the product claims "Create Your Avatar in Seconds" and exceeding this budget would make the promise feel false.

- [ ] 155. Audit whether the mesh worker generates a complete `AvatarResult` object with all required fields (flameParams, vertices, faces, uvs, texture, blendshapes, processingTimeMs) or whether some fields are populated with placeholder data that the viewport silently ignores.

- [ ] 156. Determine whether the browser-generated FLAME mesh (5023 vertices, 9976 faces) is topology-compatible with the server-generated mesh so that the viewport can seamlessly transition from browser preview to server-refined mesh without a visible pop, because topology mismatch would require a full mesh swap that is visually jarring.

- [ ] 157. Inspect whether the FLAME expression blendshapes are applied in the mesh worker before transferring to the viewport, or whether expression is applied post-transfer in the renderer, because applying expression in the renderer enables real-time expression editing in the viewport without re-running the worker.

- [ ] 158. Verify that the browser-side reconstruction produces a mesh with consistent face winding (all triangles counter-clockwise from outside), because inconsistent winding would cause some triangles to be invisible due to backface culling, creating holes in the rendered face.

- [ ] 159. Audit whether the FLAME shape parameters produced by the browser-side DECA MobileNetV2 are in the same PCA space as the server-side DECA ResNet50, because if the two models use different PCA bases then browser and server shape parameters are incompatible and the preview-to-final transition would change the face shape.

- [ ] 160. Determine whether the coarse reconstruction uses the DECA camera parameters (scale, tx, ty) to position the FLAME mesh in screen space, or whether it ignores camera parameters and uses a fixed camera, because ignoring camera params would misalign the mesh with the source photo in any overlay comparison view.

- [ ] 161. Inspect whether the FLAME lighting parameters (27-dim spherical harmonics) are used to shade the browser-side mesh to match the source photo's lighting environment, or whether the viewport uses a fixed studio lighting setup that may look different from the photo, creating a perceptual disconnect.

- [ ] 162. Verify that the browser-side mesh generation handles multiple sequential reconstructions without memory leaks, because if geometry buffers are not properly disposed between reconstructions then memory usage will grow with each new capture until the tab crashes.

- [ ] 163. Audit whether the mesh worker implements the full BFM-to-FLAME conversion when 3DDFA produces BFM-space parameters, or whether BFM parameters are passed directly to the FLAME forward pass where they are incompatible, producing a mesh that is geometrically wrong.

- [ ] 164. Determine whether the browser-side texture generation produces a texture with sufficient resolution (at least 512×512) and UV-space coverage (at least 60% of UV area) to render a recognizable face, because low resolution or sparse coverage would make the browser preview look unacceptably blurry.

- [ ] 165. Inspect whether the FLAME forward pass correctly handles the kinematic tree parent array `[-1, 0, 1, 1, 1]` (root has no parent, joints 1-4 are children of different parents), because a parent-child relationship error would produce incorrect bone transforms and distort the mesh during head rotation.

- [ ] 166. Verify that the browser-side reconstruction pipeline logs performance timing (inference time, FLAME forward time, texture generation time) to enable performance regression detection across builds, because without timing data it is impossible to know when a change degrades the user experience.

- [ ] 167. Audit whether the mesh normalization step (centering to origin, scaling to unit bounding box) preserves the FLAME metric scale (1 unit ≈ 1mm), or whether normalization destroys the metric scale that is needed for correct rendering at realistic proportions.

- [ ] 168. Determine whether the browser-side FLAME computation can produce meshes with 50+ expression blendshapes activated simultaneously (for live tracking), or whether performance degrades unacceptably with many active blendshapes, because live tracking requires blending all 50 expression coefficients every frame.

- [ ] 169. Inspect whether the Worker-to-main-thread communication protocol includes error handling for Worker crashes (unresponsive Worker, out-of-memory in Worker), because a silently crashed Worker would leave the UI in a permanent loading state with no recovery path.

- [ ] 170. Verify that the ONNX model loaded in the ML Worker is the quantized variant (FP16 or INT8) on appropriate devices, rather than always loading the full FP32 model, because loading an unnecessarily large model wastes memory and slows inference without quality benefit.

- [ ] 171. Audit whether the browser-side reconstruction produces the exact same mesh output for the exact same input image across multiple runs, because non-deterministic output would make A/B testing and regression detection impossible.

- [ ] 172. Determine whether the FLAME UV coordinates (`tex_vt.bin`) are loaded from the binary data or generated procedurally, and whether the loaded UVs match the UV layout expected by the texture projection and any downstream MetaHuman UV mapping.

- [ ] 173. Inspect whether the coarse reconstruction uses the FLAME joint locations to estimate head pose (yaw, pitch, roll) and displays this information in the viewport, because visible pose information helps users understand the avatar's orientation and verify that the reconstruction matches the source photo's head angle.

- [ ] 174. Verify that the browser reconstruction pipeline's output format is documented and versioned, because the output format is a contract between the mesh worker and the viewport renderer, and an undocumented format change would break the rendering pipeline silently.

- [ ] 175. Audit whether the browser reconstruction produces an identity-locked avatar (shape frozen, expression neutral) that can be animated later, or whether the reconstruction bakes the source photo's expression permanently into the shape, because baked expression would make the avatar unable to display emotions correctly.

---

## 6. CLIENT-SIDE PREMIUM FINISHING (176–215)

- [ ] 176. Inspect whether `packages/render/src/shaders/skin.ts` TSL skin shader implements real subsurface scattering via a pre-integrated LUT lookup or Penner 2011 approximation, or whether it merely tints the diffuse color orange, because fake SSS is visually flat and fails to produce the premium skin translucency that distinguishes MetaHuman-grade finishing from basic PBR.

- [ ] 177. Verify that the skin shader's tone correction pipeline (redness, brightness, contrast, S-curve) operates in linear color space before tone mapping, because applying correction in sRGB space would produce incorrect luminance relationships and unnatural skin appearance.

- [ ] 178. Audit whether the skin fresnel rim lighting in the skin shader uses a physically-correct Schlick approximation with an F0 value appropriate for human skin (approximately 0.028), because an incorrect F0 would produce either too much or too little edge reflection, breaking the skin's visual realism.

- [ ] 179. Determine whether the `packages/render/src/shaders/eyes.ts` eye shader's cornea transmission (IOR 1.336) produces a visible refraction effect on the iris beneath, or whether the refraction is too subtle to perceive and therefore adds GPU cost without visual benefit at browser viewport resolution.

- [ ] 180. Inspect whether the eye shader's iris parallax mapping creates a convincing depth effect when the camera orbits the avatar, or whether the parallax is static and only looks correct from one angle, because static parallax would produce a flat-looking iris that undermines the premium quality claim.

- [ ] 181. Verify that the eye shader's dynamic pupil dilation uniform is actually connected to a controlling system (idle animation, lighting response, or emotional state), or whether it is always set to a fixed value, because an uncontrolled pupil makes the eyes look lifeless.

- [ ] 182. Audit whether the `packages/render/src/shaders/hair.ts` Kajiya-Kay anisotropic specular model uses two specular lobes (primary and secondary shifted) as in production hair shaders, or only a single lobe, because single-lobe anisotropy looks plasticky and is visually inferior to dual-lobe hair.

- [ ] 183. Determine whether the hair shader's grayscale-to-3-point-color-ramp system actually supports realistic hair color variation (root darkening, highlight placement, strand-level variation), or whether it applies a flat tint that makes the hair look like a solid-color helmet.

- [ ] 184. Inspect whether the hair shader handles alpha blending correctly for transparent hair strands (order-independent transparency or depth-peeled), or whether alpha-blended hair produces z-fighting and sorting artifacts that are visually distracting at close zoom.

- [ ] 185. Verify that the lip region has a distinct material with higher specularity and subsurface scattering than surrounding skin, or whether lips use the same material as cheeks, because lips without their characteristic gloss and translucency look unrealistic and betray the finishing system as non-premium.

- [ ] 186. Audit whether the mouth interior (gums, palate, teeth, tongue) is rendered when the jaw opens during animation, or whether the mouth opens to reveal a black void or single-color flat plane, because visible mouth interior is essential for animation-ready avatars and its absence is a major realism failure.

- [ ] 187. Determine whether the skin shader handles the ear region with enhanced SSS (ears are thinner and more translucent than cheeks), or whether ears receive the same SSS parameters as the rest of the face, because uniform SSS across all face regions is physically incorrect and perceptually noticeable in backlit conditions.

- [ ] 188. Inspect whether the finishing pipeline includes a normal map that adds pore-level detail to the skin surface, or whether the skin is smooth at all zoom levels, because smooth skin without microdetail looks like porcelain or wax and is the most common visual tell of a non-premium avatar system.

- [ ] 189. Verify that the `packages/render/src/post-processing.ts` bloom pass is configured with a low-enough threshold that it only affects high-specular regions (jewelry, wet lips, eye highlights) rather than blooming the entire face, because over-bloomed skin looks glowing and artificial.

- [ ] 190. Audit whether the depth-of-field (bokeh) pass correctly blurs the background while keeping the face in focus, or whether it applies uniform blur that makes the face itself soft, because face-blurring depth-of-field would degrade the perceived quality of the finishing.

- [ ] 191. Determine whether the tone mapping (ACES filmic) is applied as the final post-processing step, or whether additional effects are applied after tone mapping, because post-tone-mapping effects operate in display-linear space where color relationships are distorted.

- [ ] 192. Inspect whether the skin texture has sufficient resolution (at least 2048×2048 for the face region) to hold pore and wrinkle detail, or whether the browser pipeline produces 512×512 textures that would appear blurry at face close-up zoom levels common in the editor viewport.

- [ ] 193. Verify that the finishing pipeline produces a displacement or normal map from the DECA detail decoder output (256×256 UV-space displacement), and that this map is applied as a tangent-space normal map on the mesh, because without detail displacement the mesh surface is mathematically smooth and lacks skin realism.

- [ ] 194. Audit whether the DECA detail decoder can run in-browser (it is in the FORBIDDEN_IN_BROWSER set) or whether pore/wrinkle detail is exclusively server-side, because if detail finishing requires server participation then the browser path cannot deliver MetaHuman-grade skin quality independently.

- [ ] 195. Determine whether the finishing system produces region-specific material parameters (different roughness for forehead vs nose vs chin, different SSS for ears vs cheeks vs lips), or whether a single global material is applied uniformly, because uniform parameters produce a homogeneous look that lacks the region variation visible in real faces.

- [ ] 196. Inspect whether the finishing pipeline includes a specular occlusion term in crevices (nasolabial folds, under nose, eye corners) to prevent specular highlights in areas that should be shadowed, because specular highlights in deep creases look physically wrong and are a common PBR artifact.

- [ ] 197. Verify that the viewport renderer supports real-time material parameter editing (roughness, metalness, SSS intensity, color) for each facial region, enabling users to fine-tune the finishing quality, because a non-editable finishing pipeline provides no creative control and limits the premium experience.

- [ ] 198. Audit whether the browser finishing pipeline produces results that are perceptually comparable to MetaHuman renders at the same camera distance and lighting, or whether a side-by-side comparison reveals obvious quality gaps (flat skin, plasticky hair, dead eyes) that would expose the product promise as overclaimed.

- [ ] 199. Determine whether the finishing system handles diverse skin tones correctly (from very light to very dark), or whether the SSS and tone correction parameters are tuned for medium-light skin only, producing greenish or ashy results on dark skin, which would be both a quality failure and a discriminatory defect.

- [ ] 200. Inspect whether the eye highlight (specular catchlight) position is dynamically computed from the scene lighting, or whether it is a static texture, because static catchlights that don't move with the light direction make the eyes look painted rather than reflective.

- [ ] 201. Verify that the finishing system's shader compilation time on first load does not exceed 2 seconds, because TSL-to-WGSL/GLSL compilation happens at runtime and excessive compilation time would create a visible stall when the viewport first renders.

- [ ] 202. Audit whether the finishing pipeline produces consistent results across WebGPU and WebGL fallback paths, or whether the WebGL path produces visually degraded output, because inconsistent quality across backends would make the product unreliable for users who cannot use WebGPU.

- [ ] 203. Determine whether the eyelash geometry is rendered as separate alpha-blended strands with the hair shader, or whether eyelashes are painted onto the eye texture, because texture-painted eyelashes lack depth and parallax and are a perceptual realism failure at close zoom.

- [ ] 204. Inspect whether the finishing pipeline handles ambient occlusion in the eye socket, nostril, and ear canal regions, either via SSAO or baked AO maps, because without local occlusion these deep concavities appear incorrectly lit and flat.

- [ ] 205. Verify that the skin shader's subsurface scattering does not produce color bleeding at the edge of the face mesh where skin meets background, because SSS bleeding at mesh boundaries creates a visible red/orange fringe that is a common implementation artifact.

- [ ] 206. Audit whether the finishing system includes a screen-space reflection or environment reflection on the eye surface, because without reflection the sclera (white of the eye) looks matte and unrealistic compared to the wet, reflective surface of real human eyes.

- [ ] 207. Determine whether the limbal ring (dark ring at iris/sclera boundary) in the eye shader is rendered at sufficient resolution to be visible at medium zoom, or whether it is too thin to perceive, because the limbal ring is a subtle but important perceptual cue for realistic eyes.

- [ ] 208. Inspect whether the finishing system can render a complete face (skin + eyes + hair + lips + eyelashes) at ≥60fps on a mid-tier desktop GPU (integrated Intel Xe or similar), because if premium finishing requires a discrete GPU then the browser-first strategy excludes a significant portion of laptop users.

- [ ] 209. Verify that the TSL shader system correctly compiles to WGSL on WebGPU and GLSL 300 es on WebGL without runtime errors, by running both paths and comparing visual output, because a compilation failure on one backend would silently break the experience for affected users.

- [ ] 210. Audit whether the skin shader produces visible vein or capillary detail in thin-skin areas (temples, inner wrist if body is rendered), or whether all skin regions have identical subsurface color, because uniform subsurface color lacks the vascular variation that makes premium skin finishing convincing.

- [ ] 211. Determine whether the finishing pipeline's normal map interpolation at UV seams produces smooth shading across seam boundaries, or whether seams are visible as hard lines on the rendered face, because visible UV seams are a critical quality failure in any avatar system.

- [ ] 212. Inspect whether the finishing system handles the transition between the face texture (photo-projected) and the neck/scalp texture (generated or default), or whether there is a visible color or detail discontinuity at the face boundary, because a harsh boundary betrays the system as face-only rather than complete.

- [ ] 213. Verify that the hair shader receives correct per-strand tangent vectors (or approximated tangent directions on a hair cap mesh), because Kajiya-Kay anisotropic specular is meaningless without correct tangent data and would produce random noise-like highlights.

- [ ] 214. Audit whether the finishing system implements any form of ambient cube or spherical harmonics ambient lighting, or whether ambient light is a flat constant, because flat ambient lighting eliminates the subtle color variation that makes faces look like they exist in a real environment.

- [ ] 215. Determine whether the browser finishing quality is sufficient that a user comparing the browser avatar against the source photo would rate the avatar as "recognizably me" at least 75% of the time for single-photo capture, because below this threshold the browser-only product is not viable as a standalone experience.

---

## 7. WEBGPU RENDERER AND RENDERING ARCHITECTURE (216–255)

- [ ] 216. Inspect whether `packages/render/src/renderer.ts` actually instantiates `WebGPURenderer` from `three/webgpu` on capable devices, or whether the dynamic import fails silently and always falls back to `WebGLRenderer`, because if WebGPU never activates then the entire WebGPU strategy is aspirational documentation rather than functioning code.

- [ ] 217. Verify that the WebGPU adapter request in `packages/ml-core/src/runtime/webgpu-session.ts` specifies `powerPreference: "high-performance"` to select the discrete GPU on dual-GPU laptops, because selecting the integrated GPU would produce lower inference and rendering performance than the hardware supports.

- [ ] 218. Audit whether the Three.js WebGPU renderer and ONNX Runtime Web WebGPU sessions share the same `GPUDevice` instance, or whether they create separate devices, because separate devices cannot share GPU memory and would require costly CPU-side data transfers between inference and rendering.

- [ ] 219. Determine whether the TSL (Three.js Shading Language) materials in the shaders directory actually compile to WGSL when the WebGPU renderer is active, or whether TSL only outputs GLSL and the WebGPU renderer falls back to a compatibility layer, because GLSL-on-WebGPU adds overhead and may not support all shader features.

- [ ] 220. Inspect whether the renderer's texture upload path uses `GPUTexture.writeTexture()` (zero-copy on some implementations) or creates intermediate staging buffers, because inefficient texture upload would create per-frame overhead when updating dynamic textures (expression-driven normal maps).

- [ ] 221. Verify that the renderer implements proper GPU resource lifecycle management (disposing textures, buffers, and render targets when no longer needed), because WebGPU resource leaks would cause GPU memory exhaustion and eventual renderer failure during extended sessions.

- [ ] 222. Audit whether the Three.js `EffectComposer` post-processing pipeline is compatible with the WebGPU renderer, or whether it falls back to a less efficient path, because some Three.js post-processing passes are WebGL-specific and may not work correctly with the WebGPU backend.

- [ ] 223. Determine whether the renderer's render loop uses `requestAnimationFrame` synchronized with the display refresh rate, or whether it runs at an uncapped rate, because uncapped rendering wastes GPU power and battery on mobile devices without visual benefit.

- [ ] 224. Inspect whether the renderer allocates GPU command buffers efficiently (one command encoder per frame, minimal pass switches), or whether it creates excessive render passes that cause GPU pipeline stalls, because pass overhead is a common WebGPU performance bottleneck.

- [ ] 225. Verify that the renderer handles device loss (GPU crash, driver reset) gracefully by re-creating the device and reloading resources, or whether device loss crashes the application, because GPU device loss is a real occurrence on mobile devices and cannot be ignored.

- [ ] 226. Audit whether the WebGPU renderer produces pixel-identical output to the WebGL fallback renderer for the same scene, or whether rendering differences exist that would make the fallback path produce unexpectedly different visual results.

- [ ] 227. Determine whether the renderer supports rendering at a resolution lower than the canvas resolution and upscaling, which is critical for maintaining frame rate on low-end devices, because without dynamic resolution scaling the renderer would either drop frames or require reducing scene complexity.

- [ ] 228. Inspect whether the renderer handles High-DPI displays (devicePixelRatio > 1) correctly by rendering at the native resolution, or whether it renders at CSS pixel resolution and produces blurry output on Retina/4K displays.

- [ ] 229. Verify that the `AvatarViewport.tsx` React component properly disposes of the Three.js renderer, scene, and all GPU resources when the component unmounts, because leaked GPU resources would accumulate across route changes and eventually exhaust GPU memory.

- [ ] 230. Audit whether the renderer's orbit controls implement momentum (inertial rotation after release), smooth damping, and rotation limits, or whether controls feel stiff and mechanical, because viewport interaction quality is a major component of the premium experience.

- [ ] 231. Determine whether the renderer supports instanced rendering for scenarios with multiple avatars (gallery view, comparison view), or whether each avatar requires a separate draw call, because per-avatar draw calls scale poorly and would make gallery views with 10+ avatars slow.

- [ ] 232. Inspect whether the ground shadow beneath the avatar is rendered as a contact shadow (projected geometry) or a simple circle, because a geometric contact shadow that follows the avatar's pose provides spatial grounding that a static circle cannot.

- [ ] 233. Verify that the renderer's tone mapping curve (ACES filmic) is applied at the correct stage in the pipeline (after all lighting and post-processing, before display output), because incorrect tone mapping order produces washed-out or oversaturated colors.

- [ ] 234. Audit whether the renderer allocates a depth buffer with sufficient precision (at least 24-bit) to prevent z-fighting between close facial features (eyelids, nostrils, ear folds), because z-fighting in the face region is highly visible and destroys visual quality.

- [ ] 235. Determine whether the renderer supports environment map-based reflections on metallic surfaces (jewelry, glasses), or whether metallic materials render as flat gray, because without environment reflections the premium finishing of accessories falls short.

- [ ] 236. Inspect whether the Three.js scene graph is optimized (minimal nodes, geometry merging where possible, frustum culling enabled) for the avatar use case, or whether unnecessary scene complexity wastes draw calls and frame time.

- [ ] 237. Verify that the renderer measures and exposes frame time statistics (GPU time, CPU time, draw calls, triangle count) for performance profiling, because without profiling data it is impossible to identify and fix rendering bottlenecks.

- [ ] 238. Audit whether the renderer implements shadow mapping for the key light, or whether the studio lighting setup is shadow-free, because shadowless lighting makes the face look flat and eliminates the depth cues (nose shadow, jaw shadow) that contribute to perceived realism.

- [ ] 239. Determine whether the Gaussian splatting renderer in `packages/render/src/gaussian-avatar.ts` is integrated into the main viewport or exists as isolated code, because if Gaussian rendering is not integrated then the "Gaussian Splatting" feature badge on the landing page is misleading.

- [ ] 240. Inspect whether the renderer handles transparent geometry (hair, eyelashes) with correct depth sorting or order-independent transparency, or whether transparency produces flickering and sorting artifacts during camera orbit.

- [ ] 241. Verify that the renderer's WebGPU pipeline layout is pre-compiled and cached on first use, rather than recompiled on every frame, because pipeline compilation can take 50-100ms and would cause frame drops if triggered during rendering.

- [ ] 242. Audit whether the renderer supports progressive level-of-detail (LOD) for the avatar mesh, reducing polygon count when the camera is far away, because rendering 9976 triangles at full detail when the avatar occupies 100 pixels on screen wastes GPU resources.

- [ ] 243. Determine whether the renderer's HDR rendering pipeline uses at least float16 render targets for intermediate computations, or whether it clamps to 8-bit LDR, because LDR rendering loses specular highlight detail and prevents correct bloom and tone mapping.

- [ ] 244. Inspect whether the WebGPU adapter falls back correctly on Safari (which has a different WebGPU implementation than Chrome), or whether browser-specific API differences cause runtime errors on Safari WebGPU.

- [ ] 245. Verify that the renderer does not force antialiasing mode (MSAA/FXAA/TAA) but instead selects the best available option for the current renderer backend, because forcing MSAA on WebGPU may have different performance characteristics than on WebGL.

- [ ] 246. Audit whether the renderer handles the case where the browser tab is hidden (document.hidden = true) by pausing the render loop to conserve GPU power and battery, because rendering to a hidden tab wastes resources.

- [ ] 247. Determine whether the canvas element has the `willReadFrequently` optimization hint set correctly (false for GPU-accelerated rendering), because an incorrect hint would force the browser to maintain a CPU-side copy of the canvas that wastes memory.

- [ ] 248. Inspect whether the renderer supports capturing the current frame to an image (for screenshots, social sharing) without blocking the render loop, because synchronous readback (getImageData) blocks until the GPU finishes and causes a frame drop.

- [ ] 249. Verify that the renderer initializes asynchronously (non-blocking) and shows a loading indicator or skeleton UI while GPU resources are being prepared, because synchronous initialization would freeze the UI during the 1-2 second GPU setup.

- [ ] 250. Audit whether the renderer supports switching between quality presets (low/medium/high/ultra) at runtime by toggling post-processing passes and shader complexity, because a fixed quality level cannot adapt to the wide range of GPU capabilities in the browser market.

- [ ] 251. Determine whether the renderer's output color space matches the display's color space (sRGB for standard displays, P3 for Apple displays), because color space mismatch would produce shifted skin tones that look incorrect on the user's specific display.

- [ ] 252. Inspect whether the Three.js WebGPU backend handles compute shaders for potential GPU-accelerated FLAME forward pass or post-processing, or whether compute is not yet available through Three.js's WebGPU path, which would limit future GPU-side computation.

- [ ] 253. Verify that the renderer correctly handles window resize events by updating the canvas resolution and camera aspect ratio without visual glitches or memory reallocation stalls, because frequent resize (responsive layouts, mobile orientation change) must be smooth.

- [ ] 254. Audit whether the renderer pre-compiles all shader variants at initialization time (a technique called shader warm-up), or whether first-use compilation causes hitches during interaction, because shader compilation hitches during orbit or animation break the premium feel.

- [ ] 255. Determine whether the Three.js version (0.171.0) and `@react-three/fiber` version (9.0.0) support all WebGPU features used in the shaders (TSL nodes, WebGPU materials, compute), or whether version incompatibilities produce runtime errors that only appear on WebGPU-capable devices.

---

## 8. ONNX RUNTIME WEB + WEBGPU EXECUTION CORRECTNESS (256–295)

- [ ] 256. Inspect whether `packages/ml-core/src/runtime/onnx-loader.ts` SessionManager specifies `executionProviders: ["webgpu"]` as the first choice when WebGPU is available, and whether fallback to `["wasm"]` actually produces functionally correct (if slower) inference output, because silent correctness degradation on fallback would produce unusable results without warning.

- [ ] 257. Verify that the ONNX Runtime Web version (1.20.0) in `apps/web/package.json` actually supports the WebGPU execution provider and is not an older version where WebGPU was experimental or broken, because a version mismatch would mean WebGPU inference is configured but never actually runs on GPU.

- [ ] 258. Audit whether the `ort.env.wasm.numThreads` setting is configured to use multiple threads via SharedArrayBuffer (enabled by the COEP/COOP headers in `vercel.json`), because single-threaded WASM inference is 3-4× slower than multi-threaded and would make the WASM fallback path unacceptably slow.

- [ ] 259. Determine whether ONNX model graph optimization level is set to `"all"` (ORT_ENABLE_ALL) as stated in the code, and whether this optimization is safe for all model architectures used, because aggressive optimization can sometimes change numerical behavior in models with dynamic control flow.

- [ ] 260. Inspect whether FP16 inference (enabled when WebGPU EP is selected) actually produces output within acceptable tolerance (<1e-3 relative error) compared to FP32 inference, because some model layers (normalization, softmax) are sensitive to FP16 precision and could produce significantly different FLAME parameters.

- [ ] 261. Verify that the ONNX Runtime Web session creation does not block the main thread, because session creation involves model parsing and GPU pipeline compilation that can take 500ms-2s and would freeze the UI if run synchronously.

- [ ] 262. Audit whether the ONNX session is created inside the Web Worker (`ml.worker.ts`) or on the main thread, because main-thread ONNX sessions would compete with Three.js for GPU access and could cause rendering stalls during inference.

- [ ] 263. Determine whether the ONNX Runtime Web WebGPU execution correctly handles models with dynamic input shapes (variable batch size, variable image resolution), or whether all models require fixed input shapes, because dynamic shapes may not be supported by the WebGPU EP.

- [ ] 264. Inspect whether tensor memory allocated by ONNX Runtime Web is explicitly released after inference via `tensor.dispose()` or equivalent, because accumulated undisposed tensors would cause GPU memory exhaustion and eventual inference failure.

- [ ] 265. Verify that the `Cache API`-based model caching in the ONNX loader (`useCache: true`) actually persists across page reloads and browser restarts, because if caching is ephemeral then the 200MB+ model download happens on every session, which is unacceptable for user experience.

- [ ] 266. Audit whether the ONNX loader's `resolveModelUrl()` correctly maps model names to R2 CDN URLs with cache-busting version hashes, because serving a stale cached model after a version update would produce incorrect inference output.

- [ ] 267. Determine whether the ONNX Runtime Web wasm files (`ort-wasm-simd.wasm`, `ort-wasm-simd-threaded.wasm`) are bundled with the application or loaded from a CDN, and whether the WASM binary matches the onnxruntime-web npm version, because version mismatch between JS and WASM produces cryptic initialization errors.

- [ ] 268. Inspect whether the ONNX inference input preprocessing (normalize to [0,1] or [-1,1], CHW layout, RGB/BGR channel order) matches the training-time preprocessing of each model, because preprocessing mismatch is the most common cause of "the model loads but produces garbage output" bugs.

- [ ] 269. Verify that the DECA coarse encoder ONNX model accepts input shape `[1, 3, 224, 224]` (batch=1, channels=3, height=224, width=224) and produces output shape `[1, 236]`, because any shape mismatch would cause a runtime error that prevents reconstruction.

- [ ] 270. Audit whether inference output arrays (`Float32Array`) returned from ONNX Runtime are transferred to the main thread via `Transferable` or copied, because the 236-element FLAME parameter array is small enough that copy overhead is negligible, but for larger outputs (identity embeddings, feature maps) copying would be wasteful.

- [ ] 271. Determine whether the ONNX loader handles the case where the browser runs out of GPU memory during model loading by catching the allocation error and falling back to WASM, because GPU OOM during model load would otherwise crash the inference pipeline with no recovery.

- [ ] 272. Inspect whether the ONNX Runtime Web profiling API is enabled in development builds to measure per-operator execution time, because without operator-level profiling it is impossible to identify inference bottlenecks or verify that inference actually runs on GPU.

- [ ] 273. Verify that the ONNX models do not use operators unsupported by the WebGPU EP (such as Loop, Scan, If, or custom ops), because unsupported operators cause the entire model to fall back to CPU execution even when WebGPU is requested, silently negating the GPU acceleration.

- [ ] 274. Audit whether the LRU session eviction in the `SessionManager` (60-second idle timeout) correctly disposes GPU resources associated with evicted sessions, because evicting a session from the JS-side cache without disposing GPU resources would create a GPU memory leak.

- [ ] 275. Determine whether the ONNX loader supports loading multiple models concurrently (e.g., ArcFace + DECA in parallel), or whether model loading is serialized, because serialized loading of two 100MB+ models would take twice as long and delay the reconstruction pipeline.

- [ ] 276. Inspect whether the ONNX Runtime Web WASM backend uses SIMD instructions (WebAssembly SIMD) when available, because SIMD provides 2-4× speedup on supported hardware and the WASM fallback path would be unusably slow without it.

- [ ] 277. Verify that the shared WebGPU device between ONNX Runtime and Three.js (mentioned as a design intention in `webgpu-session.ts`) is actually implemented, or whether it remains a TODO, because without device sharing the two systems cannot share GPU memory and must copy data through CPU.

- [ ] 278. Audit whether the ONNX model files are served with correct CORS headers from R2, because ONNX Runtime Web loads models via fetch and would fail with a CORS error if the R2 bucket is not configured for cross-origin access.

- [ ] 279. Determine whether the ONNX model loading progress (bytes downloaded) is exposed to the UI for progress bar display, because model downloads of 100-200MB without visible progress would appear as an application hang.

- [ ] 280. Inspect whether the ONNX Runtime Web initialization (`ort.env` configuration) is done before any session creation, and whether race conditions between early session creation and late initialization could produce incorrect behavior.

- [ ] 281. Verify that the ONNX models use opset 17 as documented, and that ONNX Runtime Web 1.20.0 fully supports opset 17 operators, because an opset version ahead of runtime support would cause model loading failures.

- [ ] 282. Audit whether the ONNX inference pipeline handles NaN/Inf output values by detecting and replacing them with defaults, because a model that occasionally produces NaN (due to numerical instability in some inputs) would corrupt the FLAME parameters and produce a deformed mesh.

- [ ] 283. Determine whether the WebGPU EP data type support in ONNX Runtime Web 1.20.0 covers all data types used by the models (float32, float16, int64 for some indices), because unsupported data types would cause model loading or inference failures.

- [ ] 284. Inspect whether the ONNX loader's error handling distinguishes between recoverable errors (temporary GPU busy, model download failure) and unrecoverable errors (corrupt model file, unsupported operator), because treating all errors as unrecoverable would prevent retry on transient failures.

- [ ] 285. Verify that the ONNX session creation timeout (if any) is appropriate for the model loading time on a slow connection, because a 10-second timeout on a 167MB model over a 10Mbps connection would always fail, even though the download would succeed given more time.

- [ ] 286. Audit whether the ONNX Runtime Web memory usage stays within the WebGPU device's memory budget, and whether the total memory of simultaneously loaded models (206MB for Tier A) is actually feasible on devices with 4-8GB total GPU memory shared with the display compositor.

- [ ] 287. Determine whether batch inference (multiple images in a single forward pass) is implemented for multi-view scenarios, or whether each view requires a separate inference call, because batched inference reduces GPU scheduling overhead and can improve throughput by 2-3×.

- [ ] 288. Inspect whether the ONNX models include shape inference metadata so that output shapes can be determined without running inference, because shape information is needed to pre-allocate output buffers and set up downstream processing.

- [ ] 289. Verify that the ONNX model files stored in R2 have not been accidentally corrupted during upload, by comparing their SHA-256 hashes against the manifest generated during export, because a bit-flip in a model file would produce unpredictable inference behavior.

- [ ] 290. Audit whether the ONNX inference timing is logged for each model call (including EP selection and execution time), enabling detection of cases where WebGPU is available but inference falls back to CPU due to an operator incompatibility, producing misleadingly slow results.

- [ ] 291. Determine whether ONNX Runtime Web supports `ort.InferenceSession.create()` with a `ArrayBuffer` input (for Worker-loaded models) or only URL strings, because the model loading path depends on this capability and an incorrect assumption would break Worker-based inference.

- [ ] 292. Inspect whether the ONNX Runtime WebGPU EP supports all the convolution variants used in ResNet-50, MobileNetV2, and MobileNetV3 architectures (standard conv, depthwise conv, grouped conv), because unsupported conv variants would cause the most compute-heavy operators to fall back to CPU.

- [ ] 293. Verify that the ONNX loader correctly handles the case where WebGPU is available for rendering (Three.js) but not for compute (ONNX), which can happen when the browser's WebGPU implementation is incomplete, because assuming rendering availability implies compute availability would cause inference failures.

- [ ] 294. Audit whether the ONNX Runtime Web version includes the fix for the WebGPU buffer alignment issue reported in onnxruntime GitHub issues, because buffer misalignment causes silent data corruption that produces incorrect inference output only on certain input sizes.

- [ ] 295. Determine whether the ONNX Runtime cleanup on page unload (`beforeunload` or `pagehide` event) explicitly destroys all sessions and releases GPU resources, because abrupt tab closure without cleanup could leave GPU resources allocated until the browser process exits.

---

## 9. GPU-RESIDENT INFERENCE AND TENSOR TRANSFER BOUNDARIES (296–330)

- [ ] 296. Inspect whether ONNX inference output tensors are read back to CPU immediately via `.data` property access, or whether any mechanism exists to keep output tensors GPU-resident for downstream GPU consumption, because the current codebase shows all results are materialized to `Float32Array` on CPU, which introduces a GPU→CPU→GPU round-trip when the data is used for rendering.

- [ ] 297. Verify that the FLAME forward pass (shape blendshapes, expression blendshapes, LBS skinning) runs on CPU in a Web Worker, and assess whether this is an acceptable performance tradeoff versus GPU-side computation, because 20-50ms CPU time per frame may be acceptable for static reconstruction but insufficient for 30fps live tracking.

- [ ] 298. Audit whether the texture data generated in the texture worker is transferred to the renderer via `Transferable` ArrayBuffer and uploaded to GPU texture via `THREE.DataTexture`, counting the total number of CPU→GPU transfers per reconstruction, because excessive transfers are a latency bottleneck.

- [ ] 299. Determine whether any intermediate computation in the pipeline could remain GPU-resident (e.g., ONNX output → GPU compute shader for FLAME → GPU vertex buffer) without CPU round-trip, and whether the architecture has been designed to support this optimization path, because the browser-first strategy's latency competitiveness depends on minimizing data transfers.

- [ ] 300. Inspect whether the SPARK real-time tracking path (30fps) materializes all 70 floats to CPU on every frame, and whether this 280-byte transfer is negligible or whether it creates measurable overhead when combined with 30Hz FLAME forward pass and 60Hz rendering.

- [ ] 301. Verify that the vertex buffer updates (5023 vertices × 3 components × 4 bytes = 60KB per frame) from the mesh worker to the renderer use `BufferGeometry.attributes.position.needsUpdate = true` rather than creating new geometry, because creating new geometry on every frame would cause excessive GPU buffer allocation.

- [ ] 302. Audit whether the morph target influence array updates (52 blendshape weights per frame for live animation) are batched into a single GPU upload, or whether each blendshape weight triggers a separate uniform update, because 52 individual uniform updates per frame would create significant driver overhead.

- [ ] 303. Determine whether the normal map update from the detail decoder can be performed as a GPU-to-GPU texture operation (rendering to a render target), or whether it requires a CPU-side normal computation step, because CPU normal computation on a 256×256 map adds ~5ms per frame.

- [ ] 304. Inspect whether the skin tone correction in the skin shader operates on the GPU texture without CPU readback, or whether the tone correction requires reading the texture back to CPU for adjustment, because CPU readback of texture data would create a pipeline stall.

- [ ] 305. Verify that the idle animation system updates morph target weights directly on the GPU-side data structures, without intermediate CPU arrays, because the idle animation runs at 60fps and any CPU-to-GPU transfer per frame would compound latency.

- [ ] 306. Audit whether the `postMessage` communication between Web Workers and the main thread uses structured clone or `Transferable` for float arrays, and whether any large arrays (>10KB) are being copied instead of transferred, because structured clone of large typed arrays creates garbage collection pressure.

- [ ] 307. Determine the total number of CPU→GPU memory transfers per avatar reconstruction (from capture to first render), and whether this count can be reduced by batching or pipelining, because each transfer has fixed overhead (~0.1ms) that accumulates across the pipeline.

- [ ] 308. Inspect whether the Three.js `BufferGeometry` vertex buffers are created with `usage: THREE.DynamicDrawUsage` for animated meshes, or with static usage, because static buffers that are updated every frame incur driver-side reallocation penalties.

- [ ] 309. Verify that the renderer does not read back the depth buffer or color buffer to CPU at any point during normal operation (excluding screenshots), because GPU readback synchronizes the CPU and GPU pipelines and destroys frame pacing.

- [ ] 310. Audit whether the ONNX Runtime Web WebGPU EP uses GPU-to-GPU tensor transfer when multiple models run sequentially (e.g., ArcFace output feeds MICA input), or whether intermediate tensors are always materialized to CPU between models, because CPU materialization between models adds unnecessary latency.

- [ ] 311. Determine whether the architecture supports a future GPU-resident FLAME forward pass (via WebGPU compute shaders) without requiring changes to the rendering pipeline, because if the rendering pipeline assumes CPU-computed vertices then a GPU FLAME pass would require a pipeline redesign.

- [ ] 312. Inspect whether the animation controller batches morph target updates and skeletal animation updates into a single GPU upload per frame, or whether they trigger separate buffer updates, because separate updates create pipeline bubbles between GPU work submissions.

- [ ] 313. Verify that GPU memory allocation for the avatar (mesh buffers + textures + morph targets + materials) stays within ~100MB total, because WebGPU device memory is shared with the browser and OS, and excessive allocation could trigger OOM or performance degradation on devices with limited VRAM.

- [ ] 314. Audit whether the texture projection computation in the texture worker could be performed as a GPU render pass (projecting the photo texture onto the UV layout via a fragment shader), because GPU-side texture projection would be 10-100× faster than CPU-side per-pixel UV mapping.

- [ ] 315. Determine whether the current architecture's CPU-bound FLAME computation (20-50ms) is a bottleneck that prevents achieving 30fps live tracking, and whether GPU-accelerated FLAME (via ONNX custom op or WebGPU compute shader) is required for the live camera pipeline.

- [ ] 316. Inspect whether the ONNX input tensor creation uses pre-allocated buffers or creates new typed arrays on every inference call, because per-call allocation creates GC pressure that manifests as periodic frame drops.

- [ ] 317. Verify that the WebGPU command buffer submission timing is optimal (one submission per frame, after all draw calls and compute dispatches), because excessive `GPUQueue.submit()` calls create driver overhead and can stall the GPU pipeline.

- [ ] 318. Audit whether the architecture documents which data crosses the GPU/CPU boundary and why, enabling future optimization of hot-path transfers, because undocumented boundary crossings cannot be systematically optimized.

- [ ] 319. Determine whether the vertex normal computation (if performed on CPU) could be replaced by a GPU compute shader, because per-vertex normal computation on 5023 vertices at 30fps consumes ~10ms CPU time that could be eliminated.

- [ ] 320. Inspect whether the export pipeline (GLB assembly) reads back GPU-resident mesh data to CPU for file packaging, and whether this readback is necessary or whether the CPU-side copy already maintained by Three.js is sufficient, because unnecessary GPU readback during export would create a noticeable stall.

- [ ] 321. Verify that the architecture tracks and optimizes for the total GPU memory bandwidth consumed per frame (vertex reads + texture samples + compute operations), because GPU memory bandwidth is the actual bottleneck on integrated GPUs and determines achievable frame rate.

- [ ] 322. Audit whether any shader in the pipeline performs a textureLoad from a render target that was written in the same frame, because some WebGPU implementations do not support read-after-write within a frame without an explicit barrier, and this would cause undefined behavior.

- [ ] 323. Determine whether the browser finishing pipeline can operate at full quality even when the GPU is simultaneously being used for video decoding (during live camera capture), because GPU resource contention between video decode and inference/rendering could degrade both.

- [ ] 324. Inspect whether the Worker threads have access to GPU resources via `OffscreenCanvas` or other mechanisms, or whether all GPU operations must be dispatched from the main thread, because main-thread-only GPU access would create contention between inference and rendering.

- [ ] 325. Verify that the ONNX inference and Three.js rendering do not contend for GPU execution slots (one waiting for the other to finish), by profiling GPU timeline to confirm inference and rendering can overlap or are scheduled efficiently.

- [ ] 326. Audit whether the current GPU memory budget calculation accounts for OS and browser Chrome GPU usage (typically 500MB-1GB), leaving only the remainder for the avatar application, because assuming all GPU memory is available would lead to OOM on many devices.

- [ ] 327. Determine whether the architecture supports streaming large model files into the ONNX session (loading in chunks rather than all at once), because loading a 167MB model file as a single ArrayBuffer requires 167MB of contiguous memory that may not be available on memory-constrained devices.

- [ ] 328. Inspect whether GPU performance metrics (frame time, GPU utilization) are collected and reported back to the application for adaptive quality adjustment, because without runtime performance data the application cannot dynamically reduce quality to maintain frame rate.

- [ ] 329. Verify that the architecture handles the case where WebGPU inference succeeds but produces numerically different results than WASM inference (due to floating-point precision differences between GPU and CPU), by defining acceptable tolerance bounds rather than requiring exact match.

- [ ] 330. Audit whether the total end-to-end latency from photo capture to rendered avatar (including all CPU/GPU transfers) is measured as a single metric, because individual component timings may look acceptable while the total latency exceeds the user's patience threshold.

---

## 10. VIEWPORT / EDITOR ARCHITECTURE (331–365)

- [ ] 331. Inspect whether the editor's slider controls in `apps/web/src/components/editor/BodyProportionSliders.tsx` actually update the FLAME shape parameters and trigger a re-render of the mesh, or whether they only update React state without affecting the 3D viewport, because disconnected sliders would make the editor functionally broken.

- [ ] 332. Verify that the editor's undo/redo system tracks FLAME parameter deltas (not full state snapshots), because storing full 300-dim shape + 50-dim expression snapshots for each edit operation would consume excessive memory over a long editing session.

- [ ] 333. Audit whether the viewport responds to parameter changes within one frame (16ms at 60fps), or whether parameter changes trigger a multi-frame update pipeline, because delayed viewport response to slider input would make the editor feel laggy and unprofessional.

- [ ] 334. Determine whether the editor architecture supports multiple material zones (face, hair, eyes, lips, ears) with independent material parameters, or whether the entire avatar uses a single material, because single-material editing prevents region-specific customization.

- [ ] 335. Inspect whether the editor's "Export GLB" button in `apps/web/src/components/export/ExportDialog.tsx` actually triggers glTF-Transform or Three.js GLTFExporter to produce a valid GLB file, or whether the onClick handler is empty, because a non-functional export button is the most obvious product failure.

- [ ] 336. Verify that the editor preserves avatar state across browser refresh (via localStorage, IndexedDB, or URL state), or whether refreshing the page loses all editing progress, because state loss on refresh would be an unacceptable UX failure for a creative tool.

- [ ] 337. Audit whether the viewport's React Three Fiber integration properly handles React strict mode's double-mounting behavior, or whether double-mounting creates duplicate scenes, renderers, or GPU resource leaks.

- [ ] 338. Determine whether the editor supports loading a previously saved avatar and applying additional edits, or whether each session starts from scratch, because edit continuity is essential for a production creative tool.

- [ ] 339. Inspect whether the CategoryNav animated selection dot uses `layoutId` from Framer Motion without causing layout thrashing in the viewport, because Framer Motion layout animations can trigger Three.js canvas resize events that cause flash-of-incorrect-content.

- [ ] 340. Verify that the editor's hair catalog loads assets lazily (thumbnails on scroll) rather than loading all assets upfront, because a catalog with 100+ items loaded eagerly would consume significant memory and slow down the editor's initial render.

- [ ] 341. Audit whether the editor's skin tone slider applies a perceptually linear color adjustment, or whether it uses a simple linear interpolation in sRGB space that would make the slider feel non-uniform (tiny changes at one end, huge changes at the other).

- [ ] 342. Determine whether the editor architecture supports future extension with custom user-uploaded assets (hair, clothing, accessories), or whether the asset pipeline is hardcoded to bundled assets only, because extensibility is critical for a marketplace model.

- [ ] 343. Inspect whether the viewport's orbit controls prevent the camera from clipping through the mesh when zooming in, because camera-inside-mesh creates a disturbing visual where the user sees the inside of the face.

- [ ] 344. Verify that the editor's save operation (PATCH /v1/avatars/:id) can round-trip all FLAME parameters, texture references, and customization choices without loss, because lossy save/load would silently alter the avatar on every save cycle.

- [ ] 345. Audit whether the editor's expression preview (applying blendshapes interactively) runs at 60fps during slider manipulation, or whether expression changes trigger a slow re-computation, because sluggish expression preview would make the editor frustrating.

- [ ] 346. Determine whether the viewport's lighting can be adjusted by the user (light direction, intensity, color temperature), or whether it is fixed, because fixed lighting hides defects that become visible in different lighting and reduces the user's ability to evaluate quality.

- [ ] 347. Inspect whether the editor implements constraints between related parameters (e.g., pupil size cannot exceed iris size, jaw cannot open beyond anatomical limits), because unconstrained parameters could produce impossible configurations.

- [ ] 348. Verify that the editor's camera presets (face close-up, bust, full body) animate smoothly using eased interpolation, because instant camera jumps are disorienting and reduce the premium feel of the editor.

- [ ] 349. Audit whether the editor's asset equipping system (hair, outfit, glasses) properly handles asset swap without memory leaks, because each asset swap that fails to dispose the previous asset's GPU resources would accumulate leaked memory.

- [ ] 350. Determine whether the editor supports toggling a wireframe overlay to help users verify mesh topology quality, because a wireframe view is a standard tool in 3D editors and its absence reduces the power-user experience.

- [ ] 351. Inspect whether the editor's color picker components (eye color, hair color, skin tone) operate in a perceptually uniform color space (HSL, LAB, or OKLab) rather than raw RGB, because RGB color pickers produce non-intuitive color selection for human appearance attributes.

- [ ] 352. Verify that the editor viewport correctly handles the case where the avatar has no hair mesh equipped (showing the scalp region), without rendering artifacts at the hair mesh attachment points.

- [ ] 353. Audit whether the editor's export options (format, quality, blendshapes, animation) are actually wired to the export pipeline, or whether they are UI-only toggles with no effect on the output file, because non-functional options would mislead users.

- [ ] 354. Determine whether the editor provides a comparison view (original photo side-by-side with rendered avatar) to help users evaluate likeness, because without comparison the user must rely on memory to judge whether the avatar looks like them.

- [ ] 355. Inspect whether the editor's animation preview (idle breathing, expression playback) can be paused and resumed, because users editing static properties need to see the mesh without animation interference.

- [ ] 356. Verify that the editor architecture is embeddable via the `packages/embed/` iframe widget without losing functionality, because the embed widget is the primary integration path for developers and any feature loss would limit the SDK's value.

- [ ] 357. Audit whether the editor handles very large texture files (4K, 8K) without browser tab crashes, by implementing texture streaming or resolution capping based on available GPU memory.

- [ ] 358. Determine whether the editor's undo stack correctly handles compound operations (e.g., changing hair style which also changes hair color), by treating them as atomic operations that undo as a single step.

- [ ] 359. Inspect whether the editor supports multiple viewports (e.g., front and side simultaneously), because multi-view editing is common in 3D character tools and would differentiate the editor from competitors that offer only single-viewport editing.

- [ ] 360. Verify that keyboard shortcuts are implemented and documented in the editor (Ctrl+Z for undo, Ctrl+S for save, 1-9 for category selection), because keyboard shortcuts are expected in professional creative tools.

- [ ] 361. Audit whether the editor correctly handles the case where a user has multiple tabs open with the same avatar, detecting concurrent edits and preventing one tab from silently overwriting the other's changes.

- [ ] 362. Determine whether the editor's React component tree is optimized to prevent unnecessary re-renders of the Three.js canvas when only panel UI changes (e.g., scrolling asset catalog should not trigger a viewport re-render).

- [ ] 363. Inspect whether the editor layout is responsive on tablet devices (1024×768) without the 3D viewport becoming too small to be useful, because tablet is a key form factor for creative tools and a cramped viewport would be unusable.

- [ ] 364. Verify that the editor supports undo of asset equipping (equip hair → undo → hair removed), which requires the undo system to maintain references to previously equipped assets.

- [ ] 365. Audit whether the editor's file export produces a valid glTF 2.0 compliant file that passes the Khronos glTF-Validator without errors, because an invalid GLB would fail to load in downstream tools (Unity, Blender, Unreal) and break the interoperability promise.

---

## 11. SKIN, EYE, LIP, MOUTH, AND HAIR FINISHING QUALITY (366–405)

- [ ] 366. Inspect whether the skin SSS implementation in `packages/render/src/shaders/skin.ts` uses a pre-integrated BRDF LUT that accounts for varying skin thickness across facial regions, or whether it uses a uniform scattering radius, because uniform radius produces incorrect translucency (too much on thick areas, too little on thin areas).

- [ ] 367. Verify that the iris parallax mapping in the eye shader produces convincing depth at viewing angles up to ±45°, or whether the illusion breaks down at oblique angles revealing the flat geometry, because eye realism is the single most scrutinized aspect of digital human quality.

- [ ] 368. Audit whether the lip material includes a specular lobe separate from skin specularity to simulate the characteristic gloss of lip moisture, or whether lips use the same roughness as surrounding skin, because matte lips are a major realism failure in avatar systems.

- [ ] 369. Determine whether the hair rendering system handles multiple hair layers (base cap mesh + flyaway strands + alpha-blended edge strands), or whether hair is a single opaque mesh, because single-mesh hair lacks the depth and softness of real hair and looks like a helmet.

- [ ] 370. Inspect whether the teeth geometry (if visible during mouth-open expressions) uses a separate material with appropriate translucency, color variation, and specular properties, or whether teeth are painted onto the inner mouth texture as flat white rectangles.

- [ ] 371. Verify that the sclera (white of the eye) material includes subtle blood vessel detail (as a normal or color map) rather than being perfectly uniform white, because perfectly white sclera looks artificial and is a common tell of non-premium eye rendering.

- [ ] 372. Audit whether the skin shader handles the nose region correctly (thin skin over cartilage with less SSS than cheeks), because the nose is geometrically prominent and material errors are immediately visible.

- [ ] 373. Determine whether the eyelid crease is rendered with correct ambient occlusion and shadow, because the eyelid crease is a key facial feature that contributes significantly to perceived identity and expression.

- [ ] 374. Inspect whether the ear material (visible in profile views) includes the enhanced SSS characteristic of thin ear cartilage, producing the orange-red translucency visible when ears are backlit.

- [ ] 375. Verify that the eyebrow rendering uses a separate textured mesh or hair system rather than being painted onto the forehead texture, because painted eyebrows lack parallax depth and look flat when the camera orbits.

- [ ] 376. Audit whether the skin pore detail (from the DECA detail decoder displacement map) is visible at typical editing zoom levels, or whether the 256×256 displacement map resolution is too low to produce perceptible pore detail, undermining the premium quality claim.

- [ ] 377. Determine whether the nasolabial fold (smile line) is correctly represented as a geometric crease in the FLAME mesh, or whether it only appears in the normal map, because a crease that exists only in the normal map will disappear at extreme viewing angles.

- [ ] 378. Inspect whether the lip region receives a separate UV mapping that provides higher texel density than surrounding face skin, because lip detail (lip line, vermillion border, cupid's bow) requires higher resolution to be visible.

- [ ] 379. Verify that the hair color system supports natural variation (darker at roots, lighter at tips, multiple highlight colors), or whether it applies a flat uniform tint, because uniform-color hair is one of the most obvious visual tells of a synthetic avatar.

- [ ] 380. Audit whether the finishing system handles the jawline correctly (sharp transition from face skin to neck skin), or whether the jawline has a visible UV seam or material discontinuity that is apparent in side views.

- [ ] 381. Determine whether the mouth interior (when jaw opens) includes tongue, gum, and palate geometry with appropriate materials, or whether the mouth opens to a black void, because a black mouth void during animation is a major quality failure.

- [ ] 382. Inspect whether the eye wetness (tear meniscus at the lower lid margin) is simulated via geometry or material, because the thin line of reflected light at the lid margin is a subtle but significant realism cue.

- [ ] 383. Verify that the hair shader's specular highlight moves correctly along the hair strand direction as the camera orbits, confirming that anisotropic specular is implemented with correct tangent data, not just a broad specular lobe.

- [ ] 384. Audit whether the finishing system produces materially different visual quality between the "preview" and "standard" tiers, or whether both look essentially the same, because if tier differences are imperceptible then the premium tier offers no tangible quality benefit.

- [ ] 385. Determine whether the skin material responds realistically to different lighting environments (warm, cool, harsh, soft), or whether it always looks the same regardless of lighting, because lighting-invariant skin means the PBR parameters are not correctly set.

- [ ] 386. Inspect whether the eyelash rendering handles the eyelash shadow on the eye surface (a subtle but perceptible effect in real lighting), because eyelash shadow is a microdetail that separates premium from basic finishing.

- [ ] 387. Verify that the facial hair region (stubble, beard) can be rendered with a separate material that has different roughness and SSS than bare skin, rather than being painted into the skin texture, because material-level facial hair responds correctly to lighting changes.

- [ ] 388. Audit whether the finishing quality is comparable to a still frame from the MetaHuman sample in Unreal Engine when viewed at the same camera distance and lighting, or whether the quality gap is obvious to a non-expert viewer.

- [ ] 389. Determine whether the neck and shoulder skin (visible in bust framing) uses the same skin material with continuous normal mapping, or whether it has a visible quality drop compared to the face, because a quality cliff at the face boundary would reveal the system as face-only.

- [ ] 390. Inspect whether the skin material includes a subtle specular roughness variation across facial regions (oilier on nose and forehead, drier on cheeks), or whether roughness is uniform, because region-specific roughness is a measurable contributor to skin realism.

- [ ] 391. Verify that eye gaze convergence (both eyes looking at the same point rather than diverging) is maintained during animation, because divergent gaze creates an unsettling "lazy eye" effect that immediately breaks the illusion of a lifelike avatar.

- [ ] 392. Audit whether the hair rendering system handles the scalp visibility through thin hair regions, with appropriate blending between hair strands and the scalp surface below.

- [ ] 393. Determine whether the finishing system's visual quality is consistently achievable across the target browser matrix (Chrome, Safari, Firefox, Edge) or whether some browsers produce notably lower quality, because inconsistent quality undermines the product promise.

- [ ] 394. Inspect whether the limbal ring (dark ring at iris/sclera boundary) thickness varies by iris color (darker irises have less visible limbal ring), or whether it is a fixed-width ring that looks unnatural on light-colored eyes.

- [ ] 395. Verify that the skin shader handles photographic source textures with varying white balance (warm vs cool photos) by normalizing color temperature before applying to the mesh, because uncorrected white balance produces avatars with unnatural skin tones.

- [ ] 396. Audit whether the finishing system produces a visible difference between smooth young skin and textured older skin (wrinkles, age spots, reduced elasticity), because if the finishing system cannot represent age-related skin variation then it fails for a significant user demographic.

- [ ] 397. Determine whether the cornea highlight (specular catchlight) includes a secondary, softer highlight from an environment fill light, because a single hard catchlight produces a clinical look while dual catchlights create the warm, natural eye appearance seen in premium renders.

- [ ] 398. Inspect whether the hair alpha blending includes a correct depth write strategy (alpha-tested strands for depth, alpha-blended strands for anti-aliasing), because incorrect depth writes cause background bleed-through in the hair region.

- [ ] 399. Verify that the finishing system handles dark skin tones with the same visual quality as light skin tones, specifically checking that SSS is not over-applied (which creates an unnatural orange glow on dark skin) or under-applied (which makes dark skin look like plastic).

- [ ] 400. Audit whether the finishing system includes screen-space ambient occlusion (SSAO) in the eye socket, under the nose, and in the ear canal, or whether these deep concavities receive the same ambient light as flat surfaces, because unoccluded concavities look unrealistically bright.

- [ ] 401. Determine whether the lip color is derived from the source photo texture or from a default, and whether the derived color accurately matches the person's actual lip pigmentation across different skin tones.

- [ ] 402. Inspect whether the finishing system renders correctly at 4K resolution (3840×2160) on high-DPI displays without visible pixelation in skin texture, because users with 4K displays will see four times the detail of 1080p and any texture resolution shortfall will be magnified.

- [ ] 403. Verify that the finishing system's shader compilation does not produce visual artifacts (incorrect shading, missing effects) on any GPU vendor (NVIDIA, AMD, Intel, Apple), because GPU-vendor-specific shader behavior is a common source of visual inconsistency.

- [ ] 404. Audit whether the hair system supports different hair textures (straight, wavy, curly, coily) with geometrically distinct strand shapes, or whether all hair types use the same straight-strand geometry with different textures, because geometric variation is essential for representing diverse hair types.

- [ ] 405. Determine whether the finishing system's total GPU cost (all materials, all post-processing, all geometry) fits within 8ms at 1080p on an integrated GPU (Intel Xe, Apple M1 GPU), achieving 120fps headroom for smooth interaction, because a system that requires a discrete GPU for 60fps is not browser-first for the majority of users.

---

## 12. BREATHING, IDLE MICRO-MOTION, AND PREMIUM EMBODIMENT (406–435)

- [ ] 406. Inspect whether `packages/render/src/idle-animation.ts` procedural breathing cycle correctly moves the jaw morph target with a sine wave at ~0.25Hz (15 breaths per minute), or whether the amplitude or frequency is unrealistic, because incorrect breathing parameters make the avatar look asthmatic or dead.

- [ ] 407. Verify that the blink animation uses anatomically correct timing (close: 60ms, hold: 40ms, open: 100ms, total: 200ms) with an asymmetric easing curve (fast close, slow open), because symmetric or slow blinks look robotic.

- [ ] 408. Audit whether the eye saccade system produces natural-looking random micro-movements (small, quick, involuntary eye movements between fixation points), or whether the eyes drift smoothly in a way that looks mechanical rather than lifelike.

- [ ] 409. Determine whether the head drift animation uses multi-frequency noise (sum of sine waves at different frequencies and amplitudes) to produce organic-looking micro-movements, or whether it uses a single sine wave that creates a repetitive, hypnotic sway.

- [ ] 410. Inspect whether the blink frequency varies naturally (3-7 seconds between blinks with random jitter), or whether blinks are perfectly periodic, because perfectly periodic blinks are a subtle but perceptible sign of a synthetic character.

- [ ] 411. Verify that the idle animation system does not conflict with user-applied expressions (if the user sets the mouth to a smile, breathing should not override it), by implementing an animation layering system where user input takes priority over idle animation.

- [ ] 412. Audit whether the procedural breathing includes subtle nostril flare (widening on inhale, narrowing on exhale), because nostril movement during breathing is a microdetail that contributes to the perception of lifelike embodiment.

- [ ] 413. Determine whether the idle animation system produces exactly zero delta when all animation intensity sliders are at zero, ensuring that idle animation can be completely disabled for static export without any residual motion.

- [ ] 414. Inspect whether the eye tracking (follow-cursor) behavior uses a head-turn blending approach (eyes lead, head follows with smaller amplitude), or whether only the eyes move while the head remains static, because cursor-following with a frozen head looks unnatural.

- [ ] 415. Verify that the idle animation's muscle group blending respects anatomical constraints (e.g., brow cannot furrow while forehead is relaxed), because violating anatomical constraints produces impossible micro-expressions that breach the uncanny valley.

- [ ] 416. Audit whether the breathing animation includes subtle chest/shoulder rise that is visible in bust-framing viewport shots, or whether breathing only affects the jaw, because jaw-only breathing looks like the avatar is gasping rather than breathing normally.

- [ ] 417. Determine whether the idle animation system provides a "personality" parameter that adjusts the overall intensity and frequency of micro-movements, enabling different avatar characters to have distinctly different idle behavior.

- [ ] 418. Inspect whether the gaze tracking system handles the case where the cursor is behind the avatar (screen position outside the face forward cone) by having the eyes reach their rotation limit rather than tracking impossibly far back.

- [ ] 419. Verify that the idle animation produces no visible artifacts at morph target weight boundaries (exactly 0.0 or 1.0), because some morph target interpolation implementations produce numerical artifacts at extreme values.

- [ ] 420. Audit whether the biometric pulse system in `packages/render/src/pulse-effects.ts` (heartbeat-driven pupil dilation, cheek flush) actually connects to the `pulse-state.ts` state manager, or whether it is wired to the mock source only, because an unconnected biometric system is a feature that appears in code but never activates in production.

- [ ] 421. Determine whether the audio-reactivity bridge in `packages/render/src/audio-life-bridge.ts` maps audio energy to facial expressiveness in a perceptually meaningful way, or whether it produces random twitching that looks glitchy rather than responsive.

- [ ] 422. Inspect whether the idle animation's per-frame computation cost stays under 1ms, because the idle animation runs at 60fps and even small per-frame overhead compounds into significant frame time budget consumption.

- [ ] 423. Verify that the idle animation system handles the transition between idle state and active animation (user triggers an expression or Live Link data arrives) with a smooth blend rather than an abrupt snap, because abrupt transitions are visually jarring.

- [ ] 424. Audit whether the eye saccade system accounts for eye asymmetry (human eyes do not move in perfectly symmetric pairs), adding subtle timing and amplitude differences between left and right eyes.

- [ ] 425. Determine whether the idle animation generates consistent motion (deterministic seed) for screenshot reproducibility, or whether it uses Math.random(), because non-deterministic animation makes visual regression testing impossible.

- [ ] 426. Inspect whether the head drift accounts for gravitational bias (heads tend to nod forward slightly when relaxed), or whether the drift is symmetrically distributed around neutral, because symmetric drift looks like the avatar is floating in zero gravity.

- [ ] 427. Verify that the breathing animation's jaw movement is scaled to a realistic amplitude (approximately 2-3mm of jaw displacement), because large breathing jaw movement looks like panting and small movement is imperceptible.

- [ ] 428. Audit whether the idle animation system's temporal stability is maintained over long sessions (30+ minutes) without drift, phase-locking, or amplitude decay, because degraded idle animation over time would make avatars look less alive the longer they are viewed.

- [ ] 429. Determine whether the micro-expression system (subtle shifts in brow, mouth corners, eye squint) activates independently of blink and breathing, creating a layered composition of micro-movements, because isolated micro-motions look more natural than synchronized movements.

- [ ] 430. Inspect whether the idle system varies behavior based on the viewport camera distance (more micro-detail visible at close-up, less needed at full-body), because rendering invisible micro-movements at full-body zoom wastes computation.

- [ ] 431. Verify that the animation controller in `packages/render/src/animation-controller.ts` correctly separates body animation (skeletal) from face animation (morph targets) so that a walking body animation can play simultaneously with an idle face animation without interference.

- [ ] 432. Audit whether the idle animation system respects `prefers-reduced-motion` media query by reducing or disabling micro-movements for users who have indicated sensitivity to motion, because ignoring this accessibility preference could cause discomfort.

- [ ] 433. Determine whether the eye cursor-tracking system handles touch devices (where there is no persistent cursor position) by either disabling tracking or using the last touch position, because undefined cursor position would cause the eyes to jump or freeze.

- [ ] 434. Inspect whether the idle animation produces plausible weight shifts between left and right foot (subtle lateral sway) for full-body avatars, because a perfectly symmetric standing pose with no weight shift looks like a rigid mannequin.

- [ ] 435. Verify that the entire idle animation system can be exported as blendshape animation curves in the GLB file for offline rendering, because if idle animation is runtime-only then exported avatars appear static and lifeless in downstream applications.

---

## 13. ARKIT / VISEME / ANIMATION-READY OUTPUTS (436–465)

- [ ] 436. Inspect whether the ARKit 52 blendshape mapping matrix in `packages/flame/src/flame-blendshape.ts` contains actual learned coefficients or is initialized as a 52×50 zero matrix (as observed in `mesh.worker.ts`), because a zero matrix means the entire ARKit blendshape output is zeroes regardless of expression input, making animation completely non-functional.

- [ ] 437. Verify that the 52 ARKit blendshape names exactly match the Apple ARKit specification (browDownLeft, browDownRight, browInnerUp, etc.), because name mismatches would cause Live Link Face and any ARKit-consuming application to receive blendshape data on the wrong channels.

- [ ] 438. Audit whether the OVR 15 viseme mapping (derived from ARKit weights) produces perceptually correct mouth shapes for each phoneme, by testing against reference lip-sync video, because incorrect viseme mapping would make lip-sync look wrong despite having correct audio timing.

- [ ] 439. Determine whether the blendshape output values are correctly clamped to [0, 1] range and whether the mapping matrix can produce values outside this range that would need clamping, because unclamped values may produce exaggerated deformations in downstream engines.

- [ ] 440. Inspect whether the FLAME-to-ARKit mapping is invertible (ARKit weights can be converted back to FLAME expression parameters), because bidirectional conversion is needed for importing ARKit animation data from Live Link Face back into the FLAME editor.

- [ ] 441. Verify that the blendshape geometry data (morph target deltas) is included in the exported GLB file, or whether only the weight values are exported, because weights without corresponding geometry are useless in any rendering engine.

- [ ] 442. Audit whether the exported blendshape deltas are relative to the neutral expression (all weights = 0), because relative-to-arbitrary-pose deltas would produce incorrect deformations when applied in downstream engines that expect neutral-relative data.

- [ ] 443. Determine whether the viseme output timing is synchronized with audio playback with sub-frame accuracy (<16ms latency), or whether there is a perceptible delay between audio and mouth movement, because lip-sync latency >30ms is perceptible and destroys the illusion.

- [ ] 444. Inspect whether the ARKit blendshape output supports asymmetric expressions (different left/right eye, different left/right mouth), because symmetric-only output cannot represent natural facial expressions that are inherently asymmetric.

- [ ] 445. Verify that the exported GLB includes a neutral pose reference (all blendshapes at zero) that downstream engines can use as the base for additive blendshape animation, because missing neutral reference forces each engine to guess the base pose.

- [ ] 446. Audit whether the Audio2Face integration (ONNX model for audio-to-blendshape) can run in-browser or is server-only, because if browser audio-driven animation is not possible then real-time lip-sync in the browser viewport requires server-side audio processing.

- [ ] 447. Determine whether the exported animation data includes correct frame timing (fps, duration, keyframe timestamps), because missing timing information would cause animation to play at the wrong speed in downstream engines.

- [ ] 448. Inspect whether the FLAME expression PCA range (50 coefficients, typically in [-3, +3] range) is sufficient to represent the full range of ARKit expressions, or whether some extreme expressions (maximum eye squeeze, maximum jaw open) cannot be represented.

- [ ] 449. Verify that the blendshape output includes tongue-related shapes (tongueOut), because tongue protrusion is part of the ARKit 52 set and missing tongue shapes would create incomplete facial animation.

- [ ] 450. Audit whether the animation export preserves blendshape keyframe curves (not just sampled values at fixed intervals), because curve data enables smoother interpolation and smaller file sizes than per-frame sampling.

- [ ] 451. Determine whether the avatar skeleton exported with the GLB includes the standard joint names expected by animation retargeting systems (Hips, Spine, Neck, Head, etc.), because non-standard joint names prevent animation clip sharing.

- [ ] 452. Inspect whether the blendshape output handles the jaw joint consistently (either as a blendshape weight or as a skeleton joint rotation, not both), because dual jaw control would produce double-deformation artifacts.

- [ ] 453. Verify that the animation-ready output includes a rest/bind pose that matches the FLAME T-pose or A-pose convention, because an incorrect bind pose would skew all subsequent animations.

- [ ] 454. Audit whether the blendshape channels are ordered consistently across exports (same index for the same blendshape name), because index-based blendshape access in game engines would apply weights to wrong shapes if ordering changes between exports.

- [ ] 455. Determine whether the exported GLB includes material animation support (eye pupil dilation, skin flush) alongside geometric blendshapes, because material-only animations cannot be represented as blendshapes and require separate animation tracks.

- [ ] 456. Inspect whether the eyelid blendshape range (blink) fully closes the eye geometry without intersection artifacts, because partially-closed blinks that show through the eyelid break immersion.

- [ ] 457. Verify that the blendshape deformations maintain UV continuity (UVs deform with the mesh), because broken UV continuity during animation would cause texture swimming artifacts.

- [ ] 458. Audit whether the exported avatar includes enough blendshape resolution to drive real-time facial animation from the Live Link Face app at 60fps without visible quantization (stepping between expressions).

- [ ] 459. Determine whether corrective blendshapes (combinations that fire when two base shapes are active simultaneously) are included in the output, because corrective shapes prevent artifacts like interpenetrating lips during mouth-corner pull + jaw open.

- [ ] 460. Inspect whether the blendshape output is compatible with the MetaHuman DNA format (if the user later conforms to MetaHuman), or whether conform requires re-generating all blendshapes from scratch, which would add significant processing time.

- [ ] 461. Verify that the animation controller can blend between multiple animation clips (idle + facial + body) without producing additive overflow artifacts where combined weights exceed mesh deformation limits.

- [ ] 462. Audit whether the SPARK real-time tracking output (expression, pose, eyelids) is directly usable as ARKit blendshape input for the viewport, or whether a conversion step is needed that adds latency to the live tracking path.

- [ ] 463. Determine whether the animation export format supports animation layers (body layer + face layer + secondary motion), because layered animation is the standard approach in game engines and an export without layers forces re-authoring.

- [ ] 464. Inspect whether the viseme mapping includes silence handling (viseme weight = 0 when no speech is detected), because constant low-level mouth movement during silence looks like the avatar is mumbling.

- [ ] 465. Verify that the total blendshape memory cost (52 targets × 5023 vertices × 3 components × 4 bytes = ~3.1MB) is acceptable for mobile browsers, and whether a reduced blendshape set (e.g., 20 most important targets) is available for memory-constrained devices.

---

## 14. EXPORT PACKAGING AND PORTABILITY (466–500)

- [ ] 466. Inspect whether the export pipeline produces a self-contained GLB file that can be loaded in any glTF 2.0 compliant viewer (Three.js, Babylon.js, Unity glTFast, Blender, Unreal) without requiring Morphaze-specific runtime code, because a proprietary format would lock users into the Morphaze ecosystem.

- [ ] 467. Verify that the GLB export includes the `KHR_draco_mesh_compression` extension and that the Draco-compressed mesh decompresses to the exact same geometry as the uncompressed original, because lossy Draco at aggressive quantization could degrade fine facial features.

- [ ] 468. Audit whether the GLB export includes the `KHR_texture_basisu` extension for compressed textures, reducing file size by ~60% without visible quality loss at the avatar's typical viewing distance.

- [ ] 469. Determine whether the export metadata (polycount, morph targets, animation clips, file size) is computed from the actual exported file and not from estimates, because inaccurate metadata would mislead users about what they are downloading.

- [ ] 470. Inspect whether the VRM 1.0 export path produces a file compliant with the VRM specification including humanoid bone mapping, expression presets (18 VRM expressions), and meta information, because VRM non-compliance would prevent use in VTubing applications.

- [ ] 471. Verify that the FBX export path handles the Y-up to Z-up coordinate conversion correctly (glTF uses Y-up, FBX for Unreal uses Z-up), because incorrect axis conversion produces avatars that are lying on their backs in Unreal and Unity.

- [ ] 472. Audit whether the export preserves FLAME parameter metadata in the GLB extras field, enabling downstream tools to reconstruct or modify the avatar's parametric representation, because losing parametric data makes the export a dead-end that cannot be further refined.

- [ ] 473. Determine whether the export pipeline strips biometric data (identity embedding, ArcFace vector) from the GLB file, because including biometric data in the exported file would enable reverse-engineering the user's face from the downloaded avatar.

- [ ] 474. Inspect whether the export file size is within budget (standard: <5MB, MetaHuman-ready: <15MB) after compression, because oversized exports would be slow to download and may exceed file size limits in downstream platforms.

- [ ] 475. Verify that the export includes a thumbnail preview image embedded in the GLB or as a sidecar file, because a preview image enables file browsers and asset managers to display the avatar without loading the full 3D model.

- [ ] 476. Audit whether the skeleton naming in the export follows a documented convention (Mixamo, Unity Humanoid, or a custom mapping), and whether a bone-name mapping document is included, because unnamed or non-standard bones prevent animation retargeting.

- [ ] 477. Determine whether the export handles the case where the user has not yet applied finishing (raw reconstruction without premium materials) by either refusing to export or applying default finishing, because exporting a raw reconstruction with placeholder materials would produce a poor representation.

- [ ] 478. Inspect whether the export pipeline runs entirely in-browser (using glTF-Transform or Three.js GLTFExporter) or requires server participation, because server-side export would add latency and server cost to every download.

- [ ] 479. Verify that the exported avatar imports correctly into Blender 4.2+ without manual fixes (correct orientation, materials assigned, blendshapes accessible), because Blender is the primary DCC tool for many users and import failure would break the interoperability promise.

- [ ] 480. Audit whether the exported avatar imports correctly into Unity 2022+ with the humanoid rig auto-detected and animation clips playable, because Unity is a primary target platform for avatar deployment.

- [ ] 481. Determine whether the export includes a material descriptor (JSON or glTF extras) that maps Morphaze material properties to standard PBR parameters, enabling downstream tools to recreate the intended appearance.

- [ ] 482. Inspect whether the export preserves UV seam positions identically to the FLAME canonical UV layout, because UV layout changes would break any downstream tool that relies on the FLAME UV convention for texture painting or modification.

- [ ] 483. Verify that the export's Draco compression settings are documented and configurable, because some downstream tools have difficulty with high-quantization Draco and users may need to adjust compression settings for compatibility.

- [ ] 484. Audit whether the export pipeline validates the output file by running it through the Khronos glTF-Validator, rejecting exports that contain errors, because shipping invalid glTF files would cause mysterious failures in downstream tools.

- [ ] 485. Determine whether the export includes sufficient information for a downstream Unreal import (bone hierarchy, morph target naming, material slots) without requiring the MetaHuman conform step, because users may want to use the avatar in Unreal without MetaHuman.

- [ ] 486. Inspect whether the export handles the free-tier watermark by embedding it as geometry rather than texture, because a texture watermark can be trivially removed while a geometric watermark requires mesh editing to remove.

- [ ] 487. Verify that the export supports incremental updates (re-exporting after editing without regenerating the entire avatar from scratch), because full regeneration on every export would create unnecessary processing time and server cost.

- [ ] 488. Audit whether the export format is versioned (via glTF extras or sidecar metadata), enabling downstream tools to detect and handle format changes between Morphaze releases.

- [ ] 489. Determine whether multiple export formats (GLB, FBX, VRM, USDZ) share a common intermediate representation, or whether each format has an independent export path, because independent paths would make it difficult to ensure consistent output across formats.

- [ ] 490. Inspect whether the export pipeline correctly handles the case where the avatar has equipped assets (hair, clothing) from the catalog, embedding the equipped assets in the export rather than referencing them by catalog ID.

- [ ] 491. Verify that the export's animation data (idle breathing, blendshape curves) uses standard glTF animation channels that are widely supported, rather than glTF extensions that may not be supported in all viewers.

- [ ] 492. Audit whether the export includes LOD variants (full-quality, medium, low) for different deployment targets, or whether users must manually create LODs, because providing LODs in the export adds significant value for game and VR developers.

- [ ] 493. Determine whether the encrypted export path (AES-256-GCM) produces a file that can be decrypted with a standard AES implementation in any language, or whether it uses a Morphaze-specific encryption format that requires the Morphaze SDK to decrypt.

- [ ] 494. Inspect whether the export pipeline handles concurrent exports (two users exporting simultaneously) without file corruption or resource contention, because a single-user-at-a-time limitation would be a scalability bottleneck.

- [ ] 495. Verify that the export pipeline is tested against a suite of downstream tools (Three.js, Babylon.js, Unity, Unreal, Blender, glTF-Viewer) with automated import validation, because untested interoperability is theoretical interoperability.

- [ ] 496. Audit whether the export metadata includes the Morphaze pipeline version that produced it, enabling diagnosis of quality issues ("this avatar was exported with pipeline v0.3.2 which had the UV seam bug").

- [ ] 497. Determine whether the export produces deterministic output (same avatar state always produces byte-identical export), because non-deterministic export prevents content-addressed caching and complicates regression testing.

- [ ] 498. Inspect whether the export pipeline handles large asset catalogs (100+ equipped hair/clothing items) without exceeding the GLB file size budget, by merging or LOD-reducing equipped assets.

- [ ] 499. Verify that the export includes a license metadata field documenting the terms under which the avatar can be used (FLAME CC-BY-4.0 attribution, user-generated content rights), because missing license metadata creates legal uncertainty for users who deploy the avatar commercially.

- [ ] 500. Audit whether the export pipeline's browser-side execution time stays under 5 seconds for a standard-quality avatar, because users expect export to be near-instantaneous and a long export time feels like a processing failure.

---

## 15. SCHEMA DESIGN AND CROSS-RUNTIME CONTRACTS (501–535)

- [ ] 501. Inspect whether the Prisma schema `Avatar` model includes a field distinguishing browser-generated avatars from server-refined avatars, because without this distinction the system cannot track which avatars were produced at zero server cost and which consumed GPU resources.

- [ ] 502. Verify that the FLAME parameter storage format in the database (JSON columns) preserves full float32 precision through JSON serialization round-trips, because JSON number serialization may truncate to ~7 significant digits which could introduce shape drift on save/load cycles.

- [ ] 503. Audit whether the schema contract between browser and server (session creation, frame upload, reconstruction trigger) uses the same type definitions from `packages/sdk/src/types.ts`, or whether browser and server have diverged type definitions that could cause runtime mismatches.

- [ ] 504. Determine whether the identity package schema (mesh + textures + params + metadata) produced by `package-assembly.ts` uses engine-neutral formats (OBJ, PNG, JSON) that can be consumed by Blender, Unity, and Unreal without format-specific parsers.

- [ ] 505. Inspect whether the `PlatformConfig` returned by `/v1/config` includes explicit browser-only tier definitions, enabling clients to determine which quality tiers can be achieved without server participation.

- [ ] 506. Verify that the output tier schema (from `output_tiers.json`) includes a `requiresServerGPU: boolean` field that is accurate for each tier, because an inaccurate field would cause clients to make incorrect runtime placement decisions.

- [ ] 507. Audit whether the capture profile schema (from `capture_profiles.json`) separates browser-required models from server-required models in distinct arrays, enabling the client to pre-load only the models it needs.

- [ ] 508. Determine whether the avatar state schema supports incremental updates (patching individual parameters) rather than requiring full state replacement, because full replacement on every edit creates unnecessary data transfer and potential for lost concurrent edits.

- [ ] 509. Inspect whether the webhook event payload schemas are versioned and documented, enabling developers to build stable integrations that don't break when new fields are added.

- [ ] 510. Verify that the conform job input/output contract uses standard file formats and documented schemas, preventing tight coupling between the API server and the Unreal worker that would make the Unreal lane impossible to replace.

- [ ] 511. Audit whether the BillingEvent schema includes the pipeline identifier (P1-P6) and runtime tier (browser-only vs server), enabling accurate cost attribution per user flow, because without cost attribution the zero-cloud-GPU claim cannot be financially verified.

- [ ] 512. Determine whether the session schema tracks cumulative data transfer (models downloaded, frames uploaded) per session, enabling the team to monitor bandwidth costs and optimize the model delivery strategy.

- [ ] 513. Inspect whether the Avatar schema's `customization` JSON field has a documented structure (hair asset ID, color, body proportions), or whether it is an opaque blob that would break if the customization options change.

- [ ] 514. Verify that the CaptureFrame schema stores sufficient metadata (head pose, quality score, landmarks) to enable server-side re-processing without re-uploading the original image, because re-upload would consume bandwidth unnecessarily.

- [ ] 515. Audit whether the schema design prevents the Unreal conform output from overwriting the browser-generated avatar, instead storing it as a separate asset linked to the same avatar record, because overwriting would destroy the browser-generated version that the user may prefer.

- [ ] 516. Determine whether the schema includes a `runtimeOrigin` field on exported assets (browser, server, unreal) to enable quality analysis by origin, because without origin tracking it is impossible to compare quality across runtime paths.

- [ ] 517. Inspect whether the API response schemas include HATEOAS-style links to related resources (export URL, conform URL, delivery URL), reducing the number of endpoint URLs that clients must hardcode.

- [ ] 518. Verify that the webhook event schemas include enough context (avatar ID, pipeline, tier, quality score) for developers to build automated quality gates without making additional API calls.

- [ ] 519. Audit whether the database schema enforces referential integrity between Avatar, CaptureFrame, and AvatarExportJob, preventing orphaned records that would accumulate over time and waste storage.

- [ ] 520. Determine whether the schema supports multi-version avatars (keeping previous versions when the user re-edits), enabling version rollback, because destructive updates lose the user's previous work.

- [ ] 521. Inspect whether all JSON schema types used in API requests and responses are validated at runtime (via zod, joi, or ajv), or whether the server blindly trusts client-provided data, because unvalidated input is both a correctness and security risk.

- [ ] 522. Verify that the dynamic platform config schema is forward-compatible (new fields don't break old clients), because the config is consumed by SDKs that may not be updated simultaneously with the server.

- [ ] 523. Audit whether the FLAME parameter schema (236-dim DECA format) is documented with per-dimension semantics (what does shape[42] control?), enabling debugging and quality analysis at the parameter level.

- [ ] 524. Determine whether the schema includes a content-hash field on model files, enabling clients to detect when a model update has occurred and invalidate their local cache, because stale model caches produce incorrect inference.

- [ ] 525. Inspect whether the export schema includes downstream compatibility markers (Unity-compatible: yes, Unreal-compatible: yes, Blender-compatible: yes), enabling users to choose export settings appropriate for their target platform.

- [ ] 526. Verify that the API pagination contract (cursor-based) is consistent across all list endpoints (avatars, projects, export jobs), because inconsistent pagination forces clients to implement multiple pagination strategies.

- [ ] 527. Audit whether the error response schema includes machine-readable error codes (from `reason_codes.json`), human-readable messages, and debugging hints (correlationId, which parameter was invalid), because error responses are the primary developer experience during integration.

- [ ] 528. Determine whether the session creation schema allows specifying the target runtime tier upfront, enabling the server to pre-allocate appropriate resources, because late tier selection may require re-processing already completed steps.

- [ ] 529. Inspect whether the model manifest schema includes dependency information (model A requires model B's output as input), enabling the client to build a correct loading order without hardcoding pipeline knowledge.

- [ ] 530. Verify that the schema design would survive a migration from Supabase to a different PostgreSQL provider without Supabase-specific extensions, because provider lock-in in the schema would restrict future infrastructure choices.

- [ ] 531. Audit whether the webhook delivery schema includes retry metadata (attempt count, next retry time), enabling developers to monitor webhook health without polling a separate endpoint.

- [ ] 532. Determine whether the avatar state schema separates identity-locked parameters (shape) from user-editable parameters (expression, accessories, colors), making it clear which parameters the user can change without breaking identity.

- [ ] 533. Inspect whether the schema handles the browser-only avatar lifecycle (created locally, optionally persisted to server) without requiring server round-trips for purely local operations.

- [ ] 534. Verify that the Prisma schema includes appropriate indexes for the most common query patterns (avatars by org, exports by status, sessions by expiry), because missing indexes would cause slow queries at scale.

- [ ] 535. Audit whether the schema design is compatible with event sourcing (recording state changes as a sequence of events rather than mutable state), enabling future migration to an event-driven architecture if needed.

---

## 16. BACKEND CONTROL PLANE AND LIGHTWEIGHT CLOUD PLACEMENT (536–570)

- [ ] 536. Inspect whether the server performs any ML inference in the default user path, or whether ML inference is only triggered by explicit premium-tier requests, because server-side ML in the default path would mean every user incurs GPU cost and the zero-cloud-GPU claim is false.

- [ ] 537. Verify that the API server is stateless (no in-memory state beyond request scope), enabling horizontal scaling without sticky sessions, because stateful servers cannot scale elastically and would create single points of failure.

- [ ] 538. Audit whether the API server's compute footprint (CPU, memory) is proportional to the number of requests, not the number of active sessions, because session-proportional resource usage would make idle sessions expensive.

- [ ] 539. Determine whether the server's only role in the browser-first path is authentication, persistence, and asset metadata, with no compute-intensive operations, because any compute role would contradict the lightweight cloud placement strategy.

- [ ] 540. Inspect whether the database queries generated by Prisma are optimized (no N+1 queries, no full table scans), because inefficient queries would make the API server CPU-bound on database operations even without ML.

- [ ] 541. Verify that R2 presigned URL generation is the primary asset delivery mechanism (not streaming through the API server), because proxying assets through the API server would consume bandwidth and compute that should go directly to the CDN.

- [ ] 542. Audit whether the SSE streaming connection stays open for the minimum necessary time and is not kept alive indefinitely, because long-lived SSE connections consume server resources and limit the number of concurrent users per server instance.

- [ ] 543. Determine whether the WebSocket connection for live tracking has a maximum session duration and idle timeout, preventing resource exhaustion from abandoned connections.

- [ ] 544. Inspect whether the billing webhook from Stripe is handled asynchronously (enqueue and acknowledge immediately), or whether it performs synchronous operations that could cause webhook delivery timeouts if the database is slow.

- [ ] 545. Verify that the API server can handle 1000 concurrent connections with a single instance (primarily SSE + REST, no heavy compute), because this is the expected load profile for a lightweight control plane.

- [ ] 546. Audit whether the server logs include request duration, database query time, and external service call time, enabling identification of latency sources without adding profiling instrumentation.

- [ ] 547. Determine whether the API server exposes a `/metrics` endpoint compatible with Prometheus or similar monitoring systems, because without metrics the control plane is operationally invisible.

- [ ] 548. Inspect whether the server's memory usage stays constant under load (no memory leaks from SSE connections, job maps, or cached sessions), because memory leaks would require periodic restarts that disrupt active connections.

- [ ] 549. Verify that the API server gracefully handles database connection pool exhaustion by queuing requests rather than returning 500 errors, because pool exhaustion under load should degrade gracefully, not fail catastrophically.

- [ ] 550. Audit whether the server's CORS configuration restricts origins to registered project domains rather than allowing `*`, because permissive CORS enables unauthorized third-party sites to make API calls with users' credentials.

- [ ] 551. Determine whether the server implements request deduplication (idempotency keys) for billable operations, preventing double-charging when clients retry failed requests.

- [ ] 552. Inspect whether the server's rate limiting accounts for the browser-first pattern (many cheap API calls for session/config/assets, few expensive calls for reconstruction), by applying different limits to lightweight vs heavyweight endpoints.

- [ ] 553. Verify that the server's job submission endpoint returns immediately (202 Accepted) rather than blocking until the job completes, because synchronous job execution would make the server CPU-bound and unable to serve concurrent requests.

- [ ] 554. Audit whether the server's error handling distinguishes between client errors (4xx, don't retry) and server errors (5xx, retry later), because incorrect error classification causes clients to either retry hopeless requests or give up on recoverable failures.

- [ ] 555. Determine whether the server's total AWS/GCP/Vercel cost per API request (amortized compute + bandwidth + database) stays below $0.001, because if the per-request cost exceeds this threshold then the free tier becomes unprofitable at scale.

- [ ] 556. Inspect whether the server's Next.js API routes are configured as Edge Functions or Serverless Functions, and whether this choice aligns with the request characteristics (short-lived REST → Edge, long-lived SSE → Serverless/container).

- [ ] 557. Verify that the server does not store uploaded frame images permanently (only during the reconstruction session), because permanent image storage would increase storage costs linearly with user count and create a biometric data liability.

- [ ] 558. Audit whether the server's health check endpoint accurately reflects the server's ability to serve requests, including database connectivity, because a health check that always returns 200 would prevent the load balancer from detecting unhealthy instances.

- [ ] 559. Determine whether the server's logging volume is manageable at production scale (not logging full request bodies, binary data, or per-frame SPARK data), because excessive logging creates storage costs and makes log search impractical.

- [ ] 560. Inspect whether the server's dependency on Supabase is isolated behind an abstraction layer, enabling migration to a different auth/database provider if Supabase pricing or features change.

- [ ] 561. Verify that the server handles concurrent requests from the same user (multiple browser tabs, multiple devices) without corrupting shared state (avatar records, quota counts).

- [ ] 562. Audit whether the server's Stripe integration uses webhooks for payment confirmation rather than polling, because polling Stripe would add unnecessary API call volume and latency.

- [ ] 563. Determine whether the server implements circuit breakers for external service calls (Mistral AI, Stripe, R2), preventing cascading failures when a dependency is down.

- [ ] 564. Inspect whether the server's response compression (gzip/brotli) is enabled for JSON responses, reducing bandwidth for API calls that return large payloads (avatar state, platform config).

- [ ] 565. Verify that the server does not perform any image processing (resize, crop, format conversion) in the API route handler, because image processing is CPU-intensive and should be done in-browser or in a dedicated worker.

- [ ] 566. Audit whether the server's database connection string uses connection pooling (PgBouncer or Prisma pool), because direct connections to PostgreSQL have high overhead per connection and would limit concurrent request capacity.

- [ ] 567. Determine whether the server's deployment unit (container or serverless function) includes only the server code and not the entire monorepo, because bundling unnecessary packages would inflate deployment size and cold start time.

- [ ] 568. Inspect whether the server's environment variables are validated at startup (not just when first used), failing fast if required configuration is missing rather than crashing on the first request that needs it.

- [ ] 569. Verify that the server's request timeout (60s default) is appropriate for each endpoint type (5s for GET, 30s for upload, 60s for reconstruction trigger), because a uniform timeout either allows slow endpoints to hang or prematurely kills fast endpoints.

- [ ] 570. Audit whether the server can be deployed to multiple cloud providers (AWS, GCP, Azure) without provider-specific code, because provider lock-in would reduce negotiating leverage and limit disaster recovery options.

---

## 17. R2 / ASSET / MODEL DISTRIBUTION STRATEGY (571–600)

- [ ] 571. Inspect whether ONNX model files on R2 are served with `Cache-Control: public, max-age=31536000, immutable` headers, enabling browsers to cache models indefinitely and avoid re-downloading on every session, because repeated 200MB downloads would make the product unusable.

- [ ] 572. Verify that model file URLs include a version hash (e.g., `deca_mbv2_v1.3.2_sha256abcd.onnx`), enabling cache busting on model updates without invalidating all cached models.

- [ ] 573. Audit whether the R2 bucket serving models is in a region close to the majority of users, or whether a single US-region bucket serves all traffic, because cross-continent model downloads from Asia/Europe would take 2-3× longer.

- [ ] 574. Determine whether Cloudflare CDN is configured in front of R2 for model delivery, with appropriate cache settings, because without CDN the R2 origin would handle all requests directly and could become a bottleneck.

- [ ] 575. Inspect whether the model manifest file (`releases/current.json`) is atomically updated on model deployment, or whether there is a window where the manifest references non-existent model files, causing download failures.

- [ ] 576. Verify that the FLAME binary data files (~11MB total) are served with correct Content-Type headers and no CORS issues, because incorrect headers would cause browser fetch failures that prevent FLAME computation.

- [ ] 577. Audit whether the R2 bucket has a lifecycle policy that deletes old model versions after a retention period, preventing storage cost from growing indefinitely as model versions accumulate.

- [ ] 578. Determine whether avatar GLB files on R2 are served from a different URL prefix than model files, enabling different cache policies (models: immutable, avatars: private with 1-hour expiry).

- [ ] 579. Inspect whether the total R2 egress cost for a typical user session (model downloads + FLAME data + avatar delivery) is calculated and budgeted, because R2's zero-egress pricing may change and unbounded egress could become a cost surprise.

- [ ] 580. Verify that the model distribution strategy supports differential updates (downloading only changed models when a new version is released), rather than requiring a full re-download of all models.

- [ ] 581. Audit whether the Service Worker caching strategy for models uses a cache-first approach with background update, enabling instant model loading from cache while checking for updates asynchronously.

- [ ] 582. Determine whether the model bundle per capture profile (tar.gz) is actually used in production, or whether models are loaded individually, because individual loading enables progressive loading but bundle loading enables atomic version consistency.

- [ ] 583. Inspect whether R2 access logging is enabled for the model bucket, enabling analysis of download patterns, cache hit rates, and geographic distribution of model requests.

- [ ] 584. Verify that the `vercel.json` rewrite from `/models/*` to R2 does not add processing overhead per request, or whether a direct Cloudflare URL would be more efficient for model delivery.

- [ ] 585. Audit whether the model files are served with `Accept-Ranges` support for resumable downloads, because interrupted downloads of 100MB+ files would force users to restart from scratch without range request support.

- [ ] 586. Determine whether the R2 bucket permissions are correctly configured (models: public read, avatars: presigned URL only, no public listing), because overly permissive access would expose user avatars.

- [ ] 587. Inspect whether the model loading UI provides accurate download progress (bytes received / total bytes), because a progress bar on a 200MB download significantly improves perceived performance.

- [ ] 588. Verify that the model distribution works behind corporate firewalls and proxies that may block WebSocket or large file downloads, by supporting HTTP/1.1 range requests and avoiding WebSocket-only model delivery.

- [ ] 589. Audit whether the FLAME binary data is compressed (gzip/brotli) during transfer, reducing the 11MB transfer to approximately 4-5MB, because uncompressed binary transfer wastes bandwidth.

- [ ] 590. Determine whether the R2 bucket supports CORS preflight caching (`Access-Control-Max-Age: 86400`), reducing the number of OPTIONS requests that precede actual model downloads.

- [ ] 591. Inspect whether model file integrity is verified after download (SHA-256 hash check against manifest), because corrupted downloads would produce incorrect inference without any visible error.

- [ ] 592. Verify that the avatar thumbnail images on R2 are optimized (WebP format, ≤50KB), because thumbnails are loaded for gallery views and large thumbnails would make the gallery slow.

- [ ] 593. Audit whether the asset delivery for encrypted avatars (presigned URL + decryption key) is resistant to URL sharing (the presigned URL works without the key, but the downloaded file is useless without decryption).

- [ ] 594. Determine whether the R2 storage cost for model hosting is a fixed cost (N models × average size) regardless of user count, confirming that model hosting does not scale with users and therefore supports the zero-marginal-cost strategy.

- [ ] 595. Inspect whether the model files are chunked for parallel download (multiple range requests for different segments), enabling faster initial load on high-bandwidth connections.

- [ ] 596. Verify that old avatar assets are cleaned up per retention policy (R2 lifecycle rules), preventing storage costs from growing unboundedly as users create and abandon avatars.

- [ ] 597. Audit whether the total R2 storage cost (models + FLAME data + avatar assets) is calculated and within budget, because storage costs at scale could become significant if not monitored.

- [ ] 598. Determine whether the model distribution supports an offline bundle (downloadable .zip with all models) for enterprise users with restricted internet access, because some enterprise environments prohibit runtime model downloads.

- [ ] 599. Inspect whether the Cloudflare CDN cache hit ratio for model files is monitored, because a low cache hit ratio would mean most requests go to R2 origin, increasing latency and potentially cost.

- [ ] 600. Verify that the model delivery path includes no Vercel Function or API server computation, ensuring that model delivery is pure static file serving with zero compute cost per request.

---

## 18. JOBS, ASYNC ORCHESTRATION, AND PREMIUM LANE ISOLATION (601–635)

- [ ] 601. Inspect whether jobs submitted for server-side ML inference (premium tier) are placed in a separate queue from lightweight API operations, preventing long-running inference from blocking fast requests.

- [ ] 602. Verify that the browser-only avatar creation path does NOT create a job record in the server's queue system, because job creation for browser-only users would create unnecessary server load and contradict the zero-server-cost claim.

- [ ] 603. Audit whether the MetaHuman conform queue is physically isolated from the ML inference queue, preventing a backlog of conform jobs from delaying inference jobs, because conform jobs take minutes while inference jobs take seconds.

- [ ] 604. Determine whether queue priority respects plan tier (Enterprise jobs processed before Pro before Free), and whether priority inversion is possible (a flood of Free jobs blocking Enterprise jobs).

- [ ] 605. Inspect whether the job orchestration system uses polling or event-driven notification for completion, because polling creates unnecessary database queries while event-driven notification is more efficient.

- [ ] 606. Verify that job timeout is enforced at the queue level (not just in the worker process), because a worker that hangs indefinitely without reporting timeout would block the queue slot.

- [ ] 607. Audit whether failed jobs are retried with exponential backoff and a maximum retry count, and whether the retry count is appropriate for each job type (ML: 2 retries, conform: 3 retries, Deep Stack: 2 retries).

- [ ] 608. Determine whether the job system preserves the correlation between the original API request and the eventual job completion notification, enabling end-to-end latency measurement.

- [ ] 609. Inspect whether the job system handles worker crash recovery (reassigning crashed jobs to other workers), or whether a crashed worker causes jobs to be permanently lost.

- [ ] 610. Verify that the SSE connection for job progress survives API server restarts (via job state in Redis, not in-memory), because in-memory job state loss on restart would leave clients connected to a stale SSE stream with no updates.

- [ ] 611. Audit whether the job system implements dead letter queues for permanently failed jobs, enabling post-mortem analysis of failure patterns.

- [ ] 612. Determine whether the job orchestration correctly handles the multi-stage pipeline (fusion → QA → Deep Stack → conform) by tracking per-stage status rather than a single job-level status.

- [ ] 613. Inspect whether the job system provides queue depth metrics (pending, active, completed, failed per queue), enabling capacity planning and alerting on queue backlog.

- [ ] 614. Verify that the premium lane (server ML + conform) can be completely disabled without affecting the browser-only lane, confirming that the premium lane is truly optional and not structurally coupled to the default path.

- [ ] 615. Audit whether the job cancellation mechanism works correctly (cancel a pending or active job, free the queue slot, notify the client), because incomplete cancellation would waste resources on work the user no longer wants.

- [ ] 616. Determine whether the job system supports priority bumping (moving a job higher in the queue after upgrade), enabling a user who upgrades mid-session to get faster processing immediately.

- [ ] 617. Inspect whether the job system's concurrency limits are per-organization (preventing one org from monopolizing all workers), because without per-org limits a single heavy user could degrade service for everyone.

- [ ] 618. Verify that the job result storage (completed GLB URL, quality metrics) is in the database and not in the queue system, because queue systems typically purge completed jobs and losing results would force re-processing.

- [ ] 619. Audit whether the async job system adds minimal latency to the browser-first path (session creation, frame upload should not go through the queue), because routing lightweight operations through the queue adds unnecessary overhead.

- [ ] 620. Determine whether the system can operate with zero queue workers running (all queues empty, no jobs processing) without errors, confirming that the queue system is truly optional infrastructure that can be scaled to zero.

- [ ] 621. Inspect whether the job billing occurs at completion (not submission), ensuring that failed or cancelled jobs are not charged, because charging for failed work would erode user trust.

- [ ] 622. Verify that the job orchestration handles the P3 Path B flow (generate candidates → wait for user selection → continue processing) correctly, pausing the pipeline without consuming queue resources during the user wait.

- [ ] 623. Audit whether the queue worker auto-scaling rules are based on queue depth rather than timer, because timer-based scaling would either waste resources during idle periods or under-provision during demand spikes.

- [ ] 624. Determine whether the job system includes a circuit breaker that stops accepting new premium-lane jobs when all workers are down, rather than queuing jobs indefinitely, because unbounded queuing during outage would create a thundering herd on recovery.

- [ ] 625. Inspect whether the job progress events include enough detail (current stage, percentage, estimated time remaining) for the client to display meaningful progress, because vague "processing..." messages degrade user experience.

- [ ] 626. Verify that the job system's Redis dependency is fault-tolerant (Sentinel or Cluster), because a single-instance Redis failure would halt all job processing and affect every premium-lane user.

- [ ] 627. Audit whether the job system handles back-pressure (rejecting new jobs when queues are full) rather than allowing unbounded queue growth that would consume all Redis memory.

- [ ] 628. Determine whether the premium lane's cost-per-job is tracked and attributed to the correct organization, enabling accurate usage-based billing and cost optimization.

- [ ] 629. Inspect whether the job system logs are correlated with the original API request via correlationId, enabling full traceability from user action to job completion.

- [ ] 630. Verify that the job system can be tested locally without cloud infrastructure (using Docker Redis and mock workers), because a system that can only be tested in production is inherently fragile.

- [ ] 631. Audit whether the SSE event stream includes a final event (complete, failed, or cancelled) that explicitly terminates the stream, because an SSE connection that never closes would leak server resources.

- [ ] 632. Determine whether the job system supports dry-run mode (process without billing or producing output) for testing and QA, because testing the premium lane should not consume real resources.

- [ ] 633. Inspect whether the job system's total throughput (jobs per hour) is sufficient for projected demand, accounting for peak hours and launch surge.

- [ ] 634. Verify that the premium lane's failure rate is monitored separately from the browser lane's failure rate, because a high premium lane failure rate would be masked if combined with the (presumably lower) browser lane failure rate.

- [ ] 635. Audit whether the job system handles time zone and daylight saving transitions correctly for quota period boundaries (monthly reset), because incorrect period calculation would cause billing errors on reset days.

---

## 19. COST ARCHITECTURE AND HIDDEN GPU-COST LEAK DETECTION (636–665)

- [ ] 636. Inspect whether the `standard` output tier (the most common user path) can be fully processed in-browser without any server-side ML inference, by tracing the code path and confirming no server endpoint is called, because any server ML in the standard path would make per-user cost non-zero.

- [ ] 637. Verify that Vercel Functions used by the Next.js app are Edge Functions (not Serverless Functions), because Serverless Functions have 250ms cold start and per-invocation cost while Edge Functions are cheaper and faster for lightweight API calls.

- [ ] 638. Audit the total monthly infrastructure cost for serving 10,000 monthly active users with 90% browser-only usage and 10% premium-lane usage, verifying that the cost is sustainable on the free tier's revenue model.

- [ ] 639. Determine whether the FLAME data proxy (`/api/flame/[...path]`) is a pure static rewrite to R2 or whether it invokes a Vercel Function that adds per-request compute cost, because a Vercel Function that merely proxies to R2 would waste $0.000125 per invocation unnecessarily.

- [ ] 640. Inspect whether any image processing (resize, crop, format conversion) happens server-side for the default user flow, because image processing consumes CPU and would create a per-user server cost that scales with usage.

- [ ] 641. Verify that the WebSocket connection for live camera tracking (P2) does not incur per-message billing on the hosting platform, because 30 messages/second at 280 bytes each would accumulate significant message-count-based charges on some platforms.

- [ ] 642. Audit whether the SSE connection for job progress keeps the server-side connection open for the minimum time (closing immediately after the final event), because long-lived connections on serverless platforms incur duration-based charges.

- [ ] 643. Determine whether the R2 egress cost for model downloads is actually zero (Cloudflare R2 charges $0 for egress through Cloudflare), or whether the delivery path goes through Vercel's CDN which adds its own bandwidth charges.

- [ ] 644. Inspect whether the database query volume per browser-only session is minimal (≤5 queries: auth, session create, avatar create, state update, session close), because excessive database queries would increase Supabase usage and cost.

- [ ] 645. Verify that model files are not re-downloaded by the client on every page load, by checking that Cache API or IndexedDB persistence actually works, because repeated model downloads would inflate R2 bandwidth (even if egress is free, origin load matters).

- [ ] 646. Audit whether the API server's auto-scaling configuration includes a scale-to-zero option for non-peak hours, because always-on server instances during zero-traffic hours waste money.

- [ ] 647. Determine whether the premium-lane GPU instances use spot/preemptible pricing where possible, because on-demand GPU instances are 3-5× more expensive and most avatar processing jobs are retryable.

- [ ] 648. Inspect whether the MetaHuman conform worker scales to zero when there are no conform jobs in the queue, because an always-on A100 GPU costs ~$2/hour and idle time would dominate the cost profile.

- [ ] 649. Verify that the billing system correctly distinguishes between billable operations (avatar created = 1 unit) and free operations (session create, config fetch, model download), ensuring that infrastructure costs are only incurred by revenue-generating operations.

- [ ] 650. Audit whether the browser-side ONNX inference creates any server-side billing events (analytics, logging, monitoring) that have per-event cost, because even $0.00001 per inference event would compound across millions of browser-side inferences.

- [ ] 651. Determine whether the Supabase free tier limits (50,000 monthly active users, 500MB database, 1GB storage) are sufficient for the expected user base, or whether a paid plan is needed, because Supabase costs would be part of the "zero cloud GPU" cost model.

- [ ] 652. Inspect whether the Mistral QA calls (for premium lane) are metered and budgeted, because Mistral API calls have per-token costs that could become significant at scale if prompts are verbose.

- [ ] 653. Verify that the total cloud cost per free-tier avatar creation (session + auth + storage + analytics) stays below $0.01, because the free tier generates no revenue and cost must approach zero.

- [ ] 654. Audit whether the cloud cost per premium-tier avatar (server ML + Deep Stack + storage) stays below $0.50, which at $0.15/overage charge provides a viable margin, because a cost exceeding the charge would make the premium tier unprofitable.

- [ ] 655. Determine whether bandwidth monitoring is in place to detect cost anomalies (sudden spikes from bot traffic, model scraping, or DDoS), because undetected bandwidth spikes could cause unexpected cloud bills.

- [ ] 656. Inspect whether the avatar storage cost (R2: $0.015/GB/month) is manageable for the expected retention periods (free: 7 days, pro: 30 days, enterprise: 365 days), because enterprise avatars stored for a year accumulate meaningful storage cost.

- [ ] 657. Verify that the browser-first architecture actually results in lower per-user cloud cost compared to a server-first architecture, by computing the cost difference for 10,000 users, because if the cost difference is negligible then the architectural complexity is not justified.

- [ ] 658. Audit whether any development or staging environment incurs production-equivalent costs (e.g., GPU instances running in staging 24/7), because non-production environments often become hidden cost centers.

- [ ] 659. Determine whether the system can operate profitably at 100,000 free-tier users with 5% conversion to paid, by calculating total infrastructure cost versus total revenue, because the cost model must support a freemium funnel.

- [ ] 660. Inspect whether any third-party SaaS tool used in the pipeline (Sentry, Segment, PostHog) has per-event pricing that would scale with user count, because per-event analytics charges can become the dominant cost at scale.

- [ ] 661. Verify that the GPU workers shut down cleanly after each job and do not leave orphaned GPU processes that continue consuming resources, because leaked GPU processes are the most common cause of unexpected GPU cloud bills.

- [ ] 662. Audit whether the cost of the Blender worker (Docker container with Blender headless) is lower than a GPU-accelerated alternative, because Blender can run on CPU-only instances for basic mesh operations, avoiding GPU cost entirely for the Deep Stack lane.

- [ ] 663. Determine whether the total monthly cost of R2 storage for model files is calculated and budgeted, because model files are relatively static but must be stored in perpetuity.

- [ ] 664. Inspect whether the database backup cost (Supabase or managed PostgreSQL) is included in the cost model, because backups are often overlooked but are a recurring expense.

- [ ] 665. Verify that the cost model accounts for the Cloudflare Workers or R2 Class A/B operation charges (if any), because while R2 egress is free, some R2 operations carry per-request charges that could accumulate.

---

## 20. OPTIONAL UNREAL LANE ARCHITECTURE (666–700)

- [ ] 666. Inspect whether the Unreal conform worker can be completely removed from the deployment without affecting any non-conform functionality, confirming true optional-lane isolation, because if removing Unreal breaks anything else then it is not truly optional.

- [ ] 667. Verify that the API server does not import, reference, or depend on any Unreal-specific code or type definitions, because even a type import creates a dependency that must be maintained even when Unreal is not deployed.

- [ ] 668. Audit whether the conform job submission validates that the requesting organization has the MetaHuman entitlement before queuing, preventing unauthorized conform jobs from consuming expensive GPU resources.

- [ ] 669. Determine whether the Unreal worker communicates with the API server only via the job queue (Redis/BullMQ) and R2 (artifact upload), with no direct API calls or database access, because direct access would create tight coupling that prevents independent scaling and deployment.

- [ ] 670. Inspect whether the Unreal worker Docker image is built and tested independently from the main application, with its own CI/CD pipeline, because a shared build pipeline would mean Unreal changes trigger unnecessary rebuilds of the main application.

- [ ] 671. Verify that the conform output (MetaHuman-rigged GLB) is stored as a new asset linked to the original avatar, not replacing the browser-generated asset, because replacement would destroy the browser-generated version.

- [ ] 672. Audit whether the UE5 licensing terms permit headless execution in a SaaS context, because Epic's EULA may restrict cloud-based headless UE5 usage and violating license terms would create legal risk.

- [ ] 673. Determine whether the Unreal lane's failure (worker crash, GPU OOM, UE5 bug) is isolated from the API server and does not cascade into the browser-only experience, because a conform worker failure should not take down the main product.

- [ ] 674. Inspect whether the conform quality validation (pre/post-conform identity comparison) runs outside the UE5 process, in the API server or a lightweight worker, because running validation inside UE5 would tie the validation to the UE5 runtime and prevent it from running when UE5 is not deployed.

- [ ] 675. Verify that the Unreal lane adds latency only to users who explicitly request it (via the conform API or Enterprise plan), and that no implicit routing sends users to Unreal, because implicit Unreal routing would violate the browser-first strategy.

- [ ] 676. Audit whether the MetaHuman template library is stored on R2 and downloaded by the Unreal worker on demand, rather than being baked into the Docker image, because baked templates would make the Docker image enormous (10+ GB per template).

- [ ] 677. Determine whether the Unreal worker supports multiple UE5 versions (5.4, 5.5) via configurable project selection, or whether it is locked to a single version, because UE5 version lock-in would prevent taking advantage of improvements in newer versions.

- [ ] 678. Inspect whether the Unreal lane produces a detailed quality report (identity similarity, landmark drift, mesh fit) that is returned to the client, enabling users to make an informed accept/reject decision.

- [ ] 679. Verify that the Unreal lane's cost (GPU time, storage, bandwidth) is tracked and attributed to the requesting organization's billing account, because unattributed premium lane cost would be subsidized by non-premium users.

- [ ] 680. Audit whether the Unreal lane has a maximum queue depth limit to prevent cost runaway, because unbounded queuing of expensive GPU jobs during high demand would create an unexpectedly large cloud bill.

- [ ] 681. Determine whether the system degrades gracefully when the Unreal lane is unavailable (worker down, queue full) by informing users of the estimated wait time rather than silently queueing indefinitely.

- [ ] 682. Inspect whether the Unreal worker's GPU utilization is monitored, enabling detection of underutilized instances that should be scaled down to save cost.

- [ ] 683. Verify that the Unreal lane's SLA (e.g., 95th percentile completion < 5 minutes) is defined and monitored, because without an SLA there is no target for capacity planning or performance optimization.

- [ ] 684. Audit whether the Unreal lane supports a dry-run mode that validates the input package without running the full conform, enabling pre-flight checks that catch errors before consuming expensive GPU time.

- [ ] 685. Determine whether the optional Unreal lane is documented as optional in all user-facing documentation, SDK guides, and marketing materials, because any documentation that presents Unreal as a required step would misrepresent the product architecture.

- [ ] 686. Inspect whether the Unreal worker can be deployed on a different cloud provider than the API server, because provider-specific dependencies would limit deployment flexibility and disaster recovery options.

- [ ] 687. Verify that the Unreal lane handles the case where the user modifies the avatar after conform (editing in the browser) without requiring re-conform, because re-conform on every edit would be prohibitively expensive and slow.

- [ ] 688. Audit whether the Unreal lane's input validation rejects malformed packages before spinning up a GPU instance, because validation failure on a running GPU instance wastes expensive compute time.

- [ ] 689. Determine whether the Unreal lane produces output compatible with the Three.js browser viewport (GLB with standard materials), or whether conformed output requires Unreal to render, because Unreal-dependent rendering would violate the browser-first strategy.

- [ ] 690. Inspect whether the Unreal worker handles concurrent GPU jobs correctly (one per GPU, queued overflow), or whether multiple jobs on the same GPU cause resource contention and crashes.

- [ ] 691. Verify that the Unreal worker's environment (NVIDIA drivers, CUDA version, UE5 version) is pinned and reproducible, because environment drift would cause inconsistent conform results.

- [ ] 692. Audit whether the Unreal lane is tested with end-to-end integration tests (input package → conform → output validation), or whether testing relies solely on unit tests, because integration testing is essential for a complex multi-tool pipeline.

- [ ] 693. Determine whether the Live Link Face integration is architecturally separate from the MetaHuman conform (different queue, different worker), because Live Link is a real-time feature that cannot tolerate the queue latency of batch conform.

- [ ] 694. Inspect whether the Unreal lane supports partial conform (only topology transfer, skip texture rebake) for faster turnaround when the user only needs the rig, because unnecessary stages waste time and cost.

- [ ] 695. Verify that the Unreal lane's output includes enough metadata for the browser to display a before/after comparison (original browser render vs conformed render), enabling users to evaluate the value of conform.

- [ ] 696. Audit whether the conform output's skeleton naming is compatible with animation clips produced by the browser pipeline (Mixamo conventions), or whether name differences prevent sharing animation between browser and conform paths.

- [ ] 697. Determine whether the system tracks the percentage of users who use the optional Unreal lane, to verify that it is truly optional in practice and not a de facto requirement for acceptable quality.

- [ ] 698. Inspect whether the Unreal lane can be replaced with an alternative conform system (e.g., a custom Blender script, a third-party mesh transfer tool) without changing the API contract, because replaceability reduces vendor lock-in risk.

- [ ] 699. Verify that the Unreal lane produces GLB output that passes the same validation suite as the browser-generated GLB, ensuring consistent output quality regardless of generation path.

- [ ] 700. Audit whether the optional Unreal lane's existence creates a perverse incentive to make the browser path worse (to drive users toward the premium tier), by verifying that browser quality improvements are prioritized in the roadmap independently of the premium lane.

---

## 21. METAHUMAN COMPATIBILITY VERSUS OFFICIAL METAHUMAN DEPENDENCE (701–730)

- [ ] 701. Inspect whether the product claims to produce "MetaHuman avatars" or "MetaHuman-grade quality," because the former implies official Epic compatibility (which requires UE5) while the latter describes a quality standard achievable in-browser, and conflating the two would be an overclaim.

- [ ] 702. Verify that the browser-produced avatar mesh topology (FLAME 5023 vertices, 9976 triangles) is documented as distinct from MetaHuman topology (~28K vertices, quad mesh), preventing users from expecting MetaHuman topology from the browser path.

- [ ] 703. Audit whether the FLAME-to-MetaHuman topology transfer is documented as a lossy conversion (identity may drift during transfer), setting correct expectations about conform quality rather than promising perfect fidelity.

- [ ] 704. Determine whether the browser finishing pipeline achieves visual parity with MetaHuman renders for the specific areas that users scrutinize most (eyes, skin, hairline), or whether the quality gap is concentrated in these areas.

- [ ] 705. Inspect whether any code path automatically triggers MetaHuman conform for "standard" tier users, or whether conform is only triggered by explicit user action or Enterprise plan, because automatic conform would make UE5 part of the default path.

- [ ] 706. Verify that the product documentation clearly states that MetaHuman conform is optional and adds processing time, rather than presenting it as a seamless instant upgrade, because setting incorrect timing expectations would frustrate users.

- [ ] 707. Audit whether the FLAME mesh exported from the browser can be manually imported into Unreal Engine and used without the Morphaze conform service, because if users can perform their own conform the Morphaze service is not a lock-in.

- [ ] 708. Determine whether the blendshape naming convention used in the browser export (ARKit 52) is directly compatible with MetaHuman facial animation, or whether name mapping is required, because incompatible naming would require re-mapping in Unreal.

- [ ] 709. Inspect whether the bone hierarchy in the browser-generated skeleton is compatible with UE5's Humanoid rig definition, enabling animation retargeting in UE5 without manual bone remapping.

- [ ] 710. Verify that the UV layout of the browser-generated texture is documented and compatible with common MetaHuman texture tools, enabling users to modify textures in Substance Painter or similar tools.

- [ ] 711. Audit whether the product roadmap includes a path to achieve MetaHuman-equivalent visual quality entirely in-browser (without conform), and what specific technical gaps must be closed (topology density, groom system, material complexity).

- [ ] 712. Determine whether the FLAME PCA basis can represent the same range of face shapes as MetaHuman's shape control system, or whether FLAME has a narrower representational range that would produce less diverse avatars.

- [ ] 713. Inspect whether the system handles the case where MetaHuman conform produces lower quality than the browser output (possible for unusual face shapes), by offering the user a choice between browser and conformed versions.

- [ ] 714. Verify that the MetaHuman template selection algorithm (nearest shape centroid) produces reasonable template matches for diverse face shapes, or whether it always selects a narrow-face or wide-face template for edge cases.

- [ ] 715. Audit whether the post-conform identity drift check (ArcFace comparison) uses a threshold that catches significant identity changes while allowing minor topology-transfer-related differences, because too strict a threshold would reject most conforms.

- [ ] 716. Determine whether the system provides a quality comparison metric that users can understand (e.g., "96% likeness after conform"), enabling informed decisions about whether the conform adds enough value to justify the processing time.

- [ ] 717. Inspect whether the MetaHuman template assets used for conform are licensed for redistribution, because if the templates cannot be included in exported avatars then the conform output is limited to Unreal-only use.

- [ ] 718. Verify that the browser-generated avatar's material parameters (roughness, metalness, SSS) map correctly to UE5's material system when imported, because material mismatch would make the avatar look different in Unreal than in the browser.

- [ ] 719. Audit whether the "MetaHuman-grade" quality claim is substantiated by blind comparison tests (users cannot distinguish browser output from MetaHuman output at typical viewing distance), because an unsubstantiated quality claim would be a marketing liability.

- [ ] 720. Determine whether the system supports a "MetaHuman-compatible export" mode that produces FLAME topology with MetaHuman-compatible naming, UV layout, and material properties, enabling manual conform in UE5 without the Morphaze premium service.

- [ ] 721. Inspect whether the groom (hair strand) system in the browser approximation is visually comparable to MetaHuman's Unreal groom system, or whether the quality gap in hair is the most visible difference between browser and MetaHuman output.

- [ ] 722. Verify that the browser-generated teeth and tongue geometry is of sufficient quality for close-up animation, or whether it is notably inferior to MetaHuman's detailed oral cavity, because mouth interior quality is critical for speech animation.

- [ ] 723. Audit whether the product positioning differentiates between "runs in browser at MetaHuman quality" and "produces output compatible with MetaHuman pipeline," because these are different value propositions with different technical requirements.

- [ ] 724. Determine whether the system handles Epic's expected deprecation of the MetaHuman Creator web app by positioning itself as the replacement browser-based creation tool, and whether the technical capabilities support this positioning.

- [ ] 725. Inspect whether the FLAME 2023 Open license (CC-BY-4.0) is compatible with all intended commercial use cases, including redistribution of FLAME-topology avatars to end users.

- [ ] 726. Verify that the system does not use any Epic proprietary assets (MetaHuman meshes, textures, blueprints) in the browser path, because Epic's proprietary assets cannot be redistributed outside Unreal Engine.

- [ ] 727. Audit whether the quality gap between browser and MetaHuman output is consistent across diverse demographics (skin tones, face shapes, hair types), or whether the gap is larger for some demographics, which would create an equity issue.

- [ ] 728. Determine whether the system includes a benchmark suite that measures visual quality against MetaHuman references using perceptual metrics (LPIPS, FID, SSIM), enabling objective quality tracking across releases.

- [ ] 729. Inspect whether the documentation correctly attributes FLAME (Max Planck Institute) and any MetaHuman-related technology (Epic Games) with appropriate licensing notices, because missing attribution would violate license terms.

- [ ] 730. Verify that the product does not imply endorsement by Epic Games or affiliation with MetaHuman, because unauthorized use of the MetaHuman brand would create legal risk.

---

## 22. UNREAL HANDOFF CONTRACTS AND TOPOLOGY CONSTRAINTS (731–760)

- [ ] 731. Inspect whether the identity package sent to the Unreal conform worker includes the 300-dim MICA shape (identity-preserving metric space) or only the 100-dim DECA shape (PCA space), because the MICA shape provides stronger identity preservation during topology transfer.

- [ ] 732. Verify that the FLAME mesh sent for conform has clean topology (manifold, no non-manifold edges, no degenerate faces), because dirty topology would cause the MetaHuman conform to fail or produce artifacts.

- [ ] 733. Audit whether the handoff contract includes per-vertex normals and tangents, or whether the Unreal worker must recompute them, because missing normals would cause incorrect shading during the conform texture rebake.

- [ ] 734. Determine whether the handoff includes the source photo(s) for texture rebake, or only the projected texture, because source photos enable higher-quality texture rebake at MetaHuman resolution than the already-projected texture.

- [ ] 735. Inspect whether the FLAME UV layout is compatible with MetaHuman's UV layout for the face region, or whether UV remapping is required, because UV remapping introduces interpolation artifacts that degrade texture quality.

- [ ] 736. Verify that the handoff includes the 52 ARKit blendshape geometry (morph target deltas), enabling the Unreal worker to transfer blendshapes to the MetaHuman rig rather than regenerating them from scratch.

- [ ] 737. Audit whether the handoff contract is versioned, enabling the Unreal worker to handle packages from different versions of the browser pipeline, because a non-versioned contract would break conform when the browser pipeline is updated.

- [ ] 738. Determine whether the topology transfer preserves vertex correspondence (FLAME vertex N maps to MetaHuman vertex M) through a documented mapping, enabling post-transfer editing that maps back to the original FLAME parameterization.

- [ ] 739. Inspect whether the handoff includes calibration data (camera intrinsics, image resolution) that the Unreal worker needs for accurate texture projection, because missing calibration data would force the worker to guess projection parameters.

- [ ] 740. Verify that the handoff includes the identity embedding (ArcFace 512-dim) for post-conform quality validation, because without the original embedding the Unreal worker cannot verify that identity was preserved during conform.

- [ ] 741. Audit whether the conform output preserves enough FLAME-compatible metadata to enable round-tripping (importing the conformed mesh back into the FLAME editor for further parametric editing), because irreversible conform would lock users out of parametric editing.

- [ ] 742. Determine whether the topology constraint (FLAME → MetaHuman quad mesh) handles edge cases (extreme face shapes, very large/small faces, asymmetric features) without producing mesh artifacts.

- [ ] 743. Inspect whether the handoff includes landmark annotations (68-point or 468-point) that the Unreal worker uses for landmark-guided topology transfer, because landmark-guided transfer produces more accurate results than purely geometric transfer.

- [ ] 744. Verify that the Unreal conform output includes the full MetaHuman blendshape set (not just the 52 ARKit shapes), because MetaHuman supports corrective and combination shapes that go beyond the base 52.

- [ ] 745. Audit whether the conform process preserves facial asymmetry (humans are naturally asymmetric), or whether it symmetrizes the face to match the symmetric MetaHuman template, because forced symmetry changes identity.

- [ ] 746. Determine whether the eye region transfer handles the cornea, sclera, iris, and pupil as separate meshes (as MetaHuman does), or whether it transfers a single eye mesh, because separate eye components are essential for realistic eye rendering in Unreal.

- [ ] 747. Inspect whether the handoff contract specifies the expected FLAME model version (2023 Open) and whether the Unreal worker validates version compatibility before processing, because version mismatch would produce incorrect conform results.

- [ ] 748. Verify that the displacement map (256×256) in the handoff is at sufficient resolution for the MetaHuman UV layout, or whether it needs to be upsampled, because low-resolution displacement applied to high-resolution MetaHuman geometry would look blurry.

- [ ] 749. Audit whether the handoff includes the raw FLAME parameters (shape, expression, pose) in addition to the baked mesh, enabling the Unreal worker to reconstruct the mesh with different settings if needed.

- [ ] 750. Determine whether the topology transfer handles the ear region correctly (ears are topologically complex and often poorly represented in parametric models), or whether ear geometry degrades during transfer.

- [ ] 751. Inspect whether the handoff contract specifies the coordinate system (FLAME Y-up, left-handed), enabling the Unreal worker to apply the correct axis conversion without guessing.

- [ ] 752. Verify that the handoff includes the mesh scale (1 unit = 1mm in FLAME metric space), because incorrect scale would produce a MetaHuman that is giant or microscopic.

- [ ] 753. Audit whether the conform handles the neck-to-body transition correctly, blending the face-specific conform with a generic body mesh, because a visible discontinuity at the neck would be a major quality failure.

- [ ] 754. Determine whether the handoff supports optional groom (hair strand) data from the browser pipeline, or whether the Unreal worker must generate hair from scratch, because generating hair from scratch without source data would produce generic results.

- [ ] 755. Inspect whether the conform preserves the user's expression choice (if the user set a custom expression in the editor), or whether conform resets to neutral, because resetting expression would discard the user's creative work.

- [ ] 756. Verify that the conform handles the case where the source FLAME mesh has self-intersections (which can occur with extreme shape parameters) by either fixing them before transfer or handling them gracefully during transfer.

- [ ] 757. Audit whether the handoff protocol supports streaming (progressive transfer of mesh + texture + blendshapes) or only atomic transfer (all-or-nothing), because streaming would enable the Unreal worker to start processing before the entire package is received.

- [ ] 758. Determine whether the conform output includes performance metadata (triangle count, draw call count, texture memory) for the target platform, enabling users to verify that the conformed avatar fits within their engine's performance budget.

- [ ] 759. Inspect whether the handoff includes validation checksums for all files, enabling the Unreal worker to detect corrupted transfers before starting expensive GPU processing.

- [ ] 760. Verify that the handoff contract documentation is maintained alongside the code (not in a separate document that could become outdated), ensuring that any contract changes are immediately visible to both the browser pipeline and Unreal worker developers.

---

## 23. BLENDER / MIXAMO / DCC INTEROPERABILITY (761–790)

- [ ] 761. Inspect whether the Blender Python scripts for mesh processing exist as real implementation or only as stub references in the Docker entrypoint, because stub scripts would mean the Deep Stack pipeline cannot actually produce processed meshes.

- [ ] 762. Verify that the Mixamo auto-rigger integration produces a humanoid skeleton with the correct bone hierarchy (Hips → Spine → Chest → Neck → Head + limbs), because an incorrect hierarchy would prevent animation retargeting in downstream engines.

- [ ] 763. Audit whether the Blender-to-GLB export preserves FLAME UV layout, vertex count, and face topology, or whether Blender remeshes the geometry during processing, because topology changes would break the connection to FLAME parameterization.

- [ ] 764. Determine whether the Mixamo skeleton bone naming follows a documented convention, and whether a bone-name mapping to Unity Humanoid and UE5 Humanoid is provided, because name mapping is essential for cross-engine animation sharing.

- [ ] 765. Inspect whether the Blender material setup translates correctly to glTF PBR (metallic-roughness workflow), or whether Blender-specific material nodes are used that would be lost in GLB export.

- [ ] 766. Verify that Blender's FBX export handles the Z-up to Y-up axis conversion correctly, because incorrect axis conversion is the most common Blender↔Unreal interoperability failure.

- [ ] 767. Audit whether animation clips from Mixamo library play correctly on the avatar's skeleton without bone-length mismatches, because FLAME-proportioned skeletons differ from Mixamo's reference skeleton.

- [ ] 768. Determine whether the Blender worker handles the case where Blender crashes during batch processing by implementing a watchdog that restarts the process and retries the job.

- [ ] 769. Inspect whether the Blender addon for Mixamo integration is installed at container startup (as documented in entrypoint.sh) or pre-installed in the Docker image, because runtime installation adds latency to every job.

- [ ] 770. Verify that Blender 4.2.1 can import the FLAME OBJ mesh without requiring manual adjustments (scale, orientation, UV assignment), because any manual step would prevent automated batch processing.

- [ ] 771. Audit whether the Blender worker supports processing multiple avatars concurrently (multiple Blender processes), or whether it processes one at a time, because single-threaded processing would be a bottleneck.

- [ ] 772. Determine whether the Draco compression step uses the Blender Draco addon or an external tool (draco_encoder), because Blender's built-in Draco may produce different compression than the standard tool.

- [ ] 773. Inspect whether the KTX2 texture transcoding uses the Khronos `basisu` tool or a Blender addon, and whether the transcoded textures maintain visual quality at typical avatar rendering resolution.

- [ ] 774. Verify that the Blender-produced GLB passes the Khronos glTF-Validator with zero errors, because Blender GLB exports historically contain minor specification violations that can cause loading failures in strict parsers.

- [ ] 775. Audit whether the Blender worker's output is deterministic (same input always produces byte-identical output), because non-deterministic output prevents content-addressed caching and regression testing.

- [ ] 776. Determine whether the Blender worker handles FLAME meshes with extreme parameter values (very wide face, very long nose) without producing Blender-side artifacts (flipped normals, self-intersection).

- [ ] 777. Inspect whether the animation retargeting from Mixamo to the avatar skeleton preserves foot contact (no foot sliding), because foot sliding during walk animations is a major quality tell.

- [ ] 778. Verify that the Blender worker can produce VRM 1.0 compliant files via the VRM addon, including humanoid bone specification, expression presets, and meta information.

- [ ] 779. Audit whether the Blender headless execution uses GPU acceleration for the material bake step, or whether it falls back to CPU rendering, because CPU baking of 4K textures would take minutes rather than seconds.

- [ ] 780. Determine whether Blender's material bake correctly captures subsurface scattering information for the skin, or whether baked textures lose the SSS contribution, because baked-out SSS would make the exported avatar's skin look flat in engines that support SSS.

- [ ] 781. Inspect whether the Blender worker's Docker image size is optimized (Blender headless should be ~2GB, not the full 4GB desktop version), because larger images increase container startup time and storage cost.

- [ ] 782. Verify that the entrypoint script handles the case where Mixamo service is unavailable (network error) by retrying or falling back to a default idle animation, rather than failing the entire job.

- [ ] 783. Audit whether the Blender worker cleans up temporary files after each job, because accumulated temporary files would fill the container's storage and cause subsequent jobs to fail.

- [ ] 784. Determine whether the Blender worker supports custom animation clip input (user-uploaded FBX/BVH), not just Mixamo library clips, because custom animation support is an Enterprise feature requirement.

- [ ] 785. Inspect whether the scale normalization (1 unit = 1 meter) is applied consistently between the FLAME mesh (millimeter space), Blender scene (meter space), and GLB export (meter space).

- [ ] 786. Verify that the morph target export from Blender preserves the ARKit 52 naming convention, because Blender may rename morph targets during import that would break downstream ARKit compatibility.

- [ ] 787. Audit whether the Blender Python scripts are version-controlled alongside the main codebase, or whether they exist only in the Docker image, because scripts outside version control cannot be reviewed, tested, or tracked.

- [ ] 788. Determine whether the Blender worker supports headless rendering of a turntable preview video (for thumbnail generation), because generating preview images is a common post-processing step.

- [ ] 789. Inspect whether the FLAME-to-Blender import preserves the vertex order (vertex N in FLAME = vertex N in Blender), because vertex reordering would break the morph target mapping.

- [ ] 790. Verify that the Blender worker's CUDA support is correctly configured for the NVIDIA GPU in the Docker container, because GPU misconfiguration would fall back to CPU rendering without warning.

---

## 24. DEPLOYMENT TOPOLOGY (791–820)

- [ ] 791. Inspect whether the deployment architecture supports operating with zero GPU instances (all queues empty, no premium lane jobs), confirming that the base infrastructure cost does not include GPU, because always-on GPU would contradict the zero-cloud-GPU-for-default-users strategy.

- [ ] 792. Verify that the Vercel deployment serves the Next.js app via Edge Network for sub-100ms TTFB globally, because first-page-load speed is critical for a browser-first product's user retention.

- [ ] 793. Audit whether the API server deployment supports WebSocket connections (long-lived, stateful), because some hosting platforms (Vercel Functions) do not support WebSocket and would require a separate deployment for the live tracking feature.

- [ ] 794. Determine whether the deployment topology includes a staging environment that mirrors production's architecture (same services, same configuration, different data), because testing in production is not acceptable for a product handling biometric data.

- [ ] 795. Inspect whether the deployment supports multi-region (US + EU) for data residency compliance, or whether all data is stored in a single US region, because GDPR may require EU user data to stay within the EU.

- [ ] 796. Verify that the deployment pipeline includes automated database migration (Prisma migrate deploy) that runs before the API server starts, because manual migration would be error-prone and delay deployments.

- [ ] 797. Audit whether the deployment includes rollback capability (one-command revert to previous version) for all components (frontend, API, workers), because rollback is the primary recovery mechanism for bad deployments.

- [ ] 798. Determine whether the deployment topology handles the loss of any single component (API server, Redis, worker) without total system failure, by verifying redundancy or graceful degradation for each component.

- [ ] 799. Inspect whether the secrets (API keys, database credentials, encryption keys) are injected via environment variables from a secrets manager (not hardcoded or committed), because leaked secrets would compromise all user data.

- [ ] 800. Verify that the CI pipeline runs all tests, lint, and typecheck before allowing deployment, because deploying untested code would introduce regressions into production.

- [ ] 801. Audit whether the deployment supports zero-downtime updates (rolling deployment or blue-green), because downtime during deployment would disconnect active SSE and WebSocket clients.

- [ ] 802. Determine whether the Docker images for workers use multi-stage builds to minimize image size, because large images increase pull time and storage cost.

- [ ] 803. Inspect whether the deployment includes health check probes (liveness and readiness) for all services, enabling the orchestrator to replace unhealthy instances automatically.

- [ ] 804. Verify that the CDN cache is purged correctly on model or asset updates, because stale CDN cache would serve outdated models that produce incorrect results.

- [ ] 805. Audit whether the deployment topology documentation matches the actual deployed infrastructure, because documentation drift would mislead operators during incident response.

- [ ] 806. Determine whether the deployment supports canary releases (deploying to a small percentage of traffic before full rollout), because canary deployment is the safest way to validate changes with real users.

- [ ] 807. Inspect whether the deployment includes network security (private subnets for workers, VPC peering for database access), because public-internet workers would be exposed to attack.

- [ ] 808. Verify that the deployment's auto-scaling responds within 2 minutes to demand spikes, because slow scaling would cause queue buildup and degraded user experience during traffic surges.

- [ ] 809. Audit whether the deployment includes cost alerts (notifications when monthly spend exceeds thresholds), because unmonitored cloud spending could exceed budget before anyone notices.

- [ ] 810. Determine whether the deployment supports operating in a degraded mode (API running, workers down) where browser-only functionality continues to work, because degraded mode is the appropriate response to worker failures, not total outage.

- [ ] 811. Inspect whether the deployment includes log aggregation from all services into a centralized system, enabling cross-service correlation during debugging.

- [ ] 812. Verify that the deployment's TLS certificates are auto-renewed and monitored for expiration, because an expired certificate would make the entire service unreachable.

- [ ] 813. Audit whether the deployment includes DDoS protection at the edge (Cloudflare, AWS Shield), because a browser-first product with public-facing API is an obvious DDoS target.

- [ ] 814. Determine whether the deployment supports infrastructure-as-code (Terraform, Pulumi, or CDK), enabling reproducible infrastructure provisioning and disaster recovery.

- [ ] 815. Inspect whether the deployment handles the Blender worker's large Docker image (~5GB) efficiently, with image caching and pull optimization to minimize container startup time.

- [ ] 816. Verify that the deployment's GPU instances are in regions where GPU availability is reliable, because GPU shortages in popular regions would prevent the premium lane from functioning.

- [ ] 817. Audit whether the deployment includes backup restoration testing (regular automated restore from backup), because untested backups may fail when they are actually needed.

- [ ] 818. Determine whether the deployment supports immutable infrastructure (replace instances rather than update in-place), because mutable infrastructure accumulates drift over time.

- [ ] 819. Inspect whether the deployment's Redis instance has persistence configured (RDB snapshots), because an in-memory-only Redis would lose all job state on restart.

- [ ] 820. Verify that the deployment topology is drawn as a diagram in the documentation, enabling new team members and incident responders to quickly understand the system architecture.

---

## 25. OBSERVABILITY, HEALTH, AND FAILURE ANALYSIS (821–850)

- [ ] 821. Inspect whether the API server emits structured logs (JSON format with timestamp, level, correlationId, service, endpoint, duration) or unstructured text logs, because unstructured logs cannot be efficiently searched or analyzed at scale.

- [ ] 822. Verify that every API request generates a correlationId that is propagated to downstream services (workers, external APIs), enabling end-to-end request tracing across the distributed system.

- [ ] 823. Audit whether the Sentry DSN is configured and initialized in both the frontend and backend, or whether it exists only as an environment variable without initialization code, because an unconfigured Sentry captures zero errors.

- [ ] 824. Determine whether the ONNX model inference timing is logged per model per call, enabling detection of performance regressions and identification of the slowest model in the pipeline.

- [ ] 825. Inspect whether the browser-side errors (ONNX load failure, WebGPU unavailability, Worker crash) are reported to a server-side error tracking system, or whether they are only logged to the browser console where they are invisible to the team.

- [ ] 826. Verify that the system monitors the queue depth, processing time, and failure rate of each job queue (ML, Deep Stack, Conform), enabling capacity planning and alerting on queue backlog.

- [ ] 827. Audit whether the system includes a health check that verifies ONNX model readiness (all server-tier models loaded successfully), not just HTTP server liveness, because a server that responds to health checks but has no models loaded cannot process requests.

- [ ] 828. Determine whether the system tracks the distribution of browser capability tiers (A/B/C) across the user base, enabling informed decisions about which tier to optimize for.

- [ ] 829. Inspect whether the system monitors R2 CDN cache hit ratio, because a low cache hit ratio (below 80%) would mean most model downloads go to the R2 origin, increasing latency and reducing download speed.

- [ ] 830. Verify that alerting rules exist for critical conditions (API error rate >1%, ML inference failure rate >5%, queue depth >100), enabling rapid incident response.

- [ ] 831. Audit whether the system tracks the end-to-end time from capture to rendered avatar in the browser, as a single metric, because component-level timings may each look acceptable while the total exceeds user tolerance.

- [ ] 832. Determine whether the system includes a way to reproduce a failed avatar creation (given the same input images and parameters), enabling debugging of quality issues, because non-reproducible failures cannot be systematically fixed.

- [ ] 833. Inspect whether GPU utilization is monitored on worker instances, enabling detection of idle GPU time (wasted cost) and GPU contention (performance degradation).

- [ ] 834. Verify that the system tracks the WebGPU vs WebGL renderer selection ratio, because a low WebGPU adoption rate would mean the WebGPU investment is not reaching users.

- [ ] 835. Audit whether the system includes a dashboard showing the current state of all services (API, workers, queues, databases), enabling operators to assess system health at a glance.

- [ ] 836. Determine whether the system tracks the likeness score distribution across all avatar creations, enabling detection of quality regressions when a model update or code change degrades identity preservation.

- [ ] 837. Inspect whether the system monitors Stripe webhook delivery success rate, because failed webhook deliveries would cause billing events to be missed, leading to under-charging.

- [ ] 838. Verify that the system includes uptime monitoring (synthetic health checks from external locations), enabling detection of regional outages that are invisible from within the hosting provider.

- [ ] 839. Audit whether error messages in API responses include actionable debugging information (correlation ID, which parameter was invalid, what the expected format is), or whether they return generic "internal server error" messages.

- [ ] 840. Determine whether the system tracks the browser model download success rate, enabling detection of CDN issues or model file corruption that prevents users from loading models.

- [ ] 841. Inspect whether the system includes a mechanism for replaying events (audit log, event store) to diagnose issues after the fact, because real-time monitoring alone cannot capture intermittent or historical failures.

- [ ] 842. Verify that the system's monitoring is operational in all environments (development, staging, production), not just production, because monitoring gaps in staging would allow regressions to reach production undetected.

- [ ] 843. Audit whether the system includes SLI/SLO definitions for key metrics (API availability >99.9%, P95 latency <500ms, avatar creation success rate >95%), providing clear targets for reliability.

- [ ] 844. Determine whether the system generates a weekly operations report summarizing key metrics (user activity, error rates, queue throughput, infrastructure cost), enabling trend analysis.

- [ ] 845. Inspect whether the system includes a runbook for common failure scenarios (database down, GPU worker crash, R2 unavailable), enabling any engineer to respond to incidents without deep system knowledge.

- [ ] 846. Verify that the system's log retention policy is documented and implemented (30 days hot, 1 year cold), because retaining all logs indefinitely creates storage costs while purging too aggressively loses forensic capability.

- [ ] 847. Audit whether the system tracks the conversion rate from free to paid users, enabling correlation with product changes, because understanding what drives conversion is essential for business viability.

- [ ] 848. Determine whether the system monitors third-party dependency health (Supabase, Stripe, Mistral, Cloudflare R2), enabling rapid identification of outages caused by external service failures.

- [ ] 849. Inspect whether the system includes performance budgets (maximum acceptable load time, inference time, export time) that trigger alerts when exceeded, preventing gradual performance degradation.

- [ ] 850. Verify that the monitoring system itself is monitored (alerting on alerting system failure), because a monitoring system that silently fails would leave the team blind to production issues.

---

## 26. QUALITY GATING, REALISM, AND REGRESSION STRATEGY (851–890)

- [ ] 851. Inspect whether the system includes a perceptual quality metric (LPIPS, SSIM, or FID against reference images) that is computed automatically for every avatar, enabling objective quality tracking, because subjective "it looks good" assessments do not scale.

- [ ] 852. Verify that the golden case test suite (`datasets/validation/golden_cases.json`) covers diverse demographics (skin tones, face shapes, ages, genders), because a non-diverse test suite would miss quality regressions that only affect underrepresented groups.

- [ ] 853. Audit whether the quality gating system blocks export of avatars that fail minimum quality thresholds (likeness <60%, mesh integrity failure), or whether any result can be exported regardless of quality, because exporting low-quality avatars damages the brand.

- [ ] 854. Determine whether the quality regression test suite runs automatically in CI on every commit that modifies the ML pipeline, FLAME code, or shader code, because quality regressions are the most damaging type of regression and must be caught early.

- [ ] 855. Inspect whether the system tracks quality metrics over time (weekly average likeness score, weekly average user rating), enabling detection of gradual quality drift that individual commit tests might miss.

- [ ] 856. Verify that the hard rule thresholds in `configs/qa/hard_rule_thresholds.json` are calibrated against a representative sample of real user photos (not just hand-picked ideal photos), because thresholds calibrated on ideal inputs will reject too many real-world inputs.

- [ ] 857. Audit whether the quality gating system distinguishes between identity failures (wrong person) and detail failures (correct person, low detail), applying different thresholds and remediation strategies for each.

- [ ] 858. Determine whether the system includes visual regression testing for the browser viewport (screenshot comparison against reference renders), enabling detection of rendering quality changes caused by shader or renderer updates.

- [ ] 859. Inspect whether the skin tone reproduction accuracy is measured objectively (comparing source photo skin color to rendered avatar skin color in a calibrated color space), because skin tone inaccuracy is the most commonly reported quality issue.

- [ ] 860. Verify that the quality gating accounts for the expected quality difference between browser-only (lower resolution, simpler models) and server-refined (higher resolution, detailed models) output, applying appropriate thresholds for each path.

- [ ] 861. Audit whether the system includes a mechanism for users to report quality issues (likeness mismatch, artifacts, rendering errors) that feeds into the quality improvement pipeline.

- [ ] 862. Determine whether the system's quality metrics correlate with user satisfaction (do users with higher quality scores report higher satisfaction?), validating that the automated metrics actually measure what users care about.

- [ ] 863. Inspect whether the system tests edge cases that commonly produce quality failures (glasses, hats, facial hair, heavy makeup, dark/bright lighting, extreme head angles), because edge cases are where quality most commonly fails.

- [ ] 864. Verify that shader changes are accompanied by visual comparison screenshots (before/after) in the code review process, because shader regressions are invisible in code review without visual comparison.

- [ ] 865. Audit whether the system includes a mechanism for A/B testing pipeline variants (new model vs old model, new shader vs old shader), enabling data-driven quality improvements.

- [ ] 866. Determine whether the quality gating system is configurable per deployment mode (stricter for production, looser for development), enabling fast iteration during development without compromising production quality.

- [ ] 867. Inspect whether the system includes a visual quality benchmark that is run on every release, comparing output against a fixed set of reference inputs, enabling release-to-release quality comparison.

- [ ] 868. Verify that the Mistral QA system's prompt includes the perceptual quality criteria (not just numerical thresholds), enabling AI-based quality assessment that accounts for human perception.

- [ ] 869. Audit whether the system tracks the quality distribution across the user population (what percentage of avatars achieve ≥75%, ≥85%, ≥95% likeness), enabling product decisions about where to invest quality improvement effort.

- [ ] 870. Determine whether the quality gating allows users to override quality warnings and export anyway (with a "I understand the quality is low" confirmation), because blocking users entirely is more frustrating than allowing informed choice.

- [ ] 871. Inspect whether the quality regression tests include rendering quality (shader output comparison), not just geometry and parameter quality, because a geometric match with rendering artifacts would pass parameter tests while looking terrible.

- [ ] 872. Verify that the system includes a quality dashboard visible to the product team showing real-time quality metrics, because engineering metrics alone would not inform product decisions about quality investment.

- [ ] 873. Audit whether the quality gating handles the case where quality improves after multiple capture attempts (user retakes photo with better lighting), by encouraging retake rather than rejecting the first attempt permanently.

- [ ] 874. Determine whether the quality regression suite runs against both WebGPU and WebGL rendering paths, because rendering quality may differ between backends and a regression visible only on WebGL would affect fallback users.

- [ ] 875. Inspect whether the system includes color calibration awareness (accounting for display color profile when evaluating skin tone accuracy), because the same avatar may look correct on one display and incorrect on another.

- [ ] 876. Verify that quality metrics are computed after finishing (not just after raw reconstruction), because the finishing pipeline may improve or degrade perceived quality and metrics on raw output would not reflect the user's actual experience.

- [ ] 877. Audit whether the system's quality gating integrates with the billing system (higher quality tiers require paid plans), ensuring that the free tier quality is acceptable but not equivalent to paid tiers.

- [ ] 878. Determine whether the system includes a feedback loop where user-reported quality issues are automatically added to the regression test suite, enabling continuous quality improvement driven by real user data.

- [ ] 879. Inspect whether the system tests quality under realistic browser conditions (limited GPU memory, concurrent tabs, mobile thermal throttling), or only under ideal conditions, because real-world quality may be worse than lab conditions.

- [ ] 880. Verify that the quality gating system's accept/reject decisions are logged with full context (input, parameters, metrics, decision), enabling retrospective analysis of borderline cases.

- [ ] 881. Audit whether the system includes an automated visual comparison tool (side-by-side source photo and rendered avatar) that is available to QA engineers for manual quality assessment.

- [ ] 882. Determine whether the golden cases include challenging scenarios (low resolution photos, heavy compression artifacts, poor lighting), because the system will encounter these inputs in production.

- [ ] 883. Inspect whether quality gating produces actionable feedback for the user (e.g., "try better lighting" rather than "quality insufficient"), enabling users to improve their input rather than giving up.

- [ ] 884. Verify that the quality regression tests run in under 10 minutes in CI, because slow tests discourage frequent running and reduce their effectiveness as a safety net.

- [ ] 885. Audit whether the system tracks the quality impact of each model update (comparing quality before and after the update), enabling rollback of model changes that degrade quality.

- [ ] 886. Determine whether the quality metrics account for the target use case context (a game avatar at 10 meters needs less detail than a profile photo at arm's length), enabling context-appropriate quality thresholds.

- [ ] 887. Inspect whether the system includes a perceptual study baseline (human evaluators rating avatar quality) against which automated metrics are calibrated, because uncalibrated metrics may not correlate with human judgment.

- [ ] 888. Verify that the rendering quality is consistent across avatar variations (different face shapes, skin tones, hair styles), because inconsistent quality across variations would indicate a systematic finishing problem.

- [ ] 889. Audit whether the system includes degradation testing (intentionally degrading input quality and measuring output quality loss), establishing the quality floor for each input quality level.

- [ ] 890. Determine whether the system's quality goals are documented and measurable ("deliver ≥85% likeness for 90% of users on standard tier"), because vague quality goals cannot be tracked or achieved.

---

## 27. PRODUCT PROMISE INTEGRITY AND OVERCLAIM PREVENTION (891–930)

- [ ] 891. Inspect whether any marketing copy, landing page text, or product documentation claims "MetaHuman in the browser," because this implies official Epic technology running in browser which is false, and the correct claim is "MetaHuman-grade quality in the browser."

- [ ] 892. Verify that the "669 Blendshapes" badge on the landing page corresponds to actually exportable blendshapes, not theoretical capability, because advertising a blendshape count that the system cannot produce would be a materially misleading claim.

- [ ] 893. Audit whether the "Gaussian Splatting" feature badge corresponds to a functioning Gaussian rendering pipeline in the browser, or whether the code (`gaussian-avatar.ts`) is not integrated, because advertising an unintegrated feature is misleading.

- [ ] 894. Determine whether the "Zero Server GPU" claim is accurate for the default user path, by tracing the code to confirm that free-tier users never trigger server-side ML inference, because any server inference would make the claim false.

- [ ] 895. Inspect whether the "Privacy-First" claim is supported by actual biometric data deletion (retention cron, GDPR erasure), or whether biometric data is retained indefinitely, because a privacy claim without enforcement is a liability.

- [ ] 896. Verify that the "Create Your Avatar in Seconds" tagline is achievable for the Quick mode (single photo, browser-only), by measuring actual end-to-end time on a mid-tier device, because if the actual time is 15+ seconds the tagline is misleading.

- [ ] 897. Audit whether the "WebGPU" technology claim corresponds to actual WebGPU usage (not just WebGL with WebGPU mentioned in docs), by verifying that the WebGPU renderer activates on capable devices and that ONNX Runtime uses the WebGPU EP.

- [ ] 898. Determine whether the "Ultra-Realistic" quality claim is substantiated by comparison against competing products (Avaturn, Banuba, Ready Player Me), because "ultra-realistic" without comparative evidence is subjective marketing rather than a verifiable claim.

- [ ] 899. Inspect whether the "12 Languages" localization claim means fully translated UI in all 12 languages, or whether 11 of the 12 fall back to English, because a language count that includes English fallbacks would overstate the actual internationalization coverage.

- [ ] 900. Verify that the free tier provides a genuinely useful product (recognizable avatar, downloadable file) rather than a crippled demo that exists only to upsell, because a deceptive free tier would violate consumer expectations.

- [ ] 901. Audit whether the "MetaHuman-Ready" output tier actually produces output that can be imported into Unreal Engine and rigged as a MetaHuman without additional processing, or whether "MetaHuman-Ready" means something vaguer than the name implies.

- [ ] 902. Determine whether the advertised quality tiers (Quick ≥75%, Standard ≥85%, Ultra ≥98.5%) are achievable with the current browser-side models, or whether these numbers come from server-side processing that the browser cannot replicate.

- [ ] 903. Inspect whether the "FLAME CC-BY-4.0" attribution is properly displayed in the product UI, export metadata, and documentation as required by the Creative Commons license, because missing attribution would violate the FLAME license.

- [ ] 904. Verify that the product does not imply Epic Games endorsement, MetaHuman trademark usage, or official partnership, because unauthorized trademark use would create legal risk.

- [ ] 905. Audit whether the free tier watermark is clearly disclosed before export (not discovered only after download), because a surprise watermark would frustrate users and damage trust.

- [ ] 906. Determine whether the product accurately represents the processing time for premium tiers (MetaHuman conform: 1-5 minutes, not "instant"), because underrepresenting processing time would create false expectations.

- [ ] 907. Inspect whether the product's error messages accurately represent the failure reason (e.g., "face not detected" rather than "server error"), because misleading error messages prevent users from self-correcting their input.

- [ ] 908. Verify that the SDK documentation accurately reflects the current API capabilities (not aspirational features marked as available), because developers who integrate based on documentation and find features missing would lose trust.

- [ ] 909. Audit whether the pricing page accurately describes what each tier includes, with clear feature comparison, rather than using ambiguous language that could be interpreted as including features that are not yet implemented.

- [ ] 910. Determine whether the system handles the case where a user expects "MetaHuman quality" from the free tier by clearly communicating that MetaHuman conform requires the Enterprise plan, preventing disappointment.

- [ ] 911. Inspect whether demo videos or screenshots on the marketing site accurately represent the current product quality, or whether they show aspirational quality that is not yet achievable, because bait-and-switch marketing damages credibility.

- [ ] 912. Verify that any claim about number of supported export formats is accurate (GLB, VRM, FBX are listed but some may not be implemented), because listing unimplemented features as available is false advertising.

- [ ] 913. Audit whether the system's biometric data handling is disclosed in a privacy policy that is accessible before account creation, as required by GDPR and BIPA.

- [ ] 914. Determine whether the "real-time" tracking claim (for Live Link Face and webcam capture) accurately represents the actual latency, because "real-time" implies <100ms end-to-end and higher latency would make the claim inaccurate.

- [ ] 915. Inspect whether the product claims compatibility with specific engines (Unity, Unreal, Blender) and whether this compatibility has been tested with recent versions of those engines.

- [ ] 916. Verify that the product's uptime claims (if any) are supported by actual monitoring data, because claiming 99.9% availability without measurement is not a commitment.

- [ ] 917. Audit whether any AI-generated content in the product (Mistral QA decisions, text-to-avatar generation) is disclosed as AI-generated, as increasingly required by regulations.

- [ ] 918. Determine whether the product accurately represents its data retention policy, including how long biometric data is kept and when it is automatically deleted.

- [ ] 919. Inspect whether the product's terms of service cover the user's rights to their avatar (who owns the output? can Morphaze use it for training?), because unclear IP ownership would deter enterprise customers.

- [ ] 920. Verify that the product does not use any copyrighted training data (celebrity faces, licensed images) in its models without authorization, because copyrighted training data creates legal liability.

- [ ] 921. Audit whether the "browser-native" claim accurately reflects the architecture (most computation happens in browser) or whether significant computation happens server-side for typical users.

- [ ] 922. Determine whether the product claims to support offline operation, and whether this claim is accurate (can a user create an avatar with cached models and no network), because false offline claims would frustrate users in low-connectivity situations.

- [ ] 923. Inspect whether the product's competitive positioning ("crush Avaturn and Banuba") is supported by objective quality or feature advantages, or whether it is aspirational positioning based on unimplemented features.

- [ ] 924. Verify that the product does not make medical or therapeutic claims (e.g., "digital twin for healthcare") without appropriate regulatory compliance, because unregulated health claims create legal risk.

- [ ] 925. Audit whether the product accurately discloses the license status of ML models used in production (some models are research-only/non-commercial), because using non-commercial models in a commercial product and not disclosing it would be a transparency failure.

- [ ] 926. Determine whether the product's performance claims (inference time, rendering framerate) are based on measurements from target hardware (mid-tier laptop), not from high-end development machines.

- [ ] 927. Inspect whether the product's accessibility claims (if any) are supported by actual accessibility testing (WCAG 2.1 AA compliance), because false accessibility claims would exclude users with disabilities.

- [ ] 928. Verify that the product's security claims (encrypted storage, secure delivery) are supported by actual implementation, not just architectural documentation, because security claims without implementation are dangerous.

- [ ] 929. Audit whether the product's roadmap (published or internal) sets realistic timelines based on the actual implementation status (19% complete per the architecture review), because unrealistic roadmap commitments would create delivery pressure that compromises quality.

- [ ] 930. Determine whether the product's "MetaHuman-grade" quality claim has a clear, measurable definition that the team agrees on, or whether it means different things to different stakeholders, because an ambiguous quality target cannot be achieved or verified.

---

## 28. ROADMAP VIABILITY AND REMEDIATION PRIORITY (931–1000)

- [ ] 931. Inspect whether the ONNX model export pipeline has produced all required browser-tier models (InsightFace det, ArcFace, 3DDFA, DECA MBV2, BiSeNet), or whether model export is blocking the browser-first path, because the browser strategy cannot function without browser-tier models.

- [ ] 932. Verify that the job persistence migration from in-memory Map to Redis/PostgreSQL is prioritized as a P0 blocker, because data loss on server restart would make the system unreliable for any user who triggers server-side processing.

- [ ] 933. Audit whether the license compliance remediation (splitting production vs research feature flags) is scheduled before any commercial deployment, because deploying non-commercial models in production would create immediate legal liability.

- [ ] 934. Determine whether the Deep Stack implementation (Blender scripts, Draco compression, encryption, R2 upload) is estimated at realistic effort (2+ weeks), or whether it is underestimated, because the Deep Stack is the most complex remaining pipeline component.

- [ ] 935. Inspect whether the WebGPU-resident tensor optimization (keeping ONNX output on GPU for rendering) is planned as a specific roadmap item, or whether it is assumed to happen naturally, because this optimization requires deliberate architectural work.

- [ ] 936. Verify that the FLAME-to-GPU compute shader migration (moving the forward pass from CPU Web Worker to WebGPU compute) is identified as necessary for 30fps live tracking, because CPU-bound FLAME at 20-50ms cannot sustain 30fps with overhead.

- [ ] 937. Audit whether the ARKit blendshape mapping matrix implementation (currently zeros) is identified as a blocker for animation-ready exports, because zero-matrix blendshape output makes all animation features non-functional.

- [ ] 938. Determine whether the browser texture projection implementation (currently center-crop placeholder) is prioritized, because the current texture quality is unacceptable for a product that claims premium finishing.

- [ ] 939. Inspect whether the editor's slider-to-mesh connection is scheduled before any public release, because a creative editor with disconnected controls would be embarrassing and damage first impressions.

- [ ] 940. Verify that the GLB export implementation is identified as a critical-path item, because users who cannot download their avatar have received no value from the product.

- [ ] 941. Audit whether the MetaHuman UE5 headless conform is realistically estimated at 4+ weeks of specialized Unreal engineering, or whether it is scheduled as a 1-week task, because underestimating Unreal work is the most common project planning failure for non-Unreal teams.

- [ ] 942. Determine whether the team includes or has access to an Unreal Engine specialist, because the MetaHuman conform requires deep UE5 expertise that a web development team is unlikely to have.

- [ ] 943. Inspect whether the ONNX model export completion (remaining 75% of models) has been assigned to a specific ML engineer with PyTorch and ONNX expertise, because model export requires specialized skills.

- [ ] 944. Verify that the Mistral QA wiring (replacing auto-approve with actual API calls) is scheduled before the shadow mode evaluation period, because evaluating an auto-approve system in shadow mode provides no useful data.

- [ ] 945. Audit whether the GDPR compliance implementation (retention cron, erasure handler, consent tracking) is prioritized before any EU user onboarding, because processing EU biometric data without GDPR compliance creates immediate regulatory risk.

- [ ] 946. Determine whether the CI/CD pipeline implementation is scheduled before the team grows beyond 3 engineers, because manual deployments become error-prone when multiple engineers are committing simultaneously.

- [ ] 947. Inspect whether the Web Worker FLAME computation (currently main-thread) migration is identified as necessary for acceptable UX, because main-thread FLAME blocks the UI during reconstruction and makes the product feel broken.

- [ ] 948. Verify that the error boundary implementation (React error boundaries at app and section level) is scheduled before any external user testing, because an unhandled React error produces a white screen that is the worst possible user experience.

- [ ] 949. Audit whether the Stripe billing implementation timeline aligns with the revenue plan, because without billing there is no revenue regardless of how good the product is.

- [ ] 950. Determine whether the dashboard's real data connection is scheduled before developer onboarding begins, because developers who see mock data in the dashboard would question the product's readiness.

- [ ] 951. Inspect whether the Service Worker caching strategy for ONNX models is identified as critical for repeat-session UX, because without caching every session starts with a 200MB download.

- [ ] 952. Verify that the observability implementation (Sentry, structured logging, metrics) is scheduled before production deployment, because deploying without observability means flying blind during the most critical phase.

- [ ] 953. Audit whether the browser-first strategy is reflected in the team's sprint priorities (browser improvements first, server improvements second), or whether the team is unconsciously prioritizing server-side work that contradicts the strategy.

- [ ] 954. Determine whether the skin shader improvements (pore detail, region-specific roughness, SSS variation) are planned as incremental improvements or as a single large effort, because incremental improvements can ship faster and each increment provides measurable quality gains.

- [ ] 955. Inspect whether the eye quality improvements (cornea refraction, iris parallax, pupil dilation, sclera detail) are prioritized highly in the finishing roadmap, because eyes are the most scrutinized facial feature and eye quality has the highest impact on perceived realism.

- [ ] 956. Verify that the remediation roadmap includes time for testing and stabilization between major feature additions, because a roadmap packed with feature development and no stabilization time produces a fragile product.

- [ ] 957. Audit whether the team has identified the browser-side DECA MobileNetV2 quality as the bottleneck for browser-only avatar quality, and whether a plan exists to improve browser-only quality (better model, post-processing, or user guidance).

- [ ] 958. Determine whether the remediation plan accounts for the dependency chain (model export → inference working → fusion working → deep stack → delivery → render), and whether the chain is scheduled correctly (each step depends on the previous).

- [ ] 959. Inspect whether the team has a plan for handling the ArcFace non-commercial license issue in production (negotiate license, or replace with a commercially-licensed alternative), because this is a P0 legal blocker.

- [ ] 960. Verify that the remediation plan includes performance optimization as a continuous activity (not a one-time effort at the end), because performance regressions accumulate during feature development and are harder to fix retroactively.

- [ ] 961. Audit whether the team has estimated the cost of running the full production infrastructure (API, Redis, GPU workers, R2, Supabase) and compared it to projected revenue, ensuring the business model is viable.

- [ ] 962. Determine whether the premium finishing improvements (hair, skin, eyes, lips) are planned with specific perceptual targets ("skin should pass a side-by-side test against MetaHuman at 2 meters"), not vague goals ("improve skin quality").

- [ ] 963. Inspect whether the roadmap includes user testing milestones (internal alpha, closed beta, public beta), and whether quality gates are defined for each milestone.

- [ ] 964. Verify that the roadmap includes documentation as a parallel workstream (not an afterthought), because SDK documentation is the primary conversion tool for developer users.

- [ ] 965. Audit whether the team has identified which 3-5 features would most improve user perception of quality, and whether those features are prioritized in the next sprint, because spreading effort across 20 features produces no visible improvement in any one area.

- [ ] 966. Determine whether the roadmap accounts for browser API changes (WebGPU spec updates, ONNX Runtime Web updates, Three.js updates) that could break existing functionality, and whether a dependency update strategy exists.

- [ ] 967. Inspect whether the remediation plan includes a contingency for the MetaHuman conform failing to achieve acceptable quality (plan B: enhanced Blender-only path), because relying on a single unproven path is risky.

- [ ] 968. Verify that the roadmap includes competitive analysis milestones (benchmark against Avaturn, Banuba, Ready Player Me quarterly), ensuring the product maintains its competitive position.

- [ ] 969. Audit whether the remediation plan includes hardware-specific testing (iPhone, Samsung Galaxy, MacBook Air, Windows laptop with integrated GPU), because the browser-first strategy must work on actual consumer hardware.

- [ ] 970. Determine whether the team has a plan for the case where browser-side quality cannot match MetaHuman quality (which is the likely near-term reality), including how to set user expectations appropriately.

- [ ] 971. Inspect whether the roadmap includes the transition from DECA MobileNetV2 (browser) to a higher-quality browser-compatible model, because MobileNetV2 is a compromise and better browser-tier models may become available.

- [ ] 972. Verify that the remediation plan prioritizes the most common user flow (single selfie → browser preview → download) over advanced features (live tracking, text-to-avatar, video upload).

- [ ] 973. Audit whether the roadmap includes API versioning strategy (v1 → v2), because the current API is likely to change significantly as the product matures, and breaking changes without versioning would disrupt SDK users.

- [ ] 974. Determine whether the team has identified the minimum viable product (MVP) that demonstrates the browser-first strategy's value (recognizable avatar from single photo, downloadable GLB, no server required), and whether the MVP is achievable in the current sprint.

- [ ] 975. Inspect whether the roadmap includes progressive enhancement milestones (first: browser works, second: browser works well, third: browser is premium), rather than attempting premium quality immediately.

- [ ] 976. Verify that the remediation plan includes the WebGPU compute shader development for FLAME forward pass as a medium-term optimization (not immediate, but planned), because this optimization is needed for real-time tracking.

- [ ] 977. Audit whether the team has a plan for monitoring and responding to WebGPU API changes (the spec is still evolving), because breaking WebGPU changes would affect the core strategy.

- [ ] 978. Determine whether the roadmap includes community building activities (Discord, documentation, blog posts, open-source contributions), because a developer product without community grows slowly.

- [ ] 979. Inspect whether the remediation plan includes the replacement of the Three.js renderer with a custom WebGPU renderer as a long-term consideration, or whether Three.js is accepted as the permanent renderer.

- [ ] 980. Verify that the team has allocated time for technical debt reduction alongside feature development, because the current codebase contains simulated implementations and placeholder code that will become increasingly expensive to maintain.

- [ ] 981. Audit whether the roadmap includes a clear launch date with defined launch criteria (X% quality, Y features complete, Z tests passing), or whether the launch date is ambiguous, because ambiguous launch criteria lead to scope creep and delayed delivery.

- [ ] 982. Determine whether the remediation plan accounts for the effort required to build and maintain the Unreal worker infrastructure, including DevOps expertise for GPU cluster management.

- [ ] 983. Inspect whether the team has a plan for reducing the 206MB browser model download for Tier A devices, because 206MB is at the upper limit of acceptable for mobile users and model compression/pruning could reduce this significantly.

- [ ] 984. Verify that the roadmap includes validation against the stated product promise at each milestone ("is this actually MetaHuman-grade?"), with honest assessment and promise adjustment if quality falls short.

- [ ] 985. Audit whether the team has identified and mitigated the risk of WebGPU adoption being slower than expected (what if only 60% of target users have WebGPU?), including a plan for the WASM fallback path quality.

- [ ] 986. Determine whether the remediation plan includes mobile-specific optimizations (lower model resolution, reduced post-processing, touch-optimized UI), because mobile is a key browser-first platform.

- [ ] 987. Inspect whether the roadmap includes internationalization completion (all 12 languages fully translated), or whether non-English languages remain in English fallback indefinitely.

- [ ] 988. Verify that the remediation plan accounts for the ONNX Runtime Web update cycle (new versions may improve WebGPU performance or break existing models), and whether a version pinning strategy exists.

- [ ] 989. Audit whether the team has a plan for handling the case where a competitor achieves browser-based MetaHuman-grade quality first, including how to differentiate the product.

- [ ] 990. Determine whether the roadmap includes enterprise feature development (SSO, custom branding, dedicated support) alongside the core product, or whether enterprise features are deferred, because enterprise revenue is typically the primary revenue source for avatar platforms.

- [ ] 991. Inspect whether the remediation plan includes the development of automated visual quality testing infrastructure (screenshot comparison, perceptual metrics), or whether quality assessment remains manual.

- [ ] 992. Verify that the team has allocated research time for evaluating new models (newer DECA variants, newer identity models, newer face tracking models) that could improve browser-side quality without increasing model size.

- [ ] 993. Audit whether the roadmap includes performance benchmarking across target devices at each milestone, ensuring that performance does not regress as features are added.

- [ ] 994. Determine whether the team has a plan for the case where browser GPU memory is insufficient for all required models simultaneously, including dynamic model loading/unloading strategy.

- [ ] 995. Inspect whether the remediation plan includes security review as a continuous activity (not a one-time audit), because security requirements evolve as the product handles more user data.

- [ ] 996. Verify that the roadmap includes a plan for the eventual deprecation of the WASM fallback path as WebGPU adoption reaches critical mass, reducing maintenance burden.

- [ ] 997. Audit whether the team has documented the key technical risks that could derail the browser-first strategy (WebGPU performance insufficient, ONNX models too large, quality too low), and whether mitigation plans exist for each.

- [ ] 998. Determine whether the remediation plan includes regular architecture reviews (quarterly) to reassess whether the browser-first strategy remains viable as the technology landscape evolves.

- [ ] 999. Inspect whether the roadmap includes customer feedback integration points (beta user interviews, NPS surveys, feature requests), ensuring the product evolves based on user needs rather than assumptions.

- [ ] 1000. Verify that the entire remediation plan is shared with and understood by the full team, because a strategy that exists only in architecture documents and is not internalized by the implementation team will not be executed correctly.

---

*End of 1000-item audit checklist. Each item tests strategy conformity, not mere code existence. Use this checklist with a senior engineer who understands browser GPU compute, ML inference pipelines, premium avatar finishing, and cross-runtime product architecture.*
