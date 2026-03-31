# Morphaze Deployment Topology

> Target deployment architecture, service placement, and infrastructure decisions.

---

## 1. DEPLOYMENT UNIT MAP

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        EDGE / CDN LAYER                                 │
│                                                                         │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────┐                  │
│  │ Cloudflare   │  │ Vercel Edge  │  │ R2 CDN       │                  │
│  │ WAF + DDoS   │  │ Next.js SSR  │  │ Assets +     │                  │
│  │ Rate Limit   │  │ Static + API │  │ ONNX Models  │                  │
│  │              │  │ Routes       │  │              │                  │
│  └──────┬──────┘  └──────┬───────┘  └──────┬───────┘                  │
│         │                │                  │                           │
├─────────┴────────────────┴──────────────────┴───────────────────────────┤
│                        COMPUTE LAYER                                    │
│                                                                         │
│  ┌──────────────────────┐  ┌──────────────────────┐                    │
│  │ API Server (×2-4)     │  │ ML Inference (×1-4)   │                    │
│  │ Cloud Run / ECS       │  │ GPU Instance           │                    │
│  │ ─────────────         │  │ (A10G / L4)           │                    │
│  │ • REST API            │  │ ─────────────         │                    │
│  │ • SSE Streaming       │  │ • ONNX Runtime Node   │                    │
│  │ • WebSocket           │  │ • MICA (482 MB)       │                    │
│  │ • Auth + Quota        │  │ • DECA R50 (99 MB)    │                    │
│  │ • Job submission      │  │ • GFPGAN (336 MB)     │                    │
│  │ • Stateless           │  │ • Batch inference     │                    │
│  │                       │  │ • ~2.7 GB loaded      │                    │
│  └───────────┬───────────┘  └───────────┬───────────┘                    │
│              │                          │                                │
│  ┌───────────┴──────────────────────────┴───────────┐                    │
│  │              Redis + BullMQ                       │                    │
│  │  • Job queues (ML, DeepStack, Conform)           │                    │
│  │  • Rate limit buckets                             │                    │
│  │  • Session cache                                  │                    │
│  │  • 3-node Sentinel for HA                        │                    │
│  └───────────┬──────────────────────────┬───────────┘                    │
│              │                          │                                │
│  ┌───────────┴───────────┐  ┌──────────┴────────────┐                    │
│  │ Deep Stack Worker      │  │ UE5 Conform Worker    │                    │
│  │ GPU + Blender (×1-2)   │  │ GPU + UE5 (×1)        │                    │
│  │ ─────────────         │  │ ─────────────          │                    │
│  │ • Blender 4.2.1       │  │ • UE 5.4 headless     │                    │
│  │ • Mixamo retarget     │  │ • MetaHuman conform   │                    │
│  │ • GLB assembly        │  │ • Topology transfer    │                    │
│  │ • Draco compress      │  │ • Blendshape transfer  │                    │
│  │ • AES encrypt         │  │ • Texture rebake       │                    │
│  │ • R2 upload           │  │ • Live Link Face       │                    │
│  └───────────────────────┘  └───────────────────────┘                    │
│                                                                         │
├─────────────────────────────────────────────────────────────────────────┤
│                        DATA LAYER                                       │
│                                                                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────┐  ┌──────────────┐   │
│  │ Supabase     │  │ Cloudflare   │  │ Stripe   │  │ Mistral AI   │   │
│  │ PostgreSQL   │  │ R2           │  │ Billing  │  │ QA Review    │   │
│  │ + Auth       │  │ Object Store │  │          │  │              │   │
│  │ + Realtime   │  │              │  │          │  │              │   │
│  └──────────────┘  └──────────────┘  └──────────┘  └──────────────┘   │
│                                                                         │
│  ┌──────────────┐  ┌──────────────┐                                    │
│  │ Sentry       │  │ Segment /    │                                    │
│  │ Error Track  │  │ PostHog      │                                    │
│  │              │  │ Analytics    │                                    │
│  └──────────────┘  └──────────────┘                                    │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. SERVICE PLACEMENT DECISIONS

### What runs WHERE and WHY

| Component | Location | Why |
|-----------|----------|-----|
| **Next.js SSR + Static** | Vercel Edge | Zero-config, global CDN, instant deploys, serverless API routes |
| **REST API + SSE + WS** | Cloud Run (GCP) or ECS (AWS) | Stateless, auto-scaling, long-running SSE needs container (not serverless) |
| **ML Inference** | GPU VM (A10G) | ONNX models need GPU memory; cold start too slow for serverless |
| **Deep Stack (Blender)** | GPU Docker (L4/A10G) | Blender headless needs GPU for rendering; queue-driven |
| **UE5 Conform** | Heavy GPU VM (A100) | UE5 headless needs high VRAM; isolated per job |
| **Redis** | Managed (ElastiCache / Upstash) | HA, low-latency, no ops burden |
| **PostgreSQL** | Supabase (managed) | Auth integration, realtime, managed backups |
| **Object Storage** | Cloudflare R2 | Zero egress fees, global CDN, presigned URL support |
| **ONNX Models** | R2 + CDN (immutable cache) | Large files (216 MB browser bundle), cache-friendly |
| **FLAME Data** | R2 + CDN (immutable cache) | 11 MB, loaded once per session, cache 1 year |
| **Demo / Playground** | HuggingFace Spaces | Free GPU for demo, separate from production |
| **ReStyle / GFPGAN** | HF Spaces (ZeroGPU) | Occasional use, don't want dedicated GPU 24/7 |
| **Mobile SDKs** | User's device | WebView or native, no server component |

