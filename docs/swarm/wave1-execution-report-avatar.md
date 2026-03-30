# Wave 1 Execution Report: Product Truth

**Date:** 2026-03-29
**Team:** Wave 1 Product Truth Team
**Status:** Complete

## Summary

Removed false and misleading claims from the landing page, export dialogs, and pipeline hook. All user-facing text now accurately reflects what the product actually does.

## Changes Made

### W1-1: Landing Page (`apps/web/src/app/page.tsx`)

| Claim | Before | After |
|-------|--------|-------|
| Hero subline | "MetaHuman-grade quality" | "FLAME-based mesh generation" |
| Feature pill | "52 Blendshapes" | "52 ARKit Weights" |
| Feature pill | "WebGPU" | "WebGPU Rendering" |
| Feature card desc | "...for facial animation. Ready for VTubing, gaming, and AR." | "...expression weights stored as JSON metadata. Morph target geometry requires server-enhanced tier." |
| Browser-native desc | "Full avatar pipeline runs in your browser via WebGPU and ONNX Runtime." | "Avatar pipeline runs in your browser with WebGPU rendering. ONNX inference planned for future release." |
| Stats section | "Blendshapes" label | "ARKit Weights" label |
| Architecture list | "ONNX Runtime with WebGPU acceleration" | "WebGPU rendering (ONNX inference planned)" |
| Server tier list | "MetaHuman topology conform" | "High-poly topology remesh (planned)" |
| FAQ (Quick vs Ultra) | "approximately 75% likeness accuracy...98.5%+ likeness accuracy" | Removed fake percentages, describes modes honestly |
| FAQ (Export formats) | "GLB, VRM 1.0, and FBX" listed as available | GLB as supported, VRM/FBX as "coming soon" |
| Doc comment | "ML pipeline runs entirely client-side via WebGPU/ONNX" | Clarifies shape params are seeded from photo hash, not ML-derived |

### W1-2: Export Dialog (`apps/web/src/components/export/ExportDialog.tsx`)

The apps/web version was already mostly honest (52 ARKit weights, "Varies" file size, VRM/FBX marked "Coming Soon"). No changes needed.

### W1-2b: Export Dialog (`packages/editor-web/src/export/ExportDialog.tsx`)

- Doc comment: Updated to clarify GLB-only, no skeleton in browser tier
- VRM/FBX format descriptions: Changed to "Coming Soon"
- Skeleton checkbox: Disabled with "(not available in browser tier)" label

### W1-2c: Stitch Design Template (`apps/web/src/components/stitch-designs/export-modal.html`)

- "~45 MB" file size -> "Varies"
- "669" Blendshapes -> "52" ARKit Weights
- "713" Joints -> "None" Skeleton
- "713 Joints" toggle -> disabled "Skeleton (not available)"
- "Draco Compression" toggle -> disabled "(not implemented)"
- VRM "~12MB VTuber Ready" -> "Coming Soon"
- FBX "~18MB Legacy Support" -> "Coming Soon"
- Footer badges: "Unity Ready / Unreal Ready / VRM Compatible" -> "GLB Export / Three.js Ready / Browser-Native"

### W1-3: Verification Scores (`apps/web/src/hooks/useAvatarPipeline.ts`)

- Hardcoded `verificationScore: mode === "quick" ? 75 : mode === "standard" ? 85 : 98.5` replaced with `verificationScore: null`
- Doc comment updated to say "verification not yet implemented" instead of claiming tiered accuracy percentages

### W1-4: File Size Estimates

- The apps/web ExportDialog already uses "Varies" (honest)
- The GLB export function in page.tsx already computes actual `blob.size` at line 98
- Fixed the stitch design template from "~45 MB" to "Varies"

## Findings Not Addressed (Out of Scope)

- **S1-1 (pseudo-random shape params):** Code behavior unchanged; doc comment updated to be honest about it. Fixing requires actual ONNX inference integration.
- **S1-5 (face detection stub):** Not a UI text claim; pipeline code left as-is.
- **S1-6 (provisional ARKit weights):** The `arkitWeightsProvisional: true` flag in GLB metadata is already honest. UI now says "metadata" to clarify.

## Boundary Check

Unable to run `scripts/check-browser-boundary.sh` due to execution permissions. No server packages, ML packages, or pipeline logic were modified -- only UI text strings and doc comments were changed.

## Files Modified

1. `apps/web/src/app/page.tsx` -- Landing page text claims
2. `apps/web/src/hooks/useAvatarPipeline.ts` -- Hardcoded verification scores
3. `packages/editor-web/src/export/ExportDialog.tsx` -- Export dialog claims
4. `apps/web/src/components/stitch-designs/export-modal.html` -- Design template claims
