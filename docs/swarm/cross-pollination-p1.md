# Cross-Pollination Analysis -- P1 Findings

**Analyst:** Cross-Pollination Analyst
**Date:** 2026-03-29
**Inputs:** 6 team finding reports (Capture, Identity, Export, Cost, Quality, Rendering)
**Total findings analyzed:** 63

---

## 1. Cross-Cutting Patterns Table

| Pattern | Teams Affected | Findings | Root Cause |
|---------|---------------|----------|------------|
| **Hardcoded fake metrics displayed as real** | Capture, Identity, Quality | CHK-CAPTURE-001/002/003/005/009, CHK-QUALITY-005 | No real computation exists; UI was built before ML pipeline; constants were inserted as placeholders and never replaced |
| **Dead code: infrastructure built but never wired** | Capture, Identity, Rendering, Cost | CHK-CAPTURE-004/007, CHK-IDENTITY-002/004, CHK-RENDER-005/006, CHK-COST-009 | Components and classes were authored in isolation without integration tests or consumer code |
| **In-memory stores replacing persistent state** | Identity, Quality | CHK-IDENTITY-003, CHK-QUALITY-012 | "Production: Redis" TODOs never executed; no startup validation enforces backing store presence |
| **Correlation ID exists but does not propagate** | Export, Cost | CHK-EXPORT-006, CHK-COST-002 | EventContext has correlationId; ML-core, browser exports, and Python manifests never receive it |
| **No quality gate enforced anywhere** | Quality, Capture, Identity | CHK-QUALITY-007/009/010/011/017, CHK-CAPTURE-006, CHK-IDENTITY-002 | Shadow mode default; no CI enforcement; no golden dataset validated |
| **Two divergent rendering paths** | Rendering, Quality | CHK-RENDER-006/011, CHK-QUALITY-001/002 | AvatarViewport (R3F) and AvatarRenderer (standalone) evolved independently; users see the lesser path |
| **Device tier detection exists but is not consumed** | Capture, Cost | CHK-CAPTURE-007/008, CHK-COST-008 | FallbackStrategy built in ml-core; no code in apps/web imports it |
| **FLAME shape params are placeholder random** | Capture, Identity, Export, Rendering | CHK-CAPTURE-010, CHK-IDENTITY-005, CHK-EXPORT-001, CHK-RENDER-002 | No ONNX DECA/SMIRK encoder integrated; pipeline fakes the "predicting-params" phase |
| **Overclaiming in marketing copy** | Quality, Capture | CHK-QUALITY-001/002/003/005, CHK-CAPTURE-001/002/003 | UI text was aspirational; no validation or benchmark backs any claim |

---

## 2. Contradictions

These are cases where one team's assumption is directly invalidated by another team's finding.

### CONTRADICTION-1: Identity team assumes verification scores are real; Capture team found they are hardcoded

- **Identity** (CHK-IDENTITY-001, 002) designs likeness-lock and verification-on-save workflows that depend on a meaningful `verificationScore` and `identityEmbedding` being available.
- **Capture** (CHK-CAPTURE-001, 009) found that `verificationScore` is a constant (75/85/98.5) and face detection confidence is hardcoded to 1.0.
- **Impact:** Every identity remediation that references "compare against stored embedding" has no embedding to compare against. The entire identity-preservation architecture is built on a foundation that does not exist yet.

### CONTRADICTION-2: Export team assumes FLAME params exist in AvatarResult; Capture team found they are pseudo-random

- **Export** (CHK-EXPORT-001) recommends serializing `flameParams` into GLB userData for re-editability.
- **Capture** (CHK-CAPTURE-010) found that `flameParams` are seeded random values from `hashImageData()`, not ML-inferred.
- **Impact:** Exporting and re-importing these params would preserve a random face, not the user's face. Export provenance would be technically complete but semantically meaningless.

### CONTRADICTION-3: Quality team found "98.5% likeness" claim unsubstantiated; Capture team found the number is literally a constant

- **Quality** (CHK-QUALITY-005) flags the FAQ claim "98.5%+ likeness accuracy" as unsubstantiated.
- **Capture** (CHK-CAPTURE-001) reveals where 98.5 comes from: it is the hardcoded `verificationScore` for Ultra mode.
- **Impact:** The marketing claim is not just unsubstantiated -- it is circular. The UI always shows 98.5% because the code always returns 98.5%.

