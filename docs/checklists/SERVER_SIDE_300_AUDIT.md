# Server-Side Job Completion Audit — 300 Items

**Target:** Verify R2 CDN, Supabase Postgres, and HuggingFace Space are fully operational.
**Generated:** 2026-03-29
**Scope:** Every uploaded artifact, every database table, every HF endpoint.

---

## SECTION 1: CLOUDFLARE R2 — RELEASE INTEGRITY (Items 1-100)

### 1A. Promotion & Versioning (1-10)
- [ ] 1. `releases/current.json` exists on R2
- [ ] 2. `current.json` contains valid JSON with `version` field
- [ ] 3. `current.json` contains `promoted_at` ISO timestamp
- [ ] 4. Version string matches export run ID format (YYYY-MM-DDTHH-MM-SS_profile)
- [ ] 5. `releases/previous.json` exists (or first-promotion note)
- [ ] 6. Promotion pointer resolves: `releases/{version}/manifest.json` exists
- [ ] 7. Manifest JSON is valid (json.loads succeeds)
- [ ] 8. Manifest `artifact_count` matches actual file count
- [ ] 9. Manifest `total_size_mb` within 5% of actual
- [ ] 10. Manifest `manifest_version.major` = 4

### 1B. Browser ONNX Models (11-30)
- [ ] 11. `browser/deca_coarse_mbv2.onnx` exists (~12MB)
- [ ] 12. `browser/deca_coarse_mbv2_fp16.onnx` exists (~6MB)
- [ ] 13. `browser/tddfa_mb1.onnx` exists (~13MB)
- [ ] 14. `browser/tddfa_mb1_fp16.onnx` exists (~6.5MB)
- [ ] 15. `browser/det_10g.onnx` exists (~16MB)
- [ ] 16. `browser/det_10g_fp16.onnx` exists (~8MB)
- [ ] 17. `browser/arcface_r50.onnx` exists (~174MB)
- [ ] 18. `browser/arcface_r50_fp16.onnx` exists (~87MB)
- [ ] 19. `browser/bisenet_face_parsing.onnx` exists (~53MB)
- [ ] 20. `browser/bisenet_face_parsing_fp16.onnx` exists (~26MB)
- [ ] 21. `browser/bfm_to_flame.bin` exists (~8KB)
- [ ] 22. `browser/bfm_to_flame_meta.json` exists
- [ ] 23. `browser/manifest.json` exists (copy of main manifest)
- [ ] 24. All browser ONNX have `CacheControl: immutable`
- [ ] 25. All browser ONNX have `ContentType: application/octet-stream`
- [ ] 26. FP16 files are ~50% size of FP32 counterparts
- [ ] 27. No zero-byte files in browser/
- [ ] 28. HeadObject succeeds for every browser file (no 404)
- [ ] 29. Browser total < 500MB (all models + variants)
- [ ] 30. SHA256 of each ONNX matches manifest hash

### 1C. Shader Hints (31-40)
- [ ] 31. `browser/deca_coarse_mbv2.shader_hints.json` exists
- [ ] 32. `browser/deca_coarse_mbv2_fp16.shader_hints.json` exists
- [ ] 33. `browser/tddfa_mb1.shader_hints.json` exists
- [ ] 34. `browser/tddfa_mb1_fp16.shader_hints.json` exists
- [ ] 35. `browser/det_10g.shader_hints.json` exists
- [ ] 36. `browser/det_10g_fp16.shader_hints.json` exists
- [ ] 37. `browser/arcface_r50.shader_hints.json` exists
- [ ] 38. `browser/bisenet_face_parsing.shader_hints.json` exists
- [ ] 39. All shader hints contain `op_types` array
- [ ] 40. All shader hints contain `max_tensor_size_mb` number

