# Quality Gates & Deployment Audit -- P1 Findings

**Team:** Quality Gates & Deployment Audit
**Date:** 2026-03-29
**Scope:** Items 27, 28, 29, 30
**Severity scale:** CRITICAL > HIGH > MEDIUM > LOW

---

## Item 27: Product Promise Integrity Weak in UI and Fallback Transparency

### CHK-QUALITY-001 -- "MetaHuman-grade quality" claim on hero page (UNQUALIFIED)
- **Severity:** CRITICAL
- **Location:** `apps/web/src/app/page.tsx` line 425
- **Evidence:** Hero subline reads: _"Browser-native. Privacy-first. MetaHuman-grade quality."_ This claim appears on the first screen every visitor sees. No asterisk, no footnote, no conditional qualifier. The audit checklist at `docs/architecture/morphaze-browser-first-audit-verdicts.md` line 247 already flags this: _"No measurable definition of 'MetaHuman-grade' exists. No perceptual benchmark, no comparison framework, no quality threshold that operationalizes the claim."_
- **REM-QUALITY-001:** Replace "MetaHuman-grade quality" with a defensible statement such as "FLAME-based fidelity" or "Research-grade reconstruction". If the MetaHuman claim is retained, add a visible footnote defining the metric and threshold that substantiates it, and implement an automated perceptual benchmark (LPIPS/SSIM) that gates the claim.

### CHK-QUALITY-002 -- "photorealistic" used four times with no qualification
- **Severity:** HIGH
- **Location:** `apps/web/src/app/page.tsx` lines 423, 521, 600, 789
- **Evidence:** The word "photorealistic" appears in the hero tagline ("Create photorealistic 3D avatars from a single selfie"), in the SDK pitch, in a feature card title ("Photorealistic Quality"), and in the pipeline section. The browser-native tier produces FLAME meshes with projected photo textures -- this is not photorealistic by industry standards (no subsurface scattering, no strand-based hair, no pore-level detail).
- **REM-QUALITY-002:** Downgrade to "high-fidelity" or "lifelike" for the browser tier. Reserve "photorealistic" for the server-enhanced tier only, with a qualifying statement.

### CHK-QUALITY-003 -- "production-ready" claim with no quality gate behind it
- **Severity:** HIGH
- **Location:** `apps/web/src/app/page.tsx` line 789
- **Evidence:** _"From selfie to production-ready 3D avatar in under ten [seconds]"_. There is no automated quality gate that validates an avatar meets any "production-ready" standard before presenting it to the user.
- **REM-QUALITY-003:** Define "production-ready" criteria (e.g., mesh watertight, normals consistent, UV coverage > 95%, ArcFace similarity > threshold). Block the "production-ready" label unless the output passes these checks at runtime.

### CHK-QUALITY-004 -- "Enterprise-grade architecture" claim is aspirational
- **Severity:** MEDIUM
- **Location:** `apps/web/src/app/page.tsx` line 910
- **Evidence:** The page says "Enterprise-grade architecture" but the server uses in-memory stores for session state (`api/stream-reconstruct.ts` line 94: "In-memory stream engine store (production: Redis)"), batch state (`api/batch.ts` line 42: "In-memory store (replace with Redis/DynamoDB in production)"), and replay protection (`lib/security/replay-store.ts` line 5: "In-memory with TTL cleanup"). These are explicitly flagged as dev-only in source comments.
- **REM-QUALITY-004:** Remove "Enterprise-grade" from landing page or qualify it as a roadmap goal. Implement the Redis/persistent backing stores before making this claim.

### CHK-QUALITY-005 -- FAQ states "98.5%+ likeness accuracy" without substantiation
- **Severity:** HIGH
- **Location:** `apps/web/src/app/page.tsx` line 1313
- **Evidence:** FAQ answer for Ultra mode claims "98.5%+ likeness accuracy with full expression calibration". The hard rule threshold for ArcFace similarity is 0.75 (75%) in `configs/qa/hard_rule_thresholds.json` line 6. There is no threshold defined at 0.985. No golden dataset or benchmark run exists that validates the 98.5% claim.
- **REM-QUALITY-005:** Either substantiate the 98.5% claim with a documented benchmark against a golden dataset, or replace with the actual measured accuracy. At minimum, qualify as "target" or "in testing".

