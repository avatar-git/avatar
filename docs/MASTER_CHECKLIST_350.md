# Avatar Platform — 350-Item Master Validation Checklist

## A. ONNX Export Pipeline (60 items)

### A1. BaseExporter Methods (20)
- [ ] 1. convert_fp16() exists with onnxconverter_common.float16
- [ ] 2. convert_fp16() uses keep_io_types=True
- [ ] 3. convert_fp16() returns original path on failure (graceful)
- [ ] 4. quantize_int8() exists with CalibrationDataReader
- [ ] 5. quantize_int8() generates 10 synthetic face calibration samples
- [ ] 6. quantize_int4() exists for browser models
- [ ] 7. validate_batch_inference() tests batch sizes [1, 8, 24]
- [ ] 8. validate_batch_inference() handles static batch dim (early return)
- [ ] 9. _profile_memory() guarded by torch.cuda.is_available()
- [ ] 10. _generate_shader_hints() extracts op_types from ONNX graph
- [ ] 11. _generate_shader_hints() writes .shader_hints.json
- [ ] 12. optimize_onnx() skips data-tier models
- [ ] 13. optimize_onnx() uses ORT_ENABLE_ALL for browser+server tiers
- [ ] 14. _check_cache() uses glob for multi-file exporters (SMIRK)
- [ ] 15. _benchmark_onnx() measures cpu median_ms and p95_ms
- [ ] 16. _benchmark_onnx() counts parameters from ONNX initializers
- [ ] 17. run() produces FP16+INT8 variants for browser tier only
- [ ] 18. run() skips benchmark/batch on FP16/INT8 variants (FP32 only)
- [ ] 19. run() calls _generate_shader_hints for browser tier
- [ ] 20. run() finally block: torch.cuda.empty_cache() guarded by is_available()

### A2. Cache + Orchestration (10)
- [ ] 21. _check_cache() verifies checkpoint hash matches
- [ ] 22. _check_cache() glob matches smirk_pose/shape/expression .onnx
- [ ] 23. Cache hit returns all glob-matched files (not single path)
- [ ] 24. _save_cache() writes SHA256 to .cache/ directory
- [ ] 25. run() preflight → cache check → load → export → optimize → quantize → validate → bench → shader
- [ ] 26. run() propagates param_layout to manifest_entry
- [ ] 27. run() frees GPU memory in finally (model, pose_encoder, etc.)
- [ ] 28. run() quantization_variants list populated in manifest_entry
- [ ] 29. run() batch_info dict populated per artifact
- [ ] 30. ExportResult dataclass has all 9 fields

### A3. Registry (15)
- [ ] 31. 18+ models in REGISTRY (including arkit_mapper, viseme_mapper)
- [ ] 32. All entries have max_batch field
- [ ] 33. All entries have streaming_compatible field
- [ ] 34. All entries have warmup_time_ms field
- [ ] 35. All browser entries have precache_phase (1/2/3)
- [ ] 36. ArcFace has license_note about research-only weights
- [ ] 37. GFPGAN has skip_for_modes: ["selfie_turntable"]
- [ ] 38. CAPTURE_MODE_REQUIREMENTS has 4 modes
- [ ] 39. selfie_turntable includes deca_coarse_mbv2 + bfm_to_flame
- [ ] 40. PRECACHE_PHASES has 3 phases matching entry values
- [ ] 41. get_exporters_for_profile() returns correct counts (browser_min=7, server_core=12, full_release=18+)
- [ ] 42. Dependency graph: deca_detail→deca_coarse_r50
- [ ] 43. Dependency graph: mica_mapping→arcface
- [ ] 44. arkit_mapper depends on deca_coarse_r50 + smirk
- [ ] 45. viseme_mapper depends on arkit_mapper

### A4. Manifest (15)
- [ ] 46. ManifestEntry has benchmark field
- [ ] 47. ManifestEntry has quantization_variants field
- [ ] 48. ManifestEntry has max_batch field
- [ ] 49. ManifestEntry has streaming_compatible field
- [ ] 50. ManifestEntry has precache_phase field
- [ ] 51. build() outputs precache_strategy
- [ ] 52. build() outputs capture_mode_coverage with ready/present/missing
- [ ] 53. build() outputs upload_contract.embeddings_only
- [ ] 54. upload_contract includes HMAC security (hmac_required: true)
- [ ] 55. upload_contract includes required_crops (3-5 frontal)
- [ ] 56. build() outputs manifest_version (major: 4)
- [ ] 57. Dry builds include "dry build" note
- [ ] 58. SHA256 hash computed for every artifact
- [ ] 59. dependency_check reported in manifest
- [ ] 60. add_from_export_result populates all new fields from registry