### What belongs on HF Space

| App | Space Type | Why |
|-----|-----------|-----|
| **Browser Demo** | Static Space | Zero-cost browser-only FLAME demo |
| **ReStyle Preprocessing** | ZeroGPU Space | 1GB model, occasional use, cold-start acceptable |
| **GFPGAN Enhancement** | ZeroGPU Space | Infrequent, doesn't justify dedicated GPU |

### What MUST NOT be on HF Space

| Component | Reason |
|-----------|--------|
| Production API | No SLA, no custom domain, no auth infrastructure |
| Customer data | No GDPR compliance, no data residency control |
| Billing/Auth | No integration with Stripe/Supabase |
| MetaHuman Conform | Needs persistent UE5 runtime, not serverless |

---

## 3. SUBDOMAIN TOPOLOGY

```
morphaze.com              → Marketing site (Vercel)
app.morphaze.com          → Web application (Vercel, Next.js)
api.morphaze.com          → API server (Cloud Run/ECS)
ws.morphaze.com           → WebSocket server (same container, different route)
cdn.morphaze.com          → R2 + Cloudflare CDN (models, assets)
embed.morphaze.com        → Embed widget (Vercel, separate route)
dashboard.morphaze.com    → Developer dashboard (could be same app or separate)
docs.morphaze.com         → Documentation site (Mintlify, GitBook, or Docusaurus)
status.morphaze.com       → Status page (Instatus or Better Uptime)
demo.morphaze.com         → HF Space redirect or embedded
```

---

## 4. ENVIRONMENT MATRIX

| Environment | API | Frontend | ML GPU | Blender | UE5 | Redis | DB |
|-------------|-----|----------|--------|---------|-----|-------|-----|
| **Development** | localhost:3001 | localhost:3000 | CPU fallback | Docker local | None | Docker | Supabase local |
| **Staging** | api-staging | app-staging | 1× A10G | 1× Docker | None | Upstash | Supabase staging |
| **Production** | api.morphaze.com | app.morphaze.com | 2-4× A10G | 1-2× Docker | 1× A100 | ElastiCache 3-node | Supabase production |
| **Demo (HF)** | N/A | HF Static | Browser only | N/A | N/A | N/A | N/A |

---

## 5. SCALING STRATEGY

### Auto-Scaling Rules

| Service | Metric | Scale Up | Scale Down | Min | Max |
|---------|--------|----------|------------|-----|-----|
| API Server | CPU > 70% | +1 instance | CPU < 30% | 2 | 8 |
| ML Inference | Queue depth > 10 | +1 GPU | Queue empty 10min | 1 | 4 |
| Deep Stack | Queue depth > 5 | +1 instance | Queue empty 15min | 0 | 2 |
| UE5 Conform | Queue depth > 0 | +1 instance | Queue empty 30min | 0 | 1 |

### Cost Optimization

- **Spot/Preemptible** for batch ML inference (P1 reconstructions are retryable)
- **On-Demand** for API servers (must not be interrupted)
- **Reserved** for 1 ML inference instance (always-on for low-latency)
- **Scale-to-zero** for Deep Stack and UE5 (queue-driven, no idle cost)

---

## 6. NETWORK ARCHITECTURE

```
Internet
    │
    ▼
Cloudflare (WAF + DDoS + CDN)
    │
    ├──→ Vercel Edge (app.morphaze.com) ──→ Next.js SSR
    │
    ├──→ Cloud Run (api.morphaze.com)
    │       │
    │       ├──→ Supabase PostgreSQL (auth, data)
    │       ├──→ Redis (jobs, cache, rate limits)
    │       ├──→ R2 (asset upload/download)
    │       ├──→ Stripe (billing webhooks)
    │       └──→ Mistral AI (QA review)
    │
    ├──→ R2 CDN (cdn.morphaze.com) ──→ ONNX models, GLBs
    │
    └──→ VPC Internal Network
            │
            ├──→ ML Inference Workers (GPU)
            │       └── Reads from Redis queue, writes to Redis + R2
            │
            ├──→ Deep Stack Workers (GPU + Blender)
            │       └── Reads from Redis queue, writes to R2
            │
            └──→ UE5 Conform Workers (GPU)
                    └── Reads from Redis queue, writes to R2
```

---

## 7. DISASTER RECOVERY

| Component | RPO | RTO | Strategy |
|-----------|-----|-----|----------|
| PostgreSQL | 15 min | 1 hour | Supabase PITR + daily backups |
| R2 Assets | 0 (durable) | Immediate | Cloudflare SLA, cross-region optional |
| Redis | Depends on persistence | 5 min | Sentinel failover, RDB snapshots |
| API Server | N/A (stateless) | 2 min | Auto-scaling, health check replacement |
| ML Workers | N/A (queue) | 5 min | New instance + model warm-up |
| UE5 Workers | N/A (queue) | 30 min | New instance + DDC warm-up |

---

## 8. DEPLOYMENT MODES (from configs)

| Mode | Description | GPU | UE5 | Mistral | Max Tier |
|------|-------------|-----|-----|---------|----------|
| `demo_hf_space` | Browser-only on HF | No | No | No | STANDARD |
| `dev_local` | Full stack on developer machine | Local | No | Yes | SERVER |
| `server_gpu` | GPU server, no Unreal | Cloud | No | Yes | SERVER |
| `production_backend` | Full 4-layer production | Cloud | Yes | Yes | CONFORMED |
| `unreal_worker_enabled` | Production + explicit worker | Cloud | Yes | Yes | CONFORMED |
