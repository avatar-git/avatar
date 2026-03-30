# Identity & Likeness Audit -- P1 Items 5 and 6

**Audit Team:** Identity & Likeness
**Date:** 2026-03-29
**Scope:** P1 Item 5 (identity embeddings not enforced as likeness lock during editing/finishing) and P1 Item 6 (identity recomputed every session with no persistent cross-session lineage)

---

## Summary of Architecture

The identity subsystem spans three layers:

1. **Server fusion pipeline** (`packages/server/src/pipeline/identity-fusion.ts`): An 8-step pipeline computing per-image ArcFace 512-dim embeddings, MICA 300-dim shapes, and DECA 236-dim params, then fusing them via trimmed mean and outlier rejection. Produces `FusionResult.identityEmbedding` (512-dim, L2-normalized).

2. **ML-core identity modules** (`packages/ml-core/src/identity/`):
   - `identity-encoder.ts` -- ArcFace ONNX adapter (browser, WebGPU). Encodes 112x112 face crops to 512-dim embeddings.
   - `mica-adapter.ts` -- ArcFace+MappingNetwork ONNX (browser). Predicts 300-dim FLAME shape from face crop.
   - `dreamid-verifier.ts` -- Mandatory verification loop: renders avatar, encodes render, checks cosine similarity vs. selfie, optimizes FLAME shape params via finite-difference gradient ascent until similarity >= 0.95.
   - `tiered-verification.ts` -- Escalation chain (Quick 75% / Standard 85% / Ultra 98.5% / Server 99.9%) wrapping DreamIDVerifier.

3. **Server canonical store** (`packages/server/src/identity/canonical-store.ts`): In-memory `Map<userId, CanonicalIdentity>`. Stores canonical shape300 + embedding512 per user. Blends new reconstructions with canonical via EMA (30% canonical, 70% new). Exported from `packages/server/src/index.ts`.

4. **Database** (`apps/web/prisma/schema.prisma`): The `Avatar` model stores `identityEmbedding Json?` (512-dim ArcFace) and `flameShapeParams Json?` (100-dim). No dedicated `CanonicalIdentity` table exists.

5. **Browser editor** (`packages/editor-web/src/panels/FaceSliders.tsx`, `apps/web/src/components/editor/BodyProportionSliders.tsx`): Expose FLAME PCA shape params as sliders with range [-3, +3]. No identity constraint or similarity check on slider changes.

6. **Browser pipeline** (`apps/web/src/hooks/useAvatarPipeline.ts`): Generates shape params from photo hash (placeholder), does FLAME forward pass, but never computes or stores ArcFace identity embeddings. IndexedDB is used only for FLAME binary asset caching, not identity data.

---

## Findings

### CHK-IDENTITY-001: Face sliders allow unconstrained identity drift
**Severity:** HIGH
**Location:** `packages/editor-web/src/panels/FaceSliders.tsx` lines 83-96, `apps/web/src/components/editor/BodyProportionSliders.tsx` lines 40-57

The `FaceSliders` and `BodyProportionSliders` components directly mutate FLAME shape PCA coefficients via `onShapeChange` with no identity guard. A user can move sliders to arbitrary values (full [-3, +3] range across 15-20 PCA dimensions), producing a face that bears no resemblance to the original selfie. There is no re-verification step, no similarity check, no warning, and no soft constraint. The "Reset All" button zeros all params rather than restoring to the identity-derived baseline.

**Impact:** Completely defeats the purpose of identity-preserving reconstruction. An avatar can be edited to look like a different person while retaining the original person's metadata (name, identity record).

> **REM-IDENTITY-001:** Implement a likeness lock: after each slider change, re-render the face region, run ArcFace encode, and compute cosine similarity against the stored `identityEmbedding`. If similarity drops below a configurable threshold (suggest 0.80), either (a) clamp the slider to the last-valid value, (b) display a "likeness warning" badge, or (c) tint the slider red. Store the reference embedding alongside the avatar state so it is available to the editor. Consider a "creative mode" toggle that explicitly disables the lock with user acknowledgment.

---

### CHK-IDENTITY-002: DreamID verification loop is not wired into the editor save path
**Severity:** HIGH
**Location:** `packages/ml-core/src/identity/dreamid-verifier.ts`, `packages/ml-core/src/identity/tiered-verification.ts`

