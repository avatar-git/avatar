# Avatar Platform — Full Stack & Deployment Report

---

## Overview

**Morphaze Avatar** is an ultra-realistic photo-to-3D-avatar SaaS platform. Core innovation: **zero server GPU by default** — the full ML pipeline runs client-side via WebGPU/ONNX. Server GPU is an optional premium tier.

| Dimension | Key Tech |
|-----------|----------|
| **Monorepo** | pnpm 9.15 + Turbo 2.4 + Node 20 |
| **Packages** | 18 packages + 1 app |
| **Languages** | TypeScript 5.7, Swift, Kotlin, C# |
| **ML Models** | 45 registered, 15 major (FLAME, MICA, DECA, ArcFace, MediaPipe...) |

---

## 1. Browser: Embed + Web Editor + Live Preview

### Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | Next.js (SSR + static) | 15.2 |
| UI | React + Tailwind CSS | 19.0 / 4.2 |
| 3D Engine | Three.js + R3F + Drei | 0.171 / 9.0 / 10.0 |
| ML Runtime | ONNX Runtime Web + MediaPipe | 1.20 / 0.10 |
| GPU Compute | WebGPU (fallback: WebGL 2 → WASM) | — |
| Bundler | Vite 6 (embed, editor, dashboard) | 6.0 |
| Animation | Framer Motion | 12.38 |

### Three Web Surfaces

| Surface | Package | Build | Deployment |
|---------|---------|-------|------------|
| **Main App** | `apps/web/` | Next.js 15 | Vercel (global CDN) |
| **Embed Widget** | `packages/embed/` | Vite → single `embed.js` (no code split) | iframe drop-in, `X-Frame-Options: ALLOWALL` |
| **Web Editor** | `packages/editor-web/` | Vite at `/editor/` | Vercel sub-route |
| **Dashboard** | `packages/dashboard/` | Vite + React Router 7 | Vercel sub-route |

### WebGPU Rendering Pipeline

- **Shaders**: Custom TSL (Three Shading Language) → auto-compiles to WGSL (WebGPU) or GLSL (WebGL)
  - `packages/render/src/shaders/skin.ts` — PBR + subsurface scattering (~0.5ms/frame)
  - `packages/render/src/shaders/eyes.ts` — specular highlights
  - `packages/render/src/shaders/hair.ts` — anisotropic shading
  - `packages/render/src/shaders/pulse-glow.ts` — biometric visualization
- **Loaders**: Draco WASM (mesh compression) + KTX2 BasisU (GPU textures)
- **Post-processing**: HDR tone mapping, bloom
- **Security headers**: `COEP: require-corp`, `COOP: same-origin` (required for SharedArrayBuffer + Web Workers)

### Browser ML — Three-Tier Device Detection

| Tier | Device Profile | Models Loaded | Total Size | Execution Provider |
|------|---------------|---------------|------------|-------------------|
| **A** | Desktop + flagship mobile (8GB+ RAM) | InsightFace, ArcFace, DECA, BiSeNet, MediaPipe | 206 MB | WebGPU |
| **B** | Mid-range mobile (4GB+ RAM) | InsightFace, 3DDFA, MediaPipe | 24 MB | WASM |
| **C** | Low-end mobile | MediaPipe only | 5 MB | Capture-only → server |

### Live Preview Architecture

```
Photo Capture → [ML Worker] Face Detection (MediaPipe 468 landmarks)
             → [ML Worker] FLAME Parameter Prediction (DECA/3DDFA)
             → [Mesh Worker] FLAME Mesh Construction (5,023 vertices)
             → [Texture Worker] Texture Projection (albedo, normal)
             → [Main Thread] Three.js R3F Live Viewport
```

All heavy compute runs in **Web Workers** off the main thread.

---

## 2. Server: Control Plane + Rendering + Persistence + Usage + QA

### Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Runtime | Node.js + Express | 20+ / 4.21 |
| Database | PostgreSQL (Supabase) + Prisma ORM | 6.19 |
| Object Storage | Cloudflare R2 (S3-compatible) | — |
| Billing | Stripe | 17.0 |
| ML (server) | ONNX Runtime Node (CUDA optional) | 1.20 |
| Image Processing | Sharp + FFmpeg | 0.33 |
| Real-time | WebSocket (ws) + SSE | 8.18 |
| Error Tracking | Sentry | 8.0 |
| Analytics | Segment | — |

### API Routes (28 endpoints in `apps/web/src/app/api/`)

| Route | Purpose |
|-------|---------|
| `POST /api/avatar/session` | Create capture session |
| `POST /api/capture` | Start reconstruction job |
| `GET /api/avatar/state` | Get/set avatar state |
| `POST /api/avatar/verify` | DreamID tiered verification |
| `POST /api/avatar/restyle` | AI restyle operation |
| `GET /api/avatar/asset-url` | Pre-signed R2 URLs |
| `GET /api/flame/[...path]` | FLAME model CDN proxy |

### Server ML Pipeline (`packages/ml-server/`)

| Model | Size | Purpose | License |
|-------|------|---------|---------|
| MICA | 482 MB | ArcFace → 300 FLAME shape params | MPI (non-commercial) |
| DECA ResNet50 | 99 MB | High-quality coarse reconstruction | MIT |
| DECA Detail | 414 MB | Displacement maps (256x256) | MIT |
| ReStyle | 913 MB | GAN inversion photo cleanup | MIT |
| GFPGAN | 336 MB | Face restoration | Apache 2.0 |
| ESRGAN | 64 MB | 4x super-resolution | BSD-3 |

### QA System (`packages/server/src/mistral/`)

Two-layer quality gate:

1. **Hard Rules** (deterministic, no AI): min view count, ArcFace consistency, landmark variance, texture coverage — configured in `configs/qa/hard_rule_thresholds.json`
2. **Soft QA** (Mistral LLM): structured decision-making with tool calling for nuanced quality assessment

### Database Schema (`apps/web/prisma/schema.prisma`)

| Table | Purpose |
|-------|---------|
| `User` | Account, plan, org, API key |
| `Avatar` | 3D entity (FLAME params, GLB/VRM URLs, verification score, status) |
| `CaptureFrame` | Multi-frame input (landmarks, blur/occlusion scores, camera intrinsics) |
| `MetaHumanTemplate` | Template assets (gender, ethnicity, joint/blendshape counts) |
| `UsageEvent` | Append-only billing ledger |
| `ApiKey` | SHA-256 hashed keys, rate limit tier, permissions |
| `Organization` | Multi-tenant, plan-linked |
| `BillingPlan` | Monthly price, avatar quota, overage rates, retention days |

### Billing & Usage

- **Billable unit**: Avatars created/month (when status reaches `READY`)
- **Quota enforcement**: Pre-reconstruction check, HTTP 402 on exceeded
- **GDPR retention**: Free=30d, Pro=365d, Enterprise=custom — cron job deletes R2 assets

### Observability

| Signal | Tool | Key Metrics |
|--------|------|-------------|
| Metrics | Prometheus | reconstruction_duration_ms, active_jobs, r2_upload_duration_ms |
| Alerts | PagerDuty + Slack | failure_rate >10%, queue >50, p95 latency >60s |
| Errors | Sentry | Exception capture + performance monitoring |
| Health | `/health` endpoint | Prisma, R2, Mistral, HF Space probes |

---

## 3. Mobile: Native Avatar Runtime + On-Device Capture

### Deployment Strategy

**PWA-first** ($0) → optional **Capacitor wrap** ($124 App Store fee). Same codebase, same WebGPU runtime.

**Capacitor Config** (`capacitor.config.ts`):

- App ID: `dev.prodya.avatar`
- Plugins: Camera, Haptics, Share, Filesystem, SplashScreen

### Native SDKs

