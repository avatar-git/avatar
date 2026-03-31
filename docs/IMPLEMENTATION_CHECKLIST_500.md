# Avatar Platform — 500-Item Implementation Verification Checklist

**Generated:** 2026-03-29 | **Coverage:** End-to-end across all 3 months + SaaS + Security + Privacy + Performance

---

## SECTION 1: EXPORT NOTEBOOK & ML PIPELINE (Items 1-80)

### ONNX Export Core (1-20)
- [ ] 1. All 21 exporters import without error
- [ ] 2. All 21 exporters pass preflight with weights present
- [ ] 3. `safe_load_state_dict` reports >98% coverage for every model
- [ ] 4. No `strict=False` without coverage logging anywhere in codebase
- [ ] 5. DECA coarse MBV2: output shape (1,236), no NaN
- [ ] 6. DECA coarse R50: output shape (1,236), no NaN
- [ ] 7. DECA detail encoder: output shape (1,128)
- [ ] 8. DECA detail decoder: output shape (1,1,256,256)
- [ ] 9. 3DDFA: output shape (1,62)
- [ ] 10. BiSeNet: output shape (1,19,512,512)
- [ ] 11. ArcFace: output shape (1,512)
- [ ] 12. InsightFace det: copies and validates without error
- [ ] 13. MICA mapping: output shape (1,300) from input (1,512)
- [ ] 14. SMIRK 3 encoders: pose(1,6), shape(1,300), expression(1,55)
- [ ] 15. GFPGAN: output shape (1,3,512,512)
- [ ] 16. EMOCA: introspected outsize matches checkpoint
- [ ] 17. SPECTRE: loads from archive, output (1,236)
- [ ] 18. Audio2Face: copies ONNX + config + data without error
- [ ] 19. VOCA: TF1 checkpoint detected and converted
- [ ] 20. FLAME data: all binary arrays exported with correct dtypes

### Architecture Fidelity (21-35)
- [ ] 21. DECA ResnetEncoder matches vendor/DECA/decalib/models/encoders.py exactly
- [ ] 22. MICA MappingNetwork matches vendor/MICA/models/generator.py (z_dim=512, hidden=2)
- [ ] 23. SMIRK uses tf_mobilenetv3_small_minimal_100 for pose (NOT mobilenetv2_120d)
- [ ] 24. SMIRK uses tf_mobilenetv3_large_minimal_100 for shape and expression
- [ ] 25. EMOCA uses same ResnetEncoder as DECA with introspected outsize
- [ ] 26. DetailGenerator matches vendor/DECA/decalib/models/decoders.py (5 upsample blocks)
- [ ] 27. ResNet50Backbone has Bottleneck[3,4,6,3] layer config
- [ ] 28. DECA MBV2 variant uses MobileNetV2 backbone (NOT ResNet50)
- [ ] 29. FLAME param layout documented: shape[0:100], tex[100:150], expr[150:200], pose[200:206], cam[206:209], light[209:236]
- [ ] 30. SMIRK output layout in _meta.json: pose[0:3]+cam[3:6], shape[0:300], expr[0:50]+eyelid[50:52]+jaw[52:55]
- [ ] 31. MICA skip connections disabled for hidden=2 (matches vendor)
- [ ] 32. DECA detail LATENT_DIM = 128 + 50 + 3 = 181
- [ ] 33. All FLAME-producing models use same 236-dim param layout
- [ ] 34. BFM→FLAME conversion matrix shape matches 3DDFA output dims
- [ ] 35. FLAME converter handles chumpy arrays via `_to_numpy()`

### Optimization & Quantization (36-50)
- [ ] 36. Browser models: ORT optimization applied (tier-aware)
- [ ] 37. Server models: ORT ORT_ENABLE_ALL applied
- [ ] 38. Data models: optimization skipped
- [ ] 39. FP16 variants produced for all browser-tier models
- [ ] 40. INT8 variants produced for WASM-target models
- [ ] 41. INT4 quantization available (onnxruntime >= 1.18)
- [ ] 42. FP16 size ~50% of FP32 for each model
- [ ] 43. INT8 size ~25% of FP32 for each model
- [ ] 44. onnxsim NOT used (ORT subsumes it) — only ORT optimization
- [ ] 45. No temp files left after optimization (.opt.onnx, .tmp.onnx cleaned up)
- [ ] 46. Benchmark data in manifest for every ONNX artifact
- [ ] 47. Benchmark runs 3 warmup + 10 timed iterations minimum
- [ ] 48. GPU memory profiling runs at batch=1,4,8,16,24
- [ ] 49. vram_per_image_mb estimated from batch scaling
- [ ] 50. Shader hints (.shader_hints.json) generated for all browser models

