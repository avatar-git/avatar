# Cross-Pollination Analysis -- ux-excellence

> **Agent:** Cross-Pollination (Primitive 14)
> **Date:** 2026-03-30
> **Inputs:** 6 team reports, canary report, impact graph, blackboard
> **Teams cross-referenced:** SDK, 3D/Export, A11Y, UX/Frontend, Auth/Schema/Dashboard, Product Truth/ML

---

## Cross-Domain Contradictions

### Contradiction 1: WebGPU Claim -- 3D Team vs Truth Team vs Canary

- **3D Team (CHK-3D-0010):** AvatarViewport docstring claims "WebGPU renderer with automatic WebGL 2.0 fallback" but Canvas uses default R3F WebGL renderer. Calls the doc comment "a lie."
- **Truth Team (CHK-TRUTH-0045):** States "Three.js-based 3D viewport does use WebGPU when available via Three.js's WebGPURenderer. This claim is accurate for the rendering side."
- **Truth Team (CHK-TRUTH-0014):** The claim of "WebGPU and ONNX Runtime" processing is false because ML inference is not connected.

**Reconciliation:** The 3D team is correct for the current code -- R3F Canvas uses WebGL by default; no WebGPURenderer is configured. The truth team's claim appears to be aspirational rather than factual. The contradiction should be resolved in favor of the 3D team: the WebGPU claim is false for both rendering AND processing.

### Contradiction 2: Auth Quality -- Canary vs Auth Team

- **Canary Report (Risk: 4/10 for Auth):** "Decent coverage for an MVP."
- **Auth Team:** 6 CRITICAL findings including 16/20 unauthenticated routes, no RBAC enforcement, plaintext API keys, no dashboard auth.

**Reconciliation:** The canary's risk score was based on middleware file count, not operational analysis. The auth team's deep audit reveals the middleware exists but is mostly unapplied. Auth risk should be 8/10, not 4/10.

### Contradiction 3: Editor Components -- Canary vs UX Team

- **Canary Report (Risk: 5/10):** "CameraPresets exists -- contrary to the 'missing' hypothesis." "Editor lacks undo/redo."
- **UX Team:** Confirms CameraPresets exists BUT is not wired into anything. Confirms undo/redo IS implemented and working.

**Reconciliation:** Existence is not integration. The UX team is correct: 17 components exist but are orphaned. The canary missed the wiring gap. Undo/redo is implemented -- the canary was wrong about its absence.

### Contradiction 4: ExportDialog Accessibility -- A11Y Team vs 3D Team

- **A11Y Team (CHK-A11Y-0014):** ExportDialog lacks `role="dialog"`, focus trap, Escape handler.
- **3D Team (CHK-3D-0040):** ExportDialog (web) properly marks VRM/FBX as unavailable.
- **UX Team (CHK-UX-0007):** ExportDialog is not imported anywhere.

**Reconciliation:** All three are correct simultaneously. The web ExportDialog has correct format guards but broken accessibility, and it does not matter because it is never rendered. The component is well-guarded but inaccessible and orphaned -- three teams found three different problems with the same file.

### Contradiction 5: Pricing -- Dashboard vs Server

- **Auth Team (CHK-SEC-0046):** Dashboard shows Pro at $49/mo; server defaults Pro at $800/mo.

This is not a cross-team contradiction but a cross-codebase contradiction discovered by a single team. No other team flagged it because the billing code is outside their scope.

---

## Compounding Issues (ranked by severity)

### Compound 1: CRITICAL -- The Product Is Fundamentally Fake (Truth + UX + 3D + A11Y)

| Layer | Finding | Source |
|-------|---------|--------|
| ML Pipeline | Shape params are pseudo-random, not photo-derived | Truth CHK-TRUTH-0001 |
| ML Pipeline | Verification scores hardcoded (75/85/98.5) | Truth CHK-TRUTH-0002 |
| Capture Flow | Face detection silently accepts any image | Truth CHK-TRUTH-0003 |
| 3D Export | Morph target metadata claims `true`, deltas are epsilon | 3D CHK-3D-0019 |
| 3D Export | "2.4M polygons" stat is 80x inflated | Truth CHK-TRUTH-0012 |
| 3D Export | Quality tier selector has zero effect | 3D CHK-3D-0022 |
| UI | ProcessingChoreography shows "Verifying Identity" stage | Truth CHK-TRUTH-0019 |
| UI | ViewportOverlay defaults to 98.5% likeness | Truth CHK-TRUTH-0011 |
| UI | AvatarReveal animates a counter to the fake score | Truth CHK-TRUTH-0051 |
| Landing Page | Claims "photorealistic from a single selfie" | Truth CHK-TRUTH-0009 |
| Landing Page | Claims "52 ARKit Weights" | Truth CHK-TRUTH-0010 |
| Landing Page | Claims "Browser-Native ONNX Runtime" | Truth CHK-TRUTH-0014 |

