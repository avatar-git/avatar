# Canary Report: Full-Body Avatar System Expansion

**Date:** 2026-03-30
**Author:** Product Canary (automated reconnaissance) + Design Agent (UI screens)
**Scope:** Full-body avatar capture, Blender+Mixamo pipeline, scene system, infrastructure

---

## 0. Design Agent Deliverables (UI Screens)

**Status:** COMPLETE -- 5 high-fidelity TSX screen components delivered.

| # | Screen | File | Key Features |
|---|--------|------|-------------|
| 1 | Body Selection | `apps/web/src/components/body/BodySelectionScreen.tsx` | Two-path entry (Free presets / Premium capture), 20 preset grid with SVG silhouettes, BMI panel, camera capture with body-outline guide |
| 2 | Body Customization | `apps/web/src/components/body/BodyCustomizationPanel.tsx` | 10 proportion sliders (matches FaceSliders pattern), 5 quick presets, height slider, weight/BMI estimation |
| 3 | Scene Builder | `apps/web/src/components/scene/SceneBuilderScreen.tsx` | 3-tab (Environment/Props/Lighting), 14 HDRI environments, 12 draggable props, time-of-day slider, weather toggles, inline AI copilot |
| 4 | Animation Library | `apps/web/src/components/animation/AnimationLibraryScreen.tsx` | 7 category tabs, 21 clips with hover preview, blend mode (upper/lower body), Enterprise capture button |
| 5 | AI Scene Copilot | `apps/web/src/components/scene/AISceneCopilot.tsx` | Floating chat panel, scene preview cards with Apply button, generation progress bar, 6 suggested prompts |

**Integration changes:**
- `apps/web/src/components/editor/EditorLayout.tsx` -- imports and routes to BodyCustomizationPanel, SceneBuilderScreen, AnimationLibraryScreen
- `apps/web/src/components/editor/CategoryNav.tsx` -- added "Scene" category with globe icon

All components follow the existing design system: `#0A0E17` bg, `#6366F1` indigo, `#06B6D4` cyan, glassmorphic panels, Framer Motion spring physics, Manrope headings, Inter body text.

---

## 1. Existing Body Infrastructure (What We Already Have)

### 1.1 SMPL-X Inference (SERVER) -- SCAFFOLD ONLY

**File:** `packages/server/src/body/smplx-inference.ts`

- **Status:** Scaffold with heuristic linear mapping; NOT production inference.
- Has `BodySliderParams` interface: height (cm), weight (0-1), shoulders, hips, chest, waist, arms, legs -- all 8 sliders.
- `slidersToBetas()` maps sliders to 10-dim SMPL-X PCA betas via hand-tuned linear rules. Comments say "In production, this is an ONNX model (slider_to_beta.onnx)."
- `inferBody()` returns **placeholder** Float32Arrays (10,475 x 3 vertices, 55 x 3 joints). The ONNX session call is commented out.
- `mergeHeadAndBody()` has neck-stitch architecture (ICP alignment, blend zone) but implementation is concatenation placeholder.
- **Gap:** No ONNX model loaded, no actual SMPL-X forward pass, no body mesh output.

### 1.2 Body Sliders UI (EDITOR) -- FUNCTIONAL

**File:** `packages/editor-web/src/panels/BodySliders.tsx`

- 8 sliders matching `BodySliderParams`: Height, Build, Shoulders, Hips, Chest, Waist, Arm Length, Leg Length.
- `DEFAULT_BODY` preset: 170cm, 0.5 weight, all proportions at 0.
- Connected to `onBodyChange` callback. UI is production-ready.
- **Gap:** No connection to actual body mesh generation; sliders fire but nothing renders a body.

### 1.3 FLAME Model (FACE ONLY) -- PRODUCTION

**File:** `packages/flame/src/flame-model.ts`

- Full FLAME 2023 forward pass: 5,023 vertices, 9,976 faces, 5 joints.
- 100 shape PCA + 50 expression PCA + 6 pose dims.
- Linear Blend Skinning, pose-dependent correctives, sanitization.
- This is face-only. No body vertices. The comment "Separate head/face from FLAME (5,023 vertices)" in smplx-inference.ts shows the merge architecture is designed.

### 1.4 Renderer (FACE-FOCUSED) -- PRODUCTION

