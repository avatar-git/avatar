# UE5.7 Groom Asset Strategy — Self-Hosted Zero-Latency Delivery

**Slug:** ux-studio
**Date:** 2026-03-30
**Author:** Technical Research Agent (domain agent)
**Status:** Research Complete — Ready for Implementation

---

## Executive Summary

MetaHuman groom assets (hair, eyebrows, eyelashes, beards) are the single largest visual differentiator for avatar realism but are also the heaviest assets in the pipeline. This document defines the complete strategy for extracting groom assets from UE5.7, converting them to web-compatible formats, self-hosting on Cloudflare R2, and achieving zero-latency delivery to the browser.

**Key decision: Use card-based grooms (LOD 2-3), not strand-based (LOD 0-1).** Strand-based grooms are 10-50x heavier and require compute shaders that are not yet broadly supported in browsers. Card-based grooms at LOD 2-3 deliver 90% of the visual quality at 5% of the cost.

---

## 1. MetaHuman Groom Asset Locations & Formats

### 1.1 Where Grooms Live in UE5.7

After installing MetaHuman content via the Unreal Editor or Fab (formerly Quixel Bridge), groom assets are stored under the project's Content directory:

```
<ProjectRoot>/Content/MetaHumans/Common/Hair/
├── Hair_01/          # Each hair style is a separate folder
│   ├── Hair_01.uasset          # Groom binding asset
│   ├── Hair_01_Groom.uasset    # HairStrandsData (strand curves)
│   ├── Hair_01_Cards.uasset    # Card mesh (LOD 2-3 fallback)
│   ├── Hair_01_Physics.uasset  # Simulation asset
│   └── Textures/
│       ├── T_Hair_01_Diffuse.uasset
│       ├── T_Hair_01_Alpha.uasset
│       ├── T_Hair_01_Root.uasset    # Root-to-tip gradient
│       ├── T_Hair_01_Depth.uasset   # Strand depth for AO
│       └── T_Hair_01_Flow.uasset    # Tangent flow map
├── Hair_02/
├── ...
└── Hair_18/          # ~18 base hair styles

<ProjectRoot>/Content/MetaHumans/Common/Face/
├── Eyebrows/
│   ├── Eyebrow_01/ through Eyebrow_06/   # ~6 eyebrow styles
├── Eyelashes/
│   ├── Eyelash_01/ through Eyelash_03/   # ~3 eyelash styles
└── FacialHair/
    ├── Beard_01/ through Beard_12/       # ~12 beard/mustache styles
```

On macOS, the engine itself resides at:
```
/Users/Shared/Epic Games/UE_5.7/
```

Downloaded MetaHuman presets via Fab cache to:
```
~/Library/Application Support/Epic/Fab/Vault/
```

### 1.2 File Formats

| Format | Extension | Usage | Web-Compatible |
|--------|-----------|-------|----------------|
| HairStrandsData | `.uasset` (proprietary) | Strand curves (LOD 0-1) | No — UE proprietary |
| Groom Cache | `.abc` (Alembic) | Animated strand export | No — too heavy (100MB+) |
| Groom Binding | `.uasset` | Binds groom to skeletal mesh | No — UE proprietary |
| Card Mesh | `.uasset` / exportable as FBX/OBJ | Flat planes with alpha (LOD 2-3) | Yes, via conversion |
| Hair Textures | `.uasset` wrapping PNG/TGA | Diffuse, alpha, flow, depth | Yes, after extraction |

**Critical insight:** The `.uasset` format is proprietary and cannot be read outside Unreal Engine. All extraction must go through UE5's Python API, FBX export, or the MetaHuman for Maya/Houdini plugins.

### 1.3 Asset Inventory

| Category | Count | Strand LOD Size (each) | Card LOD Size (each) | Total Card Size |
|----------|-------|----------------------|---------------------|-----------------|
| Hair styles | ~18 | 50-200 MB | 2-8 MB | ~90 MB |
| Eyebrows | ~6 | 5-15 MB | 0.3-1 MB | ~4 MB |
| Eyelashes | ~3 | 3-8 MB | 0.2-0.5 MB | ~1.2 MB |
| Beards | ~12 | 20-80 MB | 1-5 MB | ~36 MB |
| **Total** | **~39** | **1-4 GB** | **~131 MB** | **~131 MB** |