### Batch & Validation (51-65)
- [ ] 51. Batch inference validated at batch=1,8,24 for all dynamic-axis models
- [ ] 52. max_tested_batch stored in manifest per model
- [ ] 53. Static-batch models correctly skip batch test
- [ ] 54. Validation Layer 1 (export integrity): onnx.checker passes for all
- [ ] 55. Validation Layer 2 (load integrity): coverage >98% for all
- [ ] 56. Validation Layer 3 (parity): max_diff < 1e-4 for all PyTorch exports
- [ ] 57. Validation Layer 4 (semantic): no NaN/Inf, correct output dims
- [ ] 58. Validation Layer 5 (downstream): FLAME forward deferred but documented
- [ ] 59. Validation Layer 6 (EP): WASM/WebGPU problematic ops detected
- [ ] 60. Semantic checks cover all 21 exporters (not just 5)
- [ ] 61. Golden test inputs directory exists with face crops
- [ ] 62. Validation report generated as JSON + Markdown
- [ ] 63. EP compatibility: no Loop/Scan/If ops in browser models
- [ ] 64. EP compatibility: Resize ops flagged for WASM
- [ ] 65. Batch validation results stored in manifest_entry['batch_info']

### New Exporters — Month 1 (66-80)
- [ ] 66. ARKit mapper: output shape (1,52) from input (1,53)
- [ ] 67. ARKit mapper: all 52 blendshape names match Apple spec
- [ ] 68. ARKit mapper: heuristic init sets jawOpen, jawLeft, jawRight correctly
- [ ] 69. ARKit mapper: calibration weights load if present
- [ ] 70. ARKit mapper: arkit_blendshape_names.json exported with input_layout
- [ ] 71. Viseme mapper: output shape (1,15) from input (1,52)
- [ ] 72. Viseme mapper: all 15 OVR viseme names correct
- [ ] 73. Viseme mapper: softmax activation produces valid probability distribution
- [ ] 74. Viseme mapper: viseme_names.json exported with standard label
- [ ] 75. VRM exporter: produces valid GLB with VRM 1.0 extensions
- [ ] 76. VRM exporter: 18 expression presets defined (happy, angry, sad, etc.)
- [ ] 77. VRM exporter: humanoid bone hierarchy (hips→spine→neck→head)
- [ ] 78. VRM exporter: vrm_expression_presets.json exported with meta
- [ ] 79. VRM exporter: vrm_bone_mapping.json exported
- [ ] 80. Registry: 21+ exporters, all with max_batch, streaming_compatible, warmup_time_ms

---

## SECTION 2: MANIFEST & R2 UPLOAD (Items 81-120)

### Manifest Schema (81-100)
- [ ] 81. SHA256 hash for every artifact in manifest
- [ ] 82. manifest_version field with major/minor/format
- [ ] 83. run_id matches config output_root name
- [ ] 84. environment snapshot: python, torch, onnx, onnxruntime versions
- [ ] 85. param_layout for DECA/EMOCA/SPECTRE models
- [ ] 86. benchmark data: median_ms, p95_ms, provider per artifact
- [ ] 87. quantization_variants list for browser models
- [ ] 88. max_batch from batch validation per artifact
- [ ] 89. streaming_compatible flag per artifact
- [ ] 90. precache_phase per artifact
- [ ] 91. dependency_check.status = 'clean' when all deps exported
- [ ] 92. precache_strategy maps phase→filename list
- [ ] 93. capture_mode_coverage shows all 4 modes as ready
- [ ] 94. upload_contract.embeddings_only defines per_frame_fields
- [ ] 95. upload_contract.embeddings_only.security.hmac_required = true
- [ ] 96. upload_contract.raw_images defines max_size_px and format
- [ ] 97. license field set for every artifact
- [ ] 98. source_checkpoint path recorded
- [ ] 99. opset version = 17 for all ONNX artifacts
- [ ] 100. JSON serialization handles numpy arrays via default=str

### R2 Upload (101-120)
- [ ] 101. Cache-Control: 'public, max-age=31536000, immutable' on every upload
- [ ] 102. ContentType set correctly (application/octet-stream for ONNX)
- [ ] 103. TransferConfig with max_concurrency=10
- [ ] 104. Parallel upload via ThreadPoolExecutor(max_workers=10)
- [ ] 105. Post-upload ETag verification (size check)
- [ ] 106. Differential upload: unchanged files use copy_object
- [ ] 107. Manifest uploaded AFTER all artifacts
- [ ] 108. Promotion: releases/current.json updated atomically
- [ ] 109. Rollback: releases/previous.json preserved before promotion
- [ ] 110. Directory structure: browser/ server/ mobile/ unreal/ bundles/
- [ ] 111. Capture mode bundles: selfie_quick.tar.gz, selfie_full.tar.gz, chat_realtime.tar.gz
- [ ] 112. Bundle contents match capture_mode_requirements
- [ ] 113. Dry-run mode: no actual upload, prints plan
- [ ] 114. Upload errors don't block other artifacts (continue on failure)
- [ ] 115. _get_client() thread-safe (or single-threaded init)
- [ ] 116. Tar bundle validated before upload (not truncated)
- [ ] 117. MD5 hash computed via streaming (not read_bytes on 100MB+ files)
- [ ] 118. R2 bucket name matches between upload.py and notebook Cell 7
- [ ] 119. R2 credentials: Colab Secrets → .env.r2 → env vars (priority chain)
- [ ] 120. Promotion pointer includes promoted_at timestamp

