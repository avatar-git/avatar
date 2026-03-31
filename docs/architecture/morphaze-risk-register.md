# Morphaze Risk Register

> Identified risks ranked by severity (P0 critical → P3 low), with impact, likelihood, and mitigation.

---

## P0 — CRITICAL (Must fix before any production use)

| # | Risk | Impact | Likelihood | Current State | Mitigation |
|---|------|--------|------------|---------------|------------|
| R01 | **Job data loss on server restart** | All active jobs lost, user data potentially corrupted | Certain (restart = loss) | Jobs stored in `new Map()` only | Migrate to Redis/BullMQ + PostgreSQL persistence immediately |
| R02 | **License violation in production** | Legal action from MPI, potential injunction | High (flags enable NC models by default) | Feature flags enable MICA, SMIRK, SPARK (all non-commercial) | Split config: production.env disables NC models; add runtime gate |
| R03 | **No biometric data retention enforcement** | GDPR/BIPA violation, regulatory fine (up to 4% revenue or $5K per incident under BIPA) | High (no cron job exists) | Policy documented but not implemented | Implement retention cron + auto-delete + audit log |
| R04 | **GDPR erasure not implemented** | Regulatory fine, user complaint to DPA | High (endpoint returns 200 but does nothing) | Endpoint exists, no actual deletion | Implement full purge: R2 assets, DB records, anonymize billing |
| R05 | **Deep Stack entirely simulated** | No actual avatar output produced | Certain | All 8 stages use setTimeout | Implement Blender scripts, compression, encryption, R2 upload |

---

## P1 — HIGH (Must fix before beta/launch)

| # | Risk | Impact | Likelihood | Current State | Mitigation |
|---|------|--------|------------|---------------|------------|
| R06 | **75% of ONNX models not exported** | Server ML pipeline cannot run | Certain | Only TDDFA + Audio2Face exported | Complete ONNX export + validation for all server models |
| R07 | **No GPU compute infrastructure** | Cannot run server-tier models | Certain | No instances provisioned | Provision A10G/L4 instances with auto-scaling |
| R08 | **MetaHuman conform not implemented** | Core premium feature unavailable | Certain | Docker + state machine only | Implement UE5 headless + conform automation (4+ weeks) |
| R09 | **No queue system** | ML inference blocks API thread, no retry on failure | Certain | Synchronous processing | Implement BullMQ + Redis |
| R10 | **Mistral QA auto-approves everything** | Poor quality avatars reach users without review | Certain | Orchestrator returns "approve" always | Wire Mistral API with tool calling |
| R11 | **No monitoring or alerting** | Cannot detect outages, performance degradation | Certain | Sentry DSN exists but not initialized | Deploy Sentry, Datadog/Grafana, PagerDuty |
| R12 | **Stripe billing not wired** | Cannot charge customers, no revenue | Certain | Prisma schema only | Implement Checkout, webhooks, usage metering |
| R13 | **Frontend editor panels disconnected** | Customization doesn't work (sliders do nothing) | Certain | UI renders, no mesh update | Connect sliders to FLAME params + re-render |
| R14 | **Export buttons unimplemented** | Users cannot download their avatars | Certain | Buttons render, onClick empty | Implement GLB export via glTF-Transform |
| R15 | **FLAME runs on main thread** | UI freezes during avatar generation | Likely | No Web Worker | Move computation to dedicated Worker |
| R16 | **No test coverage** | Regressions undetected, unsafe deploys | Certain | Only security + Mistral regression tests | Implement unit + integration + E2E tests |
| R17 | **Dashboard uses mock data** | Developer cannot manage projects | Certain | Hardcoded project list | Connect to real API endpoints |
| R18 | **UE5 SaaS licensing unverified** | Epic may prohibit headless SaaS use | Medium | No legal review done | Contact Epic licensing, get written confirmation |

---

## P2 — MEDIUM (Should fix before GA)

