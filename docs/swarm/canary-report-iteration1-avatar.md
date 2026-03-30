# Canary Report — Iteration 1 (Avatar Swarm)

**Date:** 2026-03-30
**Scout:** canary-iteration1
**Iteration 0 closure:** health 6/7, fitness 58, closure gate 5/10
**Failing gates:** noCriticals, noProductTruthViolations, deploymentVerified, docsSynced, fitnessAbove75

---

## Gate 1: noCriticals

### CRITICAL-1: Pseudo-random shape generation — RESOLVED

The pseudo-random shape generation has been **removed**. Evidence:

- `useAvatarPipeline.ts:723` — Comment: "hashImageData and pseudoRandom REMOVED — shape params are now photo-derived via DECA ONNX inference"
- `useAvatarPipeline.ts:240-252` — `computeFLAMEMeshDirect()` runs real DECA ONNX inference via `runDECAInference(photo)` at line 289
- `useAvatarPipeline.ts:500-530` — `runDECAInference()` loads `ONNXSessionManager` + `DECACoarseEncoder` from `@morphaze/ml-core`, runs real inference
- `packages/ml-core/src/deca/coarse-encoder.ts` — Full DECA coarse encoder with ONNX Runtime Web, bilinear preprocessing, 236-dim output decomposition
- Fallback on ONNX failure (line 314-322): zeroed params (neutral face), NOT pseudo-random. `shapeParamsAreReal` set to `false`.

**Status: CLOSED.** No action needed.

### CRITICAL-2: No verification scores — PARTIALLY RESOLVED

- `useAvatarPipeline.ts:301-308` — A provisional confidence heuristic exists: `confidence = 1 - (mean |shape_i| / 3)` clamped to [0,1]
- `useAvatarPipeline.ts:47-48` — `verificationProvisional: boolean` field exists on `AvatarResult`
- `packages/ml-core/src/identity/tiered-verification.ts` — Full `TieredVerifier` class exists with DreamID/ArcFace cosine similarity, tier escalation (Quick/Standard/Ultra/Server), gradient-based shape optimization
- **BUT:** The tiered verifier is NOT wired into `useAvatarPipeline.ts`. The hook uses only the DECA heuristic confidence, not real ArcFace similarity.

**Status: OPEN.** Remaining work:
1. Wire `TieredVerifier` into the pipeline hook (at minimum Quick tier, 3 loops)
2. Or: mark verification as provisional in UI and export metadata (already done in GLB export: `arkitWeightsProvisional: true`)
3. Minimum fix: expose `decaFitConfidence` in UI and metadata — this is already computed but may not surface to the user

**Effort estimate:** ~2-4 hours to wire TieredVerifier; ~30 min to just surface the heuristic score in UI.

---

## Gate 2: noProductTruthViolations

### False claims in `apps/web/src/app/page.tsx`:

| # | Line | Claim | Reality | Severity |
|---|------|-------|---------|----------|
| 1 | 692 | "Export as GLB, VRM 1.0, or FBX" | Only GLB export works. VRM exporter exists in `packages/avatar/src/vrm-exporter.ts` but is not wired into the UI. FBX export does not exist. | HIGH |
| 2 | 941 | `{ value: "3", label: "Export Formats" }` | Only 1 export format (GLB) is functional | HIGH |
| 3 | 454 | "52 ARKit Weights" feature pill | ARKit weights are provisional JSON metadata only — no morph target geometry. Export metadata explicitly says `arkitWeightsProvisional: true` (line 173). Misleading without qualifier. | MEDIUM |
| 4 | 806 | "production-ready 3D avatar in under ten seconds" | Not benchmarked. DECA ONNX + FLAME forward + texture projection timing unknown. "Production-ready" is aspirational. | MEDIUM |
| 5 | 927 | "Production-ready architecture" | Beta label at line 410 contradicts this. No deployment exists yet. | MEDIUM |
| 6 | 1040 | "MICA identity fusion for likeness" | MICA adapter exists (`packages/ml-core/src/identity/mica-adapter.ts`) but is NOT integrated into the browser pipeline. Listed under "Server Enhancement" but presented as existing capability. | MEDIUM |
| 7 | 1041 | "GFPGAN super-resolution textures" | No GFPGAN implementation found anywhere in `apps/web/src/`. Only referenced in docs/plans. | MEDIUM |
| 8 | 1134 | "GLB + VRM + FBX export" (Pro tier) | Only GLB works. Selling VRM + FBX in paid tier is false advertising. | HIGH |
| 9 | 1338 | FAQ: "VRM 1.0 and FBX are coming soon" | This FAQ is actually honest — says "coming soon". OK as-is. | OK |
| 10 | 657 | "Morph target geometry requires server-enhanced tier" | Honest qualifier. OK. | OK |

**Fixes required (7 items):**
1. Line 692: Change to "Export as GLB. VRM 1.0 and FBX coming soon."
2. Line 941: Change `"3"` to `"1"` or remove, or change label to "Export Format (GLB)"
3. Line 454: Change "52 ARKit Weights" to "52 ARKit Weight Names" or add "(metadata)" qualifier
4. Line 806: Change "production-ready" to "personalized" and remove "under ten seconds" or qualify with "typically"
5. Line 927: Change "Production-ready architecture" to "Modern architecture" or "Beta architecture"
6. Lines 1040-1041: Add "(planned)" suffix to MICA and GFPGAN items
7. Line 1134: Change to "GLB export (VRM + FBX coming soon)"

**Effort estimate:** ~1 hour of string changes + review.

---

## Gate 3: deploymentVerified

### Deployment readiness:

