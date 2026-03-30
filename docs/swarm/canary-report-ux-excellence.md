# Canary Report -- ux-excellence

> **Date:** 2026-03-30 | **Repo:** /Volumes/Desktop2/Avatar/Avatar | **Branch:** main
> **Agent:** Canary Scout (Primitive 11) | **Slug:** ux-excellence
> **Prior Report:** `canary-report-avatar.md` (2026-03-29) -- findings cross-referenced below

---

## Health Baseline

| Check | Status | Details |
|-------|--------|---------|
| `pnpm typecheck` | FAIL | `@morphaze/avatar-sdk` fails: 3 TS errors (Uint8Array/BlobPart incompatibility in `client.ts`, missing module `@morphaze/render/src/pulse-state` in `pulse-activator.ts`). 0/7 tasks succeeded. |
| `pnpm build` | FAIL | `@morphaze/avatar-server` fails: missing `framer-motion` module in 3 avatar component files (`Avatar.tsx`, `AvatarBadge.tsx`, `AvatarGroup.tsx`). Prisma generates successfully but build halts. 0/5 tasks succeeded. |
| `pnpm test:run` | PARTIAL | 8/10 test files pass (94 tests pass). 2 files fail: (1) `unreal-worker.ts` missing `uuid` module, (2) `tool-gateway.test.ts` requires `TOOL_TOKEN_SECRET` env var. |

**Verdict:** The project cannot typecheck or build. Tests mostly pass but 2 infrastructure failures remain.

---

## Repo Metrics

| Metric | Value |
|--------|-------|
| Total `.ts`/`.tsx` files (apps/ + packages/) | 3,534 |
| Total lines of code in `apps/web/src/` | ~11,115 |
| Packages in `packages/` | 17 |
| Component dirs/files in `apps/web/src/components/` | 10 (6 dirs: capture, catalog, editor, export, stitch-designs, ui; 3 standalone files: AvatarReveal, AvatarViewport, ProcessingChoreography) |
| Editor components | 9 files, 950 LOC |
| Capture components | 9 files, 1,235 LOC |
| Export components | 2 files, 526 LOC |
| UI utility components | 4 files (EmptyState, ErrorRecovery, LanguageSelector, PremiumSlider) |
| Catalog components | 4 files (AssetCard, AssetCatalog, AssetFilter, ColorPickerPanel) |
| Stitch design HTMLs | 4 files (capture-studio, character-editor, export-modal, wardrobe-catalog) |

---

## Risk Scan (per area, 0-10 score)

### 1. Landing Page (`apps/web/src/app/page.tsx`) -- Risk: 6/10
- Large monolithic file (18K+ tokens). Contains the entire app flow: hero, capture, processing, editor, export.
- Uses lazy loading for AvatarViewport (good).
- Inline GLB export function -- should be extracted.
- All pipeline stages are in a single page component. No routing to sub-pages.
- **UX concern:** Single-page architecture means no URL-based navigation, no back button support, no deep-linking to editor/export.

### 2. Design System (`apps/web/src/app/globals.css`) -- Risk: 3/10
- Well-structured 527-line design system with clear sections.
- Coherent dark glassmorphic theme with consistent token naming.
- Includes: color tokens, glass effects, animations, button system, badges, skeleton loading, text gradients.
- Accessibility: `focus-visible` styles present (good).
- **Minor concern:** No light mode tokens. No responsive breakpoint tokens. No motion-reduce media query.

### 3. Dashboard (`apps/web/src/app/dashboard/` + `packages/dashboard/`) -- Risk: 5/10
- Dashboard page exists at `apps/web/src/app/dashboard/page.tsx`.
- Separate dashboard package at `packages/dashboard/` with its own App, components, pages.
- **UX concern:** Unclear relationship between the two dashboard implementations. Potential code duplication.

### 4. Editor Components (`apps/web/src/components/editor/`) -- Risk: 5/10
- 9 components, 950 LOC total. Coverage: body proportions, camera presets, category nav, editor layout, eye color, hair color, properties panel, skin tone, viewport overlay.
- CameraPresets exists (161 LOC) -- contrary to the "missing" hypothesis.
- **UX concern:** Components are relatively thin (60-195 LOC each). Editor lacks undo/redo, preset system, or history.