---

## B. R2 Upload + Validation (30 items)

### B1. Upload (15)
- [ ] 61. CacheControl: public, max-age=31536000, immutable on every upload
- [ ] 62. TransferConfig(max_concurrency=10) for parallel upload
- [ ] 63. Differential upload: unchanged files use copy_object
- [ ] 64. Post-upload ETag verification via _verify_upload()
- [ ] 65. Streaming MD5 (chunked, not read_bytes) for 100MB+ files
- [ ] 66. upload_bundles() creates 4 capture mode bundles
- [ ] 67. Bundle variant priority: INT8 > FP16 > FP32
- [ ] 68. Multi-file exporters (SMIRK) include all files via defaultdict(list)
- [ ] 69. Quantization suffix stripping handles _fp16, _int8, _int4
- [ ] 70. Bundles uploaded to releases/{run_id}/bundles/
- [ ] 71. Promotion pointer: releases/current.json
- [ ] 72. Rollback: releases/previous.json preserved
- [ ] 73. Thread-safe _get_client() with threading.Lock double-check
- [ ] 74. Tar bundle validated after creation (re-open and verify member count)
- [ ] 75. onnxconverter-common>=1.14.0 in requirements-export.txt

### B2. Validation Engine (15)
- [ ] 76. L1 export integrity: onnx.checker.check_model
- [ ] 77. L2 load integrity: coverage >= 0.98
- [ ] 78. L3 numerical parity: max_diff < 1e-4
- [ ] 79. L4 semantic: prefix matching (deca_coarse matches deca_coarse_mbv2)
- [ ] 80. L4 semantic checks for deca_coarse, mica, arcface, bisenet, tddfa
- [ ] 81. L5 downstream: FLAME dims include 50 (SMIRK expression)
- [ ] 82. L5 downstream: docstring notes teeth belong in post-conform
- [ ] 83. L6 execution providers: dummy input generated BEFORE try blocks
- [ ] 84. L6 dimension check uses s > 0 (not just isinstance int)
- [ ] 85. Reports generated as JSON + markdown
- [ ] 86. Validation handles models with dynamic axes
- [ ] 87. Validation handles models with multiple outputs
- [ ] 88. EMOCA checkpoint selection is deterministic (sorted, prefer "last")
- [ ] 89. DECA variant class attribute doesn't bleed between instances
- [ ] 90. VOCA exporter acknowledges hardcoded TF tensor names

---

## C. SDK Client — TypeScript (50 items)

### C1. Core API Methods (15)
- [ ] 91. createSession() with mode (quick/standard/ultra or dynamic)
- [ ] 92. uploadFrame() single frame multipart
- [ ] 93. startReconstruction() starts async job
- [ ] 94. waitForCompletion() polls with configurable interval
- [ ] 95. getAssets() retrieves signed URLs
- [ ] 96. startConform() triggers MetaHuman conform
- [ ] 97. generateFromDescription() text-to-avatar
- [ ] 98. refineAvatar() iterative refinement
- [ ] 99. deleteUserData() GDPR deletion
- [ ] 100. CreateSessionOptions accepts dynamic mode strings (not just enum)
- [ ] 101. SessionResponse has sessionId, uploadUrl, maxFrames, expiresAt
- [ ] 102. JobResponse has jobId, status, progress, steps, confidence, qa, error
- [ ] 103. AssetResponse has assets record, quality, expiresAt
- [ ] 104. ConformResponse has conformJobId, status
- [ ] 105. WebhookPayload covers 11 event types

