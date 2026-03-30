# Canary Report: Likeness Scoring Chain — Complete Trace

**Date:** 2026-03-30
**Scope:** Full photo-to-display likeness chain for quick / standard / ultra modes
**Verdict:** DECA inference is REAL and WIRED. ArcFace identity verification is BUILT but NOT WIRED. The "likeness score" displayed to users is a quality heuristic, not a face similarity measurement.

---

## 1. Current State Table

| Stage | Quick | Standard | Ultra | Real or Fake? |
|---|---|---|---|---|
| **Photo entry** | `processPhoto(photo, "quick")` | `processPhoto(photo, "standard")` | `processPhoto(photo, "ultra")` | Real — mode param received |
| **Face detection** | MediaPipe `FaceLandmarkDetector` | Same | Same | Real — affine alignment via eye/nose landmarks |
| **FLAME shape params** | DECA ONNX coarse encoder (`deca_coarse_fp16.onnx`) | Same | Same | **Real inference** (replaced old `hashImageData` pseudo-random) |
| **Mode-specific behavior** | Texture: 1024px | Texture: 1024px; UI shows "verifying-identity" status | Texture: 2048px; UI shows "verifying-identity" status | Minimal differentiation — same DECA call for all modes |
| **verificationScore source** | `qualityResult.compositeScore` (shape consistency + expression neutrality + texture coverage) | Same | Same | **Heuristic** — NOT face similarity |
| **ArcFace identity check** | Not called | Not called | Not called | Built (`IdentityEncoder` class) but never invoked in pipeline |
| **Tiered verification loop** | Not called | Not called | Not called | Built (`TieredVerifier` class) but never invoked |
| **DreamID optimization loop** | Not called | Not called | Not called | Built (`DreamIDVerifier` class) but never invoked |
| **Score display (AvatarReveal)** | Animated counter showing `compositeScore` | Same | Same | Shows quality heuristic as "Likeness" label |
| **Score display (ViewportOverlay)** | `"{score}% Likeness"` badge | Same | Same | Misleading label — it is reconstruction quality, not likeness |
| **CaptureModeTabs tier label** | "Basic" | "Enhanced" | "Premium" | Cosmetic only — no behavioral difference |

### Key Findings

1. **DECA inference IS real and wired.** The old `hashImageData`/`pseudoRandom` path was explicitly removed (comment at line 802). `computeFLAMEMeshDirect()` calls `runDECAInference(photo)` which loads `DECACoarseEncoder` via `@morphaze/ml-core`, runs ONNX Runtime Web inference, and produces 236-dim FLAME parameters (shape:100, expression:50, pose:6, camera:3, light:27, texture:50). On failure, falls back to zeroed params (mean face), NOT pseudo-random.

2. **verificationScore is NOT face similarity.** It is set at `useAvatarPipeline.ts:1037-1039`:
   ```typescript
   const verificationScore = result.shapeParamsAreReal
     ? qualityResult.compositeScore
     : 0;
   ```
   Where `compositeScore` = weighted average of shape consistency (40%), expression neutrality (25%), and texture coverage (35%). This measures reconstruction quality, not identity similarity.

3. **All three modes run the SAME pipeline.** The only differences:
   - `texSize`: quick/standard = 1024, ultra = 2048
   - `mode !== "quick"` triggers a UI status update to "verifying-identity" (purely cosmetic — no actual identity verification runs)
   - No multi-photo fusion, no multi-view averaging, no turntable processing

4. **The DECA model file is NOT in `public/models/`.** The `public/models/` directory contains only `tddfa_mb1.onnx` and BFM data. The pipeline references `/models/deca_coarse_fp16.onnx` which would need to be served from CDN/R2 or placed in the public directory. If this file is missing at runtime, inference silently fails to zeroed params.

---

## 2. Infrastructure Inventory

### ONNX Models Available in Repo

| Model | Location | Size | Status |
|---|---|---|---|
| `deca_coarse_mbv2.onnx` | `export_runs/*/browser_min/` | ~10MB | Exported, hash-pinned in `model-hashes.ts` |
| `deca_coarse_mbv2_fp16.onnx` | `export_runs/*/browser_min/` | ~5MB | FP16 variant, aliased as `deca_coarse_fp16.onnx` |
| `arcface_r50.onnx` | `export_runs/*/browser_min/` | ~166MB | Exported but NOT deployed or loaded |
| `arcface_r50_fp16.onnx` | `export_runs/*/browser_min/` | ~83MB | FP16 variant, NOT deployed or loaded |
| `det_10g.onnx` | `export_runs/*/browser_min/` | ~16MB | InsightFace face detector, NOT loaded |
| `bisenet_face_parsing.onnx` | `export_runs/*/browser_min/` | ~53MB | Face segmentation, NOT loaded |
| `tddfa_mb1.onnx` | `apps/web/public/models/` | 13MB | 3DDFA face alignment — deployed but NOT used by pipeline |
| `w600k_r50.onnx` | `vendor/weights/insightface/` | - | ArcFace weights from vendor |

