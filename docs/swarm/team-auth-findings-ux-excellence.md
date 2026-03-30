# AUTH + SCHEMA + DASHBOARD Audit Findings

**Domain Agent:** ux-excellence
**Audit Date:** 2026-03-30
**Risk Assessment:** AUTH=4/5, SCHEMA=3/5, DASHBOARD=4/5

---

## Executive Summary

The authentication, schema, and dashboard layers are architecturally sound but operationally incomplete. The API key auth middleware correctly hashes keys with SHA256, validates against Prisma, and rejects revoked keys. Tenant isolation guards exist as utility functions but are not uniformly applied across all route handlers. Both dashboard implementations rely entirely on hardcoded mock data with zero real API integration. Stripe billing is structurally present but gated behind env vars and has placeholder webhook handlers. No Prisma migrations exist (schema has never been deployed).

---

## Checklist Items

### Auth Middleware Correctness

| ID | Check | Status | Severity | File |
|----|-------|--------|----------|------|
| CHK-SEC-0001 | API key hashed with SHA256 before DB lookup (never stored raw) | PASS | - | `packages/server/src/middleware/auth.ts:50` |
| CHK-SEC-0002 | Revoked keys rejected with 401 | PASS | - | `packages/server/src/middleware/auth.ts:66-69` |
| CHK-SEC-0003 | Bearer token and X-API-Key header both accepted | PASS | - | `packages/server/src/middleware/auth.ts:38-42` |
| CHK-SEC-0004 | Key prefix validation (must start with `ak_`) | PASS | - | `packages/server/src/middleware/auth.ts:44` |
| CHK-SEC-0005 | Fail-closed on DB errors (503, not fallthrough) | PASS | - | `packages/server/src/middleware/auth.ts:87-92` |
| CHK-SEC-0006 | `lastUsedAt` update is fire-and-forget (non-blocking) | PASS | - | `packages/server/src/middleware/auth.ts:81-84` |
| CHK-SEC-0007 | Token service (JWT) uses timing-safe comparison | PASS | - | `packages/server/src/lib/security/token-service.ts:102,167-180` |
| CHK-SEC-0008 | Token service throws on missing TOOL_TOKEN_SECRET env var | WARN | HIGH | `packages/server/src/lib/security/token-service.ts:24` |
| CHK-SEC-0009 | Next.js auth middleware (api-key-middleware.ts) does NOT hash keys - looks up raw `accessToken` in Project table | FAIL | CRITICAL | `apps/web/src/lib/auth/api-key-middleware.ts:78-79` |
| CHK-SEC-0010 | Next.js auth middleware stores `PrismaClient` as module-level singleton (no connection pooling, no hot-reload safety) | FAIL | MEDIUM | `apps/web/src/lib/auth/api-key-middleware.ts:18` |
| CHK-SEC-0011 | Legacy User.apiKey stored as plaintext in database (not hashed) | FAIL | CRITICAL | `apps/web/prisma/schema.prisma:47`, `apps/web/src/lib/auth/api-key-middleware.ts:119` |

### API Key Lifecycle

| ID | Check | Status | Severity | File |
|----|-------|--------|----------|------|
| CHK-SEC-0012 | Key creation returns raw key once, stores only hash | PASS | - | `packages/server/src/api/keys.ts:33-49` |
| CHK-SEC-0013 | Key listing returns masked prefix only | PASS | - | `packages/server/src/api/keys.ts:85-88` |
| CHK-SEC-0014 | Key revocation uses soft-delete (`revokedAt` timestamp) | PASS | - | `packages/server/src/api/keys.ts:103-104` |
| CHK-SEC-0015 | Key update validates name/permissions types | PASS | - | `packages/server/src/api/keys.ts:124-129` |
| CHK-SEC-0016 | No key rotation endpoint exists (replace = revoke + create manually) | FAIL | MEDIUM | `packages/server/src/api/keys.ts` |
| CHK-SEC-0017 | No key expiry/TTL support - keys live forever until revoked | FAIL | MEDIUM | `apps/web/prisma/schema.prisma:788-805` |
| CHK-SEC-0018 | Key creation lacks RBAC check - any authenticated key can create new keys | FAIL | HIGH | `packages/server/src/api/keys.ts:24-27` |

### Tenant Isolation

