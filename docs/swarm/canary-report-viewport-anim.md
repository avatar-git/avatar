# Canary Report — viewport-anim

> **Generated:** 2026-03-30
> **Agent:** Canary Scout (Primitive 11)
> **Scope:** Items 1001-2000 viewport & animation checklist
> **Prior audit:** `reports/morphaze-viewport-animation-audit-results.md`

---

## Health Baseline

| Metric | Status |
|--------|--------|
| `pnpm build` | FAILING — `@morphaze/avatar-server` fails with TS2307 (framer-motion not found in `src/components/`) |
| `pnpm test` | 8/10 suites pass, 94/94 tests pass. 2 suites fail: `unreal-worker.test.ts` (missing `uuid` package), `tool-gateway.test.ts` (missing `TOOL_TOKEN_SECRET` env var) |
| TypeScript | 3 TS errors — all `Cannot find module 'framer-motion'` in `src/components/` (root-level components leaking into server tsconfig) |
| Total source files | ~296 TS/TSX files (excluding node_modules) |
| Test coverage | Zero coverage metrics. Only smoke/security/conform/mistral tests exist (10 files total) |

**Verdict:** Build is broken. Cannot ship. The framer-motion import leak must be fixed before any audit item can be validated end-to-end.

---

## 10 Highest-Risk Areas

| # | Area | Risk | Why |
|---|------|------|-----|
| 1 | **Animation Timeline (Section 7)** | CRITICAL | Audit says 2% — verified 0 timeline files exist. Only `animation-controller.ts` (162 lines) with basic clip playback. No keyframes, no sequencer, no curve editor. |
| 2 | **Accessibility (Cross-cutting)** | CRITICAL | Audit says 5% — verified only 18 `aria-*` occurrences across 7 files. Zero `prefers-reduced-motion` in any source file. Zero keyboard navigation for custom controls. |
| 3 | **Real-Time Collaboration (Section 21)** | CRITICAL | Audit says 0% — verified zero WebRTC references in source. No CRDT, no co-edit. Confirmed accurate. |
| 4 | **Export Formats** | HIGH | Audit says 15% — only GLB export + VRM exporter (649 lines) exist. Screenshot reference found only in `editor-web/App.tsx`. No MediaRecorder, no FBX, no BVH, no GIF, no PDF export code. |
| 5 | **Security (CSRF/Validation)** | HIGH | Audit says 45% — verified zero CSRF implementation in source (only in reports/docs). No Zod validation schemas on API routes. No CSP headers in next.config. |
| 6 | **Testing Infrastructure** | HIGH | Audit says 10% — verified 10 test files, 94 passing tests. But 2 suites broken, zero unit tests for core packages (flame has only 2 tests in smoke), zero E2E, zero coverage. |
| 7 | **Body Pose System (Section 9)** | HIGH | Audit says 8% — no IK solver found in source. IK references exist in server pipeline code but not in client-side packages. No pose gizmo, no FK mode. |
| 8 | **Wardrobe Marketplace (Section 10)** | HIGH | Audit says 9% — `ClothingSelector.tsx` exists but no Stripe checkout for assets, no cloth physics (no rapier dependency), no infinite scroll. |
| 9 | **LOD System (Performance)** | MEDIUM | Audit says 40% performance — LOD references exist only in server-side `mistral/tools` and `metahuman-template-loader`. No client-side LOD switching, no FPS monitoring. |
| 10 | **Live Link Face (Section 5)** | MEDIUM | Audit says 12% — blendshape definitions exist in FLAME/ML packages but zero browser capture UI, zero recording system, zero WebSocket face tracking bridge. |

---

## Domains Missed by Prior Audit

