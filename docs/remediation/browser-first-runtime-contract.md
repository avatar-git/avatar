# Browser-First Runtime Contract

> Truthful runtime ownership after remediation.
> Date: 2026-03-29

---

## Runtime Lanes

### Lane A — Browser-Native (DEFAULT)

**Runtime:** User's device (WebGPU/WASM)
**Tier:** `browser_native`
**Server GPU:** Not required
**Unreal:** Not required
**Entitlement:** None (free)

**What runs locally:**
- Camera capture + face detection (MediaPipe WASM)
- FLAME parameter estimation (DECA MobileNetV2 ONNX, WebGPU/WASM)
- FLAME mesh generation (TypeScript, Web Worker)
- Texture projection (center-crop, browser)
- ARKit 52 blendshape mapping (provisional linear mapping)
- OVR 15 viseme derivation (from ARKit weights)
- Idle animation (procedural breathing, blink, saccades)
- Three.js viewport rendering (WebGPU primary, WebGL fallback)
- GLB export (Three.js GLTFExporter, browser download)

**What loads from CDN (static, cached):**
- FLAME binary data (~11 MB, cached in IndexedDB after first load)
- ONNX model files (~34 MB for Tier A, cached via Cache API)

**What does NOT happen:**
- No server GPU inference
- No server-side mesh generation
- No server-side texture projection
- No Unreal Engine participation
- No job queue submission
- No billing event

**Honest quality assessment:**
- Likeness: ~75% (DECA MBV2 produces approximate shape, not identity-locked)
- Texture: center-crop projection (not UV-aware)
- Blendshapes: provisional ARKit mapping (directionally correct, not precision-calibrated)
- Export: valid GLB with mesh + texture + metadata (no morph target geometry)

---

### Lane B — Server-Enhanced (PREMIUM)

**Runtime:** Cloud GPU (API server)
**Tier:** `server_enhanced`
**Server GPU:** Required
**Unreal:** Not required
**Entitlement:** `apiAccess`

**What runs server-side:**
- MICA identity-to-shape (482 MB model, 300-dim metric shape)
- DECA ResNet50 coarse encoder (99 MB, 236-dim FLAME params)
- GFPGAN face restoration (336 MB, optional preprocessing)
- Multi-image identity fusion (8-step pipeline)
- Frontal-weighted texture projection
- Mistral QA review

**Quality improvement over browser-native:**
- Likeness: ≥85% (MICA identity-preserving shape)
- Texture: multi-view weighted projection
- Identity: ArcFace-verified consistency across views

**NOTE:** ArcFace and MICA use non-commercial model weights. Commercial license required before production deployment of this tier.

---

### Lane C — MetaHuman Conform (OPTIONAL PREMIUM)

**Runtime:** Unreal Engine 5.4 headless worker
**Tier:** `metahuman_conformed`
**Server GPU:** Required (A100+)
**Unreal:** Required
**Entitlement:** `metahumanConformOutput`

**What runs in Unreal:**
- Topology transfer (FLAME → MetaHuman quad mesh)
- Blendshape generation for full MetaHuman rig
- Texture rebake at MetaHuman UV resolution
- Skeleton binding + weight painting

**This lane is:**
- Entirely optional
- Explicitly invoked (never automatic)
- Disabled by default in `production_backend` deployment mode
- Only enabled in `production_with_unreal` mode
- Consumes browser-produced or server-enhanced artifacts as input
- Does not reach backward into the browser session

---

## Tier Behavior Matrix

| Property | browser_native | server_enhanced | metahuman_ready | metahuman_conformed |
|----------|---------------|-----------------|-----------------|---------------------|
| `requiresServerGPU` | false | true | true | true |
| `requiresUnreal` | false | false | false | true |
| `isBrowserComplete` | true | false | false | false |
| `runtimeOrigin` | browser | server | server | unreal |
| `countsAsAvatar` | true | true | true | true |
| `requiredEntitlement` | null | apiAccess | metahumanReadyOutput | metahumanConformOutput |
| Default tier? | YES | No | No | No |

---

## Deployment Mode → Tier Availability

| Deployment Mode | browser_native | server_enhanced | metahuman_ready | metahuman_conformed |
|-----------------|---------------|-----------------|-----------------|---------------------|
| `demo_hf_space` | YES | No | No | No |
| `dev_local` | YES | YES | YES | No |
| `server_gpu` | YES | YES | YES | No |
| `production_backend` | YES | YES | YES | No |
| `production_with_unreal` | YES | YES | YES | YES |

---

## Schema Truth

The `Avatar` Prisma model now includes:
- `runtimeOrigin: RuntimeOrigin` — `BROWSER`, `SERVER`, or `UNREAL`
- `status: AvatarStatus` — includes `BROWSER_COMPLETE` for browser-only generation

This is queryable, persistent, and preserved through all API flows.
