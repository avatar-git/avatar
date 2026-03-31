# Billing and Metering Architecture

## Primary Billable Unit

**Avatars created per month** is the single publicly disclosed commercial meter.

This means:
- The billable event is a **successful avatar creation** (identity package reaches READY status)
- Failed attempts, abandoned sessions, and preview-only interactions do NOT count
- Sessions, renders, API calls, webhook deliveries, and SDK initializations are **operationally tracked** but NOT separately billed to customers
- SDKs and API access are **plan-gated entitlements**, not usage-priced per installation or per call

## Plan Structure (Admin-Configurable)

**Plans are NOT hardcoded.** Plan names, prices, avatar quotas, overage rates, and entitlements are all configurable by the platform admin via database, config file, or API. The values below are **shipped defaults** that can be overridden at any time without code changes.

See `packages/server/src/billing/usage-events.ts` for the `PlanConfig` interface and `loadPlansFromAdmin()` function.

### Default Plans (shipped configuration)

#### Free Integration Tier (default: `id: "free"`)
- Standard integration tutorials (web, Unity, Unreal)
- Basic hosted creator access
- Watermarked preview renders
- Community support
- **No API access, no Web SDK, no custom branding**
- Default: 50 avatars/month (configurable)
- Default: 7-day asset retention (configurable)

#### Pro Plan (default: `id: "pro"`)
- Default: 1,000 avatars/month included (configurable)
- Default: $0.15 per extra avatar overage (configurable)
- API access
- Web SDK
- Unity SDK (Android, iOS, WebGL)
- Custom branding / white-label (partial)
- Own user management
- Custom garments upload
- Standard + MetaHuman-Ready output tiers
- Default: 30-day asset retention (configurable)
- Default: 10 concurrent jobs (configurable)
- Email support

#### Enterprise Plan (default: `id: "enterprise"`)
- Default: unlimited avatars/month (configurable / negotiated)
- All Pro features plus:
- Native Unreal SDK [beta] access
- MetaHuman-Conformed output tier
- Custom MetaHuman templates
- Animation-ready packages (Live Link)
- Full white-label (no platform branding)
- Dedicated cloud server option
- Default: 365-day asset retention (configurable)
- Default: 50 concurrent jobs (configurable)
- SLA, SSO/SAML, data residency (all configurable)

### Admin Plan Management

Admins can:
- **Create new plans** with arbitrary IDs, names, quotas, and entitlements
- **Modify existing plans** (quota changes take effect at next billing period)
- **Remove plans** (existing subscribers unaffected until renewal)
- **Override per-tenant** (custom quotas for specific orgs beyond plan defaults)

All plan configuration is stored in the database and loaded at server startup via `loadPlansFromAdmin()`. The default plans above are fallback values used only when no admin configuration exists.

## What Triggers the Billable Event

The avatar creation counter increments when:
1. A reconstruction job reaches `COMPLETE` status (identity package ready)
2. AND the avatar entity transitions to `READY` state

It does NOT increment for:
- Session creation (access/runtime unit, not billable)
- Preview-only interactions (browser-side DECA MobileNetV2, no server reconstruction)
- Failed reconstruction attempts
- Abandoned uploads
- SDK initialization events
- API calls (plan-gated, not metered)

## Entitlement Matrix (Default Configuration)

Each row is an admin-configurable entitlement flag in the `PlanConfig.entitlements` map. The table below shows **shipped defaults**. Admins can change any cell.

| Entitlement Key | Free (default) | Pro (default) | Enterprise (default) |
|----------------|---------------|-----|-----------|
| `apiAccess` | No | Yes | Yes |
| `webSdkAccess` | No | Yes | Yes |
| `unitySdkAccess` | Yes (tutorials) | Yes | Yes |
| `unrealSdkAccess` | No | By request | Yes |
| `ownUserManagement` | No | Yes | Yes |
| `customBranding` | No | Yes (partial) | Yes (full) |
| `customGarments` | No | Yes | Yes |
| `metahumanReadyOutput` | No | Yes | Yes |
| `metahumanConformOutput` | No | No | Yes |
| `animationReadyOutput` | No | No | Yes |