---

## SECTION 3: SDK CLIENT (Items 121-180)

### Core API Methods (121-140)
- [ ] 121. createSession() sends POST /sessions with mode
- [ ] 122. uploadFrame() sends multipart with correct headers
- [ ] 123. uploadFramesBatch() uses 6 parallel pre-signed URL uploads
- [ ] 124. startReconstruction() sends POST /jobs/reconstruct
- [ ] 125. startConform() sends POST /jobs/metahuman/conform
- [ ] 126. getJobStatus() returns current job state
- [ ] 127. getAssets() returns signed URLs with expiry
- [ ] 128. waitForCompletion() polls with configurable interval
- [ ] 129. waitForCompletion() respects timeout (default 300s)
- [ ] 130. streamJob() opens EventSource, receives progress/preview/complete
- [ ] 131. streamJob() closes EventSource on complete AND on error
- [ ] 132. streamJob() has explicit timeout (not infinite hang)
- [ ] 133. prewarm() fires POST /warmup without waiting for response
- [ ] 134. createAvatar() is one-call convenience (session→upload→recon→stream)
- [ ] 135. createAvatarAsync() returns jobId + webhook URL
- [ ] 136. createAvatarCached() checks content hash before processing
- [ ] 137. prepareImage() resizes to 1024px, WebP 0.85 quality
- [ ] 138. deleteUserData() sends DELETE /users/:id/data (GDPR)
- [ ] 139. generateFromDescription() sends text description to server
- [ ] 140. refineAvatar() sends refinement request

### Dynamic Config (141-150)
- [ ] 141. getConfig() fetches GET /v1/config
- [ ] 142. getConfig() caches result for client lifetime
- [ ] 143. refreshConfig() forces re-fetch
- [ ] 144. getAvailableTiers() returns string[] from config
- [ ] 145. getAvailableModes() returns string[] from config
- [ ] 146. CreateSessionOptions.mode accepts string (not just literal union)
- [ ] 147. CreateSessionOptions.outputTier accepts string
- [ ] 148. PlatformConfig type exported from SDK
- [ ] 149. TierConfig, ModeConfig, PlanConfig types exported
- [ ] 150. SDK constants (OutputTier, SessionMode) preserved for DX

### Headers & Tracking (151-165)
- [ ] 151. X-SDK-Type header sent on every request
- [ ] 152. X-SDK-Version header sent on every request
- [ ] 153. X-Correlation-ID sent (or server generates one)
- [ ] 154. X-Consent-Analytics sent based on consent state
- [ ] 155. X-Capture-Mode sent when captureMode is set
- [ ] 156. Authorization: Bearer {apiKey} on every request
- [ ] 157. Response X-Correlation-ID propagated back from server
- [ ] 158. Response X-RateLimit-Remaining readable
- [ ] 159. Response X-Quota-Remaining readable
- [ ] 160. SDK_VERSION constant matches package.json version
- [ ] 161. Event callback (onEvent) fires for every SDK action
- [ ] 162. Events include timestamp in ISO 8601
- [ ] 163. analyticsConsent flag gates Segment tracking
- [ ] 164. setAnalyticsConsent() persists to server via POST /consent
- [ ] 165. AbortController cleanup in finally blocks

### Error Handling (166-180)
- [ ] 166. AvatarAPIError thrown for non-2xx responses
- [ ] 167. AvatarAPIError includes status, code, message, body
- [ ] 168. AvatarTimeoutError thrown for AbortError
- [ ] 169. 429 rate limit response includes retryAfterMs
- [ ] 170. 402 quota exceeded response includes used/limit
- [ ] 171. Network errors don't crash the SDK (caught and re-thrown)
- [ ] 172. FormData construction handles both Blob and Buffer
- [ ] 173. JSON parse errors on response don't crash (catch + empty object)
- [ ] 174. 204 No Content returns empty object (not parse error)
- [ ] 175. Timeout timer always cleared in finally
- [ ] 176. EventSource errors don't leave dangling connections
- [ ] 177. BatchClient errors per-item don't fail entire batch
- [ ] 178. Content hash computed via crypto.subtle.digest (WebCrypto)
- [ ] 179. HMAC signing for embeddings uses session secret
- [ ] 180. SDK doesn't store API key in localStorage (security)

---

## SECTION 4: SDK EDITOR / IFRAME (Items 181-220)

