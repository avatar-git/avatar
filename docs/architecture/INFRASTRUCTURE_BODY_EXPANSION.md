# Infrastructure Requirements: Body System Expansion

**Date:** 2026-03-30
**Author:** Infrastructure Agent (automated investigation)
**Status:** Investigation complete — ready for implementation planning

---

## 1. R2 Storage Architecture

### 1.1 Current State

**Bucket:** `avatar-studio-assets` (single bucket, S3-compatible via `@aws-sdk/client-s3`)
**Endpoint:** `https://85cdf893d59c8aec887b692d10f046ee.r2.cloudflarestorage.com`
**Client:** `packages/server/src/lib/r2.ts` — singleton S3Client with lazy init

**Naming Convention (Tenant-Scoped):**
```
{orgId}/{projectId}/{userId}/{assetType}/{assetId}
```

**Current Path Prefixes (from `apps/web/src/app/api/avatar/asset-url/route.ts`):**
| Prefix | Content | Auth |
|--------|---------|------|
| `avatars/{userId}/` | Per-user avatar GLBs + textures | User-scoped (enforced) |
| `metahuman/` | MetaHuman template GLBs | Authenticated |
| `models/flame/` | FLAME binary data (v_template.bin, faces.bin, etc.) | Public (CC-BY-4.0) |
| `models/onnx/` | ONNX model weights | Authenticated |
| `assets/garments/` | Clothing GLBs | Authenticated |
| `assets/hair/` | Hair GLBs | Authenticated |
| `assets/textures/` | HDR, LUT, etc. | Authenticated |

**Public Proxy:** `apps/web/src/app/api/flame/[...path]/route.ts` serves FLAME + ONNX files publicly with 1-year cache headers. Allowlisted filenames only (22 FLAME files, 8 ONNX files).

**Upload Script:** `scripts/upload_to_r2.sh` uses AWS CLI with `--cache-control "public, max-age=31536000, immutable"` for model files.

### 1.2 New R2 Bucket Layout for Body Expansion

All new assets use the existing `avatar-studio-assets` bucket. No new buckets needed.

```
avatar-studio-assets/
  # ─── SHARED ASSETS (CDN-cached, immutable, no auth needed) ───
  shared/
    animations/
      manifest.json                          # Index: {id, name, category, duration, loopable, fileSize}
      idle/
        breathing_idle.glb                   # ~0.5-1.5 MB each (Draco compressed)
        looking_around.glb
        weight_shift.glb
        ...
      walk/
        casual_walk.glb
        confident_walk.glb
        ...
      run/
        jogging.glb
        sprinting.glb
        ...
      dance/
        hip_hop.glb
        salsa.glb
        ...
      gesture/
        wave.glb
        thumbs_up.glb
        talking.glb
        ...
      sport/
        basketball_dribble.glb
        golf_swing.glb
        ...
      emote/
        clap.glb
        laugh.glb
        ...
    scenes/
      hdri/
        manifest.json                        # Index: {id, name, category, resolution, fileSize}
        studio_softbox.hdr                   # ~5-10 MB each (2K)
        outdoor_field.hdr
        urban_night.hdr
        sunset_beach.hdr
        ...
      thumbnails/
        studio_softbox.webp                  # 256x256 preview thumbnails
        outdoor_field.webp
        ...
    body-presets/
      manifest.json                          # Index: {id, name, gender, category, smplxBetas}
      athletic_male.glb                      # ~2-5 MB each (Draco)
      average_female.glb
      ...
    props/
      manifest.json
      chair_modern.glb
      desk_office.glb
      ...

  # ─── ML MODELS (CDN-cached, immutable) ───
  models/
    flame/                                   # (existing)
      v_template.bin
      faces.bin
      ...
    onnx/                                    # (existing)
      tddfa_mb1.onnx
      ...
    smplx/                                   # NEW
      smplx_forward_fp16.onnx               # ~150 MB
      slider_to_beta.onnx                    # ~5 MB
    body/                                    # NEW — body reconstruction models
      hmr2_vitH.onnx                        # ~500 MB (if local inference needed)
      body_measurement_regressor.onnx        # ~50 MB

  # ─── TENANT ASSETS (auth required, scoped) ───
  {orgId}/{projectId}/{userId}/
    avatars/{avatarId}/
      head.glb                               # (existing)
      body.glb                               # NEW — body-only mesh
      full.glb                               # NEW — merged head+body
      texture_body.png                       # NEW — body skin texture
    motion/{sessionId}/
      source_video.mp4                       # Upload (auto-deleted after processing)
      output.bvh                             # Motion capture result
      output.glb                             # Retargeted animation
    scenes/{sceneId}/
      background.exr                         # AI-generated scene
      depth.png                              # Depth map
    packages/{jobId}/
      ...                                    # (existing export packages)
```