| ID | Check | Status | Severity | File |
|----|-------|--------|----------|------|
| CHK-SEC-0019 | TenantGuard utility functions exist (assertTenantAccess, checkTenantAccess) | PASS | - | `packages/server/src/lib/security/tenant-guard.ts` |
| CHK-SEC-0020 | R2 path scoping enforced (assertR2PathScoped, assertSignedUrlScoped) | PASS | - | `packages/server/src/lib/security/tenant-guard.ts:61-78` |
| CHK-SEC-0021 | Keys API filters by orgId on list/revoke/update | PASS | - | `packages/server/src/api/keys.ts:71,104,135` |
| CHK-SEC-0022 | Avatars API uses complex tenant filter via user.organizations join (fragile, not direct orgId match) | WARN | MEDIUM | `packages/server/src/api/avatars.ts:68-72` |
| CHK-SEC-0023 | Most route handlers (reconstruct, capture, job, stream, deep-stack, generate, conform, metahuman, config, cache, warmup, garments, users, branding) do NOT apply requireApiKey middleware | FAIL | CRITICAL | Multiple files in `packages/server/src/api/` |
| CHK-SEC-0024 | TenantGuard is never imported/called from route handlers - exists as utility only | FAIL | HIGH | `packages/server/src/api/` (all route files) |
| CHK-SEC-0025 | Avatar.orgId is nullable in schema - tenant isolation can be bypassed when null | WARN | MEDIUM | `apps/web/prisma/schema.prisma:87` |

### RBAC Enforcement

| ID | Check | Status | Severity | File |
|----|-------|--------|----------|------|
| CHK-SEC-0026 | Membership model supports roles: owner, admin, member, viewer | PASS | - | `apps/web/prisma/schema.prisma:486` |
| CHK-SEC-0027 | No RBAC middleware exists - roles stored but never checked on any operation | FAIL | CRITICAL | All middleware files |
| CHK-SEC-0028 | Permission array on ApiKey exists but never validated against operation type | FAIL | HIGH | `packages/server/src/middleware/auth.ts:19` (sets `req.permissions` but no consumer checks it) |
| CHK-SEC-0029 | Entitlement checking exists only in Next.js auth (requireEntitlement) not in Express server | WARN | MEDIUM | `apps/web/src/lib/auth/api-key-middleware.ts:184-198` |

### Rate Limiting

| ID | Check | Status | Severity | File |
|----|-------|--------|----------|------|
| CHK-SEC-0030 | Token bucket algorithm with Prisma persistence | PASS | - | `packages/server/src/middleware/rate-limit.ts` |
| CHK-SEC-0031 | In-memory fallback when Prisma unavailable | PASS | - | `packages/server/src/middleware/rate-limit.ts:90-111` |
| CHK-SEC-0032 | Rate limit headers (X-RateLimit-Remaining, X-RateLimit-Limit, Retry-After) present | PASS | - | `packages/server/src/middleware/rate-limit.ts:67-68` |
| CHK-SEC-0033 | Rate limit race condition: find + update is not atomic (concurrent requests can exceed limit) | FAIL | MEDIUM | `packages/server/src/middleware/rate-limit.ts:48-85` |
| CHK-SEC-0034 | Rate limit middleware exported but not applied to most routers (only exported, not mounted) | FAIL | HIGH | `packages/server/src/index.ts:52` |

### CORS Policy

| ID | Check | Status | Severity | File |
|----|-------|--------|----------|------|
| CHK-SEC-0035 | Wildcard `*.vercel.app` in CORS origin allows any Vercel-hosted app to make requests | FAIL | HIGH | `packages/server/src/middleware/cors.ts:32` |
| CHK-SEC-0036 | Same-origin GET without Origin header gets `Access-Control-Allow-Origin: *` | FAIL | MEDIUM | `packages/server/src/middleware/cors.ts:28-29` |
| CHK-SEC-0037 | CORS origins hardcoded, not loaded from per-project domain config | WARN | LOW | `packages/server/src/middleware/cors.ts:13-19` |
| CHK-SEC-0038 | Domain lock middleware checks referer but referer is spoofable | WARN | LOW | `packages/server/src/middleware/cors.ts:60-86` |

### Schema Migration State