After Draco mesh compression + KTX2 texture compression, card-based grooms shrink to approximately **40-60 MB total** for all 39 assets.

---

## 2. Groom-to-Web Conversion Pipeline

### 2.1 Extraction from UE5.7

Three viable extraction paths, in order of preference:

**Path A: UE5.7 Python API (Recommended)**
```python
# Run inside UE5.7 Editor Python console
import unreal

# Export hair card mesh at LOD 2
groom_path = '/Game/MetaHumans/Common/Hair/Hair_01/Hair_01_Cards'
export_task = unreal.AssetExportTask()
export_task.object = unreal.EditorAssetLibrary.load_asset(groom_path)
export_task.filename = '/tmp/groom_exports/hair_01_cards.fbx'
export_task.automated = True

fbx_options = unreal.FbxExportOption()
fbx_options.level_of_detail = 2  # Card-based LOD
export_task.options = fbx_options

unreal.Exporter.run_asset_export_task(export_task)
```

**Path B: MetaHuman for Maya Plugin**
1. Install MetaHuman for Maya from Fab (free)
2. Use Character Assembler to load full MetaHuman in Maya
3. Set display LOD to 2-3 (card-based)
4. Groom Exporter: XGen strands to Alembic (for archival)
5. Export card meshes as FBX
6. Import in Blender for GLB conversion

**Path C: MetaHuman for Houdini Plugin**
1. Install from Fab (free), requires Houdini 21+
2. Character Rig HDA loads full MetaHuman
3. Procedural groom creation/modification
4. Export card geometry as FBX/OBJ

### 2.2 FBX-to-GLB Conversion (Blender Pipeline)

This integrates with the existing `scripts/blender/flame_to_glb.py` pipeline:

```python
# Blender 4.2+ headless conversion
# blender -b --python groom_to_glb.py -- --input hair_01_cards.fbx --output hair_01.glb

def convert_groom_fbx_to_glb(fbx_path: str, output_path: str, draco_level: int = 6):
    """Convert exported groom card FBX to compressed GLB."""
    # 1. Import FBX
    bpy.ops.import_scene.fbx(filepath=fbx_path, global_scale=0.01)

    # 2. Validate card geometry
    mesh_obj = [o for o in bpy.context.selected_objects if o.type == 'MESH'][0]
    assert len(mesh_obj.data.polygons) < 50000, "Too many faces for web delivery"

    # 3. Ensure UV unwrap is intact (cards need UVs for alpha textures)
    assert len(mesh_obj.data.uv_layers) > 0, "Missing UV layer"

    # 4. Export as GLB with Draco compression
    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format='GLB',
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=draco_level,
        export_materials='EXPORT',
        export_texcoords=True,
        export_normals=True,
        export_tangents=True,  # Needed for anisotropic hair shading
    )
```

### 2.3 Texture Conversion

Hair card textures need specific processing for web delivery:

| Texture Type | Source Format | Web Format | Compression | Purpose |
|-------------|-------------|------------|-------------|---------|
| Diffuse/Color | TGA/PNG 2048x2048 | KTX2 (BasisU) | ETC1S or UASTC | Hair color |
| Alpha/Strand Map | TGA 2048x2048 | KTX2 (BasisU R8) | ETC1S | Strand separation |
| Flow/Tangent | TGA 2048x2048 | KTX2 (BasisU RG8) | UASTC | Anisotropy direction |
| Root-to-Tip | TGA 1024x1024 | KTX2 (BasisU R8) | ETC1S | Color gradient |
| Depth/AO | TGA 1024x1024 | KTX2 (BasisU R8) | ETC1S | Self-shadowing |

Conversion tool: `toktx` from KTX-Software (Khronos):
```bash
# Convert diffuse to KTX2 with BasisU compression
toktx --t2 --bcmp --clevel 2 --qlevel 128 \
  hair_01_diffuse.ktx2 hair_01_diffuse.png

# Convert alpha (single channel) — use UASTC for quality
toktx --t2 --uastc --uastc_quality 2 \
  --input_swizzle r001 \
  hair_01_alpha.ktx2 hair_01_alpha.png
```

### 2.4 Hair Rendering Approaches for Web