### 1.3 Changes Needed to R2 Client

**`apps/web/src/app/api/avatar/asset-url/route.ts`** — Add new allowed prefixes:
```typescript
const ALLOWED_PREFIXES = [
  // ... existing ...
  "shared/animations/",   // NEW — Mixamo animation GLBs
  "shared/scenes/",       // NEW — HDRI environments
  "shared/body-presets/", // NEW — Body preset GLBs
  "shared/props/",        // NEW — Scene props
  "models/smplx/",        // NEW — SMPL-X ONNX models
  "models/body/",         // NEW — Body reconstruction models
];
```

**`apps/web/src/app/api/flame/[...path]/route.ts`** — Extend or create a new public proxy route for shared assets (animations, HDRIs). Alternative: enable R2 public bucket access via Cloudflare dashboard and serve `shared/` prefix directly through Cloudflare CDN with a custom domain (e.g., `cdn.morphaze.com`).

**Recommended approach:** Enable Cloudflare R2 public access for the `shared/` prefix only, bound to `cdn.morphaze.com`. This avoids proxying large files through Next.js serverless functions and leverages Cloudflare's edge cache natively.

**`packages/server/src/lib/r2.ts`** — No changes needed. The `buildR2Key` function already supports arbitrary path segments. For shared assets, bypass tenant scoping:
```typescript
// Shared asset key (no tenant scope)
const animKey = `shared/animations/idle/breathing_idle.glb`;
```

### 1.4 Storage Cost Estimates (10K Users)

| Category | Size | Notes |
|----------|------|-------|
| Shared animations (2000 clips) | ~2.5 GB | One-time upload, CDN-cached |
| Shared HDRI scenes (25) | ~250 MB | 2K resolution, one-time |
| Shared body presets (20) | ~80 MB | One-time |
| Shared props (100) | ~500 MB | One-time |
| ML models (all) | ~3 GB | One-time |
| **Shared subtotal** | **~6.3 GB** | |
| Tenant: Free tier (5K users x 50 MB) | ~250 GB | Head + preset body |
| Tenant: Pro tier (4K users x 200 MB) | ~800 GB | Photo body + scenes |
| Tenant: Enterprise (1K users x 1 GB) | ~1 TB | Motion capture + AI scenes |
| **Tenant subtotal** | **~2 TB** | |
| **Total Year 1** | **~2.1 TB** | |

**R2 Pricing (Cloudflare, as of 2026):**
| Resource | Rate | Year 1 Estimate |
|----------|------|-----------------|
| Storage | $0.015/GB/month | 2,100 GB x $0.015 = **$31.50/month** |
| Class A ops (writes) | $4.50/million | ~500K writes/month = **$2.25/month** |
| Class B ops (reads) | $0.36/million | ~10M reads/month = **$3.60/month** |
| Egress | **Free** (Cloudflare) | $0 |
| **Total** | | **~$37/month** |

