# Deep Remediation Blueprint — Expanded Version
This version expands each issue into **10 target enhancements** and **10 acceptance criteria**.
## 1. Browser-first strategy not continuously enforced in CI
**Evidence basis:** The report notes missing CI validation that the browser bundle never imports server packages and no end-to-end browser-only baseline test.
**Architecture rationale:** Prevents future hot-path contamination and keeps server or Unreal logic from silently entering the default browser lane.
**Priority:** P0
**Effort:** 2–4 days
**Suggested owner:** Platform / Frontend Architect

### 10 Target Enhancements
1. Add static import-boundary rules that block browser packages from importing server-only modules, Node APIs, Prisma clients, queue adapters, or premium-lane helpers.
2. Add bundle inspection in CI to detect forbidden dependencies, Node polyfills, server environment variables, or hidden API clients in browser output.
3. Create an end-to-end baseline test that runs capture, landmarking, identity, reconstruction, rendering, and export with runtime API endpoints disabled.
4. Add a networking-denied browser test mode that allows only static asset and model fetches while failing if baseline flow reaches dynamic APIs.
5. Introduce a baseline contract test that asserts Unreal, Blender, job queue, and worker code paths are never referenced in the default flow.
6. Add lint rules that enforce explicit runtime ownership annotations on modules classified as browser-only, control-plane-only, or premium-lane-only.
7. Require pull requests touching runtime boundaries to include updated conformance snapshots or bundle manifests reviewed by architecture owners.
8. Generate a machine-readable runtime-boundary report in CI showing all imports, transitive dependencies, and forbidden-edge violations.
9. Add release gates that fail if any baseline feature requires authenticated API availability beyond configuration, static assets, or billing-independent storage reads.
10. Create regression tests for deployment modes to prove browser-only mode still functions after config or feature-flag changes.

### 10 Acceptance Criteria
1. CI fails immediately when any browser package imports a server-only symbol, package, environment variable, or Node runtime primitive.
2. Bundle reports show zero queue clients, Prisma clients, worker SDKs, or premium-lane adapters in browser artifacts.
3. The browser-only integration test passes with dynamic API endpoints disabled and still completes the baseline asset-generation flow.
4. A network-denied baseline test confirms no POST, PUT, PATCH, or authenticated GET calls occur during the default local path.
5. Release builds include a generated runtime-boundary manifest approved by the architecture owner for every tagged release.
6. Deployment-mode tests confirm browser-only mode works even when premium backends, workers, and queues are absent.
7. Architecture lint rules run in CI and block merges that violate module runtime ownership classifications.
8. Pull requests affecting shared packages must attach conformance evidence before merge approval is granted.
9. Regression history shows at least one intentionally injected boundary violation was detected and blocked by CI.
10. A release cannot be tagged unless all browser-first conformance jobs pass in the protected branch pipeline.

---
## 2. No runtime telemetry distinguishes local, premium remote, or fallback execution
**Evidence basis:** The report says no telemetry tags executions as local vs server and no mode-specific cost attribution exists.
**Architecture rationale:** Makes the browser-first claim measurable and prevents hidden cloud or fallback behavior from being invisible.
**Priority:** P0
**Effort:** 2–3 days
**Suggested owner:** Observability / Platform

### 10 Target Enhancements
1. Add an execution-mode field to every session, artifact, export, and job record with values for local-browser, premium-remote, webgl-fallback, and wasm-fallback.
2. Tag all performance events with execution provider, capability tier, and whether the baseline flow remained fully local.
3. Persist execution mode in export manifests so downstream tooling can distinguish assets produced locally versus remotely.
4. Emit structured analytics events when the runtime transitions from WebGPU to WebGL or WASM.
5. Expose execution mode in internal debug UI for support, QA, and engineering triage.
6. Aggregate execution-mode metrics by browser, device tier, geography, and release version.
7. Link execution mode to billing and cost dashboards for real local-versus-remote economics reporting.
8. Record model-level execution provider choices alongside session traces for later regression analysis.
9. Add server-side ingestion rules that reject events missing execution mode or fallback metadata.
10. Build weekly reports highlighting drift in local-browser share, fallback frequency, and premium-lane usage.

### 10 Acceptance Criteria
1. Every session record contains a non-null execution mode from the controlled enum.
2. Every export manifest includes execution mode, device capability tier, and execution-provider summary.
3. Fallback transitions from WebGPU to WebGL or WASM are visible in telemetry within one release cycle.
4. Dashboards show the percentage of sessions completed fully in local-browser mode by release and device class.
5. Support tools can inspect execution mode and fallback history for any sampled session or artifact.
6. Billing dashboards can separate baseline-local activity from premium-remote activity without manual log joins.
7. Events without execution mode are rejected or quarantined rather than silently accepted.
8. At least one alert exists for abnormal increases in WASM fallback or remote premium usage.
9. QA can compare local and remote quality/performance results using the same execution-mode taxonomy.
10. Monthly reports can quantify whether the product still maintains near-zero cloud GPU economics for default users.

---
## 3. Capture UI is not truthful despite real MediaPipe implementation underneath
**Evidence basis:** The report says face detection is stubbed in UI, quality indicators are hardcoded, and 360 capture is timer-driven.
**Architecture rationale:** Local acquisition quality governs the reliability of all later browser-side identity and reconstruction stages.
**Priority:** P1
**Effort:** 3–5 days
**Suggested owner:** Frontend / CV Engineer

### 10 Target Enhancements
1. Replace all stubbed face-detected states with real MediaPipe detector outputs and confidence thresholds.
2. Gate capture on face presence, landmark confidence, face size, and camera framing rather than placeholder booleans.
3. Replace timer-based 360 capture with target-pose-driven capture using yaw, pitch, and roll windows.
4. Add blur, exposure, occlusion, and motion-quality checks before each frame is accepted.
5. Show truthful real-time capture diagnostics to the user instead of hardcoded quality bars.
6. Block progression until required pose coverage across frontal and angled captures is actually achieved.
7. Reset all downstream capture-derived state on retake, including identity fusion buffers and preview invalidation.
8. Store per-frame capture quality metadata for later QA and troubleshooting.
9. Add user guidance overlays tied to detector output, not scripted timing assumptions.
10. Add negative-path tests for missing face, poor lighting, excessive blur, and unstable pose.

### 10 Acceptance Criteria
1. No capture component can advance using a hardcoded faceDetected value or random quality score.
2. Pose-guided multi-angle capture only accepts frames when detector-derived orientation targets are satisfied.
3. Retake fully clears accepted frames, quality metadata, fused identity state, and preview caches.
4. Capture-quality UI mirrors live detector values for confidence, blur, exposure, and pose coverage.
5. Test cases exist for no-face, low-light, blur, occlusion, and off-angle failures and all block progression correctly.
6. Frontal-only submissions cannot masquerade as multi-angle complete in the guided flow.
7. Support logs can inspect why a given frame was accepted or rejected based on stored capture metadata.
8. The capture flow can run fully locally with no frame upload or hidden API dependency.
9. QA can reproduce capture gating outcomes deterministically across supported browsers and device tiers.
10. The capture pipeline no longer relies on timer cadence as the primary truth source for frame acceptance.

