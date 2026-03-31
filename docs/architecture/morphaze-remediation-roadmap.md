# Morphaze Remediation Roadmap

> Priority-ordered action plan from current state to production. Phased for feasibility.

---

## PHASE 0: CRITICAL FIXES (Week 1) — P0 Blockers

> These must be done before ANY production traffic, even internal testing.

### 0.1 Job Persistence (1 day)
- [ ] Replace `new Map()` job store with Redis (or PostgreSQL)
- [ ] Jobs survive server restart
- [ ] Job TTL: 24h auto-expire for failed/abandoned

### 0.2 License Enforcement (1 day)
- [ ] Create `configs/system/license_gates.json` with per-model commercial status
- [ ] Add runtime check: `if (NODE_ENV=production && model.license !== 'commercial') throw`
- [ ] Split feature flags: `production.env` (MIT/Apache/CC-BY only) vs `research.env`
- [ ] Disable by default: MICA, SMIRK, SPARK, EMOCA, SPECTRE, InsightFace ArcFace
- [ ] Document: which models are production-safe vs research-only

### 0.3 GDPR Minimum (3 days)
- [ ] Implement retention cron: delete R2 assets past plan period
- [ ] Implement erasure handler: DELETE /v1/users/:id → purge DB + R2 + anonymize billing
- [ ] Add consent tracking: record user consent before biometric capture
- [ ] Wire erasure webhook: `user.data.deleted` on completion

### 0.4 Environment Setup (2 days)
- [ ] Create `.env.example` with all variables documented
- [ ] Create `.env.development` with safe defaults
- [ ] Generate Prisma migration from current schema
- [ ] Verify `pnpm turbo build` succeeds from clean state

---

## PHASE 1: MINIMUM VIABLE PIPELINE (Weeks 2-4) — P1 Blockers

> Goal: Single photo → real avatar GLB that a user can download.

### 1.1 ONNX Model Exports (2 weeks)
- [ ] Export DECA ResNet50 → ONNX (parity < 1e-4)
- [ ] Export DECA Detail Decoder → ONNX
- [ ] Export InsightFace Detection → ONNX
- [ ] Export BiSeNet → ONNX
- [ ] Export GFPGAN → ONNX
- [ ] Validate all via L1-L6 validation layers
- [ ] Upload to R2 with manifest
- [ ] For production: use only Apache/MIT/CC-BY models (skip MICA, SMIRK for now)

### 1.2 Server ML Inference Working (3 days)
- [ ] ONNX Runtime Node loads all server models
- [ ] Warm-up on startup, health check reports readiness
- [ ] fuseIdentity() runs end-to-end with real models
- [ ] Integration test: known image → expected FLAME params (±tolerance)

### 1.3 Deep Stack Implementation (2 weeks)
- [ ] Blender Python: import FLAME mesh from OBJ
- [ ] Blender Python: apply UV layout + PBR material baking
- [ ] Mixamo: skeleton rigging (auto-rigger or pre-defined rig)
- [ ] Mixamo: idle animation assignment
- [ ] GLB assembly: mesh + skeleton + animation + morph targets
- [ ] Draco compression
- [ ] AES-256-GCM encryption (per-asset key)
- [ ] R2 upload with presigned URL
- [ ] SSE "complete" event with real delivery URL

### 1.4 Asset Delivery (3 days)
- [ ] GET /v1/avatar/delivery/:id returns real presigned URL + decrypt params
- [ ] Client-side: fetch encrypted GLB → Web Worker decrypt → Three.js load
- [ ] GLB renders in viewport with all blendshapes

### 1.5 Frontend Completion (1 week)
- [ ] Move FLAME computation to Web Worker
- [ ] Connect editor sliders to FLAME params + re-render
- [ ] Implement GLB export (glTF-Transform → download)
- [ ] Add error boundaries at app and section level
- [ ] Add Suspense boundaries around viewport

### 1.6 Queue System (3 days)
- [ ] Deploy Redis (managed)
- [ ] Set up BullMQ for ML inference, Deep Stack, Conform queues
- [ ] API submits jobs to queue (not inline)
- [ ] Workers consume from queue
- [ ] SSE connects to job events (not polling)

**Phase 1 Exit Criteria:**
- Upload 1 photo → get downloadable GLB → render in Three.js
- All using production-safe (commercially licensed) models only

---

