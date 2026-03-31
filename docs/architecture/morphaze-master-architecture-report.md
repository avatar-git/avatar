# Morphaze Master Architecture Report

> Full-spectrum architecture audit: current state, target architecture, gap analysis, and remediation plan.
> Generated: 2026-03-29 | Auditor: Chief Systems Architect role

---

## 1. EXECUTIVE SUMMARY

Morphaze is a photo-to-3D avatar SaaS platform with a hybrid browser/server ML pipeline built around FLAME (parametric head model), targeting digital-human quality output. The system spans 20 packages in a pnpm/Turbo monorepo with Next.js 15 frontend, Express server, ONNX inference, Supabase auth, Stripe billing, and Cloudflare R2 asset delivery.

### Current State Verdict

| Layer | Maturity | Assessment |
|-------|----------|------------|
| **FLAME Math** | Production | Forward pass, blendshapes, LBS — mathematically verified |
| **ML Adapters** | 80% Complete | DECA, MICA, SMIRK, SPARK adapters implemented; ONNX exports 25% done |
| **Identity Fusion** | Production | 8-step pipeline with outlier rejection, trimmed mean, texture projection |
| **Server API** | 85% Real | Auth, quota, SSE, WebSocket, upload — real; jobs in-memory only |
| **Frontend UI** | 70% Real | Capture, viewport, editor layout — real; dashboard/export stubs |
| **Deep Stack** | Simulated | Blender→Mixamo→compress→encrypt→R2 stages are setTimeout mocks |
| **MetaHuman Conform** | Simulated | State machine + Docker exist, no actual UE5 integration |
| **Billing** | Schema Only | Prisma models defined, Stripe integration stubbed |
| **Deployment** | Partial | Vercel config ready, Docker for Blender, no GPU infra |
| **Tests** | 15% Coverage | Security tests real; E2E, pipeline, integration tests missing |

### Key Findings

1. **The core ML pipeline is real and well-engineered.** Identity fusion, FLAME forward pass, texture projection, and model adapters are production-quality code.

2. **Everything downstream of fusion is simulated.** Deep Stack (Blender automation), MetaHuman conform, asset encryption, and R2 delivery use placeholder implementations with setTimeout delays.

3. **Job persistence is entirely in-memory.** A server restart loses all active jobs — this is the single most dangerous production gap.

4. **License compliance is not enforced at runtime.** Feature flags enable non-commercial models (MICA, SMIRK, SPARK) by default. A commercial deployment using these models would violate MPI and CC-BY-NC-SA licenses.

5. **No GPU compute infrastructure exists.** Server-tier models (MICA 482MB, GFPGAN 336MB, ReStyle 913MB) have no provisioned runtime environment.

6. **The Unreal/MetaHuman path is architecture-only.** Docker image builds, entrypoint scripts exist, but no actual UE5 headless execution, no conform plugin, no mesh validation, no artifact extraction.

---

## 2. CURRENT ARCHITECTURE

### 2.1 Monorepo Structure

```
Avatar/
├── apps/
│   └── web/                    # Next.js 15 — main web application
├── packages/
│   ├── sdk/                    # TypeScript SDK for developers
│   ├── embed/                  # iframe widget for third-party embedding
│   ├── dashboard/              # Developer portal (Vite + React)
│   ├── editor-web/             # 3D avatar editor (Vite + React)
│   ├── avatar/                 # Core avatar orchestrator
│   ├── server/                 # Express backend with ML inference
│   ├── flame/                  # FLAME parametric model (TypeScript)
│   ├── ml-core/                # ML adapters (DECA, MICA, SMIRK, SPARK)
│   ├── ml-browser/             # Browser-tier model loading
│   ├── ml-server/              # Server-tier model classification
│   ├── ml-shared-types/        # Shared ML type definitions
│   ├── render/                 # Three.js renderer + shaders + animation
│   ├── workers/                # Web Workers for off-thread compute
│   ├── sdk-android/            # Android SDK (Kotlin)
│   ├── sdk-ios/                # iOS SDK (Swift)
│   ├── sdk-unity/              # Unity SDK (C#)
│   └── create-prodya-app/      # CLI scaffolder
├── src/ai/                     # Model registry + feature flags
├── scripts/export/             # Python ONNX export pipeline
├── models/                     # FLAME binary data + ONNX exports
├── configs/                    # Platform, QA, model, export configs
├── docker/                     # Blender worker Dockerfile
├── docs/                       # Architecture documentation
├── tests/                      # Security, conform, Mistral tests
├── datasets/                   # QA golden cases
└── notebooks/                  # ONNX export notebook
```

