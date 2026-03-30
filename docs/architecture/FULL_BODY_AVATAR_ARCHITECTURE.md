# Full-Body Avatar System Architecture

**Version:** 1.0.0
**Date:** 2026-03-30
**Status:** Design (pre-implementation)
**Author:** Architecture Agent
**Canary:** `docs/swarm/canary-report-body-system.md`

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [System Overview](#2-system-overview)
3. [Prisma Schema Additions](#3-prisma-schema-additions)
4. [API Endpoints](#4-api-endpoints)
5. [Blender Pipeline Scripts](#5-blender-pipeline-scripts)
6. [ML Pipeline](#6-ml-pipeline)
7. [R2 Storage Layout](#7-r2-storage-layout)
8. [SaaS Entitlements](#8-saas-entitlements)
9. [Data Flow Diagrams](#9-data-flow-diagrams)
10. [Compute Cost Estimates](#10-compute-cost-estimates)
11. [Migration Strategy](#11-migration-strategy)
12. [Risk Register](#12-risk-register)

---

## 1. Executive Summary

The Morphaze platform currently delivers production-grade FLAME-based face avatars (5,023 vertices, 9 bones, ARKit blendshapes). This architecture extends the platform to full-body avatars with:

- **SMPL-X body mesh** (10,475 vertices, 65+ Mixamo bones)
- **Head-body merge** (FLAME head stitched onto SMPL-X body at neck seam)
- **2000+ Mixamo animation library** with retargeting
- **HDRI scene system** with AI-generated backgrounds
- **Video motion capture** pipeline (Enterprise tier)

### What Already Exists (Canary Findings)

| Component | File | Status |
|-----------|------|--------|
| SMPL-X inference scaffold | `packages/server/src/body/smplx-inference.ts` | Scaffold, no ONNX model |
| Body sliders UI (8 params) | `packages/editor-web/src/panels/BodySliders.tsx` | UI complete, not wired |
| FLAME forward pass | `packages/flame/src/flame-model.ts` | Production |
| Animation controller | `packages/render/src/animation-controller.ts` | Body-ready, needs SkinnedMesh |
| Animation picker UI | `packages/editor-web/src/panels/AnimationPicker.tsx` | UI complete, no GLB URLs |
| Scene selector UI | `packages/editor-web/src/panels/SceneSelector.tsx` | 6 solid colors, no HDRI |
| Blender pool | `packages/server/src/workers/blender-pool.ts` | Production (3 warm instances) |
| Mixamo rig mapping | `packages/server/src/export/mixamo-rig.ts` | 9-bone head only |
| R2 storage client | `packages/server/src/lib/r2.ts` | Production, tenant-scoped |
| Prisma schema (Avatar) | `apps/web/prisma/schema.prisma` | No body columns |
| AnimationClip model | `apps/web/prisma/schema.prisma:920` | Exists, needs extension |
| flame_to_glb.py | `scripts/blender/flame_to_glb.py` | Production, 9 bones |
| Chat generate API | `packages/server/src/api/chat-generate.ts` | Production, face only |

### What We Must Build

| Component | Priority | Effort |
|-----------|----------|--------|
| Prisma migration (body columns + 4 new models) | P0 | 1 day |
| body_to_glb.py (SMPL-X to 65-bone Mixamo GLB) | P0 | 1 week |
| merge_head_body.py (neck seam stitch) | P0 | 1 week |
| SMPL-X ONNX forward pass in smplx-inference.ts | P0 | 3 days |
| 10 API endpoints (body, scenes, animations, mocap) | P0-P1 | 2 weeks |
| Mixamo animation library on R2 (50 initial clips) | P1 | 3 days |
| HDRI scene library on R2 (25 environments) | P1 | 2 days |
| retarget_animation.py | P1 | 1 week |
| HF Space: body reconstruction (HMR2.0) | P2 | 2 weeks |
| HF Space: motion capture (WHAM) | P2 | 2 weeks |
| HF Space: scene generation (SDXL/Flux) | P3 | 2 weeks |

---

## 2. System Overview

```
+------------------------------------------------------------------+
|                         EDITOR (Browser)                          |
|  +---------------+  +----------------+  +---------------------+  |
|  | BodySliders   |  | AnimationPicker|  | SceneSelector       |  |
|  | (8 params)    |  | (categories)   |  | (HDRI + AI)         |  |
|  +-------+-------+  +-------+--------+  +---------+-----------+  |
|          |                   |                      |             |
|  +-------v-------------------v----------------------v---------+  |
|  |              AvatarAnimationController                     |  |
|  |         body layer (Mixamo) + face layer (ARKit)           |  |
|  +-----------------------------+------------------------------+  |
|                                |                                  |
|  +-----------------------------v------------------------------+  |
|  |              Three.js WebGPU Renderer                      |  |
|  |     SkinnedMesh (65 bones) + HDR Environment + Lights      |  |
|  +------------------------------------------------------------+  |
+-------|----------------------------------------------------------+
        | REST API + SSE
+-------|----------------------------------------------------------+
|       v              SERVER (Express + BullMQ)                    |
|  +-------------+  +-------------------+  +-------------------+   |
|  | /v1/body/*  |  | /v1/animations/*  |  | /v1/scenes/*      |   |
|  +------+------+  +--------+----------+  +--------+----------+   |
|         |                   |                      |              |
|  +------v------+   +-------v--------+   +---------v----------+  |
|  | smplx-      |   | animation-     |   | scene-generator.ts |  |
|  | inference.ts|   | service.ts     |   | (Mistral + SDXL)   |  |
|  +------+------+   +-------+--------+   +---------+----------+  |
|         |                   |                      |              |
|  +------v-------------------v----------------------v----------+  |
|  |                    BlenderPool (5-8 warm)                  |  |
|  |  body_to_glb.py | merge_head_body.py | retarget_anim.py   |  |
|  +-----------------------------+------------------------------+  |
|                                |                                  |
|  +-----------------------------v------------------------------+  |
|  |                    R2 Storage (CDN)                         |  |
|  |  shared/animations/ | shared/scenes/ | {tenant}/body/      |  |
|  +------------------------------------------------------------+  |
+------------------------------------------------------------------+
        |
        | GPU workloads
+-------|----------------------------------------------------------+
|       v            HF SPACES (GPU A10G)                           |
|  +------------------+  +------------------+  +----------------+  |
|  | Body Recon       |  | Motion Capture   |  | Scene Gen      |  |
|  | (HMR2.0/ICON)    |  | (WHAM)           |  | (SDXL/Flux)    |  |
|  +------------------+  +------------------+  +----------------+  |
+------------------------------------------------------------------+
```

---

## 3. Prisma Schema Additions

### 3.1 New Enums

```prisma
// Add to apps/web/prisma/schema.prisma

enum BodySource {
  PRESET          // Selected from body preset gallery
  PHOTO_SINGLE    // Reconstructed from 1 photo (Pro)
  PHOTO_MULTI     // Reconstructed from 3+ photos (Pro)
  VIDEO           // Extracted from video (Enterprise)
  MANUAL          // Slider-adjusted from a preset base
}

enum BodyType {
  ECTOMORPH
  MESOMORPH
  ENDOMORPH
}

enum SceneType {
  SOLID_COLOR
  HDRI
  PRESET_3D
  AI_GENERATED
  CUSTOM
}

enum MocapStatus {
  PENDING
  PROCESSING
  COMPLETE
  FAILED
}

enum MocapPipeline {
  WHAM
  MOTIONBERT
  MEDIAPIPE
}
```

### 3.2 New Model: BodyPreset

```prisma
model BodyPreset {
  id            String    @id @default(cuid())
  name          String    // "Athletic Male", "Petite Female"
  gender        Gender    // Reuse existing enum: MALE | FEMALE | NEUTRAL
  bodyType      BodyType  // ECTOMORPH | MESOMORPH | ENDOMORPH
  category      String    // "athletic", "average", "slim", "heavy", "tall", "short"

  // Anthropometrics
  heightCm      Float     // 140-210
  weightKg      Float     // 40-150

  // SMPL-X PCA shape (the core data)
  smplxBetas    Json      // Float32[10] PCA coefficients

  // Assets on R2
  glbUrl        String    // shared/body-presets/{id}.glb
  thumbnailUrl  String?   // shared/body-presets/{id}.webp

  // Admin
  isActive      Boolean   @default(true)
  rank          Int       @default(0) // Display order
  tierRequired  String    @default("free") // "free" | "pro" | "enterprise"

  createdAt     DateTime  @default(now())

  // Reverse relations
  avatars       Avatar[]  @relation("AvatarBodyPreset")

  @@index([gender, category])
  @@index([tierRequired])
}
```

### 3.3 New Model: Scene

```prisma
model Scene {
  id            String    @id @default(cuid())
  name          String
  type          SceneType

  // Assets
  hdriUrl       String?   // R2 URL to .hdr environment map
  backgroundUrl String?   // R2 URL to 2D background (fallback or AI-generated)
  thumbnailUrl  String?
  propsConfig   Json?     // [{ propId, glbUrl, position:[x,y,z], rotation:[x,y,z], scale:[x,y,z] }]

  // Lighting overrides
  lightingConfig Json?    // { exposure, toneMapping, ambientIntensity, sunDirection, sunColor }
  exposure      Float     @default(1.0)
  toneMapping   String    @default("aces") // aces | reinhard | linear | filmic

  groundPlane   Boolean   @default(true)

  // AI generation context (for type = AI_GENERATED)
  prompt        String?
  generationModel String? // "sdxl-turbo" | "flux-1-schnell"
  generationSeed Int?

  // Ownership: null orgId = platform-shared scene
  orgId         String?
  userId        String?
  isPublic      Boolean   @default(false) // User-created scenes visible to org

  // Admin
  category      String?   // "studio" | "outdoor" | "fantasy" | "office" | "abstract"
  isActive      Boolean   @default(true)
  rank          Int       @default(0)
  tierRequired  String    @default("free")

  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt

  @@index([type])
  @@index([orgId])
  @@index([category])
}
```

### 3.4 New Model: ScenePreset

```prisma
model ScenePreset {
  id            String    @id @default(cuid())
  name          String    // "Professional Studio", "Sunset Beach"
  category      String    // "studio" | "outdoor" | "fantasy" | "office" | "abstract"

  // Assets
  hdriUrl       String    // shared/scenes/hdri/{id}.hdr
  thumbnailUrl  String?   // shared/scenes/thumbnails/{id}.webp

  // Default lighting
  exposure      Float     @default(1.0)
  toneMapping   String    @default("aces")

  // Props bundled with this preset
  props         Json?     // [{ propId, glbUrl, position, rotation, scale }]

  // Admin
  isActive      Boolean   @default(true)
  rank          Int       @default(0)
  tierRequired  String    @default("free")

  createdAt     DateTime  @default(now())

  @@index([category])
}
```

### 3.5 New Model: MotionCaptureSession

```prisma
model MotionCaptureSession {
  id              String       @id @default(cuid())
  avatarId        String
  avatar          Avatar       @relation(fields: [avatarId], references: [id], onDelete: Cascade)
  orgId           String
  userId          String

  // Input
  sourceVideoUrl  String?      // R2 key to uploaded video
  durationSeconds Float?
  fps             Float        @default(30)

  // Pipeline
  pipeline        MocapPipeline @default(WHAM)

  // Output assets on R2
  bvhUrl          String?      // {scope}/motion/{id}.bvh
  smplxPosesUrl   String?      // {scope}/motion/{id}_poses.json (per-frame SMPL-X)
  animationGlbUrl String?      // {scope}/motion/{id}_retargeted.glb

  // Quality
  trackingQuality Float?       // 0.0-1.0 average confidence
  frameCount      Int?
  boneCount       Int?         // Bones tracked (e.g., 22 body, 52 body+hands)

  // Status
  status          MocapStatus  @default(PENDING)
  errorMessage    String?
  jobId           String?      // BullMQ job ID for polling

  createdAt       DateTime     @default(now())
  completedAt     DateTime?

  @@index([avatarId])
  @@index([orgId])
  @@index([status])
}
```

### 3.6 New Model: ChatConversation

```prisma
model ChatConversation {
  id            String    @id @default(cuid())
  orgId         String
  userId        String

  // Context: what is the user editing?
  avatarId      String?
  sceneId       String?

  // Conversation history
  // Each message: { role: "user"|"assistant"|"system"|"tool",
  //                 content: string, timestamp: string,
  //                 toolCalls?: [{ name, args, result }] }
  messages      Json      @default("[]")

  // LLM metadata
  model         String    @default("mistral-large-2")
  totalTokens   Int       @default(0)
  totalCostCents Float    @default(0)

  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt

  @@index([userId])
  @@index([orgId])
  @@index([avatarId])
}
```

### 3.7 Extend Existing Avatar Model

Add these fields to the existing `Avatar` model at `apps/web/prisma/schema.prisma:80`:

```prisma
model Avatar {
  // ... existing fields (id, userId, orgId, name, FLAME params, etc.) ...

  // ====== NEW: Body data ======
  bodySource          BodySource?  @default(PRESET)
  bodyPresetId        String?
  bodyPreset          BodyPreset?  @relation("AvatarBodyPreset", fields: [bodyPresetId], references: [id])
  smplxBetas          Json?        // Float32[10] SMPL-X shape PCA coefficients
  bodyMeshUrl         String?      // R2 URL to body-only GLB
  fullBodyGlbUrl      String?      // R2 URL to merged head+body GLB
  bodyMeasurements    Json?        // { heightCm, weightKg, bmi, shoulderWidthCm, hipWidthCm }
  bodyReconstructionJobId String?  // FK to ReconstructionJob if body came from photo/video

  // ====== NEW: Scene reference ======
  activeSceneId       String?      // Current scene being used in editor

  // ====== NEW: Motion capture relation ======
  motionCaptures      MotionCaptureSession[]

  // ... existing relations ...
}
```

### 3.8 Extend Existing AnimationClip Model

Add these fields to the existing `AnimationClip` model at `apps/web/prisma/schema.prisma:920`:

```prisma
model AnimationClip {
  // ... existing fields (id, avatarId, name, source, clipType, glbUrl, csvUrl) ...

  // ====== NEW: Library metadata ======
  category      String?   // "idle" | "walk" | "dance" | "gesture" | "combat" | "sports" | "custom"
  boneCount     Int?      // Bones in this clip (9 = head, 65 = full body)
  isFullBody    Boolean   @default(false)
  isLibrary     Boolean   @default(false) // true = shared platform animation, not per-avatar

  // ====== NEW: Retarget info ======
  originalFbxUrl String?  // Source FBX before retarget (for custom uploads)
  retargetedFrom String?  // ID of original clip this was retargeted from

  // ====== NEW: Tier gating ======
  tierRequired  String    @default("free") // "free" | "pro" | "enterprise"

  @@index([category])
  @@index([isLibrary])
}
```

### 3.9 SQL Migration (Equivalent DDL)

```sql
-- Migration: add_full_body_system
-- Generated for Prisma, apply via: npx prisma migrate dev --name add_full_body_system

-- 1. New enums
CREATE TYPE "BodySource" AS ENUM ('PRESET', 'PHOTO_SINGLE', 'PHOTO_MULTI', 'VIDEO', 'MANUAL');
CREATE TYPE "BodyType" AS ENUM ('ECTOMORPH', 'MESOMORPH', 'ENDOMORPH');
CREATE TYPE "SceneType" AS ENUM ('SOLID_COLOR', 'HDRI', 'PRESET_3D', 'AI_GENERATED', 'CUSTOM');
CREATE TYPE "MocapStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETE', 'FAILED');
CREATE TYPE "MocapPipeline" AS ENUM ('WHAM', 'MOTIONBERT', 'MEDIAPIPE');

-- 2. BodyPreset table
CREATE TABLE "BodyPreset" (
  "id"            TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "name"          TEXT NOT NULL,
  "gender"        "Gender" NOT NULL,
  "bodyType"      "BodyType" NOT NULL,
  "category"      TEXT NOT NULL,
  "heightCm"      DOUBLE PRECISION NOT NULL,
  "weightKg"      DOUBLE PRECISION NOT NULL,
  "smplxBetas"    JSONB NOT NULL,
  "glbUrl"        TEXT NOT NULL,
  "thumbnailUrl"  TEXT,
  "isActive"      BOOLEAN NOT NULL DEFAULT true,
  "rank"          INTEGER NOT NULL DEFAULT 0,
  "tierRequired"  TEXT NOT NULL DEFAULT 'free',
  "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BodyPreset_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "BodyPreset_gender_category_idx" ON "BodyPreset"("gender", "category");
CREATE INDEX "BodyPreset_tierRequired_idx" ON "BodyPreset"("tierRequired");

-- 3. Scene table
CREATE TABLE "Scene" (
  "id"              TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "name"            TEXT NOT NULL,
  "type"            "SceneType" NOT NULL,
  "hdriUrl"         TEXT,
  "backgroundUrl"   TEXT,
  "thumbnailUrl"    TEXT,
  "propsConfig"     JSONB,
  "lightingConfig"  JSONB,
  "exposure"        DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  "toneMapping"     TEXT NOT NULL DEFAULT 'aces',
  "groundPlane"     BOOLEAN NOT NULL DEFAULT true,
  "prompt"          TEXT,
  "generationModel" TEXT,
  "generationSeed"  INTEGER,
  "orgId"           TEXT,
  "userId"          TEXT,
  "isPublic"        BOOLEAN NOT NULL DEFAULT false,
  "category"        TEXT,
  "isActive"        BOOLEAN NOT NULL DEFAULT true,
  "rank"            INTEGER NOT NULL DEFAULT 0,
  "tierRequired"    TEXT NOT NULL DEFAULT 'free',
  "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"       TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Scene_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Scene_type_idx" ON "Scene"("type");
CREATE INDEX "Scene_orgId_idx" ON "Scene"("orgId");
CREATE INDEX "Scene_category_idx" ON "Scene"("category");

-- 4. ScenePreset table
CREATE TABLE "ScenePreset" (
  "id"            TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "name"          TEXT NOT NULL,
  "category"      TEXT NOT NULL,
  "hdriUrl"       TEXT NOT NULL,
  "thumbnailUrl"  TEXT,
  "exposure"      DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  "toneMapping"   TEXT NOT NULL DEFAULT 'aces',
  "props"         JSONB,
  "isActive"      BOOLEAN NOT NULL DEFAULT true,
  "rank"          INTEGER NOT NULL DEFAULT 0,
  "tierRequired"  TEXT NOT NULL DEFAULT 'free',
  "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ScenePreset_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ScenePreset_category_idx" ON "ScenePreset"("category");

-- 5. MotionCaptureSession table
CREATE TABLE "MotionCaptureSession" (
  "id"              TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "avatarId"        TEXT NOT NULL,
  "orgId"           TEXT NOT NULL,
  "userId"          TEXT NOT NULL,
  "sourceVideoUrl"  TEXT,
  "durationSeconds" DOUBLE PRECISION,
  "fps"             DOUBLE PRECISION NOT NULL DEFAULT 30,
  "pipeline"        "MocapPipeline" NOT NULL DEFAULT 'WHAM',
  "bvhUrl"          TEXT,
  "smplxPosesUrl"   TEXT,
  "animationGlbUrl" TEXT,
  "trackingQuality" DOUBLE PRECISION,
  "frameCount"      INTEGER,
  "boneCount"       INTEGER,
  "status"          "MocapStatus" NOT NULL DEFAULT 'PENDING',
  "errorMessage"    TEXT,
  "jobId"           TEXT,
  "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt"     TIMESTAMP(3),
  CONSTRAINT "MotionCaptureSession_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "MotionCaptureSession"
  ADD CONSTRAINT "MotionCaptureSession_avatarId_fkey"
  FOREIGN KEY ("avatarId") REFERENCES "Avatar"("id") ON DELETE CASCADE;
CREATE INDEX "MotionCaptureSession_avatarId_idx" ON "MotionCaptureSession"("avatarId");
CREATE INDEX "MotionCaptureSession_orgId_idx" ON "MotionCaptureSession"("orgId");
CREATE INDEX "MotionCaptureSession_status_idx" ON "MotionCaptureSession"("status");

-- 6. ChatConversation table
CREATE TABLE "ChatConversation" (
  "id"            TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "orgId"         TEXT NOT NULL,
  "userId"        TEXT NOT NULL,
  "avatarId"      TEXT,
  "sceneId"       TEXT,
  "messages"      JSONB NOT NULL DEFAULT '[]'::jsonb,
  "model"         TEXT NOT NULL DEFAULT 'mistral-large-2',
  "totalTokens"   INTEGER NOT NULL DEFAULT 0,
  "totalCostCents" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"     TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ChatConversation_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ChatConversation_userId_idx" ON "ChatConversation"("userId");
CREATE INDEX "ChatConversation_orgId_idx" ON "ChatConversation"("orgId");
CREATE INDEX "ChatConversation_avatarId_idx" ON "ChatConversation"("avatarId");

-- 7. Avatar table: add body columns (all nullable, zero downtime)
ALTER TABLE "Avatar" ADD COLUMN "bodySource" "BodySource" DEFAULT 'PRESET';
ALTER TABLE "Avatar" ADD COLUMN "bodyPresetId" TEXT;
ALTER TABLE "Avatar" ADD COLUMN "smplxBetas" JSONB;
ALTER TABLE "Avatar" ADD COLUMN "bodyMeshUrl" TEXT;
ALTER TABLE "Avatar" ADD COLUMN "fullBodyGlbUrl" TEXT;
ALTER TABLE "Avatar" ADD COLUMN "bodyMeasurements" JSONB;
ALTER TABLE "Avatar" ADD COLUMN "bodyReconstructionJobId" TEXT;
ALTER TABLE "Avatar" ADD COLUMN "activeSceneId" TEXT;
ALTER TABLE "Avatar"
  ADD CONSTRAINT "Avatar_bodyPresetId_fkey"
  FOREIGN KEY ("bodyPresetId") REFERENCES "BodyPreset"("id") ON DELETE SET NULL;

-- 8. AnimationClip table: add library metadata columns
ALTER TABLE "AnimationClip" ADD COLUMN "category" TEXT;
ALTER TABLE "AnimationClip" ADD COLUMN "boneCount" INTEGER;
ALTER TABLE "AnimationClip" ADD COLUMN "isFullBody" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "AnimationClip" ADD COLUMN "isLibrary" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "AnimationClip" ADD COLUMN "originalFbxUrl" TEXT;
ALTER TABLE "AnimationClip" ADD COLUMN "retargetedFrom" TEXT;
ALTER TABLE "AnimationClip" ADD COLUMN "tierRequired" TEXT NOT NULL DEFAULT 'free';
CREATE INDEX "AnimationClip_category_idx" ON "AnimationClip"("category");
CREATE INDEX "AnimationClip_isLibrary_idx" ON "AnimationClip"("isLibrary");
```

---

## 4. API Endpoints

All endpoints live under `packages/server/src/api/` and are mounted on the Express router. Auth middleware (`requireAuth`) validates JWT + org membership. Entitlement middleware (`requireEntitlement`) checks `BillingPlan.entitlements`.

### 4.1 Body Endpoints

**File:** `packages/server/src/api/body.ts`

```
POST /v1/body/preset
  Apply a preset body to an avatar.

  Auth: requireAuth
  Entitlements: bodyPresetAccess = true
  Body: {
    avatarId: string;
    presetId: string;
  }
  Response 200: {
    avatarId: string;
    bodyPresetId: string;
    smplxBetas: number[10];
    bodyMeshUrl: string;      // R2 presigned URL to body-only GLB
    fullBodyGlbUrl: string;   // R2 presigned URL to merged head+body GLB
    bodyMeasurements: { heightCm, weightKg, bmi };
  }

  Pipeline:
    1. Fetch BodyPreset by presetId (validate tier access)
    2. Load preset smplxBetas
    3. inferBody(betas) -> SMPL-X vertices
    4. BlenderPool.executeJob(body_to_glb.py, {vertices, betas})
    5. BlenderPool.executeJob(merge_head_body.py, {headGlb: avatar.glbUrl, bodyGlb})
    6. Upload body.glb + full.glb to R2
    7. Update Avatar record (bodyPresetId, smplxBetas, bodyMeshUrl, fullBodyGlbUrl)
    8. Return URLs
```

```
POST /v1/body/sliders
  Apply slider-adjusted body params (extends or replaces preset).

  Auth: requireAuth
  Entitlements: bodyPresetAccess = true
  Body: {
    avatarId: string;
    sliders: BodySliderParams;  // { height, weight, shoulders, hips, chest, waist, arms, legs }
    basePresetId?: string;      // Optional starting preset
  }
  Response 200: {
    avatarId: string;
    smplxBetas: number[10];
    bodyMeshUrl: string;
    fullBodyGlbUrl: string;
    bodyMeasurements: { heightCm, weightKg, bmi };
  }

  Pipeline:
    1. slidersToBetas(sliders) -> betas
    2. inferBody(betas) -> vertices
    3. Blender body_to_glb.py -> body GLB
    4. Blender merge_head_body.py -> merged GLB
    5. Upload to R2, update Avatar (bodySource = MANUAL)
```

```
POST /v1/body/capture/photo
  Upload photo(s) for body shape reconstruction.

  Auth: requireAuth
  Entitlements: bodyPhotoCapture = true (Pro+)
  Content-Type: multipart/form-data
  Body: {
    avatarId: string;
    photos: File[] (1-5 images, max 10MB each, JPEG/PNG)
  }
  Response 202: {
    jobId: string;
    status: "processing";
    estimatedSeconds: 30;
  }

  Pipeline (async via BullMQ):
    1. Upload photos to R2 temp path
    2. Dispatch to HF Space (HMR2.0 / SMPLer-X)
    3. HF returns SMPL-X params {betas, pose, camera}
    4. inferBody(betas) -> vertices
    5. Blender body_to_glb.py -> body GLB
    6. Blender merge_head_body.py -> merged GLB
    7. Upload to R2, update Avatar (bodySource = PHOTO_SINGLE/PHOTO_MULTI)
    8. Emit SSE event: job.body.complete
```

```
POST /v1/body/capture/video
  Upload video for body shape + pose extraction.

  Auth: requireAuth
  Entitlements: bodyVideoCapture = true (Enterprise)
  Content-Type: multipart/form-data
  Body: {
    avatarId: string;
    video: File (1 file, max 100MB, MP4/WebM)
  }
  Response 202: {
    jobId: string;
    status: "processing";
    estimatedSeconds: 120;
  }

  Pipeline (async):
    1. Upload video to R2
    2. HF Space (WHAM) -> SMPL-X body params + pose sequence
    3. Body shape -> body GLB (same as photo pipeline)
    4. Pose sequence -> BVH + retargeted animation GLB
    5. Create MotionCaptureSession record
    6. Emit SSE: job.body.complete + job.mocap.complete
```

```
GET /v1/body/presets
  List available body presets (filtered by tier).

  Auth: requireAuth
  Query: {
    gender?: "MALE" | "FEMALE" | "NEUTRAL";
    category?: string;
    page?: number;
    limit?: number;  // default 20, max 50
  }
  Response 200: {
    presets: BodyPreset[];
    total: number;
    tierAccess: string;  // Caller's tier for UI gating
  }

  Logic:
    1. Get caller's plan tier from org.plan.entitlements
    2. Filter BodyPreset WHERE isActive AND tierRequired <= callerTier
    3. Optional gender/category filter
    4. Paginate, return with thumbnailUrls (presigned)
```

```
POST /v1/body/merge
  Merge FLAME head GLB + SMPL-X body GLB into single full-body avatar.

  Auth: requireAuth
  Body: {
    avatarId: string;
    headGlbUrl?: string;   // Override (default: avatar.glbUrl)
    bodyGlbUrl?: string;   // Override (default: avatar.bodyMeshUrl)
    blendWidth?: number;   // Neck seam blend in meters (default 0.01)
  }
  Response 200: {
    fullBodyGlbUrl: string;
    vertexCount: number;
    boneCount: number;
  }

  Pipeline:
    1. Download head GLB + body GLB from R2
    2. Blender merge_head_body.py {headPath, bodyPath, blendWidth}
    3. Upload merged GLB to R2
    4. Update avatar.fullBodyGlbUrl
```

### 4.2 Scene Endpoints

**File:** `packages/server/src/api/scenes.ts`

```
GET /v1/scenes
  List scenes (platform presets + user-created).

  Auth: requireAuth
  Entitlements: scenePresetAccess = true
  Query: {
    type?: SceneType;
    category?: string;
    includeShared?: boolean;  // default true
    page?: number;
    limit?: number;
  }
  Response 200: {
    scenes: Scene[];
    total: number;
  }

  Logic:
    1. Fetch platform scenes (orgId IS NULL, isActive, tier-gated)
    2. Fetch user's org scenes (orgId = caller.orgId)
    3. Merge, paginate, return with presigned thumbnailUrls
```

```
POST /v1/scenes/generate
  AI-generate a scene from a text prompt via chat copilot.

  Auth: requireAuth
  Entitlements: sceneAiGeneration = true (Enterprise)
  Body: {
    prompt: string;          // "professional photography studio with softbox lights"
    style?: string;          // "photorealistic" | "stylized" | "anime"
    resolution?: string;     // "2k" | "4k" (default "2k")
    conversationId?: string; // Continue existing chat
  }
  Response 202: {
    jobId: string;
    conversationId: string;
    status: "generating";
    estimatedSeconds: 45;
  }

  Pipeline:
    1. Create or resume ChatConversation
    2. Send prompt to Mistral -> structured scene description JSON
       { backgroundDescription, lightingMood, props, cameraAngle }
    3. Scene description -> SDXL/Flux on HF Space -> 2K EXR panorama
    4. Upload EXR to R2 as HDRI
    5. Create Scene record (type = AI_GENERATED)
    6. Emit SSE: job.scene.complete
```

### 4.3 Animation Endpoints

**File:** `packages/server/src/api/animations.ts`

```
GET /v1/animations
  List animation clips (tier-gated library + user custom).

  Auth: requireAuth
  Query: {
    category?: string;       // "idle" | "walk" | "dance" | "gesture" | "combat" | "sports"
    clipType?: string;       // "body" | "face" | "full"
    isFullBody?: boolean;
    page?: number;
    limit?: number;
  }
  Response 200: {
    animations: AnimationClip[];
    total: number;
    librarySize: number;     // Total clips accessible to this tier
    tierLimit: number;        // -1 = unlimited
  }

  Logic:
    1. Get animationLibrarySize from plan entitlements
    2. Fetch library clips (isLibrary = true, tier-gated)
    3. Fetch user's custom clips (avatarId in user's avatars)
    4. Apply tier limit to library clips (Free = 3, Pro = 50, Enterprise = all)
    5. Paginate, return with presigned glbUrls
```

```
POST /v1/animations/retarget
  Retarget an uploaded FBX/GLB animation onto the user's avatar skeleton.

  Auth: requireAuth
  Entitlements: animationLibrarySize > 0
  Content-Type: multipart/form-data
  Body: {
    avatarId: string;
    animation: File (FBX or GLB, max 50MB)
    name?: string;
  }
  Response 202: {
    jobId: string;
    clipId: string;
    status: "retargeting";
    estimatedSeconds: 15;
  }

  Pipeline:
    1. Upload source FBX to R2 temp
    2. Download avatar's fullBodyGlb (target skeleton)
    3. Blender retarget_animation.py {sourceFbx, targetGlb}
    4. Upload retargeted GLB to R2
    5. Create AnimationClip record (source = "custom", retargetedFrom)
    6. Emit SSE: job.animation.complete
```

### 4.4 Motion Capture Endpoint

**File:** `packages/server/src/api/motion.ts`

```
POST /v1/motion/capture
  Start motion capture from uploaded video.

  Auth: requireAuth
  Entitlements: motionCapture = true (Enterprise)
  Content-Type: multipart/form-data
  Body: {
    avatarId: string;
    video: File (MP4/WebM, max 200MB, max 60s)
    pipeline?: "wham" | "motionbert";  // default "wham"
    fps?: number;                       // output fps, default 30
  }
  Response 202: {
    sessionId: string;
    jobId: string;
    status: "processing";
    estimatedSeconds: number;  // ~2x video duration
  }

  Pipeline:
    1. Create MotionCaptureSession (status = PENDING)
    2. Upload video to R2: {scope}/motion/{sessionId}/source.mp4
    3. BullMQ job -> HF Space (WHAM):
       a. Video -> per-frame SMPL-X body pose + translation
       b. Returns: pose params JSON + BVH skeleton
    4. Blender retarget_animation.py: BVH -> avatar skeleton -> GLB
    5. Upload outputs to R2:
       - {scope}/motion/{sessionId}/poses.json
       - {scope}/motion/{sessionId}/motion.bvh
       - {scope}/motion/{sessionId}/retargeted.glb
    6. Update MotionCaptureSession (status = COMPLETE, URLs, quality)
    7. Emit SSE: job.mocap.complete
```

### 4.5 Endpoint Summary Table

| Method | Path | Auth | Tier | Async | File |
|--------|------|------|------|-------|------|
| POST | `/v1/body/preset` | JWT | Free+ | No | body.ts |
| POST | `/v1/body/sliders` | JWT | Free+ | No | body.ts |
| POST | `/v1/body/capture/photo` | JWT | Pro+ | Yes (BullMQ) | body.ts |
| POST | `/v1/body/capture/video` | JWT | Enterprise | Yes (BullMQ) | body.ts |
| GET | `/v1/body/presets` | JWT | Free+ | No | body.ts |
| POST | `/v1/body/merge` | JWT | Free+ | No | body.ts |
| GET | `/v1/scenes` | JWT | Free+ | No | scenes.ts |
| POST | `/v1/scenes/generate` | JWT | Enterprise | Yes (BullMQ) | scenes.ts |
| GET | `/v1/animations` | JWT | Free+ | No | animations.ts |
| POST | `/v1/animations/retarget` | JWT | Pro+ | Yes (BullMQ) | animations.ts |
| POST | `/v1/motion/capture` | JWT | Enterprise | Yes (BullMQ) | motion.ts |

---

## 5. Blender Pipeline Scripts

All scripts live in `scripts/blender/` and are invoked via the `BlenderPool` (warm instances).

### 5.1 body_to_glb.py

**Purpose:** Convert SMPL-X body vertices into a rigged, Draco-compressed GLB with full 65-bone Mixamo skeleton.

**File:** `scripts/blender/body_to_glb.py`

**Input (JSON via stdin):**

```json
{
  "vertices_path": "/tmp/job123/body_vertices.bin",
  "faces_path": "/tmp/job123/body_faces.bin",
  "betas": [0.5, -0.2, 0.1, 0.0, 0.3, -0.1, 0.0, 0.0, 0.0, 0.0],
  "gender": "male",
  "output_path": "/tmp/job123/body.glb",
  "draco_level": 6,
  "texture_path": null,
  "lod_levels": [1.0, 0.5, 0.25]
}
```

**Output (JSON on stdout):**

```json
{
  "success": true,
  "output_path": "/tmp/job123/body.glb",
  "vertex_count": 10475,
  "face_count": 20908,
  "bone_count": 65,
  "file_size_bytes": 2456789,
  "lod_paths": ["/tmp/job123/body_lod0.glb", "/tmp/job123/body_lod1.glb"]
}
```

**Skeleton (65 bones, Mixamo-compatible):**

```
mixamorig:Hips
  +-- mixamorig:Spine
  |     +-- mixamorig:Spine1
  |           +-- mixamorig:Spine2
  |                 +-- mixamorig:Neck
  |                 |     +-- mixamorig:Head
  |                 |           +-- mixamorig:LeftEye
  |                 |           +-- mixamorig:RightEye
  |                 |           +-- mixamorig:Jaw
  |                 +-- mixamorig:LeftShoulder
  |                 |     +-- mixamorig:LeftArm
  |                 |           +-- mixamorig:LeftForeArm
  |                 |                 +-- mixamorig:LeftHand
  |                 |                       +-- mixamorig:LeftHandThumb1..3
  |                 |                       +-- mixamorig:LeftHandIndex1..3
  |                 |                       +-- mixamorig:LeftHandMiddle1..3
  |                 |                       +-- mixamorig:LeftHandRing1..3
  |                 |                       +-- mixamorig:LeftHandPinky1..3
  |                 +-- mixamorig:RightShoulder
  |                       +-- (mirror of Left)
  +-- mixamorig:LeftUpLeg
  |     +-- mixamorig:LeftLeg
  |           +-- mixamorig:LeftFoot
  |                 +-- mixamorig:LeftToeBase
  +-- mixamorig:RightUpLeg
        +-- mixamorig:RightLeg
              +-- mixamorig:RightFoot
                    +-- mixamorig:RightToeBase
```

**Script stages:**

1. Clear scene, import body vertices as mesh (10,475 verts, ~20,908 faces from SMPL-X topology)
2. Create 65-bone armature in T-pose, positioned from SMPL-X joint regression
3. Parent mesh to armature, auto-skin with heat map weights
4. Refine vertex groups for problem areas (shoulders, hips, fingers)
5. Apply PBR material (body skin shader: subsurface scattering, roughness map)
6. Optional: generate LOD decimated copies
7. Export as GLB with Draco compression level 6
8. Print JSON result to stdout

**Estimated runtime:** 8-15 seconds per body.

### 5.2 merge_head_body.py

**Purpose:** Stitch FLAME head GLB onto SMPL-X body GLB at the neck boundary. Produces a single unified mesh with continuous normals and blended vertex weights.

**File:** `scripts/blender/merge_head_body.py`

**Input (JSON via stdin):**

```json
{
  "head_glb_path": "/tmp/job123/head.glb",
  "body_glb_path": "/tmp/job123/body.glb",
  "output_path": "/tmp/job123/full_avatar.glb",
  "blend_width_m": 0.01,
  "neck_ring_head_indices": [3500, 3501, 3502, "...24 indices"],
  "neck_ring_body_indices": [3800, 3801, 3802, "...24 indices"],
  "draco_level": 6,
  "preserve_head_blendshapes": true
}
```

**Output (JSON on stdout):**

```json
{
  "success": true,
  "output_path": "/tmp/job123/full_avatar.glb",
  "total_vertex_count": 14200,
  "total_bone_count": 65,
  "head_vertex_range": [0, 5022],
  "body_vertex_range": [5023, 14199],
  "blend_zone_vertices": 48,
  "blendshape_count": 52,
  "file_size_bytes": 5123456
}
```

**Merge algorithm:**

```
Step 1: Import both GLBs
Step 2: Identify neck boundary rings
  - FLAME neck ring: vertices ~3500-3600 (known indices from FLAME topology)
  - SMPL-X neck ring: vertices ~3800-3900 (known indices from SMPL-X topology)

Step 3: Rigid alignment (ICP)
  - Compute centroids of both neck rings
  - Align body neck ring to head neck ring via
    rigid transform (rotation + translation)
  - Scale body to match head proportions at neck

Step 4: Seam stitching
  - For each head neck vertex, find nearest body neck vertex
  - Create bridge faces connecting the two rings
  - ~24-32 bridge quads around the neck circumference

Step 5: Blend zone
  - Within +-blend_width from seam:
    - Linearly interpolate vertex positions
    - Spherically interpolate normals (slerp)
    - Blend vertex group weights (head bones vs body bones)
  - Ensures no visible seam in rendering

Step 6: UV merge
  - Head UV: occupies UV island 0 (face texture)
  - Body UV: occupies UV island 1 (body texture)
  - Blend zone gets averaged UVs

Step 7: Transfer armature
  - Merge head bones (9) into body armature (65)
  - Head bones attach under Neck bone
  - Transfer head mesh vertex groups to merged armature

Step 8: Preserve blendshapes
  - Copy all 52 ARKit blendshapes from head mesh
  - Mark blendshape targets as head-vertex-only
  - Body vertices get zero deltas for face blendshapes

Step 9: Export merged GLB with Draco
```

**Estimated runtime:** 5-10 seconds.

### 5.3 retarget_animation.py

**Purpose:** Retarget any FBX/GLB animation onto the avatar's Mixamo skeleton. Handles bone name mapping, proportion adjustment, and IK foot locking.

**File:** `scripts/blender/retarget_animation.py`

**Input (JSON via stdin):**

```json
{
  "source_anim_path": "/tmp/job123/dance.fbx",
  "target_avatar_path": "/tmp/job123/full_avatar.glb",
  "output_path": "/tmp/job123/dance_retargeted.glb",
  "source_skeleton_type": "mixamo",
  "fps": 30,
  "trim_start_frame": 0,
  "trim_end_frame": null,
  "enable_ik_foot_lock": true,
  "enable_root_motion": true
}
```

**Output (JSON on stdout):**

```json
{
  "success": true,
  "output_path": "/tmp/job123/dance_retargeted.glb",
  "frame_count": 180,
  "duration_seconds": 6.0,
  "fps": 30,
  "bone_count_mapped": 65,
  "bone_count_unmapped": 0,
  "has_root_motion": true,
  "file_size_bytes": 1234567
}
```

**Retargeting algorithm:**

```
Step 1: Import source animation and target avatar
Step 2: Detect source skeleton type (Mixamo, Unreal, custom)
  - Compare bone names against known maps
  - Build source->Mixamo bone name map

Step 3: Compute proportion ratios
  - Source limb lengths vs target limb lengths
  - Used for position key scaling (not rotation)

Step 4: For each frame:
  a. Read source bone rotations (local space)
  b. Map to target bone via name map
  c. Apply rotation directly (rotation retarget)
  d. Scale root position by height ratio

Step 5: IK foot lock pass (optional)
  - Detect foot contact frames (foot velocity < threshold)
  - Pin foot position during contact
  - Solve two-bone IK for leg chain

Step 6: Bake keyframes onto target armature
Step 7: Export animation-only GLB (no mesh, just skeleton + curves)
```

**Estimated runtime:** 3-8 seconds per 10-second clip.

---

## 6. ML Pipeline

### 6.1 Model Registry

| Model ID | Purpose | Format | Size | Runtime | Location |
|----------|---------|--------|------|---------|----------|
| `smplx-body-v1` | Betas -> body vertices (forward pass) | ONNX | 85 MB | ONNX Runtime (CPU) | Server |
| `slider-to-beta-v1` | 8 sliders -> 10 PCA betas | ONNX | 2 MB | ONNX Runtime (CPU) | Server |
| `body-measurement-v1` | SMPL-X params -> anthropometrics | ONNX | 50 MB | ONNX Runtime (CPU) | Server |
| `hmr2.0` | Single photo -> SMPL-X params | PyTorch | 500 MB | A10G GPU | HF Space |
| `smpler-x` | Photo -> SMPL-X (multi-person) | PyTorch | 800 MB | A10G GPU | HF Space |
| `icon-v2` | Photo -> detailed body mesh | PyTorch | 1.2 GB | A10G GPU | HF Space |
| `wham-v1` | Video -> world body motion | PyTorch | 800 MB | A10G GPU | HF Space |
| `motionbert-v1` | Video -> body pose (lighter) | PyTorch | 200 MB | T4 GPU | HF Space |
| `sdxl-turbo` | Text -> scene image | PyTorch | 6 GB | A10G GPU | HF Space |
| `flux-1-schnell` | Text -> scene image (faster) | PyTorch | 12 GB | A100 GPU | HF Space |
| `depth-anything-v2` | Image -> depth map | ONNX | 400 MB | CPU or Browser WASM | Server/Browser |

### 6.2 Inference Flows

#### Flow A: Body Preset (Free Tier)

```
User selects preset OR adjusts sliders
            |
            v
+------------------------+
| slidersToBetas()       |  packages/server/src/body/smplx-inference.ts
| 8 params -> 10 betas   |  CPU, <1ms
+-----------|------------+
            v
+------------------------+
| inferBody(betas)       |  smplx-body-v1.onnx via ONNX Runtime
| 10 betas -> 10,475x3   |  CPU, ~50ms
| vertices + 55 joints   |
+-----------|------------+
            v
+------------------------+
| BlenderPool            |  body_to_glb.py
| vertices -> 65-bone    |  Blender 4.2 headless
| Mixamo-rigged GLB      |  8-15 seconds
+-----------|------------+
            v
+------------------------+
| BlenderPool            |  merge_head_body.py
| head.glb + body.glb    |  Blender 4.2 headless
| -> full_avatar.glb     |  5-10 seconds
+-----------|------------+
            v
+------------------------+
| R2 Upload              |  r2.ts uploadBuffer()
| body.glb + full.glb    |  <1 second
+-----------|------------+
            v
+------------------------+
| Browser loads GLB      |  Three.js GLTFLoader
| SkinnedMesh + Mixer    |  renderer.ts + animation-controller.ts
+------------------------+

Total latency: ~15-25 seconds (dominated by Blender)
```

#### Flow B: Photo Body Capture (Pro Tier)

```
User uploads 1-3 photos
            |
            v
+----------------------------+
| R2: temp upload photos     |  <1 second
+------------|---------------+
             v
+----------------------------+
| HF Space: HMR2.0          |  A10G GPU
| photo -> SMPL-X params:    |  ~8-12 seconds
|   betas[10], pose[72],     |
|   camera[3], vertices      |
+------------|---------------+
             v
+----------------------------+
| body-measurement-v1.onnx  |  CPU
| params -> height, weight,  |  <100ms
|   BMI, shoulder width, etc.|
+------------|---------------+
             v
        (same as Flow A from inferBody onward)

Total latency: ~25-40 seconds
```

#### Flow C: Video Motion Capture (Enterprise)

```
User uploads video (max 60s)
            |
            v
+----------------------------+
| R2: upload source video    |  1-5 seconds
+------------|---------------+
             v
+----------------------------+
| HF Space: WHAM             |  A10G GPU
| video -> per-frame:        |  ~2x video duration
|   body_pose[T,72]          |  (60s video -> ~120s)
|   translation[T,3]         |
|   betas[10] (average)      |
+------------|---------------+
             v
+----------------------------+
| Server: poses -> BVH       |  CPU, ~2 seconds
| Convert SMPL-X poses to    |
| BVH skeleton format        |
+------------|---------------+
             v
+----------------------------+
| BlenderPool:               |  retarget_animation.py
| BVH -> avatar skeleton     |  3-8 seconds
| -> animation.glb           |
+------------|---------------+
             v
+----------------------------+
| R2: upload BVH + GLB       |
| Update MocapSession        |
+----------------------------+

Total latency: ~2.5x video duration + 30s overhead
```

#### Flow D: AI Scene Generation (Enterprise)

```
User types scene description in chat
            |
            v
+----------------------------+
| Mistral Large 2            |  API call, ~2 seconds
| "professional studio with  |
|  softbox lighting" ->      |
| structured scene JSON:     |
| { bgDesc, lights, props,   |
|   mood, cameraAngle }      |
+------------|---------------+
             v
+----------------------------+
| HF Space: SDXL Turbo       |  A10G GPU
| scene JSON -> 2K panorama  |  ~8-15 seconds
| (equirectangular EXR)      |
+------------|---------------+
             v
+----------------------------+
| Server: EXR -> HDR convert |  CPU, ~2 seconds
| Tone map, compress         |
+------------|---------------+
             v
+----------------------------+
| R2: upload HDR + thumbnail |
| Create Scene record        |
+------------|---------------+
             v
+----------------------------+
| Browser: load as           |
| PMREMGenerator -> envMap   |
| Three.js scene.environment |
+----------------------------+

Total latency: ~20-30 seconds
```

### 6.3 ONNX Session Management

Extend `packages/server/src/body/smplx-inference.ts`:

```typescript
// Model session cache (lazy-loaded singletons)
interface ModelRegistry {
  'smplx-body-v1': ort.InferenceSession;
  'slider-to-beta-v1': ort.InferenceSession;
  'body-measurement-v1': ort.InferenceSession;
}

const sessions: Partial<ModelRegistry> = {};

async function getSession(modelId: keyof ModelRegistry): Promise<ort.InferenceSession> {
  if (!sessions[modelId]) {
    const modelPath = path.join(MODELS_DIR, modelId, 'model.onnx');
    sessions[modelId] = await ort.InferenceSession.create(modelPath, {
      executionProviders: ['cpu'],      // CPU is sufficient for forward pass
      graphOptimizationLevel: 'all',
      enableMemPattern: true,
    });
  }
  return sessions[modelId]!;
}

// Updated inferBody with real ONNX:
export async function inferBody(betas: Float32Array): Promise<BodyResult> {
  const session = await getSession('smplx-body-v1');
  const feeds = {
    betas: new ort.Tensor('float32', betas, [1, 10]),
    pose: new ort.Tensor('float32', new Float32Array(72), [1, 72]),  // T-pose = zeros
  };
  const results = await session.run(feeds);
  return {
    vertices: results.vertices.data as Float32Array,   // [10475, 3]
    joints: results.joints.data as Float32Array,        // [55, 3]
    shapeBetas: betas,
    heightMeters: estimateHeight(results.joints.data as Float32Array),
  };
}
```

### 6.4 HF Space API Contracts

**Body Reconstruction Space** (`morphaze/body-recon`):

```
POST /api/predict
Content-Type: multipart/form-data

Input:
  image: File (JPEG/PNG)
  model: "hmr2" | "smpler_x" | "icon"

Response 200:
{
  "betas": [float x 10],
  "body_pose": [float x 72],       // 24 joints x 3 axis-angle
  "global_orient": [float x 3],
  "camera": [float x 3],           // scale, tx, ty
  "vertices": "base64:<float32 x 10475 x 3>",
  "joints_3d": "base64:<float32 x 55 x 3>",
  "confidence": 0.92
}
```

**Motion Capture Space** (`morphaze/motion-capture`):

```
POST /api/predict
Content-Type: multipart/form-data

Input:
  video: File (MP4)
  model: "wham" | "motionbert"
  fps: 30

Response 200:
{
  "frame_count": 900,
  "fps": 30,
  "betas": [float x 10],                    // Average body shape
  "poses": "base64:<float32 x T x 72>",     // Per-frame body pose
  "translations": "base64:<float32 x T x 3>",
  "confidence_per_frame": [float x T],
  "bvh_url": "https://...temporary.bvh"
}
```

**Scene Generation Space** (`morphaze/scene-gen`):

```
POST /api/predict
Content-Type: application/json

Input:
{
  "prompt": "professional photography studio...",
  "style": "photorealistic",
  "model": "sdxl-turbo" | "flux-1-schnell",
  "width": 2048,
  "height": 1024,
  "panorama": true,
  "seed": 42
}

Response 200:
{
  "image_url": "https://...temporary.png",
  "exr_url": "https://...temporary.exr",     // If panorama=true
  "seed_used": 42,
  "inference_time_ms": 8500
}
```

---

## 7. R2 Storage Layout

### 7.1 Path Schema

```
avatar-studio-assets/                          (bucket)
  |
  +-- shared/                                  (platform assets, long CDN TTL)
  |     +-- body-presets/
  |     |     +-- {presetId}.glb               (2-5 MB, Draco)
  |     |     +-- {presetId}.webp              (thumbnail, 50-100 KB)
  |     |
  |     +-- animations/
  |     |     +-- idle/
  |     |     |     +-- breathing_idle.glb
  |     |     |     +-- standing_idle.glb
  |     |     |     +-- ...
  |     |     +-- walk/
  |     |     +-- dance/
  |     |     +-- gesture/
  |     |     +-- combat/
  |     |     +-- sports/
  |     |     +-- manifest.json               (index of all clips + metadata)
  |     |
  |     +-- scenes/
  |     |     +-- hdri/
  |     |     |     +-- {sceneId}.hdr          (5-20 MB)
  |     |     |     +-- {sceneId}_thumb.webp
  |     |     +-- props/
  |     |     |     +-- {propId}.glb
  |     |     +-- manifest.json
  |     |
  |     +-- models/                            (ML model weights)
  |           +-- smplx-body-v1/
  |           |     +-- model.onnx             (85 MB)
  |           |     +-- metadata.json
  |           +-- slider-to-beta-v1/
  |           +-- body-measurement-v1/
  |
  +-- {orgId}/                                 (tenant-scoped)
        +-- {projectId}/
              +-- {userId}/
                    +-- body/
                    |     +-- {avatarId}.glb           (body-only mesh)
                    |     +-- {avatarId}_vertices.bin  (raw SMPL-X output)
                    |
                    +-- avatar/
                    |     +-- {avatarId}/
                    |           +-- head.glb           (FLAME head)
                    |           +-- body.glb           (SMPL-X body)
                    |           +-- full.glb           (merged head+body)
                    |           +-- full_lod1.glb      (half-res LOD)
                    |           +-- texture.png        (baked face texture)
                    |
                    +-- motion/
                    |     +-- {sessionId}/
                    |           +-- source.mp4         (uploaded video)
                    |           +-- poses.json         (SMPL-X pose sequence)
                    |           +-- motion.bvh         (BVH skeleton data)
                    |           +-- retargeted.glb     (animation on avatar)
                    |
                    +-- scenes/
                    |     +-- {sceneId}/
                    |           +-- background.exr     (AI-generated panorama)
                    |           +-- background.hdr     (converted HDRI)
                    |           +-- thumbnail.webp
                    |
                    +-- animations/
                          +-- {clipId}/
                                +-- original.fbx      (user upload)
                                +-- retargeted.glb    (on avatar skeleton)
```

### 7.2 CDN Strategy

| Path Prefix | Cache TTL | Access | Notes |
|-------------|-----------|--------|-------|
| `shared/body-presets/` | 30 days | Public CDN | Immutable, versioned by presetId |
| `shared/animations/` | 30 days | Public CDN | Immutable Mixamo clips |
| `shared/scenes/hdri/` | 30 days | Public CDN | Immutable HDRI environments |
| `shared/scenes/props/` | 30 days | Public CDN | Immutable 3D props |
| `shared/models/` | 7 days | Server-only | ML model weights, not user-facing |
| `{orgId}/...` | No CDN | Presigned URLs (24h) | Tenant data, never cached publicly |

### 7.3 Storage Budget

| Category | Per-Item Size | Count | Total |
|----------|--------------|-------|-------|
| Body presets (shared) | 3 MB avg | 20 | 60 MB |
| Animation library (shared) | 1 MB avg | 2,000 | 2 GB |
| HDRI environments (shared) | 10 MB avg | 25 | 250 MB |
| Scene props (shared) | 5 MB avg | 100 | 500 MB |
| ML models (shared) | varies | 5 | 3 GB |
| **Shared total** | | | **~6 GB** |
| Per-user (Free) | 50 MB | 10K users | 500 GB |
| Per-user (Pro) | 200 MB | 2K users | 400 GB |
| Per-user (Enterprise) | 1 GB | 100 users | 100 GB |
| **Year 1 tenant total** | | | **~1 TB** |
| **Year 1 grand total** | | | **~1.006 TB** |

### 7.4 Cleanup Policies

- Temp files (`/tmp/job*/`): deleted after Blender job completes
- Failed job artifacts: retained 7 days, then purged
- Inactive user data: follows `BillingPlan.assetRetentionDays` (Free = 7d, Pro = 90d, Enterprise = unlimited)
- Motion capture source videos: deleted 30 days after processing (retain only BVH + GLB)

---

## 8. SaaS Entitlements

### 8.1 Entitlement Config JSON

This JSON structure lives in `BillingPlan.entitlements` (Prisma `Json` field):

```json
{
  "free": {
    "bodyPresetAccess": true,
    "bodyPresetLimit": 5,
    "bodyPhotoCapture": false,
    "bodyVideoCapture": false,
    "bodySliderAccess": false,

    "animationLibrarySize": 3,
    "animationCustomUpload": false,
    "animationRetarget": false,

    "scenePresetAccess": true,
    "scenePresetLimit": 3,
    "sceneHdriAccess": false,
    "sceneAiGeneration": false,

    "motionCapture": false,

    "maxBodyExportsPerMonth": 5,
    "exportWatermark": true,
    "exportFormats": ["glb"],

    "chatCopilot": false,
    "maxBlenderJobsPerDay": 10
  },

  "pro": {
    "bodyPresetAccess": true,
    "bodyPresetLimit": -1,
    "bodyPhotoCapture": true,
    "bodyVideoCapture": false,
    "bodySliderAccess": true,

    "animationLibrarySize": 50,
    "animationCustomUpload": true,
    "animationRetarget": true,

    "scenePresetAccess": true,
    "scenePresetLimit": -1,
    "sceneHdriAccess": true,
    "sceneAiGeneration": false,

    "motionCapture": false,

    "maxBodyExportsPerMonth": 50,
    "exportWatermark": false,
    "exportFormats": ["glb", "fbx"],

    "chatCopilot": false,
    "maxBlenderJobsPerDay": 100
  },

  "enterprise": {
    "bodyPresetAccess": true,
    "bodyPresetLimit": -1,
    "bodyPhotoCapture": true,
    "bodyVideoCapture": true,
    "bodySliderAccess": true,

    "animationLibrarySize": -1,
    "animationCustomUpload": true,
    "animationRetarget": true,

    "scenePresetAccess": true,
    "scenePresetLimit": -1,
    "sceneHdriAccess": true,
    "sceneAiGeneration": true,

    "motionCapture": true,

    "maxBodyExportsPerMonth": -1,
    "exportWatermark": false,
    "exportFormats": ["glb", "fbx", "vrm"],

    "chatCopilot": true,
    "maxBlenderJobsPerDay": -1
  }
}
```

### 8.2 Entitlement Middleware

```typescript
// packages/server/src/middleware/entitlement.ts

export function requireEntitlement(key: string, minValue?: number | boolean) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const plan = await prisma.billingPlan.findUnique({
      where: { id: req.org.planId },
      select: { entitlements: true },
    });

    const entitlements = plan?.entitlements as Record<string, unknown> ?? {};
    const value = entitlements[key];

    if (value === undefined || value === false) {
      return res.status(403).json({
        error: 'ENTITLEMENT_REQUIRED',
        message: `Your plan does not include: ${key}`,
        upgradeUrl: '/settings/billing',
      });
    }

    if (typeof minValue === 'number' && typeof value === 'number') {
      if (value !== -1 && value < minValue) {
        return res.status(403).json({
          error: 'ENTITLEMENT_LIMIT',
          message: `Your plan allows ${value} but ${minValue} required for: ${key}`,
          upgradeUrl: '/settings/billing',
        });
      }
    }

    next();
  };
}
```

### 8.3 Feature Access Matrix

```
+------------------------------+--------+--------+------------+
| Feature                      | Free   | Pro    | Enterprise |
+------------------------------+--------+--------+------------+
| Body presets (gallery)       | 5      | All    | All        |
| Body sliders (fine-tune)     |        | Yes    | Yes        |
| Body from photo              |        | Yes    | Yes        |
| Body from video              |        |        | Yes        |
+------------------------------+--------+--------+------------+
| Animations (library)         | 3 idle | 50     | 2000+      |
| Custom animation upload      |        | Yes    | Yes        |
| Animation retargeting        |        | Yes    | Yes        |
+------------------------------+--------+--------+------------+
| Scene: solid colors          | 3      | All    | All        |
| Scene: HDRI environments     |        | 25     | 25+        |
| Scene: AI generation         |        |        | Yes        |
+------------------------------+--------+--------+------------+
| Motion capture (video)       |        |        | Yes        |
| Chat copilot                 |        |        | Yes        |
+------------------------------+--------+--------+------------+
| Export: GLB (watermarked)    | 5/mo   |        |            |
| Export: GLB/FBX (clean)      |        | 50/mo  |            |
| Export: GLB/FBX/VRM          |        |        | Unlimited  |
+------------------------------+--------+--------+------------+
| Blender jobs/day             | 10     | 100    | Unlimited  |
+------------------------------+--------+--------+------------+
```

---

## 9. Data Flow Diagrams

### 9.1 Preset Body Creation (Happy Path)

```
 Browser                    Server                     Blender Pool           R2
    |                          |                            |                   |
    |  POST /v1/body/preset    |                            |                   |
    |  { avatarId, presetId }  |                            |                   |
    |------------------------->|                            |                   |
    |                          |                            |                   |
    |                          |  1. Fetch BodyPreset       |                   |
    |                          |     (smplxBetas)           |                   |
    |                          |                            |                   |
    |                          |  2. inferBody(betas)       |                   |
    |                          |     ONNX forward pass      |                   |
    |                          |     -> 10,475 vertices     |                   |
    |                          |                            |                   |
    |                          |  3. Write vertices to /tmp |                   |
    |                          |                            |                   |
    |                          |  4. executeJob(            |                   |
    |                          |     body_to_glb.py)        |                   |
    |                          |-------------------------->|                   |
    |                          |                            |                   |
    |                          |     JSON stdin: {          |                   |
    |                          |       vertices_path,       |                   |
    |                          |       gender, draco: 6     |                   |
    |                          |     }                      |                   |
    |                          |                            |                   |
    |                          |         [8-15 seconds]     |                   |
    |                          |                            |                   |
    |                          |  <-- body.glb path --------|                   |
    |                          |                            |                   |
    |                          |  5. executeJob(            |                   |
    |                          |     merge_head_body.py)    |                   |
    |                          |-------------------------->|                   |
    |                          |                            |                   |
    |                          |         [5-10 seconds]     |                   |
    |                          |                            |                   |
    |                          |  <-- full.glb path --------|                   |
    |                          |                            |                   |
    |                          |  6. Upload body.glb --------------------------->|
    |                          |     Upload full.glb --------------------------->|
    |                          |                            |                   |
    |                          |  7. Update Avatar record   |                   |
    |                          |     (bodyPresetId,         |                   |
    |                          |      smplxBetas,           |                   |
    |                          |      bodyMeshUrl,          |                   |
    |                          |      fullBodyGlbUrl)       |                   |
    |                          |                            |                   |
    |  200 { fullBodyGlbUrl }  |                            |                   |
    |<-------------------------|                            |                   |
    |                          |                            |                   |
    |  8. GLTFLoader.load(     |                            |                   |
    |     fullBodyGlbUrl)      |                            |                   |
    |                          |                            |                   |
    |  9. scene.add(           |                            |                   |
    |     skinnedMesh)         |                            |                   |
    |     mixer.clipAction(    |                            |                   |
    |     idle_animation)      |                            |                   |
    |                          |                            |                   |
```

### 9.2 Photo Body Capture (Async Pipeline)

```
 Browser              Server              BullMQ           HF Space        Blender        R2
    |                    |                    |                |               |             |
    |  POST /v1/body/    |                    |                |               |             |
    |  capture/photo     |                    |                |               |             |
    |  [multipart: img]  |                    |                |               |             |
    |------------------->|                    |                |               |             |
    |                    |  Upload to R2 tmp  |                |               |       ----->|
    |                    |  Enqueue job ----->|                |               |             |
    |  202 { jobId }     |                    |                |               |             |
    |<-------------------|                    |                |               |             |
    |                    |                    |                |               |             |
    |  SSE: subscribe    |                    |                |               |             |
    |  to job events     |                    |                |               |             |
    |                    |                    |                |               |             |
    |                    |              Worker picks up:       |               |             |
    |                    |                    |  POST /predict |               |             |
    |                    |                    |  (photo)       |               |             |
    |                    |                    |--------------->|               |             |
    |                    |                    |                |               |             |
    |                    |                    |    [8-12s GPU] |               |             |
    |                    |                    |                |               |             |
    |                    |                    |  { betas,      |               |             |
    |                    |                    |    pose,       |               |             |
    |                    |                    |    vertices }  |               |             |
    |                    |                    |<---------------|               |             |
    |                    |                    |                |               |             |
    |                    |             inferBody(betas)        |               |             |
    |                    |                    |                |               |             |
    |                    |                    |  body_to_glb.py               |             |
    |                    |                    |------------------------------->|             |
    |                    |                    |               [8-15s]         |             |
    |                    |                    |<------- body.glb -------------|             |
    |                    |                    |                |               |             |
    |                    |                    |  merge_head_body.py           |             |
    |                    |                    |------------------------------->|             |
    |                    |                    |               [5-10s]         |             |
    |                    |                    |<------- full.glb -------------|             |
    |                    |                    |                |               |             |
    |                    |                    |  Upload to R2  |               |       ----->|
    |                    |                    |  Update Avatar |               |             |
    |                    |                    |                |               |             |
    |  SSE: job.body.    |                    |                |               |             |
    |  complete          |                    |                |               |             |
    |  { fullBodyGlbUrl }|                    |                |               |             |
    |<------------- emitJobEvent -------------|                |               |             |
    |                    |                    |                |               |             |
```

### 9.3 End-to-End Full Avatar Pipeline

```
+------------------------------------------------------------------+
|                    COMPLETE AVATAR PIPELINE                        |
+------------------------------------------------------------------+

  [1] FACE                    [2] BODY                 [3] MERGE
  +-----------------+         +------------------+     +-------------+
  | Photo(s)        |         | Preset / Photo   |     | FLAME head  |
  |     |           |         |     |            |     |     +       |
  |     v           |         |     v            |     | SMPL-X body |
  | MediaPipe       |         | slidersToBetas() |     |     |       |
  | + FLAME fit     |         |  or HMR2.0       |     |     v       |
  |     |           |         |     |            |     | merge_head_ |
  |     v           |         |     v            |     | body.py     |
  | flame_to_glb.py |         | body_to_glb.py   |     |     |       |
  |     |           |         |     |            |     |     v       |
  |     v           |         |     v            |     | full.glb    |
  | head.glb        |         | body.glb         |     | (14K verts  |
  | (5K verts       |         | (10K verts       |     |  65 bones   |
  |  9 bones        |         |  65 bones        |     |  52 shapes) |
  |  52 shapes)     |         |  T-pose)         |     +------+------+
  +-----------------+         +------------------+            |
                                                               v
  [4] ANIMATE                 [5] SCENE                  [6] RENDER
  +-----------------+         +------------------+     +-------------+
  | Mixamo library  |         | HDRI preset      |     | Three.js    |
  |  or             |         |  or              |     | WebGPU      |
  | Custom FBX      |         | AI-generated     |     |             |
  |  or             |         |  (SDXL+Mistral)  |     | SkinnedMesh |
  | Motion capture  |         |     |            |     | + AnimMixer |
  |     |           |         |     v            |     | + EnvMap    |
  |     v           |         | scene.hdr        |     | + 3-point   |
  | retarget_anim.py|         | + props.glb      |     |   lights    |
  |     |           |         +------------------+     +-------------+
  |     v           |
  | anim.glb        |
  +-----------------+
```

---

## 10. Compute Cost Estimates

### 10.1 Per-Request Costs

| Operation | Resource | Duration | Cost per Request |
|-----------|----------|----------|-----------------|
| Body preset (sliders) | CPU (ONNX) + Blender | 15-25s | ~$0.005 (server compute) |
| Body from photo | HF Space A10G + Blender | 25-40s | ~$0.02 (GPU) + $0.005 |
| Body from video | HF Space A10G + Blender | 2-5 min | ~$0.10-0.25 (GPU) |
| Motion capture (60s) | HF Space A10G | 2-3 min | ~$0.10-0.15 (GPU) |
| Scene generation | HF Space A10G (SDXL) | 15-25s | ~$0.01-0.02 (GPU) |
| Animation retarget | Blender only | 5-10s | ~$0.003 |
| Mistral chat turn | API call | 2-3s | ~$0.002-0.01 |

### 10.2 Monthly Infrastructure Costs (Projected at 10K Users)

| Resource | Specification | Monthly Cost |
|----------|--------------|-------------|
| Server (body ONNX + API) | 2x c6i.xlarge (4 vCPU, 8GB) | $250 |
| Blender pool | 2x c6i.2xlarge (8 vCPU, 16GB) | $500 |
| HF Space: body-recon | A10G, sleep after 15min idle | $200-400 |
| HF Space: motion-capture | A10G, sleep after 15min idle | $100-300 |
| HF Space: scene-gen | A10G, sleep after 15min idle | $100-200 |
| R2 storage (1 TB) | $0.015/GB/month | $15 |
| R2 egress (CDN) | Class A + B ops | $50-100 |
| Mistral API | ~100K chat turns | $50-100 |
| **Total** | | **$1,265-1,865/mo** |

### 10.3 Cost-Per-User Breakdown

| Tier | Avg Monthly Usage | Cost/User/Month | Revenue | Margin |
|------|------------------|----------------|---------|--------|
| Free | 2 body presets, 1 export | $0.02 | $0 | -$0.02 |
| Pro ($29/mo) | 5 body ops, 10 animations, 3 scenes | $0.30 | $29 | 98.9% |
| Enterprise (custom) | 20 body ops, 50 animations, 10 scenes, 5 mocap | $3.50 | $199+ | 98.2% |

---

## 11. Migration Strategy

### Phase 0: Schema Migration (Day 1)

1. Run Prisma migration: `npx prisma migrate dev --name add_full_body_system`
2. All new columns on Avatar are nullable -- zero downtime.
3. Existing avatars retain `bodySource = null` (face-only legacy).

### Phase 1: Seed Data (Day 2-3)

**BodyPreset seed (20 presets):**

```typescript
const BODY_PRESET_SEED = [
  { name: "Average Male",      gender: "MALE",    bodyType: "MESOMORPH", category: "average",  heightCm: 175, weightKg: 75,  smplxBetas: [0,0,0,0,0,0,0,0,0,0],         tierRequired: "free" },
  { name: "Average Female",    gender: "FEMALE",  bodyType: "MESOMORPH", category: "average",  heightCm: 163, weightKg: 60,  smplxBetas: [-0.3,0.1,-0.2,0.3,0.1,0.2,0,0,0,0], tierRequired: "free" },
  { name: "Athletic Male",     gender: "MALE",    bodyType: "MESOMORPH", category: "athletic", heightCm: 180, weightKg: 82,  smplxBetas: [0.5,-0.3,0.5,-0.2,0.4,-0.5,0.1,0.2,0,0], tierRequired: "free" },
  { name: "Athletic Female",   gender: "FEMALE",  bodyType: "MESOMORPH", category: "athletic", heightCm: 168, weightKg: 62,  smplxBetas: [-0.1,-0.2,0.2,0.1,0.3,-0.3,0,0.1,0,0], tierRequired: "free" },
  { name: "Tall Slim Male",    gender: "MALE",    bodyType: "ECTOMORPH", category: "slim",     heightCm: 190, weightKg: 72,  smplxBetas: [1.0,-0.5,-0.2,-0.3,-0.2,-0.4,0.3,0.5,0,0], tierRequired: "free" },
  { name: "Petite Female",     gender: "FEMALE",  bodyType: "ECTOMORPH", category: "slim",     heightCm: 155, weightKg: 48,  smplxBetas: [-0.7,-0.3,-0.4,0.0,-0.2,0.0,-0.2,-0.3,0,0], tierRequired: "pro" },
  { name: "Muscular Male",     gender: "MALE",    bodyType: "MESOMORPH", category: "athletic", heightCm: 183, weightKg: 95,  smplxBetas: [0.7,0.3,0.8,0.1,0.7,-0.2,0.2,0.2,0,0],  tierRequired: "pro" },
  { name: "Curvy Female",      gender: "FEMALE",  bodyType: "ENDOMORPH", category: "average",  heightCm: 165, weightKg: 72,  smplxBetas: [-0.2,0.4,0.0,0.6,0.5,0.4,0,0,0,0],      tierRequired: "pro" },
  { name: "Stocky Male",       gender: "MALE",    bodyType: "ENDOMORPH", category: "heavy",    heightCm: 170, weightKg: 95,  smplxBetas: [0.0,0.8,0.3,0.4,0.5,0.7,-0.1,-0.2,0,0], tierRequired: "pro" },
  { name: "Tall Athletic Fem", gender: "FEMALE",  bodyType: "MESOMORPH", category: "athletic", heightCm: 178, weightKg: 68,  smplxBetas: [0.4,-0.1,0.3,0.2,0.3,-0.2,0.1,0.4,0,0], tierRequired: "pro" },
  // ... 10 more for Enterprise tier (diverse body types) ...
];
```

**ScenePreset seed (6 existing solid + 10 HDRI):**

```typescript
const SCENE_PRESET_SEED = [
  // Existing solid colors (from SceneSelector.tsx)
  { name: "Studio Dark",      type: "SOLID_COLOR", category: "studio", tierRequired: "free" },
  { name: "Studio Light",     type: "SOLID_COLOR", category: "studio", tierRequired: "free" },
  { name: "Studio Blue",      type: "SOLID_COLOR", category: "studio", tierRequired: "free" },
  // New HDRI environments (source: Poly Haven CC0)
  { name: "Photo Studio",     type: "HDRI", category: "studio",  hdriUrl: "shared/scenes/hdri/photo_studio.hdr",     tierRequired: "pro" },
  { name: "Urban Rooftop",    type: "HDRI", category: "outdoor", hdriUrl: "shared/scenes/hdri/urban_rooftop.hdr",    tierRequired: "pro" },
  { name: "Forest Clearing",  type: "HDRI", category: "outdoor", hdriUrl: "shared/scenes/hdri/forest_clearing.hdr",  tierRequired: "pro" },
  { name: "Sunset Beach",     type: "HDRI", category: "outdoor", hdriUrl: "shared/scenes/hdri/sunset_beach.hdr",     tierRequired: "pro" },
  { name: "Modern Office",    type: "HDRI", category: "office",  hdriUrl: "shared/scenes/hdri/modern_office.hdr",    tierRequired: "pro" },
  { name: "Neon Alley",       type: "HDRI", category: "fantasy", hdriUrl: "shared/scenes/hdri/neon_alley.hdr",       tierRequired: "pro" },
  { name: "Marble Hall",      type: "HDRI", category: "studio",  hdriUrl: "shared/scenes/hdri/marble_hall.hdr",      tierRequired: "pro" },
  { name: "Desert Dunes",     type: "HDRI", category: "outdoor", hdriUrl: "shared/scenes/hdri/desert_dunes.hdr",     tierRequired: "enterprise" },
  { name: "Sci-Fi Corridor",  type: "HDRI", category: "fantasy", hdriUrl: "shared/scenes/hdri/scifi_corridor.hdr",   tierRequired: "enterprise" },
  { name: "Ethereal Void",    type: "HDRI", category: "abstract",hdriUrl: "shared/scenes/hdri/ethereal_void.hdr",    tierRequired: "enterprise" },
];
```

### Phase 2: Blender Scripts + ONNX Model (Weeks 1-3)

1. Export SMPL-X ONNX model (academic -> commercial license path)
2. Implement `body_to_glb.py` with full 65-bone skeleton
3. Implement `merge_head_body.py` with ICP neck stitch
4. Wire `inferBody()` to real ONNX session
5. Scale BlenderPool from 3 to 5 warm instances

### Phase 3: API + UI Wiring (Weeks 3-5)

1. Implement body.ts, scenes.ts, animations.ts route files
2. Wire BodySliders.tsx -> POST /v1/body/sliders -> render
3. Wire AnimationPicker.tsx -> GET /v1/animations -> play
4. Wire SceneSelector.tsx -> GET /v1/scenes -> load HDRI
5. Upload 50 Mixamo animation GLBs to R2

### Phase 4: Photo Capture + Motion (Weeks 6-12)

1. Deploy HF Space for body reconstruction
2. Deploy HF Space for motion capture
3. Implement async BullMQ pipelines
4. Deploy HF Space for scene generation
5. Implement chat copilot extension in chat-generate.ts

---

## 12. Risk Register

| # | Risk | Severity | Probability | Mitigation |
|---|------|----------|-------------|------------|
| R1 | SMPL-X commercial license unavailable | HIGH | MEDIUM | Fallback: train own body PCA on public datasets (AMASS, CAESAR). Alternative: use SMPL (less hand detail) under open license. |
| R2 | Neck seam visible on merged head+body | HIGH | HIGH | Multi-layer mitigation: ICP alignment, vertex blending zone (10mm), normal interpolation, texture gradient masking. Extensive QA with diverse body/head combos. |
| R3 | Mixamo animations cause foot sliding on different body proportions | MEDIUM | HIGH | IK foot lock pass in retarget_animation.py. Detect ground contact frames, pin foot positions, solve 2-bone IK for legs. |
| R4 | HF Space cold start latency (30-60s) | MEDIUM | HIGH | Keep spaces warm with 15-min idle timeout. Pre-warm on first user session. Show "Warming up GPU..." in UI with progress bar. |
| R5 | Blender pool saturation under load | MEDIUM | MEDIUM | Scale pool dynamically (3-8 instances). Dedicated body workers. BullMQ queue with priority (presets > photo > mocap). Timeout at 120s. |
| R6 | Body texture quality from photos (clothing occlusion) | MEDIUM | HIGH | Phase 1: use generic skin textures with face-only photo texture. Phase 2: trained inpainting model for occluded body regions. |
| R7 | R2 storage growth exceeds projections | LOW | MEDIUM | Implement cleanup policies. Free tier: 7-day retention. Compress aggressively (Draco level 6+). Monitor with monthly alerts. |
| R8 | GPU compute costs spike on Enterprise motion capture | MEDIUM | MEDIUM | Rate limit: max 5 concurrent mocap jobs per org. Max 60s video. Budget alerts at $500/mo threshold. Consider spot instances. |
| R9 | Browser cannot render 14K+ vertex SkinnedMesh at 60fps | LOW | LOW | Current renderer handles 5K verts at 60fps. 14K is well within WebGPU budget. LOD system as fallback for mobile. |
| R10 | WHAM motion quality insufficient for production | MEDIUM | MEDIUM | Offer quality tiers: MEDIAPIPE (browser, fast, lower quality) vs WHAM (server GPU, slower, higher quality). Let user choose. |

---

## Appendix A: File Manifest (New + Modified)

### New Files

| File | Purpose |
|------|---------|
| `apps/web/prisma/migrations/XXX_add_full_body_system/migration.sql` | Schema migration |
| `apps/web/prisma/seed-body-presets.ts` | Seed 20 body presets |
| `apps/web/prisma/seed-scene-presets.ts` | Seed 16 scene presets |
| `packages/server/src/api/body.ts` | Body endpoints (6 routes) |
| `packages/server/src/api/scenes.ts` | Scene endpoints (2 routes) |
| `packages/server/src/api/animations.ts` | Animation endpoints (2 routes) |
| `packages/server/src/api/motion.ts` | Motion capture endpoint (1 route) |
| `packages/server/src/middleware/entitlement.ts` | Tier-gating middleware |
| `scripts/blender/body_to_glb.py` | SMPL-X body to Mixamo GLB |
| `scripts/blender/merge_head_body.py` | Neck seam merge pipeline |
| `scripts/blender/retarget_animation.py` | FBX/BVH to avatar retarget |
| `scripts/hf_space/body_recon_app.py` | HF Space for body reconstruction |
| `scripts/hf_space/mocap_app.py` | HF Space for motion capture |
| `scripts/hf_space/scene_gen_app.py` | HF Space for scene generation |

### Modified Files

| File | Changes |
|------|---------|
| `apps/web/prisma/schema.prisma` | Add 5 enums, 5 models, extend Avatar + AnimationClip |
| `packages/server/src/body/smplx-inference.ts` | Real ONNX session, updated inferBody/mergeHeadAndBody |
| `packages/server/src/export/mixamo-rig.ts` | Extend to 65 bones (add limbs, hands, feet) |
| `packages/server/src/workers/blender-pool.ts` | Pool size config, body-specific job types |
| `packages/server/src/api/chat-generate.ts` | Add scene generation copilot routing |
| `packages/editor-web/src/panels/BodySliders.tsx` | Wire to POST /v1/body/sliders |
| `packages/editor-web/src/panels/AnimationPicker.tsx` | Populate glbUrls from GET /v1/animations |
| `packages/editor-web/src/panels/SceneSelector.tsx` | Add HDRI loading, wire to GET /v1/scenes |
| `packages/render/src/renderer.ts` | Add SkinnedMesh rendering path, HDRI env map |

---

## Appendix B: Glossary

| Term | Definition |
|------|-----------|
| **SMPL-X** | Expressive parametric body model (10,475 vertices, 55 joints, 10 PCA shape dims). From Max Planck Institute. |
| **FLAME** | Face model (5,023 vertices, 5 joints, 100 shape + 50 expression PCA dims). Currently in production. |
| **Betas** | PCA shape coefficients. 10-dimensional vector controlling body proportions. |
| **ICP** | Iterative Closest Point. Algorithm for aligning two point clouds (used at neck seam). |
| **BVH** | Biovision Hierarchy. Motion capture file format (skeleton + per-frame rotations). |
| **HMR2.0** | Human Mesh Recovery v2. Single-image body reconstruction model from 4D-Humans. |
| **WHAM** | World-grounded Human Avatar Motion. Video-to-body-motion model with global translation. |
| **Mixamo** | Adobe's animation library. 2000+ free humanoid animations. Requires specific bone naming. |
| **Draco** | Google's mesh compression. Level 6 typically reduces GLB size by 70-80%. |
| **HDRI** | High Dynamic Range Image. 360-degree environment map for realistic lighting. |
| **ARKit** | Apple's 52 facial blendshape standard. Used for face animation targets. |
| **LOD** | Level of Detail. Multiple mesh resolutions for performance scaling. |