### ML Infrastructure Classes (Built but Unwired)

| Class | File | Purpose | Wired? |
|---|---|---|---|
| `DECACoarseEncoder` | `packages/ml-core/src/deca/coarse-encoder.ts` | Photo -> FLAME params | **YES** |
| `IdentityEncoder` | `packages/ml-core/src/identity/identity-encoder.ts` | Face -> 512-dim ArcFace embedding | NO |
| `DreamIDVerifier` | `packages/ml-core/src/identity/dreamid-verifier.ts` | Iterative shape optimization loop | NO |
| `TieredVerifier` | `packages/ml-core/src/identity/tiered-verification.ts` | Quick/Standard/Ultra/Server escalation chain | NO |
| `ONNXSessionManager` | `packages/ml-core/src/runtime/onnx-loader.ts` | ONNX session lifecycle + EP selection | **YES** (for DECA) |
| `FaceLandmarkDetector` | `packages/ml-core/src/detection/face-detector.ts` | MediaPipe face detection + alignment | **YES** |

### Worker Infrastructure

| Worker | File | Models Loaded | Status |
|---|---|---|---|
| `ml.worker.ts` | `packages/workers/src/ml.worker.ts` | `deca_coarse_fp16.onnx` only | Functional but NOT used by main pipeline (pipeline runs DECA on main thread via lazy import) |

---

## 3. Gap Analysis

### What's Missing Per Mode

#### Quick Mode (1 photo -> basic avatar)

| Required | Current State | Gap |
|---|---|---|
| MediaPipe face detect | Wired via `FaceLandmarkDetector` | None |
| DECA coarse inference | Wired via `runDECAInference()` | None (if model file is served) |
| FLAME forward pass | Wired in `computeFLAMEMeshDirect()` | None |
| ArcFace face match score | Not wired | Load `arcface_r50_fp16.onnx`, encode selfie + render, compute cosine similarity |
| Real verification score | Uses quality heuristic | Replace `compositeScore` with ArcFace similarity * 100 |

**Effort: Medium** — ArcFace model needs deployment + ~50 lines of wiring code.

#### Standard Mode (3 photos -> enhanced avatar)

| Required | Current State | Gap |
|---|---|---|
| Multi-photo capture UI | Not implemented | Camera UI must collect 3 photos (front, left, right) |
| Multi-view DECA fusion | Not implemented | Average FLAME params across 3 DECA predictions |
| ArcFace identity lock | Not wired | Encode all 3 photos, verify consistency, average embeddings |
| Tiered verification loop | Built (`TieredVerifier`) but not called | Wire `TieredVerifier.verify()` with `startTier: 'standard'` |
| Escalation UI | `onEscalate` callback defined but not connected | Wire to CaptureModeTabs upgrade prompt |

**Effort: Large** — Multi-photo capture flow + fusion logic + verification wiring.

#### Ultra Mode (24 angles -> premium avatar)

| Required | Current State | Gap |
|---|---|---|
| Turntable capture UI | Not implemented | Guided 360-degree face scan capturing 24 frames |
| Multi-view reconstruction | Not implemented | TEMPEH-Lite or multi-view stereo pipeline |
| MICA identity shape | Not implemented | Server-side MICA model for metrically accurate identity |
| Detail decoder | Not implemented | DECA detail decoder for wrinkles/pores |
| Server-side processing | Architecture exists (Prisma schema has fields) | No server worker or GPU inference |
| ReStyle cleanup | `ReStyleAdapter` interface defined | No implementation |

**Effort: Very Large** — Requires server GPU infrastructure, new models, new capture UX.

---

## 4. Specific Code Paths Traced

### Photo Entry
- **File:** `apps/web/src/hooks/useAvatarPipeline.ts:968-969`
- `processPhoto(photo: ImageData, mode: CaptureMode = "quick")`
- Mode is passed to `computeFLAMEMeshDirect(photo, mode)` at line 990
- Mode only affects texture resolution (line 397) and UI status label (line 1019)

### FLAME Shape Param Computation
- **File:** `apps/web/src/hooks/useAvatarPipeline.ts:526-593`
- `runDECAInference(photo)` performs REAL DECA ONNX inference
- Lazy-loads `ONNXSessionManager` + `DECACoarseEncoder` from `@morphaze/ml-core`
- Face alignment via `FaceLandmarkDetector.cropFaceAligned()` before inference
- Bilinear preprocessing via `DECACoarseEncoder.preprocessImageBilinear()`
- Returns 236-dim decomposed FLAME params
- On failure: zeroed params (mean face), `shapeParamsAreReal = false`