R2's free egress is the key advantage. At 10K users, bandwidth for animation/HDRI delivery would cost $500+/month on S3.

### 1.5 CDN Strategy

1. **Custom domain:** Bind `cdn.morphaze.com` to R2 bucket public access.
2. **Cache rules:**
   - `shared/animations/*`: `Cache-Control: public, max-age=31536000, immutable` (1 year)
   - `shared/scenes/hdri/*`: `Cache-Control: public, max-age=31536000, immutable`
   - `shared/*/manifest.json`: `Cache-Control: public, max-age=3600` (1 hour — allows updates)
   - `models/*`: `Cache-Control: public, max-age=31536000, immutable`
   - Tenant assets: Presigned URLs only (no public cache)
3. **Versioning:** Embed version hash in filenames for shared assets (e.g., `breathing_idle.v2.glb`) rather than relying on cache busting.
4. **Lazy loading:** Animations load on-demand when user clicks in AnimationPicker. Preload only the first idle animation.

---

## 2. HuggingFace Space Architecture

### 2.1 Current State

**Existing Space:** `prodya-avatar-avatar-restyle`
- URL: `https://prodya-avatar-avatar-restyle.hf.space/api/predict`
- Models: ReStyle GAN inversion + GFPGAN face restoration
- SDK: Gradio
- Code: `scripts/hf_space/app.py` (v2.0.0, production-hardened)
- Features: Input validation, queue (max 10), concurrency limit (2), OOM handling, GPU memory cleanup

**Server Client:** `packages/server/src/lib/hf-space-client.ts`
- Functions: `restyleViaSpace()`, `gfpganViaSpace()`, `checkSpaceHealth()`, `callSpaceWithRetry()`
- Retry logic: 2 retries with exponential backoff
- Timeout: 30s per request
- Fallback: Primary URL -> fallback URL on failure

**ML-Core Integration:** `packages/ml-core/src/preprocessing/restyle-adapter.ts`
- `ReStyleAdapter` class with FormData-based API call
- W+ latent parsing (18 x 512 = 9216 floats)
- Style extraction and interpolation utilities

**Environment Variables:**
```
HF_TOKEN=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
RESTYLE_ENDPOINT_URL=https://prodya-avatar-avatar-restyle.hf.space/api/predict
GFPGAN_ENDPOINT_URL=https://prodya-avatar-avatar-restyle.hf.space/api/predict
HF_FALLBACK_ENDPOINT_URL=https://prodya-avatar-avatar-restyle.hf.space/api/predict
```

### 2.2 New HF Spaces Needed

#### Space 1: Body Reconstruction (Priority: P0 for Phase 3)

**Purpose:** Single photo -> SMPL-X body parameters (shape betas + pose)

**Recommended Model: HMR2.0 (4D-Humans)**
- Input: Single RGB image
- Output: SMPL-X betas (10 dims), pose (55 joints x 3 rotation), camera
- Model size: ~500 MB (ViT-H backbone)
- License: Apache 2.0 (commercial-friendly)

**Alternative: SMPLer-X**
- More expressive (SMPL-X with hands/face)
- Larger model (~800 MB)
- Same output format

**Space Configuration:**
```yaml
# morphaze-body-recon/README.md (HF Space metadata)
title: Morphaze Body Reconstruction
sdk: gradio
sdk_version: 4.x
app_file: app.py
hardware: a10g-small    # A10G 24GB VRAM — required for ViT-H
python_version: "3.10"
models:
  - 4D-Humans/HMR2.0
```

**GPU Requirement:** A10G (24GB VRAM). T4 (16GB) is insufficient for HMR2.0 ViT-H backbone.

**Estimated Cost:**
- HF Spaces A10G: $1.05/hour
- Inference time per image: ~3-5 seconds
- Idle scale-to-zero: Yes (wakes in ~30s)
- At 100 reconstructions/day, ~8 minutes active = **$0.14/day** (with scale-to-zero)
- At 1000 reconstructions/day: **$1.40/day**