| Platform | Package | Native Layer | WebGPU Support |
|----------|---------|-------------|----------------|
| **iOS** | `packages/sdk-ios/` | Swift + WKWebView | Safari 26+ |
| **Android** | `packages/sdk-android/` | Kotlin + WebView (compileSdk 34, minSdk 24) | Chrome 121+ |

**iOS Integration** (`packages/sdk-ios/Sources/AvatarSDK/AvatarEditorViewController.swift`):

- WKWebView with JavaScript bridge (postMessage)
- Delegate pattern: `avatarEditor(_:didExportAvatar:)` / `didFailWithError:`
- Auto media capture permission, headless mode support

**Android Integration** (`packages/sdk-android/src/main/java/com/morphaze/avatar/AvatarEditorActivity.kt`):

- Dual message bridge: `WebViewCompat.addWebMessageListener` (modern) + `@JavascriptInterface` (fallback)
- Chrome UA spoofing for Google Sign-In compatibility
- `startActivityForResult` pattern returning avatar URL + metadata

### On-Device Capture Modes

| Mode | Photos | Processing | Quality |
|------|--------|-----------|---------|
| **Quick** | 1 frontal selfie | ~50ms | Preview |
| **Standard** | 3 (front + L/R 3/4) | ~150ms | High |
| **Ultra** | 24 (guided 360 turntable) | ~500ms | Cinematic |

### Frame Quality Scoring

```
Score = 0.3 x sharpness + 0.2 x faceSizeRatio + 0.2 x lightingBalance
      + 0.15 x faceVisibility + 0.15 x poseAccuracy

Auto-reject < 0.3
```

---

## 4. Desktop: Creator Ops + Dashboard + Engine-Linked Workflows

### Dashboard (`packages/dashboard/`)

| Page | Function |
|------|----------|
| **Projects** | Project CRUD, access tokens |
| **API Keys** | Key management, revocation, tier assignment |
| **Usage** | Analytics, avatar counts, quota tracking |
| **Billing** | Stripe checkout, plan management, invoicing |

### Engine-Linked Workflows

**MetaHuman Conform Pipeline**:

```
FLAME GLB → [Blender 4.2 Docker] Mixamo retarget + bake textures
          → [UE5.7 MetaHuman Identity Plugin] Conform to MetaHuman rig
          → Output: 669 blendshapes, fully rigged skeletal mesh
```

**Docker Worker** (`docker/blender-worker/Dockerfile`):

- Base: `nvidia/cuda:12.1.0-base-ubuntu22.04`
- Blender 4.2.1 headless + EEVEE/Cycles+OptiX
- Auto-fetches Mixamo addon on first run
- Entrypoint: `setup_env.py` → `metahuman_automation_stack.py`

---

## 5. Gaming: Unity, Unreal, MetaHuman-Ready Export

### Unity SDK (`packages/sdk-unity/`)

| Feature | Detail |
|---------|--------|
| **Unity Version** | 2021.3+ LTS |
| **Dependencies** | glTFast 6.0, Newtonsoft.Json 3.2 |
| **Platforms** | WebGL (iframe), Mobile (WebView), Standalone |
| **Key Classes** | `AvatarEditorBase` (abstract), `AvatarEditorWebGL`, `HumanoidAvatarBuilder`, `AvatarDownloader` |
| **Bone Mapping** | GLB skeleton → Unity `HumanBodyBones` (FLAME, MetaHuman, Mixamo) |

### Unreal Integration

- MetaHuman conform via UE5.7.4 Identity Plugin
- State machine in `packages/server/src/api/metahuman.ts`
- 713-joint MetaHuman rig ← FLAME 5-joint + Mixamo 53-joint mapping

### Export Formats

| Format | Use Case | Blendshapes |
|--------|----------|-------------|
| **GLB/glTF** | Universal (web, all engines) | ARKit 52 |
| **VRM 1.0** | VRChat, humanoid apps | ARKit 52 |
| **FBX** | Unreal MetaHuman conform | 669 MetaHuman |
| **USDZ** | Apple Vision Pro, iOS AR | ARKit 52 |