---
## 4. No device capability adaptation in capture flow
**Evidence basis:** The report notes fixed capture settings regardless of device and no adaptive resolution negotiation.
**Architecture rationale:** Preserves browser-first viability across varied hardware without introducing hidden remote processing.
**Priority:** P1
**Effort:** 2–4 days
**Suggested owner:** Frontend / Runtime Engineer

### 10 Target Enhancements
1. Introduce device-tier detection at app startup using camera capabilities, memory hints, GPU support, and browser feature availability.
2. Define capture presets for high, medium, and constrained devices with explicit resolution and frame-rate policies.
3. Allow dynamic downgrade when device thermal limits, memory pressure, or frame pacing degrade mid-session.
4. Prefer rear or higher-fidelity cameras on capable mobile devices while preserving user override controls.
5. Tune preprocessing and detector cadence based on capability tier rather than one-size-fits-all defaults.
6. Add low-power mode that reduces preview complexity without disabling local capture correctness checks.
7. Persist recent successful capture preset selections per device for faster repeat sessions.
8. Expose capability-tier selection in debug tools for QA reproduction.
9. Measure capture success rates by capability tier to refine preset selection heuristics.
10. Add tests for feature negotiation failure, permission constraints, and camera source fallback.

### 10 Acceptance Criteria
1. Each session is assigned a capability tier before guided capture begins.
2. Capture presets vary by tier and are visible in debug logs and QA tooling.
3. Low-end devices can complete capture without server rerouting while meeting minimum quality thresholds.
4. Capability negotiation failures degrade gracefully and do not crash the capture flow.
5. Thermal or memory pressure can trigger controlled preview downgrades without invalidating accepted frames.
6. QA can force device tiers in test mode to validate preset-specific behavior.
7. Analytics can compare capture completion, failure causes, and user retries by capability tier.
8. The application respects user camera permissions and camera availability constraints without breaking the local-first contract.
9. Switching between front and rear cameras preserves accurate capability re-evaluation.
10. No supported device is forced into remote processing solely because default capture settings were too aggressive.

---
## 5. Identity embeddings are not enforced as likeness lock during editing and finishing
**Evidence basis:** The report says identity embeddings are sound, but editing can drift and QA remains largely shadow-mode.
**Architecture rationale:** The strategy depends on identity being locked before any optional Unreal lane, not corrected later downstream.
**Priority:** P1
**Effort:** 4–6 days
**Suggested owner:** ML / Avatar Pipeline

### 10 Target Enhancements
1. Add likeness evaluation after every major edit and finishing stage using the canonical identity embedding.
2. Create threshold-based drift policies with informational, warning, and blocking levels.
3. Separate parameters into identity-sensitive, expression-sensitive, and cosmetic-only classes with different edit budgets.
4. Add a restore-likeness checkpoint system that can roll back the most recent identity-breaking operations.
5. Surface likeness drift visibly in the editor instead of hiding it in logs.
6. Enforce stronger likeness thresholds for exports and premium workflows than for exploratory preview edits.
7. Store a baseline similarity score at capture completion and compare all later states against it.
8. Add editing presets that preserve identity by constraining high-risk parameter ranges.
9. Provide QA tools to visualize where and when identity drift entered the pipeline.
10. Switch production from shadow-only evaluation to staged enforcement modes by environment.

### 10 Acceptance Criteria
1. Every major edit emits a similarity score relative to the baseline identity anchor.
2. High-risk identity drift triggers visible warnings or blocks according to configured policy.
3. Users can restore a recent likeness-safe checkpoint without losing unrelated cosmetic adjustments.
4. Export workflows fail or warn if similarity falls below the release threshold for the chosen quality tier.
5. Identity-sensitive controls are distinguishable from cosmetic controls in internal editing state.
6. QA can trace the exact operation where drift exceeded policy limits.
7. Production has at least one enforced likeness gate rather than shadow-only logging everywhere.
8. Similarity thresholds vary appropriately between preview, export, and premium-job contexts.
9. Likeness drift metrics appear in regression dashboards by release and feature flag.
10. No premium refinement stage can silently degrade identity without producing an auditable signal.

---
## 6. Identity is recomputed every session with no persistent cross-session lineage
**Evidence basis:** The report notes no persistent embedding cache across sessions and no lasting likeness lock.
**Architecture rationale:** Cross-session lineage makes the browser-owned asset durable and downstream-compatible without shifting identity ownership to the server.
**Priority:** P1
**Effort:** 3–5 days
**Suggested owner:** ML / Backend

### 10 Target Enhancements
1. Persist identity anchors locally in IndexedDB along with capture lineage and fusion metadata.
2. Optionally persist signed or hashed identity references in the control plane without exposing raw sensitive vectors unnecessarily.
3. Attach model version and capture-set provenance to each stored identity anchor.
4. Invalidate stored anchors when model versions or capture lineage become incompatible.
5. Allow users to reopen a project and reuse the prior identity anchor for continuity.
6. Support controlled re-fusion when additional capture angles are added later.
7. Store similarity baselines for reloaded sessions so editing policies remain consistent.
8. Add privacy controls for clearing local identity anchors on demand.
9. Track whether reopened sessions preserved, re-fused, or replaced the original identity anchor.
10. Document schema and retention behavior for identity lineage artifacts.

### 10 Acceptance Criteria
1. Reopened projects preserve the original identity anchor unless deliberately replaced or invalidated.
2. Stored identity lineage includes model version, capture provenance, and baseline similarity metadata.
3. Incompatible model upgrades trigger controlled anchor invalidation or migration rather than silent reuse.
4. Users can explicitly clear local identity lineage data without corrupting unrelated project state.
5. Additional captures can extend identity fusion without forcing a brand-new project.
6. Reloaded sessions apply the same likeness guardrails as first-run sessions.
7. Privacy review signs off on how identity lineage is stored, hashed, and cleared.
8. Support tools can distinguish reused anchors from newly fused anchors across sessions.
9. Export manifests can reference the governing identity lineage artifact without leaking unnecessary raw embedding data.
10. Cross-session identity continuity measurably reduces likeness drift compared with stateless sessions.

---
## 7. Premium finishing is incomplete as a full browser-native finishing architecture
**Evidence basis:** The report says strong shaders exist, but detail decoder integration, region controls, and export continuity are incomplete.
**Architecture rationale:** Needed to justify premium browser-native finishing rather than relying on Unreal as the real premium lane.
**Priority:** P2
**Effort:** 1–2 weeks
**Suggested owner:** Rendering / ML Engineer

### 10 Target Enhancements
1. Integrate the detail decoder into the browser pipeline behind capability-tier gating.
2. Add region masks for cheeks, forehead, nose, lips, eyelids, sclera, iris, and hairline.
3. Expose user-facing controls for roughness, microdetail, redness, eye wetness, limbal strength, and lip material response.
4. Create a layered material stack that separates base albedo, micro-normal, displacement, roughness, and subsurface tuning.
5. Implement non-destructive premium finishing presets that sit above the canonical FLAME identity state.
6. Add bake profiles for exporting premium appearance into portable textures when shader semantics cannot travel directly.
7. Add capability-aware downgrade paths that preserve semantic intent when the detail decoder is unavailable.
8. Profile premium finishing latency and memory usage separately from coarse reconstruction.
9. Add QA views for region-by-region finishing quality comparisons.
10. Document what portions of premium finishing are viewport-only, baked, or manifest-preserved.

