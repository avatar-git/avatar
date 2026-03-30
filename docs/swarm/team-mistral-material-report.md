# Team Mistral Material & Skin Feature Report

**Team**: Mistral Material & Skin Feature Team
**Date**: 2026-03-30
**Status**: Complete

## Summary

Implemented two Mistral-powered API routes for photorealistic material optimization and skin feature detection, plus a browser-side photo statistics computation utility.

## Files Created

### 1. PBR Material Optimization API
**Path**: `apps/web/src/app/api/mistral/suggest-pbr/route.ts`

- POST `/api/mistral/suggest-pbr`
- Accepts browser-computed `PhotoStats` (mean brightness, specular peaks, shadow ratio, skin color, texture variance) and `captureMode`
- Calls Mistral with rendering expert prompt to suggest optimal PBR parameters: roughness, clearcoat, sheen, SSS transmission/thickness/color, normal intensity, env map intensity
- All output values clamped to safe ranges matching MeshPhysicalMaterial constraints
- Supabase auth required
- Graceful fallback to AvatarViewport.tsx defaults if Mistral API unavailable (no API key, timeout, invalid response)
- Response schema validated before returning; malformed AI output triggers fallback
- Uses `response_format: { type: "json_object" }` for structured output

### 2. Skin Feature Detection API
**Path**: `apps/web/src/app/api/mistral/detect-features/route.ts`

- POST `/api/mistral/detect-features`
- Accepts per-region texture statistics and optional age estimate
- Calls Mistral with dermatology/facial anatomy prompt to identify skin features (wrinkles, pores, scars, moles, freckle clusters, nasolabial folds)
- Returns per-feature normal map suggestions (bumpScale, frequency) and overall skin classification
- Validated feature types, regions, and frequencies against allowlists
- Graceful fallback to generic pore-region features if Mistral unavailable

### 3. Browser-Side Photo Stats Utility
**Path**: `apps/web/src/lib/photo-stats.ts`

- `computePhotoStats(imageData: ImageData): PhotoStats` -- for PBR optimization input
- `computeTextureRegionStats(texture, width, height): TextureRegionStats` -- for feature detection input
- Pure pixel math, zero imports, zero server calls
- Efficient: samples every 3rd pixel in variance computation, uses 8x8 blocks for specular peaks
- Skin color estimation via trimmed mean of center face region (discards top/bottom 15% luminance)
- High-contrast region detection via 16x16 block variance analysis

## Architecture Decisions

1. **Browser-first boundary preserved**: `photo-stats.ts` has zero imports (pure math). API routes are in `app/api/` which the boundary guard explicitly excludes.
2. **All Mistral calls server-side**: API keys never touch the browser. Routes live in Next.js API route directory.
3. **Fallback-first design**: Every code path that calls Mistral has a fallback that returns sensible defaults. Missing API key, network timeout, invalid JSON, schema validation failure -- all produce a usable response with `fallback: true`.
4. **Output clamping**: All AI-suggested numeric values are clamped to physically plausible ranges before returning to the client. Prevents malformed AI output from producing visual artifacts.
5. **Auth on all routes**: Supabase user check required. Unauthenticated requests get 401.

## Integration Points

- `computePhotoStats` output feeds `/api/mistral/suggest-pbr` input
- `computeTextureRegionStats` output feeds `/api/mistral/detect-features` input
- PBR suggestion output maps directly to `meshPhysicalMaterial` props in `AvatarViewport.tsx`
- Feature detection output maps to `SkinShaderConfig` in `packages/render/src/shaders/skin.ts` (bumpScale, normalIntensity)

## Thresholds & Safe Ranges

| Parameter | Min | Max | Default |
|---|---|---|---|
| roughness | 0.3 | 0.9 | 0.65 |
| clearcoat | 0.0 | 0.5 | 0.15 |
| clearcoatRoughness | 0.1 | 0.5 | 0.3 |
| sheenStrength | 0.1 | 0.6 | 0.3 |
| sssTransmission | 0.05 | 0.2 | 0.1 |
| sssThickness | 0.2 | 1.0 | 0.5 |
| normalIntensity | 0.3 | 2.0 | 1.0 |
| envMapIntensity | 0.5 | 2.0 | 1.2 |
| feature bumpScale | 0.1 | 1.0 | 0.2 |
| normalMapGlobalIntensity | 0.5 | 2.0 | 1.0 |

## Browser Boundary Compliance

- `photo-stats.ts` contains zero `import` or `require` statements
- No server environment variables accessed in browser code
- No forbidden packages referenced
- API routes are in `app/api/` (server-side by Next.js framework design, excluded from boundary check)