**File:** `packages/render/src/renderer.ts`

- Three.js WebGPU renderer with WebGL 2.0 fallback.
- Renders `Mesh` (not `SkinnedMesh` for body). Currently head-only geometry.
- HDR environment lighting, 3-point light setup, orbit controls.
- No body mesh rendering path.

### 1.5 Animation Controller -- BODY-READY

**File:** `packages/render/src/animation-controller.ts`

- `AvatarAnimationController` already separates **body layer** (Mixamo skeletal) from **face layer** (ARKit 52 morph targets).
- `playBody(clipName)` with crossfade works.
- `setFaceWeights()` for real-time blendshape control.
- Expects `AnimationMixer` + `AnimationClip[]` + `SkinnedMesh`.
- **This is the bridge.** Once we have a full-body SkinnedMesh loaded, this controller plays Mixamo animations immediately.

### 1.6 Animation Picker UI -- SCAFFOLD

**File:** `packages/editor-web/src/panels/AnimationPicker.tsx`

- Categories: idle, walk, dance, gesture, custom.
- 10 preset animations defined (Breathing Idle, Casual Walk, Hip Hop, Wave, etc.).
- All `glbUrl` fields are empty strings -- **no actual animation GLBs stored yet.**
- UI is complete, ready to populate with R2 URLs.

### 1.7 Scene Selector UI -- BASIC

**File:** `packages/editor-web/src/panels/SceneSelector.tsx`

- 6 presets: Studio Dark, Studio Light, Studio Blue, Warm Gradient, Cool Gradient, Transparent.
- **All solid colors.** No HDRI environments loaded (`hdriUrl` is null for all).
- Has `hdriUrl` field in `ScenePreset` interface -- ready for HDRI integration.
- Custom color picker included.
- **Gap:** No 3D scene props, no AI generation, no environment maps.

### 1.8 Blender Pipeline -- FACE-ONLY

**File:** `scripts/blender/flame_to_glb.py`

- Full 6-stage pipeline: Import FLAME OBJ -> Create 9-bone Mixamo skeleton -> Auto-skin -> PBR material -> Optimize -> Export GLB with Draco.
- Skeleton is Mixamo-compatible (Hips -> Spine chain -> Neck -> Head + Eye/Jaw).
- **Face-only.** Only 9 bones (head skeleton). No body bones (arms, legs, hands).

**File:** `scripts/blender/metahuman_automation_stack.py`

- Full MetaHuman pipeline: UE 5.7.4 import, Mixamo retarget, LLM scene assembly, GLB export.
- Blender 4.2+ addon. More comprehensive than flame_to_glb.py.
- Already has Mixamo retargeting logic. Could be extended for full-body.

### 1.9 Blender Pool -- PRODUCTION

**File:** `packages/server/src/workers/blender-pool.ts`

- Warm pool of persistent Blender 4.2+ instances (default 3).
- Communicates via stdin/stdout JSON.
- Timeout handling, auto-respawn, health checks.
- `executeJob(pythonCommand)` -- generic, can run any Blender Python.
- **Ready for full-body scripts.** Just add new Python scripts.

### 1.10 R2 Storage -- PRODUCTION

**File:** `packages/server/src/lib/r2.ts`

- Full S3-compatible client via `@aws-sdk/client-s3`.
- Tenant-scoped paths: `{orgId}/{projectId}/{userId}/{assetId}/`.
- Upload/download buffers, JSON, typed arrays. Presigned URLs.
- Bucket: `avatar-studio-assets`.
- **Ready for body meshes, animations, scene assets.** No code changes needed.

### 1.11 Prisma Schema -- NO BODY MODELS

**File:** `apps/web/prisma/schema.prisma`

- `Avatar` model has FLAME params (shape, expression, pose, camera, light, detail code).
- `Avatar.customization` JSON field includes a `body` sub-object with `type`, `gender`, `proportions` -- but this is just a JSON blob, not a proper model.
- No `BodyModel`, no `bodyMeshUrl`, no `smplxBetas` column.
- `AnimationClip` model exists with `clipType: "body" | "face" | "full"`, `source: "mixamo"`, `glbUrl`, `csvUrl` -- **animation storage is modeled.**
- No `Scene` model. No `MotionCaptureSession`. No `ChatConversation`.
- `BillingPlan.entitlements` JSON field can gate features -- flexible for tier gating.