### 10 Acceptance Criteria
1. Detail decoder can run in-browser on supported tiers without server assistance.
2. Premium controls operate on region-aware masks rather than globally flattening facial appearance.
3. Users can modify premium finishing without corrupting the canonical identity parameter set.
4. Performance dashboards show premium finishing latency and memory cost by device tier.
5. Export options accurately preserve or declare the loss of premium material semantics.
6. Capability downgrades retain coherent appearance rather than disabling finishing unpredictably.
7. QA can compare before/after premium finishing using standardized regional views.
8. Premium finishing presets are reversible and represented in project state history.
9. At least one premium export profile produces visibly better close-up fidelity than baseline portable PBR export.
10. Documentation clearly states which premium features require specific browser capability tiers.

---
## 8. Temporal stability for premium finishing is not tested rigorously
**Evidence basis:** The report says temporal coherence is only partial and no temporal stability testing exists.
**Architecture rationale:** Premium digital humans fail perceptually when strong stills degrade under motion, blinking, or camera movement.
**Priority:** P2
**Effort:** 4–6 days
**Suggested owner:** Rendering QA

### 10 Target Enhancements
1. Create automated camera-orbit renders for every premium material profile.
2. Add blink-cycle tests to inspect eye stability, wetness consistency, and eyelid shading.
3. Measure frame-to-frame shimmer in microdetail and specular response under moving lights.
4. Add idle-motion temporal tests covering breathing, pose drift, and subtle blendshape changes.
5. Run temporal tests across WebGPU, WebGL fallback, and representative device tiers.
6. Introduce numerical stability metrics for flicker, highlight popping, and UV discontinuity exposure.
7. Capture failure exemplars and store them as temporal regression references.
8. Gate premium releases on passing temporal quality thresholds, not just static snapshots.
9. Add long-session soak tests to catch cache invalidation or resource accumulation artifacts.
10. Integrate temporal tests into the release-quality evidence pack.

### 10 Acceptance Criteria
1. Every premium material profile has an automated orbit and blink regression suite.
2. Temporal tests detect shimmer, flicker, and popping above configured thresholds.
3. WebGPU and fallback modes are both covered by temporal quality runs.
4. Release candidates include temporal quality evidence alongside static image regression results.
5. Long-session tests do not show progressive visual degradation from resource leaks or invalidation errors.
6. QA can inspect captured temporal failures frame by frame.
7. Premium release gating blocks known temporal instability regressions.
8. Temporal metrics are stored historically and compared by release.
9. Eye, lip, and skin regions are explicitly covered in temporal stability scoring.
10. Temporal regressions are attributable to specific shader, material, or runtime changes through traceable history.

---
## 9. Operator-level fallback visibility and transfer profiling are missing
**Evidence basis:** The report highlights missing telemetry on which operators run on CPU versus GPU and no explicit GPU-residency observability.
**Architecture rationale:** Protects against silent browser degradation that technically remains local but fails the premium low-latency promise.
**Priority:** P0
**Effort:** 3–5 days
**Suggested owner:** ML Runtime Engineer

### 10 Target Enhancements
1. Record execution provider used per model invocation and per pipeline stage.
2. Capture stage-level timing for preprocessing, inference, postprocessing, mesh generation, and rendering handoff.
3. Add estimated operator-fallback counts or partition visibility where ONNX Runtime exposes it.
4. Record memory pressure and model initialization time by capability tier.
5. Capture whether each stage executed in Worker or main thread context.
6. Add a profiler UI for internal builds showing provider, stage timings, and fallback summary.
7. Correlate runtime provider choice with resulting user-visible quality tier.
8. Store profile snapshots for failed or anomalously slow sessions.
9. Create alerts for regression in WebGPU success rate or abnormal WASM activation.
10. Differentiate cold-start versus warm-start performance in telemetry.

### 10 Acceptance Criteria
1. Every inference stage produces structured timing and execution-provider metadata.
2. Performance dashboards show WebGPU, WebGL, and WASM usage by model and device tier.
3. Internal builds expose a runtime profile view without requiring manual log digging.
4. Slow-session traces reveal where time was spent across capture, inference, and rendering stages.
5. Regression alerts fire when WASM usage increases unexpectedly after a release.
6. Cold-start and warm-start behavior are separately measurable in telemetry.
7. QA can compare the same model across devices and browsers using normalized stage metrics.
8. Fallback behavior is no longer inferred indirectly from user complaints alone.
9. Profile snapshots exist for a statistically meaningful sample of slow or failed sessions.
10. Provider and timing metadata can be joined to export and artifact lineage records.

---
## 10. GPU tensor-transfer boundaries are insufficiently understood and optimized
**Evidence basis:** The report says there is no explicit GPU buffer persistence or reuse between stages.
**Architecture rationale:** Knowing where GPU-to-CPU boundaries occur is critical for preserving browser-first performance truth.
**Priority:** P2
**Effort:** 1 week
**Suggested owner:** ML Runtime / Graphics

### 10 Target Enhancements
1. Document every tensor handoff boundary across preprocessing, ONNX inference, postprocessing, mesh generation, and render upload.
2. Profile copy counts and estimated data volumes where measurement is feasible.
3. Identify the highest-cost GPU-to-CPU and CPU-to-GPU transitions in the baseline path.
4. Evaluate buffer reuse strategies for repeated inference stages or premium finishing chains.
5. Investigate whether WebGPU textures or buffers can be reused directly across render-related postprocessing steps.
6. Add developer instrumentation to visualize copy boundaries during internal sessions.
7. Classify each transfer as unavoidable, optimizable, or a design smell.
8. Prioritize at least one high-impact reduction in unnecessary tensor materialization.
9. Update architecture docs to reflect actual, not assumed, residency boundaries.
10. Re-run performance budgets after optimization to validate material impact.

### 10 Acceptance Criteria
1. A current transfer-boundary map exists for the entire baseline browser pipeline.
2. At least one expensive transfer path has been reduced or justified with evidence.
3. Instrumentation can show copy-boundary counts for internal profiling sessions.
4. Architecture documentation reflects measured transfer behavior rather than generic claims.
5. Optimizable transfer sites are explicitly tracked in backlog or resolved.
6. Performance budgets before and after changes show whether transfer optimization mattered.
7. Transfer categories distinguish unavoidable system boundaries from accidental design inefficiencies.
8. Developers can reproduce copy-boundary observations without custom one-off scripts.
9. Premium finishing chains have documented residency behavior distinct from coarse reconstruction.
10. No major baseline transfer hotspot remains invisible to engineering telemetry.

---
## 11. Editor lacks undo/redo, edit graph, persistence, and provenance
**Evidence basis:** The report marks the editor as having destructive edits, no state machine, and no local persistence.
**Architecture rationale:** A premium browser-native creation system cannot rely on transient destructive state.
**Priority:** P0/P1
**Effort:** 1–2 weeks
**Suggested owner:** Frontend / Product Engineering Lead

