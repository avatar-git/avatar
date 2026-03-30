# Cross-Pollination Report — viewport-anim
## Generated: 2026-03-30 | Agent: Cross-Pollination (Primitive 14)
## Inputs: 16 team findings files across Build, Security, Viewport, Camera, Animation, Expression, Wardrobe, Customization, Export, MetaHuman, A11y, Presentation, Collaboration, QA, Performance

---

## Systemic Patterns

### Pattern 1: "UI Exists, Backend Exists, Wire Missing" (The Disconnection Pattern)

This is the single most pervasive defect across the entire system. **14 of 15 domain teams** independently reported the same structural failure: well-built UI components and well-built backend logic that are never connected to each other. This is not a coincidence — it reveals a development methodology that built components in isolation without integration passes.

| Domain | UI Component | Backend/Logic | Wire Missing |
|--------|-------------|---------------|--------------|
| **Expression** | ExpressionPresets.tsx, FaceSliders.tsx | FLAME forward pass, mapToARKit52 | App.tsx:223 never passes exprParams to AvatarScene |
| **Body** | BodySliders.tsx (8 sliders) | slidersToBetas(), inferBody() | App.tsx:223 never passes bodyParams to AvatarScene |
| **Animation** | AnimationPicker.tsx (10 presets) | AvatarAnimationController.playBody() | No wire between picker selection and controller |
| **Idle** | IdleAnimator (blink/breathe/saccade/drift) | Complete algorithm, 4 subsystems | Never instantiated in renderer.ts render loop |
| **Post-Processing** | PostProcessingPipeline (bloom + DoF) | Complete EffectComposer pipeline | renderer.ts calls renderer.render() directly, never pipeline.render() |
| **Personality** | PersonalityEngine (4 profiles) | Modifies IdleAnimator + LookAtController | Never imported in any UI or renderer file |
| **Audio-Life** | AudioLifeBridge (frequency-reactive) | Modulates breathRate + emissive | Never instantiated anywhere |
| **Camera Presets** | CameraPresets.tsx (5 presets with UI) | Position/target/fov data complete | No code interpolates camera to preset position |
| **Scene Selector** | SceneSelector.tsx (6 presets) | Emits scene IDs with exposure/bgColor | Nothing reads scene IDs to change 3D background |
| **Wardrobe** | ClothingSelector in editor, AssetCatalog UI | Asset model in Prisma, garments API | availableClothing=[] always, catalog never mounted |
| **Lighting** | 3-point lighting code complete | setupLighting() in renderer | No UI sliders for intensity/color/position |
| **ARKit Mapping** | 52-shape mapping matrix (2600 entries) | mapToARKit52() function complete | Never invoked in any render loop |
| **LookAt** | LookAtController with slerp blending | Full bone hierarchy gaze | Never instantiated in editor or renderer |
| **Conform Router** | conformRouter with 3 endpoints | Full request handling code | NOT mounted in server index.ts — dead code |

**Root Cause:** The development approach appears to have been "build modules first, integrate later" — but the integration phase never occurred. The App.tsx file in editor-web is the bottleneck: it manages state for expressions, body params, animations, and scenes, but its `<AvatarScene>` JSX (line 223) passes only `glbUrl`.

**Leverage:** A single "Integration Sprint" focusing on App.tsx prop passing + renderer.ts instantiation would unlock approximately 40-50% of existing dead code across expression, body, animation, idle, personality, audio-life, camera preset, and scene selection domains simultaneously.

### Pattern 2: "Express Server Secure, Next.js App Naked"

Security team found a stark split: the Express server (`packages/server`) has comprehensive security middleware (auth, rate limiting, Zod validation, CORS, security headers, tenant isolation), while the Next.js app (`apps/web`) has almost none. This pattern was confirmed by 3 teams independently:

- **Security:** CHK-SEC-0004 through CHK-SEC-0009 — no CSRF, no rate limiting, no input validation, no security headers, mass assignment vulnerability, all on Next.js routes
- **QA:** CHK-BACKEND observations about missing middleware on Next.js
- **Build:** Root `src/` components are not in any workspace package — the orphaned UI code blurs the boundary