### 1D. FLAME Binary Data (41-72)
- [ ] 41. `browser/flame_data/v_template.bin` exists (60,276 bytes)
- [ ] 42. `browser/flame_data/faces.bin` exists (59,856 bytes)
- [ ] 43. `browser/flame_data/shapedirs.bin` exists (24,110,400 bytes)
- [ ] 44. `browser/flame_data/posedirs.bin` exists (2,169,936 bytes)
- [ ] 45. `browser/flame_data/J_regressor.bin` exists (100,460 bytes)
- [ ] 46. `browser/flame_data/weights.bin` exists (100,460 bytes)
- [ ] 47. `browser/flame_data/J.bin` exists (60 bytes — joint positions)
- [ ] 48. `browser/flame_data/kintree_table.bin` exists (40 bytes — bone tree)
- [ ] 49. `browser/flame_data/shapedirs_100.bin` exists (6,027,600 bytes)
- [ ] 50. `browser/flame_data/shapedirs_300.bin` exists (18,082,800 bytes)
- [ ] 51. `browser/flame_data/exprdirs_50.bin` exists (3,013,800 bytes)
- [ ] 52. `browser/flame_data/exprdirs_100.bin` exists (6,027,600 bytes)
- [ ] 53. `browser/flame_data/tex_mean.bin` exists (196,608 bytes)
- [ ] 54. `browser/flame_data/tex_tex_dir_128x128_50.bin` exists (9,830,400 bytes)
- [ ] 55. `browser/flame_data/manifest.json` exists with shapes+dtypes
- [ ] 56. `browser/flame_data/mask_face.bin` exists
- [ ] 57. `browser/flame_data/mask_lips.bin` exists
- [ ] 58. `browser/flame_data/mask_nose.bin` exists
- [ ] 59. `browser/flame_data/mask_eye_region.bin` exists
- [ ] 60. `browser/flame_data/mask_forehead.bin` exists
- [ ] 61. `browser/flame_data/mask_scalp.bin` exists
- [ ] 62. `browser/flame_data/mask_neck.bin` exists
- [ ] 63. `browser/flame_data/mask_boundary.bin` exists
- [ ] 64. `browser/flame_data/mask_left_ear.bin` exists
- [ ] 65. `browser/flame_data/mask_right_ear.bin` exists
- [ ] 66. `browser/flame_data/mask_left_eyeball.bin` exists
- [ ] 67. `browser/flame_data/mask_right_eyeball.bin` exists
- [ ] 68. `browser/flame_data/mask_left_eye_region.bin` exists
- [ ] 69. `browser/flame_data/mask_right_eye_region.bin` exists
- [ ] 70. `browser/flame_data/mp_landmark_indices.bin` exists (420 bytes)
- [ ] 71. `browser/flame_data/mp_lmk_bary_coords.bin` exists (1,260 bytes)
- [ ] 72. `browser/flame_data/mp_lmk_face_idx.bin` exists (420 bytes)

### 1E. Server ONNX Models (73-92)
- [ ] 73. `server/deca_coarse_r50.onnx` exists (~103MB)
- [ ] 74. `server/deca_detail_encoder.onnx` exists (~103MB)
- [ ] 75. `server/deca_detail_decoder.onnx` exists (~7MB)
- [ ] 76. `server/smirk_pose.onnx` exists (~1.7MB)
- [ ] 77. `server/smirk_shape.onnx` exists (~6.8MB)
- [ ] 78. `server/smirk_expression.onnx` exists (~5.9MB)
- [ ] 79. `server/smirk_pose_meta.json` exists with layout
- [ ] 80. `server/smirk_shape_meta.json` exists with layout
- [ ] 81. `server/smirk_expression_meta.json` exists with layout
- [ ] 82. `server/mica_mapping.onnx` exists (~1.7MB)
- [ ] 83. `server/gfpgan_v1.4.onnx` exists (~337MB)
- [ ] 84. `server/emoca_encoder.onnx` exists (~103MB)
- [ ] 85. `server/spectre_encoder.onnx` exists (~103MB)
- [ ] 86. `server/audio2face.onnx` exists (~724MB)
- [ ] 87. `server/arkit_blendshape_mapper.onnx` exists
- [ ] 88. `server/arkit_blendshape_names.json` exists (52 names)
- [ ] 89. `server/viseme_mapper.onnx` exists
- [ ] 90. `server/viseme_names.json` exists (15 names)
- [ ] 91. No zero-byte files in server/
- [ ] 92. All server files have CacheControl immutable