### 10 Target Enhancements
1. Introduce a command-based editing architecture where every edit is an explicit reversible operation.
2. Implement undo and redo stacks with bounded history and memory controls.
3. Store project state in IndexedDB, including captures, FLAME parameters, finishing settings, and export manifests.
4. Add checkpointing and branching so users can compare alternate edit directions.
5. Track edit provenance including operation type, timestamp, and affected parameter groups.
6. Separate canonical source state from derived preview state to prevent accidental corruption.
7. Add crash-safe autosave and restore on reload.
8. Expose debug tooling that can inspect and replay edit history.
9. Prevent direct uncontrolled mutation of FLAME or finishing state outside the edit-command system.
10. Integrate likeness checkpoints into the edit-history model.

### 10 Acceptance Criteria
1. Undo and redo work across identity, finishing, camera, and export-setting edits.
2. Refreshing or reopening the tab restores the previous project state from local persistence.
3. Edit history can be inspected and replayed deterministically in internal builds.
4. Direct mutation paths bypassing the command system are removed or blocked.
5. Users can create checkpoints and branch from them without duplicating entire projects unnecessarily.
6. Crash recovery restores the last autosaved state without invalid data corruption.
7. Canonical source state remains distinct from transient preview caches.
8. Export manifests reference the authoritative saved project state, not ad hoc viewport state.
9. Likeness-restoration checkpoints integrate with undo and redo correctly.
10. QA can reproduce historical bugs by replaying stored edit sequences.

---
## 12. Exports are portable but weakly described and lose provenance and premium semantics
**Evidence basis:** The report says no provenance metadata, no identity metadata, and custom shader effects collapse to flat PBR.
**Architecture rationale:** The browser lane must remain authoritative about asset origin and quality without forcing Unreal or a server upstream.
**Priority:** P1
**Effort:** 4–6 days
**Suggested owner:** Avatar Pipeline / Backend

### 10 Target Enhancements
1. Create an export manifest schema containing schema version, model versions, capture lineage, execution mode, and QA outcomes.
2. Embed or attach identity lineage references without exposing more sensitive data than necessary.
3. Record premium-material fidelity tier and whether appearance was baked, preserved, or degraded.
4. Include export profile metadata for GLB, VRM, and any premium bake variants.
5. Add timestamps, project IDs, and artifact lineage IDs to all exports.
6. Support resumable or staged download for larger premium exports where browser constraints allow.
7. Add manifest signing or integrity metadata for enterprise-sensitive workflows.
8. Create import tooling that reads the manifest and warns on incompatible versions or degraded fidelity.
9. Document what custom shader semantics cannot survive standard-format export.
10. Provide export presets optimized for portability, premium appearance, or downstream rigging.

### 10 Acceptance Criteria
1. Every export includes a machine-readable manifest with version and lineage metadata.
2. Identity lineage references are present and privacy-reviewed for safe handling.
3. Export fidelity tier explicitly states whether premium appearance was baked, approximated, or lost.
4. Downstream import tooling can detect incompatible or unsupported manifest versions.
5. Artifact lineage IDs let support trace an export back to its browser project state.
6. Enterprise exports can verify manifest integrity when required.
7. Users can select between portability-first and appearance-first export presets.
8. Documentation clearly states which visual semantics standard GLB or VRM cannot preserve.
9. Resumable or staged export behavior prevents silent failure on large artifacts where supported.
10. QA can validate manifest completeness across all export profiles.

---
## 13. No schema versioning or runtime validation across runtime boundaries
**Evidence basis:** The report says TypeScript types exist but there is no JSON Schema or runtime validation, and no version field exists.
**Architecture rationale:** Cross-runtime portability is fragile without explicit versioned contracts and runtime enforcement.
**Priority:** P0
**Effort:** 3–5 days
**Suggested owner:** Platform / Backend

### 10 Target Enhancements
1. Define versioned schemas for browser project state, capture metadata, identity lineage, jobs, exports, and manifests.
2. Adopt runtime validation using Zod, AJV, JSON Schema, or equivalent at all API and persistence boundaries.
3. Add schema version fields to every serialized artifact, including local IndexedDB state and export manifests.
4. Create migration handlers for at least one backward-incompatible schema evolution scenario.
5. Validate incoming job payloads and reject malformed or stale versions before execution.
6. Generate schema documentation automatically from the source of truth.
7. Add contract tests across browser, API, queue, and export-import flows.
8. Store schema-version metrics in observability for debugging compatibility issues.
9. Annotate schema ownership and change-review requirements for future updates.
10. Add compatibility policies for reading older artifacts versus requiring migration.

### 10 Acceptance Criteria
1. Every serialized artifact includes a schema version field.
2. Malformed or incompatible payloads are rejected at runtime rather than silently accepted.
3. At least one real migration path is implemented and tested end to end.
4. Browser-local project state is validated on load and either migrated or quarantined.
5. Job payloads cannot execute unless they pass schema validation.
6. Schema documentation is generated from the actual contract source rather than hand-maintained prose.
7. Cross-runtime contract tests run in CI and fail on incompatible changes.
8. Schema-version metrics appear in telemetry for debugging mixed-version issues.
9. Ownership for schema changes is documented and enforced in code review.
10. Older artifacts have a defined compatibility outcome: migrate, warn, or reject.

---
## 14. Backend control plane uses in-memory job storage and is production-blocking
**Evidence basis:** The report identifies in-memory job persistence as critical and restart-unsafe.
**Architecture rationale:** Premium lanes must be durable and isolated without forcing unreliable workarounds into the baseline path.
**Priority:** P0
**Effort:** 2–3 days
**Suggested owner:** Backend Engineer

### 10 Target Enhancements
1. Replace in-memory Maps with durable database-backed job records.
2. Define explicit job states, timestamps, and ownership metadata in persistent storage.
3. Persist input artifact references, not just status flags, for restart-safe recovery.
4. Add startup reconciliation that resumes, retries, or marks interrupted jobs consistently.
5. Store execution attempts and failure reasons for each job.
6. Add cancellation and timeout fields to the durable job model.
7. Separate queue state from artifact lineage while maintaining references between them.
8. Protect job writes with transactions or equivalent atomicity guarantees.
9. Add admin tooling to inspect and repair stuck jobs from persistent state.
10. Test restart behavior under load and during active premium-job execution.

### 10 Acceptance Criteria
1. Server restarts no longer erase queued, running, completed, or failed jobs.
2. Each job has a persistent state history with timestamps and attempt counts.
3. Interrupted jobs are reconciled deterministically on process restart.
4. Input artifacts and output artifacts are traceably linked to the durable job record.
5. Cancellation and timeout states behave consistently after restart.
6. No premium workflow depends on process memory as its source of truth.
7. Admin tooling can inspect and act on persistent jobs without direct database surgery.
8. Transactionality prevents half-written job state from appearing valid.
9. Restart tests under active load pass without orphaning work invisibly.
10. Production readiness review confirms in-memory job state is fully removed from critical paths.

---
## 15. Async orchestration lacks idempotency, retries, DLQ, and distributed tracking
**Evidence basis:** The report says duplicate submissions create duplicate jobs and failures stay failed with no recovery model.
**Architecture rationale:** Optional premium lanes need operational maturity without contaminating the baseline path.
**Priority:** P0
**Effort:** 4–6 days
**Suggested owner:** Backend / Platform