### PostMessage Security (181-195)
- [ ] 181. event.origin validated against config.url origin
- [ ] 182. Wildcard "*" NOT used in sendMessage (explicit origin)
- [ ] 183. AvatarSDKMessage.source checked before processing
- [ ] 184. Unknown eventNames ignored (no default handler)
- [ ] 185. iframe allow="camera; microphone" set
- [ ] 186. iframe sandbox NOT set (would break camera access)
- [ ] 187. destroy() removes message event listener
- [ ] 188. destroy() removes iframe from DOM
- [ ] 189. destroy() clears all internal listeners
- [ ] 190. export() timeout (30s) prevents dangling promise
- [ ] 191. export() removes listeners after resolve/reject
- [ ] 192. on()/off() correctly manage Set<callback>
- [ ] 193. postMessage protocol versioned (source field)
- [ ] 194. Incoming commands validated (type field required)
- [ ] 195. No eval() or innerHTML from postMessage data

### Embed Widget (196-220)
- [ ] 196. App.tsx: parses URL params (key, mode, tier, theme, headless, locale)
- [ ] 197. App.tsx: sends editor.loaded on mount
- [ ] 198. CaptureFlow: requests camera with facingMode "user"
- [ ] 199. CaptureFlow: handles camera permission denial gracefully
- [ ] 200. CaptureFlow: mirrors video for selfie (scaleX(-1))
- [ ] 201. CaptureFlow: captures at max 1024px (not full camera resolution)
- [ ] 202. CaptureFlow: WebP compression at 0.85 quality
- [ ] 203. CaptureFlow: stops camera tracks on unmount
- [ ] 204. CaptureFlow: shows angle guide per mode (1/3/24)
- [ ] 205. CaptureFlow: face outline overlay for framing
- [ ] 206. CaptureFlow: progress dots for multi-frame capture
- [ ] 207. Preview3D: loads GLB via useGLTF
- [ ] 208. Preview3D: orbit controls with zoom limits
- [ ] 209. Preview3D: studio lighting environment
- [ ] 210. Preview3D: retake and export buttons
- [ ] 211. ExportPanel: GLB/VRM/FBX format options
- [ ] 212. useParentComms: detects parent origin from referrer
- [ ] 213. useParentComms: validates incoming message origin
- [ ] 214. useParentComms: cleans up event listener on unmount
- [ ] 215. Embed: dark theme default, respects ?theme=light
- [ ] 216. Embed: uploads via pre-signed R2 URLs (not through API server)
- [ ] 217. Embed: polls job or uses SSE for completion
- [ ] 218. Embed: sends avatar.exported event to parent with GLB URL
- [ ] 219. Embed: sends editor.error on failure with code + message
- [ ] 220. Embed: Vite builds to single embed.js bundle

---

## SECTION 5: SERVER API & MIDDLEWARE (Items 221-300)

### Auth & Context (221-240)
- [ ] 221. Auth middleware validates API key format (starts with ak_)
- [ ] 222. Auth middleware extracts orgId from key lookup
- [ ] 223. Auth middleware rejects missing/invalid keys with 401
- [ ] 224. Context middleware builds EventContext from every request
- [ ] 225. Context middleware extracts SDK headers (type, version, capture mode)
- [ ] 226. Context middleware generates correlation ID if missing
- [ ] 227. Context middleware extracts geo from CF-IPCountry header
- [ ] 228. Context middleware gates city/region/company behind consent
- [ ] 229. Context middleware tracks request duration via res.on('finish')
- [ ] 230. Context middleware sets X-Correlation-ID response header
- [ ] 231. Rate limit middleware: token bucket refill based on elapsed time
- [ ] 232. Rate limit middleware: 429 with Retry-After header
- [ ] 233. Rate limit middleware: X-RateLimit-Remaining, X-RateLimit-Limit headers
- [ ] 234. Rate limit middleware: per-org, per-endpoint-group bucketing
- [ ] 235. Rate limit middleware: free/pro/enterprise tiers configured
- [ ] 236. Quota middleware: only checks on billable POST endpoints
- [ ] 237. Quota middleware: 402 with used/limit when exceeded
- [ ] 238. Quota middleware: X-Quota-Remaining header
- [ ] 239. Quota middleware: overage allowed for pro/enterprise plans
- [ ] 240. Quota middleware: per-org, per-billing-period tracking