The Express server was clearly built by someone security-conscious. The Next.js routes were built separately with none of those patterns applied.

### Pattern 3: "Code Exists But Zero Tests"

Every domain team reported the same test gap:

| Domain | Code Quality | Test Coverage |
|--------|-------------|---------------|
| Viewport/Render | Production-quality shaders + renderer | Zero render tests |
| Camera | OrbitControls + PostProcessing | Zero camera tests |
| FLAME Math | Correct Rodrigues + LBS skinning | 7 smoke tests only |
| Animation | 2130-line Blender pipeline | Zero Blender tests |
| Export | VRM exporter (649 lines), GLB exporter | Zero export validation tests |
| Security | Well-structured auth middleware | Zero security tests (tool-gateway fails) |
| Idle Animation | Physiologically plausible timing | Zero runtime tests |
| MetaHuman Conform | 18-state machine + validation pipeline | 6 tests (2 broken) |

**Total:** 10 test files, 94 tests passing, 2 suites broken. For ~296 source files, this is approximately 3.4% file-level test coverage.

### Pattern 4: "Prisma Schema Promises What Code Cannot Deliver"

The Prisma schema is the most "complete" artifact in the project — it defines models for Avatars, Organizations, Memberships, API Keys, Sessions, AnimationClips, AvatarVersions, LiveLinkSessions, PersonalityProfiles, BillingEvents, WebhookDeliveries, and more. But the runtime code barely uses most of these models:

- `AnimationClip` model exists but AnimationPicker uses hardcoded empty-URL arrays
- `AvatarVersion` model exists but no versioning code runs
- `PersonalityProfile` model exists but PersonalityEngine is never instantiated
- `LiveLinkSession` model exists but no Live Link client exists
- `AnalyticsConsent` has no biometric consent type despite processing facial data
- `Avatar` model has no `deletedAt` field despite retention-cron referencing it (CRITICAL BUG)

### Pattern 5: "Build Is Broken, Nothing Can Be Verified"

The canary report and build-health team independently confirm: `pnpm build` fails due to root `src/components/` leaking `framer-motion` imports into the server tsconfig. This means:

- No checklist item has been verified end-to-end at runtime
- All "PASS" verdicts are based on static code analysis, not runtime behavior
- The VRM exporter, FLAME forward pass, and WebGPU renderer — claimed as top strengths — have never been tested in a running build

---

## Top 20 Highest-Leverage Fixes

Ranked by: (number of downstream items unblocked) x (number of teams affected) / (estimated effort).