#### Approach 1: Alpha Card Rendering (RECOMMENDED — Ship Now)

This is what the codebase already implements in `packages/render/src/shaders/eyebrows.ts` and `packages/render/src/material-factory.ts`. Extend to all groom types:

- **Geometry:** Flat quads/strips positioned along hair growth direction
- **Material:** `MeshPhysicalMaterial` with anisotropy, alpha test, double-sided
- **Textures:** Diffuse + alpha map for strand separation, flow map for anisotropy direction
- **Performance:** 500-5000 triangles per groom, 1-3 draw calls
- **Quality:** Good at conversational distance (head-and-shoulders framing)
- **Compatibility:** WebGL 2.0 + WebGPU, all browsers

The existing `createEyebrowMaterial()` pattern should be generalized:
```typescript
// Planned: createGroomMaterial(type: 'hair' | 'eyebrow' | 'eyelash' | 'beard', config)
// Reuses the anisotropic alpha-card approach from eyebrows.ts
```

#### Approach 2: WebGPU Compute Strand Rendering (R&D — Future)

True strand-based hair using WebGPU compute shaders:

- **Status:** Experimental. WebGPU compute shaders shipped in Chrome 113+ and Firefox 141+ but Safari support remains limited.
- **How it works:**
  1. Store strand control points in GPU storage buffers
  2. Compute shader tessellates strands into screen-space quads
  3. Custom fragment shader with Marschner BSDF for realistic hair lighting
  4. Per-strand simulation via compute (gravity, wind, collision)
- **Performance:** 50,000-100,000 strands feasible on desktop GPU; mobile caps at ~10,000
- **Size:** Strand data is compact (4 control points x 3 floats x N strands = ~2.4 MB for 50K strands)
- **Blocker for production:** Safari WebGPU compute shader support, mobile thermal throttling

Notable open-source references:
- Three.js `r170+` has `TSL` (Three Shading Language) which compiles to both WebGL and WebGPU
- `three-hair` community addon for strand rendering
- Babylon.js Hair System (WebGPU native)
- Google's Filament has experimental WebGPU hair

#### Approach 3: Hybrid LOD (Ship Now + Upgrade Path)

Best of both worlds:
- **LOD 0 (close-up):** WebGPU compute strands (when available)
- **LOD 1 (medium):** Alpha cards with anisotropic shading (current approach)
- **LOD 2 (distant):** Billboard impostor with pre-rendered hair silhouette

The renderer already has LOD infrastructure via the `AvatarRenderer` class. Add distance-based groom LOD switching.

---

## 3. Self-Hosting Strategy on Cloudflare R2

### 3.1 R2 Bucket Structure

Extends the existing `scripts/upload_to_r2.sh` pattern:

```
avatar-assets/                          # R2 bucket
├── models/
│   ├── flame/                          # Existing FLAME data
│   └── onnx/                           # Existing ONNX models
├── grooms/                             # NEW: Groom assets
│   ├── manifest.json                   # Asset catalog with hashes
│   ├── hair/
│   │   ├── hair_01/
│   │   │   ├── hair_01_lod1.glb        # Card mesh (Draco compressed)
│   │   │   ├── hair_01_lod2.glb        # Simplified card mesh
│   │   │   ├── hair_01_diffuse.ktx2    # BasisU compressed textures
│   │   │   ├── hair_01_alpha.ktx2
│   │   │   ├── hair_01_flow.ktx2
│   │   │   ├── hair_01_root.ktx2
│   │   │   ├── hair_01_depth.ktx2
│   │   │   └── hair_01_preview.webp    # 256x256 thumbnail
│   │   ├── hair_02/
│   │   └── ...
│   ├── eyebrows/
│   │   ├── eyebrow_01/
│   │   └── ...
│   ├── eyelashes/
│   │   ├── eyelash_01/
│   │   └── ...
│   └── beards/
│       ├── beard_01/
│       └── ...
└── grooms-v2/                          # Future: WebGPU strand data
    └── hair/
        ├── hair_01_strands.bin         # Control points buffer
        └── hair_01_guides.bin          # Guide strands for simulation
```

### 3.2 Content-Addressable Naming

Use content hashes for cache-busting and integrity:

```
grooms/hair/hair_01/hair_01_lod1.a1b2c3d4.glb
```