**Compounding effect:** Each layer reinforces the deception. The pipeline generates fake data, the UI presents it as real with animated confidence, the landing page makes claims the code cannot deliver, and the export bakes false metadata into files consumed by downstream tools. A user encounters fabricated metrics at every touchpoint from capture to export.

**Severity: EXISTENTIAL.** This is not a bug -- it is a product truth gap that spans every team's domain.

### Compound 2: CRITICAL -- SDK Cannot Ship AND Docs Are Wrong (SDK + 3D + Truth)

| Issue | Source |
|-------|--------|
| SDK won't compile (3 TS errors) | SDK CHK-SDK-0001 |
| dist/ is stale (only protocol files) | SDK CHK-SDK-0056 |
| API_REFERENCE.md missing 15+ methods | SDK CHK-SDK-0037 |
| QUICKSTART.md uses wrong asset notation | SDK CHK-SDK-0039 |
| Example uses dead `@prodya/avatar-sdk` package name | SDK CHK-SDK-0042 |
| No SDK README.md | SDK CHK-SDK-0041 |
| MockAvatarClient missing 20+ methods | SDK CHK-SDK-0034 |
| video-utils.ts has wrong request() call signature | SDK CHK-SDK-0006 |
| streamJob leaks API key in URL | SDK CHK-SDK-0028 |

**Compounding effect:** A developer trying to integrate the SDK hits: (1) npm install gets a package with no README, (2) types don't compile, (3) docs reference wrong methods, (4) quickstart examples break at runtime, (5) mock client can't be used for testing, (6) the example file references a dead package name. Every layer of the developer experience is broken.

### Compound 3: CRITICAL -- Dashboard Is a Potemkin Village (Auth + UX + Truth)

| Issue | Source |
|-------|--------|
| Both dashboards use 100% hardcoded mock data | Auth CHK-SEC-0049/0050 |
| Neither dashboard has authentication | Auth CHK-SEC-0054 |
| API keys generated with Math.random() client-side | Auth CHK-SEC-0052 |
| Full API key strings exposed in client state | Auth CHK-SEC-0053 |
| Two separate dashboard implementations exist | Auth CHK-SEC-0051 |
| No Prisma migrations -- no database tables exist | Auth CHK-SEC-0039 |
| Stripe webhook handlers are stubs | Auth CHK-SEC-0045 |
| Pricing mismatch ($49 vs $800) | Auth CHK-SEC-0046 |

**Compounding effect:** There is no database, so the dashboard can only show fake data. There is no auth, so anyone can see the fake data. The fake data includes fake API keys generated with Math.random(). There are two copies of this Potemkin village. None of this can work until the schema is deployed.

### Compound 4: HIGH -- Orphaned Components Meet Broken Accessibility (UX + A11Y)

| Issue | Source |
|-------|--------|
| 17 premium components are orphaned | UX multiple CHK-UX-0001-0017 |
| ExportDialog has broken accessibility | A11Y CHK-A11Y-0014/0025/0040 |
| ProcessingChoreography has no aria-live | A11Y CHK-A11Y-0036 |
| SkinToneSlider has no keyboard access | A11Y CHK-A11Y-0012/0024 |
| AvatarReveal has no focus management | A11Y CHK-A11Y-0041 |
| page.tsx uses inline fallbacks instead | UX CHK-UX-0001-0008 |

**Compounding effect:** The A11Y team audited components that are not even rendered. When these components ARE wired in, they will introduce accessibility regressions. The current inline implementations in page.tsx also lack accessibility, so the app is inaccessible both with and without the premium components. Wiring them in should happen simultaneously with fixing their a11y issues.

### Compound 5: HIGH -- Build Broken Everywhere (Canary + SDK + 3D)