| ID | Check | Status | Severity | File |
|----|-------|--------|----------|------|
| CHK-SEC-0039 | No Prisma migrations directory exists - schema has NEVER been deployed to any database | FAIL | CRITICAL | `apps/web/prisma/` (no migrations/ directory) |
| CHK-SEC-0040 | Schema is 1,104 lines, comprehensive, well-indexed, multi-tenant aware | PASS | - | `apps/web/prisma/schema.prisma` |
| CHK-SEC-0041 | Dual schema identity: User has both legacy (orgId, orgRole, apiKey, plan) and new (Membership, Organization) fields | WARN | MEDIUM | `apps/web/prisma/schema.prisma:44-61` |

### Billing Model

| ID | Check | Status | Severity | File |
|----|-------|--------|----------|------|
| CHK-SEC-0042 | Stripe integration is structurally complete (customer, checkout, usage, webhooks) | PASS | - | `packages/server/src/billing/stripe-integration.ts` |
| CHK-SEC-0043 | Stripe client uses lazy `require('stripe')` - graceful when package missing | PASS | - | `packages/server/src/billing/stripe-integration.ts:29-43` |
| CHK-SEC-0044 | Stripe webhook handler verifies signature (constructEvent) | PASS | - | `packages/server/src/billing/stripe-integration.ts:125` |
| CHK-SEC-0045 | Stripe webhook handlers are placeholder stubs - checkout.session.completed and invoice.payment_failed have TODO comments, no DB updates | FAIL | HIGH | `packages/server/src/billing/stripe-integration.ts:131-156` |
| CHK-SEC-0046 | Plan pricing inconsistency: Billing page shows Pro=$49/mo, but usage-events.ts defaults Pro=$800/mo | FAIL | HIGH | `packages/dashboard/src/pages/Billing.tsx:48` vs `packages/server/src/billing/usage-events.ts:200` |
| CHK-SEC-0047 | Billing reconciliation system exists but requires injected DB adapter (no adapter wired) | WARN | MEDIUM | `packages/server/src/billing/reconciliation.ts:31-32` |
| CHK-SEC-0048 | Quota middleware uses fire-and-forget increment on response finish (can lose increments on crash) | WARN | LOW | `packages/server/src/middleware/quota.ts:86-92` |

### Dashboard API Integration

| ID | Check | Status | Severity | File |
|----|-------|--------|----------|------|
| CHK-SEC-0049 | packages/dashboard (Vite/React): ALL pages use hardcoded mock data, zero API calls | FAIL | CRITICAL | `packages/dashboard/src/pages/` (all 4 pages) |
| CHK-SEC-0050 | apps/web/dashboard (Next.js): uses hardcoded mock data, zero API calls | FAIL | CRITICAL | `apps/web/src/app/dashboard/page.tsx:48-70` |
| CHK-SEC-0051 | Two separate dashboard implementations exist with overlapping scope - unclear which is canonical | FAIL | HIGH | `packages/dashboard/` vs `apps/web/src/app/dashboard/` |
| CHK-SEC-0052 | Dashboard API keys page generates fake keys client-side (`Math.random()`) | FAIL | HIGH | `packages/dashboard/src/pages/ApiKeys.tsx:91` |
| CHK-SEC-0053 | apps/web dashboard page exposes full API key strings in client state (not masked) | FAIL | HIGH | `apps/web/src/app/dashboard/page.tsx:58,65` |
| CHK-SEC-0054 | No authentication/session on either dashboard - any visitor can access | FAIL | CRITICAL | Both dashboard implementations |

### Webhook Security

| ID | Check | Status | Severity | File |
|----|-------|--------|----------|------|
| CHK-SEC-0055 | Webhook payloads signed with HMAC-SHA256 per-endpoint secret | PASS | - | `packages/server/src/webhooks/dispatcher.ts:101-103` |
| CHK-SEC-0056 | Signature includes timestamp and nonce headers | PASS | - | `packages/server/src/webhooks/dispatcher.ts:122-133` |
| CHK-SEC-0057 | Delivery retry with exponential backoff (10s, 30s, 1m, 5m, 1h) + dead-letter queue | PASS | - | `packages/server/src/webhooks/dispatcher.ts:95-96` |
| CHK-SEC-0058 | Dead-letter queue is in-memory only (lost on restart) | FAIL | MEDIUM | `packages/server/src/webhooks/dispatcher.ts:35` |
| CHK-SEC-0059 | Replay protection not implemented on webhook delivery (idempotencyKey header sent but not enforced receiver-side) | WARN | LOW | `packages/server/src/webhooks/dispatcher.ts:116` |
| CHK-SEC-0060 | Webhook dispatcher blocks in retry loop (synchronous sleep) - will stall calling thread | FAIL | MEDIUM | `packages/server/src/webhooks/dispatcher.ts:180` |