### 1F. Data Tier (93-97)
- [ ] 93. `data/flame_expression_basis_open.bin` exists (~24MB)
- [ ] 94. `data/flame_expression_basis_open_meta.json` exists
- [ ] 95. `data/avatar_template.vrm` exists (~183KB)
- [ ] 96. `data/vrm_bone_mapping.json` exists
- [ ] 97. `data/vrm_expression_presets.json` exists

### 1G. R2 Infrastructure (98-100)
- [ ] 98. Bucket `avatar-studio-assets` is accessible via HeadBucket
- [ ] 99. Total R2 objects ≥ 80 (current release + FLAME legacy)
- [ ] 100. Total R2 storage ~1.9 GB for current release

---

## SECTION 2: SUPABASE POSTGRES — SCHEMA & DATA (Items 101-200)

### 2A. Connection & Auth (101-110)
- [ ] 101. `DATABASE_URL` connects successfully (Prisma client)
- [ ] 102. `DIRECT_URL` connects (no pgbouncer)
- [ ] 103. `SUPABASE_SERVICE_ROLE_KEY` validates against Supabase API
- [ ] 104. `NEXT_PUBLIC_SUPABASE_URL` resolves (HTTPS)
- [ ] 105. `NEXT_PUBLIC_SUPABASE_ANON_KEY` returns valid JWT
- [ ] 106. RLS policies active on user-facing tables
- [ ] 107. Service role bypasses RLS
- [ ] 108. Connection pool not exhausted (max_connections check)
- [ ] 109. SSL/TLS enforced on connection
- [ ] 110. Database region matches app region (eu-central-1)

### 2B. Core Identity Models (111-130)
- [ ] 111. `User` table exists with id, email, name, avatarUrl
- [ ] 112. `Organization` table exists with stripeCustomerId, plan relations
- [ ] 113. `Organization.stripeCustomerId` is @unique
- [ ] 114. `Organization.analyticsConsent` boolean field exists
- [ ] 115. `Organization.geoTrackingConsent` boolean field exists
- [ ] 116. `Project` table exists with orgId FK
- [ ] 117. `Membership` table with userId + orgId + role
- [ ] 118. `BillingPlan` table with monthlyAvatars, overageRate, entitlements
- [ ] 119. `BillingEvent` table (append-only, no updatedAt)
- [ ] 120. `BillingEvent` indexes: [orgId,createdAt], [eventType,createdAt], [billable,createdAt]
- [ ] 121. `Invitation` table for org invites
- [ ] 122. All FK relations bidirectional (no orphan references)
- [ ] 123. All timestamp fields have @default(now()) or @updatedAt
- [ ] 124. No broken enum references
- [ ] 125. `prisma db push` succeeds without error
- [ ] 126. `prisma generate` produces valid client
- [ ] 127. All 28 models present in schema
- [ ] 128. No deprecated field warnings
- [ ] 129. Composite unique constraints valid (@@unique)
- [ ] 130. Index definitions match query patterns