## PHASE 2: PLATFORM WIRING (Weeks 5-7)

> Goal: Multi-user SaaS with billing, dashboard, and P2-P6 pipelines.

### 2.1 Billing & Stripe (1 week)
- [ ] Stripe customer creation on org creation
- [ ] Stripe Checkout session for Pro upgrade
- [ ] Webhook handler: invoice.paid, subscription.updated
- [ ] Overage metering: usage records to Stripe
- [ ] Dashboard: plan display, upgrade button, usage meter

### 2.2 Dashboard Real Data (1 week)
- [ ] Project CRUD endpoints
- [ ] API key generation + display
- [ ] Usage visualization from real MonthlyQuota data
- [ ] Webhook configuration UI

### 2.3 Additional Pipelines (2 weeks)
- [ ] P2: Live camera (WebSocket + SPARK frames → temporal fusion)
- [ ] P3: Text chat (Mistral → FLAME params or image gen → photo pipeline)
- [ ] P4: Text + photo (unified chat endpoint)
- [ ] P5: Text + video (ffmpeg frame extraction → frame selection → fusion)
- [ ] P6: Text + photo + video (merged input)

### 2.4 Mistral QA Integration (3 days)
- [ ] Wire actual Mistral API calls (tool use)
- [ ] Shadow mode first (log decisions, don't enforce)
- [ ] Monitor approval/rejection rates
- [ ] Switch to full enforcement after 1 week of shadow

### 2.5 Observability (3 days)
- [ ] Initialize Sentry with DSN
- [ ] Upload source maps for frontend
- [ ] Structured logging: JSON with correlationId
- [ ] Basic metrics: request count, latency, error rate

**Phase 2 Exit Criteria:**
- Multiple users can sign up, create projects, generate avatars, see billing
- All 6 pipelines functional
- Mistral QA running in shadow mode
- Errors captured in Sentry

---

## PHASE 3: QUALITY & ENTERPRISE (Weeks 8-12)

> Goal: MetaHuman conform, premium features, production hardening.

### 3.1 MetaHuman Conform (4 weeks)
- [ ] UE5 headless project setup
- [ ] MetaHuman Identity conform automation
- [ ] Conform worker Docker image (nvidia/cuda + UE5)
- [ ] Pre/post-conform validation
- [ ] Job queue integration
- [ ] GLB output + R2 delivery

### 3.2 Testing (2 weeks)
- [ ] Unit tests for FLAME, fusion, texture projection
- [ ] Integration tests for API endpoints
- [ ] E2E tests for key user flows
- [ ] Load tests (100 concurrent users)
- [ ] Coverage threshold: 60% API, 50% frontend, 80% SDK

### 3.3 Production Hardening (1 week)
- [ ] CI/CD pipeline (lint → test → build → staging → production)
- [ ] Staging environment
- [ ] Database backup + PITR
- [ ] Redis HA (Sentinel)
- [ ] Auto-scaling rules for all workers
- [ ] Disaster recovery drill

### 3.4 Security Audit (1 week)
- [ ] Penetration test
- [ ] Dependency vulnerability scan
- [ ] Container image scan
- [ ] CORS/CSRF/XSS review
- [ ] Biometric data handling review

**Phase 3 Exit Criteria:**
- MetaHuman conform works end-to-end
- Test coverage meets thresholds
- Staging environment mirrors production
- Security audit passed

---

## PHASE 4: GROWTH & POLISH (Weeks 13-16)

> Goal: Developer experience, marketplace, community features.

### 4.1 Documentation Site
- [ ] API reference (auto-generated from OpenAPI)
- [ ] SDK quickstart guides
- [ ] Integration tutorials (Unity, Unreal, Blender)
- [ ] Architecture overview for developers

### 4.2 Advanced Features
- [ ] VRM export
- [ ] FBX export
- [ ] Animation library (Mixamo integration)
- [ ] Facial expression presets
- [ ] Body proportion system
- [ ] Wardrobe/marketplace framework

### 4.3 Native SDKs
- [ ] Unity SDK with glTFast
- [ ] iOS SDK with WKWebView
- [ ] Android SDK with WebView

### 4.4 Enterprise
- [ ] SSO/SAML integration
- [ ] Custom branding/white-label
- [ ] SLA definition + status page
- [ ] DPA template
- [ ] SOC 2 readiness assessment

---

## TIMELINE VISUALIZATION

```
Week 1  ██████ Phase 0: Critical fixes
Week 2  ██████████████████ Phase 1: Minimum viable pipeline
Week 3  ██████████████████
Week 4  ██████████████████
Week 5  ██████████████ Phase 2: Platform wiring
Week 6  ██████████████
Week 7  ██████████████
Week 8  ████████████████████ Phase 3: Quality & enterprise
Week 9  ████████████████████
Week 10 ████████████████████
Week 11 ████████████████████
Week 12 ████████████████████
Week 13 ████████████ Phase 4: Growth & polish
Week 14 ████████████
Week 15 ████████████
Week 16 ████████████ → GA LAUNCH
```

---

## TOP 20 MOST URGENT REMEDIATION ACTIONS

| # | Action | Phase | Effort | Risk Mitigated |
|---|--------|-------|--------|----------------|
| 1 | Replace Map() job store with Redis | 0 | 1 day | R01: Data loss |
| 2 | Add production license gate | 0 | 1 day | R02: Legal |
| 3 | Implement retention cron | 0 | 2 days | R03: GDPR |
| 4 | Implement GDPR erasure handler | 0 | 1 day | R04: GDPR |
| 5 | Create .env.example + Prisma migrations | 0 | 1 day | Dev productivity |
| 6 | Export DECA R50 + Detail to ONNX | 1 | 1 week | R06: No ML |
| 7 | Export InsightFace + BiSeNet + GFPGAN | 1 | 1 week | R06: No ML |
| 8 | Implement Deep Stack Blender scripts | 1 | 1 week | R05: No output |
| 9 | Implement GLB encryption + R2 upload | 1 | 3 days | R05: No output |
| 10 | Implement client GLB decrypt + render | 1 | 3 days | R05: No output |
| 11 | Deploy BullMQ + Redis queue system | 1 | 3 days | R09: No queue |
| 12 | Move FLAME to Web Worker | 1 | 2 days | R15: UI freeze |
| 13 | Connect editor sliders to mesh | 1 | 3 days | R13: Dead UI |
| 14 | Implement GLB export button | 1 | 2 days | R14: No export |
| 15 | Wire Stripe billing | 2 | 1 week | R12: No revenue |
| 16 | Connect dashboard to real API | 2 | 1 week | R17: Mock data |
| 17 | Wire Mistral QA (shadow mode) | 2 | 3 days | R10: No QA |
| 18 | Initialize Sentry + structured logging | 2 | 2 days | R11: Blind ops |
| 19 | Implement CI pipeline | 2 | 2 days | R21: Manual deploy |
| 20 | Provision GPU infrastructure | 1 | 3 days | R07: No GPU |

---

## RESOURCE REQUIREMENTS

| Role | Phase 0-1 | Phase 2 | Phase 3 | Phase 4 |
|------|-----------|---------|---------|---------|
| Backend Engineer | 1 FTE | 1 FTE | 1 FTE | 0.5 FTE |
| ML Engineer | 1 FTE | 0.5 FTE | 0.5 FTE | 0.5 FTE |
| Frontend Engineer | 0.5 FTE | 1 FTE | 0.5 FTE | 1 FTE |
| UE5 Technical Artist | 0 | 0 | 1 FTE | 0.5 FTE |
| DevOps/Infra | 0.5 FTE | 0.5 FTE | 1 FTE | 0.5 FTE |
| **Total** | **3 FTE** | **3 FTE** | **4 FTE** | **3 FTE** |

---

## DECISION LOG

| Decision | Option Chosen | Alternatives Considered | Rationale |
|----------|--------------|------------------------|-----------|
| Job queue | BullMQ + Redis | AWS SQS, GCP Tasks, RabbitMQ | Already in Node.js ecosystem, dashboard available, proven at scale |
| GPU provider | Cloud (AWS/GCP) | Lambda, HF Spaces | Need persistent GPU for model loading; serverless cold start too slow |
| MetaHuman conform | UE5 headless Docker | Epic's cloud API (if exists), manual Blender | Only way to get real MetaHuman topology; Blender can't do it |
| GLB encryption | AES-256-GCM | No encryption, DRM | Lightweight, browser-native SubtleCrypto, prevents casual scraping |
| Staging env | Full mirror | Scaled-down | Need identical behavior for confidence; cost small vs production |