### 10 Target Enhancements
1. Add idempotency keys for all job-creating premium endpoints.
2. Implement retry policies with bounded attempts and backoff strategies per job type.
3. Create a dead-letter queue or failed-job quarantine mechanism.
4. Propagate correlation IDs from request through queue, worker, and stored artifacts.
5. Record retryable versus terminal failure classifications.
6. Support explicit cancellation and duplicate-submission suppression.
7. Add status webhooks or polling contracts based on durable state rather than in-memory mutation.
8. Define SLA-oriented timeout budgets by premium workflow type.
9. Create operator tooling for retrying, requeueing, or rejecting quarantined jobs.
10. Add chaos tests for duplicate submissions, worker crashes, and storage unavailability.

### 10 Acceptance Criteria
1. Repeated submissions with the same idempotency key do not create duplicate jobs.
2. Retryable failures are retried automatically according to defined policy.
3. Terminal failures are quarantined in a dead-letter or equivalent failed-job sink.
4. Correlation IDs survive from API entry to final artifact lineage.
5. Operators can inspect why a job failed and whether it is retryable.
6. Cancellation is possible without corrupting downstream state.
7. Job-status APIs reflect durable truth rather than transient process state.
8. Chaos tests cover duplicate submission, worker crash, and transient dependency failure scenarios.
9. Timeout handling is defined and visible per premium workflow type.
10. No premium-lane recovery procedure depends on ad hoc manual memory inspection.

---
## 16. Health checks are stubbed and metrics are non-persistent
**Evidence basis:** The report says health probes all return ok and metrics are lost on restart.
**Architecture rationale:** Without health truth, premium-lane reliability and operational isolation cannot be proven.
**Priority:** P0
**Effort:** 2–4 days
**Suggested owner:** SRE / Platform

### 10 Target Enhancements
1. Implement real readiness and liveness probes for API, database, queue, storage, and model-manifest dependencies.
2. Expose structured health responses with dependency-by-dependency status instead of a blanket ok.
3. Export metrics to Prometheus, OTLP, or equivalent durable observability backends.
4. Add queue-depth, job-latency, storage, and API error-rate metrics.
5. Track browser-side ingest metrics for local-first telemetry completeness.
6. Create dashboards for release health, premium-job health, and dependency saturation.
7. Add alerting for dependency degradation, queue backlogs, and ingest failure.
8. Record version/build metadata with health and metrics outputs.
9. Separate public health summaries from privileged internal diagnostic detail.
10. Run synthetic probes that exercise a minimal premium-lane path safely.

### 10 Acceptance Criteria
1. Health endpoints report real dependency status and no longer return unconditional ok.
2. Metrics survive process restarts because they are exported to a durable backend.
3. Dashboards show queue depth, error rates, job latency, and dependency health in near real time.
4. Alerts exist for queue backlog, failed health dependencies, and telemetry ingest failure.
5. Health payloads include build/version metadata for release debugging.
6. Synthetic probes exercise at least one safe premium-lane check path.
7. Privileged diagnostics are access-controlled while public health remains minimal.
8. Operational teams can distinguish degraded from healthy states without inspecting source code.
9. Metrics completeness is validated after deployments.
10. Release signoff includes observability health verification as a checklist item.

---
## 17. No artifact lineage tracking across browser, export, and premium jobs
**Evidence basis:** The report explicitly calls out lack of artifact lineage tracking.
**Architecture rationale:** Lineage proves the browser-owned source of truth and supports debugging, compliance, and premium-lane isolation.
**Priority:** P1
**Effort:** 3–5 days
**Suggested owner:** Platform / Backend

### 10 Target Enhancements
1. Generate stable artifact IDs for captures, identity anchors, FLAME states, project snapshots, exports, and premium jobs.
2. Record parent-child lineage relationships whenever an artifact is derived from another.
3. Store lineage in both local project state and control-plane records where relevant.
4. Include lineage references in export manifests and premium-job payloads.
5. Add lineage visualization to internal tooling for debugging complex flows.
6. Track lineage version alongside schema version and model version.
7. Capture lineage at edit checkpoints, not only final export time.
8. Correlate lineage to execution mode and quality-gate outcomes.
9. Add lineage-aware cleanup rules so deletion policies do not orphan dependent records silently.
10. Document lineage semantics for engineering and support teams.

### 10 Acceptance Criteria
1. Every export can be traced back to its source project snapshot and capture set.
2. Premium jobs carry lineage references to their input and output artifacts.
3. Lineage survives restarts and is not stored only in transient memory.
4. Internal tools can display parent-child relationships between major artifact types.
5. Schema and model versions are visible alongside lineage records.
6. Cleanup processes do not silently destroy lineage required for support or audit.
7. QA can reconstruct how a failed export or premium job was derived.
8. Lineage records integrate with execution-mode telemetry and quality outcomes.
9. Edit checkpoints produce lineage-aware project states rather than opaque overwrites.
10. Documentation defines lineage behavior consistently across browser and control-plane contexts.

---
## 18. No GPU/ML error taxonomy and incomplete correlation propagation
**Evidence basis:** The report says no GPU-specific error categories exist and correlation IDs are not propagated to child services.
**Architecture rationale:** Necessary for diagnosing browser GPU failures, fallback storms, and model incompatibilities with engineering rigor.
**Priority:** P1
**Effort:** 3–4 days
**Suggested owner:** Platform / Observability

### 10 Target Enhancements
1. Define an error taxonomy covering capture, model load, provider selection, operator fallback, render init, export, queue, storage, and worker failures.
2. Assign stable machine-readable codes to each error family.
3. Propagate correlation IDs from browser session through API, queue, worker, and artifact records.
4. Require all major error events to include execution mode and capability tier.
5. Map low-level browser GPU or ONNX errors into normalized categories without losing raw detail.
6. Add support-facing summaries that translate normalized error codes into actionable next steps.
7. Log retryability and user-visible severity for each error class.
8. Integrate taxonomy coverage into test suites with representative failure injection.
9. Track error-rate trends by browser, GPU, and release.
10. Document escalation paths for new uncategorized failures.

### 10 Acceptance Criteria
1. Major failures emit a stable error code and category rather than unstructured strings only.
2. Correlation IDs are visible in browser logs, API logs, job records, and worker outputs.
3. Error events include execution mode and capability tier consistently.
4. Support tooling can map an error code to likely remediation steps.
5. Raw underlying error detail remains accessible for engineering debugging.
6. Failure-injection tests prove taxonomy coverage for key runtime classes.
7. Dashboards show error distribution by browser, GPU/provider, and release version.
8. Retryability is explicitly classified for orchestration-related errors.
9. Uncategorized errors are surfaced for taxonomy review rather than silently lumped into generic buckets.
10. Release reviews include error taxonomy and propagation completeness checks.

---
## 19. Model delivery lacks integrity verification and explicit version pinning
**Evidence basis:** The report flags no SHA256 integrity check and no explicit version pinning in cache keys.
**Architecture rationale:** If the browser is the runtime owner, its model supply chain must be treated as critical infrastructure.
**Priority:** P0
**Effort:** 1–2 days
**Suggested owner:** Platform / ML Infra

