# MetaHuman Integration Path

## Principle

**MetaHuman is a rigged character runtime layer, NOT an identity generator.**

The server computes exact user likeness first (FLAME mesh + texture). MetaHuman receives this pre-computed identity and provides the production-quality rig (713 joints, 669 blendshapes, 8-level LOD).

## Pipeline Flow

```
Server Identity Package ──> Unreal MetaHuman Conform ──> Rigged Character ──> Live Link Face
    (FLAME mesh + tex)         (Mesh-to-MetaHuman)         (UE asset)         (animation)
```

## Server Output Format

The server produces a **MetaHuman Handoff Package**:

```
metahuman_package/{session_id}/
├── mesh.obj                        # FLAME topology (5023 verts, 9976 faces)
├── mesh.bin                        # Binary vertex positions (float32)
├── textures/
│   ├── albedo_1024.png             # Projected face albedo from photos
│   ├── normal_1024.png             # Normal map from DECA detail decoder
│   ├── displacement_256.exr        # Wrinkle/pore micro-displacement
│   └── specular_1024.png           # Estimated specular (optional)
├── params/
│   ├── shape_300.json              # MICA shape params (300 dims, float32)
│   ├── expression_50.json          # Expression params (neutral pose)
│   ├── pose_6.json                 # Head pose (3 rot + 3 cam)
│   ├── flame_full_236.json         # Complete DECA params
│   └── identity_embedding_512.json # ArcFace identity vector
├── landmarks/
│   ├── mediapipe_468.json          # MediaPipe 3D landmarks
│   ├── flame_68.json               # FLAME 68-point landmarks
│   └── correspondences.json        # Landmark-to-vertex mapping
├── quality/
│   ├── confidence.json             # Per-region confidence scores
│   ├── view_coverage.json          # Which angles were captured
│   └── reconstruction_report.json  # Full pipeline audit
└── metadata.json                   # Pipeline version, timing, model versions
```

## Unreal-Side Conform Process

### Prerequisites
- Unreal Engine 5.4+
- MetaHuman Plugin enabled
- MetaHuman Identity Plugin

### Conform Steps

1. **Import server package** into UE project
   - Load `mesh.obj` as Static Mesh
   - Apply `albedo_1024.png` as base color texture

2. **MetaHuman Identity: Mesh-to-MetaHuman**
   - Input: imported FLAME mesh
   - Process: MHI plugin conforms the user's FLAME shape to MetaHuman topology
   - Output: MetaHuman-compatible mesh with correct vertex correspondence

3. **Rig binding**
   - MetaHuman skeleton auto-binds (713 joints)
   - Expression blendshapes auto-mapped (669 shapes)
   - FLAME expression params → MetaHuman blendshape weights via mapping table

4. **Material setup**
   - Apply albedo, normal, displacement textures
   - MetaHuman shader for skin subsurface scattering
   - Eye shader with refraction

5. **LOD generation**
   - 8-level LOD from MetaHuman template
   - Nanite-compatible (UE5.4+)

### Output
- Complete UE asset: `/Content/Avatars/{session_id}/`
- Includes: SkeletalMesh + Skeleton + Materials + AnimBP
- Ready for real-time rendering or cinematics

## Live Link Face Integration

Live Link Face enters the pipeline AFTER MetaHuman conform is complete.

### What Live Link Face Does
- Captures facial performance via iPhone TrueDepth camera (ARKit)
- Produces 52 ARKit blendshape weights per frame at 60fps
- Maps to MetaHuman blendshapes via standard conversion

### What Live Link Face Does NOT Do
- Does NOT generate identity or likeness
- Does NOT create mesh geometry
- Does NOT compute FLAME parameters

### Integration Point
```
MetaHuman Character (conformed with user likeness)
    ↓
Live Link Face (ARKit 52 blendshapes at 60fps)
    ↓
MetaHuman Facial Animation (driven by Live Link)
    ↓
Rendered in Unreal viewport or stream
```

## Expression Mapping

| Source | Dims | Target | Mapping |
|--------|------|--------|---------|
| FLAME expression | 50 | MetaHuman blendshapes | 669 via learned mapping matrix |
| ARKit blendshapes | 52 | MetaHuman blendshapes | Direct standard conversion |
| Audio2Face output | 52 (ARKit) | MetaHuman blendshapes | Same ARKit→MH mapping |
| SMIRK expression | 55 (50+2+3) | FLAME expression | Direct (subset) |

The mapping table is generated once per MetaHuman template via `scripts/flame_to_metahuman_mapper.py` and stored at `r2://avatar-assets/metahuman/{template_id}/mapping.json`.

### Post-Conform Validation
| Check | Method | Threshold |
|-------|--------|-----------|
| Identity similarity | ArcFace on rendered pre/post conform | > 0.80 cosine |
| Landmark drift | 68-point FLAME landmark comparison | < 3mm mean |
| Regional mesh drift | Per-vertex displacement heatmap | Flag regions > 5mm |
| Material alignment | UV control point projection error | < 2px |
| Eye fit | Eyeball center + iris diameter check | < 1mm deviation |
| Lip closure | Lip seal distance at neutral | < 0.5mm gap |

### Mapping Lifecycle
- Mapping version: semver, stored with template
- Template compatibility: mapping valid only for its source template version
- Invalidation triggers: template re-export, MetaHuman plugin update, expression basis change
- Regeneration: automatic via `scripts/flame_to_metahuman_mapper.py` when template updates
- QA: visual regression suite renders 10 canonical expressions and compares to reference

### Explicit Fallback
If conform quality is below threshold (ArcFace similarity < 0.80 OR landmark drift > 5mm):
1. Package goes to NEEDS_MANUAL_REVIEW
2. Notification sent to developer (webhook `job.conform.needs_review`)
3. Options: re-run with adjusted parameters, try different MetaHuman template, or accept with quality warning

### Developer-Facing Service Modes

| API Endpoint | What It Does | Tier Required |
|-------------|-------------|---------------|
| `POST /v1/jobs/reconstruct` | Standard 3D avatar | Standard |
| `POST /v1/jobs/reconstruct?tier=metahuman_ready` | MetaHuman-ready package | Premium |
| `POST /v1/jobs/metahuman/conform` | Submit for MetaHuman conform | Premium |
| `GET /v1/jobs/{id}` | Job status with Mistral QA updates | All |
| `GET /v1/assets/{id}` | Download completed assets | All |

### Mistral AI in Conform Workflow

1. After reconstruction -> Mistral reviews package quality
2. If approved -> Mistral calls `submit_metahuman_conform` tool
3. After conform -> Mistral reviews likeness validation (ArcFace + landmarks)
4. If likeness confirmed -> Mistral calls `approve_asset` and triggers webhook
5. If drift high -> Mistral may retry with different template or escalate

### MetaHuman Conform as Platform Service

| Option | Description | Available |
|--------|-------------|-----------|
| Platform-managed conform | Platform runs Unreal worker, returns conformed asset | Premium/Enterprise |
| Developer self-conform | Developer downloads MetaHuman-ready package, runs own UE pipeline | All tiers |
| Enterprise custom templates | Developer provides custom MetaHuman templates | Enterprise |
