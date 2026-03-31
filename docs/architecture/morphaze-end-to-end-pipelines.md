# Morphaze End-to-End Pipeline Map

> Every major product pipeline from user action to final artifact, with actors, systems, handoffs, state transitions, and gap analysis.

---

## PIPELINE 1: Single Selfie → Avatar (P1 Quick Mode)

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant FE as Next.js Frontend
    participant ML_B as Browser ML (ONNX Web)
    participant API as API Server
    participant ML_S as Server ML (ONNX Node)
    participant QA as Mistral QA
    participant DS as Deep Stack (Blender)
    participant R2 as Cloudflare R2
    participant V as Viewport (Three.js)

    U->>FE: Upload/capture 1 photo
    FE->>ML_B: Face detection (MediaPipe)
    ML_B-->>FE: Face bbox + landmarks
    FE->>ML_B: DECA MobileNetV2 → 236 params
    ML_B-->>FE: FLAME params (instant preview)
    FE->>V: Render FLAME mesh (client-side)

    par Server reconstruction
        FE->>API: POST /v1/sessions (mode=quick)
        API-->>FE: sessionId, uploadUrl
        FE->>R2: PUT frame to presigned URL
        FE->>API: POST /v1/jobs/reconstruct
        API->>ML_S: fuseIdentity(1 image)
        ML_S->>ML_S: ArcFace + MICA + DECA R50
        ML_S-->>API: FusionResult
        API->>QA: Review fusion metrics
        QA-->>API: approve (hard rules only)
        API->>DS: Deep Stack pipeline
        DS->>DS: Blender → Mixamo → compress → encrypt
        DS->>R2: Upload encrypted GLB
        DS-->>API: asset URL
        API-->>FE: SSE "complete" + delivery URL
    end

    FE->>R2: Download encrypted GLB
    FE->>FE: Decrypt in Web Worker
    FE->>V: Render final avatar (high quality)
```

**State Transitions:** `idle → uploading → detecting → inferring → fusing → reviewing → assembling → encrypting → uploading → complete`

**Current Gaps:**
- Browser ONNX inference: DECA MBV2 adapter exists, ONNX file not exported
- Server fusion: fully implemented
- Mistral QA: auto-approves (no API call)
- Deep Stack: fully simulated (setTimeout)
- Encryption/decryption: not implemented
- Final GLB loading: not implemented

---

## PIPELINE 2: Live Camera → Avatar (P2)

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant SPARK as SPARK Encoder (ONNX Web)
    participant WS as WebSocket Server
    participant TFE as TemporalFusionEngine
    participant ML_S as Server ML
    participant DS as Deep Stack

    U->>U: getUserMedia() → webcam stream
    SPARK->>SPARK: Load SMIRK ONNX model
    loop Every frame (30Hz)
        U->>SPARK: Video frame
        SPARK->>SPARK: Encode → 280 bytes (expr50+pose6+cam3+eyelid2)
        SPARK->>WS: Binary WebSocket frame
        WS->>TFE: addFrame(encoded values)
        TFE->>TFE: EMA update (α=0.15)
        TFE->>TFE: Track angle coverage
    end
    Note over U,SPARK: Client renders live FLAME preview locally
    TFE->>TFE: Convergence (variance < 0.001, ≥75 frames)
    TFE->>ML_S: Best 8-16 frames → fuseIdentity()
    ML_S-->>DS: Identity package
    DS->>DS: Deep Stack → GLB
    DS-->>U: SSE "complete" + GLB URL
```

**Bandwidth:** 249 bytes × 30fps = 7.5 KB/s (negligible)

**Current Status:** SPARK adapter implemented, temporal fusion implemented, WebSocket handler exists. Missing: SMIRK ONNX export, actual binary frame parsing, integration test.

---

## PIPELINE 3: Text Chat → Avatar (P3)

### Path A — Instant (~20s)
```
User text → Mistral describe_to_flame_params → FLAME shape[100]+expr[50]
         → FLAME forward pass → base mesh
         → Deep Stack → GLB
```

### Path B — Visual (~45s)
```
User text → Mistral → structured prompt
         → Image generation → 4 candidates
         → User selects 1-2 → Photo pipeline (P1)
         → fuseIdentity() → Deep Stack → GLB
```

**Current Status:** Endpoint not created. Mistral integration stubbed. Image generation service not selected.

---

## PIPELINE 4: Developer Onboarding → First Avatar

```mermaid
sequenceDiagram
    participant Dev as Developer
    participant Site as Marketing Site
    participant Auth as Supabase Auth
    participant Dash as Dashboard
    participant API as API Server
    participant SDK as @morphaze/sdk

    Dev->>Site: Visit morphaze.com
    Dev->>Auth: Sign up (Google OAuth)
    Auth-->>Dev: Authenticated session
    Dev->>Dash: Create organization
    Dev->>Dash: Create project
    Dash->>API: POST /v1/projects
    API-->>Dash: projectId + accessToken (prj_xxx)
    Dev->>Dash: Copy API key
    Dev->>Dev: Install SDK: pnpm add @morphaze/sdk
    Dev->>SDK: new AvatarClient({ apiKey: 'prj_xxx' })
    SDK->>API: POST /v1/sessions
    SDK->>API: Upload frames → Reconstruct → Stream
    SDK-->>Dev: avatar.created event + asset URLs
```