### C2. Ultra-Fast Methods (15)
- [ ] 106. prepareImage() resizes to 1024px, WebP 0.85
- [ ] 107. prepareImage() handles OffscreenCanvas absence (returns original)
- [ ] 108. prepareImagesBatch() parallel via Promise.all
- [ ] 109. uploadFramesBatch() gets pre-signed URLs in 1 RTT
- [ ] 110. uploadFramesBatch() uploads with concurrency=6
- [ ] 111. uploadFramesBatch() retry 3x with exponential backoff
- [ ] 112. streamJob() SSE via EventSource with ?token= auth
- [ ] 113. streamJob() handles progress/preview/complete/error events
- [ ] 114. streamJob() callback errors wrapped in try/catch (non-fatal)
- [ ] 115. streamJob() fallback to polling when no EventSource
- [ ] 116. prewarm() fire-and-forget POST /warmup
- [ ] 117. createAvatar() one-call: prepare→upload→reconstruct→stream
- [ ] 118. createAvatarAsync() webhook fire-and-forget
- [ ] 119. createAvatarCached() SHA-256 content-addressed cache
- [ ] 120. reconstructFromEmbeddings() mobile path (72KB)

### C3. Observability + Consent (10)
- [ ] 121. SDK_VERSION constant defined
- [ ] 122. analyticsConsent field on AvatarClient
- [ ] 123. correlationId field settable via setCorrelationId()
- [ ] 124. captureMode field settable via setCaptureMode()
- [ ] 125. setAnalyticsConsent() calls POST /consent
- [ ] 126. trackIfConsented() checks analyticsConsent + window.analytics
- [ ] 127. request() sends X-SDK-Type header
- [ ] 128. request() sends X-SDK-Version header
- [ ] 129. request() sends X-Correlation-ID header
- [ ] 130. request() sends X-Consent-Analytics header

### C4. Batch Client + Types (10)
- [ ] 131. AvatarBatchClient extends AvatarClient
- [ ] 132. submitBatch() with webhook config
- [ ] 133. getBatchStatus() returns progress
- [ ] 134. PlatformConfig interface with tiers/modes/plans
- [ ] 135. TierConfig with countsAsAvatar, requiredEntitlement
- [ ] 136. ModeConfig with maxFrames, minConfidence
- [ ] 137. PlanConfig with monthlyAvatars, overageRate, entitlements
- [ ] 138. UploadBatchOptions + UploadBatchResult interfaces
- [ ] 139. StreamCallbacks with onProgress/onPreview/onComplete/onError
- [ ] 140. EmbeddingFrame with arcfaceEmbedding/flameParams/headPose/crop112

---

## D. SDK Editor + Browser (30 items)

### D1. AvatarEditor Security (10)
- [ ] 141. event.origin validated against config.url origin (XSS prevention)
- [ ] 142. sendMessage uses specific targetOrigin (not wildcard "*")
- [ ] 143. export() has timeout (30s default) with cleanup
- [ ] 144. export() removes listeners on resolve/reject/timeout
- [ ] 145. config accepts cdnUrl for preconnect
- [ ] 146. config accepts prefetchModels array
- [ ] 147. injectPreloads() creates <link rel="preconnect">
- [ ] 148. injectPreloads() creates <link rel="prefetch"> per model
- [ ] 149. injectPreloads() guarded by typeof document !== 'undefined'
- [ ] 150. PostMessage source: "morphaze-avatar-sdk" (from iframe)

### D2. Service Worker + IndexedDB (10)
- [ ] 151. registerAvatarServiceWorker() exists
- [ ] 152. SW pre-caches Phase 1 models on install
- [ ] 153. SW cleans old caches on activate
- [ ] 154. SW intercepts .onnx/.bin fetches from cache
- [ ] 155. generateServiceWorkerScript() produces valid JS
- [ ] 156. ModelStore class with IndexedDB 'avatar-models'
- [ ] 157. getModel(name, releaseId) returns ArrayBuffer or null
- [ ] 158. storeModel(name, data, releaseId) persists
- [ ] 159. preload(models, releaseId) background-fetches
- [ ] 160. getStorageUsage() returns totalBytes + model names

### D3. Variant Selection + Protocol (10)
- [ ] 161. detectCapabilities() checks WebGPU + WASM SIMD
- [ ] 162. selectVariant() returns FP16 for WebGPU
- [ ] 163. selectVariant() returns INT8 for WASM SIMD
- [ ] 164. selectVariant() returns FP32 as fallback
- [ ] 165. WASM SIMD detection uses correct validation bytes
- [ ] 166. Protocol: "preload-models" command
- [ ] 167. Protocol: "set-capture-mode" command
- [ ] 168. Protocol: "models.phase.loaded" event
- [ ] 169. Protocol: "preview.mesh.ready" event
- [ ] 170. Protocol: "capture.frame.processed" event