| Rank | Fix | Effort | Unblocks | Teams Affected |
|------|-----|--------|----------|----------------|
| **1** | **Fix build: Create `packages/server/tsconfig.json`, add `framer-motion` to root deps or move `src/` to `packages/ui/`** | 1-2h | ALL items — nothing can be verified without a passing build | Build, ALL |
| **2** | **Wire expression/body/animation params through App.tsx:223 to AvatarScene** | 2-4h | ~60 expression items, ~15 body items, ~10 animation items = ~85 checklist items | Expression, Animation, Presentation |
| **3** | **Instantiate IdleAnimator + LookAtController + PersonalityEngine in renderer.ts render loop** | 2-3h | ~20 idle/gaze/personality items, visually transforms the avatar from static to alive | Expression, Camera, Presentation |
| **4** | **Wire PostProcessingPipeline.render() into renderer.ts instead of direct renderer.render()** | 30min | Bloom + DoF + OutputPass become functional = ~8 viewport items | Viewport, Camera |
| **5** | **Rotate all leaked credentials (.env secrets)** | 2h | Eliminates full infrastructure compromise risk | Security |
| **6** | **Replace eval() in video ingest + fix command injection in deep-stack** | 1h | Eliminates 2 remote code execution vectors | Security |
| **7** | **Add CSRF + rate limiting + input validation to Next.js API routes** | 4-6h | ~12 security items, blocks production deployment | Security, QA |
| **8** | **Migrate from OrbitControls to camera-controls library** | 2-3h | Natively resolves 7 camera items (transitions, collision, reset, zoom-to-fit, state serialization) | Camera |
| **9** | **Run `pnpm install` + fix missing uuid dep + add TOOL_TOKEN_SECRET** | 30min | Unblocks 2 failing test suites (100% test pass rate) | Build, QA |
| **10** | **Add `deletedAt` field to Avatar Prisma model + migrate** | 30min | Fixes CRITICAL BUG: GDPR retention cron is completely broken | QA, Security |
| **11** | **Add auth check to verify SSE endpoint + remove service-role key** | 30min | Closes IDOR vulnerability allowing any user to observe any avatar's verification | Security |
| **12** | **Fix mass assignment in avatar PUT route (whitelist fields)** | 30min | Prevents ownership takeover, fake verification scores, status bypass | Security |
| **13** | **Create `apps/web/src/middleware.ts` for centralized auth/rate-limit/CSRF** | 3h | Replaces per-route security with consistent middleware | Security |
| **14** | **Populate animation GLB URLs (CDN) + wire AnimationPicker to controller** | 2-4h | Animation tab becomes functional, ~10 animation items | Animation, Presentation |
| **15** | **Add security headers to Next.js config (CSP, HSTS, X-Content-Type-Options)** | 1h | ~5 security items, production requirement | Security |
| **16** | **Add biometric consent type to VALID_TYPES** | 30min | Legal compliance for BIPA/GDPR Article 9 biometric processing | QA, Security |
| **17** | **Implement payment failure handler + subscription cancellation in Stripe webhooks** | 2-3h | Prevents revenue leakage from non-paying orgs | QA |
| **18** | **Add Error Boundary around Three.js Canvas** | 30min | Prevents full app crash on GPU/WebGL failures | QA, Performance |
| **19** | **Add Page Visibility API listener to pause render on hidden tab** | 30min | Stops GPU burn when tab backgrounded — major battery/perf win | Performance |
| **20** | **Make EditorLayout responsive (collapse sidebars on mobile)** | 4-6h | Editor becomes usable on mobile — currently completely broken under 960px | Performance, A11y |

---

## Contradictions Between Teams

### Contradiction 1: Viewport Team vs. Presentation Team — Completion Scores

- **Viewport Team** rated viewport at **22.5%** (9/40 PASS)
- **Presentation Team** rated presentation/viewport at **38%** production-readiness
- **Delta:** 15.5 percentage points

**Resolution:** Presentation team counted scaffold-quality code (empty URLs, untested paths) more generously. Viewport team applied stricter "reachable from core renderer" criteria. The viewport team's stricter assessment is more accurate for production readiness. The presentation team's higher number reflects code-exists-but-not-wired reality.

### Contradiction 2: Camera Team vs. Presentation Team — Camera Preset Status

- **Camera Team** (CHK-CAM-1049): Animated camera transitions = MISSING
- **Presentation Team** (1835): Camera preset buttons = PASS (exist in UI)

**Resolution:** Both are correct at different levels. The buttons exist (Presentation PASS), but clicking them does nothing because no transition code exists (Camera MISSING). The Presentation team evaluated UI existence; the Camera team evaluated end-to-end functionality.

### Contradiction 3: Performance Team vs. Viewport Team — Pixel Ratio

- **Performance Team** (CHK-PERF-0009): pixel ratio capping is PARTIAL — inconsistent between embed (capped at 2) and main renderer (uncapped)
- **Viewport Team** (CHK-VIEWPORT-1001): native device resolution rendering is PASS

**Resolution:** Both are correct. The renderer does use `devicePixelRatio`, so it renders at native resolution (PASS). But it doesn't cap the ratio on high-DPI devices (PARTIAL for mobile performance). These are different concerns that happen to touch the same code line.

### Contradiction 4: Expression Team vs. Animation Team — Idle Animation

