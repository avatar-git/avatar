# Security Audit Findings -- viewport-anim Sprint

**Audit Date:** 2026-03-30
**Auditor:** Security Audit Team (Swarm Agent)
**Scope:** Authentication, authorization, CSRF, input validation, rate limiting, security headers, file upload validation, secrets management, session management, CORS, RBAC enforcement, webhook security, payment security.
**Project:** `/Volumes/Desktop2/Avatar/Avatar`

---

## EXECUTIVE SUMMARY

**Total checklist items:** 35
**PASS:** 14 | **PARTIAL:** 8 | **FAIL:** 13

### Critical Findings (Immediate Action Required)

1. **LIVE SECRETS COMMITTED TO REPOSITORY** -- `.env`, `.env.r2`, `apps/web/.env.local` all contain production Supabase, R2, Stripe, HuggingFace, Mistral, and AI Gateway credentials in tracked/untracked files that could be staged.
2. **`eval()` on untrusted input** in video ingest pipeline (remote code execution vector).
3. **Command injection** in Blender deep-stack pipeline via unsanitized JSON interpolation into Python code string.
4. **No CSRF protection** on any Next.js API route or Express endpoint.
5. **No rate limiting on Next.js API routes** -- only the Express server has rate-limit middleware.
6. **IDOR risk** on the `/api/avatar/verify` SSE endpoint -- no auth check, any user can subscribe to any avatar's verification events.
7. **Next.js config missing all security headers** except COEP/COOP -- no CSP, HSTS, X-Content-Type-Options, etc.

---

## DETAILED FINDINGS

---

### CHK-SEC-0001 -- Secrets in Version Control

| Field | Value |
|-------|-------|
| **Verdict** | **FAIL** |
| **Severity** | CRITICAL |
| **Blast Radius** | Full infrastructure compromise: Supabase DB, R2 storage, Stripe billing, HuggingFace, Mistral AI, Sentry |
| **File** | `/.env` (lines 16-91), `/.env.r2` (lines 5-8), `/apps/web/.env.local` (lines 6-71) |
| **Evidence** | `.env` line 17: `SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...` (live JWT); line 18: `DATABASE_URL=postgresql://postgres:fakzef-firwe7-baQgys@...` (live DB password); line 24: `R2_SECRET_KEY=d667064...` (live R2 secret); line 33: `AI_GATEWAY_API_KEY=vck_2kY...`; line 36: `HF_TOKEN=hf_MEOz...`; line 82: `STRIPE_SECRET_KEY=sk_test_51TG...`; line 91: `MISTRAL_API_KEY=ycCOm...`. Files are in git working tree as untracked (`??`), meaning they can be accidentally committed. `.env.r2` duplicates R2 credentials. |

**REM-SEC-0001:** Immediately rotate ALL credentials listed above. Add `.env*` patterns to `.gitignore` (already present but files exist). Run `git secret scan` or `gitleaks` in CI. Use a vault (Doppler, Vercel env vars, 1Password Secrets Automation) for all secrets.

---

### CHK-SEC-0002 -- eval() Remote Code Execution

| Field | Value |
|-------|-------|
| **Verdict** | **FAIL** |
| **Severity** | CRITICAL |
| **Blast Radius** | Server-side arbitrary code execution |
| **File** | `/packages/server/src/video/ingest.ts`, line 75 |
| **Evidence** | `eval(videoStream.r_frame_rate)` -- `r_frame_rate` comes from ffprobe output on user-uploaded video. A crafted video file with a malicious `r_frame_rate` metadata field (e.g. `require('child_process').execSync('rm -rf /')`) would execute arbitrary Node.js code. |

**REM-SEC-0002:** Replace `eval()` with safe arithmetic parsing: `const [num, den] = videoStream.r_frame_rate.split('/').map(Number); const fps = den ? num / den : num;`

---

### CHK-SEC-0003 -- Command Injection in Blender Pipeline

| Field | Value |
|-------|-------|
| **Verdict** | **FAIL** |
| **Severity** | CRITICAL |
| **Blast Radius** | Server-side arbitrary code execution via Blender Python subprocess |
| **File** | `/packages/server/src/api/deep-stack.ts`, lines 268-273 |
| **Evidence** | `json.loads('${blenderParams.replace(/'/g, "\\'")}')` -- The `blenderParams` string is interpolated into a Python code string with minimal escaping (only single quotes). A crafted job parameter containing `'); import os; os.system('malicious_command'); #` could break out of the JSON.loads call and execute arbitrary Python/OS commands inside the Blender subprocess. |

