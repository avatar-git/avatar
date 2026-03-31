# Morphaze Unreal Engine & MetaHuman Integration Architecture

> Deep technical specification for UE5 headless execution, MetaHuman conform, Live Link Face, and engine/platform interop.

---

## 1. CURRENT STATE

### What Exists
- Docker image: `nvidia/cuda:12.1-base-ubuntu22.04` + Blender 4.2.1 headless
- Entrypoint script: environment provisioning + `metahuman_automation_stack.py`
- GitHub Action: build + push to GHCR
- Prisma schema: `MetaHumanTemplate` model with shapeCentroid, clothingSlots, groomVariants
- Post-conform QA thresholds: eye drift ≤3.5mm, jaw drift ≤7mm, similarity ≥0.70
- Conform API: POST /v1/conform/submit, GET /v1/conform/:id, POST /v1/conform/:id/retry
- State machine: QUEUED → PROCESSING → VALIDATING → COMPLETED (or FAILED)

### What Is Missing (Everything Operational)
- No UE5 binary or project
- No MetaHuman plugin or conform automation
- No mesh import pipeline
- No topology transfer scripts
- No blendshape transfer
- No texture rebake
- No Live Link Face integration
- No job queue for conform requests
- No artifact extraction
- No crash recovery

---

## 2. TARGET ARCHITECTURE

### 2.1 UE5 Headless Conform Worker

```
┌─────────────────────────────────────────────────┐
│           UE5 CONFORM WORKER (Docker)            │
│                                                   │
│  ┌──────────────┐  ┌──────────────────────────┐ │
│  │ Job Manager   │  │ UE5 Runtime (Headless)    │ │
│  │ (Node.js)     │  │                           │ │
│  │               │  │ • MetaHuman Plugin        │ │
│  │ • Poll queue  │  │ • MetaHuman Identity      │ │
│  │ • Download    │──│ • Conform Commandlet      │ │
│  │   assets      │  │ • Asset cooking           │ │
│  │ • Launch UE5  │  │ • Export pipeline          │ │
│  │ • Monitor     │  │                           │ │
│  │ • Upload      │  │ GPU: NVIDIA A100/H100     │ │
│  │   results     │  │ VRAM: ≥24 GB              │ │
│  └──────────────┘  └──────────────────────────┘ │
│                                                   │
│  Base: nvidia/cuda:12.1 + UE 5.4 headless        │
│  Size: ~40 GB image (UE5 is large)               │
└─────────────────────────────────────────────────┘
```

### 2.2 What Should Run Inside UE5

These operations **must** happen inside Unreal Engine:

| Operation | Why UE5 Only |
|-----------|-------------|
| MetaHuman Identity conform | Proprietary Epic algorithm, no alternative |
| Topology transfer (FLAME → MH quad mesh) | MetaHuman-specific quad topology |
| Blendshape generation for MH rig | MetaHuman DNA-based morph targets |
| Groom (hair strand) fitting | Unreal Groom system |
| Control Rig export | UE5-specific animation rig |
| Live Link Face recording | UE5 Live Link plugin |
| Nanite mesh preparation | UE5 Nanite runtime |
| Lumen material setup | UE5 Lumen lighting |

### 2.3 What Should Run OUTSIDE UE5

These operations should happen in Blender or Node.js (faster, cheaper):

| Operation | Where | Why |
|-----------|-------|-----|
| FLAME mesh generation | Node.js (FLAME TypeScript) | Already implemented, fast |
| Texture projection | Node.js (barycentric rasterizer) | Already implemented |
| Basic skeleton rigging | Blender (Mixamo) | Cheaper than UE5, good enough for web |
| GLB assembly | Node.js (@gltf-transform) | Standard format, no engine needed |
| Draco compression | Node.js (draco3d) | Command-line tool |
| KTX2 transcoding | Node.js (basis_universal) | Command-line tool |
| AES encryption | Node.js (crypto) | Standard library |
| QA validation (hard rules) | Node.js | Deterministic, no GPU needed |
| Displacement map generation | Server ML (DECA detail) | ONNX inference |
| ArcFace comparison | Server ML | ONNX inference |