### 2C. Avatar Pipeline Models (131-150)
- [ ] 131. `Avatar` model with orgId, projectId, userId, status, outputTier
- [ ] 132. `Avatar.inputMode` enum includes: SINGLE_IMAGE, MULTI_IMAGE, VIDEO_UPLOAD, TEXT_GENERATE, LIVE_CAMERA, CHAT_MIXED
- [ ] 133. `AvatarExportJob` model with avatarId FK, status, progress
- [ ] 134. `AvatarSession` model with sessionId @unique, expiresAt
- [ ] 135. `AvatarVersion` model for version history
- [ ] 136. `AnimationClip` model for stored animations
- [ ] 137. `LiveLinkSession` model for WebSocket sessions
- [ ] 138. `PersonalityProfile` model for expression presets
- [ ] 139. `CacheEntry` model with contentHash @unique, expiresAt
- [ ] 140. `BlenderJob` model for Blender pool tracking
- [ ] 141. `DeepStackJob` model for MetaHuman pipeline
- [ ] 142. All avatar models have orgId for tenant isolation
- [ ] 143. Status enums cover: PENDING, PROCESSING, COMPLETED, FAILED, CANCELLED
- [ ] 144. Soft-delete pattern (deletedAt nullable) where applicable
- [ ] 145. No N+1 query traps (proper relation includes)
- [ ] 146. Indexes on commonly filtered fields (status, orgId, createdAt)
- [ ] 147. `CacheEntry.contentHash` is SHA-256 format
- [ ] 148. `CacheEntry.expiresAt` has TTL (30 days default)
- [ ] 149. `BlenderJob.workerId` tracks which pool instance
- [ ] 150. `DeepStackJob` links to both Avatar and AvatarExportJob

### 2D. API Key & Auth Models (151-165)
- [ ] 151. `ApiKey` model with keyHash @unique
- [ ] 152. `ApiKey.keyPrefix` stores first 8 chars for listing
- [ ] 153. `ApiKey.permissions` is String[] array
- [ ] 154. `ApiKey.rateLimitTier` enum: free, pro, enterprise, unlimited
- [ ] 155. `ApiKey.revokedAt` nullable (soft revoke)
- [ ] 156. `ApiKey.lastUsedAt` tracks activity
- [ ] 157. `ApiKey` has org + project FK relations
- [ ] 158. Key hash is SHA-256 (never raw key stored)
- [ ] 159. Creating a key returns raw key exactly once
- [ ] 160. GET /keys returns masked keys (****)
- [ ] 161. Revoked keys rejected at auth middleware
- [ ] 162. `lastUsedAt` updated fire-and-forget (non-blocking)
- [ ] 163. Auth falls back to prefix check if Prisma unavailable
- [ ] 164. Both `Authorization: Bearer` and `X-API-Key` headers accepted
- [ ] 165. Key format: `ak_{live|test}_{32hex}`

### 2E. Observability Models (166-185)
- [ ] 166. `ApiUsageEvent` model (append-only, denormalized)
- [ ] 167. `ApiUsageEvent.eventType` covers: session.created, job.started, job.completed, etc.
- [ ] 168. `ApiUsageEvent.sdkType` field (web, unity, ios, android)
- [ ] 169. `ApiUsageEvent.sdkVersion` field
- [ ] 170. `ApiUsageEvent.correlationId` field
- [ ] 171. `ApiUsageEvent.geoCountry` field
- [ ] 172. `ApiUsageEvent.isBillable` boolean
- [ ] 173. `ApiUsageEvent.tokensConsumed` for metering
- [ ] 174. `ApiUsageEvent.captureMode` (selfie_1, selfie_3, chat_video, etc.)
- [ ] 175. 3 indexes: [orgId,timestamp], [projectId,timestamp], [eventType,timestamp]
- [ ] 176. `GeoEvent` model with country, region, city, consentGiven
- [ ] 177. `GeoEvent` indexes: [country,timestamp], [orgId,country]
- [ ] 178. `RateLimitBucket` model with composite id, tokens, refillRate
- [ ] 179. `RateLimitBucket.lastRefill` for token bucket timing
- [ ] 180. `MonthlyQuota` model with orgId + periodStart @@unique
- [ ] 181. `MonthlyQuota.avatarsCreated` increment field
- [ ] 182. `MonthlyQuota.avatarsLimit` from plan
- [ ] 183. `MonthlyQuota.overageCount` for billing
- [ ] 184. `AnalyticsConsent` model with orgId + consentType
- [ ] 185. `AnalyticsConsent.revokedAt` nullable (soft revoke)