| Issue | Source |
|-------|--------|
| `pnpm typecheck` fails (SDK TS errors) | Canary |
| `pnpm build` fails (missing framer-motion in server) | Canary |
| SDK dist/ is stale | SDK CHK-SDK-0056 |
| @gltf-transform deps installed but never imported | 3D CHK-3D-0032 |
| 2 test files fail (missing uuid, missing env var) | Canary |

**Compounding effect:** No CI can pass. No package can be published. No deployment can succeed. All downstream fixes are blocked by build health.

### Compound 6: HIGH -- Security Is Swiss Cheese (Auth + SDK)

| Issue | Source |
|-------|--------|
| 16/20 API routes lack auth middleware | Auth CHK-SEC-0023 |
| No RBAC enforcement despite roles being stored | Auth CHK-SEC-0027 |
| CORS wildcard allows any Vercel app | Auth CHK-SEC-0035 |
| SDK streamJob leaks API key in URL | SDK CHK-SDK-0028 |
| Legacy plaintext API keys in User table | Auth CHK-SEC-0011 |
| Tenant guard utilities exist but never called | Auth CHK-SEC-0024 |
| Key permissions stored but never validated | Auth CHK-SEC-0028 |
| All security stores are in-memory (lost on restart) | Auth CHK-SEC-0068 |

**Compounding effect:** The server is wide open AND the SDK leaks credentials. Even if you fix the server auth, the SDK sends keys in URLs. Even if you fix the SDK, the server has no RBAC. The security layers that DO exist (TenantGuard, permissions, rate limiting) are orphaned utilities -- they exist as code but never run.

---

## Systemic Patterns

### Pattern 1: "Code Exists But Is Not Connected" (ALL 6 TEAMS)

This is the dominant pattern across the entire codebase. Well-engineered components exist at every layer but are not wired into the execution path.

| Domain | Disconnected Code | Teams |
|--------|-------------------|-------|
| ML Pipeline | DECA encoder, ArcFace, DreamID, TieredVerifier, AvatarPipeline class | Truth |
| Frontend | 17 premium components (ProcessingChoreography, AvatarReveal, ExportDialog, etc.) | UX |
| 3D/Export | VRM exporter (631 LOC), AvatarExporter config flags, quality tiers | 3D |
| Auth | TenantGuard utilities, RBAC roles, API key permissions, rate limiter | Auth |
| SDK | video-utils.ts, pulse-activator.ts, batch client (strips images) | SDK |
| A11Y | Premium components have partial a11y but are never rendered | A11Y |

**Root cause:** The project appears to have been built in layers -- infrastructure was written before integration. Each package works internally but the "last mile" wiring to the user-facing hooks/pages was never completed.

### Pattern 2: "Fabricated Metrics and Decorative UI" (Truth + 3D + UX + Auth)

| Fabrication | Location |
|-------------|----------|
| Verification scores (75/85/98.5) | useAvatarPipeline.ts |
| Face detection (always true) | SinglePhotoCapture.tsx |
| Polygon count (2.4M vs ~10K) | ExportDialog.tsx |
| Quality tiers (no effect) | ExportDialog.tsx |
| Morph target metadata (claims true, is fake) | page.tsx |
| WebGPU claim (uses WebGL) | AvatarViewport.tsx |
| "52 ARKit Weights" (empty blendshape map) | Landing page |
| Gaussian splatting toggle (no implementation) | ViewportOverlay.tsx |
| Dashboard data (100% hardcoded) | Both dashboards |
| API keys (Math.random()) | Dashboard ApiKeys page |
| AvatarExporter config flags (accepted, ignored) | exporter.ts |

**Pattern:** The UI consistently promises more than the code delivers. This spans product metrics, technical capabilities, export features, and developer tools.

### Pattern 3: "Stale Branding / Dual Identity" (SDK + 3D + Auth)

| Artifact | Stale Reference |
|----------|-----------------|
| Example file | `@prodya/avatar-sdk`, `PRODYA_API_KEY` |
| Scaffolder directory | `packages/create-prodya-app/` |
| User schema | Legacy `orgId`, `orgRole`, `apiKey`, `plan` fields |
| Auth middleware | Two implementations (Express SHA256 vs Next.js plaintext) |
| Dashboards | Two implementations with overlapping scope |
| Export dialogs | Three implementations with inconsistent behavior |

**Pattern:** A brand migration from "Prodya" to "Morphaze" is incomplete. Simultaneously, architectural duplication exists with multiple implementations of the same feature (auth, dashboard, export dialog) that have diverged.

