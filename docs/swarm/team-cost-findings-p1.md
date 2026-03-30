# Cost Architecture & Observability Audit -- P1 Findings

**Team:** Cost Architecture & Observability
**Scope:** P1 Items 18, 20, 21
**Date:** 2026-03-29
**Auditor:** Claude Opus 4.6 (swarm agent)

---

## Item 18: No GPU/ML Error Taxonomy and Incomplete Correlation Propagation

### CHK-COST-001 -- No GPU/ML error class hierarchy (Severity: HIGH)

**Evidence:** Searched all of `packages/ml-core/src/` for error classes, error codes, error types, or error taxonomy. Zero custom error classes found. All GPU/ML failures are thrown as plain `Error("message")` strings:
- `onnx-loader.ts:191` -- `throw new Error("Failed to fetch ONNX model: ...")`
- `onnx-loader.ts:202` -- `throw new Error("Model integrity check failed...")`
- `onnx-loader.ts:130` -- `throw new Error("Model not loaded...")`
- `webgpu-session.ts` -- bare `catch {}` blocks with no error classification
- `spark-adapter.ts:280` -- comment "Skip frame on error (transient GPU issues, etc.)" with no error categorization

No structured error taxonomy exists. Operators cannot distinguish between:
- GPU OOM vs. model corruption vs. network timeout vs. WASM fallback failure
- Transient vs. permanent failures
- Retryable vs. non-retryable errors

**REM-COST-001:** Create `packages/ml-core/src/errors/` module with typed error hierarchy:
```
MLError (base)
  +-- GPUError
  |     +-- GPUOutOfMemoryError
  |     +-- GPUDeviceLostError
  |     +-- GPUAdapterUnavailableError
  +-- ModelLoadError
  |     +-- ModelNotFoundError
  |     +-- ModelIntegrityError (already exists as string-based throw)
  |     +-- ModelFetchTimeoutError
  +-- InferenceError
  |     +-- InferenceTimeoutError
  |     +-- TensorShapeMismatchError
  +-- FallbackError
        +-- AllProvidersExhaustedError
```
Each error must carry: `errorCode` (enum), `retryable` (boolean), `executionOrigin` (label), and `correlationId`.

---

### CHK-COST-002 -- Correlation ID does not propagate to ML-core or ML-browser (Severity: HIGH)

**Evidence:**
- Server context middleware (`packages/server/src/middleware/context.ts:36-37`) generates `correlationId` and propagates it in HTTP response headers.
- `packages/server/src/lib/analytics.ts:65` includes `correlationId` in Segment events.
- `packages/server/src/lib/logger.ts` supports `correlationId` in structured logs.

However:
- `packages/ml-core/` -- zero matches for `correlationId` or `correlation_id` across all source files.
- `packages/ml-browser/` -- zero matches for `correlationId` or `correlation_id` across all source files.
- `ONNXSessionManager.loadModel()` and `.run()` accept no correlation context parameter.
- `FallbackStrategy.detect()` returns a `DeviceCapability` struct with no trace/correlation field.
- The `EPSelectionEvent` emitted by the ONNX loader has no `correlationId` field.

This means: when a browser-side inference fails, there is no way to correlate the failure back to the originating API request, user session, or billing event. The observability chain breaks at the server/ML boundary.

**REM-COST-002:**
1. Add `correlationId?: string` to `ONNXSessionConfig`, `EPSelectionEvent`, and `DeviceCapability`.
2. Thread correlation ID from SDK `EventContext` through every model load and inference call.
3. Include `correlationId` in the `morphaze:ep-fallback` CustomEvent dispatched by `FallbackStrategy`.

---

### CHK-COST-003 -- Only 2 of 7 defined alerts are instrumented (Severity: MEDIUM)

**Evidence:** `configs/ops/alert_definitions.json` defines 7 alerts:

| Alert | Instrumented | Note |
|-------|-------------|------|
| high_failure_rate | YES | emitted by reconstruct.ts |
| queue_backlog | NO | "Phase 2" -- needs `setGauge('active_jobs')` |
| webhook_delivery_failures | NO | "Phase 2" -- needs `incrementCounter('webhook_failed')` |
| mistral_api_errors | NO | "Phase 2" -- needs `incrementCounter('mistral_review_failed')` |
| billing_drift | NO | "Phase 3" -- needs reconciliation loop |
| conform_timeout_rate | YES | emitted by unreal-worker.ts |
| high_latency_reconstruction | YES | emitted by reconstruct.ts |

3 of 7 are instrumented. 4 remain as documented intentions with no emission code. The billing_drift alert (critical severity, PagerDuty channel) is entirely un-instrumented -- meaning billing discrepancies between usage events and completed jobs would go undetected.

**REM-COST-003:** Implement the 4 missing alert emission points as documented in each alert's `note` field. Prioritize `billing_drift` (critical) and `mistral_api_errors` (critical) first.