### 1.12 HuggingFace Space -- FACE ONLY

**File:** `scripts/hf_space/app.py`

- ReStyle GAN inversion + GFPGAN face restoration.
- No body models. No SMPL-X. No PIFuHD. No motion capture.

### 1.13 Chat Generate API -- EXISTS

**File:** `packages/server/src/api/chat-generate.ts`

- POST `/v1/chat/generate` handles text+photo+video pipelines.
- Routes to Mistral for text-to-FLAME, identity fusion, package assembly.
- Could be extended for scene generation copilot.

---

## 2. ML Models Needed

### 2.1 Body Shape (Preset Mode - Option A)

| Model | Purpose | Where | Status |
|-------|---------|-------|--------|
| **SMPL-X Forward ONNX** | Slider params -> body mesh vertices | Server (ONNX Runtime) | **Scaffold exists, model missing** |
| **slider_to_beta.onnx** | Trained slider-to-PCA mapping | Server | **Not trained** |
| **FLAME-SMPLX Neck Merge** | Stitch face onto body | Server (Blender or ONNX) | **Scaffold exists** |

**Effort:** Medium. SMPL-X model weights are available from Max Planck (academic license -- need commercial license or train equivalent). The inference scaffold in `smplx-inference.ts` is ready.

### 2.2 Body Reconstruction (Premium - Option B)

| Model | Purpose | Size | Where |
|-------|---------|------|-------|
| **SMPL-X Regressor** (HMR2.0 / SMPLer-X) | Photo -> SMPL-X params | ~500MB | HF Space (GPU) |
| **PIFuHD** or **ICON** | Photo -> detailed 3D body mesh | ~1.2GB | HF Space (GPU A10G) |
| **Body measurement regressor** | SMPL-X params -> height/weight/BMI | ~50MB | Server (CPU) |

**Effort:** High. Needs a new HF Space with GPU. PIFuHD/ICON needs A10G or better. ICON is more robust for clothed humans. HMR2.0 (from 4D-Humans) is the current SOTA for single-image body.

### 2.3 Motion Capture (Enterprise - Option B Extended)

| Model | Purpose | Size | Where |
|-------|---------|------|-------|
| **MotionBERT** | Video -> body pose sequence | ~200MB | HF Space (GPU) |
| **WHAM** | Video -> world-grounded body motion | ~800MB | HF Space (GPU) |
| **SMPLify** | Refine pose estimates | ~100MB | Server |

**Effort:** High. WHAM produces world-grounded motion (not just relative pose). MotionBERT is lighter but camera-relative. Both need GPU inference.

### 2.4 Scene Generation (AI Copilot)

| Model | Purpose | Size | Where |
|-------|---------|------|-------|
| **SDXL / Flux** | Text -> scene background image | ~6GB | HF Space (GPU A10G) |
| **ControlNet (depth)** | Depth-conditioned scene generation | ~1.5GB | HF Space |
| **Depth estimation** (DepthAnythingV2) | Image -> depth for 3D scene | ~400MB | Browser or Server |
| **Skybox generation** (BlockadeLabs API or custom) | Text -> HDRI environment | External API | API call |

**Effort:** Medium-high. Could start with pre-made HDRI environments and scene prop libraries, then add AI generation as a premium feature.

### 2.5 Browser vs Server vs HF Space Split

| Location | Models | Rationale |
|----------|--------|-----------|
| **Browser** | MediaPipe body pose (basic), depth estimation | Low latency, privacy |
| **Server (CPU)** | SMPL-X forward pass (ONNX), measurement regression, Blender scripts | Sub-second, no GPU needed for forward pass |
| **Server (GPU)** | None currently -- offload to HF Space | Cost optimization |
| **HF Space (GPU)** | Body reconstruction (PIFuHD/ICON), motion capture (WHAM), scene gen (SDXL) | Heavy GPU workloads, pay per compute |

---

## 3. R2 Storage Needs

### 3.1 Current R2 Usage
- Face textures, GLB exports, identity packages, MetaHuman templates.
- Tenant-scoped: `{orgId}/{projectId}/{userId}/`.

### 3.2 New Storage Categories