The DreamIDVerifier and TieredVerifier classes implement a rigorous render-compare-optimize loop. However, a grep for `DreamIDVerifier` or `tieredVerif` across `packages/editor-web/src/` and `apps/web/src/` shows zero imports in any editor component. The verification loop runs only during initial reconstruction (server-side). After the avatar is created, any edit (shape sliders, expression adjustments) bypasses verification entirely. There is no "re-verify" action or automatic re-check on save/export.

**Impact:** The 98.5% likeness guarantee established during Ultra-tier creation is silently voided the moment a user touches a slider.

> **REM-IDENTITY-002:** Add a verification gate before save/export: when the user finishes editing and clicks "Save" or "Export", run a quick ArcFace similarity check (single forward pass, ~50ms on WebGPU). If similarity < tier threshold, show the user the delta and offer to revert or accept with reduced confidence. Optionally run 1-3 DreamID optimization loops to snap the edited params back toward identity-preserving values.

---

### CHK-IDENTITY-003: Canonical identity store is in-memory only -- no database persistence
**Severity:** HIGH
**Location:** `packages/server/src/identity/canonical-store.ts` line 60

The canonical store is `const store = new Map<string, CanonicalIdentity>()`. The file header comments `// in-memory -- production: Prisma -> Postgres`. This TODO has not been implemented. Every server restart, deployment, or autoscale event wipes all canonical identities. There is no Prisma model for `CanonicalIdentity` in the schema.

**Impact:** Cross-session identity lineage is effectively non-existent. Each reconstruction starts from scratch with no prior, defeating the stated goal of "same person, different photos -> nearly identical avatar every time."

> **REM-IDENTITY-003:** Create a `CanonicalIdentity` Prisma model with fields: `userId String @unique`, `shape300 Json` (Float32[300]), `embedding512 Json` (Float32[512]), `reconstructionCount Int`, `updatedAt DateTime`. Migrate `applyCanonicalPrior` and `updateCanonical` to use Prisma. Add an index on `userId` for fast lookup.

---

### CHK-IDENTITY-004: Canonical prior is not called in the reconstruction API
**Severity:** HIGH
**Location:** `packages/server/src/api/reconstruct.ts`

Although `applyCanonicalPrior` and `updateCanonical` are exported from `packages/server/src/index.ts`, a search of `reconstruct.ts` for `canonical`, `applyCanonical`, `updateCanonical`, or `getCanonical` returns zero matches. The reconstruction endpoint calls `fuseIdentity()` and packages the result, but never consults or updates the canonical store. The canonical store code exists but is dead code in the current pipeline.

**Impact:** Even if the canonical store were persisted to a database, it would have no effect because the reconstruction pipeline never reads from or writes to it.

> **REM-IDENTITY-004:** After `fuseIdentity()` returns in `reconstruct.ts`, call `applyCanonicalPrior(userId, fusionResult.fusedShape300, fusionResult.identityEmbedding)` to blend with any existing canonical. Use the stabilized shape in the package assembly. Then call `updateCanonical(userId, stabilizedShape, fusionResult.identityEmbedding)` to evolve the canonical. This requires passing `userId` through the reconstruction request body.

---

### CHK-IDENTITY-005: Browser pipeline never computes or persists identity embeddings
**Severity:** MEDIUM
**Location:** `apps/web/src/hooks/useAvatarPipeline.ts` lines 155-282

The `computeFLAMEMeshDirect()` function generates shape params from a hash of the photo pixel data (placeholder random perturbation), never runs ArcFace or MICA inference, and returns an `AvatarResult` with no identity embedding field. The `AvatarResult` interface has no `identityEmbedding` field. The `PipelineStatus` includes `"verifying-identity"` as a state, but no code path transitions to or from it.

**Impact:** Browser-generated avatars have zero identity information. There is no embedding to store, compare, or use as a likeness lock. The `identityEmbedding Json?` column in the Prisma Avatar model is never populated for browser-origin avatars.

> **REM-IDENTITY-005:** After ONNX models are loaded (the `IdentityEncoder` class already supports WebGPU), run ArcFace on the selfie crop and store the 512-dim embedding in the pipeline result. Persist it to IndexedDB for cross-session use and upload it to the `Avatar.identityEmbedding` database field via the `/api/avatar/state` PUT endpoint.

---

### CHK-IDENTITY-006: No IndexedDB persistence of identity embeddings across browser sessions
**Severity:** MEDIUM
**Location:** `apps/web/src/hooks/useAvatarPipeline.ts` lines 108-149, `packages/sdk/src/model-store.ts`