### 2.2 Runtime Boundaries

```
┌──────────────────────────────────────────────────────────────┐
│                    BROWSER RUNTIME                            │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ Next.js App (React 19 + Three.js + Framer Motion)       │ │
│  │ ┌──────────┐ ┌──────────┐ ┌────────────┐ ┌───────────┐ │ │
│  │ │ Capture  │ │ Viewport │ │ Editor     │ │ Dashboard │ │ │
│  │ │ Flow     │ │ (R3F)    │ │ Panels     │ │           │ │ │
│  │ └──────────┘ └──────────┘ └────────────┘ └───────────┘ │ │
│  │ ┌──────────────────────────────────────────────────────┐│ │
│  │ │ ML Browser: ONNX Runtime Web (WebGPU/WASM)          ││ │
│  │ │ Models: InsightFace det, 3DDFA, DECA MBV2, BiSeNet  ││ │
│  │ │ Budget: ≤216 MB (Tier A) / ≤24 MB (Tier B)         ││ │
│  │ └──────────────────────────────────────────────────────┘│ │
│  │ ┌──────────────────────────────────────────────────────┐│ │
│  │ │ FLAME Forward Pass (TypeScript, main thread / Worker)││ │
│  │ │ 5023 vertices, 9976 faces, shape+expr blendshapes   ││ │
│  │ └──────────────────────────────────────────────────────┘│ │
│  └─────────────────────────────────────────────────────────┘ │
├──────────────────────────────────────────────────────────────┤
│                    SERVER RUNTIME                             │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ Express Server (Node.js 20+)                            │ │
│  │ ┌──────────┐ ┌──────────┐ ┌────────────┐ ┌───────────┐ │ │
│  │ │ REST API │ │ SSE      │ │ WebSocket  │ │ Middleware│ │ │
│  │ │ Routes   │ │ Streaming│ │ Live Track │ │ Auth/Quota│ │ │
│  │ └──────────┘ └──────────┘ └────────────┘ └───────────┘ │ │
│  │ ┌──────────────────────────────────────────────────────┐│ │
│  │ │ ML Server: ONNX Runtime Node (CUDA/CPU)             ││ │
│  │ │ Models: MICA, DECA R50, Detail, GFPGAN, SMIRK      ││ │
│  │ │ Budget: ~2.7 GB loaded                              ││ │
│  │ └──────────────────────────────────────────────────────┘│ │
│  │ ┌──────────────────────────────────────────────────────┐│ │
│  │ │ Identity Fusion Pipeline (8-step)                    ││ │
│  │ │ Temporal Fusion Engine (EMA α=0.15)                 ││ │
│  │ │ Package Assembly → R2 Upload                        ││ │
│  │ └──────────────────────────────────────────────────────┘│ │
│  └─────────────────────────────────────────────────────────┘ │
├──────────────────────────────────────────────────────────────┤
│                UNREAL / BLENDER RUNTIME (NOT YET REAL)       │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ Docker: nvidia/cuda:12.1 + Blender 4.2.1 (headless)   │ │
│  │ Planned: MetaHuman conform, Mixamo retarget, texture   │ │
│  │ Status: Dockerfile exists, automation scripts stubbed   │ │
│  └─────────────────────────────────────────────────────────┘ │
├──────────────────────────────────────────────────────────────┤
│                    DATA / STORAGE                             │
│  ┌──────────┐ ┌──────────┐ ┌────────────┐ ┌──────────────┐ │
│  │ Supabase │ │ R2 CDN   │ │ Stripe     │ │ HF Spaces   │ │
│  │ Auth+DB  │ │ Assets   │ │ Billing    │ │ Demo/GPU    │ │
│  └──────────┘ └──────────┘ └────────────┘ └──────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

### 2.3 Data Flow: Current vs Target

**Current (Working):**
```
Photo → Browser face detect (MediaPipe) → Client FLAME forward → Three.js viewport
                                        ↓ (parallel)