### 5. Capture Components (`apps/web/src/components/capture/`) -- Risk: 7/10
- 9 components, 1,235 LOC. Covers: single photo, three photos, ultra 360, description-based, webcam feed, progress ring, mode tabs, quality indicator, verification badge.
- **Critical (from prior report):** Face detection is hardcoded (`setFaceDetected(true)`). Verification scores are fake (75%/85%/98.5%). These are user-visible lies.
- **UX concern:** WebcamFeed.tsx is only 52 LOC -- likely a thin wrapper without error handling for permission denied, camera not found, etc.

### 6. Export Components (`apps/web/src/components/export/`) -- Risk: 6/10
- 2 components only (ExportDialog 311 LOC, ExportProgress 215 LOC).
- **UX concern:** GLB export is inline in page.tsx, not in the export module. Export lacks VRM format support despite being mentioned in schema. No batch export.

### 7. 3D Viewport (`apps/web/src/components/AvatarViewport.tsx`) -- Risk: 4/10
- 179 LOC. Clean R3F implementation with proper Three.js setup.
- Studio lighting (5 lights + environment), orbit controls, auto-rotation, shadow.
- Physical material with clearcoat/sheen for skin appearance.
- Proper resource cleanup (geometry + texture disposal).
- **Minor concerns:** No loading state for the Canvas. No WebGL fallback message. No error boundary around R3F.

### 8. i18n (`apps/web/src/lib/i18n.tsx`) -- Risk: 4/10
- 12 languages supported including Arabic (RTL).
- Context-based provider pattern.
- **Concern:** Translations likely incomplete for all languages (need to verify full file). No pluralization system visible in the header.

### 9. Error Handling (error.tsx, not-found.tsx, loading.tsx) -- Risk: 2/10
- All three files exist. Basic Next.js error boundary infrastructure is in place.

### 10. Premium Components -- Risk: 5/10
- `ProcessingChoreography.tsx` -- EXISTS at component root
- `AvatarReveal.tsx` -- EXISTS at component root
- `CameraPresets.tsx` -- EXISTS at `editor/CameraPresets.tsx`
- `PremiumSlider.tsx` -- EXISTS at `ui/PremiumSlider.tsx`
- `EmptyState.tsx` -- EXISTS at `ui/EmptyState.tsx`
- `ErrorRecovery.tsx` -- EXISTS at `ui/ErrorRecovery.tsx`
- **All 6 exist.** Scattered across 3 locations (root, editor/, ui/). Need to verify they are wired into the app.

### 11. Auth/Security (`packages/server/src/middleware/`) -- Risk: 4/10
- 7 middleware files: auth, context, cors, quota, rate-limit, security-headers, validate.
- Token service exists but requires env var (`TOOL_TOKEN_SECRET`).
- **Decent coverage** for an MVP. Missing: CSRF protection (if needed), request signing.

### 12. Schema (`apps/web/prisma/schema.prisma`) -- Risk: 3/10
- 1,104 lines. Comprehensive schema covering: User, Avatar, AvatarSession, AvatarExportJob, Organization, BillingPlan, and more.
- Multi-tenant support (orgId, projectId).
- Tiered creation (QUICK/STANDARD/ULTRA).
- Multiple input modes, runtime origins.
- **Good for production.** Prisma is at v6.19.2 (v7.6.0 available -- not urgent).

### 13. SDK (`packages/sdk/`) -- Risk: 8/10
- 11 source files including client, mock-client, batch-client, protocol, types.
- **No README.md.** Zero documentation for third-party developers.
- `pulse-activator.ts` references missing module `@morphaze/render/src/pulse-state`.
- Build fails due to type errors in `client.ts`.
- **Critical for developer experience.** SDK is the external API surface and it cannot compile.

---

## Prior Swarm Artifacts Assessment

28 artifacts exist in `docs/swarm/`. All dated 2026-03-29 to 2026-03-30 (fresh, <24h old).