### 10 Target Enhancements
1. Create signed model manifests with model name, semantic version, hash, size, and capability requirements.
2. Verify model hashes after download and before session use.
3. Bind cache keys to version plus content hash rather than mutable URLs alone.
4. Reject or quarantine corrupted or mismatched model downloads.
5. Store model-version metadata in telemetry for each session.
6. Add manifest validation before model fetch begins.
7. Document controlled model promotion from dev to production manifests.
8. Add emergency revocation support for bad model versions.
9. Expose model-version and hash information in internal diagnostics.
10. Test integrity failure behavior under simulated tampering or truncation.

### 10 Acceptance Criteria
1. No model is loaded into a session unless its hash matches the signed manifest.
2. Cache entries are uniquely keyed by version and hash.
3. Corrupt or partial model downloads fail safely and visibly.
4. Telemetry shows exact model versions used by sampled sessions.
5. Bad model versions can be revoked without code redeploy if manifest policy requires it.
6. Manifest validation happens before runtime inference attempts.
7. Internal diagnostics display current model version and hash per loaded session.
8. Integrity-failure tests prove that tampered artifacts are rejected.
9. Production uses a controlled promotion path for model manifests.
10. The browser model supply chain is documented as an auditable operational boundary.

---
## 20. First-load browser model footprint is heavy and not progressively staged
**Evidence basis:** The report says total browser models are ~216MB with no download resume and slow cold starts on weak networks.
**Architecture rationale:** Supports browser-first economics and usability without quietly shifting work to remote infrastructure.
**Priority:** P1
**Effort:** 4–6 days
**Suggested owner:** Frontend / ML Infra

### 10 Target Enhancements
1. Split model loading into baseline-required, premium-optional, and deferred-on-demand packs.
2. Load only the minimal baseline model set before first successful local session.
3. Defer premium detail or experimental packs until the user actually invokes those features.
4. Add resumable or chunked delivery where supported by the hosting stack.
5. Surface meaningful progress indicators and estimated stage completion to users.
6. Cache model packs independently so premium failures do not invalidate baseline readiness.
7. Precompute a per-capability loading plan to avoid unnecessary pack fetches.
8. Compress, quantize, or prune model packs where quality budgets allow.
9. Track abandonment and latency by model-pack sequence.
10. Document first-run versus repeat-run loading expectations per product tier.

### 10 Acceptance Criteria
1. Baseline sessions no longer require all premium model packs before first useful output.
2. Premium model packs load only when a premium feature is invoked or prefetched intentionally.
3. Cold-start time decreases measurably for baseline use on representative mid-tier networks.
4. Partial failures in premium downloads do not prevent baseline-local flow from functioning.
5. Users see accurate loading state and not a generic spinner during model fetch.
6. Cache entries are scoped so premium pack updates do not flush stable baseline packs unnecessarily.
7. Capability-aware loading avoids downloading unusable model packs for unsupported devices.
8. Loading telemetry shows where users abandon or stall during first-run setup.
9. Quality remains within accepted bounds after any model-size optimization work.
10. Documentation and product expectations distinguish baseline readiness from premium readiness clearly.

---
## 21. Cost architecture cannot prove near-zero cloud GPU economics
**Evidence basis:** The report says there is no telemetry distinguishing local execution from remote fallback and no GPU cost attribution.
**Architecture rationale:** The strategy and business model both depend on default-user economics being observable, not assumed.
**Priority:** P1
**Effort:** 3–5 days
**Suggested owner:** Platform / Finance Analytics

### 10 Target Enhancements
1. Connect execution-mode telemetry to billing and cost dashboards.
2. Track egress, premium-job usage, and any remote compute minutes by workflow type.
3. Separate baseline-local sessions from premium-remote sessions in reporting.
4. Record fallback frequency and estimate its support cost impact.
5. Track model-download egress by version and region.
6. Estimate per-session infrastructure cost for premium lanes versus local baseline.
7. Add alerts for unexplained growth in remote usage or storage egress.
8. Expose cost-mode breakdowns in internal weekly reviews.
9. Correlate support incidents with execution mode and fallback patterns.
10. Document assumptions behind the near-zero-cloud-cost claim and validate them monthly.

### 10 Acceptance Criteria
1. Dashboards can quantify baseline-local versus premium-remote session share.
2. Remote compute cost is measurable by premium workflow type.
3. Model-download egress is tracked and attributed by pack and region.
4. Unexpected rises in remote execution or egress trigger alerts.
5. Support can correlate incident volume with fallback and execution modes.
6. Finance can produce monthly reports validating the near-zero-cloud-cost assumption for default users.
7. Cost data is segmented enough to distinguish premium business growth from architecture regressions.
8. Per-session cost estimates exist for at least the major premium workflows.
9. Assumptions behind cost claims are written down and reviewed regularly.
10. No executive claim about local economics depends solely on anecdotal observation.

---
## 22. Viewport shaders are strong, but export cannot preserve richer semantics beyond flat PBR
**Evidence basis:** The report says custom shader effects such as SSS and hair anisotropy are lost at export.
**Architecture rationale:** Keeps exports honest about preserved fidelity and avoids silent degradation when leaving the browser viewport.
**Priority:** P2
**Effort:** 4–7 days
**Suggested owner:** Rendering / Exporter Engineer

### 10 Target Enhancements
1. Define export fidelity tiers such as portable-PBR, premium-baked, and internal-manifest-enhanced.
2. Bake selected premium appearance effects into textures where feasible without excessive loss.
3. Record non-portable shader semantics in the export manifest for later reconstitution.
4. Allow users to choose export intent: portability, premium appearance, or downstream editing.
5. Document which shader effects cannot survive target formats like standard GLB.
6. Add preview comparisons of viewport look versus expected export look.
7. Store renderer settings that influenced baked appearance in the manifest.
8. Support downstream tools that can partially reconstruct premium semantics from manifest data.
9. Measure the visual gap between viewport and exported results using standardized scenes.
10. Warn users when chosen export profiles materially degrade premium appearance.

### 10 Acceptance Criteria
1. Users can select explicit export fidelity tiers rather than receiving implicit flat-PBR degradation.
2. Export manifests record which premium material semantics were preserved, baked, or lost.
3. Preview tools can show likely export appearance before download.
4. QA can measure viewport-versus-export visual divergence with standardized tests.
5. Warnings appear when selected export targets cannot preserve key premium effects.
6. Renderer settings used for baking are captured reproducibly.
7. At least one premium-bake profile materially narrows the visual gap from viewport output.
8. Documentation clearly defines limitations of standard target formats.
9. Downstream internal tooling can inspect manifest hints for partial reconstitution.
10. Export fidelity choices are reflected in support and QA diagnostics.

---
## 23. Hair, mouth interior, and microdetail embodiment are still limited
**Evidence basis:** The report notes hair is cap-based, mouth interior is not modeled, and microdetail is incomplete without detail decoder integration.
**Architecture rationale:** These are key zones where premium claims are tested under close inspection.
**Priority:** P2
**Effort:** 1–2 weeks
**Suggested owner:** Rendering / Avatar Tech

