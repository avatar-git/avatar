# Canary Scout Report -- Avatar Monorepo

> **Date:** 2026-03-30 | **Repo:** /Volumes/Desktop2/Avatar/Avatar | **Branch:** main

---

## Top 5 Highest-Risk Code Areas (Production Blockers)

### 1. CRITICAL -- Shape params are pseudo-random, not photo-derived

- **File:** `apps/web/src/hooks/useAvatarPipeline.ts` lines 182-190
- **What's wrong:** Shape parameters are generated from `pseudoRandom(hashImageData(photo))`, producing arbitrary values in [-0.75, 0.75] for the first 10 of 100 FLAME shape PCA coefficients. The avatar does not resemble the user. DECA ONNX inference code exists in `packages/ml-core/src/deca/coarse-encoder.ts` but is never called from the pipeline.
- **Severity:** CRITICAL
- **REM item:** REM-ML-002 ("Replace pseudo-random shape params with photo-derived FLAME coefficients")
- **Impact:** The core product promise -- "create an avatar from your photo" -- is unmet. Every user gets a near-random face.

### 2. CRITICAL -- ml-core has 3 typecheck failures that block compilation

- **File 1:** `packages/ml-core/src/identity/dreamid-verifier.ts` line 44
  - `import type { FLAMEParams, FLAMEMesh } from "../../flame/src/flame-model"` -- cross-package relative import reaching into sibling `packages/flame`. This resolves at the filesystem level but fails tsc under workspace boundaries. The imported types (`FLAMEParams`, `FLAMEMesh`) are not even used in the file body (only `IdentityEncoder` is used).

- **File 2:** `packages/ml-core/src/identity/tiered-verification.ts` line 52
  - `import type { ReStyleAdapter, ReStyleOutput } from "../preprocessing/restyle-adapter"` -- `ReStyleOutput` does not exist. The actual exported type is `ReStyleResult`. Additionally, line 251 calls `this.config.restyleAdapter.preprocess(selfieBlob)` but `ReStyleAdapter` only has an `encode()` method, not `preprocess()`.

- **File 3:** `packages/ml-core/src/runtime/fallback-strategy.ts` line 153
  - The return object includes `degradationReason` (a `string | null`), but the `DeviceCapability` interface (lines 13-31) does not declare this property. TypeScript strict mode will reject the excess property.

- **Severity:** CRITICAL (blocks `tsc --noEmit` for the entire ml-core package)
- **REM item:** REM-FE-001 ("Fix ml-core typecheck errors")
- **Impact:** Cannot build ml-core. If server depends on ml-core types, this cascades. Currently server does NOT import from ml-core directly -- the server build failure (if any) is independent.

### 3. HIGH -- Face detection fallback silently claims success

- **File:** `apps/web/src/components/capture/SinglePhotoCapture.tsx` lines 71 and 76
- **What's wrong:** Two fallback paths call `setFaceDetected(true)` without actual detection:
  - Line 71: catch block -- if `detector.detect()` throws, face is marked as detected anyway ("Graceful fallback")
  - Line 76: if `detectorRef.current` is null, face is marked as detected
  The UI then shows a green "Face detected" badge to the user, which is a lie when detection actually failed or was skipped.
- **Severity:** HIGH
- **REM item:** REM-ML-001 ("Wire real face detection instead of hardcoded setFaceDetected(true)")
- **Impact:** Users see false confidence indicator. Submit button is enabled even when no face was found. Downstream pipeline receives non-face images.

### 4. HIGH -- Verification scores removed but pipeline gap remains

- **File:** `apps/web/src/hooks/useAvatarPipeline.ts` line 672
- **What's wrong:** `verificationScore` is now set to `null` (line 672: `verificationScore: null`), which means the old hardcoded 75%/85%/98.5% values are gone. However, the `DreamIDVerifier` and `TieredVerifier` classes in ml-core are fully implemented but never called from the pipeline. The pipeline skips verification entirely -- it just sets progress to 90% and then jumps to "complete" (lines 663-674).
- **Severity:** HIGH
- **REM item:** REM-UX-001 ("Remove hardcoded verification scores -- derive from actual pipeline")
- **Impact:** No identity verification runs. The "verifying-identity" progress step is cosmetic. Users have no signal about avatar fidelity.

### 5. HIGH -- Gaussian Splatting toggle exposed in UI with no backend

- **File:** `apps/web/src/components/editor/ViewportOverlay.tsx` lines 44-49
- **What's wrong:** The editor viewport shows a "Gaussian Splatting ON/OFF" toggle badge. This feature has no implementation -- there is no Gaussian Splatting renderer anywhere in the codebase. The toggle state does nothing. The `ExportDialog.tsx` line 71 lists "Gaussian Splatting" as a disabled export option, and `i18n.tsx` lines 160-161 have localization strings for it.
- **Severity:** HIGH
- **REM item:** REM-UX-002 (landing page honesty) -- the Gaussian Splatting UI is a false product claim.
- **Impact:** Users see a feature toggle for non-existent functionality. This is misleading and erodes trust.

---

## Secondary Observations (not in top 5 but noted)

| Item | File | Severity | Notes |
|------|------|----------|-------|
| Landing page badges are now honest | `apps/web/src/app/page.tsx` line 446 | RESOLVED | Previously "669 Blendshapes" -- now correctly reads "52 ARKit Weights". The smoke test at line 201 validates this. |
| Server does not depend on ml-core | `packages/server/src/**` | INFO | No `@morphaze/ml-core` imports found. Server build failures are independent of ml-core typecheck issues. |
| GLB export morph targets are epsilon stubs | `apps/web/src/app/page.tsx` lines 86-87 | MEDIUM | Morph target deltas are `1e-6` -- technically present but geometrically meaningless. Export metadata honestly declares `arkitWeightsProvisional: true`. |
| Untracked file count | git status | MEDIUM | 49K+ files untracked. One accidental `git clean` destroys all work. |

---

## Mapping to REM Items

| Finding | REM Item | Status |
|---------|----------|--------|
| #1 Pseudo-random shape params | REM-ML-002 | OPEN -- no progress |
| #2 ml-core typecheck failures | REM-FE-001 | OPEN -- 3 distinct errors identified |
| #3 Face detection fallback lies | REM-ML-001 | PARTIAL -- detector is wired but fallback paths still lie |
| #4 No verification in pipeline | REM-UX-001 | OPEN -- old hardcoded scores removed but real verification not wired |
| #5 Gaussian Splatting ghost feature | REM-UX-002 | OPEN -- UI toggle for non-existent feature |