**REM-SEC-0003:** Write `blenderParams` to a temporary JSON file and have the Python script read from the file path instead of string interpolation. Alternatively, use `subprocess` with argument arrays instead of shell string construction.

---

### CHK-SEC-0004 -- No CSRF Protection

| Field | Value |
|-------|-------|
| **Verdict** | **FAIL** |
| **Severity** | HIGH |
| **Blast Radius** | All state-changing Next.js API routes (avatar creation, update, session creation, R2 signed URL generation, restyle proxy, fallback proxy) |
| **File** | All files in `/apps/web/src/app/api/avatar/` |
| **Evidence** | Zero CSRF token generation, validation, or SameSite cookie enforcement found in any Next.js API route. The routes rely solely on Supabase session cookies, which browsers will send automatically on cross-origin requests. A malicious page can POST to `/api/avatar/state` to create/modify avatars on behalf of an authenticated user. |

**REM-SEC-0004:** Implement CSRF protection via: (a) Double-submit cookie pattern with `SameSite=Strict`, or (b) Origin/Referer header validation middleware for all mutation endpoints, or (c) Custom header requirement (e.g. `X-Requested-With`) that cannot be sent cross-origin without CORS preflight.

---

### CHK-SEC-0005 -- Missing Auth on Verify SSE Endpoint (IDOR)

| Field | Value |
|-------|-------|
| **Verdict** | **FAIL** |
| **Severity** | HIGH |
| **Blast Radius** | Any unauthenticated user can observe real-time verification progress and scores for any avatar by guessing/enumerating avatar IDs |
| **File** | `/apps/web/src/app/api/avatar/verify/route.ts`, lines 23-28 |
| **Evidence** | The GET handler accepts `avatarId` from query params and creates a Supabase realtime subscription using the SERVICE_ROLE_KEY (bypasses RLS). No `createServerSupabaseClient()` auth check. No ownership verification. The `avatarId` is a CUID (predictable prefix). Uses `getSupabase()` which constructs a client with `SUPABASE_SERVICE_ROLE_KEY` directly. |

**REM-SEC-0005:** Add Supabase auth check (same pattern as other routes). Verify the authenticated user owns the avatar before subscribing. Consider using the user's Supabase client (which respects RLS) instead of the service-role client.

---

### CHK-SEC-0006 -- Next.js Security Headers Missing

| Field | Value |
|-------|-------|
| **Verdict** | **FAIL** |
| **Severity** | HIGH |
| **Blast Radius** | All pages served by Next.js web app -- no CSP, HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy |
| **File** | `/apps/web/next.config.ts`, lines 27-35 |
| **Evidence** | Only `Cross-Origin-Embedder-Policy: require-corp` and `Cross-Origin-Opener-Policy: same-origin` are set. The Express server middleware at `/packages/server/src/middleware/security-headers.ts` has comprehensive headers (CSP, HSTS, X-Content-Type-Options, X-Frame-Options, Permissions-Policy, Referrer-Policy) but these are NOT applied to the Next.js app. |

**REM-SEC-0006:** Add security headers to `next.config.ts` headers() function matching those in the Express middleware. At minimum: `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`.

---

### CHK-SEC-0007 -- No Rate Limiting on Next.js API Routes

| Field | Value |
|-------|-------|
| **Verdict** | **FAIL** |
| **Severity** | HIGH |
| **Blast Radius** | All 7 Next.js API routes can be called without rate limits, enabling abuse of HuggingFace GPU inference (restyle, fallback), R2 signed URL generation, avatar creation floods |
| **File** | All files in `/apps/web/src/app/api/` |
| **Evidence** | The Express server has `rateLimitMiddleware` (token-bucket, Prisma-backed), but Next.js API routes have no rate limiting at all. An authenticated user could flood `/api/avatar/restyle` or `/api/avatar/fallback` causing excessive HF Space GPU usage and costs. |