---

## E. Server API Endpoints (50 items)

### E1. Upload + Streaming (12)
- [ ] 171. POST /sessions/:id/upload-urls returns pre-signed R2 PUT URLs
- [ ] 172. Pre-signed URLs scoped to session + frame index
- [ ] 173. Upload-urls uses @aws-sdk/client-s3 + s3-request-presigner
- [ ] 174. Upload-urls requires auth (requireApiKey middleware)
- [ ] 175. GET /jobs/:id/stream returns text/event-stream
- [ ] 176. SSE accepts auth via ?token= query param
- [ ] 177. SSE heartbeat every 15s
- [ ] 178. SSE double-cleanup guard (let cleaned = false)
- [ ] 179. POST /warmup returns 202, warms models in background
- [ ] 180. Warmup uses MODE_MODELS mapping (quick/standard/ultra)
- [ ] 181. GET /cache/:contentHash returns cached result or 404
- [ ] 182. Cache TTL: 30 days

### E2. Embeddings + Batch (12)
- [ ] 183. POST /jobs/reconstruct/from-embeddings with HMAC verification
- [ ] 184. HMAC covers full payload (arcfaceEmbedding + flameParams + headPose)
- [ ] 185. HMAC uses crypto.timingSafeEqual (timing-safe)
- [ ] 186. SESSION_HMAC_SECRET required (rejects if unset)
- [ ] 187. Validates 512-dim ArcFace, 236-dim FLAME
- [ ] 188. Requires >= 3 face crops for texture
- [ ] 189. POST /jobs/batch with priority + webhook + per-org limits
- [ ] 190. GET /jobs/batch/:id returns status
- [ ] 191. Batch concurrency released in .finally() (no leak)
- [ ] 192. MAX_QUEUE_DEPTH = 100
- [ ] 193. MAX_ORG_CONCURRENCY = 10
- [ ] 194. Batch requires auth (requireApiKey)

### E3. Consent + Keys (14)
- [ ] 195. POST /v1/consent records consent
- [ ] 196. GET /v1/consent returns current state
- [ ] 197. DELETE /v1/consent/:type revokes (soft delete with revokedAt)
- [ ] 198. Validates consentType (analytics/marketing/geo_tracking)
- [ ] 199. POST /v1/keys creates new key, returns raw once
- [ ] 200. GET /v1/keys lists masked keys (****)
- [ ] 201. DELETE /v1/keys/:id revokes key
- [ ] 202. PUT /v1/keys/:id updates name/permissions
- [ ] 203. Key format: ak_{live|test}_{32hex}
- [ ] 204. Keys stored as SHA256 hash (never raw)
- [ ] 205. Keys CRUD requires auth
- [ ] 206. Revoked keys filtered from GET list
- [ ] 207. Key creation returns 201 status
- [ ] 208. 404 returned for non-existent key operations

### E4. Server Infrastructure (12)
- [ ] 209. runBatchInference() concatenates into single batch tensor
- [ ] 210. runBatchInference() splits outputs back
- [ ] 211. runBatchInference() updates lastUsed for LRU
- [ ] 212. warmModels(mode) pre-loads sessions
- [ ] 213. evictIdleSessions() removes after 60s idle
- [ ] 214. LRU interval every 30s
- [ ] 215. runInference() updates lastUsed
- [ ] 216. preloadCoreModels() validates manifest
- [ ] 217. setManifestVersion() tracks version
- [ ] 218. extractFloat32() simplified (no redundant ternary)
- [ ] 219. computeArcFaceEmbedding() L2 normalizes
- [ ] 220. computeMicaShape() returns 300-dim shape

---

## F. Mistral QA Tools (30 items)

### F1. Existing Tools (13)
- [ ] 221. check_angle_coverage
- [ ] 222. assess_image_quality
- [ ] 223. request_more_photos
- [ ] 224. get_reconstruction_metrics
- [ ] 225. compare_identity_embeddings
- [ ] 226. inspect_texture_quality
- [ ] 227. check_landmark_stability
- [ ] 228. suggest_retry_params
- [ ] 229. compare_pre_post_conform
- [ ] 230. measure_regional_drift
- [ ] 231. describe_to_flame_params
- [ ] 232. emit_decision
- [ ] 233. escalate_to_human

