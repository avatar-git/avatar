# Swarm Blackboard — UX Studio

## Signals

- [CANARY] Rendering shaders are production-quality (skin SSS, eye parallax, hair anisotropic) — backend is READY
- [CANARY] TWO parallel editor UIs — must unify apps/web (beautiful, incomplete) + packages/editor-web (ugly, complete)
- [CANARY] Hair/clothing GLBs = ZERO. Empty arrays. This is the #1 content blocker
- [CANARY] Viewport directory is EMPTY — needs full implementation
- [CANARY] 57 customization params vs Avaturn 200+ vs MetaHuman 400+
- [COMPETITOR] MetaHuman uses Pixel Streaming (server GPU) — we use client GPU (advantage: no server cost)
- [COMPETITOR] Avaturn uses Three.js + mesh cards for hair — same approach we should use
- [COMPETITOR] Key pattern: thumbnail grids for assets, sliders for fine-tuning
- [UE5] 39 groom assets found locally at /Users/Shared/UnrealEngine/...MetaHumanSample_5.7/
- [UE5] Card-based LOD 2-3 = ~40-60MB total compressed — feasible for CDN
- [UE5] Extraction via UE5 Python API → FBX → Blender → GLB pipeline
- [UE5] 4-tier cache: GPU → IndexedDB → Service Worker → R2 CDN

## Knowledge

- Stitch design files exist: character-editor.html, wardrobe-catalog.html — use as reference
- Ada MetaHuman has: Hair_S_Coil, Eyebrows_M_Thin, Eyelashes_L_SlightCurl, Peachfuzz_M_Thin
- FemaleHair has: Hair/, Helmets/ (LOD5-7), GroomBinding/ subdirs
- hair.ts shader already supports: grayscale→color ramp, GGX anisotropic, alpha blending
