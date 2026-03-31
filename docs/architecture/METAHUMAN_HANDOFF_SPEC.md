# MetaHuman Handoff Specification

## Package Structure

```
metahuman_package/{session_id}/
├── mesh/
│   ├── face.obj                      # FLAME mesh (5023 verts, 9976 faces)
│   ├── face_vertices.bin             # Raw float32 positions (5023 × 3)
│   ├── face_normals.bin              # Per-vertex normals (5023 × 3)
│   └── face_uvs.bin                  # UV coordinates (5023 × 2)
├── textures/
│   ├── albedo_1024.png               # Projected face albedo (RGBA)
│   ├── normal_1024.png               # Normal map from detail decoder
│   ├── displacement_256.exr          # Wrinkle/pore micro-displacement
│   └── specular_1024.png             # Estimated specular (optional)
├── params/
│   ├── mica_shape_300.json           # MICA identity shape (float32[300])
│   ├── flame_params_236.json         # Full DECA params (float32[236])
│   ├── expression_50.json            # Neutral expression (float32[50])
│   ├── pose_6.json                   # Canonical pose (float32[6])
│   └── arcface_embedding_512.json    # Identity vector (float32[512])
├── landmarks/
│   ├── flame_68.json                 # 68 FLAME landmarks [{x,y,z,vertex_id}]
│   ├── mediapipe_468.json            # 468 MediaPipe landmarks [{x,y,z}]
│   └── correspondences.json          # Landmark-to-FLAME-vertex mapping
├── quality/
│   ├── confidence.json               # Per-region confidence {overall, shape, ...}
│   ├── view_coverage.json            # Captured angles {frontal, left_45, ...}
│   └── reconstruction_report.json    # Full pipeline diagnostics
├── identity.json                     # Top-level identity metadata
└── metadata.json                     # Pipeline version, timing, model info
```

## File Naming Rules

- Session ID: UUID v4, lowercase hex with dashes
- Binary files: `.bin` (raw typed arrays), `.exr` (HDR), `.png` (LDR)
- Metadata: `.json` (UTF-8, pretty-printed)
- Mesh: `.obj` (ASCII OBJ format for maximum compatibility)

## Mesh Requirements

| Property | Requirement |
|----------|-------------|
| Vertex count | 5023 (FLAME topology) |
| Face count | 9976 triangles |
| Winding | Counter-clockwise |
| Normals | Per-vertex, outward-facing |
| UV coordinates | FLAME UV layout |
| Expression | Neutral (expression params near zero) |
| Pose | Near-frontal (yaw < 5°, pitch < 5°) |
| Scale | Metric (millimeters), FLAME default scale |

## Metadata Schema

### `identity.json`
```json
{
  "sessionId": "uuid",
  "userId": "uuid",
  "captureTimestamp": "2026-03-28T12:00:00Z",
  "inputImageCount": 24,
  "tier": "ULTRA",
  "identity": {
    "arcfaceEmbedding512": [0.123, ...],
    "micaShape300": [0.456, ...],
    "flameParams236": [0.789, ...],
    "confidence": {
      "overall": 0.97,
      "shape": 0.98,
      "expression": 0.95,
      "texture": 0.93,
      "detail": 0.91
    }
  },
  "viewCoverage": {
    "frontal": true,
    "left45": true,
    "right45": true,
    "left90": false,
    "right90": false,
    "totalViews": 18
  }
}
```

### `metadata.json`
```json
{
  "pipelineVersion": "1.0.0",
  "generatedAt": "2026-03-28T12:05:00Z",
  "models": {
    "mica": {"version": "1.0", "checkpoint": "mica_archive"},
    "deca_coarse": {"version": "res50", "checkpoint": "flame_res50_coarse.pth"},
    "deca_detail": {"version": "1.0", "checkpoint": "deca_model.tar"}
  },
  "timing": {
    "preprocessingMs": 2000,
    "identityFusionMs": 5000,
    "detailEnhancementMs": 1000,
    "textureProjectionMs": 3000,
    "packageAssemblyMs": 500,
    "totalMs": 11500
  },
  "flameVersion": "FLAME2023Open",
  "textureResolution": 1024,
  "displacementResolution": 256
}
```

## QA / Status Fields

| Field | Values | Meaning |
|-------|--------|---------|
| `status` | `ASSEMBLING`, `READY`, `UPLOADED`, `FAILED` | Package lifecycle |
| `confidence.overall` | 0.0 - 1.0 | Reconstruction quality |
| `viewCoverage.totalViews` | 1 - 24 | How many usable views |
| `tier` | `QUICK`, `STANDARD`, `ULTRA`, `SERVER` | Input quality tier |