### F2. Topology Tools — Reconstruction Stage (5)
- [ ] 234. check_hair_boundary with forehead/temples/nape params
- [ ] 235. check_ear_geometry with side: left/right/both
- [ ] 236. check_neck_transition with bodyTemplateId
- [ ] 237. check_uv_seams with textureType + maxSeamPixels
- [ ] 238. check_normal_continuity with lightDirections

### F3. Post-Conform Tools (6)
- [ ] 239. check_teeth_topology — conformJobId REQUIRED (post-conform only)
- [ ] 240. check_eyelid_closure with blendshapesToTest + maxIntersectionMm
- [ ] 241. test_blendshape_range with testWeights + blendshapeGroups
- [ ] 242. check_mesh_watertight with toleranceMm
- [ ] 243. check_lod_consistency with lodLevels + maxIdentityDriftPerLOD
- [ ] 244. visual_qa_render — PREMIUM note, renderAngles, evaluationCriteria

### F4. Tool Registration (6)
- [ ] 245. topologyTools imported into reconstructionTools
- [ ] 246. conformQATools imported into postConformTools
- [ ] 247. allTools includes both arrays
- [ ] 248. Total tools: 13 existing + 5 topology + 6 conform = 24
- [ ] 249. emitDecision in every tool group
- [ ] 250. escalateToHuman in every tool group

---

## G. Native SDKs (30 items)

### G1. Unity SDK — C# (12)
- [ ] 251. UPM package.json with glTFast 6.0.0
- [ ] 252. AvatarEditorBase abstract with Show/Hide/TriggerExport
- [ ] 253. AvatarInfo data class with url, urlType, avatarId, FLAME params
- [ ] 254. ReceiveAvatarMessage() parses SDKMessage JSON
- [ ] 255. OnAvatarReceived UnityEvent<AvatarInfo>
- [ ] 256. OnAvatarLoaded UnityEvent<Transform>
- [ ] 257. AvatarEditorWebGL uses DllImport to WebHelper.jslib
- [ ] 258. WebHelper.jslib creates iframe + postMessage listener
- [ ] 259. AvatarDownloader uses glTFast GltfAsset.Load()
- [ ] 260. HumanoidAvatarBuilder maps 40+ bones to HumanBodyBones
- [ ] 261. AvatarBuilder.BuildHumanAvatar() for Mecanim
- [ ] 262. Shadows enabled on loaded renderers

### G2. iOS SDK — Swift (8)
- [ ] 263. WKWebView + WKScriptMessageHandler bridge
- [ ] 264. JS bridge: window.webkit.messageHandlers.morphazeListener
- [ ] 265. Filters by source: "morphaze-avatar-sdk"
- [ ] 266. Parses avatar.exported with url, urlType, avatarId
- [ ] 267. AvatarEditorDelegate protocol
- [ ] 268. Camera permission via WKUIDelegate
- [ ] 269. triggerExport() sends postMessage
- [ ] 270. Headless mode via URL query param

### G3. Android SDK — Kotlin (10)
- [ ] 271. WebViewCompat.addWebMessageListener (modern API)
- [ ] 272. Fallback to addJavascriptInterface
- [ ] 273. Firebase redirect workaround
- [ ] 274. Chrome Mobile UA override
- [ ] 275. Camera permission (Manifest + runtime)
- [ ] 276. RESULT_OK with extras
- [ ] 277. Back button: webView.goBack()
- [ ] 278. WebView destroyed in onDestroy()
- [ ] 279. Handles morphaze-avatar-sdk source filtering
- [ ] 280. JSON parsing for avatar.exported event

---

## H. SaaS Observability (50 items)

### H1. Event Context (15)
- [ ] 281. EventContext interface with orgId, projectId, apiKeyId
- [ ] 282. EventContext has correlationId
- [ ] 283. EventContext has tier, mode, captureMode
- [ ] 284. EventContext has sdkType, sdkVersion
- [ ] 285. EventContext has GeoInfo (country, isEU, region, city, company)
- [ ] 286. EventContext has analyticsConsent boolean
- [ ] 287. EventContext has tokensUsed, quotaRemaining, isBillable
- [ ] 288. generateCorrelationId() uses crypto.randomBytes
- [ ] 289. isEUCountry() covers 31 countries (27 EU + 3 EEA + UK)
- [ ] 290. contextMiddleware extracts all SDK headers
- [ ] 291. contextMiddleware sets X-Correlation-ID response header
- [ ] 292. contextMiddleware gates geo on consent (EU check)
- [ ] 293. contextMiddleware tracks requestDurationMs via res.on('finish')
- [ ] 294. No dynamic require() in ESM module (static imports only)
- [ ] 295. analyticsConsent populated from X-Consent-Analytics header

