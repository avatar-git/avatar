# Team 4: Mistral QA Verification Integration Report

## Problem

The Mistral AI quality review system existed on the server (`packages/server/src/mistral/`) but was never invoked from the browser pipeline. Users received reconstructed avatars with no quality feedback -- bad reconstructions were presented with no warning, and the `verificationScore` field was either null or a crude single-metric heuristic.

## Investigation Findings

1. **Server-side QA system** (`packages/server/src/mistral/orchestrator.ts`): Full three-stage review pipeline (capture, reconstruction, post-conform) with deterministic hard rules (Stage A) and optional Mistral AI soft review (Stage B). Well-structured but unreachable from the browser.

2. **Hard rules** (`packages/server/src/mistral/review-bundle.ts`): Reconstruction stage checks: `MIN_SHAPE_CONSISTENCY (0.6)`, `MAX_EXPRESSION_MAGNITUDE (0.5)`, `MIN_TEXTURE_COVERAGE (0.6)`, plus ArcFace similarity and landmark stability. These are pure math checks -- no AI needed.

3. **Thresholds config** (`configs/qa/hard_rule_thresholds.json`): Preconform thresholds match the hard rules exactly. Single source of truth for quality gates.

4. **Existing verify route** (`apps/web/src/app/api/avatar/verify/route.ts`): SSE-only -- streams verification progress from Supabase real-time. Does NOT evaluate quality metrics.

5. **useAvatarPipeline hook**: The `verificationScore` state field existed but was always set to a crude provisional heuristic or null. No quality check was performed.

## Changes Made

### Task 1: Browser-Side Hard Rule Evaluation (CRITICAL PATH)

**File created**: `apps/web/src/lib/quality-check.ts`

Implements three deterministic quality checks that run entirely in the browser with zero server calls:

| Check | Metric | Threshold | Method |
|-------|--------|-----------|--------|
| `shapeConsistency` | L2 norm of 100 shape PCA coefficients | max 0.6 | Normalized L2 / 10.0 |
| `expressionNeutrality` | L2 norm of 50 expression PCA coefficients | max 0.5 | Normalized L2 / 7.07 |
| `textureCoverage` | Fraction of UV pixels with photo data | min 0.6 | Color distance from default skin (200,170,140) with tolerance 15 |

Each check returns pass/warn/fail with a score and human-readable message. The combined `QualityResult` includes:
- `overall`: worst status across all checks
- `checks[]`: per-check details (name, status, score, threshold, message)
- `compositeScore`: weighted average (shape 40%, expression 25%, texture 35%) for display

### Task 2: Wired into useAvatarPipeline

**File modified**: `apps/web/src/hooks/useAvatarPipeline.ts`

- Added `qualityResult` field to `PipelineState`
- After mesh and texture generation, `runBrowserQualityCheck()` is called with FLAME shape params, expression params, and texture data
- The composite score populates `verificationScore` (replaces the old crude heuristic)
- Quality result is logged to console with per-check breakdown
- State is cleared on `reset()`
- Types `QualityResult` and `QualityCheck` are re-exported for UI consumers

### Task 3: Server-Side QA API Route (ENHANCEMENT)

**File created**: `apps/web/src/app/api/avatar/qa/route.ts`

POST endpoint that:
1. Accepts numeric quality metrics (shapeConsistency, expressionNeutrality, textureCoverage, plus optional arcfaceSimilarity, landmarkStability, viewCount)
2. Runs hard rules with the same thresholds as the browser-side check
3. If hard rules pass AND `MISTRAL_API_KEY` is configured, calls Mistral AI for soft review
4. Returns `{ hardRules, mistral, overall }` response

This route is optional -- the browser-side check is the critical path.

## Browser Boundary Compliance

- `apps/web/src/lib/quality-check.ts`: Zero imports. Pure TypeScript math. No server calls, no Node.js built-ins, no environment variables. Fully browser-safe.
- `apps/web/src/hooks/useAvatarPipeline.ts`: Only imports `runBrowserQualityCheck` from the browser-safe lib. No new server dependencies.
- `apps/web/src/app/api/avatar/qa/route.ts`: Server-side (in `app/api/` -- excluded from boundary check by design). Uses `MISTRAL_API_KEY` env var appropriately on the server side only.

## Architecture

```
Browser (no server call)                    Server (optional enhancement)
--------------------------                  ----------------------------
quality-check.ts                            /api/avatar/qa/route.ts
  checkShapeConsistency()                     runHardRules() [same thresholds]
  checkExpressionNeutrality()                 callMistralReview() [if key set]
  checkTextureCoverage()
       |
       v
useAvatarPipeline.ts
  processPhoto() -> runBrowserQualityCheck()
  state.qualityResult -> UI display
  state.verificationScore -> composite score
```
