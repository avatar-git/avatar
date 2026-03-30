# Mistral Shape & Blendshape Enhancement Team Report

**Date:** 2026-03-30
**Team:** Mistral Shape & Blendshape Enhancement
**Status:** Complete

## Summary

Implemented two Mistral-powered validation API routes and wired optional shape correction into the avatar pipeline. All enhancements are server-side (API routes), keeping the MISTRAL_API_KEY secret off the browser. The browser-first pipeline continues to work without Mistral.

## Enhancement 1: Shape Validation & Correction API

**File:** `apps/web/src/app/api/mistral/validate-shape/route.ts`

- POST `/api/mistral/validate-shape`
- Accepts 100-dim FLAME shape PCA coefficients, optional 50-dim expression, optional demographics
- Supabase JWT auth required (bypassed in dev mode when Supabase not configured)
- Rate-limited: 10 requests/minute per IP
- Calls Mistral with a detailed system prompt explaining FLAME PCA semantics (dims 0-9 face shape, 10-19 jaw/chin, 20-29 cheekbone, 30-39 forehead, 40-49 nose, 50-99 higher-order)
- Mistral analyzes anatomical plausibility, detects contradictions, returns normalcyScore (0-1), issues array, and corrected coefficients
- Local heuristic fallback when MISTRAL_API_KEY is not set: flags values beyond +/-3 std dev, checks jaw/face width contradiction, returns normalcy score based on within-bounds ratio
- Returns `source` field: `"mistral"`, `"local-heuristic"`, or `"local-heuristic-fallback"`
- Uses `response_format: { type: "json_object" }` for structured output
- 15-second timeout on Mistral API calls

## Enhancement 2: Blendshape Anatomical Validation API

**File:** `apps/web/src/app/api/mistral/validate-blendshapes/route.ts`

- POST `/api/mistral/validate-blendshapes`
- Accepts ARKit 52 blendshape weights as `Record<string, number>`
- Validates weight names against canonical ARKIT_BLENDSHAPES array
- Supabase JWT auth + rate limiting (same pattern)
- Mistral prompt encodes comprehensive anatomical constraint rules:
  - Eye: blink vs wide, blink vs lookUp, squint vs wide
  - Brow: browDown vs browOuterUp antagonism
  - Jaw: jawOpen vs mouthClose, jawLeft vs jawRight
  - Mouth: smile vs frown (per side), pucker vs smile, roll vs shrug
  - Cheek: puff vs squint
  - Over-activation detection (>15 shapes above 0.5)
- Local rule-based fallback implements the same constraints as deterministic checks
- Returns consistency score (0-1), contradictions array with severity and corrections, corrected weights

## Enhancement 3: Pipeline Integration

**File:** `apps/web/src/hooks/useAvatarPipeline.ts` (modified)

- Added optional Mistral shape validation after the existing retry-guidance block
- Gated by THREE conditions (all must be true):
  1. `qualityResult.overall !== "pass"` (only when quality check flags concerns)
  2. `process.env.NEXT_PUBLIC_ENABLE_MISTRAL_ENRICHMENT === "true"` (env var gate)
  3. `result.shapeParamsAreReal` (ML inference actually ran)
- Calls `/api/mistral/validate-shape` via fetch (browser -> Next.js API route -> Mistral)
- If corrected shape returned, updates `result.flameParams.shape` with corrected Float32Array
- Wrapped in try/catch with empty catch -- pipeline always succeeds even if Mistral fails
- Default pipeline path (NEXT_PUBLIC_ENABLE_MISTRAL_ENRICHMENT unset) has ZERO Mistral overhead

## Browser Boundary Compliance

- MISTRAL_API_KEY only accessed in `apps/web/src/app/api/` routes (server-side by Next.js design)
- The `apps/web/src/app/api/` directory is explicitly excluded from the browser boundary check script
- Hook uses only `process.env.NEXT_PUBLIC_ENABLE_MISTRAL_ENRICHMENT` (public env var, NEXT_PUBLIC_ prefix)
- No forbidden imports (onnxruntime-node, @prisma/client, fs, path, etc.) in browser code
- No server env vars leaked to browser code

## Architecture

```
Browser (useAvatarPipeline.ts)
  |
  | fetch('/api/mistral/validate-shape', { shape100 })
  v
Next.js API Route (server-side)
  |
  | MISTRAL_API_KEY (server env only)
  v
Mistral API (mistral-large-latest)
  |
  | JSON response: normalcyScore, issues, correctedShape100
  v
Next.js API Route
  |
  | Structured JSON response
  v
Browser -- applies corrections if available
```

## Files Created

1. `apps/web/src/app/api/mistral/validate-shape/route.ts` -- Shape validation API
2. `apps/web/src/app/api/mistral/validate-blendshapes/route.ts` -- Blendshape validation API

## Files Modified

1. `apps/web/src/hooks/useAvatarPipeline.ts` -- Optional pipeline integration (gated)

## Risk Assessment

- **Zero risk to default path:** Mistral enrichment is disabled by default (env var gate)
- **Graceful degradation:** Every Mistral call has a local fallback
- **No new dependencies:** Uses only fetch, zod, and @supabase/supabase-js (already in project)
- **Rate-limited:** 10 req/min per IP prevents abuse
- **Auth-gated:** Supabase JWT required on all routes
