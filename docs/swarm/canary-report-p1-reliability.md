# Canary Report: P1 Reliability Baseline

**Date:** 2026-03-29
**Scout:** Canary Scout (automated)
**Scope:** Health baseline, risk scan, swarm freshness, P1 remediation status

---

## 1. Health Baseline

| Check | Result | Details |
|-------|--------|---------|
| Smoke tests (`tests/smoke/`) | PASS (flaky) | 7 files, 88 tests. First run: 1 failed / 87 passed. Second and third runs: 88/88 passed. Flaky test in `flame-forward-validation.test.ts` (timing-sensitive FLAME forward pass). |
| Browser boundary check | PASS | `check-browser-boundary.sh` — 13 dirs, 26 patterns, 8 deps, 7 env vars all clean. |
| TypeScript (`tsc --noEmit`) | FAIL | Missing `framer-motion` type declarations. 3 files affected: `Avatar.tsx`, `AvatarBadge.tsx`, `AvatarGroup.tsx` in `src/components/`. |
| Build (`pnpm build` in apps/web) | FAIL | Module not found: `@morphaze/ml-core` imported by `SinglePhotoCapture.tsx`. Webpack cannot resolve the internal package at build time. |

**Summary:** Core smoke tests and browser-boundary enforcement are healthy. Build pipeline is broken due to a missing internal package resolution (`@morphaze/ml-core`) and a missing dev dependency (`framer-motion`).

---

## 2. Risk Scan

### 2.1 TODO/FIXME/HACK Density (project source only, excluding node_modules)

| Package | Count |
|---------|-------|
| packages/workers | 3 |
| packages/server | 2 |
| packages/embed | 2 |
| packages/ml-core | 1 |
| **Total** | **8** |

Low overall count. Not a major risk signal.

### 2.2 `as any` Type Assertions (project source only)

| Package | Count |
|---------|-------|
| packages/server | 25 |
| packages/render | 12 |
| packages/sdk | 8 |
| packages/avatar | 3 |
| packages/editor-web | 2 |
| **Total** | **50** |

`packages/server` is the worst offender. Many are in Three.js material casting (`packages/render`) which is common but should be wrapped.

### 2.3 console.log/error/warn in Production Code (excluding tests)

| Package | Count |
|---------|-------|
| packages/server | 134 |
| packages/render | 22 |
| apps/web | 12 |
| packages/avatar | 8 |
| packages/sdk | 4 |
| packages/editor-web | 2 |
| packages/ml-core | 1 |
| packages/flame | 1 |
| packages/embed | 1 |
| **Total** | **185** |

`packages/server` dominates. Should migrate to structured logger. Browser packages should strip console in production builds.

### 2.4 Test Coverage by Package

| Package | Test Files |
|---------|-----------|
| avatar | 0 |
| create-prodya-app | 0 |
| dashboard | 0 |
| editor-web | 0 |
| embed | 0 |
| flame | 0 |
| ml-browser | 0 |
| ml-core | 0 |
| ml-server | 0 |
| ml-shared-types | 0 |
| render | 0 |
| sdk | 0 |
| sdk-android | 0 |
| sdk-ios | 0 |
| sdk-unity | 0 |
| server | 0 |
| workers | 0 |

**All 17 packages have zero in-package test files.** Tests exist only in the top-level `tests/smoke/` directory (7 files, 88 tests). No package has co-located unit tests.

### 2.5 Hardcoded Secrets / API Keys

| Finding | Status |
|---------|--------|
| Hardcoded secrets in source | None found |
| `apiKey` references | Present in `packages/embed` and `packages/server` — all use runtime params or headers, not hardcoded values |

No credential leaks detected.

### 2.6 `eval()` / `Function()` Usage

| File | Usage |
|------|-------|
| `packages/server/src/video/ingest.ts:75` | `eval(videoStream.r_frame_rate)` — evaluates ffprobe fraction string like `"30/1"` |