### API Endpoints (241-280)
- [ ] 241. POST /sessions creates capture session with mode/tier
- [ ] 242. POST /sessions/:id/frames/:index handles multipart upload
- [ ] 243. POST /sessions/:id/upload-urls returns N pre-signed R2 PUT URLs
- [ ] 244. POST /jobs/reconstruct starts pipeline, returns 202 + jobId
- [ ] 245. POST /jobs/reconstruct/streaming starts processing as images arrive
- [ ] 246. POST /jobs/reconstruct/from-embeddings accepts HMAC-signed embeddings
- [ ] 247. POST /jobs/metahuman/conform submits to Unreal worker
- [ ] 248. GET /jobs/:id returns status + progress + steps + QA
- [ ] 249. GET /jobs/:id/stream returns SSE text/event-stream
- [ ] 250. SSE: progress events at 15/30/60/90%
- [ ] 251. SSE: preview events with R2 URL at 30/60/90%
- [ ] 252. SSE: complete event closes connection
- [ ] 253. SSE: error event closes connection
- [ ] 254. GET /assets/:id returns signed download URLs (1h expiry, NOT 24h)
- [ ] 255. POST /warmup pre-loads ONNX sessions for specified mode
- [ ] 256. GET /cache/:contentHash returns cached job if exists
- [ ] 257. POST /jobs/batch accepts array of items with webhook
- [ ] 258. GET /jobs/batch/:id returns batch status
- [ ] 259. POST /generate/from-description creates text-to-avatar job
- [ ] 260. POST /generate/refine refines existing avatar
- [ ] 261. DELETE /users/:id/data GDPR data deletion
- [ ] 262. GET /v1/config returns dynamic tiers/modes/plans
- [ ] 263. POST /consent records analytics consent
- [ ] 264. GET /consent returns current consent state
- [ ] 265. DELETE /consent/:type revokes consent
- [ ] 266. POST /keys creates new API key (returns raw key ONCE)
- [ ] 267. GET /keys lists org's API keys (hashed, not raw)
- [ ] 268. DELETE /keys/:id revokes API key
- [ ] 269. POST /conform/:id/retry retries with optional template swap
- [ ] 270. GET /conform/:id returns conform status + validation results
- [ ] 271. All endpoints return X-Correlation-ID
- [ ] 272. All endpoints return X-RateLimit-Remaining
- [ ] 273. All POST endpoints log ApiUsageEvent
- [ ] 274. Billable endpoints increment MonthlyQuota
- [ ] 275. Billable endpoints report to Stripe usage records
- [ ] 276. All error responses include code + message + correlationId
- [ ] 277. 400 for invalid request body
- [ ] 278. 401 for missing/invalid API key
- [ ] 279. 402 for quota exceeded
- [ ] 280. 429 for rate limit exceeded

### Pipeline & Inference (281-300)
- [ ] 281. Identity fusion: trimmed mean with outlier rejection
- [ ] 282. Identity fusion: validates usableResults.length >= 1
- [ ] 283. Identity fusion: expression dims NOT swapped with texture
- [ ] 284. ONNX session pool: no double-load race condition
- [ ] 285. ONNX session pool: LRU eviction after 60s idle
- [ ] 286. ONNX session pool: release errors logged (not silently caught)
- [ ] 287. Batch inference: B=8 chunks for 24-image mode
- [ ] 288. GFPGAN quality gate: skip for ultra mode / high-quality input
- [ ] 289. Progressive previews at 30/60/90% completion
- [ ] 290. Package assembly: uploads mesh + textures + params to R2
- [ ] 291. Package assembly: generates flame_params_236.json
- [ ] 292. Package assembly: generates arcface_embedding_512.json
- [ ] 293. Package assembly: Mixamo bone names in GLB skeleton
- [ ] 294. Conform: state machine initialized synchronously
- [ ] 295. Conform: retry limit (max 3) enforced
- [ ] 296. Mistral QA: 30s timeout on API call (AbortSignal)
- [ ] 297. Mistral QA: hard rules run first (~5ms), LLM only if borderline
- [ ] 298. Mistral QA: async mode for standard tier (deliver first, QA background)
- [ ] 299. Mistral QA: all 13 existing tools have implementations in tool-gateway
- [ ] 300. Webhook delivery: HMAC-SHA256 with non-empty secret

---

## SECTION 6: BROWSER / ML RUNTIME (Items 301-350)

### Model Loading (301-320)
- [ ] 301. Progressive loading: Phase 1 (det+tddfa+flame) loads first
- [ ] 302. Progressive loading: Phase 2 (deca_mbv2) loads during camera preview
- [ ] 303. Progressive loading: Phase 3 (arcface+bisenet) loads on demand
- [ ] 304. Variant selection: WebGPU → FP16, WASM → INT8, fallback → FP32
- [ ] 305. Browser tier detection: A (8GB+WebGPU), B (4GB), C (low-end)
- [ ] 306. Forbidden model check: MICA/GFPGAN/DECA_R50 blocked in browser
- [ ] 307. ONNX session created with correct EP (WebGPU > WebGL > WASM)
- [ ] 308. Failed session creation doesn't leak model buffer
- [ ] 309. Session.release() called on dispose
- [ ] 310. Model URLs fetched from R2 with Cache API interception
- [ ] 311. Service Worker pre-caches Phase 1 models on install
- [ ] 312. Service Worker serves models from cache on fetch
- [ ] 313. Service Worker cleans old release caches on activate
- [ ] 314. IndexedDB stores models persistently (survives cache eviction)
- [ ] 315. IndexedDB checks releaseId before returning cached model
- [ ] 316. <link rel="preconnect"> injected for R2 CDN domain
- [ ] 317. <link rel="prefetch"> injected for Phase 1 models
- [ ] 318. requestIdleCallback used for non-critical preloading
- [ ] 319. WebGPU adapter released if not used
- [ ] 320. ONNX Runtime Web version matches server ORT version

