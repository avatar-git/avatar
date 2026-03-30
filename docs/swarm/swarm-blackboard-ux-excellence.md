# Swarm Blackboard — ux-excellence

## Canary Signals
- BUILD BROKEN: `pnpm typecheck` and `pnpm build` both fail. Root cause: SDK type errors + missing framer-motion dep in server.
- PRODUCT TRUTH GAP: Shape params are pseudo-random. Avatar does not match user. DECA inference exists but unwired.
- FAKE METRICS: Verification scores hardcoded (75%/85%/98.5%). Face detection stub returns `true`.
- SDK BLOCKED: Cannot compile. No documentation. Missing module reference.

## Pheromone Trails (3D Viewport + Export Audit — 2026-03-30)

- `apps/web/src/components/AvatarViewport.tsx` — FAIL: no error boundary, false WebGPU claim, dual rotation conflict
- `apps/web/src/app/page.tsx:35-167` — FAIL: metadata contradicts itself (morphTargetGeometryIncluded: true vs "Does NOT include")
- `packages/avatar/src/exporter.ts` — FAIL: config flags (includeMorphTargets, includeSkeleton) accepted but never used
- `packages/avatar/src/vrm-exporter.ts` — 631 LOC real VRM 1.0 implementation, never wired to any UI
- `packages/editor-web/src/export/ExportDialog.tsx` — FAIL: allows FBX selection with no guard (no FBX exporter exists)
- `packages/embed/src/components/ExportPanel.tsx` — FAIL: allows VRM/FBX selection with no guard
- `packages/avatar/package.json` + `apps/web/package.json` — FAIL: @gltf-transform deps installed, never imported
- `apps/web/src/components/export/ExportDialog.tsx` — WARN: quality tiers decorative (Ultra 4K/Max 8K have no effect)

## Pheromone Trails (A11Y Audit — 2026-03-30)

- `apps/web/src/app/globals.css` — 10 keyframes, 0 reduced-motion, 0 light tokens, 0 responsive breakpoints
- `apps/web/src/components/editor/SkinToneSlider.tsx` — CRITICAL: zero keyboard/ARIA support
- `apps/web/src/components/export/ExportDialog.tsx` — CRITICAL: no dialog role, focus trap, escape
- `apps/web/src/components/export/ExportProgress.tsx` — CRITICAL: no aria-live for state changes
- `apps/web/src/components/ProcessingChoreography.tsx` — CRITICAL: no reduced-motion, no aria-live
- `apps/web/src/components/AvatarReveal.tsx` — CRITICAL: no reduced-motion, no focus management
- `apps/web/src/components/editor/CameraPresets.tsx` — PASS: good toolbar ARIA
- `apps/web/src/components/ui/PremiumSlider.tsx` — PASS: good slider ARIA + keyboard
- `apps/web/src/components/editor/BodyProportionSliders.tsx` — PASS: good slider ARIA

## Pheromone Trails (SDK Audit — prior)

- `packages/sdk/src/pulse-activator.ts` — imports `@morphaze/render/src/pulse-state` (deep cross-package import, compilation blocker)
- `packages/sdk/src/video-utils.ts` — calls `client.request()` with wrong arg order (runtime crash)
- `packages/sdk/src/mock-client.ts` — 20+ methods missing vs real client, no shared interface
- `packages/sdk/src/client.ts:500-501` — API key leaked in SSE URL query param
- `packages/sdk/src/batch-client.ts:46` — `submitBatch` strips actual image data, sends only `imageCount`
- `examples/web-sdk-example.ts` — dead `@prodya/avatar-sdk` import + `PRODYA_API_KEY` env var
- `docs/sdk/API_REFERENCE.md` — missing 15+ methods from Month 2/3 sprints
- `docs/sdk/QUICKSTART.md:73-76` — dot notation for `Record<string,string>` assets (returns undefined)
- `packages/create-prodya-app/` — directory name is stale "prodya" branding
- `packages/create-prodya-app/templates/nextjs/` — empty directory, no template content

## Pheromone Trails (Auth + Schema + Dashboard Audit — 2026-03-30)

- `packages/server/src/middleware/auth.ts` — PASS: SHA256 key hashing, revoked key rejection, fail-closed on DB errors
- `packages/server/src/middleware/cors.ts` — FAIL: wildcard *.vercel.app origin, Access-Control-Allow-Origin: * for same-origin GET
- `packages/server/src/middleware/rate-limit.ts` — WARN: non-atomic find+update race condition
- `packages/server/src/api/keys.ts` — PASS: proper key lifecycle, masked listing, soft-delete revocation
- `packages/server/src/api/avatars.ts` — WARN: tenant isolation via complex join instead of direct orgId filter
- `packages/server/src/api/reconstruct.ts` — FAIL: no requireApiKey middleware applied
- `packages/server/src/api/deep-stack.ts` — FAIL: no requireApiKey middleware applied
- `packages/server/src/api/generate.ts` — FAIL: no requireApiKey middleware applied
- `apps/web/src/lib/auth/api-key-middleware.ts` — CRITICAL: plaintext key lookup, module-level PrismaClient singleton
- `apps/web/prisma/schema.prisma` — FAIL: no migrations directory, schema never deployed
- `packages/dashboard/src/pages/` — CRITICAL: all 4 pages use 100% hardcoded mock data
- `apps/web/src/app/dashboard/page.tsx` — CRITICAL: mock data, full API keys in client state, no auth gate
- `packages/server/src/billing/stripe-integration.ts` — WARN: webhook handlers are stubs with TODO comments
- `packages/server/src/billing/usage-events.ts` — FAIL: Pro default $800/mo contradicts dashboard $49/mo
- `packages/server/src/webhooks/dispatcher.ts` — PASS: HMAC-SHA256, exponential backoff. FAIL: in-memory DLQ, blocking retry
- `packages/server/src/lib/security/tenant-guard.ts` — PASS: utility functions exist. FAIL: never imported by routes
- `packages/server/src/identity/canonical-store.ts` — FAIL: in-memory only, no persistence