Photo → Server upload → DECA → MICA → ArcFace → fuseIdentity() → Package → R2
```

**Target (Not Yet Wired):**
```
Photo → Browser ML → Server fusion → Mistral QA → Deep Stack
                                                    ↓
                                        Blender → Mixamo retarget
                                                    ↓
                                        Compress → Encrypt → R2
                                                    ↓
                                        (optional) UE5 Conform
                                                    ↓
                                        MetaHuman GLB → R2
                                                    ↓
                                        Client decrypt → Three.js render
```

---

## 3. TARGET ARCHITECTURE

### 3.1 Service Decomposition

The system should decompose into 5 deployment units:

| Unit | Runtime | Purpose | Scale |
|------|---------|---------|-------|
| **Web Frontend** | Vercel Edge | Next.js SSR + client app | Auto-scale |
| **API Server** | Cloud Run / ECS | REST + SSE + WebSocket | Horizontal, stateless |
| **ML Inference** | GPU instances | ONNX Runtime + model pool | GPU-bound, 1-4 instances |
| **Deep Stack Worker** | GPU + Blender | Blender headless + asset pipeline | Queue-driven, isolated |
| **UE5 Conform Worker** | GPU + UE5 headless | MetaHuman conform + Live Link | Queue-driven, heavy |

### 3.2 Queue Architecture (Missing)

```
                    ┌─────────────┐
API Server ───────→ │ Job Queue   │ ───→ ML Inference Worker
                    │ (BullMQ /   │ ───→ Deep Stack Worker
                    │  SQS / GCP  │ ───→ UE5 Conform Worker
                    │  Tasks)     │
                    └─────────────┘
                          ↓
                    SSE / Webhook
                    notifications