| Category | Est. Size Per Item | Est. Total | Path Pattern |
|----------|-------------------|------------|--------------|
| **Body mesh GLBs** | 2-5 MB (Draco compressed) | ~50 MB per user | `{scope}/body/{avatarId}.glb` |
| **Full-body GLBs** (head+body merged) | 5-15 MB | ~100 MB per user | `{scope}/avatar/{avatarId}/full.glb` |
| **Mixamo animation library** | 0.5-2 MB per clip | **~2-4 GB total** (2000 clips) | `shared/animations/{category}/{clipId}.glb` |
| **HDRI environments** | 5-20 MB each (.hdr) | ~500 MB (25 scenes) | `shared/scenes/hdri/{sceneId}.hdr` |
| **Scene props** (3D objects) | 1-10 MB each | ~1 GB (100 props) | `shared/scenes/props/{propId}.glb` |
| **Scene backgrounds** (AI-generated) | 2-5 MB each (2K EXR) | Grows per user | `{scope}/scenes/{sceneId}.exr` |
| **Motion capture data** | 0.5-2 MB per session (BVH/JSON) | Grows per user | `{scope}/motion/{sessionId}.bvh` |
| **ML model weights** | 50MB-1.2GB per model | ~3 GB total | `models/{modelName}/{version}/` |
| **Preset body templates** | 2-5 MB each | ~100 MB (20 presets) | `shared/body-presets/{presetId}.glb` |

### 3.3 Shared vs Tenant Assets
- **Shared (CDN-cached, immutable):** Mixamo animations, HDRI environments, scene props, preset body templates, ML model weights.
- **Tenant-scoped:** User body meshes, custom scenes, motion captures, merged avatars.
- **Recommendation:** Create a `shared/` prefix in R2 with long cache TTLs. Serve via Cloudflare CDN.

### 3.4 Estimated Storage Growth
- Free tier: ~50 MB per user (preset body + basic scenes)
- Pro tier: ~200 MB per user (photo body + scene library)
- Enterprise: ~1 GB per user (motion captures + AI scenes)
- Shared assets: ~8 GB one-time
- **Year 1 estimate (10K users):** ~500 GB tenant + 8 GB shared = **~510 GB**

---

## 4. Blender Pipeline Needs

### 4.1 Existing Blender Scripts

| Script | Purpose | Status |
|--------|---------|--------|
| `flame_to_glb.py` | FLAME head -> 9-bone Mixamo GLB | Production |
| `metahuman_automation_stack.py` | Full MetaHuman pipeline (UE5 import, Mixamo retarget, LLM scene assembly) | Production |
| `groom_to_glb.py` | Hair groom -> GLB | Production |

### 4.2 New Blender Scripts Needed

| Script | Purpose | Priority |
|--------|---------|----------|
| **`body_to_glb.py`** | SMPL-X body mesh -> full Mixamo-rigged GLB (65+ bones: full skeleton with fingers) | P0 |
| **`merge_head_body.py`** | FLAME head + SMPL-X body -> merged mesh with proper neck seam, shared UV, blended weights | P0 |
| **`retarget_mixamo.py`** | Retarget arbitrary animation FBX to our avatar skeleton | P1 |
| **`bake_body_texture.py`** | Bake body skin texture from photo input (UV unwrap + projection) | P1 |
| **`lod_generator.py`** | Generate LOD levels (full, half, quarter) for body mesh | P1 |
| **`scene_assembler.py`** | Assemble 3D scene from props + HDRI + avatar positioning | P2 |
| **`cloth_drape.py`** | Drape clothing mesh onto body shape (adjust garment to body proportions) | P2 |

### 4.3 Skeleton Architecture

Current (head-only): 9 bones
```
Hips -> Spine -> Spine1 -> Spine2 -> Neck -> Head -> LeftEye, RightEye, Jaw
```

Required (full-body, Mixamo-compatible): 65+ bones
```
Hips
  -> Spine -> Spine1 -> Spine2 -> Neck -> Head (existing)
  -> LeftUpLeg -> LeftLeg -> LeftFoot -> LeftToeBase
  -> RightUpLeg -> RightLeg -> RightFoot -> RightToeBase
  -> LeftShoulder -> LeftArm -> LeftForeArm -> LeftHand -> 15 finger bones
  -> RightShoulder -> RightArm -> RightForeArm -> RightHand -> 15 finger bones
```