### Output Tiers

| Tier | Runtime | Latency | Cost | Output |
|------|---------|---------|------|--------|
| **browser_native** | 100% client WebGPU | <3s | Free | mesh.glb, albedo_512 |
| **server_enhanced** | MICA + DECA ResNet | 10-30s | Paid | mesh.glb, albedo_1024, normal_1024 |
| **metahuman_ready** | + detail decoder + restyle | 15-45s | Paid | mesh.obj, displacement_256.exr |
| **metahuman_conformed** | + Unreal worker | 1-5min | Premium | Fully rigged MetaHuman |

---

## 6. Other Systems

### Body System — SMPL-X (`packages/server/src/body/smplx-inference.ts`)

```
Body Sliders (height, weight, shoulders, hips, chest...)
  → slidersToBetas() → SMPL-X 10-dim PCA
  → inferBody() → 10,475 body vertices + 55 joints
  → HeadBodyStitcher → blend neck boundary
  → Output: 5,023 head + 10,475 body = 15,498 vertex avatar
```

### Asset Manager

- **Model Registry**: `configs/models/model_registry.json` — 45 models with license gates, runtime targets, feature flags
- **License Guard**: Runtime enforcement blocks non-commercial models (MICA, SMIRK, SPARK) in production mode
- **Template Store**: MetaHuman templates on R2 CDN with gender/ethnicity/age metadata

### Consistency Engine — Canonical Identity Store

```typescript
// First reconstruction → store canonical identity
canonical = { shape300: micaShape, embedding512: arcfaceVector }

// Subsequent reconstructions → blend for stability
if (cosineSimilarity(new, canonical) > 0.85) {
  stabilizedShape = 0.3 * canonical + 0.7 * newShape  // adaptive blend
}
```

### BioMotion / Pulse System (`packages/render/src/pulse-*`)

| Component | Function |
|-----------|----------|
| **PulseMapper** | BPM → shader parameters |
| **PulseState** | Heart rate state machine |
| **PulseSources** | Mock, Web Bluetooth (smartwatch), Webcam RGB analysis |
| **Visual Output** | Glow intensity, skin tone pulse, eye dilation |

### Avatar DNA Blending (`packages/server/src/blend/avatar-dna.ts`)

Interpolate two avatars per face region (forehead, eyes, nose, cheeks, mouth, jaw) with genetic noise for natural variation.

### Differential Privacy (`packages/server/src/privacy/dp-avatar.ts`)

Laplace noise on FLAME shape params. Privacy budget: epsilon 0.01 (unrecognizable) → 10.0 (nearly identical).

### Enterprise Controls

| Control | Implementation |
|---------|---------------|
| **Auth** | API keys (`ak_*`) with SHA-256 hashing + Supabase JWT |
| **Rate Limiting** | Sliding window per API key tier + circuit breaker |
| **Quota** | Monthly avatar limits, HTTP 402 on exceeded |
| **CORS** | Domain locking middleware |
| **GDPR** | Auto-deletion cron (30/365/custom days), user erasure endpoint |
| **Webhooks** | 12 event types (session → capture → job → asset → conform) |
| **Multi-Tenant** | Organization → Projects → API Keys → Usage Events |

---

## 7. Deployment Modes Summary

| Mode | Browser ML | Server GPU | Unreal | Mistral QA | Target |
|------|-----------|-----------|--------|-----------|--------|
| `demo_hf_space` | Yes | No | No | No | Free prototype |
| `dev_local` | Yes | Yes (local) | No | Yes | Local development |
| `server_gpu` | Yes | Yes | No | Yes | Cloud GPU backend |
| `production_backend` | Yes (default) | Yes | No | Yes | Production (browser-first) |
| `production_with_unreal` | Yes | Yes | Yes | Yes | Production + MetaHuman |

---

## 8. CI/CD