```

Currently there is NO queue. Jobs exist only as `new Map()` in server memory.

### 3.3 Storage Architecture

| Storage | What | Access Pattern |
|---------|------|----------------|
| **Supabase PostgreSQL** | Users, orgs, avatars, sessions, billing | Transactional CRUD |
| **R2 (Cloudflare)** | ONNX models, FLAME data, avatar GLBs, textures | Read-heavy CDN, write on export |
| **Redis (Missing)** | Job state, rate limit buckets, session cache | High-frequency reads |
| **BullMQ (Missing)** | Job queues for ML, Deep Stack, Conform | Producer-consumer |

### 3.4 Security Architecture

| Concern | Current | Target |
|---------|---------|--------|
| API Auth | SHA-256 hashed keys | Same + JWT for sessions |
| Tenant Isolation | orgId scoping on queries | Same + row-level security |
| Asset Encryption | XOR+AES-GCM (designed) | Implement + key rotation |
| Biometric Data | Classified HIGH (docs) | Implement retention cron |
| GDPR Erasure | Endpoint defined | Implement actual purge job |

---

## 4. LAYER-BY-LAYER ANALYSIS

### 4.1 Monorepo Health

**Strengths:**
- Clean workspace separation with pnpm + Turbo
- Consistent TypeScript strict mode
- Build dependency graph correct (^build)

**Issues:**
- No shared eslint/prettier config at root
- No monorepo-wide test runner configured
- Packages lack individual README files
- Version management: all packages at 0.0.0 (no semantic versioning)
- `=0.4.0` and `=1.14.0` files in root are likely pip install artifacts (should be gitignored)

### 4.2 Backend Architecture

**Strengths:**
- Identity fusion pipeline is excellent engineering
- ONNX session pooling with LRU eviction
- Texture projection with barycentric rasterization
- SSE streaming with heartbeat
- Quota middleware with deferred increment

**Critical Issues:**
1. **No job persistence** — `Map<string, Job>()` dies on restart
2. **No queue system** — ML inference runs synchronously in request handler
3. **Deep Stack is fully simulated** — All 8 stages use setTimeout
4. **Mistral QA auto-approves** — Orchestrator returns "approve" without calling API
5. **Batch processing stubbed** — 800ms setTimeout per job
6. **Missing Prisma models** — ApiKey, Organization, BillingPlan referenced but not in schema
7. **No health check with model readiness** — `/health` doesn't verify ONNX loaded
8. **CORS is permissive** — No domain lock enforcement

### 4.3 Frontend Architecture

**Strengths:**
- Clean component hierarchy (Capture → Processing → Editor → Export)
- React Three Fiber viewport with PBR materials
- 12-language i18n with RTL support
- Framer Motion animations throughout
- Dark glassmorphic design system

**Critical Issues:**
1. **FLAME runs on main thread** — No Web Worker (blocks UI during generation)
2. **Texture is center-crop, not ML-projected** — Photo center 60% mapped to UV
3. **Editor panels are UI-only** — Sliders render but don't update mesh state
4. **Export buttons unimplemented** — GLB/VRM download does nothing
5. **Dashboard uses mock data** — Project list is hardcoded
6. **No error boundaries** — React crash = white screen
7. **No Suspense for viewport** — Three.js loads synchronously
8. **ServiceWorker registered but no caching strategy** — manifest.json missing

### 4.4 ML Pipeline Architecture

**Strengths:**
- Complete FLAME forward pass in TypeScript (mathematically verified)
- Model adapters for all major models (DECA, MICA, SMIRK, SPARK, EMOCA)
- ARKit 52 + OVR 15 viseme blendshape mapping
- Browser/server runtime boundary enforcement (hard assertion)
- Tiered model loading (Phase 1/2/3 precaching)

**Critical Issues:**
1. **75% of ONNX exports incomplete** — Only TDDFA + Audio2Face exported
2. **License enforcement absent** — Feature flags enable non-commercial models by default
3. **No model download/caching in production** — Models referenced but not hosted
4. **SPARK/SMIRK ONNX export not done** — Adapters ready, no models
5. **GaussianAvatars untested** — Algorithm implemented, no integration test

### 4.5 Unreal / MetaHuman Architecture

**What Exists:**
- Docker image: nvidia/cuda:12.1 + Blender 4.2.1 headless
- Entrypoint script: provision + run automation
- GitHub Action: build + push to GHCR
- Architecture docs describing 8-stage conform pipeline
- Post-conform QA thresholds (eye drift ≤3.5mm, jaw ≤7mm)

**What's Missing (Everything Operational):**
1. No UE5 headless binary or project
2. No MetaHuman conform plugin/commandlet
3. No mesh import → topology transfer automation
4. No blendshape transfer scripts
5. No texture rebake pipeline
6. No Live Link Face server-side integration
7. No job queue for conform requests
8. No artifact validation post-conform
9. No crash recovery or timeout handling
10. No GPU scheduling for concurrent jobs

### 4.6 Blender / Mixamo / Export

**What Exists:**
- Blender 4.2.1 Docker image
- Mixamo addon reference (fetched at runtime)
- GLB export types defined in Prisma schema
- VRM template structure in ml-core

**What's Missing:**
1. No Blender Python scripts for mesh processing
2. No Mixamo retargeting automation
3. No skeleton naming normalization
4. No coordinate system conversion (Y-up vs Z-up)
5. No FBX export implementation
6. No VRM 1.0 export implementation
7. No animation clip packaging
8. No quality gate on exported assets

### 4.7 Infrastructure & Deployment

**What Exists:**
- Vercel config (Next.js, COEP/COOP headers, R2 rewrites)
- Docker for Blender worker
- GitHub Action for Blender image
- Deployment modes config (5 modes from demo to production)
- .vercelignore properly excludes large files

**What's Missing:**
1. No GPU compute provisioning (AWS/GCP/Azure)
2. No Redis/BullMQ infrastructure
3. No staging environment
4. No secrets management (just env vars)
5. No monitoring/alerting (Sentry DSN defined, not wired)
6. No APM or distributed tracing
7. No database migration CI
8. No load testing setup
9. No disaster recovery plan
10. No cost estimation or budget alerts

---

## 5. CROSS-CUTTING CONCERNS

### 5.1 Observability

| Signal | Designed | Implemented |
|--------|----------|-------------|
| Structured logs | correlationId defined | Not wired |
| Metrics | Event types in configs | Not wired |
| Traces | X-Correlation-Id header | Not propagated |
| Error tracking | Sentry DSN env var | Not initialized |
| Analytics | Segment + PostHog | Not initialized |
| Alerting | None | None |

### 5.2 Security

| Concern | Status | Risk |
|---------|--------|------|
| API key hashing | Implemented | Low |
| Tenant isolation | Code pattern, not RLS | Medium |
| Input validation | Basic (MIME, size) | Medium |
| SQL injection | Prisma parameterized | Low |
| XSS | PostMessage origin check | Low |
| CSRF | No protection | Medium |
| Rate limiting | Middleware exists | Low |
| Biometric retention | Defined, not enforced | HIGH |
| GDPR erasure | Endpoint exists, not wired | HIGH |

### 5.3 Performance

| Area | Current | Target |
|------|---------|--------|
| FLAME forward (browser) | 20-50ms main thread | 5-10ms Web Worker |
| Identity fusion (server) | ~2s per image | ~200ms per image (GPU) |
| Deep Stack | Simulated 15s | Real 30-60s |
| MetaHuman conform | N/A | 1-5 min |
| GLB delivery | N/A | <2s (CDN) |
| First paint | ~3s | <1.5s (SSR optimization) |

---

## 6. ARCHITECTURAL DECISIONS RECORD

### ADR-001: FLAME as Core Mesh Representation
- **Decision:** Use FLAME 2023 Open (CC-BY-4.0) as the canonical parametric face model
- **Rationale:** Commercial-friendly, well-studied, MetaHuman-compatible topology mapping exists
- **Status:** Confirmed, fully implemented

### ADR-002: Hybrid Browser/Server ML Pipeline
- **Decision:** Run lightweight models in browser (DECA MobileNetV2, face detection), heavy models on server (MICA, DECA ResNet50, GFPGAN)
- **Rationale:** Zero-latency preview in browser, quality refinement on server
- **Status:** Confirmed, boundary enforcement implemented

### ADR-003: ONNX as Universal Inference Format
- **Decision:** All ML models exported to ONNX for cross-platform deployment
- **Rationale:** Runs in browser (ORT Web), server (ORT Node), and mobile (ORT Mobile)
- **Status:** Confirmed, but only 25% of exports complete

### ADR-004: Deep Stack via Blender Headless
- **Decision:** Use Blender 4.2.1 headless for mesh processing, Mixamo retargeting, and asset packaging
- **Rationale:** Avoids UE5 licensing complexity for basic avatar assembly
- **Status:** Docker image built, no automation scripts implemented

### ADR-005: MetaHuman Conform as Optional Premium Path
- **Decision:** MetaHuman conform runs as separate worker, gated behind Enterprise plan
- **Rationale:** UE5 headless is expensive; most users need only standard GLB
- **Status:** Architecture designed, zero implementation

### ADR-006: Event-Driven Job Orchestration
- **Decision:** Jobs communicated via SSE (client) and webhooks (developer)
- **Rationale:** Long-running ML + conform jobs require async notification
- **Status:** SSE implemented, webhooks designed but not delivered

---

## 7. SUMMARY

### Current Architecture Score: 45/100

| Dimension | Score | Notes |
|-----------|-------|-------|
| Design Quality | 85 | Excellent architecture docs and type system |
| Implementation Depth | 40 | Core pipeline real, periphery stubbed |
| Production Readiness | 15 | No persistence, no queues, no GPU infra |
| Operational Readiness | 10 | No monitoring, alerting, or runbooks |
| Security Posture | 55 | Auth solid, biometric/GDPR not enforced |
| Test Coverage | 15 | Security tests only |
| Documentation | 90 | Comprehensive checklists and architecture docs |
| Developer Experience | 70 | Good SDK, needs examples and guides |

### Top 3 Risks
1. **Data loss on restart** — In-memory job store
2. **License violation** — Non-commercial models enabled by default
3. **No MetaHuman path** — Core premium feature is entirely simulated

### Path to Production
See `morphaze-remediation-roadmap.md` for phased plan.