**1 instance of `eval()`.** This is a code injection risk. Should be replaced with a safe arithmetic parser (e.g., split on `/` and divide).

### 2.7 Error Handling Assessment

| Metric | Count |
|--------|-------|
| `try {` blocks | 164 |
| `.catch()` calls | 39 |
| `.then()` without `.catch()` | 16 |

16 promise chains lack error handling. Moderate risk — review needed in server and render packages.

### 2.8 Top 10 Risk Areas (Ranked)

| Rank | Risk | Severity | Location |
|------|------|----------|----------|
| 1 | Build broken — `@morphaze/ml-core` unresolvable | Critical | `apps/web/src/components/capture/SinglePhotoCapture.tsx` |
| 2 | Zero in-package tests across all 17 packages | Critical | All `packages/*/` |
| 3 | `eval()` on untrusted ffprobe output | High | `packages/server/src/video/ingest.ts:75` |
| 4 | 134 console.log/error in server (no structured logging) | High | `packages/server/src/` |
| 5 | Missing `framer-motion` types break tsc | Medium | `src/components/Avatar*.tsx` |
| 6 | 25 `as any` assertions in server code | Medium | `packages/server/src/` |
| 7 | Flaky FLAME smoke test (timing-dependent) | Medium | `tests/smoke/flame-forward-validation.test.ts` |
| 8 | 16 unhandled promise chains | Medium | Various packages |
| 9 | 12 `as any` in render (Three.js material casts) | Low | `packages/render/src/` |
| 10 | No co-located tests means refactors have zero safety net | Low | All packages |

---

## 3. Swarm Artifacts Freshness

All files in `docs/swarm/` were last modified on **2026-03-30** (today/yesterday depending on timezone). All artifacts are fresh.

| File | Last Modified |
|------|--------------|
| swarm-visual-language.md | 2026-03-30 |
| swarm-state-taxonomy.md | 2026-03-30 |
| swarm-decision-ux-spec.md | 2026-03-30 |
| swarm-dashboard-enhancement-plan.md | 2026-03-30 |
| swarm-config-schema.md | 2026-03-30 |
| swarm-config-morphaze.json | 2026-03-30 |
| swarm-config-avatar.json | 2026-03-30 |
| swarm-cli-visualization-plan.md | 2026-03-30 |
| swarm-charter.md | 2026-03-30 |
| swarm-blackboard-avatar.md | 2026-03-30 |
| skill-taxonomy.md | 2026-03-30 |
| skill-escalation-protocol.md | 2026-03-30 |
| skill-assignment-rules.md | 2026-03-30 |
| skill-activation-report.md | 2026-03-30 |
| scope-definition-morphaze.md | 2026-03-30 |
| replay-log-avatar.md | 2026-03-30 |
| remediation-master-plan.md | 2026-03-30 |
| production-simulation-report.md | 2026-03-30 |
| graduated-items-avatar.md | 2026-03-30 |
| findings-ledger.md | 2026-03-30 |
| final-deploy-report.md | 2026-03-30 |
| deployment-plan.md | 2026-03-30 |
| dead-letter-queue-avatar.md | 2026-03-30 |
| audit-method-morphaze.md | 2026-03-30 |

**Verdict:** All 24 swarm artifacts are fresh (< 1 day old).

---

## 4. P1 Remediation Items Status

Source: `docs/architecture/morphaze_deep_remediation_blueprint_expanded.md`