#### Space 2: Motion Capture (Priority: P1 for Phase 4)

**Purpose:** Video -> body motion sequence (SMPL-X pose per frame)

**Recommended Model: WHAM (World-grounded Human Animation and Motion)**
- Input: Video (MP4, 10-60s)
- Output: Per-frame SMPL-X poses + global translation (world-grounded)
- Model size: ~800 MB
- Advantage over MotionBERT: world-grounded output (absolute position, not camera-relative)

**Space Configuration:**
```yaml
title: Morphaze Motion Capture
sdk: gradio
hardware: a10g-small
python_version: "3.10"
```

**GPU Requirement:** A10G. Processing time scales with video length (~0.5s per frame at 30fps).

**Estimated Cost:**
- 30s video at 30fps = 900 frames, ~450s processing = ~8 min
- At $1.05/hr: **$0.14 per session**
- At 50 sessions/day: **$7/day**

#### Space 3: Scene Generation (Priority: P2 for Phase 4)

**Purpose:** Text prompt -> background image / HDRI environment

**Recommended Model: SDXL or Flux**
- Could use HF Inference API instead of dedicated Space (see section 2.4)

**GPU Requirement:** A10G minimum for SDXL, L4 preferred for Flux.

### 2.3 HF Space Client Architecture

Extend `packages/server/src/lib/hf-space-client.ts` with new functions:

```typescript
// New env vars needed:
// HF_BODY_RECON_SPACE_URL=https://prodya-morphaze-body-recon.hf.space/api/predict
// HF_MOTION_CAPTURE_SPACE_URL=https://prodya-morphaze-motion-capture.hf.space/api/predict

export async function bodyReconViaSpace(imageBase64: string): Promise<BodyReconResponse>;
export async function motionCaptureViaSpace(videoBase64: string): Promise<MotionCaptureResponse>;
```

Use the same retry/timeout/fallback pattern as existing `restyleViaSpace()`. Increase timeout for motion capture (120s vs 30s).

### 2.4 HF Inference API vs Dedicated Spaces

| Factor | Dedicated Space | Inference API |
|--------|----------------|---------------|
| **Cold start** | 30-90s (scale-to-zero) | <5s (shared infra) |
| **Customization** | Full control (preprocessing, postprocessing) | Limited to model input/output |
| **Cost at low volume** | Cheaper (scale-to-zero) | Pay-per-request ($0.01-0.10) |
| **Cost at high volume** | Cheaper (dedicated GPU) | More expensive |
| **Custom models** | Any model | Only HF-hosted models |
| **Latency** | Consistent once warm | Variable (shared) |

**Recommendation:**
- **Body reconstruction (HMR2.0):** Dedicated Space. Custom preprocessing needed (face detection, crop), and HMR2.0 needs specific postprocessing to extract SMPL-X params.
- **Motion capture (WHAM):** Dedicated Space. Video processing requires custom pipeline.
- **Scene generation (SDXL):** HF Inference API. Standard text-to-image, no custom processing needed. Use `huggingface.js` client.
- **Face preprocessing (ReStyle/GFPGAN):** Keep existing dedicated Space. Already production-hardened.

### 2.5 New Environment Variables

Add to `.env.example`:
```bash
# ─── HuggingFace Body Expansion ──────────────────────────────
HF_BODY_RECON_SPACE_URL=https://prodya-morphaze-body-recon.hf.space/api/predict
HF_BODY_RECON_FALLBACK_URL=
HF_MOTION_CAPTURE_SPACE_URL=https://prodya-morphaze-motion-capture.hf.space/api/predict
HF_INFERENCE_API_KEY=hf_...   # For Inference API calls (SDXL scene gen)

# ─── Feature Flags ───────────────────────────────────────────
NEXT_PUBLIC_ENABLE_BODY_PRESET=true
NEXT_PUBLIC_ENABLE_BODY_PHOTO=false
NEXT_PUBLIC_ENABLE_MOTION_CAPTURE=false
NEXT_PUBLIC_ENABLE_SCENE_AI=false
NEXT_PUBLIC_ENABLE_HDRI_SCENES=true
```