### Session Management

| ID | Check | Status | Severity | File |
|----|-------|--------|----------|------|
| CHK-SEC-0061 | AvatarSession has token + expiresAt with DB index | PASS | - | `apps/web/prisma/schema.prisma:363-376` |
| CHK-SEC-0062 | Session token generated with cuid() (not cryptographically random) | FAIL | MEDIUM | `apps/web/prisma/schema.prisma:364` |
| CHK-SEC-0063 | No session cleanup/expiry enforcement found (expired sessions never purged) | FAIL | MEDIUM | All server code |
| CHK-SEC-0064 | Canonical Identity Store is in-memory only (lost on restart, not multi-instance safe) | FAIL | HIGH | `packages/server/src/identity/canonical-store.ts:60` |

### Security Headers & Miscellaneous

| ID | Check | Status | Severity | File |
|----|-------|--------|----------|------|
| CHK-SEC-0065 | HSTS with preload, CSP, X-Content-Type-Options, X-Frame-Options, Permissions-Policy all set | PASS | - | `packages/server/src/middleware/security-headers.ts` |
| CHK-SEC-0066 | Replay protection store exists for tool tokens (in-memory with TTL cleanup) | PASS | - | `packages/server/src/lib/security/replay-store.ts` |
| CHK-SEC-0067 | Security audit logger exists (structured JSON, in-memory) | PASS | - | `packages/server/src/lib/security/audit-logger.ts` |
| CHK-SEC-0068 | Audit log, replay store, and DLQ are all in-memory - no persistence layer | FAIL | HIGH | Multiple files |

---

## Critical Findings Summary

### P0 - Must Fix Before Any Production Traffic

1. **No Prisma migrations exist** (CHK-SEC-0039): The 1,104-line schema has never been deployed. No database tables exist.

2. **Most API routes lack authentication** (CHK-SEC-0023): Only 4 of ~20+ route handlers apply `requireApiKey`. Endpoints like `/reconstruct`, `/conform`, `/generate`, `/capture`, `/deep-stack` are wide open.

3. **Dashboard is 100% mock data** (CHK-SEC-0049, CHK-SEC-0050): Both dashboard implementations render hardcoded fake data. Zero integration with the real API key, usage, or billing endpoints.

4. **No RBAC enforcement** (CHK-SEC-0027): Role data is stored (owner/admin/member/viewer) but never checked. Any API key holder has full access.

5. **Legacy plaintext API keys** (CHK-SEC-0011): The `User.apiKey` field stores keys in cleartext. The Next.js auth middleware looks them up by raw value.

6. **Dashboard has no auth** (CHK-SEC-0054): Neither dashboard implementation has login, session verification, or access control.

### P1 - High Priority

7. **Stripe webhook handlers are stubs** (CHK-SEC-0045): Signature verification works but event handlers have TODO comments instead of DB updates.

8. **Pricing inconsistency** (CHK-SEC-0046): Dashboard shows Pro at $49/mo; server defaults show $800/mo.

9. **Permission arrays never checked** (CHK-SEC-0028): API keys carry permissions (reconstruct, conform, export) but no middleware validates them against the requested operation.

10. **CORS wildcard on *.vercel.app** (CHK-SEC-0035): Any Vercel deployment can make authenticated cross-origin requests.

11. **Key creation lacks RBAC** (CHK-SEC-0018): Any authenticated API key can create new API keys for its org.

12. **In-memory state stores** (CHK-SEC-0068): Canonical identity, audit logs, replay protection, and dead-letter queue are all lost on restart.

---

## Remediation Plan

### Wave 1: Authentication & Authorization (Week 1)