### CHK-QUALITY-006 -- No fallback-transparency in UI
- **Severity:** HIGH
- **Location:** `apps/web/src/app/page.tsx` (entire file)
- **Evidence:** The page says "Now in Public Beta" (line 393) but does not surface any indication to users when they receive degraded output. There is no UI element that says "running in fallback mode", "WebGPU unavailable -- using WebGL", or "server enhancement unavailable". The FAQ mentions WebGL fallback (line 1305) but this is buried -- it is not surfaced at runtime when the fallback actually triggers.
- **REM-QUALITY-006:** Add a runtime status indicator (badge or toast) that informs users when: (a) WebGPU is unavailable and WebGL fallback is active, (b) server enhancement is unavailable, (c) HuggingFace Space fallback is active. This is a product honesty requirement.

---

## Item 28: QA Thresholds Exist But Not Release-Blocking; Visual Regression Weak

### CHK-QUALITY-007 -- QA evaluation default mode is "shadow" (non-enforcing)
- **Severity:** CRITICAL
- **Location:** `configs/qa/evaluation_modes.json` line 22
- **Evidence:** The `defaultMode` is `"shadow"`. In shadow mode, hard rules run and Mistral soft review runs, but `enforceMistralDecision` is `false`. The Mistral QA decisions are logged but never block a build or release. The `"full"` mode (which enforces decisions) is defined but is not the default. No CI workflow references evaluation_modes.json or enforces the "full" mode.
- **REM-QUALITY-007:** Change `defaultMode` to `"full"` for production deployments. Add a CI job that runs the hard-rule evaluation suite against a golden dataset and fails the build if any `severity: 'block'` rule triggers.

### CHK-QUALITY-008 -- Hard-rule thresholds are lenient and lack post-processing gates
- **Severity:** HIGH
- **Location:** `configs/qa/hard_rule_thresholds.json`
- **Evidence:** Pre-conform thresholds: `arcfaceSimilarityMin: 0.75` (a 75% similarity floor is low for identity preservation), `shapeConsistencyMax: 0.6` (allowing 60% shape deviation), `textureCoverageMin: 0.6` (40% of the texture can be missing). Post-conform thresholds: `conformSimilarityMin: 0.70` (30% identity drift allowed after conform), `landmarkDriftMmMax: 6.0` mm, `jawDriftMmMax: 7.0` mm. These thresholds are not referenced in any CI workflow -- they exist in config only.
- **REM-QUALITY-008:** (a) Tighten thresholds for production: arcfaceSimilarityMin >= 0.85, textureCoverageMin >= 0.80. (b) Add a CI job that loads these thresholds and validates a golden dataset against them, failing the pipeline if thresholds are not met.

### CHK-QUALITY-009 -- No visual regression tests exist
- **Severity:** CRITICAL
- **Location:** `tests/` (entire directory)
- **Evidence:** Search for visual regression, screenshot comparison, percy, chromatic, backstop, and perceptual diff across the entire repo found zero test files. The `docs/PRODUCTION-IMPLEMENTATION-BLUEPRINT.md` line 936 references a file `tests/e2e/visual-regression.spec.ts` that does not exist. No screenshot comparison infrastructure is present. The CI workflows (`ci.yml`, `browser-first-guard.yml`, `blender-worker.yml`) contain no visual regression steps.
- **REM-QUALITY-009:** Implement visual regression testing. At minimum: (a) Add Playwright screenshot tests for the landing page and editor viewport, (b) Add a perceptual comparison test that renders a canonical avatar from a golden input and compares against a reference image using SSIM or LPIPS, (c) Wire into CI as a required check.