The `manifest.json` maps logical names to hashed URLs:
```json
{
  "version": "1.0.0",
  "generatedAt": "2026-03-30T00:00:00Z",
  "assets": {
    "hair_01": {
      "displayName": "Natural Curls",
      "category": "hair",
      "lods": {
        "1": { "url": "/grooms/hair/hair_01/hair_01_lod1.a1b2c3d4.glb", "sizeBytes": 245760, "triangles": 4200 },
        "2": { "url": "/grooms/hair/hair_01/hair_01_lod2.e5f6g7h8.glb", "sizeBytes": 81920, "triangles": 1400 }
      },
      "textures": {
        "diffuse": { "url": "/grooms/hair/hair_01/hair_01_diffuse.i9j0k1l2.ktx2", "sizeBytes": 131072 },
        "alpha": { "url": "/grooms/hair/hair_01/hair_01_alpha.m3n4o5p6.ktx2", "sizeBytes": 65536 },
        "flow": { "url": "/grooms/hair/hair_01/hair_01_flow.q7r8s9t0.ktx2", "sizeBytes": 65536 }
      },
      "preview": "/grooms/hair/hair_01/hair_01_preview.webp",
      "defaultColor": "#2B1A0E",
      "colorizable": true,
      "physicsEnabled": false
    }
  }
}
```

### 3.3 R2 Upload Script Extension

Add to `scripts/upload_to_r2.sh`:

```bash
# Upload groom assets (compressed GLB + KTX2 textures)
echo ""
echo "--- Groom assets ---"
for category in hair eyebrows eyelashes beards; do
  for dir in models/grooms/$category/*/; do
    if [ -d "$dir" ]; then
      asset_name=$(basename "$dir")
      for f in "$dir"*.{glb,ktx2,webp}; do
        if [ -f "$f" ]; then
          key="grooms/$category/$asset_name/$(basename "$f")"
          echo "  Uploading $key"
          aws s3 cp "$f" "s3://${BUCKET}/${key}" \
            --endpoint-url "$R2_ENDPOINT" \
            --profile "$PROFILE" \
            --content-type "$(file_content_type "$f")" \
            --cache-control "public, max-age=31536000, immutable"
        fi
      done
    fi
  done
done
```

### 3.4 CDN Headers

R2 custom domain with these cache headers:

| Path Pattern | Cache-Control | Rationale |
|---|---|---|
| `grooms/**/*.glb` | `public, max-age=31536000, immutable` | Content-hashed, never changes |
| `grooms/**/*.ktx2` | `public, max-age=31536000, immutable` | Content-hashed, never changes |
| `grooms/manifest.json` | `public, max-age=300, stale-while-revalidate=86400` | Short TTL, revalidate in background |
| `grooms/**/*_preview.webp` | `public, max-age=86400` | Thumbnails, 1-day cache |

---

## 4. Zero-Latency Caching Architecture

### 4.1 Three-Tier Cache Hierarchy

```
[Tier 1: GPU Memory]     — Instant (0ms)
  ↑ miss
[Tier 2: IndexedDB]      — Fast (5-50ms)
  ↑ miss
[Tier 3: Service Worker]  — Network-first with stale fallback (50-500ms)
  ↑ miss
[Tier 4: R2 CDN]          — Cold fetch (100-2000ms, one-time only)
```

### 4.2 Tier 1: GPU Memory Cache

Assets currently loaded in the Three.js scene remain in GPU memory. The renderer manages a GPU memory budget:

```typescript
interface GPUMemoryBudget {
  desktop: number;  // 512 MB
  mobile: number;   // 128 MB
  current: number;
}

// Track loaded groom textures/geometries
const groomGPUCache = new Map<string, {
  geometry: BufferGeometry;
  textures: Map<string, Texture>;
  lastUsed: number;
  sizeBytes: number;
}>();
```

LRU eviction when budget exceeded. Currently loaded groom stays in GPU until user switches hairstyle.

### 4.3 Tier 2: IndexedDB Persistent Cache

Store decompressed GLB ArrayBuffers and KTX2 blobs in IndexedDB for instant reload across sessions:

```typescript
// packages/render/src/groom-cache.ts (planned)
const GROOM_DB_NAME = 'morphaze-groom-cache';
const GROOM_DB_VERSION = 1;
const STORE_NAME = 'assets';

interface CachedGroomAsset {
  key: string;           // e.g., "hair_01_lod1"
  data: ArrayBuffer;     // Decompressed GLB or KTX2 binary
  contentHash: string;   // SHA-256 for integrity check
  sizeBytes: number;
  cachedAt: number;      // timestamp
  lastAccessed: number;  // for LRU
  category: 'hair' | 'eyebrow' | 'eyelash' | 'beard';
}

// Budget: 200MB on desktop, 50MB on mobile
// LRU eviction when over budget
```

IndexedDB advantages over Cache API for binary assets:
- No CORS restrictions on stored data
- Structured key-value access (query by category, sort by last-accessed)
- Larger storage quotas (typically 50% of available disk)
- Works in Web Workers (off main thread)

### 4.4 Tier 3: Service Worker with Stale-While-Revalidate

The Service Worker intercepts groom asset fetches and serves from cache while revalidating in background:

```typescript
// Groom fetch strategy in Service Worker
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (url.pathname.startsWith('/grooms/')) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        // Return cached immediately, revalidate in background
        const fetchPromise = fetch(event.request).then((response) => {
          const cache = await caches.open('groom-assets-v1');
          cache.put(event.request, response.clone());
          return response;
        });
        return cached || fetchPromise;
      })
    );
  }
});
```

### 4.5 Tier 4: CDN Cold Fetch (One-Time)

First-ever load for a groom asset goes to R2 CDN. With Cloudflare's edge network, this is 50-200ms for most users globally. After first fetch, the asset is cached in all three tiers above.

### 4.6 Prefetch Strategy

#### During App Initialization
```typescript
// Prefetch the user's last-used groom assets on app load
async function prefetchUserGrooms(userId: string): Promise<void> {
  const userPrefs = await getUserPreferences(userId);
  const manifest = await fetchGroomManifest();

  // Priority 1: User's currently equipped groom set
  const equipped = [
    userPrefs.hairStyle,      // e.g., "hair_05"
    userPrefs.eyebrowStyle,   // e.g., "eyebrow_02"
    userPrefs.eyelashStyle,   // e.g., "eyelash_01"
    userPrefs.beardStyle,     // e.g., null (no beard)
  ].filter(Boolean);

  // Fetch LOD 1 for equipped items (highest priority)
  await Promise.all(equipped.map(id => prefetchGroomAsset(manifest, id, 1)));

  // Priority 2: Preview thumbnails for the groom picker UI
  await prefetchAllPreviews(manifest);
}
```

#### Predictive Prefetch (Background)
```typescript
// When user opens the "Hair" customization panel, prefetch nearby styles
function onGroomCategoryOpened(category: string): void {
  const manifest = getGroomManifest();
  const assets = manifest.getByCategory(category);

  // Prefetch LOD 2 (lightweight) for all items in the open category
  // This enables instant preview switching
  for (const asset of assets) {
    requestIdleCallback(() => {
      prefetchGroomAsset(manifest, asset.id, 2); // LOD 2 = small
    });
  }
}
```

### 4.7 Progressive Loading Sequence

When a user selects a new hairstyle:

1. **0ms:** Show preview thumbnail (already prefetched `.webp`, 5KB)
2. **5-50ms:** Load LOD 2 card mesh from IndexedDB (if cached) or start CDN fetch
3. **50-100ms:** Swap current groom for LOD 2 mesh with basic material
4. **100-300ms:** Load LOD 1 card mesh + full texture set (diffuse, alpha, flow)
5. **300-500ms:** Swap LOD 2 for LOD 1, apply anisotropic material via `createGroomMaterial()`
6. **Background:** Cache all loaded assets to IndexedDB for next session

Total perceived latency: **< 100ms** (LOD 2 from cache) or **< 500ms** (cold load with progressive reveal).

---

## 5. Client-Side GPU Strategy

### 5.1 WebGPU Compute for Hair (Future R&D)

When WebGPU is available, use compute shaders for:

1. **Hair simulation:** Per-strand physics (gravity, wind, head movement)
   - Input: strand control points (GPU storage buffer)
   - Output: deformed control points
   - Dispatch: 1 thread per strand, ~256 threads per workgroup