### 2.4 Pre-Conform Validation Gate

Before sending ANYTHING to UE5 (expensive operation), validate:

```
Pre-conform checks (Node.js, <100ms):
  1. Mesh integrity: no NaN/Inf, valid faces, watertight
  2. Vertex count: exactly 5023 (FLAME standard)
  3. UV coverage: ≥60% of UV space has projected texture
  4. Texture resolution: ≥1024×1024
  5. Identity embedding: valid 512-dim vector
  6. FLAME params: all within expected ranges
  7. Shape consistency: <0.6 std dev across views
  8. ArcFace similarity: ≥0.75 across views

  FAIL any check → reject before UE5 (save GPU cost)
```

---

## 3. CONFORM PIPELINE DETAIL

### Input Contract

```typescript
interface ConformInput {
  meshObj: string;           // R2 URL: FLAME mesh in OBJ format
  albedoPng: string;         // R2 URL: 2048×2048 face texture
  normalPng: string;         // R2 URL: normal map
  displacementExr: string;   // R2 URL: wrinkle/pore detail (256×256)
  identityJson: string;      // R2 URL: { arcface512, mica300, decaParams236 }
  metadataJson: string;      // R2 URL: { version, checksum, source_pipeline }
  templateId?: string;       // Override auto-selection
}
```

### Output Contract

```typescript
interface ConformOutput {
  conformedGlb: string;      // R2 URL: MetaHuman-rigged GLB
  conformedUasset?: string;  // R2 URL: .uasset for UE5 import
  dnaFile?: string;          // R2 URL: MetaHuman DNA for facial rig
  validation: {
    identitySimilarity: number;  // ArcFace pre vs post (target ≥0.70)
    landmarkDrift: {             // Per-region drift in mm
      forehead: number;
      eyes: number;              // Target ≤3.5mm
      nose: number;
      mouth: number;
      jaw: number;               // Target ≤7mm
    };
    meshFit: {
      selfIntersections: number;
      gaps: number;
      smoothnessScore: number;
    };
  };
  metadata: {
    templateUsed: string;
    processingTimeMs: number;
    ueVersion: string;
    metahumanPluginVersion: string;
  };
}
```

### Conform Stages (Inside UE5)

```
Stage 1: Mesh Import (10s)
  - Import OBJ into UE5 scene
  - Validate vertex count, UV layout
  - Apply imported textures

Stage 2: MetaHuman Identity (30s)
  - Create MHIdentity component
  - Set source mesh
  - Configure conform parameters

Stage 3: Topology Transfer (60s)
  - FLAME triangles → MetaHuman quads (~28K vertices)
  - Preserve identity-critical features
  - Maintain edge loops around eyes, mouth, nose

Stage 4: UV Reprojection (15s)
  - Remap face texture from FLAME UV to MetaHuman UV
  - Interpolate at boundary regions

Stage 5: Blendshape Transfer (45s)
  - Map FLAME expression PCA → MetaHuman morph targets
  - Generate full MetaHuman blendshape set
  - Validate range and symmetry

Stage 6: Skeleton Binding (20s)
  - Apply MetaHuman bone hierarchy
  - Transfer weight painting from template
  - Validate deformation quality

Stage 7: Texture Bake (30s)
  - Bake high-res albedo to MetaHuman UV (4K)
  - Bake normal map
  - Bake roughness/specular from PBR defaults
  - Apply displacement detail

Stage 8: Export (15s)
  - Export as GLB (for web)
  - Optionally export as .uasset (for UE5)
  - Optionally export MetaHuman DNA file

Total target: 1-5 minutes
```

---

## 4. UE5 EXECUTION MODEL

### Commandlet Pattern (Recommended)

```
UE5Editor-Cmd.exe <ProjectPath> -run=MorphazeConform \
  -InputDir=/tmp/job_xyz/input \
  -OutputDir=/tmp/job_xyz/output \
  -TemplateId=mh_template_03 \
  -RenderAPI=Vulkan \
  -NoDisplay \
  -Unattended \
  -NullRHI  (if no GPU rendering needed for conform)
```

