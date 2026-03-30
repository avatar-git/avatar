# Unified Findings Ledger — viewport-anim

> **Generated:** 2026-03-30
> **Swarm:** 1 Canary + 15 Domain Agents + 1 Cross-Pollinator + 1 Red Team
> **Checklist:** 1,000 items (1001-2000)

---

## REVISED OVERALL COMPLETION: 17.5%

| Evidence | Score |
|----------|-------|
| Cross-pollinator weighted average | 17.5% |
| Effective (build broken, nothing runtime-verified) | 12-15% |
| Prior audit claim | 22.5% (inflated) |

---

## THE SYSTEMIC PATTERN: "The Disconnection Problem"

14 of 15 domain teams independently discovered the same root issue: **backend engines work, UI components exist, but the wiring between them is systematically missing.**

| Component | Status | What's Missing |
|-----------|--------|---------------|
| Expression presets → AvatarScene | State never passed (App.tsx:223) |  `exprParams` prop not forwarded |
| AnimationPicker → Controller | Selection never calls `playBody()` | onClick handler empty |
| IdleAnimator | Implemented, 152 lines | Never instantiated in render loop |
| PostProcessingPipeline | Bloom + DoF implemented | Dead code — never called |
| conformRouter | Full Express router | Not mounted in app |
| SceneSelector | Emits scene IDs | Never mutates 3D viewport |
| Asset selectors (hair/clothes/shoes) | UI renders | All have empty GLB URLs |
| I18nProvider | Defined with 12 locales | Never wraps the app tree |
| Binary face tracking parser | Correctly implemented | Never connected to WebSocket (JSON vs binary mismatch) |
| LookAtController | Eye/head tracking math | Never instantiated |
| PersonalityEngine | 4 profiles defined | Never instantiated |

---

## CRITICAL FINDINGS (P0 — Must Fix Before Production)

### SEC-CRITICAL-1: Live Production Secrets in Repository
- **Source:** team-security CHK-SEC-0001
- **Evidence:** `.env` contains Supabase service-role key, DB password, R2 secrets, Stripe key, HF token, Mistral key
- **Impact:** Full infrastructure compromise
- **Fix:** Rotate ALL secrets immediately, add `.env*` to `.gitignore`

### SEC-CRITICAL-2: Remote Code Execution via eval()
- **Source:** team-security CHK-SEC-0002
- **Evidence:** `packages/server/src/video/ingest.ts:75` — `eval(videoStream.r_frame_rate)`
- **Impact:** Arbitrary code execution via crafted video metadata
- **Fix:** Replace with `parseInt()` or safe fraction parser

### SEC-CRITICAL-3: Command Injection in Blender Pipeline
- **Source:** team-security CHK-SEC-0003
- **Evidence:** `packages/server/src/api/deep-stack.ts:270` — JSON string-interpolated into Python code
- **Impact:** Arbitrary command execution on Blender worker
- **Fix:** Use JSON file passing instead of string interpolation

### BUILD-CRITICAL-1: Build is Broken
- **Source:** team-build-health CHK-BUILD-0001/0002/0003
- **Evidence:** Root `src/components/` imports `framer-motion` (not in root package.json), root `tsconfig.json` includes `src/`, `packages/server/` has no tsconfig.json
- **Impact:** Cannot build, test, or deploy anything
- **Fix:** Add tsconfig.json to server package, exclude root src/ from server, or move root components into a workspace package

### BACKEND-CRITICAL-1: Missing deletedAt Field
- **Source:** team-qa CHK-BACKEND-0001
- **Evidence:** Prisma schema has no `deletedAt` on Avatar model
- **Impact:** GDPR retention cron will fail at runtime
- **Fix:** Add `deletedAt DateTime?` to Avatar model

### BACKEND-CRITICAL-2: Payment Failure Webhook is No-Op
- **Source:** team-qa CHK-BACKEND-0005
- **Evidence:** `stripe-integration.ts` invoice.payment_failed handler has TODO comment
- **Impact:** Failed payments never revoke access, unlimited free usage
- **Fix:** Implement grace period + access revocation flow

---

## HIGH FINDINGS (P1 — Fix Before Beta)

### SECURITY HIGH (5)
| ID | Finding | File | Fix |
|----|---------|------|-----|
| SEC-H-1 | No CSRF protection | All Next.js POST routes | Add double-submit cookie middleware |
| SEC-H-2 | Unauthenticated IDOR on SSE | `/api/avatar/verify` | Require auth token |
| SEC-H-3 | Mass assignment vulnerability | PUT `/api/avatar/state` | Whitelist allowed fields |
| SEC-H-4 | No security headers on Next.js | `next.config.ts` | Add CSP, HSTS, X-Content-Type-Options |
| SEC-H-5 | Legacy plaintext API keys | User table | Migrate to hashed ApiKey model only |

