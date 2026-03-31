# Avatar Platform — 200-Item Validation Checklist

## A. ONNX Export Pipeline (40 items)

### A1. Exporters (__init__.py)
- [ ] 1. All 18 exporters produce valid .onnx files (onnx.checker passes)
- [ ] 2. FP16 variants produced for all 8 browser-tier models
- [ ] 3. INT8 variants produced for WASM-target models (det, tddfa, bisenet)
- [ ] 4. INT4 quantization available for browser models (onnxruntime >= 1.18)
- [ ] 5. Batch=24 inference test passes for all models with dynamic axes
- [ ] 6. Batch validation skips FP16/INT8 variants (only tests FP32 originals)
- [ ] 7. Benchmark data in manifest (cpu_median_ms, p95_ms, param_count)
- [ ] 8. Benchmark skips FP16/INT8 variants (only benchmarks FP32 originals)
- [ ] 9. GPU memory profiling runs when CUDA available
- [ ] 10. Shader hints (.shader_hints.json) generated for all browser models
- [ ] 11. Tier-aware optimization: browser=ORT, server=ORT, data=skip
- [ ] 12. Cache check handles multi-file exporters (SMIRK: 3 files)
- [ ] 13. Cache hit returns all glob-matched files (not single constructed path)
- [ ] 14. torch.cuda.empty_cache() guarded by is_available() check
- [ ] 15. No bare `except: pass` on system-critical operations
- [ ] 16. convert_fp16() gracefully fails on old onnxconverter-common
- [ ] 17. quantize_int8() uses CalibrationDataReader with face-like distributions
- [ ] 18. validate_onnx_parity() works for single-input models
- [ ] 19. _generate_shader_hints() handles models with no initializers
- [ ] 20. run() frees GPU memory in finally block for every code path

### A2. Registry (registry.py)
- [ ] 21. All 18 models have max_batch field
- [ ] 22. All 18 models have streaming_compatible field
- [ ] 23. All 18 models have warmup_time_ms field
- [ ] 24. All browser models have precache_phase (1, 2, or 3)
- [ ] 25. CAPTURE_MODE_REQUIREMENTS has 4 modes
- [ ] 26. selfie_turntable includes deca_coarse_mbv2 + bfm_to_flame for browser preview
- [ ] 27. PRECACHE_PHASES has 3 phases matching entry values
- [ ] 28. ArcFace has license_note warning about research-only weights
- [ ] 29. GFPGAN has skip_for_modes: ["selfie_turntable"]
- [ ] 30. Dependency graph: deca_detail_encoder → deca_coarse_r50, mica_mapping → arcface

### A3. Manifest (manifest.py)
- [ ] 31. ManifestEntry has benchmark, quantization_variants, max_batch, streaming_compatible, precache_phase
- [ ] 32. build() outputs precache_strategy with phase → filename list
- [ ] 33. build() outputs capture_mode_coverage with ready/present/missing
- [ ] 34. build() outputs upload_contract with embeddings_only + raw_images
- [ ] 35. upload_contract includes HMAC security requirement
- [ ] 36. upload_contract includes required_crops (3-5 frontal, 112x112 JPEG)
- [ ] 37. build() outputs manifest_version (major: 4, min_sdk_version)
- [ ] 38. Dry builds include "dry build" note in coverage
- [ ] 39. vars(e) serializes all field types correctly (dict, list, bool, int)
- [ ] 40. SHA256 hash present for every artifact

### A4. Upload (upload.py)
- [ ] 41. Cache-Control: public, max-age=31536000, immutable on every upload
- [ ] 42. Parallel upload with TransferConfig(max_concurrency=10)
- [ ] 43. Differential upload: unchanged files use copy_object
- [ ] 44. Post-upload ETag verification
- [ ] 45. upload_bundles() creates 4 capture mode bundles
- [ ] 46. Bundle variant priority: INT8 > FP16 > FP32
- [ ] 47. Multi-file exporters (SMIRK) include all files in bundle (not just last)
- [ ] 48. Quantization suffix stripping handles _fp16, _int8, _int4
- [ ] 49. Bundles uploaded to releases/{run_id}/bundles/
- [ ] 50. Promotion pointer: releases/current.json updated atomically