### CONTRADICTION-4: Rendering team assumes DECA detail codes are available; Capture pipeline never produces them

- **Rendering** (CHK-RENDER-002) notes that `DECADetailDecoder` output never reaches the browser renderer.
- **Capture** (CHK-CAPTURE-010) confirms the pipeline never runs DECA inference at all.
- **Impact:** REM-RENDER-002 (wire detail decoder to renderer) cannot succeed until REM-CAPTURE-010 (integrate ONNX encoder) is completed.

---

## 3. Compound Failure Chains

These are findings that are individually survivable but devastating in combination.

### CHAIN-A: "The Potemkin Avatar" (7 findings)

**Path:** User captures selfie -> sees fake quality score -> gets random mesh -> sees fake likeness score -> edits with no identity guard -> exports with no provenance -> marketing claims 98.5% accuracy

| Step | Finding | What goes wrong |
|------|---------|-----------------|
| 1. Capture | CHK-CAPTURE-009 | Face detection confidence hardcoded to 1.0 -- no real quality signal |
| 2. Pipeline | CHK-CAPTURE-010 | Shape params are pseudo-random, not derived from the selfie |
| 3. Verification | CHK-CAPTURE-001 | User sees "98.5% likeness" -- a constant, not a measurement |
| 4. Reveal | CHK-CAPTURE-002 | AvatarReveal shows "92.3%" with celebratory animation -- also a constant |
| 5. Editing | CHK-IDENTITY-001 | Sliders can drift the face to anyone with no warning |
| 6. Export | CHK-EXPORT-001 | GLB carries no identity, no real FLAME params, no provenance |
| 7. Marketing | CHK-QUALITY-005 | FAQ claims "98.5%+ likeness accuracy" based on the hardcoded constant |

**Compound severity:** CRITICAL. End-to-end, the system fabricates confidence at every stage. No single finding reveals the full picture -- only the chain does.

### CHAIN-B: "The Invisible Failure" (5 findings)

**Path:** GPU inference fails silently -> no error taxonomy -> no correlation ID -> no cost attribution -> billing reconciliation is unimplemented

| Step | Finding | What goes wrong |
|------|---------|-----------------|
| 1. GPU failure | CHK-COST-004 | GPU errors silently swallowed in empty catch blocks |
| 2. No classification | CHK-COST-001 | No error taxonomy -- cannot distinguish OOM from corruption |
| 3. No trace | CHK-COST-002 | Correlation ID does not reach ML-core -- failures are untraceable |
| 4. No attribution | CHK-COST-009 | No metric tracks which execution origin handled the request |
| 5. No reconciliation | CHK-COST-012 | Billing drift alert defined but reconciliation loop does not exist |

**Compound severity:** CRITICAL for operations. A GPU failure causes a silent fallback (or silent failure), with no alert, no trace, no cost tracking, and no billing correction. Revenue leaks are undetectable.

### CHAIN-C: "The Multi-Instance Meltdown" (4 findings)

**Path:** Deploy to multiple instances -> in-memory stores diverge -> rate limits bypassed -> replay protection fails -> batch jobs lost

| Step | Finding | What goes wrong |
|------|---------|-----------------|
| 1. State isolation | CHK-QUALITY-012 | Rate limiter, replay store, batch state, stream state all in-memory |
| 2. Identity loss | CHK-IDENTITY-003 | Canonical identity store is also in-memory -- wiped on restart |
| 3. No validation | CHK-QUALITY-013 | No startup check verifies required env vars or backing stores |
| 4. No mode check | CHK-QUALITY-015 | Health probes do not validate mode vs. available infrastructure |

**Compound severity:** CRITICAL for any production deployment beyond a single instance.

### CHAIN-D: "The 167 MB Cliff" (4 findings)

**Path:** Tier A user loads page -> 167 MB ArcFace download starts -> connection drops at 150 MB -> no resume -> restart from zero -> cache quota exceeded -> silently re-downloads every visit