Additional entitlement keys can be added by admins without code changes — the system uses a `Record<string, boolean>` map, not a fixed enum.

## Metering Architecture

### Billable Events (avatar volume)

Only one event type counts toward the monthly avatar quota:
```json
{
  "eventType": "avatar.created",
  "orgId": "org_xxxx",
  "projectId": "prj_xxxx",
  "avatarId": "avt_xxxx",
  "timestamp": "2026-03-28T12:05:00Z",
  "outputTier": "standard",
  "billable": true
}
```

### Operational Events (tracked, not billed to customer)

These are tracked for observability, abuse prevention, and analytics:

| Event | Tracked | Billed | Purpose |
|-------|---------|--------|---------|
| Session created | Yes | No | Access control, analytics |
| SDK initialized | Yes | No | Usage analytics |
| Image uploaded | Yes | No | Abuse prevention |
| Reconstruction started | Yes | No | Capacity planning |
| Reconstruction completed | Yes | **Yes** (as avatar) | Billing meter |
| Reconstruction failed | Yes | No | Diagnostics |
| MetaHuman conform completed | Yes | No (included in avatar) | Premium feature tracking |
| Render generated | Yes | No | Capacity planning |
| Asset downloaded | Yes | No | CDN analytics |
| Webhook delivered | Yes | No | Delivery reliability |
| API request | Yes | No | Rate limiting, analytics |
| Mistral review completed | Yes | No | Internal cost tracking |

### Internal Cost Tracking (platform operational costs)

These are tracked for our own cost management, not billed to customers:

| Cost Center | How Tracked | Notes |
|-------------|------------|-------|
| GPU compute (reconstruction) | Per-job duration + GPU type | Major cost driver |
| GPU compute (MetaHuman conform) | Per-conform-job duration | Enterprise feature |
| Mistral AI API tokens | Per-review token count | ~1-3K tokens per review |
| R2 storage | GB-month per tenant | Asset retention |
| CDN bandwidth | GB transferred | Asset downloads |
| Webhook delivery | Attempt count | Retry overhead |

## Quota Enforcement

| Check | When | Action |
|-------|------|--------|
| Monthly avatar limit | Before reconstruction job creation | Reject with `quota_exceeded` (402) |
| Concurrent job limit | Before job creation | Queue or reject with `concurrent_limit` |
| Rate limit (API) | Per API request | 429 Too Many Requests |
| Storage limit | After asset creation | Warn developer, then auto-archive oldest |
| Entitlement check | Before SDK/API feature use | 403 if feature not in plan |

### Overage Policy
- **Free:** Hard cap at 50 avatars, no overage
- **Pro:** Soft cap at 1,000 avatars, then $0.15 per extra avatar (automatic)
- **Enterprise:** Negotiated volume, typically no hard cap

## Billing Scope

Billing is scoped at the **project level** (not per-user, not per-SDK):
- Every API customer creates a **project** in the developer portal
- Project gets unique domain + access token
- Users belong to the project
- Avatars are created under project users
- Monthly avatar count aggregates at the project/account level

```
Account (org_xxxx)
└── Project (prj_xxxx)
    ├── Domain + Access Token
    ├── Users (anonymous, created via API)
    │   └── Avatars (billable unit)
    ├── Sessions (transient, not billed)
    └── Monthly Avatar Count → Plan Quota Check
```

## Developer Dashboard Metrics

| Metric | Granularity | Retention | Developer Visible |
|--------|------------|-----------|-------------------|
| Avatars created (success) | Daily | 90 days | Yes |
| Avatars remaining in quota | Real-time | Current period | Yes |
| Overage count | Daily | 90 days | Yes |
| Mean reconstruction time | Hourly | 90 days | Yes |
| API request volume | Hourly | 30 days | Yes |
| Error rate by reason code | Hourly | 90 days | Yes |
| Webhook delivery success | Hourly | 30 days | Yes |
| Asset storage used | Daily | 90 days | Yes |