### 2F. Billing Integration (186-195)
- [ ] 186. `Organization.stripeSubscriptionId` field
- [ ] 187. `BillingPlan` has: free, pro, enterprise tiers
- [ ] 188. Free plan: 100 avatars/month, no overage
- [ ] 189. Pro plan: 6000 avatars/month, overage allowed
- [ ] 190. Enterprise plan: 50000 avatars/month, overage allowed
- [ ] 191. `BillingEvent` captures: checkout, invoice, payment_failed, subscription_deleted
- [ ] 192. Quota deferred to res.on('finish') — rollback-safe
- [ ] 193. 402 Payment Required when free tier quota exceeded
- [ ] 194. X-Quota-Remaining header set on every response
- [ ] 195. Overage metered via Stripe usage records

### 2G. Data Integrity (196-200)
- [ ] 196. No orphaned records (all FKs resolve)
- [ ] 197. No null orgId on tenant-scoped tables
- [ ] 198. Enum values consistent across schema
- [ ] 199. Migration history clean (`prisma migrate status`)
- [ ] 200. No pending migrations

---

## SECTION 3: HUGGINGFACE SPACE — DEPLOYMENT & INFERENCE (Items 201-300)

### 3A. Space Configuration (201-215)
- [ ] 201. `HF_TOKEN` env var set and valid
- [ ] 202. HuggingFace API reachable (HTTP 200 on /api/models)
- [ ] 203. `scripts/hf_space/app.py` exists
- [ ] 204. `scripts/hf_space/requirements.txt` exists
- [ ] 205. app.py imports gradio, torch, numpy, PIL
- [ ] 206. app.py has `_validate_face_input()` guard
- [ ] 207. app.py rejects blank/tiny/extreme-ratio images
- [ ] 208. app.py loads ReStyle model lazily (not at import)
- [ ] 209. app.py loads GFPGAN model lazily
- [ ] 210. app.py has CUDA fallback to CPU
- [ ] 211. Gradio interface has image upload + model dropdown
- [ ] 212. Output is JSON with image (base64) + latent code
- [ ] 213. requirements.txt includes: gradio, torch, Pillow, numpy
- [ ] 214. No hardcoded file paths in app.py
- [ ] 215. No credentials in app.py source code

### 3B. ReStyle Inference (216-230)
- [ ] 216. ReStyle model path: `pretrained_models/restyle_psp_ffhq_encode.pt`
- [ ] 217. Model loads without error on CPU
- [ ] 218. Model loads without error on CUDA (if available)
- [ ] 219. Input: PIL Image (any size) → resized to 256×256
- [ ] 220. Output: base64 PNG + W+ latent code (18×512 = 9216 floats)
- [ ] 221. 5 iterative refinement steps per inference
- [ ] 222. Processing time logged
- [ ] 223. No NaN in latent output
- [ ] 224. Output image has same face identity as input (visual check)
- [ ] 225. Memory stable across 10 consecutive inferences
- [ ] 226. Handles grayscale input (converts to RGB)
- [ ] 227. Handles RGBA input (strips alpha)
- [ ] 228. Handles very large input (4000×4000) without OOM
- [ ] 229. Handles very small input (32×32) gracefully
- [ ] 230. Returns error (not crash) on non-face input

### 3C. GFPGAN Inference (231-240)
- [ ] 231. GFPGAN model path: `pretrained_models/GFPGANv1.4.pth`
- [ ] 232. Model loads with `GFPGANer` wrapper
- [ ] 233. Input: PIL Image → numpy BGR
- [ ] 234. Output: restored face as base64 PNG
- [ ] 235. Upscale factor = 2 (output 2× input resolution)
- [ ] 236. No artifacts on clean face input
- [ ] 237. Improves quality on JPEG-compressed input
- [ ] 238. Handles blurry input (deblurring)
- [ ] 239. `paste_back=True` preserves background
- [ ] 240. Memory released after inference (no leak)

