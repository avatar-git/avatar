# Remediation Master Plan — ux-excellence

> Derived from unified findings ledger (371 items, 28 CRITICAL, 56 HIGH)
> Execution order based on dependency chains from cross-pollination + impact graph

---

## Wave 0 — BUILD FIXES (Must pass before anything else)

**Goal: `pnpm typecheck && pnpm build` must pass**

| REM ID | Title | Source | Severity | Skills |
|--------|-------|--------|----------|--------|
| REM-BUILD-001 | Fix SDK deep import: replace `@morphaze/render/src/pulse-state` with proper export | CHK-BUILD-0002 | CRITICAL | SKL-FE-003 |
| REM-BUILD-002 | Add `@morphaze/render` as SDK dependency OR re-export type from SDK | CHK-BUILD-0015 | CRITICAL | SKL-FE-003 |
| REM-BUILD-003 | Fix root framer-motion phantom dep (move Avatar/AvatarBadge/AvatarGroup to apps/web or add dep) | CHK-BUILD-0016 | CRITICAL | SKL-FE-003 |
| REM-BUILD-004 | Add `@morphaze/ml-shared-types` to ml-browser deps | CHK-BUILD-0017 | HIGH | SKL-FE-003 |
| REM-BUILD-005 | Fix SDK client.ts Uint8Array/BlobPart type error | CHK-SDK-0001 | CRITICAL | SKL-FE-003 |
| REM-BUILD-006 | Fix SDK video-utils.ts request() call signature | CHK-SDK-0006 | HIGH | SKL-FE-003 |
| REM-BUILD-007 | Fix ml-core type errors (dreamid-verifier import, restyle Uint8Array) | CHK-BUILD-prev | HIGH | SKL-FE-003 |

**Health gate: `pnpm typecheck` passes, `pnpm build` passes**

---

## Wave 1 — PRODUCT TRUTH (Core promise must work)

**Goal: Avatar actually matches user's photo. Metrics are real.**

| REM ID | Title | Source | Severity | Skills |
|--------|-------|--------|----------|--------|
| REM-TRUTH-001 | Wire DECACoarseEncoder into useAvatarPipeline.processPhoto() | CHK-TRUTH-0001 | CRITICAL | SKL-ML-001, SKL-3D-005 |
| REM-TRUTH-002 | Replace hardcoded verification scores with TieredVerifier output | CHK-TRUTH-0002 | CRITICAL | SKL-ML-001 |
| REM-TRUTH-003 | Fix face detection fallback: remove unconditional setFaceDetected(true) | CHK-TRUTH-0003 | CRITICAL | SKL-ML-002 |
| REM-TRUTH-004 | Remove or qualify false landing page claims (photorealistic, WebGPU processing) | CHK-TRUTH-0009/0014 | HIGH | SKL-BIZ-001 |
| REM-TRUTH-005 | Fix AvatarViewport docstring: remove false WebGPU claim | CHK-3D-0010 | HIGH | SKL-3D-001 |
| REM-TRUTH-006 | Fix morph target metadata: set morphTargetGeometryIncluded to false | CHK-3D-0019 | HIGH | SKL-3D-004 |
| REM-TRUTH-007 | Fix or remove "2.4M polygons" stat from export dialog | CHK-TRUTH-0012 | HIGH | SKL-BIZ-001 |
| REM-TRUTH-008 | Guard FBX export button (no exporter exists) | CHK-3D-0025 | HIGH | SKL-3D-004 |

**Health gate: Avatar output varies per input photo. Verification scores are computed.**

---

## Wave 2 — SECURITY + SDK (External surface must be safe)

**Goal: No security vulnerabilities. SDK compiles and ships.**

| REM ID | Title | Source | Severity | Skills |
|--------|-------|--------|----------|--------|
| REM-SEC-001 | Remove API key from SSE URL query param in SDK streamJob() | CHK-SDK-0028 | CRITICAL | SKL-FE-003 |
| REM-SEC-002 | Apply requireApiKey to 16 unprotected route handlers | CHK-SEC-0035 | CRITICAL | SKL-BE-001 |
| REM-SEC-003 | Fix plaintext API key lookup in Next.js auth middleware | CHK-SEC-0055 | CRITICAL | SKL-BE-001 |
| REM-SEC-004 | Fix CORS wildcard *.vercel.app origin | CHK-SEC-0037 | HIGH | SKL-BE-001 |
| REM-SDK-001 | Add SDK README.md with quickstart | CHK-SDK-0041 | HIGH | SKL-BIZ-004 |
| REM-SDK-002 | Fix example: change @prodya to @morphaze, PRODYA_API_KEY to MORPHAZE_API_KEY | CHK-SDK-0042 | HIGH | SKL-BIZ-001 |
| REM-SDK-003 | Build SDK dist/ with all modules | CHK-SDK-0056 | HIGH | SKL-FE-003 |
| REM-SDK-004 | Rename create-prodya-app directory to create-morphaze-app | CHK-SDK-0044 | MEDIUM | SKL-FE-003 |

