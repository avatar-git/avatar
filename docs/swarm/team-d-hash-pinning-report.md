# Team D: Model SHA256 Hash Pinning Report

**Finding:** C-4 (Red Team) -- DECA ONNX model loaded WITHOUT SHA256 integrity verification
**Status:** REMEDIATED
**Date:** 2026-03-30
**Manifest Source:** `export_runs/2026-03-29T21-39-50_full_release/manifest.json` (run_id: `2026-03-29T21-39-53_full_release`)

## Problem

The DECA coarse encoder ONNX model (`deca_coarse_fp16.onnx`) was loaded in `useAvatarPipeline.ts` via `_decaEncoder.load()` with **no SHA256 hash verification**. The `manifest-loader.ts` already provided `getArtifactSHA256()` but the pipeline only passed the DECA hash to the worker -- and the hook-level code passed nothing at all.

This left the entire model supply chain vulnerable: a compromised CDN or MITM attack could serve a tampered ONNX model without detection.

## Changes Made

### 1. Created `packages/avatar/src/model-hashes.ts`

New file containing compile-time pinned SHA256 hashes for **all 47 browser-tier artifacts** from the production manifest, organized into categories:

- **ONNX Models (10):** DECA coarse (full + fp16), det_10g (full + int8), tddfa_mb1 (full + fp16), arcface_r50 (full + fp16), bisenet_face_parsing
- **FLAME data (14):** v_template, faces, shapedirs (3 variants), exprdirs (2 variants), posedirs, J_regressor, weights, J, kintree_table, tex_mean, tex_tex_dir
- **FLAME masks (14):** All face region masks (eye, neck, ear, forehead, lips, nose, scalp, boundary, face, eyeball)
- **MediaPipe landmarks (3):** mp_landmark_indices, mp_lmk_bary_coords, mp_lmk_face_idx
- **BFM-to-FLAME mapping (2):** bfm_to_flame.bin, bfm_to_flame_meta.json

Exports `getModelHash(filename)` and `getModelHashFromUrl(url)` helper functions.

### 2. Updated `packages/avatar/src/index.ts`

Added exports for `MODEL_HASHES`, `getModelHash`, and `getModelHashFromUrl`.

### 3. Updated `apps/web/src/hooks/useAvatarPipeline.ts`

- Added `import { getModelHash } from "@morphaze/avatar"`
- Modified `runDECAInference()` to pass `expectedSHA256` to `_decaEncoder.load()` using the pinned hash
- Added SHA256 verification confirmation to the console log

### 4. Updated `packages/avatar/src/pipeline.ts`

- Imported `MODEL_HASHES` from `model-hashes.ts` and `getBrowserArtifacts` from `manifest-loader.ts`
- Changed worker initialization from passing only the single DECA hash to passing **all** pinned hashes merged with runtime manifest hashes
- Pinned (compile-time) hashes take precedence over runtime manifest hashes for defense-in-depth

## Defense-in-Depth Design

The hash verification operates at two layers:

1. **Compile-time pinning** (`model-hashes.ts`): Hashes baked into the JavaScript bundle. Cannot be modified by CDN compromise. Updated only when models are re-exported.

2. **Runtime manifest** (`manifest-loader.ts`): Hashes fetched from CDN at startup. Provides coverage for models added after the last SDK build. Compile-time pins override if both exist.

## Files Modified

| File | Change |
|------|--------|
| `packages/avatar/src/model-hashes.ts` | **NEW** -- Pinned SHA256 hashes for all browser-tier models |
| `packages/avatar/src/index.ts` | Added model-hashes exports |
| `packages/avatar/src/pipeline.ts` | Pass all hashes to workers (was: single DECA hash only) |
| `apps/web/src/hooks/useAvatarPipeline.ts` | Pass SHA256 to DECA encoder load |

## Browser Boundary

No server-only imports were introduced. `model-hashes.ts` is a pure constants file with zero dependencies. The `@morphaze/avatar` import in the hook was already an established browser-side dependency.