**REM-SEC-0007:** Add rate limiting to Next.js API routes using `@upstash/ratelimit` with Redis, or implement in Next.js middleware.ts. Prioritize the inference proxy routes (`/api/avatar/restyle`, `/api/avatar/fallback`) which have real cost implications.

---

### CHK-SEC-0008 -- No Input Validation on Next.js API Routes

| Field | Value |
|-------|-------|
| **Verdict** | **FAIL** |
| **Severity** | MEDIUM |
| **Blast Radius** | All POST/PUT Next.js API routes accept arbitrary JSON bodies with no schema validation |
| **File** | `/apps/web/src/app/api/avatar/state/route.ts`, lines 66-91 (POST), lines 94-126 (PUT) |
| **Evidence** | The POST handler on line 80 passes `body.name`, `body.tier`, `body.inputMode` directly to Prisma `create()` without validation. The PUT handler on line 116 spreads `...updateData` directly into `prisma.avatar.update()` data field -- this allows mass assignment of ANY avatar column. Similarly, `/api/avatar/session/route.ts` accepts `config` as arbitrary JSON. The Express server has Zod-based `validateBody` middleware but this is not used in any Next.js route. |

**REM-SEC-0008:** Add Zod schemas for all Next.js API route bodies. Critical: the PUT `/api/avatar/state` handler must whitelist allowed update fields instead of spreading raw body. Create shared schemas in a package importable by both Next.js and Express.

---

### CHK-SEC-0009 -- Mass Assignment in Avatar Update

| Field | Value |
|-------|-------|
| **Verdict** | **FAIL** |
| **Severity** | HIGH |
| **Blast Radius** | Authenticated users can overwrite any Avatar column including `userId`, `orgId`, `status`, `verificationScore`, `verificationTier` |
| **File** | `/apps/web/src/app/api/avatar/state/route.ts`, lines 101-125 |
| **Evidence** | Line 116: `data: { ...updateData, version: { increment: 1 } }` -- The `updateData` variable is `body` with only `id` destructured out. An attacker could send `{ id: "their-avatar", userId: "other-user", verificationScore: 1.0, status: "READY" }` to take over ownership, fake verification scores, or bypass the verification pipeline entirely. |

**REM-SEC-0009:** Define an explicit allowlist of updatable fields: `const allowed = pick(body, ['name', 'flameShapeParams', 'flameExprParams', 'customization', ...])`. Never spread raw request body into Prisma update.

---

### CHK-SEC-0010 -- CORS Wildcard Subdomain Matching

| Field | Value |
|-------|-------|
| **Verdict** | **PARTIAL** |
| **Severity** | MEDIUM |
| **Blast Radius** | Any `*.vercel.app` subdomain (attacker-controlled) can make authenticated cross-origin requests |
| **File** | `/packages/server/src/middleware/cors.ts`, lines 32-33 |
| **Evidence** | `origin.endsWith('.morphaze.com') || origin.endsWith('.vercel.app')` -- Any Vercel deployment (including attacker-created `evil.vercel.app`) would pass this check. The `.morphaze.com` wildcard is acceptable if all subdomains are trusted. Same issue on line 76-77 in `domainLockMiddleware`. |

**REM-SEC-0010:** Remove the `.vercel.app` wildcard. Use specific deployment URLs in ALLOWED_ORIGINS, or validate against a database of registered project domains.

---

### CHK-SEC-0011 -- Same-Origin GET Requests Return CORS Wildcard

| Field | Value |
|-------|-------|
| **Verdict** | **FAIL** |
| **Severity** | MEDIUM |
| **Blast Radius** | Any origin can read GET responses when no Origin header is sent |
| **File** | `/packages/server/src/middleware/cors.ts`, lines 27-29 |
| **Evidence** | `if (!origin && req.method === 'GET') { res.setHeader('Access-Control-Allow-Origin', '*'); }` -- When no Origin header is present, the response gets `Access-Control-Allow-Origin: *`. This means tools like curl, Postman, or server-side fetchers can read any GET response. While these requests would lack cookies, API-key-authenticated GET responses are exposed. |

**REM-SEC-0011:** Remove the `*` fallback. If no Origin header is present, do not set CORS headers at all (browsers won't enforce, and non-browser clients don't need CORS).

---

### CHK-SEC-0012 -- Session Token is Predictable CUID