### 2.6 HF Space Cost Summary

| Space | Hardware | Monthly Cost (idle) | Monthly Cost (active) | Notes |
|-------|----------|--------------------|-----------------------|-------|
| ReStyle/GFPGAN (existing) | T4 | $0 (free tier) | ~$50 | Already deployed |
| Body Reconstruction | A10G | ~$5 (scale-to-zero) | ~$40-100 | 100-1000 recons/day |
| Motion Capture | A10G | ~$5 (scale-to-zero) | ~$50-200 | 10-50 sessions/day |
| Scene Gen (Inference API) | N/A | $0 | ~$30-100 | Pay-per-request |
| **Total** | | **~$10** | **~$170-450** | |

---

## 3. Mixamo Animation Library

### 3.1 Acquisition Plan

**Source:** Adobe Mixamo (mixamo.com)

**Licensing:**
- Mixamo animations are **free for commercial use** when downloaded via an Adobe account
- No attribution required
- Can be redistributed as part of a product (not standalone resale)
- Adobe's Mixamo FAQ confirms: "You can use both characters and animations for commercial purposes"

**Download Strategy:**

1. **Manual batch download (recommended for quality control):**
   - Create Adobe account (free)
   - Use Mixamo web interface to download animations in FBX format
   - Select "Without Skin" option (animation data only, ~100-500 KB each)
   - Organize by category during download

2. **Automated download (for scale):**
   - Use Mixamo's undocumented API (community tools exist, e.g., `mixamo-dl`)
   - Download all 2500+ animations as FBX
   - Risk: Adobe may rate-limit or block automated downloads

3. **Recommended phased approach:**
   - Phase 1: 50 curated animations (idle, walk, gesture) — manual download
   - Phase 2: 200 animations (expand categories) — manual + scripted
   - Phase 3: Full library (2000+) — automated with rate limiting

### 3.2 Conversion Pipeline

```
Mixamo FBX (download)
  -> Blender 4.2 Python script (retarget + optimize)
    -> GLB with Draco compression
      -> Upload to R2 shared/animations/{category}/
```

**Blender conversion script (`scripts/blender/convert_mixamo_animation.py`):**
1. Import FBX animation
2. Verify bone names match `mixamorig:*` convention (from `packages/server/src/export/mixamo-rig.ts`)
3. Retarget to our standard skeleton (65+ bones, matching `MIXAMO_BONE_NAMES`)
4. Optimize: remove duplicate keyframes, reduce to 30fps if source is 60fps
5. Export as GLB with Draco compression
6. Generate thumbnail (render frame 0 as 256x256 WebP)

**Existing foundation:** `packages/server/src/export/mixamo-rig.ts` already defines the Mixamo bone hierarchy and validation. The existing `MIXAMO_BONE_NAMES` and `MIXAMO_HIERARCHY` constants are the reference standard.

### 3.3 Animation Categories and Counts

| Category | Target Count | Examples | Priority |
|----------|-------------|----------|----------|
| Idle | 30 | Breathing, looking around, weight shift, phone check | P0 |
| Walk | 40 | Casual, confident, tired, drunk, sneaky, limp | P0 |
| Run | 20 | Jog, sprint, scared run | P1 |
| Dance | 100 | Hip hop, salsa, ballet, breakdance, robot | P1 |
| Gesture | 50 | Wave, thumbs up, clap, point, shrug | P0 |
| Talk | 30 | Talking, explaining, arguing, whispering | P0 |
| Sit | 25 | Chair sit, floor sit, lean | P1 |
| Sport | 50 | Basketball, golf, boxing, yoga | P2 |
| Emote | 40 | Laugh, cry, angry, scared, surprised | P1 |
| Action | 60 | Jump, climb, push, pull, carry | P2 |
| Combat | 50 | Punch, kick, block, dodge | P2 |
| Social | 30 | Handshake, hug, high five, bow | P1 |
| Profession | 50 | Typing, cooking, painting, driving | P2 |
| **Total Phase 1** | **~150** | Core idle/walk/gesture/talk | |
| **Total Phase 2** | **~500** | + dance/emote/social | |
| **Total Full** | **~2000+** | All categories | |