| # | Risk | Impact | Likelihood | Current State | Mitigation |
|---|------|--------|------------|---------------|------------|
| R19 | **No staging environment** | Testing happens in production | High | Only dev + production described | Deploy staging with identical topology |
| R20 | **No database migrations** | Schema changes break production | High | No migration files committed | Generate + commit Prisma migrations |
| R21 | **No CI/CD pipeline** | Manual deploys, human error | High | Only Blender worker GH Action | Implement full CI (lint+test+build) + CD (staging→prod) |
| R22 | **No load testing** | Unknown capacity limits | High | No load test scripts | Create k6 scripts, run before launch |
| R23 | **CORS too permissive** | Cross-origin attacks possible | Medium | No domain lock | Enforce per-project domain whitelist |
| R24 | **No CSRF protection** | State-changing requests vulnerable | Medium | No CSRF tokens | Add CSRF middleware |
| R25 | **ArcFace/InsightFace non-commercial** | Core identity model has license risk | Medium | Used in fusion pipeline | Negotiate commercial license or find alternative |
| R26 | **No disaster recovery tested** | Data loss on infrastructure failure | Medium | Backups not configured | Implement + test DR plan |
| R27 | **R2 lifecycle rules not set** | Stale assets accumulate, storage cost grows | Medium | No auto-delete | Configure per-plan retention lifecycle |
| R28 | **No request validation (zod/joi)** | Invalid data reaches pipeline | Medium | Basic MIME checks only | Add schema validation middleware |
| R29 | **P2-P6 pipelines not implemented** | Only photo pipeline works | Certain | Chat endpoint, video ingest, live camera missing | Implement per roadmap (Phase 2) |
| R30 | **Native SDKs not implemented** | No Unity/iOS/Android integration | Certain | Stubs only | Implement when demand warrants |

---

## P3 — LOW (Nice to have, plan for future)

| # | Risk | Impact | Likelihood | Current State | Mitigation |
|---|------|--------|------------|---------------|------------|
| R31 | No SSO/SAML for Enterprise | Enterprise adoption barrier | Low | Not started | Plan for post-launch |
| R32 | No multi-region deployment | Latency for non-US users | Low | Single region | Plan EU expansion |
| R33 | No SOC 2 certification | Enterprise compliance barrier | Low | Not started | Begin readiness assessment |
| R34 | No VRM export | VTuber/social use case limited | Low | Types defined, no implementation | Implement in Deep Stack |
| R35 | No Gaussian avatar rendering | Advanced feature unavailable | Low | Algorithm implemented, untested | Test + integrate with renderer |

---

## RISK HEAT MAP

```
              High Impact                Low Impact
            ┌─────────────────┬─────────────────┐
High        │ R01 R02 R03     │ R15 R17         │
Likelihood  │ R04 R05 R06     │ R21 R22         │
            │ R07 R08 R09     │                 │
            │ R10 R11 R12     │                 │
            │ R13 R14 R16     │                 │
            ├─────────────────┼─────────────────┤
Medium      │ R18 R25         │ R23 R24 R27     │
Likelihood  │ R26 R29         │ R28 R30         │
            ├─────────────────┼─────────────────┤
Low         │ R33             │ R31 R32 R34 R35 │
Likelihood  │                 │                 │
            └─────────────────┴─────────────────┘
```

---

## TOP 5 RISKS BY COMBINED SEVERITY

1. **R01 — Job data loss** (P0): Certain data loss on any restart. Fix: 1 day.
2. **R02 — License violation** (P0): Production use of NC models = legal risk. Fix: 1 day.
3. **R03/R04 — GDPR non-compliance** (P0): Biometric data handling. Fix: 1 week.
4. **R05 — No avatar output** (P0→P1): Deep Stack simulated = no product. Fix: 2 weeks.
5. **R06 — Models not exported** (P1): Server ML cannot run. Fix: 2-3 weeks.