### A5. Validation (validation.py)
- [ ] 51. L1 export integrity: onnx.checker + opset + input/output names
- [ ] 52. L2 load integrity: coverage >= 98%
- [ ] 53. L3 numerical parity: max_diff < 1e-4
- [ ] 54. L4 semantic: per-model output checks (DECA=236, MICA=300, ArcFace=512, etc.)
- [ ] 55. L4 semantic name matching uses prefix (deca_coarse_mbv2 matches 'deca_coarse')
- [ ] 56. L5 downstream: FLAME dims include 50 (SMIRK expression)
- [ ] 57. L5 downstream: docstring notes teeth belong in post-conform
- [ ] 58. L6 execution providers: dummy input generated before try blocks
- [ ] 59. L6: dimension check uses s > 0 (not just isinstance int)
- [ ] 60. Reports generated as JSON + markdown

---

## B. SDK Client — TypeScript (30 items)

### B1. Core Methods
- [ ] 61. createSession() creates session with mode (quick/standard/ultra)
- [ ] 62. uploadFrame() uploads single frame with multipart form
- [ ] 63. startReconstruction() starts async job
- [ ] 64. waitForCompletion() polls with configurable interval/timeout
- [ ] 65. getAssets() retrieves signed asset URLs
- [ ] 66. startConform() triggers MetaHuman conform pass
- [ ] 67. generateFromDescription() creates avatar from text
- [ ] 68. refineAvatar() refines existing avatar
- [ ] 69. deleteUserData() GDPR deletion

### B2. Ultra-Fast Methods
- [ ] 70. prepareImage() resizes to 1024px, WebP 0.85, handles OffscreenCanvas absence
- [ ] 71. prepareImagesBatch() parallel preprocessing
- [ ] 72. uploadFramesBatch() uses pre-signed R2 URLs with concurrency=6
- [ ] 73. uploadFramesBatch() retry logic: 3 attempts with exponential backoff
- [ ] 74. streamJob() opens EventSource with token in query param (not header)
- [ ] 75. streamJob() handles progress/preview/complete/error events
- [ ] 76. streamJob() fallback to polling when EventSource unavailable (Node.js)
- [ ] 77. prewarm() fire-and-forget POST /warmup
- [ ] 78. createAvatar() one-call: prepare → upload → reconstruct → stream
- [ ] 79. createAvatarAsync() webhook fire-and-forget
- [ ] 80. createAvatarCached() SHA-256 content-addressed cache
- [ ] 81. reconstructFromEmbeddings() mobile SDK path (72KB upload)

### B3. Batch Client
- [ ] 82. AvatarBatchClient extends AvatarClient
- [ ] 83. submitBatch() accepts items + webhook config
- [ ] 84. getBatchStatus() returns progress

### B4. Editor + Browser
- [ ] 85. AvatarEditor injects <link rel="preconnect"> for R2 CDN
- [ ] 86. AvatarEditor injects <link rel="prefetch"> for Phase 1 models
- [ ] 87. Service Worker registers on SDK init
- [ ] 88. SW pre-caches Phase 1 models on install
- [ ] 89. SW cleans old release caches on activate
- [ ] 90. IndexedDB ModelStore persists models across sessions

### B5. Variant Selection
- [ ] 91. detectCapabilities() detects WebGPU + WASM SIMD
- [ ] 92. selectVariant() returns FP16 for WebGPU, INT8 for WASM, FP32 fallback
- [ ] 93. WASM SIMD detection uses correct validation byte sequence

### B6. Protocol
- [ ] 94. "preload-models" command in SDKIncomingCommand
- [ ] 95. "set-capture-mode" command in SDKIncomingCommand
- [ ] 96. "models.phase.loaded" event in SDKOutgoingEventV2
- [ ] 97. "preview.mesh.ready" event in SDKOutgoingEventV2

### B7. Types
- [ ] 98. UploadBatchOptions, UploadBatchResult interfaces
- [ ] 99. StreamCallbacks interface (onProgress, onPreview, onComplete, onError)
- [ ] 100. EmbeddingFrame interface (arcfaceEmbedding, flameParams, headPose, crop112Jpeg)
- [ ] 101. WebhookPayload includes job.preview.ready, batch.complete events

---

## C. Server API (35 items)