The `metahuman_automation_stack.py` already has Mixamo retargeting. The key work is generating the body mesh with proper skinning weights for this skeleton.

### 4.4 BlenderPool Scaling

Current pool: 3 warm instances. Full-body pipeline will be heavier:
- Head-only GLB: ~2-5 seconds
- Full-body GLB (mesh + rig + texture bake): ~10-20 seconds
- Full-body + LOD generation: ~30-60 seconds

**Recommendation:** Scale pool to 5-8 instances for Pro/Enterprise. Consider dedicated body pipeline workers.

---

## 5. SaaS Tier Implications

### 5.1 Feature Mapping

| Feature | Free | Pro ($29/mo) | Enterprise (custom) |
|---------|------|-------------|---------------------|
| **Face capture** | 1 photo, QUICK tier | 3+ photos, ULTRA tier | Video, SERVER tier |
| **Body: Preset** | 5 presets (height/weight only) | 20 presets (full sliders) | All presets |
| **Body: Photo capture** | -- | Single photo -> body shape | Multi-photo -> precise body |
| **Body: Measurements** | -- | Height + weight estimate | Full BMI + proportions |
| **Animations** | 3 idle poses | 50 Mixamo clips (idle/walk/gesture) | Full 2000+ Mixamo library |
| **Motion capture** | -- | -- | Video -> custom body animation |
| **Scenes: Presets** | 3 solid colors | 10 HDRI environments | 25+ HDRI + prop scenes |
| **Scenes: AI generated** | -- | -- | Chat copilot -> custom scenes |
| **Export: Body** | GLB (watermarked) | GLB/FBX (clean) | GLB/FBX/VRM + custom |
| **Export: Animation** | Idle only | Selected clip embedded | All clips + motion capture |

### 5.2 Entitlements (BillingPlan.entitlements JSON)

```json
{
  "free": {
    "bodyPresetAccess": true,
    "bodyPhotoCapture": false,
    "bodyVideoCapture": false,
    "animationLibrarySize": 3,
    "scenePresetAccess": true,
    "sceneHdriAccess": false,
    "sceneAiGeneration": false,
    "motionCapture": false,
    "maxBodyExportsPerMonth": 5
  },
  "pro": {
    "bodyPresetAccess": true,
    "bodyPhotoCapture": true,
    "bodyVideoCapture": false,
    "animationLibrarySize": 50,
    "scenePresetAccess": true,
    "sceneHdriAccess": true,
    "sceneAiGeneration": false,
    "motionCapture": false,
    "maxBodyExportsPerMonth": 50
  },
  "enterprise": {
    "bodyPresetAccess": true,
    "bodyPhotoCapture": true,
    "bodyVideoCapture": true,
    "animationLibrarySize": -1,
    "scenePresetAccess": true,
    "sceneHdriAccess": true,
    "sceneAiGeneration": true,
    "motionCapture": true,
    "maxBodyExportsPerMonth": -1
  }
}
```

---

## 6. Prisma Schema Changes Needed

### 6.1 New Models