### Pattern 4: "No Reduced-Motion / Animation Safety" (A11Y + UX + 3D)

- 10 CSS keyframe animations with zero `prefers-reduced-motion` support (A11Y)
- Heavy Framer Motion usage across 27+ files with no `useReducedMotion()` (A11Y)
- Hover transforms on all interactive elements (A11Y)
- Dual rotation conflict in 3D viewport (3D CHK-3D-0007)
- ProcessingChoreography has 8 orbiting particles (A11Y CHK-A11Y-0005)
- AvatarReveal has 2.5s multi-phase choreography (A11Y CHK-A11Y-0006)

This is a legal liability under ADA/EAA and affects every animated component.

### Pattern 5: "Phantom Dependencies" (SDK + 3D)

- `@gltf-transform/core`, `/extensions`, `/functions` in two package.json files, never imported (3D)
- `@morphaze/render` not in SDK dependencies despite being imported (SDK)
- `framer-motion` missing from server package despite being imported (Canary)

Dependencies are both missing where needed and present where unused.

---

## Critical Dependency Chains

### Chain 1: Build -> Everything

```
Fix SDK TS errors (pulse-activator.ts, client.ts)
  + Fix framer-motion dep in server
    -> pnpm typecheck PASSES
    -> pnpm build PASSES
      -> SDK dist/ can be rebuilt
        -> SDK can be published to npm
          -> Developer docs can be verified
          -> Scaffolder templates can be tested
      -> apps/web can be deployed
        -> UX fixes can be verified
        -> A11Y fixes can be tested
        -> Export pipeline can be validated
```

**Conclusion:** Build fixes are the universal prerequisite. Nothing else can be validated until typecheck and build pass.

### Chain 2: Schema -> Auth -> Dashboard -> Billing

```
Run Prisma migrate (create tables)
  -> Apply requireApiKey middleware globally
    -> Implement RBAC middleware
      -> Wire dashboard to real API endpoints
        -> Complete Stripe webhook handlers
          -> Resolve pricing inconsistency
```

Each step requires the previous. You cannot wire the dashboard to APIs if there is no database. You cannot enforce RBAC if routes are unauthenticated.

### Chain 3: ML Models -> Pipeline -> Metrics -> UI

```
Host DECA ONNX model on R2
  + Host ArcFace ONNX model on R2
    -> Connect DECACoarseEncoder to useAvatarPipeline
      -> Replace pseudo-random shape params with real inference
        -> Connect ArcFace identity encoder
          -> Replace hardcoded verification scores
            -> Fix ViewportOverlay default score
            -> Fix AvatarReveal counter
            -> Fix VerificationBadge
              -> ProcessingChoreography "Verifying Identity" becomes real
```

### Chain 4: Component Wiring -> A11Y Fixes

```
Wire orphaned components into page.tsx
  (ProcessingChoreography, AvatarReveal, ExportDialog, etc.)
    -> Fix their a11y issues simultaneously:
      - Add prefers-reduced-motion to all animations
      - Add dialog role + focus trap to ExportDialog
      - Add aria-live to ProcessingChoreography
      - Add focus management to AvatarReveal
```

Do NOT wire components first then fix a11y later -- that introduces regressions to users.

---

## Hidden Risks

### Risk 1: InsightFace Commercial License (Only visible from Truth + ML context)

The ArcFace model used by the identity encoder is listed in `NON_COMMERCIAL_MODELS`. A runtime guard exists, but if the ML pipeline is connected for production, Morphaze needs an InsightFace commercial license. No team flagged this as a blocker because the ML pipeline is not yet connected. It becomes a blocker the moment DECA + ArcFace integration begins.

### Risk 2: Batch Pipeline Is Silently Broken (Only visible from SDK + 3D context)

`AvatarBatchClient.submitBatch()` strips image data and only sends `imageCount` metadata to the server. Combined with the server-side batch endpoint lacking auth middleware, the entire batch pipeline is both insecure and non-functional. No individual team raised this to CRITICAL because batch is seen as a secondary feature, but enterprise customers expect batch processing.

### Risk 3: Export Files Will Mislead Downstream Tools (3D + Truth combined)

GLB files produced by the export pipeline contain:
- `morphTargetGeometryIncluded: true` (false -- deltas are epsilon)
- 3 morph targets that produce zero visible deformation
- A FLAME mesh that does not match the user's face
- 512x512 texture regardless of quality selection