### verificationScore Assignment (ALL locations)
1. **Line 956:** `verificationScore: null` (initial state)
2. **Line 977:** `verificationScore: null` (processing start)
3. **Line 1037-1039:** `verificationScore = shapeParamsAreReal ? qualityResult.compositeScore : 0` (THE key assignment)
4. **Line 1078:** `verificationScore` set in final state
5. **Line 1093:** `verificationScore: null` (error state)
6. **Line 1245:** `verificationScore: null` (reset)
7. **Line 1318:** `verificationScore: null` (restore from cache)

**verificationScore is NEVER set to an ArcFace similarity value.**

### Likeness Display
- **AvatarReveal** (`apps/web/src/components/AvatarReveal.tsx:100-210`):
  - Receives `verificationScore` as prop
  - Displays animated counter with `AnimatedScore` component
  - Labels it "Likeness" with quality tier ("Exceptional" >= 95, "Excellent" >= 85, etc.)
  - If score is null, shows "Ready" / "Avatar generated" instead
  - Color coding: green >= 85, amber >= 75, red < 75

- **ViewportOverlay** (`apps/web/src/components/editor/ViewportOverlay.tsx:34-38`):
  - Displays `"{likenessScore}% Likeness"` badge in top-left
  - Falls back to "Avatar Ready" if score is null

- **CaptureModeTabs** (`apps/web/src/components/capture/CaptureModeTabs.tsx:17-21`):
  - Quick: icon "camera", tier "Basic"
  - Standard: icon "camera", tier "Enhanced"
  - Ultra: icon "target", tier "Premium"
  - Purely cosmetic — no behavioral differences described

---

## 5. What Would Wire Real Likeness?

### Recommended Implementation Order

#### Phase 1: Real Likeness Score for Quick Mode (Effort: ~2 days)
1. Deploy `arcface_r50_fp16.onnx` to CDN/R2 and `public/models/`
2. In `processPhoto()` after DECA inference succeeds:
   - Load `IdentityEncoder` (already built) with ArcFace model
   - Encode selfie face crop -> 512-dim embedding
   - Render avatar face (use existing FLAME mesh + simple rasterizer or take screenshot)
   - Encode avatar render -> 512-dim embedding
   - Compute cosine similarity via `IdentityEncoder.computeSimilarity()`
   - Set `verificationScore = similarity * 100` (replacing quality heuristic)
3. Fix ViewportOverlay/AvatarReveal labels to say "Face Match" or "Identity Score" instead of ambiguous "Likeness"

#### Phase 2: Wire Tiered Verification for Standard Mode (Effort: ~1 week)
1. Build multi-photo capture UI (3 photos: front, left 45deg, right 45deg)
2. Run DECA on each photo, average shape params
3. Wire `TieredVerifier.verify()` with `startTier: 'standard'`
4. Connect `onEscalate` callback to upgrade prompt UI
5. Use verification result's `similarity` as the display score

#### Phase 3: Ultra Mode Foundation (Effort: ~2-4 weeks)
1. Build guided turntable capture UI
2. Implement server-side MICA model inference
3. Wire detail decoder for displacement maps
4. Implement multi-view texture fusion (not just single-photo projection)

#### Phase 4: Full Verification Loop (Effort: ~1-2 weeks, depends on Phase 1-2)
1. Wire `DreamIDVerifier` gradient optimization loop
2. Integrate with renderer for render-compare-adjust cycle
3. Implement the corrective actions in `TieredVerifier.applyCorrectiveAction()` (currently all no-ops)

---

## 6. Summary of Real vs Fake

| Component | Status |
|---|---|
| DECA ONNX inference | **REAL** — wired, runs on photo, produces photo-derived FLAME params |
| Face alignment before inference | **REAL** — MediaPipe landmarks + affine crop |
| FLAME forward pass (blendshapes) | **REAL** — shape + expression applied to v_template |
| Texture projection | **REAL** — UV-aware projection with DECA camera params |
| Pose application (Rodrigues) | **REAL** — global rotation from DECA pose params |
| "Likeness" score | **MISLEADING** — quality heuristic, not face similarity |
| ArcFace identity verification | **BUILT, NOT WIRED** — full class with encode/similarity/threshold |
| Tiered verification (Quick/Standard/Ultra/Server) | **BUILT, NOT WIRED** — full escalation chain with corrective actions |
| Multi-photo standard mode | **NOT IMPLEMENTED** — UI, capture, and fusion all missing |
| Ultra 360-degree mode | **NOT IMPLEMENTED** — turntable capture, server models all missing |
| Mode differentiation | **MINIMAL** — only texture resolution differs; same single-photo DECA path for all modes |

### The Core Truth

The pipeline went from **completely fake** (pseudo-random params) to **partially real** (photo-derived DECA params). The single biggest remaining deception is that the "Likeness" score shown to users is a reconstruction quality heuristic (shape norm + expression norm + texture coverage), NOT a face identity similarity measurement. The ArcFace infrastructure to compute REAL likeness exists in the codebase but has zero call sites in the application.