| Workflow | Trigger | Function |
|----------|---------|----------|
| **browser-first-guard** | Push to packages/apps/configs | Import boundary checks, config validation, bundle purity (no `onnxruntime-node` in client) |
| **blender-worker** | Changes to docker/ or scripts/blender/ | Build + push Docker image to GHCR |

---

## 9. Infrastructure Map

```
+------------------------------------------------------------------+
|                        VERCEL EDGE (CDN)                         |
|  Next.js 15 SSR + Static | COEP/COOP headers | Global edge      |
+------------------------------------------------------------------+
|                                                                  |
|  +----------+  +----------+  +----------+  +---------------+    |
|  | Main App |  |  Embed   |  |  Editor  |  |  Dashboard    |    |
|  | Next.js  |  |  Vite    |  |  Vite    |  |  Vite+Router  |    |
|  +----+-----+  +----+-----+  +----+-----+  +-------+-------+    |
|       +--------------+-----------+-----------------+             |
|                            |                                     |
|              +-------------+-------------+                       |
|              |     Browser Runtime        |                      |
|              |  WebGPU | ONNX | Workers   |                      |
|              |  Three.js | MediaPipe      |                      |
|              +-------------+-------------+                       |
+------------------------------------------------------------------+
|                             | API Routes                         |
|              +--------------+--------------+                     |
|              |     Server (Express/Next)   |                     |
|              |  ONNX Node | Sharp | FFmpeg |                     |
|              |  Mistral QA | Stripe        |                     |
|              +--+------+------+------+-----+                     |
|                 |      |      |      |                           |
|    +------------+  +---+  +---+  +---+                           |
|    v               v      v      v                               |
| Supabase     Cloudflare  Stripe  Sentry/Segment                 |
| PostgreSQL   R2 (CDN)    Billing Observability                   |
| + Auth                                                           |
+------------------------------------------------------------------+
|              +------------------------+                          |
|              |  Docker GPU Workers    |                          |
|              |  Blender 4.2 + CUDA   |                          |
|              |  MetaHuman Conform    |                          |
|              +------------------------+                          |
+------------------------------------------------------------------+
|  Native SDKs                                                     |
|  +--------+  +---------+  +-------+  +-----------+              |
|  | iOS    |  | Android |  | Unity |  | Capacitor |              |
|  | Swift  |  | Kotlin  |  | C#    |  | PWA wrap  |              |
|  +--------+  +---------+  +-------+  +-----------+              |
+------------------------------------------------------------------+
```

---

## 10. Key Technology Versions

| Technology | Version | Purpose |
|------------|---------|---------|
| Next.js | 15.2 | Main web framework |
| React | 19.0 | UI framework |
| Three.js | 0.171 | 3D rendering + WebGPU |
| Vite | 6.0 | Fast bundler (embed, editor, dashboard) |
| ONNX Runtime Web | 1.20 | ML inference (WebGPU/WebGL/WASM) |
| ONNX Runtime Node | 1.20 | Server ML inference (CUDA/CPU) |
| MediaPipe | 0.10 | Face detection, landmarks |
| React Three Fiber | 9.0 | React abstraction for Three.js |
| React Three Drei | 10.0 | High-level 3D components |
| Framer Motion | 12.38 | Animations |
| Tailwind CSS | 4.2 | Utility CSS styling |
| Turbo | 2.4 | Monorepo task orchestration |
| pnpm | 9.15 | Package manager |
| Prisma | 6.19 | Database ORM |
| Supabase | 2.100+ | Backend-as-a-service |
| AWS SDK | 3.1018 | S3 storage, presigned URLs |
| Stripe | 17.0 | Billing and payments |
| TypeScript | 5.7 | Type safety |
| Blender | 4.2.1 | MetaHuman conform (Docker) |
| CUDA | 12.1 | GPU compute (Docker worker) |
| Capacitor | — | Mobile native wrapper |
| Unity | 2021.3+ | Game engine SDK |
| Unreal Engine | 5.7.4 | MetaHuman Identity Plugin |