Any downstream tool (Unity, Blender, VSeeFace) consuming these GLBs will get a generic face with broken metadata. Enterprise customers importing these into production pipelines will discover the files are unusable. This is a trust-destroying experience that no single team fully scoped.

### Risk 4: In-Memory State Loss in Production (Auth only, but affects all)

Canonical identity store, audit logs, replay protection, dead-letter queue, and rate limit fallback are all in-memory. A single server restart loses:
- All active identity sessions
- The security audit trail
- Webhook delivery retries in progress
- Rate limit state (temporary unlimited access after restart)

This is invisible in development but catastrophic in production, especially under load.

### Risk 5: Next.js vs Express Auth Inconsistency Creates a Bypass Path

The Express server correctly hashes API keys with SHA256 before lookup. The Next.js middleware looks up raw plaintext keys. If both systems are deployed and share a database, keys created through Express (hashed) cannot be used through Next.js (expects plaintext), and vice versa. This creates a split-brain auth system.

### Risk 6: shapedirs Memory Layout May Be Wrong (Truth)

The hook indexes shapedirs as param-major (`shapedirs[i * NUM_VERTS * 3 + v]`) while the FLAME model class uses vertex-major (`shapedirs[(vi * 3 + axis) * N_S + d]`). If the pseudo-random pipeline is replaced with real DECA output, and the binary layout does not match the hook's indexing, the mesh will be garbled. This bug is latent because the current random params produce an undetectably wrong mesh anyway.

---

## Priority Reconciliation

### Area: ML Pipeline Priority

- **Truth Team:** P0 -- connect DECA before any public launch
- **Canary:** P0 -- "wire DECA inference to close the product truth gap (2-4 days)"
- **UX Team:** Not flagged (scope limited to frontend)
- **3D Team:** Not flagged directly (scope limited to export)

**Reconciliation:** All teams that examined ML agree: P0. The UX and 3D teams did not examine the pipeline but their findings (fake metrics, decorative UI) are symptoms of this root cause.

### Area: A11Y Priority

- **A11Y Team:** Sprint 1 critical -- reduced-motion, dialog a11y, screen reader support
- **Canary:** P2 -- "0.5 days"
- **UX Team:** Priority 3 (polish)

**Reconciliation:** The A11Y team is correct about severity; the canary and UX team underestimate it. Motion safety is a legal liability (ADA/EAA), not polish. **Elevate to Wave 2** alongside security fixes, not Wave 3/4.

### Area: Orphaned Component Wiring

- **UX Team:** Priority 1 -- "Critical (Orphaned Premium Components)"
- **A11Y Team:** Not addressed (audited the components as-is)
- **3D Team:** Noted inconsistency across export UIs

**Reconciliation:** Component wiring is Priority 1 for UX, BUT must be done simultaneously with a11y fixes to avoid introducing regressions. Bundle as a single work stream.

### Area: Dashboard

- **Auth Team:** P0 (wire to real APIs)
- **Canary:** P3 (consolidation)
- **UX Team:** Not prioritized

**Reconciliation:** Dashboard cannot be wired until the database exists (Prisma migration). It is P0 in terms of blocking real usage but blocked by schema deployment. Effective priority: Wave 2 (after build + schema).

---

## Recommended Execution Wave Order

### Wave 0: Build Health (1-2 hours) -- BLOCKS EVERYTHING

| Task | Source | Effort |
|------|--------|--------|
| Fix `pulse-activator.ts` deep import (inline the type or fix import path) | SDK REM-SDK-0001 | 15min |
| Fix `client.ts` Uint8Array/BlobPart type error | Canary | 15min |
| Add `framer-motion` to `@morphaze/avatar-server` dependencies | Canary | 5min |
| Fix `unreal-worker.ts` missing `uuid` module | Canary | 5min |
| Add `TOOL_TOKEN_SECRET` to `.env.example` | Canary | 5min |
| Remove phantom `@gltf-transform` deps from 2 package.json files (or keep for Wave 3) | 3D REM-3D-003 | 5min |
| Run `pnpm typecheck` and `pnpm build` to verify green | All | 10min |

**Exit criteria:** `pnpm typecheck` passes. `pnpm build` passes. `pnpm test:run` has 0 infra failures.

### Wave 1: Product Truth (2-5 days) -- THE CORE PROBLEM

