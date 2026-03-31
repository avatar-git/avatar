# INFERNO Architecture — Multi-Model Orchestration Reference

Source: vendor/inferno/ (radekd91/inferno)
License: Max-Planck non-commercial (REFERENCE ONLY)

## What INFERNO Teaches Us

INFERNO is a meta-framework that combines DECA + EMOCA + MICA + SPECTRE into a unified
pipeline called **EMICA**. It's not a standalone model — it's an orchestration pattern.

The key insight for our pipeline: **how to combine multiple face encoders coherently**.

## EMICA Architecture (from inferno/models/DECA.py)

```
Input Image (224×224)
    │
    ├─► DECA Encoder (frozen ResNet50)
    │   → shape(100) + tex(50) + exp(50) + pose(6) + cam(3) + light(27) = 236 dims
    │
    ├─► MICA Identity (ArcFace IResNet100 → MappingNetwork)
    │   → shape_override(300) — replaces DECA's shape with metrically accurate identity
    │
    ├─► EMOCA Expression (same ResNet50, retrained with emotion loss)
    │   → expression_override(50) — replaces DECA's expression with emotional detail
    │
    └─► SPECTRE Speech (PerceptualEncoder with temporal Conv1d)
        → expression_refinement(50) + jaw_refinement(3) — adds speech awareness

Combined output:
  shape = MICA shape (300 dims, metrically accurate)
  expression = EMOCA expression + SPECTRE refinement
  pose = DECA pose (global + jaw + neck + eyes)
  texture = DECA texture PCA
  camera = DECA camera
  lighting = DECA SH lighting
```

## How We Apply This Pattern

Our pipeline uses the same orchestration strategy:

```typescript
// packages/avatar/src/pipeline.ts — informed by INFERNO's pattern
async createFromPhoto(photo) {
  // Step 1: DECA coarse (fast, gets everything)
  const decaParams = await this.runEncoder(photo);

  // Step 2: MICA identity override (better shape)
  const micaShape = await this.micaAdapter.encode(photo);
  decaParams.shape = micaShape; // override DECA's shape

  // Step 3: SMIRK emotional expression (better expressions)
  const smirkOutput = await this.smirkAdapter.encode(photo);
  decaParams.expression = smirkOutput.expression; // override expression
  decaParams.jaw = smirkOutput.jaw; // override jaw

  // Step 4: SPECTRE speech refinement (if video/multi-frame)
  if (frames.length > 1) {
    const spectreOutput = await this.spectreAdapter.encodeSequence(frames);
    // Add speech refinement as residual
    for (let i = 0; i < 50; i++) {
      decaParams.expression[i] += spectreOutput.expressionRefinement[i];
    }
  }

  // Result: best of all encoders combined
  return this.buildFLAMEMesh(decaParams);
}
```

## Key Design Decisions from INFERNO

1. **DECA provides the base** — it's the most robust single-image encoder
2. **MICA replaces shape** — its ArcFace→FLAME mapping is metrically superior
3. **Emotion encoder replaces expression** — trained with perceptual emotion loss
4. **SPECTRE adds residuals** — doesn't replace, adds temporal speech awareness
5. **Everything shares FLAME topology** — all encoders output to same 5023-vertex space