---

### CHK-COST-004 -- GPU errors silently swallowed in WebGPU session and ONNX loader (Severity: HIGH)

**Evidence:**
- `webgpu-session.ts:27` -- `catch {}` (empty) when `requestAdapter()` fails
- `fallback-strategy.ts:93` -- `catch { // WebGPU not available }` with no logging or telemetry
- `onnx-loader.ts:153-155` -- `catch { // Fall through }` when WebGPU probe fails
- `spark-adapter.ts:280` -- "Skip frame on error (transient GPU issues, etc.)" -- no error counter, no classification

None of these catch blocks emit metrics, log structured errors, or increment failure counters. GPU failures are invisible to the observability stack.

**REM-COST-004:** Every GPU-related catch block must:
1. Increment a counter: `gpu_probe_failed`, `webgpu_adapter_unavailable`, `inference_ep_fallback`
2. Log a structured error with `{ errorType, deviceInfo, correlationId }`
3. Emit an `EPSelectionEvent` with `fallback: true` and the reason

---

## Item 20: First-Load Browser Model Footprint Heavy, Not Progressively Staged

### CHK-COST-005 -- Tier A browser model total is 201-216 MB with no download resume (Severity: HIGH)

**Evidence:** From `configs/models/runtime_targets.json`:

| Model | Size (MB) | Required |
|-------|-----------|----------|
| insightface_det (det_10g) | 16 | Yes |
| insightface_arcface (w600k_r50) | 167 | Yes |
| 3ddfa_v2 | 3 | Yes |
| deca_mbv2_coarse | 10 | Yes |
| bisenet | 5 | No |
| **Total** | **201** (required) / **206** (all) | |

The registry declares `browser_total_mb: 216` (slightly inconsistent with item sum of 201 required). The `ml-browser/src/index.ts` header claims `<250MB ONNX` budget and Tier A `totalModelSizeMB: 206`.

ArcFace alone is 167 MB -- 81% of the total. This single model dominates first-load time. On a 10 Mbps connection, ArcFace alone takes ~134 seconds to download.

**REM-COST-005:**
1. Quantize ArcFace w600k_r50 to INT8 (expected ~42 MB, 4x reduction, <1% accuracy loss for identity matching).
2. Investigate ArcFace MobileFaceNet alternative (~5 MB) for Tier B with acceptable quality tradeoff.
3. Set a hard per-model size budget (e.g., 50 MB max for any single browser model).

---

### CHK-COST-006 -- Progressive loading plan exists but has no download resume or retry (Severity: HIGH)

**Evidence:** `ml-browser/src/index.ts` defines a 6-phase progressive loading plan via `getLoadPlan()`:
- Phase 0: cold (0 MB)
- Phase 1: MediaPipe (~5 MB)
- Phase 2: InsightFace det (16 MB)
- Phase 3: 3DDFA (3 MB)
- Phase 4: DECA MBV2 (10 MB) -- Tier A/B only
- Phase 5: ArcFace + BiSeNet (172 MB) -- Tier A only

This is well-designed in theory. However, the actual download implementation in `onnx-loader.ts:171-217` (`fetchModelCached`) uses a single `fetch()` call with no:
- **Range header support** for resumable downloads
- **Retry logic** on network failure
- **Progress callbacks** for UI feedback
- **Service worker precache** registration
- **Chunked download** for the 167 MB ArcFace model

A network interruption at 150 MB of a 167 MB ArcFace download means starting over from zero.

Search for `resume`, `Range`, `service.worker`, `precache`, `progressive.*load`, `chunk.*download` across `packages/ml-browser/` returned zero matches.

**REM-COST-006:**
1. Implement Range-header-based resumable downloads in `fetchModelCached()`.
2. Add exponential backoff retry (3 attempts) on fetch failure.
3. Add `onProgress(bytesLoaded, bytesTotal)` callback to `ONNXSessionConfig`.
4. Register a service worker that precaches Phase 1-3 models (~24 MB) on install.
5. For ArcFace (167 MB), implement chunked download with IndexedDB intermediate storage.

---

### CHK-COST-007 -- Model caching uses Cache API but no versioned eviction (Severity: MEDIUM)

**Evidence:** `onnx-loader.ts:176` uses a fixed cache name `"onnx-models-v1"`. Models are cached after SHA-256 integrity verification (good). However:
- No cache size limit enforcement
- No version-aware eviction when models are updated
- No cache quota check before storing 167 MB blobs
- If the browser cache exceeds its quota, the `cache.put()` will silently fail and every subsequent page load re-downloads all models

**REM-COST-007:**
1. Check `navigator.storage.estimate()` before caching large models.
2. Use versioned cache names (e.g., `onnx-models-v${manifestVersion}`).
3. Clean up old cache versions on activation.
4. Implement a cache-first-then-validate strategy for warm starts.