### 10 Target Enhancements
1. Add mouth interior geometry and basic material treatment suitable for close-up speech and open-mouth expressions.
2. Improve hair representation with multiple proxy modes for silhouette quality and shading richness.
3. Integrate microdetail layers for pores, wrinkles, and localized normal variation where supported.
4. Add premium close-up inspection modes in the viewport.
5. Tune lip and oral-region shading to avoid obvious low-fidelity breakdown during expression changes.
6. Support capability-aware embodiment presets so weaker devices degrade gracefully rather than collapsing uniformly.
7. Add QA shots specifically targeting hairline, mouth interior, lips, and cheek microdetail.
8. Measure close-up realism separately from full-body or medium-distance realism.
9. Document embodiment limitations by export profile and capability tier.
10. Link embodiment upgrades to product-tier messaging without overclaiming strand-level realism where absent.

### 10 Acceptance Criteria
1. Open-mouth expressions no longer reveal an empty or obviously fake interior region.
2. Hair silhouette quality improves under close and angled views in premium mode.
3. Microdetail is visible and stable on supported devices without causing major temporal artifacts.
4. Capability downgrades preserve coherent embodiment quality rather than unpredictable failures.
5. QA includes dedicated close-up benchmark scenes for mouth, lips, hairline, and skin detail.
6. Close-up realism metrics are tracked separately from general scene render quality.
7. Lip and oral shading remain stable through expression changes.
8. Documentation accurately states which embodiment features are approximate versus high-fidelity.
9. Export profiles disclose what embodiment detail can and cannot be preserved.
10. Product marketing does not imply strand-simulated hair or film-grade oral fidelity unless actually delivered.

---
## 24. Idle motion is not personalized and does not survive export
**Evidence basis:** The report says motion is subject-agnostic and viewport-only.
**Architecture rationale:** Supports premium embodiment without making motion merely a viewport illusion.
**Priority:** P3
**Effort:** 4–6 days
**Suggested owner:** Rendering / Animation Systems

### 10 Target Enhancements
1. Add optional idle-motion profiles that vary by avatar style or user selection.
2. Persist idle-motion settings in project state rather than transient viewport controls.
3. Represent embodiment metadata in the export manifest for downstream recreation.
4. Add premium preview controls for blink cadence, breathing intensity, and subtle posture bias.
5. Distinguish generic idle animation from subject-inspired but not biometric-claimed motion presets.
6. Allow idle-motion presets to be disabled for purely static export workflows.
7. Record whether motion seen in preview was exported, baked, or manifest-only.
8. Add QA tests ensuring idle motion does not conflict with ARKit or other animation outputs.
9. Document motion portability limits across GLB, VRM, and Unreal handoff paths.
10. Expose embodiment mode in internal diagnostics and support tools.

### 10 Acceptance Criteria
1. Idle-motion settings persist with the project and survive reload.
2. Export manifests indicate whether idle motion is portable, preview-only, or reconstructable downstream.
3. Users can choose among multiple idle presets without implying false biometric personalization.
4. Idle presets do not corrupt ARKit-ready blendshape outputs.
5. Static export workflows can disable idle-motion metadata cleanly.
6. QA can verify motion portability behavior across export targets.
7. Support tooling can inspect which idle preset was active during preview and export.
8. Project state history captures idle-motion changes as reversible edits.
9. Documentation clarifies that motion personalization is stylistic unless stronger subject grounding is implemented.
10. Preview and export semantics for embodiment are not silently conflated.

---
## 25. No automated round-trip validation into Unreal, Blender, or Mixamo-style flows
**Evidence basis:** The report says ARKit mapping is strong but there is no automated round-trip test for exports.
**Architecture rationale:** Keeps downstream compatibility additive and evidence-based rather than assumed.
**Priority:** P2
**Effort:** 1 week
**Suggested owner:** Tools / Pipeline Engineer

### 10 Target Enhancements
1. Create automated import tests for exported GLB and VRM assets in Blender-based validation scripts.
2. Validate blendshape naming and count against ARKit expectations after export/import.
3. Check skeleton naming, coordinate system, and unit conventions in round-trip tests.
4. Add Unreal-targeted contract tests once Unreal handoff is implemented.
5. Measure whether topology and morph targets survive DCC round-trips intact.
6. Store round-trip validation reports with artifact lineage and release evidence.
7. Differentiate portability tests for standard exports versus premium-bake exports.
8. Add Mixamo-oriented humanoid compatibility checks where relevant.
9. Version control the validator scenes and import scripts used for round-trip testing.
10. Block compatibility claims in UI or docs until corresponding round-trip tests pass.

### 10 Acceptance Criteria
1. Round-trip validation runs automatically for at least one DCC path in CI or release testing.
2. Blendshape counts and names are checked after import, not assumed from source export.
3. Coordinate system and unit integrity are validated automatically.
4. Topology and morph-target integrity survive the tested round-trip path.
5. Validation reports are attached to releases and tied to artifact lineage.
6. Compatibility claims in docs reflect the tested scope, not aspirational future support.
7. Premium export profiles are tested separately from standard portable profiles.
8. Validator scripts are versioned and reproducible across environments.
9. At least one Mixamo- or VRM-relevant humanoid test path exists if those exports are product-supported.
10. Failures in round-trip tests create actionable engineering signals rather than silent warnings.

---
## 26. Formal Unreal handoff contract is not yet tested end to end
**Evidence basis:** The report says Unreal remains optional, but actual handoff contracts and topology constraints are mostly unproven.
**Architecture rationale:** Unreal must remain downstream-only, but when used it needs evidence-backed contracts rather than assumption.
**Priority:** P3
**Effort:** 1–2 weeks
**Suggested owner:** Unreal Pipeline Engineer

### 10 Target Enhancements
1. Define a formal Unreal handoff manifest describing topology, morph targets, coordinate systems, and expected material semantics.
2. Create a minimal end-to-end Unreal validation path for one supported browser-created asset type.
3. Document what Unreal expects versus what the browser export guarantees.
4. Add pre-handoff validation in the browser or control plane to reject clearly incompatible assets.
5. Record handoff results and constraint mismatches as lineage-linked reports.
6. Separate official MetaHuman conform prerequisites from general Unreal import prerequisites.
7. Create versioned Unreal adapter logic rather than hardcoding assumptions in export paths.
8. Ensure Unreal handoff is only invoked explicitly and never required for baseline export.
9. Measure how much appearance or rig semantics survive the handoff.
10. Add regression tests whenever Unreal adapter rules change.

### 10 Acceptance Criteria
1. At least one browser-produced asset successfully completes a documented Unreal handoff path.
2. Handoff manifests define expected topology, morph, scale, and material constraints explicitly.
3. Incompatible assets are rejected before expensive or misleading handoff attempts.
4. Unreal adapter logic is versioned and testable independently of baseline export code.
5. Handoff reports link back to the originating browser artifact lineage.
6. Baseline browser export remains available without any Unreal dependency.
7. MetaHuman-specific requirements are clearly separated from generic Unreal import requirements.
8. Regression tests exist for changes in Unreal handoff assumptions.
9. Support and QA can inspect why a handoff succeeded, degraded, or failed.
10. Product messaging does not imply broader Unreal compatibility than the tested handoff path actually supports.

---
## 27. Product promise integrity is weak in UI and fallback transparency
**Evidence basis:** The report says no user-visible indication exists for WASM fallback and digital-human quality claims lack comparative evidence.
**Architecture rationale:** Truthful product surfaces reduce pressure to smuggle backend or engine dependencies into the baseline experience.
**Priority:** P1
**Effort:** 2–3 days
**Suggested owner:** Product / Frontend