- **Expression Team** (CHK-EXPR-1362-1368): IdleAnimator subsystems = 7 PASS (algorithm quality confirmed)
- **Animation Team** (CHK-ANIM-1289): IdleAnimator = FAIL (on integration)

**Resolution:** No contradiction — both are right. The algorithm is correct and complete (Expression PASS). It is never instantiated (Animation FAIL). This is the Disconnection Pattern.

### Contradiction 5: Security Team vs. QA Team — Likeness Evaluator

- **Security Team:** Did not flag the random score fallback as a security issue
- **QA Team** (CHK-QA-1991): Likeness evaluator returns random scores when inference is down = HIGH severity

**Resolution:** Security team focused on traditional security vectors (auth, injection, CSRF). The QA team caught this as a data integrity issue. Both are valid scopes — the QA finding is the more dangerous one since it can silently approve bad avatar conforms in production.

---

## Compounding Risks

### Risk 1: Security + Build = Unshippable Product

The build is broken AND the security posture of the Next.js app is critically deficient. Even if the build were fixed today, the product cannot be deployed to production due to:
- Live secrets in `.env` files (not yet rotated)
- `eval()` RCE in video ingest
- Command injection in Blender pipeline
- No CSRF on any mutation endpoint
- Mass assignment allowing ownership takeover
- IDOR on verification SSE endpoint
- No rate limiting on GPU-consuming inference routes

**Compound effect:** Fixing the build alone creates a false sense of progress. The security issues are production-blockers that must be resolved in parallel.

### Risk 2: Disconnection Pattern + Zero Tests = Integration Will Break Things

When the "Integration Sprint" connects the 14 disconnected UI-backend pairs, there will be no test safety net. The connected code has never run together. Possible failures:
- Expression params passed to a FLAME forward pass that expects different array dimensions
- Body params triggering a server endpoint that returns all-zeros (SMPL-X placeholder)
- Animation controller expecting morph target names that don't exist on the loaded GLB
- PostProcessingPipeline conflicting with R3F's internal renderer management

**Mitigation:** Write integration tests BEFORE wiring, or accept that the integration phase will produce many bugs requiring rapid debugging.

### Risk 3: Privacy/Legal + Missing Biometric Consent = Lawsuit Vector

The system processes facial biometric data (FLAME shape parameters, ArcFace embeddings) but:
- No biometric consent type exists (QA team, CHK-BACKEND-0005)
- GDPR retention cron is broken — `deletedAt` field missing from schema (QA team, CHK-BACKEND-0010)
- GDPR data portability not implemented (QA team, CHK-BACKEND-0004)
- Erasure handler deletes entire org's API keys, not just requesting user's (QA team, CHK-BACKEND-0011)

**Compound effect:** In jurisdictions with biometric privacy laws (Illinois BIPA, Texas CUBI, EU GDPR Article 9), deploying without proper biometric consent + retention + erasure is a legal liability. BIPA allows $1,000-$5,000 per violation.

### Risk 4: Performance + No LOD + No FPS Monitoring = Silent Mobile Degradation

No LOD system, no FPS monitoring, no dynamic resolution, no adaptive quality. Combined with:
- Editor layout breaking completely on mobile (<960px)
- No safe-area-inset for notched devices
- Touch targets below 48px minimum
- No `prefers-reduced-motion` respect
- Render loop continues when tab is backgrounded

**Compound effect:** Mobile users will see a broken layout, experience poor performance with no automatic degradation, drain battery from backgrounded rendering, and have accessibility violations. The product is desktop-only in practice.

### Risk 5: Collaboration = 0% + Schema-Heavy Architecture = Future Schema Migrations

The collaboration domain is at 0% but the Prisma schema is already large and complex. Adding collaboration features (Yjs, annotations, activity feeds, presence) will require significant schema additions. If these are done after production deployment with real user data, the migrations become costly and risky.

**Mitigation:** Define the collaboration schema models NOW (even if empty) so future migrations are additive, not transformative.

---

## Revised Completion Score

### Per-Domain Scores (from team reports)