## Knowledge Distillation

### Auth + Schema + Dashboard Audit (2026-03-30) — 68 checklist items

- **6 CRITICAL failures**: 16/20 routes lack auth, no Prisma migrations, dashboards 100% mock, no RBAC, legacy plaintext keys, no dashboard auth
- **6 HIGH failures**: Stripe webhook stubs, pricing mismatch ($49 vs $800), permissions unchecked, CORS wildcard, key RBAC gap, in-memory stores
- **Auth (Express)**: Well-implemented SHA256 hash lookup, fail-closed, proper headers
- **Auth (Next.js)**: Plaintext key lookup is critical security gap vs Express implementation
- **Tenant isolation**: Guards exist as utilities but orphaned — no route handler calls them
- **Billing**: Complete architecture (plans, quotas, entitlements, reconciliation) but operationally unwired
- **Dashboards**: Two implementations, both purely cosmetic with mock data
- **Production blockers**: Deploy schema, apply global auth, wire dashboard APIs, implement RBAC, add dashboard auth
- Full findings: `docs/swarm/team-auth-findings-ux-excellence.md`

### A11Y Deep Audit (2026-03-30) — 45 checklist items

- **8 CRITICAL failures**: motion safety (zero prefers-reduced-motion), dialog a11y (ExportDialog), screen reader blindness (ExportProgress, ProcessingChoreography), keyboard inaccessibility (SkinToneSlider), focus management (AvatarReveal, ExportDialog)
- **16 HIGH failures**: missing tablist/radiogroup ARIA patterns, keyboard nav gaps, color contrast below 4.5:1, hardcoded hex colors
- **7 PASSING items**: global focus-visible, BodyProportionSliders ARIA, PremiumSlider ARIA, CameraPresets toolbar, ErrorRecovery labels, i18n RTL
- **Recommended pattern**: Use Radix UI primitives (Dialog, Tabs, RadioGroup, Switch) to get ARIA + keyboard + focus for free
- **Quick win**: Single `@media (prefers-reduced-motion: reduce)` block in globals.css fixes CHK-A11Y-0001/0002/0009 for all CSS animations
- **Framer Motion**: Import `useReducedMotion()` hook and conditionally disable `animate`, `whileHover`, `whileTap` props
- Full findings: `docs/swarm/team-a11y-findings-ux-excellence.md`

### 3D Viewport + Export Audit (2026-03-30) — 40 checklist items

- **7 FAIL**: metadata lies (morph targets), FBX vapor (no exporter), phantom @gltf-transform deps, false WebGPU claim, no R3F error boundary, unguarded format selection in 2/3 export UIs, decorative AvatarExporter config
- **12 WARN**: dual rotation conflict, quality tiers decorative, only 3/52 morph targets have geometry, no Draco compression, VRM exporter dead code, no Canvas suspense, no preserveDrawingBuffer, shadow map unconfigured, spring bone stub, VRM bin chunk re-validation gap, DataTexture BufferSource cast
- **21 PASS**: geometry construction, normal computation, texture color space, resource cleanup, idle animation, OrbitControls config, material setup, FLAME topology compliance, morph-target-pruner, VRM bone/expression mapping
- GLB export produces valid files but metadata is contradictory and quality options have no effect
- VRM exporter is production-quality code (631 LOC) waiting to be wired up for premium tier
- FBX has zero implementation -- remove from all UIs or label honestly
- Full findings: `docs/swarm/team-3d-findings-ux-excellence.md`

### SDK Audit (prior)

- SDK has 46 audit items: 18 FAIL, 7 WARN, 21 PASS
- 3 compilation blockers: pulse-activator cross-package import, no @morphaze/render dep, stale dist/
- MockAvatarClient has no compile-time contract with AvatarClient — needs shared interface
- video-utils.ts is entirely broken (wrong request() call convention) and not exported
- Scaffolder react template is solid; nextjs template is empty
- API_REFERENCE.md covers only initial launch methods; all Month 2/3 methods undocumented
- Full findings at: docs/swarm/team-sdk-findings-ux-excellence.md

## Pheromone Trails (BUILD/INFRA Audit — 2026-03-30)