| Task | Source | Effort |
|------|--------|--------|
| Host DECA ONNX model on R2/CDN | Truth CHK-TRUTH-0015 | 2h |
| Host ArcFace ONNX model on R2/CDN | Truth CHK-TRUTH-0005 | 2h |
| Connect `DECACoarseEncoder` to `useAvatarPipeline.processPhoto()` | Truth CHK-TRUTH-0001/0004 | 8h |
| Replace pseudo-random shape params with DECA inference output | Truth CHK-TRUTH-0001 | 4h |
| Connect `TieredVerifier` / ArcFace for real verification scores | Truth CHK-TRUTH-0002/0005/0006/0007 | 8h |
| Fix face detection fallback to NOT silently accept non-faces | Truth CHK-TRUTH-0003 | 2h |
| Fix GLB morph target metadata to `morphTargetGeometryIncluded: false` | 3D REM-3D-001 | 30min |
| Fix "2.4M polygons" to actual count | Truth CHK-TRUTH-0012 | 15min |
| Remove or correct ViewportOverlay 98.5% default | Truth CHK-TRUTH-0011 | 15min |
| Correct or qualify landing page claims (photorealistic, 52 ARKit, ONNX Runtime) | Truth CHK-TRUTH-0009/0010/0014 | 1h |
| Remove Gaussian splatting toggle | Truth CHK-TRUTH-0022 | 15min |
| Remove or grey out decorative quality tiers in ExportDialog | 3D REM-3D-007 | 30min |

**Exit criteria:** Avatar visually resembles the user. Verification score reflects real similarity. No fabricated metrics in UI.

### Wave 2: Security + Auth + Schema (1-2 weeks)

| Task | Source | Effort |
|------|--------|--------|
| Run `npx prisma migrate dev` -- deploy schema | Auth CHK-SEC-0039 | 2h |
| Apply `requireApiKey` globally to Express routes | Auth CHK-SEC-0023 | 4h |
| Implement RBAC middleware (check `req.permissions`) | Auth CHK-SEC-0027/0028 | 8h |
| Hash legacy `User.apiKey`, migrate Next.js auth to SHA256 | Auth CHK-SEC-0009/0011 | 4h |
| Add auth gate to both dashboards | Auth CHK-SEC-0054 | 4h |
| Fix SDK `streamJob` API key leak (use stream token) | SDK REM-SDK-0016 | 4h |
| Narrow CORS from `*.vercel.app` wildcard | Auth CHK-SEC-0035 | 2h |
| Wire dashboard to real API endpoints (keys, usage) | Auth CHK-SEC-0049/0050 | 12h |
| Fix pricing inconsistency ($49 vs $800) | Auth CHK-SEC-0046 | 1h |
| Add `prefers-reduced-motion` global CSS override | A11Y CHK-A11Y-0001/0002 | 1h |
| Add `useReducedMotion()` to all Framer Motion components | A11Y CHK-A11Y-0005/0006 | 4h |
| Guard FBX export across all 3 export UIs | 3D REM-3D-002 | 2h |
| Add R3F error boundary | 3D REM-3D-005 | 2h |

**Exit criteria:** Database deployed. All routes authenticated. RBAC enforced. Dashboard shows real data. No motion safety violations. No unguarded export formats.

### Wave 3: SDK + Developer Experience (3-5 days)

| Task | Source | Effort |
|------|--------|--------|
| Fix `video-utils.ts` request() call signature | SDK REM-SDK-0003 | 1h |
| Create shared `IAvatarClient` interface | SDK REM-SDK-0010 | 4h |
| Add 20+ missing methods to MockAvatarClient | SDK REM-SDK-0011 | 4h |
| Create SDK README.md | SDK REM-SDK-0006 | 2h |
| Update API_REFERENCE.md with 15+ missing methods | SDK REM-SDK-0013 | 4h |
| Fix QUICKSTART.md asset notation | SDK REM-SDK-0014 | 15min |
| Fix example file branding (`@prodya` -> `@morphaze`) | SDK REM-SDK-0005 | 15min |
| Rename scaffolder directory | SDK REM-SDK-0020 | 15min |
| Populate or remove nextjs template | SDK REM-SDK-0021 | 4h |
| Rebuild and publish SDK | SDK REM-SDK-0004 | 1h |
| Complete Stripe webhook handlers | Auth CHK-SEC-0045 | 8h |
| Move in-memory stores (DLQ, audit, replay) to Prisma | Auth CHK-SEC-0068 | 8h |