| Item | Title | Status | Evidence |
|------|-------|--------|----------|
| **3** | Capture UI not truthful despite real MediaPipe | **Partial** | MediaPipe references exist in server pipeline and FLAME loader. Quality assessment exists in Mistral integration. But UI-side capture gating appears to still use simplified logic — no evidence of blur/exposure/occlusion checks in browser capture components. |
| **4** | No device capability adaptation in capture | **Partial** | `ml-browser` has `detectCapabilityTier()`. `ml-core` has WebGPU device info detection. But no capture-preset system, no adaptive resolution, no thermal/memory pressure handling found. |
| **5** | Identity embeddings not enforced as likeness lock | **Partial** | `likeness-evaluator.ts` exists in server pipeline with heatmap and drift analysis. But this runs server-side for premium; no browser-side enforcement or editing-time drift detection found. Shadow-mode only. |
| **6** | No persistent cross-session identity lineage | **Partial** | IndexedDB model store exists (`packages/sdk/src/model-store.ts`). Cache API persistence in `packages/avatar`. But no identity anchor persistence, no cross-session lineage, no re-fusion support found. |
| **12** | Exports weakly described, lose provenance | **Partial** | Package manifest exists in server pipeline (`package-assembly.ts`). Manifest version field present (`manifestVersion: '4.1'`). But no identity lineage in exports, no provenance metadata schema, no fidelity-tier labeling found. |
| **17** | No artifact lineage tracking | **Minimal** | `manifest-loader.ts` handles model artifacts with integrity checks. Correlation IDs propagated in server middleware. But no parent-child artifact lineage, no lineage visualization, no lineage at edit checkpoints. |
| **18** | No GPU/ML error taxonomy | **Partial** | Correlation IDs implemented in server middleware (`context.ts`). Error codes exist in token service. Execution provider events in `onnx-loader.ts`. But no formal error taxonomy, no GPU-specific error categories, no browser-side correlation propagation. |
| **20** | First-load model footprint heavy, not staged | **Missing** | No progressive/staged model loading found. No baseline vs premium pack separation. No resumable download. No deferred loading. Total browser models noted as ~216MB in blueprint. |
| **21** | Cost architecture cannot prove near-zero cloud GPU | **Missing** | Execution provider selection events exist but no cost dashboards, no local-vs-remote session tracking, no egress measurement, no cost attribution found. |
| **27** | Product promise integrity weak in UI | **Partial** | Quality tier enum exists (`1=WebGPU, 2=WebGL fallback, 3=basic`). Fallback paths documented in renderer. But no user-visible runtime mode indicator, no quality-tier display in UI, no fallback transparency to end users. |
| **28** | QA thresholds not release-blocking | **Missing** | No quality gates found in CI/CD. No golden dataset. No automated visual regression. No enforced thresholds (all shadow-mode per blueprint). |
| **29** | Deployment not multi-instance-safe | **Partial** | Prisma-backed rate limiting exists (multi-instance safe). Real health check wiring exists (`packages/server/src/lib/health.ts`). But no startup env validation, no rolling-restart tests, no environment contracts. |
| **30** | Roadmap lacks proof-before-scale | **Missing** | Quality gate mentions exist in docs but only as prose. No strategy proof matrix, no milestone exit criteria system, no evidence packs, no architecture review checkpoints implemented. |

### P1 Summary

| Status | Count | Items |
|--------|-------|-------|
| **Missing** | 4 | 20, 21, 28, 30 |
| **Minimal** | 1 | 17 |
| **Partial** | 8 | 3, 4, 5, 6, 12, 18, 27, 29 |
| **Complete** | 0 | — |

**No P1 item is fully implemented.** Four are completely missing. Eight have partial foundations that need significant work. One has only minimal artifacts.

---

## Recommended Priority Actions

1. **Fix build** — Resolve `@morphaze/ml-core` package resolution in `apps/web` and add `framer-motion` types.
2. **Replace `eval()`** — `packages/server/src/video/ingest.ts:75` is a code injection vector.
3. **Add package-level tests** — All 17 packages have zero co-located tests; this is the single largest reliability gap.
4. **Implement structured logging** — Replace 134 console statements in server with a proper logger.
5. **Progressive model loading (P1 #20)** — 216MB upfront is a user-facing reliability and abandonment risk.