### 3D. API Endpoints (241-255)
- [ ] 241. `/api/predict` endpoint responds to POST
- [ ] 242. `/api/predict` accepts `model_name=restyle`
- [ ] 243. `/api/predict` accepts `model_name=gfpgan`
- [ ] 244. Response is valid JSON
- [ ] 245. Response contains `image` field (base64)
- [ ] 246. Response contains `processing_time` field
- [ ] 247. ReStyle response contains `latent` array (9216 elements)
- [ ] 248. Error response has `error` field (not stack trace)
- [ ] 249. CORS headers present for cross-origin requests
- [ ] 250. Rate limiting active (prevents abuse)
- [ ] 251. Queue enabled for concurrent requests
- [ ] 252. Cold start < 60s (model loading)
- [ ] 253. Warm inference < 5s on ZeroGPU
- [ ] 254. Warm inference < 15s on CPU-only
- [ ] 255. Response size < 5MB per request

### 3E. Space Operations (256-270)
- [ ] 256. Space URL pattern: `https://huggingface.co/spaces/{user}/{space}`
- [ ] 257. Space status: Running (not Building/Error/Sleeping)
- [ ] 258. Space auto-restarts on crash
- [ ] 259. Space sleep timer configured (saves compute on inactivity)
- [ ] 260. Logs accessible via HF dashboard
- [ ] 261. Error rate < 5% on valid face inputs
- [ ] 262. Space hardware: ZeroGPU or CPU (matches requirements.txt)
- [ ] 263. Disk usage < 5GB (model weights + cache)
- [ ] 264. No stale temporary files accumulating
- [ ] 265. Git LFS configured for large weights (if pushed)
- [ ] 266. `.gitattributes` tracks *.pth files via LFS
- [ ] 267. README.md describes Space purpose and usage
- [ ] 268. Space is public (demo) or private (production) as intended
- [ ] 269. No secrets exposed in Space logs
- [ ] 270. Space SDK version matches requirements (gradio ≥ 4.0)

### 3F. Integration with Morphaze Pipeline (271-285)
- [ ] 271. `HF_RESTYLE_SPACE_URL` in .env points to deployed Space
- [ ] 272. `HF_FALLBACK_SPACE_URL` set (backup Space)
- [ ] 273. `RESTYLE_ENDPOINT_URL` set to Space API predict URL
- [ ] 274. Server can POST to Space URL and get valid response
- [ ] 275. Server handles Space timeout gracefully (30s fallback)
- [ ] 276. Server handles Space cold start (retry with backoff)
- [ ] 277. Server handles Space 503 (queue full) with retry
- [ ] 278. Latent code from Space is compatible with FLAME pipeline
- [ ] 279. GFPGAN output from Space feeds into DECA preprocessing
- [ ] 280. Space version matches R2 model versions (no stale models)
- [ ] 281. Space models match export pipeline versions
- [ ] 282. No circular dependency between Space and server
- [ ] 283. Space failure doesn't block avatar creation (fallback to server-side GFPGAN)
- [ ] 284. Analytics event emitted for Space API calls
- [ ] 285. Error from Space includes Space URL in log (debugging)

### 3G. Security & Privacy (286-295)
- [ ] 286. No user images stored on Space disk (processed in memory)
- [ ] 287. No PII logged by Space
- [ ] 288. Input images not cached between requests
- [ ] 289. Space doesn't forward images to third parties
- [ ] 290. HTTPS enforced for all Space API calls
- [ ] 291. HF_TOKEN not exposed in Space UI or logs
- [ ] 292. Gradio share=False (no public tunnels in production)
- [ ] 293. No debug mode enabled in production
- [ ] 294. Input size limits enforced (100MB max)
- [ ] 295. Concurrent request limit prevents DoS

### 3H. Cross-Service Verification (296-300)
- [ ] 296. R2 models are accessible from HF Space (if Space fetches from R2)
- [ ] 297. Supabase records Space API usage in ApiUsageEvent
- [ ] 298. Space health check endpoint responds (GET /)
- [ ] 299. All three services (R2 + Supabase + HF) reachable from server
- [ ] 300. End-to-end: upload photo → server → Space preprocessing → DECA → R2 delivery works