### 10 Target Enhancements
1. Show user-visible runtime mode indicators for WebGPU, WebGL fallback, and WASM fallback.
2. Display quality-tier expectations tied to current device capability and execution mode.
3. Revise product copy to emphasize browser-native premium digital-human quality rather than MetaHuman-in-browser claims.
4. Explicitly label optional premium remote workflows when invoked.
5. Add export-profile explanations that describe portability versus premium-fidelity tradeoffs.
6. Expose when a feature is unavailable due to capability tier rather than failing silently.
7. Create internal evidence pages comparing baseline, premium-browser, and optional downstream results.
8. Add support articles explaining local-first behavior and fallback implications.
9. Require marketing or UI claims about compatibility to reference tested scopes.
10. Review feature-flag labels to ensure they do not imply unimplemented quality levels.

### 10 Acceptance Criteria
1. Users can tell when they are on WebGPU, WebGL, or WASM fallback without opening dev tools.
2. Quality expectations adjust visibly with capability tier and execution mode.
3. No product surface claims MetaHuman in the browser unless that exact claim is defensible.
4. Optional premium remote workflows are clearly distinguished from baseline-local workflows.
5. Export-profile UI explains key tradeoffs between appearance and portability.
6. Unavailable features fail transparently with clear reasons rather than disappearing silently.
7. Internal evidence packs exist for major comparative quality claims.
8. Support documentation aligns with actual runtime behavior and fallback semantics.
9. Compatibility claims are scoped to tested integrations and handoff paths.
10. Feature-flag and tier labels no longer overstate quality or capability.

---
## 28. QA thresholds exist but are not release-blocking enough and visual regression is weak
**Evidence basis:** The report says thresholds exist but default to shadow mode, with no clear golden set and no automated visual regression testing.
**Architecture rationale:** Premium digital-human claims need evidence-backed quality gates rather than passive configuration.
**Priority:** P1/P2
**Effort:** 1–2 weeks
**Suggested owner:** QA / ML / Rendering

### 10 Target Enhancements
1. Promote selected shadow-mode thresholds to enforced gates in staging and production.
2. Assemble a golden dataset covering devices, lighting, skin tones, occlusions, facial hair, and pose variance.
3. Add automated static visual regression for representative renders across quality tiers.
4. Add temporal regression tests for motion, blinking, lighting shifts, and orbiting camera paths.
5. Track likeness, landmark stability, texture coverage, mesh integrity, and ARKit output consistency by release.
6. Separate baseline-local quality gates from premium-browser and premium-remote gates.
7. Store visual evidence artifacts with release candidates and artifact lineage.
8. Document failure-review procedures for blocked releases.
9. Add manual signoff checklists only where automation is genuinely insufficient.
10. Review and tune thresholds periodically against real product outcomes rather than keeping them static forever.

### 10 Acceptance Criteria
1. At least one staging or production quality gate blocks release on threshold violations.
2. A golden dataset exists and is used in automated regression runs.
3. Static visual regression is part of release evaluation for supported quality tiers.
4. Temporal regression is part of release evaluation where premium embodiment is claimed.
5. Quality dashboards track key metrics historically by release and device tier.
6. Baseline-local and premium workflows have distinct quality policies appropriate to their promises.
7. Release candidates include linked visual evidence artifacts, not only numeric summaries.
8. Blocked releases follow a documented review and remediation procedure.
9. Manual signoff is targeted and does not replace core automated evidence.
10. Threshold tuning is versioned and justified with recorded rationale.

---
## 29. Deployment topology is simple but not multi-instance-safe and lacks environment validation
**Evidence basis:** The report says infrastructure simplicity is compromised by in-memory state and environment validation is weak.
**Architecture rationale:** Premium-lane reliability should improve without changing the browser-first baseline architecture.
**Priority:** P1
**Effort:** 3–5 days
**Suggested owner:** Platform / DevOps

### 10 Target Enhancements
1. Eliminate remaining process-local critical state after durable job persistence lands.
2. Add startup environment validation for required secrets, URLs, queue backends, and storage manifests.
3. Support multi-instance-safe API deployment with shared persistent state.
4. Add rolling-restart tests to verify no hidden single-instance assumptions remain.
5. Version control deployment manifests and environment contracts explicitly.
6. Add staging parity checks for key production dependencies.
7. Instrument release health checks immediately after deployment.
8. Separate baseline frontend deployment concerns from premium control-plane concerns clearly.
9. Document topology assumptions and blast-radius boundaries between frontend, API, queue, and workers.
10. Add smoke tests for browser-only mode when premium infrastructure is absent.

### 10 Acceptance Criteria
1. No critical control-plane function depends on process-local state in production topology.
2. Deployment fails fast on invalid or missing environment configuration.
3. Multiple API instances can operate safely against shared durable state.
4. Rolling restarts do not orphan jobs or corrupt persistent records.
5. Staging reflects enough production topology to catch meaningful deployment regressions.
6. Post-deploy health and smoke tests run automatically.
7. Browser-only mode remains testable even when premium infrastructure is intentionally unavailable.
8. Topology documentation matches deployed reality and is kept current.
9. Blast-radius boundaries between services are visible in architecture and observability tooling.
10. Ops teams can reason about topology failure modes without relying on tribal knowledge.

---
## 30. Roadmap lacks proof-before-scale discipline and milestone quality gates
**Evidence basis:** The report says documentation is strong, but no milestone quality gates or proof-before-scale enforcement exists.
**Architecture rationale:** Stops roadmap progress from outrunning the evidence needed to defend the browser-first strategy.
**Priority:** P1
**Effort:** 2–3 days
**Suggested owner:** Tech Lead / Architect

### 10 Target Enhancements
1. Create a strategy proof matrix listing required evidence for each major milestone.
2. Define milestone exit criteria covering conformance, quality, observability, portability, and cost.
3. Require release evidence packs for major capability claims before marketing or roadmap advancement.
4. Tie backlog prioritization to unresolved production-blocking and strategy-critical gaps first.
5. Add architecture review checkpoints whenever a feature risks moving work off the browser hot path.
6. Track remediation status by issue class rather than scattered ticket narratives only.
7. Require tested compatibility evidence before labeling integrations as supported.
8. Link roadmap milestones to the quality-gate and telemetry systems rather than purely feature-complete status.
9. Define ownership for each unresolved strategic risk in the audit.
10. Review the strategy proof matrix monthly against actual shipped evidence.

### 10 Acceptance Criteria
1. Every major milestone has defined evidence requirements before being marked complete.
2. Feature completion alone is no longer sufficient for roadmap advancement.
3. Release or launch claims reference actual quality, telemetry, and compatibility evidence.
4. Architecture review is triggered for features that may contaminate the browser hot path.
5. Audit-derived strategic risks have named owners and tracked remediation states.
6. Supported integrations are backed by tested evidence, not intent.
7. Milestone dashboards include conformance, quality, and observability readiness signals.
8. Monthly reviews compare shipped reality against the strategy proof matrix.
9. Roadmap decisions visibly prioritize production blockers and strategic contradictions first.
10. Leadership can distinguish aspirational future capability from evidence-backed current support.

---