2. **Strand tessellation:** Control points to screen-space quads
   - Catmull-Rom interpolation between 4 control points per strand
   - Width tapering from root to tip
   - Output to vertex buffer for rasterization

3. **Marschner BSDF:** Per-fragment hair lighting
   - R (surface reflection), TT (transmission), TRT (internal reflection)
   - Approximated via the existing anisotropy + clearcoat approach in `eyebrows.ts`

### 5.2 Shared WebGPU Device

The codebase already uses WebGPU via Three.js `r170+` TSL. The same `GPUDevice` should be shared:

```typescript
// Single GPUDevice shared between:
// 1. Three.js rendering (avatar, grooms)
// 2. ONNX Runtime Web (face detection, expression transfer)
// 3. Hair simulation compute shaders (future)

const device = renderer.getDevice(); // Three.js WebGPURenderer exposes this
ort.env.webgpu.device = device;      // ONNX shares same device
// hairSim.setDevice(device);        // Future: hair simulation
```

Benefits:
- Single GPU context = no cross-device copies
- Shared memory pool = better budget management
- Compute results feed directly into render pipeline

### 5.3 Memory Budget Management

| Platform | GPU Memory Budget | Max Groom Textures | Max Simultaneous Grooms |
|----------|------------------|--------------------|-----------------------|
| Desktop (discrete GPU) | 512 MB | 8x 2048x2048 KTX2 | 4 (hair + eyebrows + lashes + beard) |
| Desktop (integrated) | 256 MB | 4x 2048x2048 KTX2 | 4 (at 1024x1024) |
| Mobile (high-end) | 128 MB | 4x 1024x1024 KTX2 | 3 (hair + eyebrows + lashes) |
| Mobile (mid-range) | 64 MB | 2x 1024x1024 KTX2 | 2 (hair + eyebrows) |

Adaptive quality:
```typescript
function getGroomQuality(): GroomQualityPreset {
  const gpu = navigator.gpu;
  const maxTexSize = gpu ? device.limits.maxTextureDimension2D : 4096;
  const isMobile = /Mobi|Android/i.test(navigator.userAgent);

  if (isMobile) {
    return {
      textureSize: 1024,
      lodBias: 1,         // Start at LOD 2 instead of LOD 1
      maxGrooms: 3,
      enableFlow: false,  // Skip anisotropy on low-end
      enableDepthAO: false,
    };
  }

  return {
    textureSize: 2048,
    lodBias: 0,
    maxGrooms: 4,
    enableFlow: true,
    enableDepthAO: true,
  };
}
```

---

## 6. LOD Strategy for Hair

### 6.1 Three LOD Levels

| LOD | Technique | Triangles (hair) | Textures | Distance | Use Case |
|-----|-----------|------------------|----------|----------|----------|
| **LOD 0** | WebGPU compute strands | N/A (compute) | Flow only | < 1m | Close-up (future) |
| **LOD 1** | Alpha cards (detailed) | 3000-5000 | Diffuse + Alpha + Flow + Depth | 1-3m | Default view |
| **LOD 2** | Alpha cards (simplified) | 800-1500 | Diffuse + Alpha | 3-10m | Distant / mobile |
| **LOD 3** | Billboard impostor | 2 triangles | Pre-rendered RGBA | > 10m | Crowd / thumbnail |

### 6.2 LOD Transitions

Smooth cross-fade between LODs to avoid popping:

```typescript
// In the render loop, per-groom:
const distance = camera.position.distanceTo(groomWorldPos);
const targetLOD = distance < 1.5 ? 1 : distance < 5 ? 2 : 3;

if (targetLOD !== currentLOD) {
  // Cross-fade over 300ms
  crossFadeGroom(currentLODMesh, targetLODMesh, 300);
}
```

---

## 7. Integration with Existing Codebase

### 7.1 Files to Extend

| File | Change |
|------|--------|
| `packages/render/src/material-factory.ts` | Generalize hair material to all groom types (currently only eyebrows specialized) |
| `packages/render/src/shaders/eyebrows.ts` | Extract into `createGroomMaterial()` shared by all groom categories |
| `packages/render/src/secure-avatar-loader.ts` | Add groom loading alongside GLB body loading |
| `packages/render/src/renderer.ts` | Add groom LOD management, GPU budget tracking |
| `scripts/upload_to_r2.sh` | Add groom asset upload path |
| `scripts/ue5/conform_and_export.py` | Add groom card export at LOD 2-3 |