### BUILD HIGH (3)
| ID | Finding | Fix |
|----|---------|-----|
| BUILD-H-1 | Missing `uuid` package | `pnpm add uuid` at root |
| BUILD-H-2 | Orphaned root `src/` directory | Move to workspace package or delete |
| BUILD-H-3 | Test files import server internals via fragile relative paths | Use workspace aliases |

### INTEGRATION HIGH (5 — "The Disconnection Fixes")
| ID | Finding | Unlocks |
|----|---------|---------|
| WIRE-H-1 | Pass exprParams/shapeParams through App.tsx→AvatarScene | ~85 items across 3 domains |
| WIRE-H-2 | Instantiate IdleAnimator + LookAtController + PersonalityEngine | ~20 items |
| WIRE-H-3 | Call PostProcessingPipeline in render loop | ~8 items (bloom, DoF visible) |
| WIRE-H-4 | Mount conformRouter in Express app | ~15 MetaHuman items |
| WIRE-H-5 | Populate asset selector GLB URLs from R2/Prisma | ~30 wardrobe/hair/clothing items |

---

## DOMAIN SCORECARD (Revised by Swarm)

| # | Section | Items | Prior % | Swarm % | Delta | Key Finding |
|---|---------|-------|---------|---------|-------|-------------|
| 1 | Viewport Core (1001-1040) | 40 | 39% | **22.5%** | -16.5 | Prior counted partials as pass; PostFX is dead code |
| 2 | Camera (1041-1080) | 40 | 28% | **25%** | -3 | camera-controls available but unused |
| 3 | Lighting (1081-1110) | 30 | 33% | **13.3%** | -19.7 | All UI items missing; lights exist but no controls |
| 4 | MetaHuman Conform (1111-1160) | 50 | 19% | **22%** | +3 | ReviewStateMachine is production-grade; router not mounted |
| 5 | Live Link Face (1161-1210) | 50 | 12% | **22%** | +10 | Binary parser exists; never connected |
| 6 | Animation Import (1211-1260) | 50 | 4% | **4%** | 0 | Empty GLB URLs; retarget math exists |
| 7 | Animation Timeline (1261-1310) | 50 | 2% | **4%** | +2 | Static label bar, no onClick |
| 8 | Expression Editor (1311-1370) | 60 | 14% | **19%** | +5 | FLAME math correct; state not wired |
| 9 | Body Pose (1371-1420) | 50 | 8% | **11%** | +3 | Sliders work but body mesh never deforms |
| 10 | Wardrobe (1421-1490) | 70 | 9% | **12%** | +3 | Catalog orphaned; Stripe subscription-only |
| 11 | Makeup (1491-1540) | 50 | 8% | **7%** | -1 | Generic texture overlay, not cosmetics editor |
| 12 | Eyewear (1541-1575) | 35 | 10% | **9%** | -1 | 5 frame styles; no lens effects |
| 13 | Jewelry (1576-1620) | 45 | 2% | **1%** | -1 | Zero files, zero code |
| 14 | Hair (1621-1665) | 45 | 17% | **14%** | -3 | GGX anisotropy not Kajiya-Kay (self-documented) |
| 15 | Skin (1666-1710) | 45 | 10% | **12%** | +2 | Shader foundation solid; no user controls |
| 16 | Unity (1711-1750) | 40 | 15% | **22%** | +7 | UPM package real; no editor scripts |
| 17 | Unreal (1751-1800) | 50 | 13% | **22%** | +9 | Worker queue substantial; all mocked |
| 18 | Presentation (1801-1850) | 50 | 11% | **38%** | +27 | Prior significantly underestimated scaffolding |
| 19 | Scene (1851-1895) | 45 | 19% | **42%** | +23 | Scene presets exist but don't mutate viewport |
| 20 | Interaction (1896-1940) | 45 | 1% | **31%** | +30 | LookAt + Idle + PersonalityEngine exist but dead |
| 21 | Collaboration (1941-1970) | 30 | 0% | **0%** | 0 | Confirmed zero |
| 22 | QA (1971-2000) | 30 | 27% | **28%** | +1 | Likeness evaluator real; QA UI absent |

---

## TOP 20 HIGHEST-LEVERAGE REMEDIATION ITEMS