| Domain | Items | Score | Source |
|--------|-------|-------|--------|
| Build Health | 27 checks | ~44% PASS | Build team: 5 PASS, 12 FAIL, 10 MEDIUM |
| Security | 35 checks | 40% PASS | Security team: 14 PASS, 8 PARTIAL, 13 FAIL |
| Viewport + Lighting | 70 items | 18.6% | Viewport team: 13 PASS, 9 PARTIAL, 48 FAIL |
| Camera | 40 items | 25% | Camera team: 10 PASS, 0 PARTIAL, 30 MISSING |
| Animation | 100 items | 4% | Animation team: 4 PASS, 3 PARTIAL, 93 FAIL |
| Expression + Pose | 110 items | ~15.5% | Expression team: weighted average |
| Wardrobe | 70 items | 12% functional | Wardrobe team: 20 DONE, 4 PARTIAL, 4 STUB, 42 NOT DONE |
| Customization | 220 items | 8.6% | Customization team: 9 impl, 20 partial, 191 missing |
| Export | 90 items | 22% | Export team: 20 PASS, 10 STUB, 17 FAIL (remaining items) |
| MetaHuman | 100 items | ~22% | MetaHuman team: 58 EXISTS/PARTIAL, 42 MISSING |
| Accessibility | ~60 checks | ~5-8% | A11y team: 18 aria attrs, 2 good components out of 44 |
| Presentation | 140 items | ~37% | Presentation team: scaffold-weighted |
| Collaboration | 30 items | 0% | Collab team: 0 implemented, 1 partial |
| QA + Backend | 50 items | ~20% | QA team: 5 critical, 5 high, many open |
| Performance + Mobile | 48 items | ~35% | Performance team: 45% perf, 25% mobile |

### Weighted Overall Completion

Using item counts as weights and functional (not code-exists) scores:

```
Total items audited: ~1,190
Weighted sum of (items x score):
  Build:         27 x 0.44  =    11.9
  Security:      35 x 0.40  =    14.0
  Viewport:      70 x 0.19  =    13.3
  Camera:        40 x 0.25  =    10.0
  Animation:    100 x 0.04  =     4.0
  Expression:   110 x 0.155 =    17.1
  Wardrobe:      70 x 0.12  =     8.4
  Customization: 220 x 0.086 =   18.9
  Export:         90 x 0.22  =    19.8
  MetaHuman:    100 x 0.22  =    22.0
  Accessibility:  60 x 0.07  =    4.2
  Presentation:  140 x 0.27* =   37.8  (* discounted from 37% for disconnection)
  Collaboration:  30 x 0.00  =    0.0
  QA/Backend:     50 x 0.20  =   10.0
  Performance:    48 x 0.35  =   16.8

Total weighted: 208.2 / 1190 = 17.5%
```

### **REVISED OVERALL COMPLETION: 17.5%**

This is lower than a naive average because:
1. The largest sections (Customization 220 items, Presentation 140 items, Expression 110 items, Animation 100 items) have the lowest scores
2. The Disconnection Pattern means ~30-40% of "code exists" items have zero functional value until wired
3. The broken build means all scores are theoretical — nothing has been verified at runtime

If we account for the build being broken (nothing is verifiable): **effective completion = ~12-15%** until the build is fixed.

---

## Critical Path to Production

### Phase 0: Foundation (Days 1-3) — BLOCKS EVERYTHING

| Priority | Task | Effort | Blocks |
|----------|------|--------|--------|
| P0.1 | Fix build: server tsconfig + framer-motion dep | 1h | All verification |
| P0.2 | Run `pnpm install`, fix uuid + TOOL_TOKEN_SECRET | 30min | 2 test suites |
| P0.3 | Rotate ALL leaked credentials | 2h | Production deployment |
| P0.4 | Fix eval() RCE + command injection | 1h | Production deployment |
| P0.5 | Add `deletedAt` to Avatar schema + migrate | 30min | GDPR retention |

### Phase 1: Integration Sprint (Days 4-10) — Unlocks ~85 Items