### C1. Endpoints
- [ ] 102. POST /sessions/:id/upload-urls returns N pre-signed R2 PUT URLs
- [ ] 103. Pre-signed URLs scoped to session + frame index
- [ ] 104. GET /jobs/:id/stream returns text/event-stream
- [ ] 105. SSE accepts auth via query ?token= (EventSource limitation)
- [ ] 106. SSE heartbeat every 15s keeps connection alive
- [ ] 107. SSE cleanup guard prevents double res.end() crash
- [ ] 108. POST /warmup returns 202 and warms models in background
- [ ] 109. GET /cache/:contentHash returns cached result or 404
- [ ] 110. Cache TTL: 30 days
- [ ] 111. POST /jobs/reconstruct/from-embeddings validates HMAC on full payload
- [ ] 112. HMAC comparison is timing-safe (crypto.timingSafeEqual)
- [ ] 113. SESSION_HMAC_SECRET required (no dev-secret fallback in production)
- [ ] 114. Embedding dimensions validated (512 for ArcFace, 236 for FLAME)
- [ ] 115. At least 3 face crops required for texture projection
- [ ] 116. POST /jobs/batch with priority + webhook + per-org limits
- [ ] 117. GET /jobs/batch/:id returns batch status
- [ ] 118. Batch concurrency released in .finally() (no leak on error)
- [ ] 119. Max queue depth: 100 items per batch

### C2. Security
- [ ] 120. requireApiKey middleware on upload-urls, from-embeddings, batch
- [ ] 121. Auth accepts Bearer header OR X-API-Key header
- [ ] 122. API key prefix validation (ak_) — NOTE: needs real DB validation in production
- [ ] 123. orgId derived from auth (not user-controllable in production)
- [ ] 124. S3Client uses region: 'auto' (correct for R2)
- [ ] 125. @aws-sdk/client-s3 and s3-request-presigner in package.json

### C3. Inference Engine
- [ ] 126. runBatchInference() concatenates inputs into single batch tensor
- [ ] 127. runBatchInference() splits outputs back into individual results
- [ ] 128. runBatchInference() updates lastUsed for LRU tracking
- [ ] 129. warmModels(mode) pre-loads sessions for quick/standard/ultra
- [ ] 130. evictIdleSessions() removes sessions idle > 60s
- [ ] 131. LRU interval runs every 30s
- [ ] 132. runInference() updates lastUsed on every call
- [ ] 133. preloadCoreModels() validates manifest at startup
- [ ] 134. setManifestVersion() tracks loaded version for request tracing
- [ ] 135. All inference helpers (computeArcFaceEmbedding, computeMicaShape, etc.) correct
- [ ] 136. extractFloat32() simplified (no redundant ternary)

---

## D. Mistral QA (25 items)

### D1. Existing Tools (13)
- [ ] 137. check_angle_coverage — works
- [ ] 138. assess_image_quality — works
- [ ] 139. request_more_photos — works
- [ ] 140. get_reconstruction_metrics — works
- [ ] 141. compare_identity_embeddings — works
- [ ] 142. inspect_texture_quality — works
- [ ] 143. check_landmark_stability — works
- [ ] 144. suggest_retry_params — works
- [ ] 145. compare_pre_post_conform — works
- [ ] 146. measure_regional_drift — works
- [ ] 147. describe_to_flame_params — works
- [ ] 148. emit_decision — works
- [ ] 149. escalate_to_human — works

### D2. New Topology Tools (5 reconstruction-stage)
- [ ] 150. check_hair_boundary — jobId required, forehead/temples/nape params
- [ ] 151. check_ear_geometry — side: left/right/both
- [ ] 152. check_neck_transition — bodyTemplateId param
- [ ] 153. check_uv_seams — textureType enum + maxSeamPixels
- [ ] 154. check_normal_continuity — lightDirections array

### D3. New Post-Conform Tools (6)
- [ ] 155. check_teeth_topology — conformJobId REQUIRED (post-conform only)
- [ ] 156. check_eyelid_closure — blendshapesToTest + maxIntersectionMm
- [ ] 157. test_blendshape_range — testWeights [0, 0.5, 1.0] + blendshapeGroups
- [ ] 158. check_mesh_watertight — toleranceMm param
- [ ] 159. check_lod_consistency — lodLevels + maxIdentityDriftPerLOD
- [ ] 160. visual_qa_render — PREMIUM TIER ONLY note in description

