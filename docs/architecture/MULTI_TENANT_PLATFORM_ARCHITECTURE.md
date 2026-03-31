# Multi-Tenant Platform Architecture

## Overview

The avatar platform serves multiple developer tenants, each with their own apps, users, and assets. Every request flows through tenant-scoped isolation.

## Tenant Model

```
Organization (tenant)
├── API Keys (multiple per org)
├── Apps (iOS, Android, Web)
│   ├── App Sessions
│   │   ├── Capture Sessions
│   │   ├── Reconstruction Jobs
│   │   └── Assets
│   └── Users (end-users of the developer's app)
├── Webhook Endpoints
├── MetaHuman Templates (shared or custom)
└── Billing Account
```

### Entity Hierarchy

| Entity | Scope | ID Format | Lifetime |
|--------|-------|-----------|----------|
| Organization | Top-level tenant | `org_xxxx` | Permanent |
| API Key | Per-org, multiple | `ak_live_xxxx` / `ak_test_xxxx` | Revocable |
| App | Per-org | `app_xxxx` | Permanent |
| User | Per-app end-user | `usr_xxxx` | Configurable retention |
| Session | Per-user capture | `ses_xxxx` | 1 hour default, configurable |
| Job | Per-session reconstruction | `job_xxxx` | Until complete + retention |
| Asset | Per-job output | `ast_xxxx` | Configurable retention (default 30 days) |

## Environment Separation

| Environment | API Keys | Data | Billing |
|------------|----------|------|---------|
| Sandbox | `ak_test_*` | Isolated test data | Free, rate-limited |
| Production | `ak_live_*` | Real user data | Metered |

Sandbox and production environments are fully isolated. Test API keys cannot access production assets and vice versa.

## Asset Namespace Isolation

All assets are namespaced by tenant:
```
r2://avatar-assets/{org_id}/{app_id}/{user_id}/{asset_id}/
```

No cross-tenant asset access is possible. Signed URLs are scoped to the requesting tenant.

## Security Boundaries

| Boundary | Enforcement |
|----------|-------------|
| API authentication | API key in `Authorization: Bearer` header |
| Tenant isolation | All queries scoped by `org_id` |
| User isolation | Assets scoped by `org_id + user_id` |
| Upload authorization | Pre-signed URLs with tenant + session scope |
| Asset retrieval | Signed URLs with expiry (default 24h) |
| Webhook verification | HMAC-SHA256 signature on all webhook payloads |
| Rate limiting | Per-API-key, configurable per plan |

## Per-Tenant Configuration

| Setting | Default | Configurable |
|---------|---------|-------------|
| Max concurrent jobs | 10 | Yes (plan-dependent) |
| Asset retention days | 30 | Yes (7-365) |
| Max image upload size | 10MB | Yes (up to 25MB) |
| Max images per session | 24 | Yes (1-48) |
| Output tiers enabled | Standard | Yes (Standard, Premium, Enterprise) |
| MetaHuman conform enabled | No | Yes (Enterprise plan) |
| Webhook retry attempts | 3 | Yes (1-10) |
| Custom MetaHuman templates | No | Yes (Enterprise plan) |

## Regional Strategy

Phase 1: Single region (US-East)
Phase 2: EU region for GDPR compliance
Phase 3: Asia-Pacific for latency

Data residency: configurable per-org for Enterprise plans.