**Why Commandlet over Python/HTTP:**
- Fastest startup (no editor GUI)
- Clean process lifecycle (crash = exit code)
- No persistent state between jobs
- Easy to timeout/kill

### Alternative: Python Script via Editor Scripting

```python
# conform_job.py — run via UE5 Python scripting
import unreal

def run_conform(input_dir, output_dir, template_id):
    # Load mesh
    mesh = unreal.StaticMesh.import_from_file(f"{input_dir}/mesh.obj")

    # Create MetaHuman Identity
    identity = unreal.MetaHumanIdentity()
    identity.set_source_mesh(mesh)
    identity.set_template(template_id)

    # Conform
    result = identity.conform()

    # Validate
    similarity = compute_similarity(result, input_dir)

    # Export
    unreal.EditorAssetLibrary.export_asset(result, f"{output_dir}/conformed.glb")
```

### Job Isolation

Each conform job MUST run in isolation:

```
- Separate UE5 process per job (no sharing)
- Separate working directory (/tmp/job_{id}/)
- Process killed after completion (no reuse)
- Timeout: 5 minutes hard kill (SIGKILL)
- OOM: detected via cgroup memory limit
- GPU memory: single job per GPU
```

---

## 5. LIVE LINK FACE ARCHITECTURE

### Connection Flow

```
iPhone (Live Link Face App)
        │
        │ UDP (Unreal Live Link protocol)
        │ ARKit 52 blendshapes @ 60fps
        │
        ▼
┌─────────────────────────┐
│ Live Link Relay Server   │
│ (Node.js on API server)  │
│                          │
│ • Receive UDP frames     │
│ • Convert to JSON        │
│ • Forward via WebSocket  │
│ • Buffer for recording   │
└──────┬──────────────────┘
       │
       ├──→ Browser Client (WebSocket)
       │      → ARKit 52 → FLAME expr
       │      → Update morphTargetInfluences
       │      → Real-time preview
       │
       └──→ UE5 Worker (Live Link Plugin)
              → Direct MetaHuman animation
              → Record as Animation Sequence
              → Export FBX/GLB with curves
```

### ARKit 52 → FLAME Mapping

Already implemented in `packages/flame/src/flame-blendshape.ts`:

```
ARKit "eyeBlinkLeft"    → FLAME expr[0] (eye closure)
ARKit "jawOpen"         → FLAME expr[26] (jaw rotation)
ARKit "mouthSmileLeft"  → FLAME expr[20] (lip corner pull)
... (52 total)
```

### ARKit 52 → MetaHuman Mapping

MetaHuman uses a superset of ARKit. Direct 1:1 mapping for all 52 blendshapes, plus additional MetaHuman-specific shapes driven by combination logic.

---

## 6. BLENDER + MIXAMO COEXISTENCE WITH METAHUMAN

### Decision Matrix

| Scenario | Path | Tool |
|----------|------|------|
| Free/Pro user, web only | Non-MetaHuman | Blender + Mixamo |
| Pro user, game engine export | MetaHuman-ready | Blender + Mixamo + enhanced skeleton |
| Enterprise, UE5 integration | MetaHuman conform | UE5 headless |
| Enterprise, animation | MetaHuman + Live Link | UE5 + iPhone |

### Blender Pipeline (Non-MetaHuman)

```
FLAME mesh (5023 verts)
    → Blender import (OBJ)
    → Subdivide/remesh for quality (optional)
    → Apply UV layout
    → Bake PBR textures
    → Rig with Mixamo auto-rigger
    → Apply idle animation
    → Export GLB with Draco compression
```

### MetaHuman Pipeline (Enterprise)

```
FLAME mesh (5023 verts)
    → Pre-conform validation (Node.js)
    → UE5 headless conform
    → MetaHuman topology (28K verts)
    → Full blendshape set
    → Groom hair system
    → Export GLB/uasset
    → Post-conform validation
```

### Interop Requirements