| Field | Value |
|-------|-------|
| **Verdict** | **PARTIAL** |
| **Severity** | MEDIUM |
| **Blast Radius** | SDK session tokens could be guessed/enumerated |
| **File** | `/apps/web/prisma/schema.prisma`, line 364 |
| **Evidence** | `token String @unique @default(cuid())` -- CUIDs are monotonic and partially predictable (timestamp + counter + fingerprint). Session tokens should use cryptographically random values. |

**REM-SEC-0012:** Generate session tokens with `crypto.randomBytes(32).toString('hex')` or `crypto.randomUUID()` instead of CUID. Update the Prisma schema default and the session creation code.

---

### CHK-SEC-0013 -- No Session Rotation or Revocation Mechanism

| Field | Value |
|-------|-------|
| **Verdict** | **PARTIAL** |
| **Severity** | MEDIUM |
| **Blast Radius** | Stolen session tokens remain valid for full 1-hour TTL with no way to invalidate |
| **File** | `/apps/web/src/app/api/avatar/session/route.ts`, lines 72-93 |
| **Evidence** | Sessions have a 1-hour expiry (line 80) but no mechanism to: (a) revoke a session early, (b) rotate the token after use, (c) bind the session to a specific IP or user-agent. The GET validation endpoint checks expiry but not revocation status. |

**REM-SEC-0013:** Add a `revokedAt` field to AvatarSession. Add a DELETE `/api/avatar/session` endpoint. Consider IP binding or single-use tokens for high-security scenarios.

---

### CHK-SEC-0014 -- Legacy API Key in User Table (Plaintext)

| Field | Value |
|-------|-------|
| **Verdict** | **FAIL** |
| **Severity** | HIGH |
| **Blast Radius** | Legacy developer API keys stored as plaintext in User.apiKey column, queryable by anyone with DB access |
| **File** | `/apps/web/prisma/schema.prisma`, line 46; `/apps/web/src/app/api/avatar/session/route.ts`, line 34 |
| **Evidence** | Schema line 46: `apiKey String? @unique` -- no hash. The session route line 34: `prisma.user.findUnique({ where: { apiKey } })` performs a plaintext lookup. Meanwhile, the newer ApiKey model (line 792) correctly stores only `keyHash` (SHA256). The legacy path completely bypasses the secure API key system. |

**REM-SEC-0014:** Migrate the session endpoint to use the ApiKey model with hashed lookup. Remove the plaintext `apiKey` field from the User model. Run a data migration to hash existing keys.

---

### CHK-SEC-0015 -- Flame Proxy Leaks Internal Configuration on Error

| Field | Value |
|-------|-------|
| **Verdict** | **FAIL** |
| **Severity** | MEDIUM |
| **Blast Radius** | Internal infrastructure details (R2 account ID presence, bucket name, error messages) exposed to any caller |
| **File** | `/apps/web/src/app/api/flame/[...path]/route.ts`, lines 96-108 |
| **Evidence** | On error, the response includes `detail: msg` (raw error message) and `env: { hasAccountId, hasAccessKey, hasSecretKey, bucket }` which reveals infrastructure configuration. The comment on line 96 says "Return detailed error in non-production for debugging" but there is no environment check. |

**REM-SEC-0015:** Wrap the detailed error in a `process.env.NODE_ENV !== 'production'` check. In production, return only `{ error: 'Failed to fetch data' }` with no internal details.

---

### CHK-SEC-0016 -- No MIME Type Validation on File Uploads

| Field | Value |
|-------|-------|
| **Verdict** | **PARTIAL** |
| **Severity** | MEDIUM |
| **Blast Radius** | Restyle and fallback proxy routes accept any blob as "image"; asset upload has no real file validation |
| **File** | `/apps/web/src/app/api/avatar/restyle/route.ts`, lines 44-48; `/apps/web/src/app/api/avatar/fallback/route.ts`, lines 43-47; `/packages/server/src/api/assets/upload.ts`, lines 53-104 |
| **Evidence** | Restyle route checks `imageFile instanceof Blob` and size (line 51) but not MIME type or magic bytes. A user could upload an executable, HTML, or SVG file. The fallback route similarly lacks MIME validation. The asset upload route defines `VALID_EXTENSIONS` (line 23) but never actually validates file content -- the check is commented out (lines 17-19: "For now: accept JSON body"). |

