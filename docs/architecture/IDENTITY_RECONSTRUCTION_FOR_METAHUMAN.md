# Identity Reconstruction for MetaHuman

## What the Server Reconstructs

The server takes the user's curated photo set and produces a **canonical identity representation** that preserves:

- **Craniofacial proportions** — eye spacing, nose width, face width/height ratio
- **Nose structure** — bridge shape, tip, nostrils, depth
- **Lip and philtrum** — lip thickness, cupid's bow, mouth width
- **Jawline and chin** — jaw angle, chin projection, face taper
- **Cheek and brow volume** — cheekbone prominence, brow ridge
- **Face asymmetries** — real faces are not symmetric; preserve this
- **Visible facial detail cues** — wrinkles, pores, skin texture patterns

## What Makes a Package "MetaHuman-Ready"

Not all reconstructed meshes are equal for MetaHuman conform. The package must be:

### Mesh Quality
- **FLAME topology** (5023 vertices, 9976 faces) — consistent, well-known mesh
- **No holes or degenerate faces** — watertight where possible
- **Consistent vertex winding** — all normals pointing outward
- **Neutral expression** — no smile/frown/surprise bias
- **Canonical head pose** — near-frontal, upright

### Landmark Accuracy
- **FLAME 68 landmarks** — standard facial landmark set
- **MediaPipe 468 landmarks** — higher-density for fine registration
- **Vertex-to-landmark correspondence** — which FLAME vertex each landmark maps to
- **Stable across views** — landmarks should be consistent when applied to different input images

### Texture Quality
- **Clean albedo** — no baked shadows, no specular highlights
- **Balanced lighting** — approximate diffuse-only appearance
- **Full face coverage** — forehead to chin, ear to ear
- **No artifacts** — no glasses reflections, no hair occlusion in face region
- **Resolution** — 1024x1024 minimum for MetaHuman material quality

### Identity Preservation Metrics

| Metric | Target | How Measured |
|--------|--------|-------------|
| Shape consistency | σ < 0.5 | Std dev of MICA shape across views |
| ArcFace similarity | > 0.85 | Cosine similarity: reconstruction vs input photos |
| Landmark stability | < 2px | Mean landmark deviation across views |
| Neutral expression bias | < 0.1 | Expression param magnitude in neutral estimate |
| Symmetry preservation | measured | Left-right landmark distance difference |

## Reconstruction Pipeline Steps

### 1. Per-Image Processing

For each of the 24 input images:
```
Image → Face Detection → Alignment → Crop
  ↓
ArcFace → 512-dim identity embedding
  ↓
MICA → 300-dim FLAME shape (identity-preserving)
  ↓
DECA ResNet50 → 236-dim FLAME params (shape + expression + pose + camera + light)
```

### 2. Cross-View Fusion

```
24 × 300-dim MICA shapes → Trimmed mean (remove top/bottom 10%) → Canonical shape
24 × 236-dim DECA params → Separate shape vs expression
  ├── Shape: robust mean (identity component)
  ├── Expression: select closest to neutral (minimize expression magnitude)
  ├── Pose: select most frontal view
  └── Camera/Light: discard (not needed for MetaHuman)
24 × 512-dim ArcFace embeddings → L2-normalized mean → Canonical identity vector
```

### 3. Detail Enhancement

Using the best frontal view:
```
E_detail encoder → 128-dim detail code
D_detail decoder → 256×256 displacement map (wrinkles, pores)
```

### 4. Texture Projection

Using multiple near-frontal views:
```
Per-view: project face photo onto FLAME UV coordinates
Multi-view: weighted average (higher weight for frontal, lower for oblique)
Cleanup: remove shadows, balance colors, infill missing regions
Output: 1024×1024 RGBA albedo texture
```

### 5. Quality Assessment

Before handoff to MetaHuman:
```
Confidence scores per region: {overall, shape, expression, texture, detail}
View coverage: {frontal, left_45, right_45, left_90, right_90}
Reconstruction diagnostics: {per_view_params, fusion_residuals, outlier_views}
```

## Why MICA Shape Matters Most

MICA produces **metrically accurate** facial shape parameters. Unlike DECA (which optimizes for appearance reconstruction), MICA optimizes for **identity-preserving shape** via ArcFace supervision.

This means MICA shape params better preserve:
- Actual face proportions (not just appearance from a particular angle)
- Identity-discriminative features (what makes this person look like themselves)
- Cross-view consistency (same shape regardless of pose)

