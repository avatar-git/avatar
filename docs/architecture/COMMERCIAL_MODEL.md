# Commercial Model — Definitive Reference

## What We Provide to Customers/Developers

Multiple integration paths, not a single SDK product:
- **Web SDK** (`@morphaze/avatar-sdk`) for embedding the creator in web apps
- **REST API** for backend control
- **Unity SDK/samples** for WebGL and Android/iOS
- **Native Unreal Engine SDK** [beta]
- Platform integration guidance for web, mobile, Unity, Unreal

## What Is Actually Being Sold

A **hosted avatar platform** where customers receive:
- Access to the hosted creator/runtime
- Developer portal access
- Project/domain/token/session control
- API + Web SDK on paid tiers
- Custom branding / garments / own user management on paid tiers
- Higher-touch operational features on Enterprise

SDKs are not the product — they are delivery/integration layers into the hosted service.

## Plan Structure

### Free Layer
- Standard integration tutorials (web/Unity/Unreal/mobile)
- Basic experimentation and embedded use
- Lower-control integration

### Pro Layer (Primary Developer Product)
- API access
- Web SDK
- Custom UX/UI control
- Own user management
- Custom branding
- Custom garments
- Priority support
- Included monthly avatar volume

### Enterprise Layer
- Dedicated cloud server
- Full body scans
- Custom T&Cs
- Dedicated support
- Other custom requirements

## Billing Model

### Primary Public Meter
**Avatars created per month** — the only clearly disclosed billing unit.

- Default Pro quota: 1,000 avatars/month (admin-configurable)
- Default overage: $0.15 per extra avatar (admin-configurable)

This is NOT:
- Seats
- SDK installations
- API call volume
- Per-render pricing
- Webhook volume

### Plan-Gated Entitlements (Not Separately Metered)
- Web SDK
- API access
- Own user management
- Custom garments
- Custom branding / UX customization
- Native Unreal beta access
- Enterprise support/infrastructure extras

### Billable Object
**Avatar** — the primary internal billable entity.
- Pricing is phrased in avatars/month
- Avatar is a first-class, durable API entity
- Session is transient (access/runtime unit, not billed)

### Billing Scope
**Per project** (or per account with project-level aggregation):
```
project/account → entitlement flags + included quota + consumed avatar count + overage count
```

### Internal Telemetry (Tracked, Not Publicly Billed)
- Session count
- Avatar-ready events
- Render task count
- Export count
- Webhook deliveries
- API activity
- SDK init/load events
- Asset uploads
- Project usage health

These are operational observability — not confirmed public commercial meters.

## One-Sentence Summary

We sell hosted avatar infrastructure with plan-gated SDK/API capabilities, charging mainly by avatar creation volume rather than by SDK installs, seats, or API-call usage.

## Implementation References

- Plans are admin-configurable: `packages/server/src/billing/usage-events.ts` (`PlanConfig` interface)
- Entitlements are `Record<string, boolean>` — extensible without code changes
- Billing events: `emitUsageEvent()` with `avatar.created` as the only billable type
- Quota enforcement: `checkAvatarQuota()` checks monthly count against plan limit
- All values are defaults that can be overridden via `loadPlansFromAdmin()`