### CHK-QUALITY-010 -- CI pipeline is smoke-only, no quality gates
- **Severity:** HIGH
- **Location:** `.github/workflows/ci.yml`
- **Evidence:** The CI workflow runs a single job: "Smoke Tests" via `pnpm test:smoke`. There is no type-check step, no lint step, no build verification, no threshold evaluation, no golden dataset validation. The `browser-first-guard.yml` checks import boundaries and config shape but not output quality.
- **REM-QUALITY-010:** Extend CI to include: (a) TypeScript type-check (`tsc --noEmit`), (b) linting, (c) unit tests with coverage threshold, (d) hard-rule threshold evaluation against golden dataset, (e) visual regression check. Make all of these required status checks on PRs.

### CHK-QUALITY-011 -- No golden dataset exists or is referenced in CI
- **Severity:** HIGH
- **Location:** `packages/server/src/mistral/shadow-runner.ts` line 256
- **Evidence:** The shadow runner references `datasets/validation/golden_cases.json` but this file's existence and contents are not verified. No CI job loads or validates against golden cases. The golden dataset is critical for regression detection.
- **REM-QUALITY-011:** Create and version-control a golden dataset with at minimum 10 representative face inputs and their expected output metrics. Add a CI job that runs the pipeline against this dataset and validates outputs against hard-rule thresholds.

---

## Item 29: Deployment Topology Not Multi-Instance-Safe; Lacks Env Validation

### CHK-QUALITY-012 -- Multiple critical stores are in-memory only
- **Severity:** CRITICAL
- **Location:** Multiple files in `packages/server/src/`
- **Evidence:**
  - `api/batch.ts` line 42: `// In-memory store (replace with Redis/DynamoDB in production)`
  - `api/stream-reconstruct.ts` line 94: `// In-memory stream engine store (production: Redis)`
  - `lib/security/replay-store.ts` line 5: `// In-memory with TTL cleanup. Production: use Redis or DB-backed store.`
  - `middleware/rate-limit.ts` line 28: `// In-memory fallback (used when Prisma unavailable)`

  In a multi-instance deployment, these in-memory stores cause: (a) rate limits reset per instance (bypass by round-robin), (b) replay protection fails across instances (token replay succeeds if routed to different instance), (c) batch job state lost on restart, (d) streaming sessions cannot survive instance failover.
- **REM-QUALITY-012:** Implement Redis-backed stores for all four subsystems before any multi-instance production deployment. Add a startup health check that validates the backing store is reachable. Block production_backend and production_with_unreal modes unless persistent stores are configured.

### CHK-QUALITY-013 -- No environment variable validation at startup
- **Severity:** HIGH
- **Location:** `packages/server/src/lib/deployment-mode.ts`, `packages/server/src/index.ts`
- **Evidence:** The `initializeServer()` function reads `DEPLOYMENT_MODE` with a silent fallback to `'dev_local'`. If config is missing, it logs a warning and uses defaults. There is no validation of required environment variables (DATABASE_URL, R2 credentials, Mistral API key, etc.). A production deployment missing critical env vars will start successfully and then fail at runtime when the first request exercises the missing dependency.
- **REM-QUALITY-013:** Add a `validateEnvironment()` function called at startup that checks all required env vars for the active deployment mode. Fail hard (process.exit(1)) if any required var is missing. Required vars should be defined per mode in the deployment config.

### CHK-QUALITY-014 -- Deployment mode config path resolution is fragile
- **Severity:** MEDIUM
- **Location:** `packages/server/src/lib/deployment-mode.ts` lines 113-119
- **Evidence:** `findConfigPath()` tries three hardcoded relative paths from `process.cwd()`. In containerized deployments, the working directory may differ. If none match, the system silently falls back to `getDefaultMode()` which is `dev_local` -- meaning a production container could silently run in dev mode with developer sandbox enabled.
- **REM-QUALITY-014:** (a) Support an explicit `DEPLOYMENT_CONFIG_PATH` env var, (b) fail hard if the config is not found in production mode (detect via `NODE_ENV=production`), (c) log the resolved config path at startup for debuggability.

