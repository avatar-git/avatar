# Scope Definition — UX Studio Upgrade

**Slug:** ux-studio
**Date:** 2026-03-30
**Mission:** Transform Avatar into a beautiful, game-like character studio with facial customization, MetaHuman groom caching, and zero-latency client-GPU architecture.

---

## Domains & Teams

| # | Domain | Team | Scope | Priority |
|---|--------|------|-------|----------|
| 1 | **VIEWPORT** | viewport-team | Build immersive 3D viewport (turntable, camera presets, fullscreen, screenshot) | CRITICAL |
| 2 | **EDITOR-UNIFY** | editor-team | Merge packages/editor-web features into apps/web with Tailwind/Motion quality | CRITICAL |
| 3 | **FACE-CUSTOMIZE** | face-team | Upgrade face sliders to game-quality UX, add region grouping, expression wheel | HIGH |
| 4 | **GROOM-PIPELINE** | groom-team | UE5.7 groom extraction → GLB conversion → R2 upload → client caching | HIGH |
| 5 | **HAIR-ASSETS** | hair-team | Create initial hair card GLBs, wire HairSelector with real assets and thumbnails | HIGH |
| 6 | **PERF-GPU** | perf-team | LOD runtime switching, progressive loading, asset streaming, frame budget | MEDIUM |

## Architecture Constraints

- **Zero server GPU** — all rendering client-side via WebGPU/WebGL
- **Groom assets self-hosted** on R2 CDN (not downloaded from Epic per session)
- **Card-based hair** (LOD 2-3), not strand-based — 90% visual quality at 5% cost
- **Progressive loading** — show LOD-4 in <2s, upgrade to LOD-0 in background
- **4-tier cache** — GPU memory → IndexedDB → Service Worker → R2 CDN

## Key Files (from Canary)

### Must Create
- `apps/web/src/components/viewport/AvatarViewport.tsx` — Main 3D viewport
- `apps/web/src/components/viewport/TurntableController.tsx` — Auto-rotate
- `apps/web/src/components/viewport/CameraController.tsx` — Zoom/focus presets
- `apps/web/src/components/editor/ExpressionWheel.tsx` — Radial expression blend
- `scripts/ue5/extract_groom_cards.py` — UE5 Python API groom extraction
- `scripts/blender/groom_to_glb.py` — FBX→GLB conversion with Draco+KTX2

### Must Modify
- `apps/web/src/app/page.tsx` — Wire viewport + unified editor
- `apps/web/src/components/editor/EditorLayout.tsx` — Add face/hair/clothing tabs
- `packages/editor-web/src/panels/FaceSliders.tsx` → migrate to apps/web
- `packages/editor-web/src/panels/HairSelector.tsx` → wire real assets
- `packages/render/src/renderer.ts` — Add LOD switching + asset streaming
- `packages/avatar/src/r2-loader.ts` — Add groom asset loading

### Reference (Stitch designs)
- `apps/web/src/components/stitch-designs/character-editor.html`
- `apps/web/src/components/stitch-designs/wardrobe-catalog.html`
- `apps/web/src/components/stitch-designs/capture-studio.html`

## MetaHuman Groom Assets (Local)

**Location:** `/Users/Shared/UnrealEngine/Launcher/VaultCache/MetaHumanSample_5.7/data/Content/MetaHumans/`
**Inventory:** ~39 groom assets (18 hair, 6 eyebrows, 3 eyelashes, 12 beards)
**Total size (card LOD):** ~131 MB raw, ~40-60 MB compressed
**Character:** Ada (female) — FemaleHair/ with Hair, Helmets, GroomBinding subdirs

## Success Criteria

1. Unified editor with all customization categories in game-quality UI
2. Immersive 3D viewport with turntable, camera presets, fullscreen
3. 20+ real hair GLBs loading from R2 CDN with IndexedDB caching
4. Face sliders with region grouping (Upper/Mid/Lower/Jaw)
5. Expression wheel with smooth blend transitions
6. LOD switching for <2s time-to-interactive
7. All tests pass, health >= 6/7