| Step | Finding | What goes wrong |
|------|---------|-----------------|
| 1. Size | CHK-COST-005 | ArcFace is 167 MB -- 81% of total model footprint |
| 2. No resume | CHK-COST-006 | Single fetch() call, no Range headers, no retry |
| 3. No quota check | CHK-COST-007 | Cache API used with no quota validation or eviction |
| 4. Tier misdetection | CHK-COST-008 | Firefox/Safari users capped at Tier B regardless of capability |

**Compound severity:** HIGH. User-facing reliability failure. Tier A features are effectively inaccessible on unreliable connections or non-Chrome browsers.

---

## 4. Systemic Patterns (Same Root Cause, Multiple Domains)

### SYSTEMIC-1: "Placeholder constants masquerading as computed values"

**Root cause:** ML pipeline phases were stubbed with hardcoded values during UI development and never replaced with real computation.

| Finding | Domain | The placeholder |
|---------|--------|----------------|
| CHK-CAPTURE-001 | Capture | verificationScore: 75/85/98.5 per mode |
| CHK-CAPTURE-002 | Capture | likenessScore: 92.3 |
| CHK-CAPTURE-003 | Capture | ViewportOverlay: 98.5% |
| CHK-CAPTURE-005 | Capture | "Confidence" is frame count percentage |
| CHK-CAPTURE-009 | Capture | face detection confidence: 1.0 |
| CHK-CAPTURE-010 | Capture | shape params from pseudoRandom(hashImageData) |
| CHK-RENDER-009 | Rendering | limbalRingDarkness uniform stored but never applied |

**Single fix:** Establish a `PlaceholderRegistry` pattern -- every placeholder must be registered with a TODO tracker and surfaced as a runtime warning in dev mode. Block production builds that contain registered placeholders.

### SYSTEMIC-2: "Built but never integrated"

**Root cause:** Components were developed in package isolation with no integration test that verifies cross-package wiring.

| Finding | What was built | Where it should be used |
|---------|---------------|------------------------|
| CHK-CAPTURE-004 | CaptureQualityIndicator | Capture flows (never imported) |
| CHK-CAPTURE-007 | FallbackStrategy | apps/web pipeline init (never imported) |
| CHK-IDENTITY-002 | DreamIDVerifier | Editor save path (never imported) |
| CHK-IDENTITY-004 | Canonical store functions | reconstruct.ts (never called) |
| CHK-RENDER-005 | PostProcessingPipeline | AvatarRenderer render loop (never called) |
| CHK-RENDER-006 | TSL skin/hair/eye shaders | AvatarViewport (uses inline materials instead) |
| CHK-COST-009 | EP selection callback | Metrics collector (never wired) |

**Single fix:** Add integration smoke tests that verify each exported symbol from a package is imported by at least one consumer. The `browser-first-guard.yml` CI workflow already checks import boundaries -- extend it to check import completeness.

### SYSTEMIC-3: "In-memory placeholder stores"

**Root cause:** Development convenience (Map/object stores) was never replaced with production persistence.

| Finding | Store | Production target |
|---------|-------|-------------------|
| CHK-IDENTITY-003 | CanonicalIdentity Map | Prisma/Postgres |
| CHK-QUALITY-012a | Batch job state | Redis/DynamoDB |
| CHK-QUALITY-012b | Stream engine state | Redis |
| CHK-QUALITY-012c | Replay protection store | Redis/DB |
| CHK-QUALITY-012d | Rate limiter fallback | Prisma |

**Single fix:** Create an `InMemoryStore` base class that logs a warning on construction in production mode. Grep for `new Map` in server code and audit each instance.

### SYSTEMIC-4: "Correlation ID breaks at boundaries"

**Root cause:** correlationId was designed in the server EventContext but never threaded to ML-core, browser exports, or Python manifests.

| Finding | Boundary where correlation breaks |
|---------|----------------------------------|
| CHK-COST-002 | Server -> ML-core |
| CHK-EXPORT-006 | Server -> Browser export |
| CHK-EXPORT-005 | Server -> Python manifest |
| CHK-COST-004 | GPU catch blocks (no context at all) |

**Single fix:** Define a `TracingContext` interface in a shared package. Require it as a parameter in every cross-package function call. Lint rule: any function accepting a config object must include optional `correlationId`.