---

### CHK-COST-008 -- Tier detection relies solely on `navigator.deviceMemory` (Severity: MEDIUM)

**Evidence:** `ml-browser/src/index.ts:38-71` and `fallback-strategy.ts:69-155` both detect device tier. They diverge:
- `ml-browser` uses: `deviceMemory` + `'gpu' in navigator` (presence check only)
- `fallback-strategy` uses: `deviceMemory` + WebGPU adapter probe + WebGL2 probe + `hardwareConcurrency`

Neither checks:
- Actual GPU VRAM (only `maxBufferSize` which is not VRAM)
- Network bandwidth (relevant for model download tier selection)
- Battery/thermal state (mentioned in comment but not implemented)
- Available storage quota (relevant for 216 MB of cached models)

`navigator.deviceMemory` is capped at 8 GB by spec and is unavailable in Firefox/Safari, defaulting to 4 GB -- which puts all Firefox/Safari users in Tier B regardless of actual capability.

**REM-COST-008:**
1. Add `navigator.connection?.downlink` to tier detection for network-aware model selection.
2. Add `navigator.storage.estimate()` to verify sufficient cache space before committing to Tier A.
3. Document that Firefox/Safari users will never reach Tier A until `deviceMemory` is supported.

---

## Item 21: Cost Architecture Cannot Prove Near-Zero Cloud GPU Economics

### CHK-COST-009 -- No cost attribution per execution origin (Severity: CRITICAL)

**Evidence:** The system has the building blocks for cost tracking but does not connect them:

1. **Execution origins defined** (`onnx-loader.ts:29-35`): `browser_webgpu`, `browser_wasm`, `browser_webgl`, `server_gpu`, `server_cpu`, `hf_space`
2. **EP selection events emitted** (`onnx-loader.ts:93-106`): callback fires with `origin` field
3. **Metrics collector exists** (`metrics.ts`): counters, gauges, histograms with label support
4. **Usage events tracked** (`usage-events.ts`): 14 operational event types + 1 billable type
5. **Analytics tracks** (`analytics.ts`): events to Segment with `correlationId`

**What is missing:**
- No metric counter for `inference_by_origin{origin="browser_webgpu"}` vs `{origin="server_gpu"}`
- No billing event metadata field for `executionOrigin`
- `UsageEvent.metadata` has `modelUsed` but not `executionOrigin` or `gpuTimeMs`
- No server-side GPU time tracking (CUDA inference duration is logged to console but not metered)
- No dashboard, report, or query that aggregates local vs. remote inference ratio
- The `EPSelectionEvent` callback (`onEPSelected`) is defined but never wired to the metrics collector

Without this data, the claim "near-zero cloud GPU cost for default users" is an architectural intention, not a verified fact.

**REM-COST-009:**
1. Wire `ONNXSessionManager.onEPSelected` to `metrics.incrementCounter('inference_started', { origin })`.
2. Add `executionOrigin` to `UsageEvent.metadata`.
3. Add `gpuTimeMs` to server-side `InferenceResult` and emit it as a histogram.
4. Create a Prometheus/Grafana query: `sum(inference_started{origin=~"server.*"}) / sum(inference_started)` -- this is the "cloud GPU ratio" that proves the claim.

---

### CHK-COST-010 -- No per-job GPU cost calculation (Severity: CRITICAL)

**Evidence:** Server-side inference in `onnx-server.ts`:
- `runInference()` records `durationMs` but does not multiply by a GPU cost rate
- `warmModels()` and `preloadCoreModels()` have no cost attribution
- `MODE_MODELS` maps (quick: 3 models, standard: 4, ultra: 6) define escalating GPU usage but no cost formula
- `UsageEvent.metadata.durationMs` captures job duration but not GPU-seconds or estimated cost
- No A10G/A100 hourly rate constant exists anywhere in the codebase
- No spot vs. on-demand pricing differentiation

The billing system tracks `avatar.created` events for quota enforcement but cannot answer: "What did this avatar cost us in GPU compute?"

**REM-COST-010:**
1. Define GPU cost rates in `configs/platform/gpu_pricing.json`:
   ```json
   { "a10g_spot_per_hour": 0.75, "a10g_ondemand_per_hour": 1.50, "a100_spot_per_hour": 1.85 }
   ```
2. After each `runInference()`, calculate `estimatedCostUSD = (durationMs / 3600000) * gpuRate`.
3. Add `estimatedCostUSD` to `UsageEvent.metadata`.
4. Create a cost attribution dashboard: cost per avatar by tier, cost per org, GPU utilization %.

---

### CHK-COST-011 -- No egress/bandwidth cost tracking (Severity: MEDIUM)