### 3.4 Storage Estimates

| Metric | Value |
|--------|-------|
| Average FBX size (without skin) | 200-500 KB |
| Average GLB size (Draco compressed) | 100-300 KB |
| Average GLB size (with mesh preview) | 500 KB - 1.5 MB |
| Phase 1 (150 animations) | ~150 MB |
| Phase 2 (500 animations) | ~500 MB |
| Full library (2000 animations) | ~2-3 GB |
| Manifest JSON | ~500 KB |
| Thumbnails (2000 x 20 KB) | ~40 MB |

**Delivery optimization:**
- Animations load on-demand (not bundled)
- First idle animation preloaded with avatar
- Browser caches via Service Worker (IndexedDB) after first load
- Cloudflare CDN edge cache ensures <50ms for repeat loads globally

### 3.5 Manifest Schema

```json
{
  "version": "1.0.0",
  "generatedAt": "2026-03-30T00:00:00Z",
  "animations": [
    {
      "id": "idle_breathe",
      "name": "Breathing Idle",
      "category": "idle",
      "duration": 4.0,
      "fps": 30,
      "loopable": true,
      "boneCount": 65,
      "fileSize": 245760,
      "glbPath": "shared/animations/idle/breathing_idle.glb",
      "thumbnailPath": "shared/animations/thumbnails/breathing_idle.webp",
      "tags": ["idle", "calm", "default"],
      "tier": "free"
    }
  ]
}
```

---

## 4. HDRI Environment Library

### 4.1 Current State

`packages/editor-web/src/panels/SceneSelector.tsx` defines 6 scene presets — **all solid colors**, no HDRIs loaded. The `ScenePreset` interface has `hdriUrl?: string` ready for HDRI integration.

### 4.2 HDRI Sources

| Source | License | Quality | Count Available | Notes |
|--------|---------|---------|----------------|-------|
| **Poly Haven** (polyhaven.com) | CC0 (public domain) | Excellent | 600+ HDRIs | Primary source. No attribution needed. |
| **HDRI Haven** (merged into Poly Haven) | CC0 | Good | (subset of Poly Haven) | Legacy name |
| **Ambientcg.com** | CC0 | Good | 100+ HDRIs | Alternative source |
| **iHDRI** (ihdri.com) | Mixed (check per asset) | Varies | 200+ | Some free, some paid |
| **Custom capture** | Owned | Perfect for brand | N/A | 360 camera for brand-specific environments |

**Recommendation:** Use Poly Haven exclusively for the initial library. CC0 license means zero legal risk.

### 4.3 Curated HDRI Selection (25 Scenes)