**Health gate: No API keys in URLs. All routes authenticated. SDK compiles and dist/ is complete.**

---

## Wave 3 — ACCESSIBILITY + COMPONENT WIRING

**Goal: prefers-reduced-motion works. Orphaned components wired in. Keyboard navigation complete.**

| REM ID | Title | Source | Severity | Skills |
|--------|-------|--------|----------|--------|
| REM-A11Y-001 | Add `@media (prefers-reduced-motion: reduce)` to globals.css for all animations | CHK-A11Y-0001/0002 | CRITICAL | SKL-UX-005 |
| REM-A11Y-002 | Add useReducedMotion() to Framer Motion components | CHK-A11Y-0005/0006 | CRITICAL | SKL-UX-003, SKL-UX-005 |
| REM-A11Y-003 | Add keyboard/ARIA support to SkinToneSlider | CHK-A11Y-0012 | CRITICAL | SKL-UX-005 |
| REM-A11Y-004 | Add role="dialog", focus trap, Escape to ExportDialog | CHK-A11Y-0014 | CRITICAL | SKL-UX-005 |
| REM-A11Y-005 | Add aria-live regions to ProcessingChoreography and ExportProgress | CHK-A11Y-0036 | CRITICAL | SKL-UX-005 |
| REM-UX-001 | Wire ProcessingChoreography into page.tsx processing state | CHK-UX-0001 | HIGH | SKL-FE-001 |
| REM-UX-002 | Wire AvatarReveal into page.tsx editor transition | CHK-UX-0002 | HIGH | SKL-FE-001 |
| REM-UX-003 | Wire CameraPresets into AvatarViewport | CHK-UX-0003 | HIGH | SKL-FE-001 |
| REM-UX-004 | Wire ExportDialog into editor export flow | CHK-UX-0007 | HIGH | SKL-FE-001 |
| REM-UX-005 | i18n: wrap hardcoded English in landing page sections with t() | CHK-UX-0050 | HIGH | SKL-UX-006 |

**Health gate: prefers-reduced-motion disables animations. All premium components render in app. Keyboard tab order complete.**

---

## Wave 4 — POLISH + INFRASTRUCTURE

**Goal: Dashboard functional. Export complete. Mobile works.**

| REM ID | Title | Source | Severity | Skills |
|--------|-------|--------|----------|--------|
| REM-DASH-001 | Wire VRM exporter into export UI (631 LOC exists, never called) | CHK-3D-0035 | HIGH | SKL-3D-004 |
| REM-DASH-002 | Add R3F error boundary around Canvas | CHK-3D-0009 | HIGH | SKL-3D-002 |
| REM-DASH-003 | Remove phantom @gltf-transform deps or wire them | CHK-3D-0029 | MEDIUM | SKL-FE-003 |
| REM-DASH-004 | Fix dual rotation conflict in viewport | CHK-3D-0007 | MEDIUM | SKL-3D-001 |
| REM-DASH-005 | Fix mobile editor (sliders hidden on mobile) | CHK-UX-0060 | HIGH | SKL-UX-001 |
| REM-DASH-006 | Fix dead pricing buttons (Pro Trial, Contact Sales) | CHK-UX-0055 | MEDIUM | SKL-FE-001 |
| REM-DASH-007 | Fix dead footer links (all href="#") | CHK-UX-0056 | MEDIUM | SKL-FE-001 |

---

## Execution Agent Allocation (Primitive 5)

Based on findings count and severity:

| Wave | Agents | Isolation | Model |
|------|--------|-----------|-------|
| 0 (Build) | 1 agent | worktree | opus |
| 1 (Truth) | 2 agents (ML pipeline + UI truth) | worktree | opus |
| 2 (Security + SDK) | 2 agents (sec + sdk) | worktree | opus |
| 3 (A11Y + Wiring) | 2 agents (a11y + component wiring) | worktree | opus |
| 4 (Polish) | 1 agent | worktree | opus |

**Total execution agents: 8 across 5 waves**
**Estimated REM items: 35 prioritized (of 84 CRITICAL+HIGH)**
