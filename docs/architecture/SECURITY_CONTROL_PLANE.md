# Security Control Plane

## Trust Boundaries

```
Developer App → [API Key Auth] → Platform API → [JWT Token] → Tool Gateway → Internal Services
                                        ↓
                                  [Tenant Guard]
                                        ↓
                                  [R2 Scoped Access]
```

## Tool Gateway Security Model

Mistral AI never calls internal services directly. All tool invocations pass through the Tool Gateway, which enforces:

1. **JWT Verification** — HMAC-SHA256 signed tokens with claims: sub, aud, tenant_id, job_id, allowed_tools, exp (≤5min), jti
2. **Replay Protection** — JTI consumed on first use, rejected on subsequent attempts (in-memory store with TTL cleanup)
3. **Tool Authorization** — Each token explicitly lists which tools can be called; unlisted tools are denied
4. **Tenant Consistency** — Token's tenant_id and job_id must match the request context
5. **Rate Limiting** — Per-tenant, per-tool, 100 calls/minute
6. **Audit Logging** — Every invocation (success or denial) logged with correlation IDs

## Token Lifecycle

1. Orchestrator calls `mintToolToken({ tenantId, jobId, allowedTools, ttlMs: 300000 })`
2. Token is a 3-part JWT: `header.payload.signature`
3. Gateway calls `verifyToolToken(token)` → checks signature, audience, subject, expiry
4. Gateway calls `consumeOrReject(jti)` → replay check
5. Gateway calls `isToolAuthorized(claims, toolName)` → capability check
6. Gateway calls `isTenantConsistent(claims, tenantId, jobId)` → context check
7. If all pass → route to service handler
8. Every step logged via `logSecurityEvent()`

## Tenant Isolation

| Layer | Enforcement |
|-------|-------------|
| API | API key resolves to org + project + plan |
| Database | All queries scoped by org_id |
| R2 Storage | Paths prefixed by `{org_id}/{project_id}/{user_id}/` |
| Signed URLs | Tenant scope validated before signing |
| Webhooks | Endpoints owned by org, HMAC signed with org secret |
| Billing | Events attributed to org_id |
| Tool Gateway | Token tenant_id must match request context |

## Webhook Signing

- Algorithm: HMAC-SHA256
- Secret: per-tenant (stored in Organization.webhookSecret)
- Headers: X-Webhook-Signature, X-Webhook-Timestamp, X-Webhook-Nonce, X-Idempotency-Key
- Verification: developer computes HMAC of raw body with their secret, compares to signature header

## Signed URL Policy

| Operation | Max TTL | Scope |
|-----------|---------|-------|
| Upload | 15 minutes | Tenant-specific path only |
| Download | 4 hours | Tenant-specific or shared (flame/, models/) |

No directory listing. No wildcard paths. Audit log entry on every URL mint.

## Security Reason Codes

| Code | Context |
|------|---------|
| TOOL_TOKEN_MISSING | No token in request |
| TOOL_TOKEN_INVALID | Malformed or bad signature |
| TOOL_TOKEN_EXPIRED | Past exp claim |
| TOOL_TOKEN_REPLAYED | JTI already consumed |
| TOOL_NOT_AUTHORIZED | Tool not in allowed_tools |
| TOOL_TENANT_MISMATCH | Token tenant ≠ request tenant |
| TOOL_JOB_MISMATCH | Token job ≠ request job |
| TENANT_ACCESS_DENIED | Cross-tenant resource access |
| SIGNED_URL_TENANT_MISMATCH | URL target outside tenant scope |
| RATE_LIMIT_HIT | Per-tenant rate limit exceeded |