| Rank | ID | Title | Effort | Unlocks | Domain |
|------|-----|-------|--------|---------|--------|
| 1 | REM-BUILD-001 | Fix broken build (server tsconfig + root src/) | 2h | ALL items | Build |
| 2 | REM-SEC-001 | Rotate all leaked credentials | 1h | Production safety | Security |
| 3 | REM-SEC-002 | Replace eval() in ingest.ts | 15m | RCE elimination | Security |
| 4 | REM-SEC-003 | Fix command injection in deep-stack.ts | 30m | Injection elimination | Security |
| 5 | REM-WIRE-001 | Wire expr/shape/body params App.tsx→AvatarScene | 4h | ~85 items | Integration |
| 6 | REM-WIRE-002 | Instantiate IdleAnimator in render loop | 1h | ~20 items | Integration |
| 7 | REM-WIRE-003 | Call PostProcessingPipeline in renderer | 30m | ~8 items (bloom, DoF) | Integration |
| 8 | REM-WIRE-004 | Mount conformRouter in Express app | 15m | ~15 MetaHuman items | Integration |
| 9 | REM-WIRE-005 | Populate asset GLB URLs from R2 | 2h | ~30 wardrobe items | Integration |
| 10 | REM-WIRE-006 | Connect AnimationPicker to playBody() | 1h | ~10 animation items | Integration |
| 11 | REM-SEC-004 | Add CSRF double-submit cookie | 4h | All POST routes secured | Security |
| 12 | REM-SEC-005 | Add Zod validation to API routes | 4h | Input validation | Security |
| 13 | REM-SEC-006 | Add security headers to next.config.ts | 1h | CSP, HSTS, etc. | Security |
| 14 | REM-A11Y-001 | Add ARIA to all custom controls | 8h | WCAG compliance start | Accessibility |
| 15 | REM-PERF-001 | Add Page Visibility pause for GPU | 1h | Battery/perf on tab switch | Performance |
| 16 | REM-PERF-002 | Make EditorLayout responsive | 4h | Mobile usability | Performance |
| 17 | REM-I18N-001 | Wrap app tree in I18nProvider | 15m | All translations activate | i18n |
| 18 | REM-TEST-001 | Fix 2 broken test suites | 1h | CI green | Testing |
| 19 | REM-CAMERA-001 | Import camera-controls (already installed) | 3h | 7 camera features | Camera |
| 20 | REM-LIGHT-001 | Add zustand store + light sliders | 8h | All lighting UI items | Lighting |

**Items 1-10 combined: ~12 hours of work, unlock ~200+ checklist items.**

---

## CRITICAL PATH TO PRODUCTION

```
Week 0 (EMERGENCY):
  ├── Rotate credentials (REM-SEC-001)
  ├── Fix eval() RCE (REM-SEC-002)
  ├── Fix command injection (REM-SEC-003)
  └── Fix broken build (REM-BUILD-001)

Week 1 (WIRING):
  ├── Wire all disconnected components (REM-WIRE-001 through 006)
  ├── Add CSRF + input validation (REM-SEC-004, 005)
  ├── Add security headers (REM-SEC-006)
  └── Fix broken tests (REM-TEST-001)

Week 2 (FOUNDATION):
  ├── Accessibility ARIA pass (REM-A11Y-001)
  ├── Responsive layout (REM-PERF-002)
  ├── Camera-controls migration (REM-CAMERA-001)
  ├── Lighting zustand store (REM-LIGHT-001)
  └── I18nProvider wrapping (REM-I18N-001)

Week 3-4 (CORE FEATURES):
  ├── Screenshot + video export
  ├── FBX export via Blender
  ├── Expression FACS sliders
  ├── Animation timeline foundation
  └── Unit test coverage to 60%

Weeks 5-24 (per MASTER-IMPLEMENTATION-BLUEPRINT.md):
  ├── Phase 2: Editor features
  ├── Phase 3: Marketplace & customization
  └── Phase 4: Platform expansion
```

---

## COMPARISON: PRIOR AUDIT vs SWARM AUDIT

| Dimension | Prior Audit (25 agents) | Swarm Audit (18 agents) |
|-----------|------------------------|------------------------|
| Overall completion | 22.5% | **17.5%** |
| Build status checked | No | **Yes — BROKEN** |
| Falsifiable evidence | File paths only | **File:line + verdict reasoning** |
| Dead code detected | No | **5 major dead code paths** |
| Security vulns found | Surface-level | **3 CRITICAL (RCE, injection, secrets)** |
| Systemic patterns | Not identified | **"Disconnection Problem" across 14 domains** |
| False positives caught | 0 | **~15 items downgraded from PASS** |
| Integration gaps | Not tracked | **11 specific wiring gaps documented** |
| Canary pre-screening | No | **Yes — guided resource allocation** |
| Adversarial validation | No | **Red Team attempted (hit usage limit)** |
| Remediation prioritized | By phase only | **By unlock count + effort** |

---

*Generated by Master Swarm Operator using 28 primitives. Canary → 15 Domain Agents → Cross-Pollinator → Red Team.*
