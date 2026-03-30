# Morphaze Swarm Findings Ledger

> **Generated:** 2026-03-30 | **Teams Reported:** 16/20 | **Phase:** 1 Diagnosis Complete

---

## SEVERITY CLASSIFICATION

### S0: SECURITY EMERGENCY (Rotate Immediately)

| # | Finding | Evidence | Team |
|---|---------|----------|------|
| S0-1 | **Production secrets committed to git** — Supabase service role key, PostgreSQL password, R2 secret key, HF token, Stripe key, Mistral key, Vercel AI Gateway key | `.env` lines 16-90, `.env.r2`, `apps/web/.env.local` | T4 |

### S1: PRODUCT TRUTH FAILURES (False Claims)

| # | Finding | Evidence | Team |
|---|---------|----------|------|
| S1-1 | **Shape parameters are pseudo-random**, not photo-derived. Avatar does not look like the user. | `useAvatarPipeline.ts:182-193` — seeded hash, not ONNX inference | T1,T5,T11 |
| S1-2 | **"669 Blendshapes" claim is FALSE** for browser exports. Only 52 ARKit weights as JSON metadata, zero morph target geometry. | `ExportDialog.tsx:69`, `page.tsx:82-83` — userData only | T2,T3 |
| S1-3 | **"713 Joints" claim is FALSE**. Zero skeleton exported in browser GLB. | `ExportDialog.tsx:70`, `page.tsx` — no SkinnedMesh | T2 |
| S1-4 | **Verification scores hardcoded** (75%/85%/98.5%), not computed from actual likeness analysis. | `useAvatarPipeline.ts:672` — mode-based constants | T1,T5,T11 |
| S1-5 | **Face detection stub** — `setFaceDetected(true)` hardcoded, MediaPipe never called in Quick mode. | `SinglePhotoCapture.tsx:27` | T1,T11 |
| S1-6 | **ARKit blendshape weights are provisional** hand-crafted approximations, marked `provisional: true` in export metadata. | `flame-blendshape.ts:104-218` — hardcoded matrix | T3 |
| S1-7 | **"WebGPU Accelerated" misleading** — refers to Three.js rendering, not ML inference (which doesn't run). | `page.tsx:218`, `fallback-strategy.ts` | T5 |

### S2: CRITICAL FUNCTIONALITY GAPS

| # | Finding | Evidence | Team |
|---|---------|----------|------|
| S2-1 | **GLB export missing morph target geometry and skeleton** — valid mesh + texture but no animation rig. | `page.tsx:37-103` — plain THREE.Mesh, no morphAttributes | T2 |
| S2-2 | **VRM export is dead code** — full VRMExporter class exists but zero callsites from UI. | `vrm-exporter.ts` exists, never imported | T2 |
| S2-3 | **FBX export doesn't exist** — UI button with zero backend code. | No FBXExporter anywhere in codebase | T2 |
| S2-4 | **Draco compression toggle decorative** — toggle state never read or passed to exporter. | `ExportDialog.tsx:73,236` — state ignored | T2 |
| S2-5 | **Auth middleware fail-open bypass** — constructs fake orgId from key prefix when DB unavailable. | `auth.ts:88-96` — silently passes | T4 |
| S2-6 | **No auth UI exists** — no login, signup, password reset, or logout pages despite Supabase being configured. | Zero files in `app/(auth)/` | T4 |
| S2-7 | **Vercel build filter targets wrong package** — `@prodya/avatar-web` vs actual `@morphaze/avatar-web`. | `vercel.json:5` | T9 |
| S2-8 | **Editor color/appearance panels are UI-only mockups** — SkinTone, HairColor, EyeColor components exist but are never imported or wired to pipeline. | Components not imported in editor flow | T12 |

### S3: HIGH-PRIORITY QUALITY GAPS

| # | Finding | Evidence | Team |
|---|---------|----------|------|
| S3-1 | **Manrope font never loaded** — `font-[Manrope]` used 36 times but font not imported via next/font. | `layout.tsx` only imports Inter | T8 |
| S3-2 | **Muted text (#64748B) fails WCAG AA** — ~4.2:1 ratio, needs 4.5:1 minimum. | `globals.css` `--color-text-muted` | T8 |
| S3-3 | **No environment map in 3D viewport** — `envMapIntensity=0.6` set but no envMap loaded. Biggest visual quality gap. | `AvatarViewport.tsx:109` | T6 |
| S3-4 | **Post-processing implemented but not wired** — Bloom/DoF/compositing exist but never added to render loop. | `post-processing.ts` disconnected | T6 |
| S3-5 | **Glass-panel class used by only 3 of 25+ components** — most roll their own backdrop-blur with inconsistent values. | Components use ad-hoc blur values | T8 |
| S3-6 | **10 of 12 language translations are English stubs** — only en + ar have real translations. | `i18n.tsx:266-269` — fallback fill | T13 |
| S3-7 | **~50 hardcoded English strings bypass i18n** — processing states, export labels, error messages. | page.tsx, ExportDialog, ExportProgress | T13 |
| S3-8 | **Documentation describes stubs as production-ready** — conform, deep stack, billing use setTimeout mocks. | PRODUCTION-IMPLEMENTATION-BLUEPRINT.md | T19 |
| S3-9 | **No rate limiting on public APIs**. | API routes lack rate limit middleware | T4 |
| S3-10 | **Session tokens in URL query params** — logged in browser history and referrer headers. | `session/route.ts:86` | T4 |
| S3-11 | **Zero unit tests in 15+ packages**, no E2E tests, no ESLint config. | Only integration/smoke tests exist | T15 |
| S3-12 | **WebGL memory leaks** — geometry and texture never disposed on unmount in R3F viewport. | `AvatarViewport.tsx` useMemo without cleanup | T6 |
| S3-13 | **Root README uses old branding** (`@prodya` not `@morphaze`). | README.md | T19 |
| S3-14 | **No developer getting-started guide**, zero package-level READMEs. | 0/14 packages have README | T19 |

---

## WHAT'S GENUINELY PRODUCTION-QUALITY

| Component | Quality | Evidence | Team |
|-----------|---------|----------|------|
| FLAME forward pass math | Excellent | Port from vendor FLAME_PyTorch, validated with tests | T1 |
| Texture projection (barycentric UV) | Good | Real rasterization algorithm, 5-50ms at 512x512 | T1 |
| 3D skin/eye/hair materials | Good (75-90% MetaHuman) | Correct PBR values, Fresnel SSS, Kajiya-Kay | T6 |
| Studio lighting setup | Professional | 3-point (key/fill/rim) with correct color temps | T6 |
| Service worker + IndexedDB caching | Excellent | 3-layer cache, 1-year immutable headers | T17 |
| R2 asset pipeline | Production-ready (8/10) | SHA-256 verification, zero-egress, offline-capable | T17 |
| Browser-first architecture | Sound | $0 server cost for default flow | T7 |
| Security infrastructure | Good | RLS, tenancy guards, timing-safe tokens, SHA-256 key hashing | T4 |
| Undo/redo system | Complete | 50 snapshots, IndexedDB persistence | T12 |
| Face shape sliders | Functional | Real-time FLAME PCA deformation, 5-10ms updates | T12 |
| UI flow (end-to-end) | Working | Capture→process→edit→export completes | T11 |
| SDK client API | 95% accurate | Methods match code, error handling correct | T19 |
| Smoke/integration tests | Solid (95 cases) | Browser-first guards, security, FLAME validation | T15 |
| FLAME model data files | All present (~11 MB) | v_template, shapedirs, exprdirs, faces, masks, UVs | T17 |

---

## STRATEGIC ASSESSMENT

### The Honest Product Today
A browser-native FLAME mesh generator that:
1. Takes your photo and texture-projects it onto a 3D head mesh (REAL)
2. Lets you customize face shape with 6 PCA sliders in real-time (REAL)
3. Renders with near-MetaHuman quality PBR materials (REAL)
4. Exports as a valid GLB file (REAL, but basic — no morphs/skeleton)
5. Works offline after first load with zero server cost (REAL)
6. Produces provisional ARKit 52 blendshape weights as metadata (REAL but approximate)

### The Gap
The avatar **doesn't look like the user** because shape parameters are random, not learned from the photo. This is the single biggest product truth issue.

### The Path to Competitive
1. Wire DECA ONNX inference (models exist, loader exists, just not connected) — avatar looks like user
2. Add environment map + post-processing — viewport quality jumps 15-20%
3. Fix landing page claims — remove false numbers, qualify provisional features
4. Fix Vercel build filter — enables deployment
5. Rotate secrets — enables safe deployment