### Browser Inference (321-340)
- [ ] 321. DECA MBV2 inference <15ms on M1/RTX laptop
- [ ] 322. 3DDFA inference <10ms
- [ ] 323. Face detection inference <20ms
- [ ] 324. ArcFace inference <40ms
- [ ] 325. No NaN/Inf in any browser inference output
- [ ] 326. Input normalization matches training assumptions (ImageNet for ResNet)
- [ ] 327. Camera frame preprocessing: crop → resize → normalize → CHW
- [ ] 328. ml.worker.ts transfers ArrayBuffers (not copies)
- [ ] 329. faceRegionData buffer included in transfer list
- [ ] 330. Worker postMessage doesn't block main thread
- [ ] 331. FLAME forward pass: Rodrigues rotation handles near-zero angles
- [ ] 332. FLAME forward pass: shape params bounded to 300 dims max
- [ ] 333. FLAME forward pass: expression params bounded to 100 dims max
- [ ] 334. Three.js texture disposed on avatar reload (no 1MB leak)
- [ ] 335. Render loop stopped on dispose()
- [ ] 336. Canvas element removed from DOM on cleanup
- [ ] 337. WebGPU device lifecycle managed (create→use→destroy)
- [ ] 338. Browser RAM stays below 500MB during full inference chain
- [ ] 339. No console errors during normal operation
- [ ] 340. Fallback to WASM if WebGPU session creation fails

### Frame Quality (341-350)
- [ ] 341. Face detection confidence threshold: min 0.7
- [ ] 342. Face size ratio: face bbox > 30% of frame
- [ ] 343. Sharpness score computed (Laplacian variance)
- [ ] 344. Lighting balance checked (histogram spread)
- [ ] 345. Pose angle extracted from 3DDFA/MediaPipe
- [ ] 346. Quality score: 0.3*sharpness + 0.2*faceSize + 0.2*lighting + 0.15*visibility + 0.15*pose
- [ ] 347. Auto-reject below MIN_FRAME_QUALITY = 0.3
- [ ] 348. Quality feedback shown to user ("Move closer", "Better lighting")
- [ ] 349. 24-image mode: angle diversity checked (not all same pose)
- [ ] 350. Best frontal frame identified for detail encoder

---

## SECTION 7: SAAS INFRASTRUCTURE (Items 351-420)

### Database Schema (351-370)
- [ ] 351. Organization model: id, slug, planId, stripeCustomerId
- [ ] 352. Project model: orgId, accessToken, domainBinding
- [ ] 353. BillingPlan model: monthlyAvatars, overageRate, entitlements
- [ ] 354. BillingEvent model: append-only, eventType, isBillable
- [ ] 355. ApiKey model: keyHash (SHA256, never raw), permissions, rateLimitTier
- [ ] 356. ApiUsageEvent model: eventType, endpoint, durationMs, isBillable, tokensConsumed
- [ ] 357. GeoEvent model: country, region, city, company, consentGiven
- [ ] 358. RateLimitBucket model: orgId, tokens, maxTokens, refillRate
- [ ] 359. MonthlyQuota model: orgId, periodStart, avatarsCreated, avatarsLimit
- [ ] 360. AnalyticsConsent model: orgId, consentType, granted, grantedAt, revokedAt
- [ ] 361. ReconstructionJob: captureMode, sdkType, sdkVersion, correlationId, geoCountry
- [ ] 362. WebhookEndpoint model: orgId, url, secret, events[], active
- [ ] 363. WebhookDelivery model: eventId, httpStatus, durationMs, attemptNumber
- [ ] 364. MistralAuditEntry model: jobId, tool, decision, tokenUsage
- [ ] 365. Avatar model: userId index for avatar persistence
- [ ] 366. CaptureFrame model: quality metrics, head pose, MediaPipe landmarks
- [ ] 367. MetaHumanTemplate model: shape centroids, groom variants
- [ ] 368. AvatarExportJob model: format, platform, status
- [ ] 369. All timestamp fields use DateTime @default(now())
- [ ] 370. All indexes defined for query patterns (orgId+timestamp, etc.)