**Exit criteria:** SDK compiles, has accurate docs, mock client matches real client. Developer can go from `npm install` to working avatar in under 10 minutes.

### Wave 4: UX + A11Y Polish (1-2 weeks)

| Task | Source | Effort |
|------|--------|--------|
| Wire ProcessingChoreography + AvatarReveal into page.tsx | UX REM-UX-001/002 | 2h |
| Wire ExportDialog + ExportProgress into export flow | UX REM-UX-007/008 | 3h |
| Wire editor components (CameraPresets, SkinToneSlider, HairColorPicker, etc.) | UX REM-UX-019 | 4h |
| Add dialog ARIA + focus trap to ExportDialog (simultaneously with wiring) | A11Y CHK-A11Y-0014/0025/0040 | 2h |
| Add aria-live regions to ProcessingChoreography + ExportProgress | A11Y CHK-A11Y-0035/0036 | 2h |
| Fix SkinToneSlider keyboard + ARIA (simultaneously with wiring) | A11Y CHK-A11Y-0012/0024 | 1h |
| Add focus management to AvatarReveal | A11Y CHK-A11Y-0041 | 30min |
| Add URL-based routing (browser back button) | UX REM-UX-009 | 4h |
| Add mobile editor UI | UX REM-UX-010 | 3h |
| Fix landing page i18n (70% hardcoded English) | UX REM-UX-011 | 3h |
| Fix dead buttons (Pro Trial, Contact Sales) and footer links | UX REM-UX-012/013 | 1h |
| Implement color/switch ARIA patterns for pickers and toggles | A11Y multiple | 4h |
| Improve color contrast for muted text | A11Y CHK-A11Y-0031/0032 | 1h |
| Fix dual rotation conflict in viewport | 3D REM-3D-008 | 30min |
| Wire VRM exporter behind premium flag | 3D REM-3D-009 | 2h |
| Consolidate dashboards (recommend: keep apps/web, remove packages/dashboard) | Auth CHK-SEC-0051 | 4h |
| Add real translations for non-en/ar locales | UX REM-UX-020 | 8h |
| Design token migration (replace hardcoded hex) | A11Y CHK-A11Y-0043 | 8h |
| Responsive editor layout for tablets | A11Y CHK-A11Y-0046 | 4h |

**Exit criteria:** Premium components rendered and accessible. Browser navigation works. Mobile experience complete. All WCAG AA critical items resolved.

---

## Unified Finding Count Summary

| Team | Critical | High | Medium | Low/Info | Total Checks | Fail | Pass |
|------|----------|------|--------|----------|-------------|------|------|
| Product Truth / ML | 3 | 11 | 14 | 27 | 55 | 36 | 19 |
| SDK / Developer Experience | 18 FAIL | 7 WARN | -- | -- | 46 | 18 | 21 |
| 3D / Export | 7 FAIL | -- | -- | -- | 40 | 7 | 21 |
| A11Y / Design System | 8 | 16 | 14 | 7 | 52* | 45 | 7 |
| UX / Frontend | 8 FAIL | 14 WARN | -- | -- | 70 | 8 | 40+ |
| Auth / Schema / Dashboard | 6 | 6 | ~10 | ~5 | 68 | 28+ | 24+ |
| **Cross-Domain Totals** | **~50** | **~54** | **~38** | **~39** | **~331** | **~142** | **~132** |

*Note: Team counting methods vary (some use CRITICAL/HIGH/MEDIUM/LOW, others use FAIL/WARN/PASS). Numbers are approximate aggregates.*

### Top-Level Summary

- **5 cross-domain contradictions** identified and reconciled
- **6 compounding issue chains** ranked by severity (1 existential, 2 critical, 3 high)
- **5 systemic patterns** spanning 3+ teams each
- **4 critical dependency chains** defining execution order
- **6 hidden risks** visible only from the cross-team perspective
- **4 priority conflicts** reconciled between teams
- **5 execution waves** recommended (Wave 0 through Wave 4)

The single most important insight: **the codebase is approximately 70% complete but 5% integrated.** Well-engineered modules exist at every layer -- ML inference, identity verification, 3D export, auth middleware, developer SDK, premium UI components. The work remaining is almost entirely integration and truth-telling, not new feature development.

---

*Generated by Cross-Pollination Agent (Primitive 14) for the Morphaze ux-excellence swarm.*