```prisma
// BODY MODEL — on Avatar
// Add to Avatar model:
//   bodySource        BodySource    @default(PRESET)
//   bodyPresetId      String?       // Reference to preset body
//   smplxBetas        Json?         // Float32[10] SMPL-X shape PCA
//   bodyMeshUrl       String?       // R2 URL to body GLB
//   fullBodyGlbUrl    String?       // Merged head+body GLB
//   bodyMeasurements  Json?         // { heightCm, weightKg, bmi, shoulderWidthCm, ... }

// enum BodySource {
//   PRESET           // User selected from gallery
//   PHOTO_SINGLE     // Reconstructed from 1 photo
//   PHOTO_MULTI      // Reconstructed from 3+ photos
//   VIDEO            // Extracted from video
//   MANUAL           // Manually adjusted via sliders
// }

model BodyPreset {
  id              String    @id @default(cuid())
  name            String    // "Athletic Male", "Petite Female", etc.
  gender          Gender
  category        String    // "athletic", "average", "slim", "heavy", "tall", "short"
  smplxBetas      Json      // Float32[10] -- PCA coefficients
  heightCm        Float
  weightKg        Float
  glbUrl          String    // R2 URL to preview mesh
  thumbnailUrl    String?
  isActive        Boolean   @default(true)
  rank            Int       @default(0)
  createdAt       DateTime  @default(now())

  @@index([gender, category])
}

model Scene {
  id              String    @id @default(cuid())
  name            String
  type            SceneType // PRESET | HDRI | AI_GENERATED | CUSTOM

  // Assets
  hdriUrl         String?   // R2 URL to .hdr environment map
  backgroundUrl   String?   // R2 URL to 2D background image
  propsManifest   Json?     // Array of { propId, position, rotation, scale }
  thumbnailUrl    String?

  // For AI-generated scenes
  prompt          String?   // User's text prompt
  generationModel String?   // "sdxl" | "flux"

  // Ownership
  orgId           String?   // null = shared/platform scene
  userId          String?   // null = org-level or shared

  // Settings
  exposure        Float     @default(1.0)
  toneMapping     String    @default("aces")
  groundPlane     Boolean   @default(true)

  isActive        Boolean   @default(true)
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  @@index([type])
  @@index([orgId])
}

enum SceneType {
  SOLID_COLOR
  HDRI
  PRESET_3D
  AI_GENERATED
  CUSTOM
}

model MotionCaptureSession {
  id              String    @id @default(cuid())
  avatarId        String
  orgId           String
  userId          String

  // Input
  videoUrl        String?   // Source video on R2
  durationSeconds Float?
  fps             Float     @default(30)

  // ML pipeline
  pipelineModel   String    // "wham" | "motionbert" | "mediapipe"

  // Output
  bvhUrl          String?   // R2 URL to BVH motion data
  smplxPosesUrl   String?   // R2 URL to SMPL-X pose sequence
  animationGlbUrl String?   // R2 URL to retargeted GLB animation

  // Quality
  trackingQuality Float?    // 0-1 confidence
  frameCount      Int?

  status          String    @default("pending") // pending | processing | complete | failed
  errorMessage    String?

  createdAt       DateTime  @default(now())
  completedAt     DateTime?

  @@index([avatarId])
  @@index([orgId])
}

model ChatConversation {
  id              String    @id @default(cuid())
  orgId           String
  userId          String

  // Context
  avatarId        String?   // Active avatar being edited
  sceneId         String?   // Active scene being edited

  // Conversation
  messages        Json      // Array of { role, content, timestamp, toolCalls? }

  // LLM metadata
  model           String    @default("mistral-large")
  totalTokens     Int       @default(0)

  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  @@index([userId])
  @@index([orgId])
}
```

### 6.2 Avatar Model Changes

Add to existing `Avatar` model:
```prisma
  // Body data (new)
  bodySource          BodySource?  @default(PRESET)
  bodyPresetId        String?
  smplxBetas          Json?        // Float32[10]
  bodyMeshUrl         String?      // Body-only GLB on R2
  fullBodyGlbUrl      String?      // Merged head+body GLB on R2
  bodyMeasurements    Json?        // { heightCm, weightKg, bmi, ... }

  // Scene reference (new)
  activeSceneId       String?

  // Motion captures (new relation)
  motionCaptures      MotionCaptureSession[]
```

### 6.3 Migration Strategy

1. Add nullable columns first (zero downtime).
2. Backfill existing avatars with `bodySource: null` (face-only legacy).
3. Add BodyPreset seed data (20 preset bodies).
4. Add Scene seed data (6 solid colors from current SceneSelector + 10 HDRIs).

---

## 7. Implementation Priority / Phased Rollout

### Phase 1: Preset Body (4-6 weeks) -- FREE TIER

1. Export SMPL-X ONNX model (10 betas -> vertices).
2. Implement actual `inferBody()` with ONNX Runtime in `smplx-inference.ts`.
3. Write `body_to_glb.py` Blender script (full 65-bone Mixamo skeleton).
4. Write `merge_head_body.py` Blender script (neck stitch).
5. Create 20 BodyPreset entries (diverse body types).
6. Wire BodySliders.tsx -> server -> Blender -> R2 -> Three.js viewport.
7. Populate 10 Mixamo animation GLBs on R2 (idle, walk, basic gestures).
8. Prisma migration: add body columns to Avatar, create BodyPreset table.