| Category | Count | Assessment |
|----------|-------|------------|
| Config/Schema | 4 | `swarm-config-avatar.json`, `swarm-config-morphaze.json`, `swarm-config-schema.md`, `swarm-state-taxonomy.md` -- Infrastructure for swarm coordination. |
| Process/Method | 6 | Charter, audit method, skill taxonomy, assignment rules, escalation protocol, activation report -- Well-defined process. |
| Findings/Plans | 5 | Findings ledger, remediation master plan, deployment plan, production simulation, scope definition -- Comprehensive diagnosis. |
| UX/Design | 4 | Decision UX spec, visual language, dashboard enhancement plan, CLI visualization plan -- UX design artifacts. |
| Tracking | 4 | Blackboard, graduated items, dead letter queue, replay log -- State tracking. |
| Reports | 4 | Canary report (avatar), canary report (viewport-anim), final deploy report, impact graph -- Prior assessments. |
| Implementation | 1 | `swarm-ux-implementation-report.md` -- Implementation status. |

**Key finding from prior canary (`canary-report-avatar.md`):**
The #1 issue remains unchanged: **shape params are pseudo-random, not photo-derived.** The avatar does not look like the user. DECA inference code exists in `ml-core/src/deca/` but is not connected. This was identified as S1-1 severity.

**Still relevant prior risks:**
- S1-1: Shape params pseudo-random (STILL OPEN)
- S1-4: Verification scores hardcoded (STILL OPEN)
- S1-5: Face detection stub (STILL OPEN)
- S2-1: GLB export missing morph targets (STILL OPEN)

---

## Top 10 Highest-Risk Areas (ranked)

| Rank | Risk | Score | Area | Impact | Detail |
|------|------|-------|------|--------|--------|
| 1 | **SDK cannot compile** | 9 | `packages/sdk/` | Blocks all third-party integration | 3 TS errors, missing module reference, zero documentation. External developers cannot use the SDK. |
| 2 | **Build broken** | 9 | Root build pipeline | Blocks deployment | `pnpm build` and `pnpm typecheck` both fail. No CI can pass. Missing `framer-motion` dep in server package. |
| 3 | **Avatar doesn't match user** | 9 | ML pipeline | Core product truth | Shape params are random -- the fundamental product promise is unmet. DECA inference exists but is not wired. |
| 4 | **Fake verification scores** | 8 | Capture components | User trust | Hardcoded 75%/85%/98.5% scores. Users see fabricated quality metrics. |
| 5 | **Hardcoded face detection** | 7 | Capture flow | UX integrity | `setFaceDetected(true)` means the UI claims face detection works when it doesn't. |
| 6 | **Monolithic landing page** | 6 | `apps/web/src/app/page.tsx` | UX scalability | 18K+ tokens in one file. No URL routing. No back-button. No deep linking. No code splitting beyond viewport. |
| 7 | **Export incomplete** | 6 | Export pipeline | Feature completeness | No VRM support despite schema references. No morph targets in GLB. Export logic split between page.tsx and export/. |
| 8 | **Webcam error handling** | 6 | Capture components | User experience | 52-line WebcamFeed lacks permission denied, camera-not-found, and device-switching flows. |
| 9 | **No motion-reduce support** | 5 | Design system | Accessibility | Heavy animation system (float, shimmer, pulse, reveal) with no `prefers-reduced-motion` media query. |
| 10 | **Dashboard duplication** | 4 | Dashboard | Maintainability | Two dashboard implementations (app route + standalone package) with unclear relationship. |

---

## Recommended Team Allocation

| Priority | Team | Focus | Effort |
|----------|------|-------|--------|
| P0 | **Build/Infra** | Fix typecheck + build failures (framer-motion dep, SDK type errors, missing pulse-state module) | 1-2 hours |
| P0 | **ML/Pipeline** | Wire DECA inference to close the product truth gap (avatar must look like user) | 2-4 days |
| P1 | **SDK/DX** | Add SDK documentation, fix compilation, create getting-started guide | 1-2 days |
| P1 | **UX/Frontend** | Remove fake verification scores, fix face detection stub, add webcam error handling | 1 day |
| P1 | **UX/Frontend** | Break up monolithic page.tsx into routed pages with proper navigation | 1-2 days |
| P2 | **Export** | Complete VRM support, add morph targets to GLB, unify export code | 2-3 days |
| P2 | **Accessibility** | Add `prefers-reduced-motion` support, keyboard navigation audit | 0.5 days |
| P3 | **Dashboard** | Consolidate or differentiate the two dashboard implementations | 1 day |

---

*Generated by Canary Scout Agent (Primitive 11) for Morphaze Creative Excellence swarm.*