| Asset | Blender → UE5 | UE5 → Blender |
|-------|---------------|---------------|
| Mesh | FBX (with normals, UVs) | FBX (with topology) |
| Skeleton | FBX (Mixamo naming) | FBX (MetaHuman naming) |
| Animation | FBX (animation curves) | FBX (animation curves) |
| Materials | PBR values (not nodes) | PBR values |
| Textures | PNG/EXR (external) | PNG/EXR (external) |

**Naming Convention:**
- Blender/Mixamo: `mixamorig:Hips`, `mixamorig:Spine`
- MetaHuman: `root`, `pelvis`, `spine_01`
- Retarget map required for animation sharing

---

## 7. GPU SCHEDULING & RESOURCE MANAGEMENT

### UE5 Worker Sizing

| Resource | Requirement | Justification |
|----------|-------------|---------------|
| GPU | NVIDIA A100 40GB or H100 | UE5 shader compilation + MetaHuman conform |
| VRAM | ≥24 GB | MetaHuman scene + textures + blendshapes |
| CPU | ≥8 cores | Asset cooking parallelism |
| RAM | ≥32 GB | UE5 editor memory + asset buffers |
| Storage | ≥100 GB SSD | UE5 project + DDC cache |
| Network | ≥1 Gbps | Asset download/upload |

### DDC (Derived Data Cache) Strategy

```
Shared DDC:
  - NFS or S3-backed DDC shared across workers
  - Shader compilation cached (saves 5-10 min on first job)
  - MetaHuman template assets cached
  - Invalidated on UE5 version change

Per-Worker DDC:
  - Local SSD cache (~50 GB)
  - Warm-up on worker start
  - Falls back to shared DDC on miss
```

### Concurrency

```
Rule: ONE conform job per GPU at a time
  - UE5 locks entire GPU during conform
  - No GPU sharing between UE5 instances
  - Queue serializes jobs per GPU

Scale-out: Add more GPU workers for parallelism
  - 1 worker = 1 job at a time
  - 4 workers = 4 concurrent jobs
  - Queue distributes round-robin with priority
```

---

## 8. ERROR HANDLING & RECOVERY

| Failure | Detection | Recovery |
|---------|-----------|----------|
| UE5 crash | Non-zero exit code | Retry with same input (up to 3 times) |
| GPU OOM | CUDA error or cgroup kill | Retry on different worker or with lower settings |
| Timeout (>5min) | Process monitor SIGKILL | Retry with simplified template |
| Corrupt input mesh | Pre-conform validation | Reject before UE5 (fast, cheap) |
| Template mismatch | Post-conform drift check | Retry with different template |
| Texture rebake fail | Missing/corrupt output | Retry from Stage 7 only |
| Network failure (R2) | Upload timeout/error | Retry upload 3 times with backoff |
| License error | UE5 entitlement check | Alert ops team, pause queue |

---

## 9. UE5 VERSION STRATEGY

| Version | Status | Notes |
|---------|--------|-------|
| UE 5.4 | Primary target | Stable MetaHuman Identity, well-documented |
| UE 5.5 | Future upgrade | Improved conform quality, faster shaders |
| UE 5.6+ | Planning only | Track MetaHuman Animator improvements |

**Upgrade Path:**
1. Test conform output quality on new version (golden mesh comparison)
2. Update DDC (shader recompilation needed)
3. Update Docker image + commandlet
4. Run regression tests (same input → similar output)
5. Canary deploy: new version for 10% of jobs
6. Full rollout after 1 week of stability

---

## 10. LICENSING CONSIDERATIONS

| Component | License | Commercial Use |
|-----------|---------|---------------|
| UE5 Engine | Unreal EULA | Free for revenue <$1M, then 5% royalty |
| MetaHuman Plugin | Part of UE5 | Same as UE5 |
| MetaHuman Creator | Free | Free to use, Epic's terms apply |
| Live Link Face App | Free | Apple App Store, free |
| Conformed Assets | User owns output | Epic's MetaHuman EULA allows redistribution |
| FLAME Mesh (input) | CC-BY-4.0 | Commercial OK with attribution |

**Critical:** Verify that server-side headless UE5 execution for SaaS is permitted under Unreal EULA. This needs legal review — Epic may require a custom license for cloud/SaaS usage of UE5 headless.