### Billing & Metering (371-390)
- [ ] 371. Stripe Customer created on org signup
- [ ] 372. Stripe Subscription for base plan (monthly)
- [ ] 373. Stripe Usage Record for overage (per avatar beyond quota)
- [ ] 374. Stripe webhook handler: invoice.paid, invoice.payment_failed
- [ ] 375. Free plan: 100 avatars/month, no credit card required
- [ ] 376. Pro plan: 6000 avatars/month, $0.15 overage
- [ ] 377. Enterprise plan: unlimited, custom pricing
- [ ] 378. Plan names/limits dynamically configurable (not hardcoded)
- [ ] 379. Billing reconciliation: drift detection per org per period
- [ ] 380. Billing adapter: database-agnostic interface
- [ ] 381. Billing adapter: null adapter logs warning (not silent pass)
- [ ] 382. Quota 80% warning event emitted
- [ ] 383. Quota 100% exceeded event emitted
- [ ] 384. Overage billing: only for plans with overageAllowed=true
- [ ] 385. Billing events: only avatar.created is billable
- [ ] 386. Non-billable events tracked but not charged
- [ ] 387. Entitlements: apiAccess, webSdk, unitySdk, unrealSdk, customBranding, metahumanConform
- [ ] 388. Entitlement check before premium features
- [ ] 389. Plan upgrade path: free → pro → enterprise
- [ ] 390. Plan downgrade: prorated credit

### Analytics & Consent (391-410)
- [ ] 391. Segment server-side: @segment/analytics-node initialized
- [ ] 392. Segment: userId = orgId (not end-user, privacy)
- [ ] 393. Segment: GDPR gate — no tracking for EU without consent
- [ ] 394. Segment: IP anonymized when no consent (0.0.0.0)
- [ ] 395. 12+ event types tracked (sdk.initialized, avatar.created, etc.)
- [ ] 396. Each event includes: orgId, projectId, tier, mode, captureMode, sdkType
- [ ] 397. Segment flush on process exit
- [ ] 398. Geo extraction: MaxMind or Cloudflare CF-IPCountry header
- [ ] 399. EU country detection: 27 EU + 3 EEA + UK
- [ ] 400. Consent API: POST /consent records consent
- [ ] 401. Consent API: GET /consent returns current state
- [ ] 402. Consent API: DELETE /consent/:type revokes
- [ ] 403. Consent audit trail: ipAddress, userAgent stored
- [ ] 404. Consent revocation: sets revokedAt, stops future tracking
- [ ] 405. GeoEvent: only stored when consent given (EU) or non-EU
- [ ] 406. Company detection: reverse DNS lookup (consent-gated)
- [ ] 407. Marketing queries: top countries, SDK distribution, capture mode popularity
- [ ] 408. Conversion funnel query: session → upload → create → export
- [ ] 409. B2B intelligence: company × country × avatar count
- [ ] 410. Data retention: ApiUsageEvent 90 days, GeoEvent 90 days