## Unreal Worker Expectations

The Unreal worker:
1. Polls for packages with `status: READY`
2. Downloads the package from R2
3. Imports `mesh/face.obj` as Static Mesh
4. Runs MetaHuman Identity / Mesh-to-MetaHuman conform
5. Applies textures from `textures/`
6. Generates rigged MetaHuman asset
7. Uploads result back to R2
8. Updates package status to `CONFORMED`

## Landmark Schema

### `landmarks/flame_68.json`
```json
{
  "format": "flame_68",
  "count": 68,
  "landmarks": [
    {"index": 0, "name": "chin_tip", "x": 0.0, "y": -0.05, "z": 0.02, "vertexId": 3157},
    {"index": 1, "name": "chin_left", "x": -0.01, "y": -0.048, "z": 0.019, "vertexId": 3158},
    ...
  ]
}
```

### `landmarks/correspondences.json`
```json
{
  "flame68_to_vertex": {"0": 3157, "1": 3158, ...},
  "mediapipe_to_flame_barycentric": {
    "0": {"triangleIdx": 1234, "baryCoords": [0.3, 0.4, 0.3]},
    ...
  }
}
```

### Schema Governance
- Package schema version: `1.0.0` (semver)
- Compatible Unreal worker versions: `>=1.0.0, <2.0.0`
- Required fields: `mesh/face.obj`, `textures/albedo_1024.png`, `identity.json`, `metadata.json`
- Optional fields: `textures/displacement_256.exr`, `textures/normal_1024.png`, `textures/specular_1024.png`
- Migration rules: major version bump = breaking change, minor = additive, patch = fix
- Backward compatibility: Unreal worker must support current and previous major version

### Degraded Package Policy
| Missing Component | Action |
|-------------------|--------|
| Specular texture | Proceed with default MetaHuman specular |
| Displacement map | Proceed without micro-detail (still usable) |
| Side view coverage (<3 views) | Mark confidence as LOW, proceed with warning |
| Low-confidence texture | Use PCA mean texture as fallback, flag for manual review |
| Missing correspondences | Recompute from mesh + landmarks, flag if unstable |
| Overall confidence < 0.6 | REJECT package, trigger recapture recommendation |

### Worker State Machine
```
READY → DOWNLOADING → IMPORTING → CONFORMING → VALIDATING
  ↓         ↓            ↓            ↓            ↓
  └─────────┴────────────┴────────────┴──→ FAILED_RETRYABLE (max 3 retries)
                                                    ↓
                                           FAILED_FINAL
                                                    ↓
                                           NEEDS_MANUAL_REVIEW

VALIDATING → CONFORMED (success)
```

### Objective Failure Codes
| Code | Stage | Meaning |
|------|-------|---------|
| MESH_IMPORT_FAILED | Importing | OBJ parse error, vertex count mismatch |
| LANDMARK_MISMATCH | Importing | Landmark-to-vertex correspondence broken |
| CONFORM_DRIFT_HIGH | Conforming | Post-conform ArcFace similarity < 0.75 |
| TEXTURE_ASSIGNMENT_INVALID | Conforming | UV mapping failure, texture resolution mismatch |
| UE_PLUGIN_UNAVAILABLE | Any | MetaHuman Identity Plugin not installed/licensed |
| TIMEOUT | Any | Stage exceeded 5-minute limit |
| OOM | Any | Unreal process ran out of memory |

### Mistral AI QA Fields

The identity package includes QA fields consumed and emitted by Mistral:

```json
{
  "qa": {
    "preConformStatus": "PASSED",
    "preConformReasonCode": "LIKENESS_CONFIRMED",
    "preConformSummary": "Identity reconstruction meets all quality thresholds...",
    "postConformStatus": "CONFIRMED",
    "postConformReasonCode": "LIKENESS_CONFIRMED",
    "postConformSummary": "MetaHuman conform preserved 92% identity similarity...",
    "reviewRequired": false,
    "likenessScore": 0.92,
    "landmarkDriftScore": 1.8,
    "mistralModel": "mistral-large-latest",
    "reviewTimestamp": "2026-03-28T12:05:00Z"
  }
}
```

### Developer-Facing Output Tiers

The handoff package serves different developer output tiers:
| Tier | What Developer Receives | MetaHuman Required |
|------|------------------------|-------------------|
| Preview | Preview render only | No |
| Standard | GLB mesh + textures + identity.json | No |
| MetaHuman-Ready | Full identity package (this spec) | No (developer conforms) |
| MetaHuman-Conformed | Conformed UE asset + all diagnostics | Yes (platform conforms) |
| Animation-Ready | Conformed + ARKit mapping + VRM option | Yes |