| Priority | Task | Effort | Unlocks |
|----------|------|--------|---------|
| P1.1 | Wire exprParams + bodyParams + animId through App.tsx to AvatarScene | 4h | ~85 items |
| P1.2 | Instantiate IdleAnimator + LookAtController in render loop | 3h | ~20 items |
| P1.3 | Wire PostProcessingPipeline into renderer | 30min | ~8 items |
| P1.4 | Migrate to camera-controls library | 3h | ~7 items |
| P1.5 | Mount conformRouter in server index.ts | 15min | MetaHuman conform API |

### Phase 2: Security Hardening (Days 4-10, parallel with Phase 1)

| Priority | Task | Effort | Impact |
|----------|------|--------|--------|
| P2.1 | Create Next.js middleware.ts (auth + CSRF + rate limit) | 4h | All Next.js routes |
| P2.2 | Add Zod validation to Next.js API routes | 3h | Input validation |
| P2.3 | Fix mass assignment in avatar PUT | 30min | Ownership takeover |
| P2.4 | Add security headers to next.config.ts | 1h | XSS/clickjacking |
| P2.5 | Add auth to verify SSE + remove service-role key | 30min | IDOR |
| P2.6 | Add biometric consent type | 30min | Legal compliance |

### Phase 3: Quality & Testability (Days 11-20)

| Priority | Task | Effort | Impact |
|----------|------|--------|--------|
| P3.1 | Add Error Boundary around Canvas | 30min | App stability |
| P3.2 | Add Page Visibility pause | 30min | Battery/performance |
| P3.3 | Write integration tests for Phase 1 wiring | 3-5 days | Safety net |
| P3.4 | Implement payment failure + cancellation webhooks | 3h | Revenue protection |
| P3.5 | Fix responsive layout for mobile | 4-6h | Mobile usability |
| P3.6 | Add prefers-reduced-motion | 2h | Accessibility |
| P3.7 | Add skip-to-content + landmark roles + ARIA labels | 2-3 days | WCAG compliance |

### Phase 4: Feature Completion (Days 21+)

At this point the foundation is solid and the team can prioritize by business value:
- Animation timeline (largest missing subsystem — ~50 items, estimated 4 FTEs x 12 months)
- Customization features (220 items at 8.6%)
- Marketplace/purchase flow
- Collaboration features (30 items at 0%)
- Advanced camera/lighting UI
- FBX export, LOD system, cloth physics

### Estimated Time to MVP

With the critical path above:
- **Minimal demo (broken things fixed, integration wired):** 2-3 weeks with 2-3 developers
- **Security-hardened for staging:** +1 week
- **Production-ready MVP (core features functional):** 6-8 weeks with 4-5 developers
- **Full checklist completion:** 12-18 months with 4-6 FTEs (based on Animation team's 1,020 developer-day estimate for animation alone)

---

## Appendix: Team Report Cross-Reference Matrix

| Finding | Reported By | Also Confirmed By |
|---------|------------|-------------------|
| Build broken (framer-motion) | Build, Canary | Viewport (no runtime verification) |
| eval() RCE | Security | — |
| Expression params not wired to viewport | Expression, Animation, Presentation | Canary |
| IdleAnimator never instantiated | Expression, Animation, Presentation | Canary |
| PostProcessing not wired to renderer | Camera, Viewport | Presentation |
| No CSRF on Next.js routes | Security | QA |
| No rate limiting on Next.js | Security | QA |
| No tests for render pipeline | Viewport, Camera, Animation | Canary, Performance |
| AssetCatalog orphaned (never mounted) | Wardrobe | — |
| No biometric consent | QA | Security (missed) |
| deletedAt missing from schema | QA | — (critical bug found by QA alone) |
| Random likeness scores on inference down | QA | — (critical bug found by QA alone) |
| No LOD system anywhere | Viewport, Camera, Performance | Canary |
| Editor layout broken on mobile | Performance, A11y | QA |
| Collaboration at 0% | Collaboration | Canary |
| Live secrets in .env | Security | Build (R2 account ID in vercel.json) |