### H2. Rate Limiting + Quota (12)
- [ ] 296. Token bucket: free(10/0.5), pro(50/5), enterprise(200/20)
- [ ] 297. Endpoint grouping: reconstruct, conform, batch, generate, general
- [ ] 298. 429 response with retryAfterMs
- [ ] 299. X-RateLimit-Remaining header
- [ ] 300. X-RateLimit-Limit header
- [ ] 301. Retry-After header
- [ ] 302. Quota only checks billable endpoints (POST reconstruct/conform/generate)
- [ ] 303. 402 Payment Required when quota exceeded
- [ ] 304. X-Quota-Remaining header
- [ ] 305. Quota increment deferred to res.on('finish') (rollback-safe)
- [ ] 306. Quota skips non-POST methods
- [ ] 307. Plan defaults: free=100, pro=6000, enterprise=50000

### H3. Segment Analytics (10)
- [ ] 308. GDPR gate: ctx.geo?.isEU && !ctx.analyticsConsent → skip
- [ ] 309. trackEvent sends to Segment with org-level userId
- [ ] 310. Events include orgId, projectId, tier, mode, captureMode
- [ ] 311. Events include sdkType, sdkVersion, country, company
- [ ] 312. IP anonymized (0.0.0.0) when no geo consent
- [ ] 313. identifyOrg() for org traits
- [ ] 314. flushAnalytics() for graceful shutdown
- [ ] 315. Handles missing SEGMENT_WRITE_KEY gracefully (no crash)
- [ ] 316. Handles missing @segment/analytics-node (no crash)
- [ ] 317. 12 event types defined in plan (sdk.initialized through quota.exceeded)

### H4. Consent Management (8)
- [ ] 318. POST /consent validates consentType
- [ ] 319. GET /consent returns active consents
- [ ] 320. DELETE /consent/:type soft-revokes (sets revokedAt)
- [ ] 321. Valid types: analytics, marketing, geo_tracking
- [ ] 322. Consent audited with IP + userAgent
- [ ] 323. SDK setAnalyticsConsent() calls POST /consent
- [ ] 324. SDK captureMode settable
- [ ] 325. SDK correlationId settable

### H5. Stripe Billing (5)
- [ ] 326. createStripeCustomer() with org metadata
- [ ] 327. createCheckoutSession() with subscription mode
- [ ] 328. reportUsage() for overage metering
- [ ] 329. handleStripeWebhook() covers 4 event types
- [ ] 330. Webhook signature verified with try/catch + empty secret guard

---

## I. Prisma Schema (20 items)

- [ ] 331. ApiKey model with keyHash @unique, permissions[], rateLimitTier
- [ ] 332. ApiKey has org + project relations (bidirectional)
- [ ] 333. ApiUsageEvent append-only with 3 indices
- [ ] 334. ApiUsageEvent denormalized orgId/projectId (documented)
- [ ] 335. GeoEvent with country + consent indices
- [ ] 336. RateLimitBucket with tokens Float, refillRate Float
- [ ] 337. MonthlyQuota with @@unique([orgId, periodStart])
- [ ] 338. MonthlyQuota has org relation
- [ ] 339. AnalyticsConsent with orgId + consentType index
- [ ] 340. Organization extended: stripeCustomerId @unique
- [ ] 341. Organization extended: stripeSubscriptionId
- [ ] 342. Organization extended: analyticsConsent Boolean
- [ ] 343. Organization extended: geoTrackingConsent Boolean
- [ ] 344. Organization has apiKeys ApiKey[] relation
- [ ] 345. Organization has monthlyQuotas MonthlyQuota[] relation
- [ ] 346. Project has apiKeys ApiKey[] back-reference
- [ ] 347. Prisma schema validates without errors
- [ ] 348. No broken relations (all bidirectional)
- [ ] 349. All new models have appropriate @default values
- [ ] 350. All timestamp fields use @default(now()) or @updatedAt