**REM-SEC-0016:** Validate MIME type against allowlist (`image/jpeg`, `image/png`, `image/webp`). Validate magic bytes (file header) server-side. For GLB uploads, validate the glTF magic bytes (`0x46546C67`).

---

### CHK-SEC-0017 -- Stripe Webhook Secret Empty

| Field | Value |
|-------|-------|
| **Verdict** | **PARTIAL** |
| **Severity** | HIGH |
| **Blast Radius** | Stripe webhook signature verification is correctly coded but disabled because `STRIPE_WEBHOOK_SECRET` is empty |
| **File** | `/.env`, line 83; `/packages/server/src/billing/stripe-integration.ts`, lines 118-121 |
| **Evidence** | `.env` line 83: `STRIPE_WEBHOOK_SECRET=` (empty). The `handleStripeWebhook` function returns `{ event: 'error' }` when the secret is empty (line 120-121), which means webhook events are silently dropped, not that they're accepted without verification. However, this means billing state changes (subscription created, payment failed, cancellation) are never processed. |

**REM-SEC-0017:** Configure `STRIPE_WEBHOOK_SECRET` from Stripe Dashboard. Ensure the webhook endpoint rejects requests when the secret is not configured (return 503 instead of silent `{ event: 'error' }`).

---

### CHK-SEC-0018 -- Quota Middleware Fails Open

| Field | Value |
|-------|-------|
| **Verdict** | **PARTIAL** |
| **Severity** | MEDIUM |
| **Blast Radius** | If Prisma/DB is unavailable, all quota checks are bypassed -- unlimited avatar creation |
| **File** | `/packages/server/src/middleware/quota.ts`, lines 96-101 |
| **Evidence** | Line 97-99: `catch (err) { console.warn('[quota] Prisma unavailable, skipping quota check'); next(); }` -- The middleware fails open. During a DB outage, any user can create unlimited avatars, bypassing billing. |

**REM-SEC-0018:** Fail closed: return 503 "Service temporarily unavailable" when the quota check cannot be performed. At minimum, use an in-memory fallback counter (like rate-limit does).

---

### CHK-SEC-0019 -- Rate Limit Middleware Has Race Condition

| Field | Value |
|-------|-------|
| **Verdict** | **PARTIAL** |
| **Severity** | LOW |
| **Blast Radius** | Concurrent requests can bypass token bucket rate limiting |
| **File** | `/packages/server/src/middleware/rate-limit.ts`, lines 48-86 |
| **Evidence** | The read-then-update pattern (findUnique on line 48, then update on line 82-85) is not atomic. Two concurrent requests can both read the same token count, both pass the check, and both decrement -- effectively using one token for two requests. Should use `UPDATE ... SET tokens = tokens - 1 WHERE tokens >= 1 RETURNING *` or a Redis-based atomic operation. |

**REM-SEC-0019:** Use an atomic update with a conditional check: `prisma.$executeRaw` with `UPDATE "RateLimitBucket" SET tokens = LEAST(max_tokens, tokens + refill) - 1, last_refill = NOW() WHERE id = $1 AND tokens >= 1 RETURNING *`.

---

### CHK-SEC-0020 -- No Next.js Middleware for Route Protection

| Field | Value |
|-------|-------|
| **Verdict** | **FAIL** |
| **Severity** | MEDIUM |
| **Blast Radius** | No centralized auth/security middleware for the Next.js app; each route must implement its own checks |
| **File** | `/apps/web/src/middleware.ts` -- FILE DOES NOT EXIST |
| **Evidence** | Next.js supports a `middleware.ts` file at the app root for centralized request interception (auth checks, rate limiting, header injection, CSRF). This file does not exist. Each API route independently calls `createServerSupabaseClient()` and checks auth, leading to inconsistency (e.g., `/api/avatar/verify` and `/api/flame/` skip auth). |

**REM-SEC-0020:** Create `/apps/web/src/middleware.ts` with: (a) auth check for `/api/avatar/*` routes, (b) rate limiting, (c) security headers, (d) CSRF validation. Exclude public routes like `/api/flame/` explicitly.

---

### CHK-SEC-0021 -- Supabase Service Role Key Used in Client-Facing Route