| ID | Name | Category | Source | Resolution |
|----|------|----------|--------|------------|
| `studio_softbox` | Studio Softbox | Studio | Poly Haven | 2K |
| `studio_small` | Small Studio | Studio | Poly Haven | 2K |
| `studio_dark_room` | Dark Room | Studio | Poly Haven | 2K |
| `photo_studio` | Photo Studio Loft | Studio | Poly Haven | 2K |
| `outdoor_field` | Green Field | Outdoor | Poly Haven | 2K |
| `outdoor_forest` | Forest Path | Outdoor | Poly Haven | 2K |
| `outdoor_park` | City Park | Outdoor | Poly Haven | 2K |
| `outdoor_mountain` | Mountain View | Outdoor | Poly Haven | 2K |
| `sunset_beach` | Sunset Beach | Golden Hour | Poly Haven | 2K |
| `sunset_pier` | Sunset Pier | Golden Hour | Poly Haven | 2K |
| `sunrise_field` | Sunrise Field | Golden Hour | Poly Haven | 2K |
| `urban_street` | Urban Street | Urban | Poly Haven | 2K |
| `urban_night` | City Night | Urban | Poly Haven | 2K |
| `urban_alley` | Back Alley | Urban | Poly Haven | 2K |
| `urban_rooftop` | Rooftop | Urban | Poly Haven | 2K |
| `interior_living` | Living Room | Interior | Poly Haven | 2K |
| `interior_office` | Modern Office | Interior | Poly Haven | 2K |
| `interior_gallery` | Art Gallery | Interior | Poly Haven | 2K |
| `interior_warehouse` | Warehouse | Interior | Poly Haven | 2K |
| `sky_clear` | Clear Sky | Sky | Poly Haven | 2K |
| `sky_cloudy` | Overcast Sky | Sky | Poly Haven | 2K |
| `sky_dramatic` | Dramatic Clouds | Sky | Poly Haven | 2K |
| `snow_field` | Snow Field | Weather | Poly Haven | 2K |
| `neon_studio` | Neon Studio | Creative | Poly Haven | 2K |
| `abstract_gradient` | Abstract Gradient | Creative | Custom | 2K |

### 4.4 Resolution: 2K vs 4K

| Resolution | File Size (.hdr) | File Size (.exr) | GPU VRAM | Three.js Performance |
|------------|-----------------|-------------------|----------|---------------------|
| 1K (1024x512) | ~3 MB | ~2 MB | ~4 MB | Excellent |
| 2K (2048x1024) | ~10 MB | ~6 MB | ~16 MB | Good (recommended) |
| 4K (4096x2048) | ~40 MB | ~24 MB | ~64 MB | Heavy (mobile issues) |

**Recommendation:** Serve **2K resolution** as the default. This provides excellent IBL lighting quality for Three.js while keeping file sizes under 10 MB. Offer 4K as an opt-in for desktop users with the "Ultra" quality setting.

**Format:** Use `.hdr` (Radiance HDR) format. Three.js `RGBELoader` natively supports it. Alternatively, use `.exr` with `EXRLoader` for better compression, but `.hdr` has broader compatibility.

### 4.5 Integration with SceneSelector

The existing `SceneSelector` component needs these changes:

1. **Load HDRI manifest** from `cdn.morphaze.com/shared/scenes/hdri/manifest.json`
2. **Extend `DEFAULT_SCENES`** to include HDRI presets with actual `hdriUrl` values
3. **Add thumbnail previews** (256x256 WebP renders of each HDRI)
4. **Lazy-load HDRIs** — only download the .hdr file when user selects a scene
5. **Apply to Three.js scene:**
   ```typescript
   // In AvatarScene.tsx
   const rgbeLoader = new RGBELoader();
   const texture = await rgbeLoader.loadAsync(scene.hdriUrl);
   texture.mapping = THREE.EquirectangularReflectionMapping;
   threeScene.environment = texture;  // IBL lighting
   threeScene.background = texture;   // Visible backdrop
   ```

### 4.6 HDRI Storage Estimates

| Item | Size |
|------|------|
| 25 HDRIs at 2K (.hdr format) | ~250 MB |
| 25 thumbnails (256x256 WebP) | ~2 MB |
| Manifest JSON | ~10 KB |
| Optional 4K variants (25) | ~1 GB |
| **Total (2K only)** | **~250 MB** |
| **Total (2K + 4K)** | **~1.25 GB** |

---

## 5. Implementation Checklist

### Phase 1: Immediate (Week 1-2)