### CHK-QUALITY-015 -- No health check validates deployment mode consistency
- **Severity:** MEDIUM
- **Location:** `packages/server/src/lib/health.ts`
- **Evidence:** The health check system (`registerRealProbes`) does not verify that the active deployment mode matches the available infrastructure. For example, `production_backend` mode assumes server GPU is available, but no probe checks GPU availability. A mode with `mistral_enabled: true` does not verify the Mistral API key is set.
- **REM-QUALITY-015:** Add deployment-mode-aware health probes: if mode requires server_gpu, probe GPU availability; if mode requires mistral, probe Mistral API connectivity; if mode requires webhook delivery, probe outbound HTTP.

### CHK-QUALITY-016 -- Unreal worker queue has no distributed lock
- **Severity:** HIGH
- **Location:** `packages/server/src/api/conform.ts` line 19, `packages/server/src/workers/unreal-worker.ts`
- **Evidence:** The conform API uses a shared worker queue with a comment: `// Shared worker queue (in production: injected via DI / singleton)`. The Unreal worker manages state in-memory. In a multi-instance deployment, two instances could both claim the same conform job, leading to duplicate processing or race conditions.
- **REM-QUALITY-016:** Implement a distributed job queue (BullMQ with Redis, or Postgres advisory locks) for the Unreal worker. Ensure job claims are atomic and idempotent.

---

## Item 30: Roadmap Lacks Proof-Before-Scale Discipline and Milestone Quality Gates

### CHK-QUALITY-017 -- No milestone quality gates defined
- **Severity:** CRITICAL
- **Location:** `docs/` (entire directory)
- **Evidence:** Searched for "milestone", "gate", and "release" across all docs. Found checklist items (unchecked), blueprint references, and audit questions -- but zero defined milestone quality gates with pass/fail criteria. There is no document that says "Before launching public beta, the following must pass: [criteria]". The product is already labeled "Public Beta" on the landing page with no evidence that any gate was evaluated.
- **REM-QUALITY-017:** Define explicit milestone quality gates:
  - **Alpha gate:** Pipeline runs end-to-end on 3+ browsers, golden dataset passes hard rules, all smoke tests green.
  - **Beta gate:** ArcFace similarity > 0.80 on golden dataset, visual regression baseline established, CI enforces all hard rules, fallback transparency implemented.
  - **GA gate:** Full evaluation mode enforced, perceptual benchmarks meet defined thresholds, multi-instance deployment validated, persistent stores operational, SLA metrics established.

### CHK-QUALITY-018 -- No proof-before-scale pattern in any document
- **Severity:** HIGH
- **Location:** `docs/` (entire directory)
- **Evidence:** The pricing page offers "10 avatars per month" (free), "1,000 avatars per month" (pro), and "Unlimited" (enterprise) with "Enterprise SLA and dedicated infra" -- but no document describes what quality evidence was gathered before setting these tiers. No load test results. No scalability analysis. No proof that the pipeline can handle 1,000 avatars/month at the claimed quality level.
- **REM-QUALITY-018:** Before scaling tiers, document: (a) load test results showing the pipeline at N concurrent requests, (b) quality metrics at scale (does quality degrade under load?), (c) infrastructure cost model per tier. Gate each pricing tier on proven capacity.

### CHK-QUALITY-019 -- Blender worker tagged "latest" with no release versioning
- **Severity:** MEDIUM
- **Location:** `.github/workflows/blender-worker.yml` lines 37-39
- **Evidence:** The Docker build pushes two tags: `latest` and `${{ github.sha }}`. There is no semantic versioning, no release branch strategy, and no quality gate before the push. Every merge to main that touches `scripts/blender/**` or `docker/blender-worker/**` auto-publishes a new "latest" image.
- **REM-QUALITY-019:** (a) Add semantic version tags (e.g., `v1.2.3`), (b) gate the Docker push on tests passing, (c) do not auto-push "latest" on every commit -- only on tagged releases.

