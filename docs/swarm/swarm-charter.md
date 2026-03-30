# Morphaze Swarm Charter

> **Created:** 2026-03-30
> **Status:** Phase 3 Implementation — 4/6 waves complete, 20/20 diagnoses done

---

## Shared Doctrine

### Browser-First Strategy
- Move the hot path into the browser
- Keep Unreal/MetaHuman as optional downstream premium lane
- Default user flow: browser-native, near-zero cloud GPU cost
- Browser-native MetaHuman-grade finishing quality
- Preserve likeness before Unreal handoff
- Make browser export real and complete
- Keep premium Unreal finalization isolated and optional
- Make product claims truthful and stronger than competitors

### Non-Negotiables
- No fake implementations or placeholder "done"
- No dead buttons or false claims
- No hidden server-GPU dependence in default path
- Production-ready code only
- Beautiful, premium UX/UI
- Cost-aware architecture (free-tier first)
- Safe schemas and secret handling
- Strong observability

---

## Team Roster (20 Teams)

| # | Team | Mission | Status |
|---|------|---------|--------|
| 1 | flame-pipeline | FLAME Pipeline & Browser-First ML | COMPLETE |
| 2 | glb-export | Export & Output Quality | COMPLETE |
| 3 | arkit-blendshapes | ARKit & Animation Readiness | COMPLETE |
| 4 | auth-security | Auth, Security & Sessions | COMPLETE |
| 5 | landing-truth | Product Truth & Claims | COMPLETE |
| 6 | renderer-audit | 3D Rendering Quality | COMPLETE |
| 7 | server-arch | Server Architecture & Cost | COMPLETE |
| 8 | design-system | Design System & Visual Quality | COMPLETE |
| 9 | build-deploy | Build System & Deployment | COMPLETE |
| 10 | sdk-devex | SDK & Developer Platform | IN PROGRESS |
| 11 | capture-ux | Capture Flow & UX | COMPLETE |
| 12 | editor-ux | Avatar Editor & Customization | COMPLETE |
| 13 | i18n-audit | Internationalization | COMPLETE |
| 14 | perf-caching | Performance & Caching | IN PROGRESS |
| 15 | testing-quality | Testing & QA | COMPLETE |
| 16 | licensing-legal | Licensing & Legal | IN PROGRESS |
| 17 | asset-pipeline | Asset Pipeline & CDN | IN PROGRESS |
| 18 | database-schema | Database & Data Model | IN PROGRESS |
| 19 | docs-audit | Documentation Accuracy | COMPLETE |
| 20 | competitive-analysis | Competitive Positioning | IN PROGRESS |

---

## Critical Findings Summary (Across 14 Completed Teams)

### SEVERITY: ROTATE IMMEDIATELY
- **Production secrets committed to git** — Supabase keys, R2 keys, Stripe keys, HF tokens, DB passwords (Team 4)

### SEVERITY: CRITICAL (Product Truth)
- Shape parameters are pseudo-random stubs, not photo-derived (Teams 1, 5, 11)
- Verification scores hardcoded as constants (75/85/98.5%) (Teams 1, 5, 11)
- Face detection exists but is never called in Quick mode (Teams 1, 11)
- "669 blendshapes" claim is FALSE for browser exports (Teams 2, 3)
- "713 joints" claim is FALSE — zero skeleton in browser GLB (Team 2)
- ARKit weights are provisional hand-crafted approximations (Team 3)
- Auth middleware has fail-open bypass when DB unavailable (Team 4)

### SEVERITY: HIGH (Functionality Gaps)
- GLB export missing morph target geometry and skeleton (Team 2)
- VRM export is dead code — implemented but disconnected (Team 2)
- FBX export doesn't exist — UI only (Team 2)
- Draco compression toggle is decorative (Team 2)
- No auth UI exists (login, signup, password reset) (Team 4)
- No rate limiting on public APIs (Team 4)
- Manrope font never loaded despite 36 references (Team 8)
- Vercel build filter targets wrong package name (Team 9)
- Editor color/appearance panels are UI-only mockups (Team 12)
- 10 of 12 language translations are English stubs (Team 13)
- ~50 hardcoded English strings bypass i18n (Team 13)

### SEVERITY: MEDIUM (Quality Gaps)
- No environment map in 3D viewport (Team 6)
- Post-processing (bloom/DoF) implemented but not wired (Team 6)
- Muted text fails WCAG AA contrast (Team 8)
- Design tokens defined but not adopted by components (Team 8)
- 3 different animation spring configs, no standardization (Team 8)
- Documentation describes stubs as production-ready (Team 19)
- No developer getting-started guide (Team 19)
- Zero unit tests in 15+ packages (Team 15)
- No E2E test automation (Team 15)

### What's Genuinely Production-Quality
- FLAME forward pass math (Team 1)
- Texture projection algorithm (Team 1)
- 3D rendering materials (75-90% MetaHuman quality) (Team 6)
- Service worker + IndexedDB caching (Team 1)
- UI flow (end-to-end capture→process→edit→export) (Team 11)
- Browser-first architecture ($0 server cost) (Team 7)
- Security infrastructure (RLS, tenancy, timing-safe tokens) (Team 4)
- Undo/redo system (50 snapshots, IndexedDB persistence) (Team 12)
- SDK client API reference (95% accurate) (Team 19)
- Smoke/integration test suite (95 cases) (Team 15)