For MetaHuman conform, MICA shape is the most important single input because it defines the craniofacial geometry that MetaHuman must preserve.

### View Scoring Formula
Per-image score = `quality × frontalWeight × sharpnessWeight × coverageBonus`
- `quality`: detector confidence (0-1)
- `frontalWeight`: `1.0 - 0.5 * (|yaw|/90)` — frontal views weighted highest
- `sharpnessWeight`: Laplacian variance normalized to 0-1
- `coverageBonus`: +0.1 if view fills an uncovered angle bin (±15° bins)

### Outlier Rejection Rules
- Compute MICA shape for all N views
- Calculate pairwise cosine similarity matrix (N×N)
- Remove views where mean similarity to others < 0.85 (identity outlier)
- Remove views where DECA expression magnitude > 2σ from median (expression outlier)
- Require at least 3 views remaining after rejection

### Expression Neutralization
- From fused DECA params, extract expression_50 component
- Select the view with minimum `||expression_50||_2` as neutral reference
- If min expression magnitude > 0.3, apply learned neutralization: `expr_neutral = expr - α * expr_direction` with α tuned per expression component
- Validate: re-render neutralized mesh, check mouth-closed and eyes-open

### Low-Confidence Recovery Flow
1. If overall confidence < 0.8 AND recapture possible: recommend specific missing angles
2. If overall confidence < 0.6 AND no recapture: apply GFPGAN to worst views, re-run fusion
3. If still < 0.6: mark package as DEGRADED, include confidence map, let downstream decide

### Texture Projection Specification
- **Frontal weight curve**: `w(yaw) = cos²(yaw) * cos²(pitch)` — strongest at center
- **Occlusion masks**: BiSeNet segmentation excludes hair, glasses, clothing from projection
- **Specular suppression**: detect and attenuate specular highlights via median filtering across views
- **Exposure normalization**: histogram matching across views to reference (best frontal)
- **UV seam blending**: 8px Gaussian feathering at UV seam boundaries
- **Per-pixel confidence mask**: stored as alpha channel in albedo output

### Conform-Readiness Evaluation Suite
| Metric | Threshold | Action if Failed |
|--------|-----------|------------------|
| Shape σ across views | < 0.5 | Flag RECONSTRUCTION_UNSTABLE |
| ArcFace: recon vs input mean | > 0.85 | Flag IDENTITY_DRIFT |
| Landmark stability across views | < 2px mean | Flag LANDMARK_UNSTABLE |
| Expression neutrality | magnitude < 0.3 | Apply neutralization |
| Texture coverage | > 80% face region | Flag TEXTURE_INCOMPLETE |
| Mesh watertightness | no degenerate faces | Auto-repair or flag |

### Canonical Identity Representation

The reconstruction produces a canonical identity independent of output target:
- MICA shape (300 dims) — craniofacial identity
- DECA full params (236 dims) — appearance reconstruction
- ArcFace embedding (512 dims) — identity vector
- Landmark set (68 FLAME + 468 MediaPipe)
- Displacement map (256x256)
- Albedo texture (1024x1024)
- Confidence metrics (per-region)

### Target Adaptation Profiles

This canonical identity adapts to different output targets:
| Profile | Output | Additional Processing |
|---------|--------|----------------------|
| MetaHuman-Ready | Full package for Unreal conform | Neutral expression, clean mesh, landmark correspondence |
| Standard 3D Avatar | GLB mesh + textures | Simplified mesh, no displacement |
| Mobile Runtime | Lightweight mesh + compressed texture | LOD reduction, texture compression |
| Analytics Only | Identity embedding + params + confidence | No mesh output |

### Structured Metrics for Mistral Review

After reconstruction, these metrics are passed to Mistral AI for QA:
```json
{
  "jobId": "job_xxxx",
  "shapeConsistency": 0.22,
  "arcfaceSimilarity": 0.91,
  "landmarkStability": 1.3,
  "expressionNeutrality": 0.15,
  "textureCoverage": 0.88,
  "viewCount": 18,
  "perRegionConfidence": { "forehead": 0.92, "eyes": 0.89, "nose": 0.94, "mouth": 0.87, "jaw": 0.85 }
}
```

Mistral uses these metrics to decide: approve -> conform, retry -> re-run with adjusted config, or reject -> request more captures.