---

## 5. Hidden Dependencies (Fix X Breaks/Enables Y)

| If you fix... | It enables... | It might break... |
|---------------|--------------|-------------------|
| CHK-CAPTURE-010 (real ONNX inference) | CHK-RENDER-002 (detail decoder wiring), CHK-IDENTITY-005 (browser embeddings), CHK-EXPORT-001 (real FLAME params in GLB) | Current deterministic output (users who re-run same photo will get different results than before) |
| CHK-CAPTURE-009 (real face detection confidence) | CHK-CAPTURE-001 (real verification score), CHK-IDENTITY-001 (likeness lock has a signal to check against) | Any code that assumes confidence is always 1.0 (downstream comparisons may start rejecting faces) |
| CHK-CAPTURE-007 (wire FallbackStrategy) | CHK-CAPTURE-008 (adaptive resolution), CHK-COST-008 (tier-aware model loading), CHK-QUALITY-006 (fallback transparency UI) | Users on low-end devices may lose features they currently get (though those features are placeholders) |
| CHK-QUALITY-012 (Redis backing stores) | CHK-IDENTITY-003 (persistent canonical identity), CHK-QUALITY-016 (distributed job queue) | Single-developer local-dev workflow (needs Redis running or a mock) |
| CHK-RENDER-006 (unify rendering paths) | CHK-RENDER-001 through 005 become user-visible | Visual appearance will change for all users (regression risk without CHK-QUALITY-009 visual tests) |
| CHK-QUALITY-009 (visual regression tests) | Safe to ship CHK-RENDER-006 and all shader improvements | Nothing -- purely additive |
| CHK-COST-005 (quantize ArcFace to INT8) | CHK-COST-006 becomes less critical (42 MB vs 167 MB) | Potential accuracy regression in identity matching (must validate against golden dataset) |

---

## 6. Recommended Execution Wave Ordering

### Wave 0: Blockers (must complete before any other wave)

These are prerequisites that other waves depend on. Doing them first prevents rework.

| Priority | Finding(s) | Action | Why it blocks |
|----------|-----------|--------|---------------|
| 0.1 | CHK-CAPTURE-009 | Return real MediaPipe confidence instead of 1.0 | Every quality/identity check downstream depends on a real confidence signal |
| 0.2 | CHK-QUALITY-009, CHK-QUALITY-010 | Set up visual regression tests and extend CI beyond smoke tests | Rendering unification (Wave 1) will change visual output; must have baseline screenshots first |
| 0.3 | CHK-QUALITY-017 | Define milestone quality gates with pass/fail criteria | All other work needs acceptance criteria to know when it is "done" |
| 0.4 | CHK-COST-001 | Create GPU/ML error taxonomy | Error handling in Wave 1 and 2 needs typed errors to classify against |
| 0.5 | CHK-QUALITY-001, CHK-QUALITY-002, CHK-QUALITY-005 | Remove or qualify overclaiming copy ("MetaHuman-grade", "photorealistic", "98.5%") | Legal/reputation risk grows with every day these remain live; zero code dependency |

### Wave 1: Foundations (core infrastructure that multiple domains need)

| Priority | Finding(s) | Action | Enables |
|----------|-----------|--------|---------|
| 1.1 | CHK-CAPTURE-010 | Integrate ONNX DECA/SMIRK encoder for real shape params | Real FLAME params for rendering, export, and identity |
| 1.2 | CHK-CAPTURE-007, CHK-COST-008 | Wire FallbackStrategy into pipeline; improve tier detection | Adaptive resolution, tier-aware model loading, fallback UI |
| 1.3 | CHK-QUALITY-012, CHK-IDENTITY-003 | Replace all in-memory stores with Redis/Postgres | Multi-instance safety, persistent canonical identity |
| 1.4 | CHK-COST-002, CHK-EXPORT-006 | Propagate correlationId end-to-end (TracingContext) | Observability, export provenance, billing trace |
| 1.5 | CHK-COST-004 | Surface GPU errors with classification and logging | Operational visibility for all ML workloads |
| 1.6 | CHK-CAPTURE-001, CHK-CAPTURE-002, CHK-CAPTURE-003 | Replace hardcoded scores with real pipeline outputs | Honest UI; identity team can build on real signals |
| 1.7 | CHK-QUALITY-007, CHK-QUALITY-011 | Switch QA to enforcing mode; create and validate golden dataset | Release-blocking quality gates |
| 1.8 | CHK-QUALITY-013 | Add startup env var validation with hard fail | Prevents silent misconfiguration in production |