1. **Build health** — The prior audit does not mention that `pnpm build` fails. This means no checklist item requiring a working build was actually verified end-to-end.
2. **Server package bloat** — `packages/server/` has 100 source files (largest package by far) with its own `node_modules` and `package-lock.json`, suggesting it may not be properly integrated into the pnpm workspace.
3. **Root `src/` directory** — There are components at `src/components/` (Avatar.tsx, AvatarBadge.tsx, AvatarGroup.tsx) that reference framer-motion but are outside any package. These cause the build failure and were not mentioned in the prior audit.
4. **Mistral AI integration** — `packages/server/src/mistral/` contains orchestrator, state-machine, prompts, and tools — an entire AI agent subsystem not cataloged in the checklist or audit.
5. **Mobile SDK shells** — `sdk-android`, `sdk-ios`, `sdk-unity` have 0 actual TS files each. The audit mentions them as existing but does not flag them as empty shells (Swift/Kotlin/C# files may exist but were not validated).
6. **Dashboard package** — 9 TS files, appears to be a separate admin dashboard. Not mentioned in checklist scope but may affect items around analytics and admin features.
7. **Idle animation system quality** — Prior audit lists this as a "Top 10 Strength" but `idle-animation.ts` is only 152 lines. Needs verification that breathing/blinking/saccades actually work at runtime.

---

## Recommended Agent Allocation

| Domain | Risk Level | Recommended Agents | Why |
|--------|------------|-------------------|-----|
| Animation Timeline & Sequencer (Sec 7) | CRITICAL | 3 | 48 missing items, largest missing subsystem, needs timeline UI + keyframes + audio + curve editor |
| Accessibility & i18n | CRITICAL | 2 | Cross-cutting concern touching every UI component, 18 aria attributes vs hundreds needed |
| Security Hardening | HIGH | 2 | CSRF, input validation, CSP, rate limiting — all missing, all production-blocking |
| Export Formats | HIGH | 2 | Screenshot, video, FBX, BVH, GIF, PDF, QR — 8+ independent export implementations |
| Wardrobe & Marketplace (Sec 10) | HIGH | 2 | 58 missing items, Stripe integration, cloth physics, infinite scroll, UGC system |
| Camera & Viewport (Sec 1-2) | MEDIUM | 1 | Foundation exists (WebGPU, shaders) but 30+ UI polish items missing |
| Lighting Studio (Sec 3) | MEDIUM | 1 | Existing lights work but no UI sliders, presets, or gizmos |
| Facial Animation & Expression (Sec 8) | MEDIUM | 1 | FLAME model strong but editor UI (FACS sliders, heatmap, library) missing |
| Body Pose System (Sec 9) | MEDIUM | 1 | No IK/FK, no gizmo, needs from-scratch implementation |
| Testing & Build Fix | HIGH | 1 | Fix broken build first, then add unit tests for core packages |
| Hair/Skin/Makeup/Jewelry (Sec 11-15) | MEDIUM | 1 | Shaders exist but all UI panels and customization tools missing |
| Platform Integration (Sec 16-17) | LOW | 1 | Unity/Unreal items are long-tail; SDK shells exist |
| Collab & Interaction (Sec 20-21) | LOW | 1 | 0-1% complete, massive scope, but lower priority than core |
| **TOTAL** | | **19** | |

---

## False Positive Suspects (items claimed PASS but may be broken)

1. **VRM 1.0 Export (claimed as Top 10 Strength)** — `vrm-exporter.ts` is 649 lines which is substantial, but with a broken build, it cannot be verified that it actually produces valid VRM files. No test coverage.
2. **Idle Animation System (claimed as Top 10 Strength)** — 152 lines is small for breathing + blinking + saccades + head drift. May be stub-level. No visual verification possible without working build.
3. **Web SDK Client (claimed 80%)** — `packages/sdk/` has only 11 TS files. May be well-structured but "full session lifecycle" claim needs verification.
4. **WebGPU + WebGL Fallback (claimed working)** — Build is broken, so renderer cannot be tested. Audit claims automatic detection but no test validates this path.
5. **Section 1 Cinematic Viewport at 39%** — 12 items "implemented" but with build broken, none can be confirmed at runtime. Items like "60fps with MetaHuman mesh" (1006) and "LOD auto-switching" (1007) are unverifiable.
6. **Section 22 Quality Validation at 27%** — 3 items claimed implemented, 10 partial. Quality validation UI is in `server/src/mistral/tools/conform-qa.ts` (server-side), not in any client-facing component.
7. **ML/AI Pipeline at 90%** — Highest claim in the audit. 44+ models referenced but these are config entries in `models/` directory — actual inference code in `ml-core` is 24 files. Model configs are not implementations.
8. **Multi-Tenant Backend at 70%** — Prisma schema exists (large), but with the server build broken, actual tenant isolation cannot be verified at runtime.

---

## Build/Test Status

```
BUILD:  FAILING
  - @morphaze/avatar-server: TS2307 Cannot find module 'framer-motion'
    Root cause: src/components/Avatar.tsx (root-level) leaks into server tsconfig
  - 0 of 5 build tasks succeed (all blocked by server failure)

TESTS:  8/10 pass (94/94 individual tests pass)
  - FAIL: tests/conform/unreal-worker.test.ts — missing 'uuid' package
  - FAIL: tests/security/tool-gateway.test.ts — missing TOOL_TOKEN_SECRET env var
  - PASS: 6 smoke tests + 2 other suites

TYPESCRIPT: 3 errors (all framer-motion import in root src/components/)
```

**Immediate fix needed:** Either exclude `src/components/` from server tsconfig, or install framer-motion as a dependency, or move those components into the correct package.

---

## Code Changes Since Prior Audit

```
git log --since="2026-03-30" --oneline
(no output — no commits today since the audit)
```

The audit and codebase are in sync. No code has changed since the audit was generated.

---

## Summary for Swarm Controller

- **Build is broken** — this is the single highest priority fix before any implementation work
- Prior audit is **broadly accurate** but optimistic in some claims (especially Top 10 Strengths)
- **77.5% missing** figure is likely correct or slightly understated
- The 19-agent allocation above maps to the 22 checklist sections with risk-weighted distribution
- Sections 7 (Timeline), 20 (Interaction), 21 (Collaboration) are near-zero and represent the most work
- The Mistral AI orchestrator in `packages/server/` is a significant undocumented subsystem