The IndexedDB usage in the web app (`morphaze-flame-cache`) caches only FLAME binary assets (v_template.bin, faces.bin, etc.). The SDK `ModelStore` caches only ONNX model files. Neither stores identity embeddings. When a user returns to edit an avatar in a new browser session, there is no locally cached embedding to serve as a likeness reference. The only path would be to re-download it from the server, but `identityEmbedding` is not included in the `/api/avatar/state` GET response shape (it returns the full Prisma avatar record, which may include it if populated, but the field is nullable and never set for browser-origin avatars per CHK-IDENTITY-005).

**Impact:** Even if embeddings were computed, they would not survive browser sessions. The editor cannot perform likeness checks without re-running ArcFace inference from scratch on the original photo (which may not be locally available).

> **REM-IDENTITY-006:** Add an `identity-embeddings` object store to the IndexedDB schema (alongside the existing `models` and `assets` stores). Key by `avatarId`. Store `{ avatarId, embedding512: Float32Array, selfieHash: string, createdAt: number }`. On editor load, check IndexedDB first, then fall back to the server `/api/avatar/state` response. This enables instant likeness checks without network round-trips.

---

### CHK-IDENTITY-007: Reset All button zeros shape params instead of restoring identity baseline
**Severity:** MEDIUM
**Location:** `packages/editor-web/src/panels/FaceSliders.tsx` line 129

The Reset All button calls `onShapeChange(new Array(300).fill(0))`, which sets all FLAME shape PCA coefficients to zero -- the mean face, not the user's identity-derived face. This is a destructive operation that erases the user's reconstructed likeness.

**Impact:** Users who click "Reset" expecting to undo their slider tweaks instead get a generic mean face. The only recovery is to re-run reconstruction.

> **REM-IDENTITY-007:** Store the identity-derived shape params (from reconstruction output) as `baselineShapeParams` in the editor state. Change "Reset All" to restore to baseline rather than zero. Optionally add a separate "Reset to Mean" action for users who explicitly want the generic template.

---

### CHK-IDENTITY-008: Likeness evaluator runs only post-conform, not during interactive editing
**Severity:** LOW
**Location:** `packages/server/src/pipeline/likeness-evaluator.ts`

The `evaluateLikeness()` function is designed for server-side post-conform QA (comparing pre-conform ArcFace embedding against rendered MetaHuman conform output). It has no browser-side equivalent. There is no lightweight likeness signal available to the editor UI during interactive shape editing.

**Impact:** The comprehensive likeness metrics (ArcFace similarity + landmark drift + per-region heatmap) that exist for server QA are completely absent from the user-facing editor experience.

> **REM-IDENTITY-008:** Port a lightweight version of the likeness evaluator to the browser. At minimum, compute ArcFace cosine similarity on a debounced timer (e.g., 500ms after last slider change). Display as a small "Likeness: 94%" badge in the editor viewport overlay. Use the existing `VerificationBadge` component (`apps/web/src/components/capture/VerificationBadge.tsx`) as a starting point.

---

## Findings Summary

| ID | Finding | Severity | Status |
|----|---------|----------|--------|
| CHK-IDENTITY-001 | Face sliders allow unconstrained identity drift | HIGH | Open |
| CHK-IDENTITY-002 | Verification loop not wired into editor save path | HIGH | Open |
| CHK-IDENTITY-003 | Canonical store is in-memory only, no DB persistence | HIGH | Open |
| CHK-IDENTITY-004 | Canonical prior never called in reconstruction API | HIGH | Open |
| CHK-IDENTITY-005 | Browser pipeline never computes identity embeddings | MEDIUM | Open |
| CHK-IDENTITY-006 | No IndexedDB persistence of embeddings across sessions | MEDIUM | Open |
| CHK-IDENTITY-007 | Reset button zeros params instead of restoring baseline | MEDIUM | Open |
| CHK-IDENTITY-008 | Likeness evaluator absent from interactive editing | LOW | Open |

## Remediation Priority

1. **REM-IDENTITY-003 + REM-IDENTITY-004** (canonical store persistence + wiring) -- foundational for cross-session lineage
2. **REM-IDENTITY-001 + REM-IDENTITY-002** (likeness lock in editor) -- foundational for identity preservation during editing
3. **REM-IDENTITY-005 + REM-IDENTITY-006** (browser embedding computation + IndexedDB persistence) -- enables client-side identity checks
4. **REM-IDENTITY-007** (reset baseline) -- quick fix, low effort
5. **REM-IDENTITY-008** (browser likeness evaluator) -- UX enhancement, depends on REM-IDENTITY-005