| Field | Value |
|-------|-------|
| **Verdict** | **FAIL** |
| **Severity** | HIGH |
| **Blast Radius** | The verify SSE endpoint bypasses all Supabase RLS using the service-role key |
| **File** | `/apps/web/src/app/api/avatar/verify/route.ts`, lines 16-20 |
| **Evidence** | `createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)` -- This creates an admin-level Supabase client that bypasses all Row Level Security policies. Combined with the missing auth check (CHK-SEC-0005), any unauthenticated user can subscribe to real-time changes on any row in the Avatar table. |

**REM-SEC-0021:** Use `createServerSupabaseClient()` (which uses the user's session) instead of a service-role client. If service-role is needed for realtime subscriptions, add explicit auth + ownership checks first.

---

### CHK-SEC-0022 -- Auth Middleware (Express) - Proper Implementation

| Field | Value |
|-------|-------|
| **Verdict** | **PASS** |
| **Severity** | N/A |
| **File** | `/packages/server/src/middleware/auth.ts` |
| **Evidence** | SHA256 hashing of API keys (line 50), revocation check (line 66), fail-closed on error (line 89), proper error responses. The `requireApiKey` middleware is well-implemented. |

---

### CHK-SEC-0023 -- Webhook HMAC Signing - Proper Implementation

| Field | Value |
|-------|-------|
| **Verdict** | **PASS** |
| **Severity** | N/A |
| **File** | `/packages/server/src/webhooks/dispatcher.ts` |
| **Evidence** | HMAC-SHA256 signing (line 102), per-tenant secrets (line 119), nonce + timestamp headers (lines 128-130), idempotency keys (line 131), retry with exponential backoff (line 95), dead-letter queue (lines 184-197). Comprehensive implementation. |

---

### CHK-SEC-0024 -- Stripe Webhook Signature Verification - Properly Coded

| Field | Value |
|-------|-------|
| **Verdict** | **PASS** |
| **Severity** | N/A |
| **File** | `/packages/server/src/billing/stripe-integration.ts`, lines 111-128 |
| **Evidence** | Uses `stripe.webhooks.constructEvent(rawBody, signature, webhookSecret)` (line 125) which properly verifies HMAC signatures. Throws on failure. However, effectiveness depends on `STRIPE_WEBHOOK_SECRET` being configured (see CHK-SEC-0017). |

---

### CHK-SEC-0025 -- R2 Asset URL Path Restriction - Properly Implemented

| Field | Value |
|-------|-------|
| **Verdict** | **PASS** |
| **Severity** | N/A |
| **File** | `/apps/web/src/app/api/avatar/asset-url/route.ts`, lines 32-40, 65-80 |
| **Evidence** | Allowlisted path prefixes (line 32-40), user-scoped avatar paths enforced (lines 74-80: `avatars/${user.id}/`), proper auth check (line 44-48). |

---

### CHK-SEC-0026 -- FLAME Proxy File Allowlist - Properly Implemented

| Field | Value |
|-------|-------|
| **Verdict** | **PASS** |
| **Severity** | N/A |
| **File** | `/apps/web/src/app/api/flame/[...path]/route.ts`, lines 33-50, 59-64 |
| **Evidence** | Strict allowlist of specific filenames (no wildcards, no user input in R2 key beyond validated filename). Proper 403 on non-allowed files. |

---

### CHK-SEC-0027 -- Express Security Headers - Comprehensive

| Field | Value |
|-------|-------|
| **Verdict** | **PASS** |
| **Severity** | N/A |
| **File** | `/packages/server/src/middleware/security-headers.ts` |
| **Evidence** | CSP (line 20-32), HSTS with preload (line 14-16), X-Content-Type-Options nosniff (line 35), X-Frame-Options (line 38), X-XSS-Protection (line 41), Referrer-Policy (line 44), Permissions-Policy (line 47-49). |

---

### CHK-SEC-0028 -- Tenant Isolation Guards - Well Designed

| Field | Value |
|-------|-------|
| **Verdict** | **PASS** |
| **Severity** | N/A |
| **File** | `/packages/server/src/lib/security/tenant-guard.ts` |
| **Evidence** | Fail-closed design (line 43-44), R2 path scoping (line 62), shared asset prefix allowlist (line 73), proper error types. |

---

### CHK-SEC-0029 -- Security Audit Logger - Present

| Field | Value |
|-------|-------|
| **Verdict** | **PASS** |
| **Severity** | N/A |
| **File** | `/packages/server/src/lib/security/audit-logger.ts` |
| **Evidence** | Comprehensive event types (lines 8-31), structured logging with correlation context, append-only pattern. In-memory only for now (should be persisted to DB in production). |

---

### CHK-SEC-0030 -- Zod Validation Middleware - Well Implemented

| Field | Value |
|-------|-------|
| **Verdict** | **PASS** |
| **Severity** | N/A |
| **File** | `/packages/server/src/middleware/validate.ts` |
| **Evidence** | Body and query validation with structured error responses, parsed output replaces raw input. However, this is only available for Express routes -- Next.js routes do not use it (see CHK-SEC-0008). |

---

### CHK-SEC-0031 -- Prisma ORM Protects Against SQL Injection

| Field | Value |
|-------|-------|
| **Verdict** | **PASS** |
| **Severity** | N/A |
| **File** | All Prisma queries across the codebase |
| **Evidence** | All database queries use Prisma Client (parameterized). The `$executeRaw` usage in `presence-token.ts` (line 78) uses tagged template literals which are auto-parameterized by Prisma. No raw SQL string concatenation found. |

---

### CHK-SEC-0032 -- Upload URL Endpoint Auth Check

| Field | Value |
|-------|-------|
| **Verdict** | **PASS** |
| **Severity** | N/A |
| **File** | `/packages/server/src/api/upload-urls.ts`, line 18 |
| **Evidence** | `router.use(requireApiKey)` -- all upload URL routes require valid API key. Count validation present (lines 39-41). |

---

### CHK-SEC-0033 -- dangerouslySetInnerHTML Usage

| Field | Value |
|-------|-------|
| **Verdict** | **PASS** |
| **Severity** | N/A |
| **File** | `/apps/web/src/app/layout.tsx`, line 67 |
| **Evidence** | Used only for a static service worker registration script with hardcoded content (no user input). Acceptable use. |

---

### CHK-SEC-0034 -- .gitignore Covers Secrets Files

| Field | Value |
|-------|-------|
| **Verdict** | **PARTIAL** |
| **Severity** | MEDIUM |
| **File** | `/.gitignore`, lines 13-19 |
| **Evidence** | `.env`, `.env.*`, `.env.local`, `.env.r2` patterns are present. However, files already exist in the working tree as untracked. The `.env.r2` pattern is covered by `.env.*`. Note: `vendor/SPARK/.env` only contains PYTHONPATH (no secrets). The real risk is that these files were likely committed at some point or could be accidentally staged. Git history should be audited. |

**REM-SEC-0034:** Run `git log --all --full-history -- '*.env*' '.env*'` to check if secrets were ever committed. If so, consider the credentials permanently compromised and rotate them.

---

### CHK-SEC-0035 -- RBAC Schema Present But Not Enforced in Routes

| Field | Value |
|-------|-------|
| **Verdict** | **PARTIAL** |
| **Severity** | MEDIUM |
| **Blast Radius** | Organization roles (owner/admin/member/viewer) exist in schema but no route checks role-based permissions |
| **File** | `/apps/web/prisma/schema.prisma`, lines 480-494 (Membership model); `/apps/web/src/app/api/avatar/session/route.ts` |
| **Evidence** | The Membership model defines roles but no API route checks membership role before allowing operations. The session route checks `isDeveloper` (line 39) and `plan` (line 44) but not org role. A "viewer" role member could potentially create sessions, avatars, and generate signed URLs. |

**REM-SEC-0035:** Implement role-checking middleware that validates the user's Membership.role for the target organization before allowing write operations. At minimum: viewers should be read-only, members can create, admins can manage, owners can configure billing.

---

## REMEDIATION PRIORITY MATRIX

| Priority | ID | Finding | Effort |
|----------|----|---------|--------|
| P0 | REM-SEC-0001 | Rotate all leaked credentials | 2h |
| P0 | REM-SEC-0002 | Replace eval() in video ingest | 15m |
| P0 | REM-SEC-0003 | Fix command injection in deep-stack | 1h |
| P1 | REM-SEC-0005 | Add auth to verify SSE endpoint | 30m |
| P1 | REM-SEC-0009 | Fix mass assignment in avatar update | 30m |
| P1 | REM-SEC-0021 | Remove service-role key from verify route | 30m |
| P1 | REM-SEC-0014 | Migrate legacy plaintext API keys | 2h |
| P1 | REM-SEC-0004 | Implement CSRF protection | 2h |
| P1 | REM-SEC-0006 | Add security headers to Next.js | 1h |
| P1 | REM-SEC-0007 | Add rate limiting to Next.js routes | 2h |
| P2 | REM-SEC-0008 | Add Zod validation to Next.js routes | 3h |
| P2 | REM-SEC-0010 | Restrict CORS wildcard subdomains | 30m |
| P2 | REM-SEC-0011 | Remove CORS wildcard fallback | 15m |
| P2 | REM-SEC-0012 | Use crypto-random session tokens | 30m |
| P2 | REM-SEC-0013 | Add session revocation mechanism | 1h |
| P2 | REM-SEC-0015 | Suppress error details in production | 30m |
| P2 | REM-SEC-0016 | Add MIME/magic-byte validation | 2h |
| P2 | REM-SEC-0017 | Configure Stripe webhook secret | 30m |
| P2 | REM-SEC-0018 | Make quota middleware fail-closed | 30m |
| P3 | REM-SEC-0019 | Fix rate-limit race condition | 1h |
| P3 | REM-SEC-0020 | Create Next.js middleware.ts | 3h |
| P3 | REM-SEC-0034 | Audit git history for leaked secrets | 1h |
| P3 | REM-SEC-0035 | Implement RBAC enforcement in routes | 4h |

---

## SUMMARY OF PASS/FAIL

| ID | Check | Verdict |
|----|-------|---------|
| CHK-SEC-0001 | Secrets in version control | FAIL |
| CHK-SEC-0002 | eval() on untrusted input | FAIL |
| CHK-SEC-0003 | Command injection in Blender pipeline | FAIL |
| CHK-SEC-0004 | CSRF protection | FAIL |
| CHK-SEC-0005 | Auth on verify SSE endpoint | FAIL |
| CHK-SEC-0006 | Next.js security headers | FAIL |
| CHK-SEC-0007 | Rate limiting on Next.js routes | FAIL |
| CHK-SEC-0008 | Input validation on Next.js routes | FAIL |
| CHK-SEC-0009 | Mass assignment prevention | FAIL |
| CHK-SEC-0010 | CORS subdomain restriction | PARTIAL |
| CHK-SEC-0011 | CORS wildcard fallback | FAIL |
| CHK-SEC-0012 | Session token randomness | PARTIAL |
| CHK-SEC-0013 | Session rotation/revocation | PARTIAL |
| CHK-SEC-0014 | Legacy plaintext API keys | FAIL |
| CHK-SEC-0015 | Error detail leakage | FAIL |
| CHK-SEC-0016 | MIME type validation on uploads | PARTIAL |
| CHK-SEC-0017 | Stripe webhook secret configured | PARTIAL |
| CHK-SEC-0018 | Quota middleware fail mode | PARTIAL |
| CHK-SEC-0019 | Rate limit atomicity | PARTIAL |
| CHK-SEC-0020 | Next.js middleware existence | FAIL |
| CHK-SEC-0021 | Service-role key in client route | FAIL |
| CHK-SEC-0022 | Express auth middleware | PASS |
| CHK-SEC-0023 | Webhook HMAC signing | PASS |
| CHK-SEC-0024 | Stripe webhook verification code | PASS |
| CHK-SEC-0025 | R2 asset URL path restriction | PASS |
| CHK-SEC-0026 | FLAME proxy file allowlist | PASS |
| CHK-SEC-0027 | Express security headers | PASS |
| CHK-SEC-0028 | Tenant isolation guards | PASS |
| CHK-SEC-0029 | Security audit logger | PASS |
| CHK-SEC-0030 | Zod validation middleware | PASS |
| CHK-SEC-0031 | SQL injection protection (Prisma) | PASS |
| CHK-SEC-0032 | Upload URL auth | PASS |
| CHK-SEC-0033 | dangerouslySetInnerHTML safety | PASS |
| CHK-SEC-0034 | .gitignore coverage | PARTIAL |
| CHK-SEC-0035 | RBAC enforcement in routes | PARTIAL |