| Action | Priority | Effort | Checklist IDs |
|--------|----------|--------|---------------|
| Run `npx prisma migrate dev` to generate and apply initial migration | P0 | 2h | CHK-SEC-0039 |
| Apply `requireApiKey` middleware to all route handlers globally (Express app.use) | P0 | 4h | CHK-SEC-0023 |
| Create RBAC middleware that checks `req.permissions` against route requirements | P0 | 8h | CHK-SEC-0027, CHK-SEC-0028 |
| Hash legacy `User.apiKey` values, migrate Next.js auth to hash-based lookup | P0 | 4h | CHK-SEC-0011, CHK-SEC-0009 |
| Add auth gate to dashboard (Supabase auth session check) | P0 | 4h | CHK-SEC-0054 |

### Wave 2: Dashboard Integration (Week 2)

| Action | Priority | Effort | Checklist IDs |
|--------|----------|--------|---------------|
| Wire dashboard ApiKeys page to real `/v1/keys` endpoint | P0 | 6h | CHK-SEC-0049, CHK-SEC-0052 |
| Wire dashboard Usage page to real usage event queries | P0 | 6h | CHK-SEC-0049 |
| Wire dashboard Billing page to Stripe customer portal | P1 | 4h | CHK-SEC-0049 |
| Decide canonical dashboard (recommend: consolidate into apps/web) | P1 | 2h | CHK-SEC-0051 |
| Remove full key display from apps/web dashboard; show masked prefix only | P1 | 1h | CHK-SEC-0053 |

### Wave 3: Billing & Webhook Hardening (Week 3)

| Action | Priority | Effort | Checklist IDs |
|--------|----------|--------|---------------|
| Complete Stripe webhook handlers (update org billing status on events) | P1 | 8h | CHK-SEC-0045 |
| Resolve pricing inconsistency (align default plans) | P1 | 2h | CHK-SEC-0046 |
| Wire reconciliation DB adapter | P1 | 4h | CHK-SEC-0047 |
| Move DLQ, audit log, replay store to Prisma-backed persistence | P1 | 8h | CHK-SEC-0058, CHK-SEC-0068 |
| Make webhook delivery async (queue-based, not blocking) | P1 | 6h | CHK-SEC-0060 |

### Wave 4: Hardening (Week 4)

| Action | Priority | Effort | Checklist IDs |
|--------|----------|--------|---------------|
| Add key rotation endpoint (atomic revoke + create) | P2 | 4h | CHK-SEC-0016 |
| Add key expiry/TTL support | P2 | 4h | CHK-SEC-0017 |
| Make rate limit atomic (Postgres advisory lock or `UPDATE ... RETURNING`) | P2 | 4h | CHK-SEC-0033 |
| Narrow CORS to registered project domains only | P2 | 4h | CHK-SEC-0035, CHK-SEC-0037 |
| Use cryptographically random session tokens | P2 | 1h | CHK-SEC-0062 |
| Add session cleanup cron | P2 | 2h | CHK-SEC-0063 |
| Move canonical identity store to Prisma | P2 | 4h | CHK-SEC-0064 |
| Clean up legacy User fields (orgId, orgRole, apiKey, plan) | P2 | 4h | CHK-SEC-0041 |

---

## Blackboard Post

```
BLACKBOARD_ENTRY:
  agent: ux-excellence
  domain: auth-schema-dashboard
  timestamp: 2026-03-30T00:00:00Z
  risk_scores:
    auth: 4
    schema: 3
    dashboard: 4
  critical_count: 6
  high_count: 6

  key_findings:
    - 16_of_20_routes_lack_auth_middleware
    - no_prisma_migrations_deployed
    - both_dashboards_100pct_mock_data
    - no_rbac_enforcement_anywhere
    - legacy_plaintext_api_keys_in_user_table
    - stripe_webhook_handlers_are_stubs
    - pricing_mismatch_49_vs_800_per_month
    - all_security_stores_in_memory_only

  architecture_notes:
    - express_server_auth_uses_sha256_hash_lookup_correct
    - nextjs_auth_uses_plaintext_lookup_incorrect
    - tenant_guard_utilities_exist_but_not_wired
    - webhook_dispatcher_well_designed_but_blocking
    - billing_reconciliation_system_complete_but_unwired

  blockers_for_production:
    - run_prisma_migrate
    - apply_global_auth_middleware
    - wire_dashboard_to_real_apis
    - implement_rbac_middleware
    - add_dashboard_authentication
```