### Wave 2: Integration (connecting the pieces)

| Priority | Finding(s) | Action | Depends on |
|----------|-----------|--------|------------|
| 2.1 | CHK-RENDER-006 | Unify rendering: AvatarViewport uses TSL shaders from packages/render | Wave 0.2 (visual regression baseline) |
| 2.2 | CHK-IDENTITY-001, CHK-IDENTITY-002 | Implement likeness lock in editor + verification on save | Wave 1.1 (real shape params), Wave 1.6 (real scores) |
| 2.3 | CHK-RENDER-002, CHK-RENDER-003 | Wire DECA detail decoder output to skin shader; add wrinkle maps | Wave 1.1 (ONNX encoder), Wave 2.1 (unified renderer) |
| 2.4 | CHK-EXPORT-001, CHK-EXPORT-002, CHK-EXPORT-003 | Embed real FLAME params, provenance, and correlationId in exports | Wave 1.1 (real params), Wave 1.4 (correlationId) |
| 2.5 | CHK-IDENTITY-004, CHK-IDENTITY-005 | Wire canonical store into reconstruction; compute browser embeddings | Wave 1.3 (persistent store), Wave 1.1 (ONNX encoder) |
| 2.6 | CHK-COST-009, CHK-COST-010 | Cost attribution per execution origin; per-job GPU cost calc | Wave 1.4 (correlationId), Wave 1.5 (error taxonomy) |
| 2.7 | CHK-CAPTURE-006 | Fix ThreePhotoCapture: add face detection, submit real ImageData | Wave 0.1 (real confidence) |
| 2.8 | CHK-COST-005, CHK-COST-006 | Quantize ArcFace; add resumable downloads | Wave 1.7 (golden dataset to validate accuracy post-quantization) |
| 2.9 | CHK-RENDER-008 | Temporal coherence / smoothing for animation | Wave 2.1 (unified renderer) |
| 2.10 | CHK-QUALITY-006 | Fallback transparency UI | Wave 1.2 (tier detection wired) |
| 2.11 | CHK-RENDER-005 | Integrate PostProcessingPipeline into renderer | Wave 2.1 (unified renderer) |
| 2.12 | CHK-EXPORT-007 | Round-trip export/import validation tests | Wave 2.4 (real export metadata) |

### Wave 3: Polish (deferred, no blocking dependencies)

| Finding(s) | Action |
|-----------|--------|
| CHK-CAPTURE-008 | Adaptive camera resolution per device tier |
| CHK-CAPTURE-004 | Render CaptureQualityIndicator in capture flows |
| CHK-CAPTURE-005 | Rename UltraCapture360 "confidence" to "progress"; add real head pose gating |
| CHK-IDENTITY-006, CHK-IDENTITY-007 | IndexedDB embedding persistence; fix Reset button baseline |
| CHK-IDENTITY-008 | Browser-side likeness evaluator badge |
| CHK-EXPORT-004 | VRM provenance extension |
| CHK-EXPORT-008 | Real FLAME expression deltas in morph targets |
| CHK-COST-003 | Instrument remaining 4 of 7 alerts |
| CHK-COST-007 | Versioned cache eviction |
| CHK-COST-011, CHK-COST-013 | Egress tracking; HF Space cost tracking |
| CHK-COST-012 | Billing reconciliation loop |
| CHK-QUALITY-004, CHK-QUALITY-014, CHK-QUALITY-015 | "Enterprise-grade" claim; config path hardening; mode-aware health probes |
| CHK-QUALITY-016 | Distributed lock for Unreal worker queue |
| CHK-QUALITY-018, CHK-QUALITY-019, CHK-QUALITY-020 | Proof-before-scale; Blender worker versioning; QA mode transition plan |
| CHK-RENDER-001, CHK-RENDER-004, CHK-RENDER-007, CHK-RENDER-009, CHK-RENDER-010, CHK-RENDER-011, CHK-RENDER-012 | Pre-integrated SSS, composite shader rewrite, region-aware rendering, eye details, hair dual-lobe, IBL |

