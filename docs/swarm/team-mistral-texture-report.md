# Mistral Texture & Retry Guidance Team Report

## Summary

Implemented two Mistral-powered enhancements for texture quality intelligence and contextual retry guidance, plus wired the retry guidance into the existing avatar pipeline hook.

## Changes Made

### Enhancement 1: Texture Coverage Intelligence API

**File:** `apps/web/src/app/api/mistral/texture-guidance/route.ts`

- New Next.js API route at `POST /api/mistral/texture-guidance`
- Accepts texture projection stats: overall coverage, per-region coverage (frontal, profiles, eyes, mouth, forehead, chin), camera params, head pose, and photo count
- Calls Mistral with UV texture projection expertise prompt for AI-powered analysis
- Deterministic fallback analysis when Mistral API is unavailable:
  - Classifies adequacy (excellent/good/marginal/poor) based on coverage thresholds
  - Generates region-specific recommendations sorted by priority
  - Eye region flagged as critical, mouth as high priority
  - Detects profile asymmetry and suggests mirror symmetry inpainting
  - Proposes camera adjustments when head pose is extreme
- Rate-limited (20 req/min per IP), Zod-validated input, auth required

### Enhancement 2: Contextual Retry Guidance API

**File:** `apps/web/src/app/api/mistral/retry-guidance/route.ts`

- New Next.js API route at `POST /api/mistral/retry-guidance`
- Accepts quality check results, FLAME shape/expression params, camera params, texture coverage, retry count, and capture mode
- Calls Mistral with face reconstruction quality engineer prompt for diagnosis
- Deterministic fallback produces:
  - Diagnosis of which checks failed and why
  - Suggested action: retry_with_adjustments, request_new_photo, accept_with_warning, or escalate
  - Parameter corrections (shape clamping, expression damping, camera scale)
  - Friendly, actionable user message
  - Escalation after 3+ retries
- Rate-limited, Zod-validated, auth required

### Enhancement 3: Pipeline Integration

**File:** `apps/web/src/hooks/useAvatarPipeline.ts`

- Added `RetryGuidance` interface (exported for UI consumption)
- Added `retryGuidance` field to `PipelineState` interface
- After existing browser quality check + Mistral QA block:
  - If quality result is `warn` or `fail` AND ML inference ran (`shapeParamsAreReal`), calls `/api/mistral/retry-guidance`
  - Stores result in state for UI to display
  - Graceful fallback: catch block silently ignores failures
- Initialized `retryGuidance: null` in initial state and reset state

## Architecture Compliance

- All Mistral API calls are server-side (API routes under `app/api/`)
- Browser-side code only uses `fetch()` to call local API routes
- No `process.env.MISTRAL_API_KEY` in browser code
- No server-only imports in hooks/components
- Browser-first pipeline works without Mistral (all calls wrapped in try/catch with fallbacks)
- Auth required on all new routes (Supabase server client)

## Thresholds Used

From `configs/qa/hard_rule_thresholds.json`:
- `shapeConsistencyMax`: 0.6
- `expressionNeutralityMax`: 0.5
- `textureCoverageMin`: 0.6

## Testing Notes

- `scripts/check-browser-boundary.sh` should pass: API routes are excluded from browser boundary checks by design, and hook changes use only `fetch()`.
- New routes require `MISTRAL_API_KEY` env var for AI-powered analysis; fall back to deterministic rules without it.
- Rate limit: 20 requests per minute per IP address.