- `vercel.json` — EXISTS and is properly configured (Next.js framework, pnpm install, turbo build, COOP/COEP headers for SharedArrayBuffer, R2 rewrites for model assets)
- `apps/web/package.json` — Has `"build": "prisma generate && next build"` script
- Prisma dependency exists — needs `DATABASE_URL` env var or will fail at `prisma generate`
- No `.env` file committed (correct). `.env.example` referenced in README.

### Blockers:
1. **Prisma generate** requires `DATABASE_URL`. If Supabase/Postgres is not configured on Vercel, build will fail.
2. **ONNX model files** — The app loads models from R2 CDN via rewrites. Models must exist at the R2 bucket URL.
3. **No CI/CD** — `.github/` directory exists but no workflow files were checked.

### Fix plan:
1. Set up Vercel project with required env vars (DATABASE_URL minimum)
2. Verify R2 bucket has DECA ONNX model and FLAME binary assets
3. Run `pnpm turbo build --filter=@morphaze/avatar-web` locally to verify build succeeds
4. Deploy to Vercel and verify landing page loads

**Effort estimate:** ~2-4 hours (mostly env config + asset verification).

---

## Gate 4: docsSynced

### `README.md` issues:

| Line | Claim | Reality | Fix |
|------|-------|---------|-----|
| 9 | "Photo texture projection onto the 3D mesh" | TRUE — works | OK |
| 10 | "GLB export" | TRUE — works | OK |
| 54 | `ml-browser/` package listed | Need to verify exists | CHECK |
| 29 | "Photo-derived shape parameters" claimed NOT yet implemented | STALE — DECA inference IS implemented now | UPDATE |
| 33 | "VRM and FBX export formats" stubbed | VRM exporter exists; FBX does not | MINOR |

### `docs/CAPABILITIES.md` issues:

| Line | Claim | Reality | Fix |
|------|-------|---------|-----|
| 29 | "Photo-derived shape parameters — Currently the FLAME shape coefficients use placeholder values" | FALSE — DECA ONNX inference is implemented and wired in | UPDATE: move to "What Works Today" |
| 32 | "No face detection runs on the uploaded photo" | UNCLEAR — MediaPipe is imported (`@mediapipe/tasks-vision` in package.json). Need to verify if face detection actually runs. | VERIFY |

**Effort estimate:** ~1 hour to update README and CAPABILITIES.md.

---

## Gate 5: fitnessAbove75

### Current fitness: 58/100

### Projected fitness improvements from fixing gates 1-4:

| Fix | Points gained | Rationale |
|-----|--------------|-----------|
| CRITICAL-1 already closed (pseudo-random removed) | +5 | Was worth ~5 pts penalty |
| CRITICAL-2 partial fix (surface heuristic score) | +3 | Partial verification is better than none |
| Fix 7 false claims on landing page | +10 | Product truth is heavily weighted |
| Deploy to Vercel (gate 3) | +8 | Deployment existence is a gate |
| Sync docs (gate 4) | +4 | Docs accuracy matters |
| **Total projected** | **+30** | |
| **Projected fitness** | **88** | Above 75 threshold |

### Conservative estimate:
Even if points are lower than projected, fixing all 4 gates should reach 75+. The truth violations alone are worth significant points since they directly block a closure gate.

---

## Mistral API Usage

Mistral is referenced extensively in docs/plans but has minimal production code:
- `packages/server/src/pipeline/text-to-flame.ts` — Text-to-FLAME pipeline using Mistral (server-side, not in browser path)
- `configs/ops/alert_definitions.json` — Mistral API error alerts defined but noted as "Phase 2"
- `configs/system/deployment_modes.json` — `mistral_enabled: false` in free tier, `true` in pro tier
- Mistral tool schemas exist for mesh QA (`conform-qa.ts`) but have NO execution implementations (confirmed by team-qa-findings)
- **No Mistral API calls exist in the browser pipeline.** All Mistral references are server-side or planned.

**No action needed** for iteration 1 — Mistral is correctly scoped to server tier.

---

## Priority-Ordered Action Plan

| Priority | Action | Gate(s) | Effort | Impact |
|----------|--------|---------|--------|--------|
| P0 | Fix 7 false claims in page.tsx | noProductTruthViolations | 1h | Unblocks gate 2 |
| P0 | Deploy to Vercel | deploymentVerified | 2-4h | Unblocks gate 3 |
| P1 | Update CAPABILITIES.md (DECA inference is real now) | docsSynced | 30min | Unblocks gate 4 |
| P1 | Update README.md (remove stale "planned" items) | docsSynced | 30min | Unblocks gate 4 |
| P2 | Surface DECA confidence score in UI | noCriticals | 30min | Partial gate 1 |
| P2 | Wire TieredVerifier into pipeline (Quick tier) | noCriticals | 2-4h | Full gate 1 |

**Total effort to pass all 5 gates: ~6-10 hours**

---

## Files Referenced

- `apps/web/src/hooks/useAvatarPipeline.ts` — Main pipeline hook (DECA inference, FLAME forward pass)
- `apps/web/src/app/page.tsx` — Landing page with false claims
- `packages/ml-core/src/deca/coarse-encoder.ts` — DECA ONNX encoder (real implementation)
- `packages/ml-core/src/identity/tiered-verification.ts` — TieredVerifier (exists but not wired in)
- `packages/ml-core/src/identity/mica-adapter.ts` — MICA adapter (exists but not wired into browser pipeline)
- `packages/avatar/src/vrm-exporter.ts` — VRM exporter (exists but not wired into UI)
- `vercel.json` — Deployment config (exists and looks correct)
- `apps/web/package.json` — Build script with prisma dependency
- `README.md` — Mostly accurate, some stale items
- `docs/CAPABILITIES.md` — Significantly stale (says shape params are placeholder when they are not)