- [ ] Enable R2 public access for `shared/` prefix via Cloudflare dashboard
- [ ] Bind `cdn.morphaze.com` to R2 public bucket
- [ ] Download 10 curated Mixamo animations (idle, walk, gesture)
- [ ] Write `scripts/blender/convert_mixamo_animation.py` conversion script
- [ ] Convert and upload 10 animations to `shared/animations/`
- [ ] Create `shared/animations/manifest.json`
- [ ] Download 5 Poly Haven HDRIs (studio + outdoor)
- [ ] Upload to `shared/scenes/hdri/`
- [ ] Create `shared/scenes/hdri/manifest.json`
- [ ] Update `ALLOWED_PREFIXES` in asset-url route
- [ ] Populate `AnimationPicker` `glbUrl` fields with CDN URLs
- [ ] Add `.env.example` entries for new HF Space URLs

### Phase 2: Expand Library (Week 3-4)

- [ ] Download remaining 140 Phase 1 Mixamo animations
- [ ] Batch convert via Blender headless script
- [ ] Upload all 150 animations + thumbnails
- [ ] Download remaining 20 HDRIs from Poly Haven
- [ ] Generate HDRI thumbnails (render previews)
- [ ] Upload all 25 HDRIs + thumbnails
- [ ] Extend SceneSelector to load HDRI manifest
- [ ] Implement HDRI loading in AvatarScene.tsx

### Phase 3: Body Reconstruction Space (Week 5-8)

- [ ] Create `prodya-morphaze-body-recon` HF Space
- [ ] Deploy HMR2.0 with Gradio SDK on A10G
- [ ] Add input validation, queue, error handling (mirror restyle Space quality)
- [ ] Extend `hf-space-client.ts` with `bodyReconViaSpace()`
- [ ] Add body reconstruction feature flags
- [ ] Test scale-to-zero behavior and wake time

### Phase 4: Motion Capture Space (Week 9-12)

- [ ] Create `prodya-morphaze-motion-capture` HF Space
- [ ] Deploy WHAM on A10G
- [ ] Implement video upload -> R2 -> Space -> BVH pipeline
- [ ] Extend `hf-space-client.ts` with `motionCaptureViaSpace()`
- [ ] Increase timeout to 120s for motion capture calls

---

## 6. Monthly Cost Projection (10K Users)

| Service | Monthly Cost | Notes |
|---------|-------------|-------|
| R2 Storage (2.1 TB) | $32 | Grows ~100 GB/month |
| R2 Operations | $6 | Reads + writes |
| R2 Egress | $0 | Free with Cloudflare |
| HF Space: ReStyle (existing) | $0-50 | Free tier or T4 |
| HF Space: Body Recon (A10G) | $5-100 | Scale-to-zero, usage dependent |
| HF Space: Motion Capture (A10G) | $5-200 | Enterprise only |
| HF Inference API: Scene Gen | $30-100 | Pay-per-request |
| Cloudflare CDN | $0 | Included with R2 |
| **Total** | **$78-488/month** | |
| **Realistic estimate (moderate usage)** | **~$150/month** | |

---

## 7. Security Considerations

1. **Shared assets are read-only.** The `shared/` prefix should have no write access from the application. Upload only via CI/CD or admin scripts.
2. **Tenant isolation** is enforced at the API layer (`asset-url/route.ts` checks `user.id` against path).
3. **HF Space authentication:** Use `HF_TOKEN` for private Spaces. Body reconstruction Space should be private (processes user photos).
4. **Rate limiting:** Apply per-user rate limits on body reconstruction (expensive GPU inference). Enforce via billing tier entitlements.
5. **Input validation:** Mirror the `_validate_face_input()` pattern from `scripts/hf_space/app.py` for body photo validation (max dimensions, aspect ratio, blank detection).
6. **Motion capture video limits:** Cap video duration (60s free, 300s enterprise) and file size (100 MB max) to prevent abuse.