---

## 7. Items That Should Be Grouped (Shared Root Cause)

### Group A: "The Fake Metrics Cluster" -- fix together as one PR

All share root cause: hardcoded placeholder values in UI and pipeline.

- CHK-CAPTURE-001 (verificationScore constant)
- CHK-CAPTURE-002 (AvatarReveal 92.3%)
- CHK-CAPTURE-003 (ViewportOverlay 98.5%)
- CHK-CAPTURE-005 (UltraCapture360 "confidence")
- CHK-CAPTURE-009 (face detection confidence 1.0)
- CHK-QUALITY-005 (FAQ "98.5%" claim)

**Approach:** Replace all hardcoded values with a single `QualityMetrics` interface that flows from capture through reveal to editor. Even before real ML is integrated, propagate the raw MediaPipe detection presence as an honest signal.

### Group B: "The Correlation ID Gap" -- fix together as one PR

All share root cause: correlationId not threaded beyond server EventContext.

- CHK-COST-002 (ML-core has no correlationId)
- CHK-EXPORT-002 (AvatarExportEvent missing correlationId)
- CHK-EXPORT-005 (Python manifest missing correlationId)
- CHK-EXPORT-006 (correlationId does not propagate to any export)

**Approach:** Define a `TracingContext` type in a shared package. Add it as parameter to all cross-boundary function calls. Single PR touches: ml-core configs, sdk protocol, exporter, manifest.py.

### Group C: "The In-Memory Store Cluster" -- fix together or in strict sequence

All share root cause: `new Map()` used where persistent store is required.

- CHK-IDENTITY-003 (canonical identity store)
- CHK-QUALITY-012 (batch, stream, replay, rate-limit stores)

**Approach:** Create a `PersistentStore` abstraction with Redis and in-memory-for-tests implementations. Migrate all five stores. Add startup validation that production mode requires Redis URL.

### Group D: "The Dead Integration Cluster" -- fix together as one sprint

All share root cause: package exports never consumed by application code.

- CHK-CAPTURE-004 (CaptureQualityIndicator)
- CHK-CAPTURE-007 (FallbackStrategy)
- CHK-IDENTITY-002 (DreamIDVerifier in editor)
- CHK-IDENTITY-004 (canonical store in reconstruct.ts)
- CHK-RENDER-005 (PostProcessingPipeline)
- CHK-RENDER-006 (TSL shaders in AvatarViewport)
- CHK-COST-009 (EP selection -> metrics)

**Approach:** For each, the fix is a single import + function call at the integration point. These can be parallelized across developers since they touch different files. Add a CI lint rule: exported public API symbols must have at least one import site outside their own package.

### Group E: "The ONNX Inference Gap" -- must be sequenced

All share root cause: no real ML inference runs in the browser pipeline.

- CHK-CAPTURE-010 (shape params are random, not DECA/SMIRK output)
- CHK-IDENTITY-005 (no identity embedding computed in browser)
- CHK-RENDER-002 (DECA detail codes not available to renderer)
- CHK-EXPORT-001 (FLAME params in export are meaningless without real inference)

**Approach:** This is the single highest-leverage fix in the entire codebase. Integrating the ONNX DECA encoder into the browser pipeline produces real shape params, detail codes, and (with ArcFace) identity embeddings -- unlocking work across all four domains simultaneously.

---

## 8. Key Takeaway

The dominant pattern across all 6 teams is a **presentation-reality gap**: the UI, marketing copy, and SDK protocol describe a sophisticated identity-preserving pipeline, but the underlying computation is largely stubbed with hardcoded values. The system's architecture is genuinely well-designed -- the abstractions, interfaces, and module boundaries are sound. The gap is at the integration layer: packages were built in isolation and never wired together.

The single most impactful action is **Wave 1.1: integrate real ONNX inference** (CHK-CAPTURE-010). This one change produces real shape params, enables identity embeddings, feeds the detail decoder, and makes export provenance meaningful. Everything else is either a prerequisite for this (Wave 0) or a consumer of its output (Wave 2).