**Evidence:**
- Browser models total 201-216 MB per Tier A user, served from CDN
- R2 egress is free but CDN bandwidth from other providers is not
- `UsageEvent.metadata.outputSizeMB` exists but is only populated for reconstruction outputs
- No tracking of: model download bandwidth, asset download bandwidth, or total egress per org
- No metric for `model_download_bytes{model="arcface"}` or `asset_egress_bytes{org="..."}`

**REM-COST-011:**
1. Add `Content-Length` tracking to `fetchModelCached()` and emit as a metric.
2. Track cumulative egress per org in usage events.
3. If not using Cloudflare R2 exclusively, add CDN egress cost estimation.

---

### CHK-COST-012 -- Billing reconciliation alert is defined but unimplemented (Severity: HIGH)

**Evidence:**
- `alert_definitions.json` defines `billing_drift` (critical, PagerDuty) with condition `reconciliation_drift > 0` over 1h window.
- The alert's note says: "Phase 3: requires billing reconciliation loop in billing/usage-events.ts."
- `usage-events.ts` has no reconciliation function. The comment at line 21 says "Reconciliation runs periodically against avatar and job tables" but no such reconciliation code exists.
- Without reconciliation, if `avatar.created` events are lost (crash, network failure, bug), billing will undercount and revenue leaks silently.

**REM-COST-012:**
1. Implement `reconcileBilling()` in `usage-events.ts` that compares `avatar.created` event count against the job store's completed reconstructions for the same period.
2. Emit `metrics.setGauge('reconciliation_drift', delta)` on each run.
3. Schedule reconciliation every 15 minutes via cron or setInterval.
4. Wire to the existing `billing_drift` alert definition.

---

### CHK-COST-013 -- HuggingFace Space dependency creates hidden compute cost (Severity: MEDIUM)

**Evidence:**
- `onnx-loader.ts:28` defines `hf_space` as an execution origin
- `docs/deployment/hf-space-architecture.md` documents ZeroGPU Spaces for ReStyle and GFPGAN
- `docs/deployment/hf-space-architecture.md:82` documents 30-60s cold start on first request
- Free ZeroGPU has no SLA, rate limits, and shared GPU allocation
- If the system falls back to HF Space for preprocessing, it uses external GPU compute that is:
  - Not tracked in billing events
  - Not included in cost projections
  - Subject to rate limits that can degrade production service

**REM-COST-013:**
1. Add `execution_origin: 'hf_space'` label to all metrics emitted when HF Space fallback is used.
2. Track HF Space request count, latency, and failure rate as separate metrics.
3. Document in cost model: HF Space usage is free but unreliable; production must not depend on it.
4. Define the traffic threshold at which HF Space dependency must be replaced with owned GPU.

---

## Summary Table

| ID | Item | Severity | Status |
|----|------|----------|--------|
| CHK-COST-001 | No GPU/ML error taxonomy | HIGH | Missing |
| CHK-COST-002 | Correlation ID breaks at ML boundary | HIGH | Missing |
| CHK-COST-003 | 4 of 7 alerts not instrumented | MEDIUM | Partial |
| CHK-COST-004 | GPU errors silently swallowed | HIGH | Missing |
| CHK-COST-005 | ArcFace 167 MB dominates browser download | HIGH | Design gap |
| CHK-COST-006 | No download resume/retry/progress | HIGH | Missing |
| CHK-COST-007 | Cache API has no versioned eviction | MEDIUM | Partial |
| CHK-COST-008 | Tier detection incomplete (Firefox/Safari) | MEDIUM | Partial |
| CHK-COST-009 | No cost attribution per execution origin | CRITICAL | Missing |
| CHK-COST-010 | No per-job GPU cost calculation | CRITICAL | Missing |
| CHK-COST-011 | No egress/bandwidth cost tracking | MEDIUM | Missing |
| CHK-COST-012 | Billing reconciliation unimplemented | HIGH | Missing |
| CHK-COST-013 | HF Space hidden compute cost untracked | MEDIUM | Missing |

**Critical (must-fix before launch):** 2
**High (fix in current sprint):** 5
**Medium (fix before GA):** 4

---

## Remediation Priority Order

1. **REM-COST-009** + **REM-COST-010** -- Cost attribution (proves the core business claim)
2. **REM-COST-001** + **REM-COST-004** -- Error taxonomy (enables all downstream observability)
3. **REM-COST-002** -- Correlation propagation (connects browser and server traces)
4. **REM-COST-006** -- Resumable model downloads (user-facing reliability)
5. **REM-COST-012** -- Billing reconciliation (revenue protection)
6. **REM-COST-005** -- ArcFace quantization (reduces 167 MB bottleneck)
7. **REM-COST-003** + **REM-COST-007** + **REM-COST-008** + **REM-COST-011** + **REM-COST-013** -- Remaining medium-severity items