### Phase 2: HDRI Scenes + Animation Library (2-3 weeks) -- PRO TIER

1. Source 25 HDRI environment maps (Poly Haven, free CC0).
2. Upload to R2 `shared/scenes/hdri/`.
3. Extend SceneSelector with HDRI loading in AvatarScene.tsx.
4. Download 50 Mixamo animations, convert to GLB, upload to R2.
5. Wire AnimationPicker glbUrls to actual R2 assets.
6. Prisma: create Scene table, seed preset scenes.

### Phase 3: Photo Body Capture (4-6 weeks) -- PRO TIER

1. Deploy body reconstruction HF Space (HMR2.0 or SMPLer-X, GPU A10G).
2. Add `/v1/body/reconstruct` API endpoint.
3. Photo -> SMPL-X params -> body mesh -> Blender -> GLB pipeline.
4. Body texture baking from photo (`bake_body_texture.py`).
5. Measurement extraction (height, weight, BMI from SMPL-X params).

### Phase 4: Motion Capture + AI Scenes (6-8 weeks) -- ENTERPRISE

1. Deploy WHAM on HF Space (video -> body motion).
2. Motion retargeting to avatar skeleton.
3. MotionCaptureSession pipeline.
4. Deploy SDXL/Flux scene generation on HF Space.
5. Chat copilot for scene creation (extend chat-generate.ts).
6. ChatConversation persistence.

---

## 8. Risk Assessment

| Risk | Severity | Mitigation |
|------|----------|------------|
| **SMPL-X licensing** | HIGH | Max Planck requires research agreement for SMPL-X model. Need commercial license or use SMPL (less expressive). Alternative: train own body PCA on public datasets. |
| **Body-head neck seam** | MEDIUM | The `mergeHeadAndBody` function is the hardest technical challenge. ICP alignment + normal blending at the seam. Test with diverse body/head combinations. |
| **Mixamo animation retargeting** | MEDIUM | Mixamo animations assume a standard T-pose. Different body proportions may cause foot sliding or interpenetration. Need IK correction pass. |
| **GPU costs for HF Space** | MEDIUM | A10G GPU on HF Spaces: ~$1.05/hr. Budget for 100 body reconstructions/day = ~$3-5/day. Motion capture sessions are more expensive (longer inference). |
| **Body texture quality** | MEDIUM | Photo-based body texture baking is hard (clothing occlusion, lighting variation). May need to use generic skin textures with face-only photo texture. |
| **R2 bandwidth for animations** | LOW | 2000 Mixamo clips at ~1MB each = 2GB. CDN caching + lazy loading keeps costs manageable. |
| **Blender pool scaling** | LOW | Full-body pipeline takes 10-20s vs 2-5s for head. May need queue prioritization or dedicated body workers. |

---

## 9. Quick Wins (Can Start Immediately)

1. **Upload 10 Mixamo animation GLBs to R2** and populate `AnimationPicker` URLs. Instant value: animated head-only avatars.
2. **Upload 5 HDRI environments to R2** and wire into `SceneSelector`. Instant value: professional backgrounds.
3. **Export SMPL-X ONNX model** and make `inferBody()` return real vertices. Even with placeholder rendering, validates the pipeline.
4. **Create BodyPreset seed data** -- 20 diverse body types as JSON betas. No ML needed, just hand-tuned PCA values.
5. **Write Prisma migration** for body columns + BodyPreset + Scene tables. Schema changes are non-breaking.

---

## 10. Competitive Landscape Reference

| Competitor | Body Capture | Animations | Scenes |
|-----------|-------------|-----------|--------|
| **Avaturn (hub.avaturn.me)** | Photo body + presets | Basic idle | Solid colors |
| **Ready Player Me** | Preset bodies only | Mixamo library | None (SDK consumers handle) |
| **Meshcapade (Body Labs/SMPL)** | Full SMPL-X scan | Research only | None |
| **MetaHuman** | Preset bodies + sculpt | Sequencer + Live Link | UE5 scenes |
| **Morphaze (target)** | Preset + photo + video body | Full Mixamo + motion capture | HDRI + AI scenes |

The expansion puts Morphaze ahead of Avaturn and Ready Player Me on body fidelity, and competitive with MetaHuman on animation while being web-native.