### Security (411-420)
- [ ] 411. API keys hashed (SHA256) before storage
- [ ] 412. Raw API key shown ONCE on creation (never again)
- [ ] 413. Tenant guard: fail-closed (deny by default)
- [ ] 414. R2 path scoping: {orgId}/* namespace enforced
- [ ] 415. Replay protection: JTI-based (consumed tokens tracked)
- [ ] 416. Tool tokens: HS256-signed, 5-minute TTL
- [ ] 417. Webhook HMAC: SHA256 with per-tenant secret
- [ ] 418. Webhook secret: validated non-empty (>8 chars)
- [ ] 419. Correlation ID: propagated across all service boundaries
- [ ] 420. Audit log: 31 security event types tracked

---

## SECTION 8: PRIVACY & COMPLIANCE (Items 421-450)

- [ ] 421. Face embeddings: biometric data, requires consent
- [ ] 422. Face embeddings: stored in R2 temp, session TTL only
- [ ] 423. Face embeddings: deleted after session expiry
- [ ] 424. GDPR right to erasure: DELETE /users/:id/data works
- [ ] 425. GDPR data portability: avatar export in standard format (GLB)
- [ ] 426. GDPR consent withdrawal: analytics stop immediately
- [ ] 427. CCPA: "Do Not Sell" — no third-party data sharing
- [ ] 428. BIPA (Illinois): explicit consent for biometric processing
- [ ] 429. Country from IP: not PII, collected always (legitimate interest)
- [ ] 430. City/region: consent required for EU
- [ ] 431. Company (reverse DNS): consent required for EU
- [ ] 432. Segment events: only with analytics consent
- [ ] 433. Stripe data: collected always (legal obligation)
- [ ] 434. Correlation IDs: collected always (legitimate interest), 30-day retention
- [ ] 435. No face photos stored permanently — only FLAME parameters
- [ ] 436. R2 presigned URLs: 1-hour expiry for downloads (not 24h)
- [ ] 437. No cross-tenant data access possible
- [ ] 438. SDK doesn't store biometric data in browser localStorage
- [ ] 439. On-device mode: photos never leave phone (FLAME params only)
- [ ] 440. HMAC on embeddings prevents identity spoofing
- [ ] 441. Privacy policy URL in SDK config
- [ ] 442. Cookie consent banner: only for web embed with EU users
- [ ] 443. Data processing agreement: available for enterprise customers
- [ ] 444. Sub-processor list: Supabase, Cloudflare R2, Stripe, Segment, Mistral
- [ ] 445. Data residency: R2 auto-selects nearest region
- [ ] 446. Encryption at rest: R2 encrypts by default
- [ ] 447. Encryption in transit: TLS 1.3 everywhere
- [ ] 448. No PII in logs (orgId yes, email no)
- [ ] 449. Audit log retained for compliance period
- [ ] 450. Data deletion: cascades through all related tables

---

## SECTION 9: MONTH 2 FEATURES (Items 451-490)

### Video-to-Avatar (451-460)
- [ ] 451. WebSocket endpoint accepts JPEG frames at 15fps
- [ ] 452. Per-frame DECA MBV2 inference <15ms
- [ ] 453. Running FLAME average with temporal smoothing (EMA, alpha=0.3)
- [ ] 454. Convergence detection: shape variance < threshold after N frames
- [ ] 455. SSE sends mesh updates to browser during streaming
- [ ] 456. After 5s (~75 frames): triggers full pipeline
- [ ] 457. Final avatar quality matches photo-based pipeline
- [ ] 458. Stream cleanup: WebSocket closed, GPU memory freed
- [ ] 459. EventContext: captureMode='video_stream'
- [ ] 460. Segment: stream.started, stream.converged, avatar.stream_created

### Avatar DNA (461-470)
- [ ] 461. blendAvatars(paramsA, paramsB, ratio) produces valid FLAME params
- [ ] 462. Ratio 0.0 = pure A, 1.0 = pure B
- [ ] 463. Smooth interpolation across 0→1 (no discontinuities)
- [ ] 464. Non-linear trait dominance: per-region blend weights
- [ ] 465. Trait attribution map returned (which features from which parent)
- [ ] 466. Blended avatar passes FLAME forward (valid mesh)
- [ ] 467. SDK method: blendAvatars(avatarIdA, avatarIdB, options)
- [ ] 468. Segment: avatar.blended (billable)
- [ ] 469. Blend UI: side-by-side slider in embed
- [ ] 470. Blended avatar exportable in all formats

### On-Device & Consistency (471-480)
- [ ] 471. CoreML conversion: from PyTorch traced model (NOT from ONNX)
- [ ] 472. TFLite conversion: static-shape ONNX → onnx2tf → TFLite FP16
- [ ] 473. CoreML models produce FLAME params matching server ±0.01
- [ ] 474. TFLite models produce FLAME params matching server ±0.01
- [ ] 475. Mobile upload: embeddings only (72KB, not 96MB photos)
- [ ] 476. Embeddings HMAC-signed with session secret
- [ ] 477. Server verifies HMAC before processing embeddings
- [ ] 478. Canonical FLAME identity stored per userId
- [ ] 479. Consistency: same person, different photos → cosine similarity >0.98
- [ ] 480. Canonical updated after each successful reconstruction

### Expression Transfer & Offline (481-490)
- [ ] 481. Expression extraction from source video via EMOCA/SMIRK
- [ ] 482. Expression applied to target avatar (keeping identity)
- [ ] 483. Real-time at 30fps via WebSocket
- [ ] 484. SDK method: transferExpression(sourceStream, targetAvatarId)
- [ ] 485. MockClient returns pre-computed responses (no network)
- [ ] 486. Mock server has sample GLBs in fixtures/
- [ ] 487. Mock server handles all SDK API endpoints
- [ ] 488. Offline mode detectable: navigator.onLine check
- [ ] 489. Queued uploads resume when network returns
- [ ] 490. Preview tier works fully offline (on-device DECA only)

---

## SECTION 10: MONTH 3 FEATURES (Items 491-500+)

### Editor & Body & Assets & Dashboard (491-500)
- [ ] 491. 3D editor: hair selector with preview thumbnails
- [ ] 492. 3D editor: clothing selector with auto-fit to SMPL-X body
- [ ] 493. 3D editor: body sliders (height, weight, proportions)
- [ ] 494. 3D editor: face sliders (FLAME parameter fine-tuning)
- [ ] 495. SMPL-X body model exported to ONNX (10 shape params)
- [ ] 496. Head (FLAME) + body (SMPL-X) merge at neck boundary
- [ ] 497. Asset manager: upload GLB → validate topology → retarget to body
- [ ] 498. Avatar CRUD: create → list → update → delete → 404
- [ ] 499. Dashboard: usage graphs from Segment + Postgres data
- [ ] 500. Stripe: test subscription → overage → invoice generated

---

**Total: 500 items across 10 sections.**

**Verification approach:**
- Automated: Items that can be unit/integration tested (1-80, 121-180, 221-300)
- Manual: Items requiring visual/UX verification (196-220, 491-500)
- Security audit: Items requiring penetration testing (181-195, 411-450)
- Compliance: Items requiring legal review (421-450)