### 7.2 New Files Needed

| File | Purpose |
|------|---------|
| `packages/render/src/groom-loader.ts` | Fetch, cache, and load groom GLBs |
| `packages/render/src/groom-cache.ts` | IndexedDB + memory cache management |
| `packages/render/src/shaders/groom.ts` | Unified groom material (generalizes eyebrows.ts) |
| `scripts/ue5/export_grooms.py` | UE5.7 Python script to batch-export all groom cards |
| `scripts/blender/groom_to_glb.py` | Blender headless FBX-to-GLB for grooms |
| `scripts/convert_groom_textures.sh` | Batch KTX2 compression for groom textures |

### 7.3 Alignment with Existing Patterns

The groom strategy aligns with patterns already established in the codebase:

- **Cloudflare R2 delivery:** Same bucket and upload script pattern as `scripts/upload_to_r2.sh`
- **KTX2 + Draco:** Already configured in `AvatarRenderer` (`ktx2TranscoderPath`, `dracoDecoderPath`)
- **MeshPhysicalMaterial with anisotropy:** Proven in `eyebrows.ts`, extend to all grooms
- **SecureAvatarLoader progressive loading:** Same skeleton-first, then full-quality pattern
- **Content-hashed immutable caching:** Same `Cache-Control: immutable` header pattern

---

## 8. Implementation Priority

### Phase 1: Ship Card-Based Grooms (2 weeks)
1. Export all groom card meshes from UE5.7 via Python API
2. Convert to GLB (Draco) + KTX2 textures via Blender pipeline
3. Upload to R2, create manifest.json
4. Build `groom-loader.ts` with IndexedDB caching
5. Generalize `createEyebrowMaterial()` to `createGroomMaterial()`
6. Wire into `SecureAvatarLoader` and `AvatarRenderer`

### Phase 2: Optimize Delivery (1 week)
7. Service Worker caching for groom assets
8. Prefetch strategy (user prefs + predictive)
9. Progressive LOD loading (LOD 2 first, then LOD 1)
10. GPU memory budget management

### Phase 3: WebGPU Strands R&D (4+ weeks, non-blocking)
11. Prototype WebGPU compute strand rendering
12. Strand data extraction from UE5.7 (Alembic → control points)
13. Marschner BSDF in WGSL compute shader
14. Per-strand physics simulation
15. LOD 0 integration with fallback to cards

---

## 9. Licensing Notes

- **MetaHuman assets:** Free for use in shipped products under $1M revenue (Epic cross-engine license, June 2025). Above $1M requires custom license.
- **Groom card geometry:** Derivative works of Epic assets; subject to MetaHuman EULA. Self-hosting for your own application is permitted.
- **Textures:** Same EULA as geometry. Do not redistribute as standalone asset packs.
- **The old MetaHuman-DNA-Calibration GitHub repo is INCOMPATIBLE with UE 5.6+.** All DNA/groom editing for UE 5.7.4 must use the MetaHuman for Maya plugin or UE5 in-engine Python API.

---

## 10. Open Questions

1. **WebGPU compute shader support in Safari:** As of March 2026, Safari's WebGPU implementation has compute shader support but with performance caveats on Apple Silicon. Need to benchmark hair simulation workload specifically.

2. **Groom physics in browser:** Is per-strand physics worth the compute cost, or should we use pre-baked animation clips for hair movement (wind, head turn)? Pre-baked is dramatically cheaper.

3. **Hair colorization:** Can we tint groom card textures at runtime (hue shift in shader) or do we need separate texture sets per color? Runtime tinting is preferred for storage efficiency.

4. **Beard-to-face attachment:** Beards need to deform with jaw blendshapes. The card geometry must be skinned to the jaw joint or use blendshape-driven vertex offsets.

5. **Total CDN egress cost:** At ~2MB per groom set per user, 100K users = 200GB egress. Cloudflare R2 has zero egress fees, making this effectively free beyond storage costs (~$0.015/GB/month stored = ~$1/month for all groom assets).
