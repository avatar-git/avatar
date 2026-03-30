# Next Wave Backlog — Avatar (Iteration 1)

Items deferred from iteration 0. Priority order for iteration 1.

---

## CRITICAL (must fix in iteration 1)

### DEF-001 — Wire DECA inference into avatar pipeline
- **Source**: REM-ML-002, CHK-ML-001
- **Severity**: CRITICAL
- **Current state**: `useAvatarPipeline.ts:182-190` generates shape params from `pseudoRandom(hashImageData(photo))` instead of running DECA ONNX inference
- **Why deferred**: Significant scope — requires wiring ONNX session, DECA encoder, and FLAME decoder into the browser pipeline
- **Required skills**: SKL-ML-001, SKL-ML-003, SKL-3D-005, SKL-3D-006
- **Fitness impact**: +15 estimated (core product truth)

### DEF-002 — Wire real verification scores
- **Source**: REM-UX-001, CHK-UX-0022
- **Severity**: CRITICAL
- **Current state**: Verification scores removed (now null), but DreamIDVerifier/TieredVerifier never called. "Verifying identity" step is purely cosmetic.
- **Why deferred**: Depends on DEF-001 (real shape params needed for meaningful similarity comparison)
- **Required skills**: SKL-ML-001, SKL-UX-007
- **Fitness impact**: +8 estimated

### DEF-003 — Fix remaining landing page false claims
- **Source**: Red team findings 1.1-1.7
- **Severity**: CRITICAL (product truth)
- **Current state**: Page claims "Production-ready architecture", lists server capabilities that don't exist (MICA, GFPGAN), shows "52 ARKit Weights" (which are provisional/empty), claims "3 Export Formats" (only GLB works)
- **Required skills**: SKL-BIZ-001, SKL-UX-001
- **Fitness impact**: +10 estimated

## HIGH

### DEF-004 — Fix workers typecheck errors
- **Source**: REM-BUILD-001
- **Severity**: MEDIUM (pre-existing, not regression)
- **Current state**: `workers/src/texture.worker.ts` has 4 type errors — undeclared `@morphaze/avatar` import
- **Required skills**: SKL-FE-003

### DEF-005 — Add server-side face validation
- **Source**: Red team finding 3.3
- **Severity**: MEDIUM
- **Current state**: Face detection is client-side only. Button is disabled but DevTools can bypass.
- **Required skills**: SKL-BE-001, SKL-ML-002

### DEF-006 — Fix dashboard API key generation
- **Source**: Red team finding 2.3
- **Severity**: HIGH (security)
- **Current state**: API keys generated client-side with Math.random() — not cryptographically secure
- **Required skills**: SKL-OPS-004, SKL-BE-001

## Server Pipeline Stubs (documented, intentional for browser-first MVP)

Red team findings 2.1-2.8: Unreal worker, likeness evaluator, text-to-avatar, SMPL-X, batch processing, asset upload — all stubs. These are by design for the browser-first architecture. Track but don't prioritize until server pipeline is scoped.