### D4. Tool Registration
- [ ] 161. topologyTools imported and spread into reconstructionTools
- [ ] 162. conformQATools imported and spread into postConformTools
- [ ] 163. allTools includes both topology and conform tools
- [ ] 164. Total tool count: 13 existing + 5 topology + 6 conform = 24 tools

---

## E. Native SDKs (25 items)

### E1. Unity SDK (C#)
- [ ] 165. UPM package.json with com.unity.cloud.gltfast dependency
- [ ] 166. AvatarEditorBase abstract class with Show/Hide/TriggerExport
- [ ] 167. AvatarInfo data class with url, urlType, avatarId, FLAME params
- [ ] 168. ReceiveAvatarMessage() parses SDKMessage JSON
- [ ] 169. OnAvatarReceived UnityEvent fires with AvatarInfo
- [ ] 170. OnAvatarLoaded UnityEvent fires with Transform
- [ ] 171. AvatarEditorWebGL uses DllImport to WebHelper.jslib
- [ ] 172. WebHelper.jslib creates iframe with postMessage listener
- [ ] 173. AvatarDownloader uses glTFast GltfAsset.Load()
- [ ] 174. HumanoidAvatarBuilder maps 40+ bones to Unity HumanBodyBones
- [ ] 175. AvatarBuilder.BuildHumanAvatar() creates Mecanim-compatible rig
- [ ] 176. Shadows enabled on all loaded renderers

### E2. iOS SDK (Swift)
- [ ] 177. WKWebView with WKScriptMessageHandler bridge
- [ ] 178. JavaScript bridge: window.webkit.messageHandlers.morphazeListener
- [ ] 179. Filters messages by source: "morphaze-avatar-sdk"
- [ ] 180. Parses "avatar.exported" event with url, urlType, avatarId
- [ ] 181. AvatarEditorDelegate protocol (didExportAvatar, didFailWithError)
- [ ] 182. Camera permission request via WKUIDelegate
- [ ] 183. triggerExport() sends postMessage to iframe
- [ ] 184. Headless mode support via URL query param

### E3. Android SDK (Kotlin)
- [ ] 185. WebViewCompat.addWebMessageListener (modern API)
- [ ] 186. Fallback to addJavascriptInterface for older WebViews
- [ ] 187. Firebase redirect workaround injected on page load
- [ ] 188. Chrome Mobile UA override for Google Sign-In
- [ ] 189. Camera permission request (Manifest + runtime)
- [ ] 190. RESULT_OK with extras (avatar_url, avatar_id, url_type, output_tier)
- [ ] 191. Back button: webView.goBack() before finish()
- [ ] 192. WebView destroyed in onDestroy()

---

## F. Cross-Cutting (28 items)

### F1. Dependencies
- [ ] 193. requirements-export.txt: onnxconverter-common >= 1.14.0
- [ ] 194. requirements-export.txt: torch == 2.6.0, torchvision == 0.21.0
- [ ] 195. requirements-export.txt: psutil >= 5.9.0
- [ ] 196. server package.json: @aws-sdk/client-s3, s3-request-presigner
- [ ] 197. sdk package.json: TypeScript only (no runtime deps)
- [ ] 198. Unity package.json: glTFast 6.0.0 + newtonsoft-json

### F2. TypeScript Compilation
- [ ] 199. SDK: 0 TypeScript errors (npx tsc --noEmit)
- [ ] 200. Server: 0 new TypeScript errors (pre-existing framer-motion excluded)

---

**Total: 200 items across 6 categories**

Bugs fixed in this audit session: 12 CRITICAL/HIGH
- SSE auth via query token (not headers)
- HMAC covers full payload + timing-safe comparison
- Batch concurrency released in .finally()
- validation.py dummy/inp initialized before try blocks
- SMIRK cache hit uses glob (not single path)
- torch.cuda.empty_cache() guarded
- selfie_turntable includes browser models
- upload_bundles handles multi-file exporters
- stream.ts double-cleanup guard
- SMIRK expression dim 50 added to FLAME dims
- runBatchInference updates lastUsed
- Semantic check uses prefix matching (not split)