**Current Gaps:** Dashboard is mock data. Project creation not wired. API key generation not implemented. SDK works but needs real backend.

---

## PIPELINE 5: MetaHuman Conform Path

```mermaid
sequenceDiagram
    participant API as API Server
    participant Q as Conform Queue
    participant W as UE5 Worker (Docker)
    participant UE as Unreal Engine 5.4
    participant R2 as Cloudflare R2
    participant QA as Post-Conform QA

    API->>Q: Submit conform job (identity package)
    Q->>W: Dequeue job
    W->>R2: Download identity package (mesh, textures)
    W->>UE: Load FLAME mesh into scene
    UE->>UE: MetaHuman Identity → conform
    UE->>UE: Topology transfer (5K → 28K verts)
    UE->>UE: UV reprojection
    UE->>UE: Blendshape transfer
    UE->>UE: Skeleton rigging
    UE->>UE: Texture rebake (4K)
    UE-->>W: Conformed assets
    W->>QA: Validate: ArcFace similarity, landmark drift
    alt Drift acceptable
        QA-->>W: Approve
        W->>R2: Upload conformed GLB
        W->>API: SSE "conform.completed"
    else Drift too high
        QA-->>W: Retry with different template
        W->>UE: Re-conform with template B
    end
```

**Current Status:** ENTIRELY MISSING. Docker image builds Blender (not UE5). No UE5 project, plugin, commandlet, or automation script exists. This is the biggest missing piece in the platform.

---

## PIPELINE 6: Billing & Quota Flow

```
Request → Auth middleware → Quota middleware
                              │
                              ├── Check MonthlyQuota.remaining > 0
                              │     NO → 402 Payment Required
                              │     YES → proceed
                              │
                              └── On response finish:
                                    success → increment avatarsCreated
                                    failure → no increment (rollback safe)

Monthly:
  Stripe → invoice → charge
  Overage: avatarsCreated - limit × overageRate → Stripe usage record

Upgrade:
  User → Stripe Checkout → webhook → update plan → grant entitlements
```

**Current Status:** Quota middleware implemented. Stripe integration not wired. Invoice generation missing.

---

## PIPELINE 7: Encrypted Asset Delivery

```
Client requests avatar:
  → GET /v1/avatar/delivery/:id
  → Server validates ownership
  → Server returns: { presignedUrl, decryptKey, iv, algorithm }

Client loads avatar:
  → fetch(presignedUrl) → encrypted GLB bytes
  → Web Worker: SubtleCrypto.decrypt(AES-256-GCM, key, iv, bytes)
  → Decrypted GLB → Three.js GLTFLoader (Draco + KTX2)
  → Render in viewport

Security invariants:
  - Encrypted GLB never written to disk
  - Decryption key never in client bundle
  - Presigned URL expires in 1 hour
  - Key served per-request (not cached)
```

**Current Status:** Delivery endpoint exists (returns mock data). Encryption not implemented. Decryption Worker not implemented. GLB loading path not connected.

---

## PIPELINE 8: Live Link Face → Animation

```
iPhone (Live Link Face app)
    │
    │ Wi-Fi / USB
    │ ARKit 52 blendshapes @ 60fps
    │
    ▼
Server WebSocket (/v1/ws)
    │
    │ Broadcast to session clients
    │
    ▼
Browser (Three.js Viewport)
    │
    │ Map ARKit 52 → FLAME expression
    │ Update mesh.morphTargetInfluences
    │
    ▼
Real-time avatar animation

    OR

Server → UE5 (Live Link Plugin)
    │
    │ MetaHuman facial animation
    │ Record as Animation Sequence
    │
    ▼
Export animation clip → R2
```

**Current Status:** WebSocket endpoint handles `livelink_face` message type. ARKit→FLAME blendshape mapping implemented. Browser rendering of morph targets not connected. UE5 Live Link not implemented.

---

## CRITICAL PATH ANALYSIS

The longest dependency chain to a fully functional system:

```
ONNX exports (2 weeks)
    → Server ML inference working (1 week)
        → fuseIdentity() integration tested (3 days)
            → Deep Stack implemented (2 weeks)
                → Blender scripts + Mixamo (1 week)
                → Encryption + R2 upload (3 days)
                    → GLB delivery + decrypt (3 days)
                        → Three.js render (2 days)
                            → BASIC PRODUCT WORKING (~7 weeks)

Parallel track:
    MetaHuman UE5 conform (4+ weeks)
    Billing/Stripe wiring (2 weeks)
    Dashboard real data (1 week)

TOTAL ESTIMATED: ~7 weeks critical path, ~11 weeks for full platform
```