### CHK-QUALITY-020 -- Evaluation modes document claims three modes but no transition plan
- **Severity:** MEDIUM
- **Location:** `configs/qa/evaluation_modes.json`
- **Evidence:** Three modes exist (hard_rules_only, shadow, full) with shadow as default. There is no documented plan for when to transition from shadow to full. No criteria, no timeline, no trigger condition. The system could remain in shadow mode indefinitely with no enforcement.
- **REM-QUALITY-020:** Document transition criteria: "Switch to full mode when: (a) shadow mode has run for N days with < X% disagreement between hard rules and Mistral, (b) golden dataset achieves Y% pass rate, (c) false-positive rate of Mistral rejections is below Z%."

---

## Summary Table

| ID | Severity | Item | Finding |
|----|----------|------|---------|
| CHK-QUALITY-001 | CRITICAL | 27 | "MetaHuman-grade quality" hero claim unsubstantiated |
| CHK-QUALITY-002 | HIGH | 27 | "photorealistic" used 4x without qualification |
| CHK-QUALITY-003 | HIGH | 27 | "production-ready" claim with no quality gate |
| CHK-QUALITY-004 | MEDIUM | 27 | "Enterprise-grade" claim while using in-memory stores |
| CHK-QUALITY-005 | HIGH | 27 | "98.5% likeness accuracy" FAQ claim unsubstantiated |
| CHK-QUALITY-006 | HIGH | 27 | No fallback-transparency shown to users at runtime |
| CHK-QUALITY-007 | CRITICAL | 28 | QA default mode is shadow (non-enforcing) |
| CHK-QUALITY-008 | HIGH | 28 | Hard-rule thresholds lenient, not wired to CI |
| CHK-QUALITY-009 | CRITICAL | 28 | Zero visual regression tests exist |
| CHK-QUALITY-010 | HIGH | 28 | CI is smoke-only, no quality gates |
| CHK-QUALITY-011 | HIGH | 28 | Golden dataset referenced but not validated in CI |
| CHK-QUALITY-012 | CRITICAL | 29 | Multiple critical stores are in-memory only |
| CHK-QUALITY-013 | HIGH | 29 | No env var validation at startup |
| CHK-QUALITY-014 | MEDIUM | 29 | Config path resolution fragile, silent fallback to dev |
| CHK-QUALITY-015 | MEDIUM | 29 | Health checks do not validate mode vs. infrastructure |
| CHK-QUALITY-016 | HIGH | 29 | Unreal worker queue has no distributed lock |
| CHK-QUALITY-017 | CRITICAL | 30 | No milestone quality gates defined anywhere |
| CHK-QUALITY-018 | HIGH | 30 | No proof-before-scale evidence for any tier |
| CHK-QUALITY-019 | MEDIUM | 30 | Blender worker auto-publishes latest with no version gate |
| CHK-QUALITY-020 | MEDIUM | 30 | No transition plan from shadow to full QA mode |

**Totals:** 5 CRITICAL, 10 HIGH, 5 MEDIUM, 0 LOW

---

## Priority Remediation Order

1. **CHK-QUALITY-001 + 002 + 005** -- Fix overclaiming in UI (legal/reputation risk)
2. **CHK-QUALITY-007** -- Switch QA to enforcing mode for production
3. **CHK-QUALITY-009 + 010 + 011** -- Build CI quality infrastructure (visual regression, golden dataset, threshold enforcement)
4. **CHK-QUALITY-012 + 016** -- Replace in-memory stores with persistent/distributed alternatives
5. **CHK-QUALITY-013** -- Add startup env validation with hard fail
6. **CHK-QUALITY-017** -- Define and document milestone quality gates
7. **CHK-QUALITY-006** -- Implement runtime fallback transparency
8. **CHK-QUALITY-003 + 018** -- Substantiate "production-ready" and tier capacity claims
9. **CHK-QUALITY-014 + 015 + 019 + 020** -- Deployment hardening (config, health, versioning, transition plan)