- `packages/sdk/src/pulse-activator.ts:12` — CRITICAL: deep cross-package import `@morphaze/render/src/pulse-state`, SDK has no dep on @morphaze/render
- `packages/sdk/dist/` — CRITICAL: only 1/11 modules compiled. SDK is unpublishable. `dist/index.js` missing
- `src/components/Avatar.tsx` — HIGH: imports `framer-motion` which is not in root `package.json` (phantom dep via hoisting)
- `packages/ml-browser/package.json` — HIGH: imports `@morphaze/ml-shared-types` without declaring dependency
- `packages/render/`, `packages/flame/`, 4 others — HIGH: no `build` script, ship raw TS source. `workers` and `ml-browser` not in apps/web `transpilePackages`
- `packages/server/` — HIGH: no `tsconfig.json`, `tsc` picks up wrong rootDir from repo root
- `packages/ml-browser/`, `ml-server/`, `ml-shared-types/`, `server/` — MEDIUM: no `typecheck` script, invisible to `pnpm typecheck`
- `.github/workflows/ci.yml` — MEDIUM: only runs smoke tests, no typecheck/build. Uses `--ignore-workspace` on install
- `.env`, `apps/web/.env.local` — MEDIUM: present in working tree, risk of secret exposure
- `turbo.json` — LOW: no `globalEnv` declared, stale cache risk on env changes

## Knowledge Distillation

### BUILD/INFRA Deep Audit (2026-03-30) — 47 checklist items

- **3 CRITICAL failures**: SDK cross-package import blocks typecheck, SDK dist/ incomplete (1/11 modules), env files in working tree
- **4 HIGH failures**: phantom framer-motion dep, ml-browser missing ml-shared-types dep, 6 packages without build scripts, server has no tsconfig.json
- **4 MEDIUM issues**: 4 packages lack typecheck scripts, CI only runs smoke tests, fragile test imports, server entry point inconsistency
- **4 LOW issues**: Turbo env cache, lint scripts missing, CI --ignore-workspace, Turbo globalEnv
- **22 PASSING items**: root tsconfig valid, workspace protocol consistent, browser boundaries enforced, boundary guard CI workflow, .env.example comprehensive, vitest config valid
- **Wave 0 (unblock build)**: Fix SDK pulse-activator import path, rebuild dist/, secure env files
- **Wave 1 (dependency health)**: Add missing deps, build scripts, tsconfig files, CI typecheck/build steps
- **Wave 2 (polish)**: Test import hygiene, Turbo cache config, lint setup
- Full findings: `docs/swarm/team-build-findings-ux-excellence.md`

## Urgent Signals

- A11Y-CRITICAL: **Do not ship without prefers-reduced-motion support.** Every animated component (ProcessingChoreography, AvatarReveal, capture flows) triggers vestibular disorder risk. Legal liability under ADA/EAA.
- A11Y-CRITICAL: ExportDialog + ExportProgress need dialog ARIA + focus trap + aria-live before any user testing.
- A11Y-CRITICAL: SkinToneSlider is the only slider without keyboard access. Copy the pattern from PremiumSlider.
- 3D-CRITICAL: GLB metadata claims `morphTargetGeometryIncluded: true` but morph deltas are epsilon (1e-6). Downstream tools will expect usable blendshapes. Fix metadata to `false` for browser-native tier.
- 3D-CRITICAL: FBX export has zero implementation but 2/3 export UIs allow users to select and trigger it. Will cause silent failures.
- 3D-HIGH: No R3F error boundary. GPU context loss or shader failure crashes entire page with no recovery.
- AUTH-CRITICAL: **16 of 20 API route handlers lack authentication middleware.** Reconstruct, conform, generate, capture, deep-stack, and more are wide open. Apply `requireApiKey` globally.
- AUTH-CRITICAL: **No Prisma migrations exist.** The 1,104-line schema has never been deployed to any database. No tables exist.
- AUTH-CRITICAL: **Legacy User.apiKey stored in plaintext.** Next.js auth middleware looks up raw keys. Must migrate to SHA256 hashing.
- AUTH-CRITICAL: **Neither dashboard has authentication.** Any visitor can access developer console pages.
- AUTH-CRITICAL: **No RBAC enforcement anywhere.** Membership roles (owner/admin/member/viewer) and API key permissions (reconstruct/conform/export) are stored but never checked.
- DASHBOARD-CRITICAL: **Both dashboards render 100% hardcoded mock data.** Zero API integration for keys, usage, billing, or projects.
- BILLING-HIGH: Pro plan pricing mismatch: dashboard shows $49/mo, server defaults $800/mo.
- BILLING-HIGH: Stripe webhook handlers have TODO comments instead of DB updates.
- SECURITY: `streamJob()` in client.ts passes API key as URL query param `?token=...` — leaks to logs/proxies/browser history
- BRANDING: Example file still references `@prodya/avatar-sdk` — external-facing, blocks onboarding
- BROKEN: `AvatarBatchClient.submitBatch()` only sends metadata to server, not actual images — batch pipeline non-functional
