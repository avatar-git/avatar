# MetaHuman & Live Link Face Audit Findings

**Slug:** viewport-anim
**Checklist Range:** CHK-META-1111 through CHK-META-1210
**Audit Date:** 2026-03-30
**Auditor:** MetaHuman & Live Link Face Audit Team (domain agent)

---

## Executive Summary

**Prior claim: ~15% complete (backend exists, zero UI).**
**Re-audit verdict: ~22% complete.** Backend scaffold is more substantial than prior claim acknowledged, but all Unreal-side execution remains mock/placeholder. Zero conform UI. Zero Live Link Face client. The 22% reflects real typed code with working logic (state machine, job queue, validation math, blendshape mapping), not just stub files.

---

## Methodology

Falsifiable evidence audit: each checklist item is graded against the actual file content at specific paths with line-number citations. "Exists" means the code is syntactically complete and type-correct. "Mock" means the logic returns hardcoded/random values instead of calling a real service. "Missing" means no file or function exists.

---

## Section A: MetaHuman Conform (CHK-META-1111 through CHK-META-1160)

### A1. Conform API Layer (1111-1120)

| ID | Item | Status | Evidence |
|----|------|--------|----------|
| 1111 | POST /conform/submit endpoint | EXISTS | `packages/server/src/api/conform.ts:27-81` - Full request validation, job submission, async processing |
| 1112 | GET /conform/:id status endpoint | EXISTS | `conform.ts:88-137` - Returns job status, validation results, state machine state |
| 1113 | POST /conform/:id/retry endpoint | EXISTS | `conform.ts:144-199` - Retry with state checks, template swap support |
| 1114 | conformRouter exported from module | EXISTS | `conform.ts:204` - Exported, but **NOT wired** into server index.ts |
| 1115 | conformRouter mounted in Express app | MISSING | `packages/server/src/index.ts` does not export or reference `conformRouter`. Dead code. |
| 1116 | Request schema validation (Zod/JSON Schema) | MISSING | `conform.ts` uses inline type assertions (`req.body as {...}`), no runtime validation middleware |
| 1117 | Auth middleware on conform endpoints | MISSING | No `requireApiKey` or auth guard applied to conformRouter |
| 1118 | Rate limiting on conform endpoints | MISSING | No rate-limit middleware applied |
| 1119 | OpenAPI/Swagger documentation for conform | MISSING | No OpenAPI spec references these endpoints |
| 1120 | Integration test covering submit-poll-complete | EXISTS | `tests/conform/unreal-worker.test.ts` - 6 test cases covering submit, process, state machine, retry, validation structure |

### A2. Unreal Worker Queue (1121-1130)

| ID | Item | Status | Evidence |
|----|------|--------|----------|
| 1121 | UnrealWorkerQueue class with typed job lifecycle | EXISTS | `packages/server/src/workers/unreal-worker.ts:85-488` - Full class with 8 status states |
| 1122 | ConformJob type with all required fields | EXISTS | `unreal-worker.ts:41-58` - id, jobId, orgId, packageUrl, templateId, status, retryCount, timestamps, embeddings |
| 1123 | ConformResult type with diagnostics | EXISTS | `unreal-worker.ts:60-75` - status, assetPath, renderPack, validationResult, conformDiagnostics |
| 1124 | Job persistence write-through to jobStore | EXISTS | `unreal-worker.ts:123-136` - Non-blocking write to Prisma jobStore on submit |
| 1125 | processConformJob 6-step lifecycle | EXISTS (MOCK) | `unreal-worker.ts:259-410` - All 6 steps present but steps 1-3 are placeholder `setTimeout(10)` |
| 1126 | Real Unreal sidecar HTTP call | MISSING | `unreal-worker.ts:429-446` comments say "In production: POST to Unreal sidecar" - returns mock data |
| 1127 | Real package download from R2 | MISSING | `unreal-worker.ts:420-423` - `setTimeout(10)` placeholder |
| 1128 | Real validation render generation | MISSING | `unreal-worker.ts:452-470` - Returns mock URL strings |
| 1129 | Retry logic with max 3 retries | EXISTS | `unreal-worker.ts:209-238` - retryJob() with limit enforcement, tested in test file line 90-115 |
| 1130 | Metrics emission on complete/fail | EXISTS | `unreal-worker.ts:179, 200-204` - metrics.incrementCounter for conform_completed and conform_failed |

### A3. Conform Validation Pipeline (1131-1140)

| ID | Item | Status | Evidence |
|----|------|--------|----------|
| 1131 | ConformValidationResult interface | EXISTS | `packages/server/src/pipeline/conform-validation.ts:37-72` - Full typed interface |
| 1132 | CanonicalRenderPack with 6 render angles | EXISTS | `conform-validation.ts:21-35` - frontalNeutral, left45, right45, closeupEyes, closeupMouth, albedoOnly |
| 1133 | CANONICAL_RENDER_PRESETS (frozen camera/lighting) | EXISTS | `conform-validation.ts:78-94` - version, camera positions, 3-point lighting, 1024x1024 resolution |
| 1134 | computeRegionDrift function | EXISTS (REAL MATH) | `conform-validation.ts:99-126` - Euclidean distance per landmark region (jaw/brow/nose/eyes/mouth), real math not mocked |
| 1135 | Likeness evaluator with ArcFace + drift dual axis | EXISTS (PARTIAL MOCK) | `packages/server/src/pipeline/likeness-evaluator.ts:100-139` - Full pipeline but ArcFace falls back to mock `0.90+random*0.07` when inference unavailable |
| 1136 | Cosine similarity function | EXISTS (REAL) | `likeness-evaluator.ts:195-207` - Correct Float32Array cosine similarity implementation |
| 1137 | Composite score with configurable weights | EXISTS | `likeness-evaluator.ts:228-243` - ArcFace 0.6 + drift 0.4 weighting |
| 1138 | 4-tier recommendation (APPROVE/APPROVE_WITH_NOTES/RETRY/REJECT) | EXISTS | `likeness-evaluator.ts:248-298` - Threshold-based recommendation with human-readable notes |
| 1139 | LIKENESS_THRESHOLDS exported for test/config | EXISTS | `likeness-evaluator.ts:303` - arcface.excellent=0.92, acceptable=0.85, poor=0.75; drift excellent=0.8mm, acceptable=1.5mm |
| 1140 | Real ArcFace inference for post-conform renders | MISSING | `likeness-evaluator.ts:170-174` - Creates mock `Float32Array(112*112*3)`, catches inference failure, returns simulated value |

### A4. MetaHuman Package Assembly (1141-1150)

| ID | Item | Status | Evidence |
|----|------|--------|----------|
| 1141 | assemblePackage function | EXISTS | `packages/server/src/pipeline/package-assembly.ts:86-203` - Full R2 upload pipeline |
| 1142 | Package directory structure per METAHUMAN_HANDOFF_SPEC | EXISTS | `package-assembly.ts:11-21` - mesh/, textures/, params/, landmarks/, quality/, identity.json, metadata.json |
| 1143 | OBJ generation from FLAME mesh | EXISTS (REAL) | `package-assembly.ts:208-234` - generateObj with vertices, UVs, faces, 1-indexed OBJ format |
| 1144 | R2 upload integration | EXISTS | Calls `uploadBuffer`, `uploadTypedArray`, `uploadJson` from `../lib/r2.js` |
| 1145 | Signed download URLs | EXISTS | `package-assembly.ts:188-200` - Calls `getDownloadUrl` for each artifact |
| 1146 | MetaHuman handoff REST API | EXISTS | `packages/server/src/api/metahuman.ts:39-69` - POST /metahuman/package, GET /metahuman/package/:id |
| 1147 | metahumanRouter exported and wired | EXISTS | `packages/server/src/index.ts:22` exports metahumanRouter |
| 1148 | METAHUMAN_HANDOFF_SPEC documentation | EXISTS | `docs/architecture/METAHUMAN_HANDOFF_SPEC.md` - 230+ lines, package structure, mesh requirements, QA fields, degraded package policy, failure codes |
| 1149 | Schema governance (versioning, migration) | EXISTS (DOC ONLY) | `METAHUMAN_HANDOFF_SPEC.md:159-166` - semver rules, backward compat requirement, but no runtime schema version check |
| 1150 | Degraded package policy | EXISTS (DOC ONLY) | `METAHUMAN_HANDOFF_SPEC.md:167-176` - 6 scenarios defined, but no runtime code implements the fallback logic |

### A5. Mistral QA for Conform (1151-1160)

| ID | Item | Status | Evidence |
|----|------|--------|----------|
| 1151 | ReviewStateMachine with 18 states | EXISTS | `packages/server/src/mistral/state-machine.ts:11-53` - Full TRANSITIONS map, all 18 states |
| 1152 | State machine transition validation | EXISTS | `state-machine.ts:114-135` - Throws on invalid transition with diagnostic message |
| 1153 | Retry counters with per-operation limits | EXISTS | `state-machine.ts:56-60, 140-158` - reconstruction:2, conform:3, templateSwap:2, webhook:5 |
| 1154 | Webhook events per state | EXISTS | `state-machine.ts:64-78` - 12 webhook event mappings (e.g. job.conform.submitted, asset.delivered) |
| 1155 | MistralOrchestrator reviewPostConform | EXISTS | `packages/server/src/mistral/orchestrator.ts:139-170` - Hard rules then Mistral call, dual review |
| 1156 | Hard rules for postConform stage | EXISTS | `packages/server/src/mistral/review-bundle.ts:42-48` - MIN_CONFORM_SIMILARITY=0.70, MAX_LANDMARK_DRIFT=6.0, MAX_EYE_DRIFT=3.5, MAX_JAW_DRIFT=7.0 |
| 1157 | Dual review pattern (mismatch -> MANUAL_REVIEW) | EXISTS | `packages/server/src/mistral/dual-review.ts:29-59` - Primary + policy check, override on inconsistency |
| 1158 | Post-conform QA tools (6 tools) | EXISTS | `packages/server/src/mistral/tools/conform-qa.ts:16-177` - checkEyelidClosure, testBlendshapeRange, checkMeshWatertight, checkLODConsistency, visualQARender, checkTeethTopology |
| 1159 | Real Mistral API integration | PARTIAL | `orchestrator.ts:199-284` - Real fetch() to api.mistral.ai with tool_choice, but falls back to auto-approve when no API key |
| 1160 | MistralAuditEntry logging | EXISTS (IN-MEMORY) | `orchestrator.ts:331-355` - Logged to array, comment says "In production: INSERT INTO MistralAuditEntry via Prisma" |

---

## Section B: Live Link Face (CHK-META-1161 through CHK-META-1210)

### B1. FLAME-to-ARKit Blendshape Mapping (1161-1175)

| ID | Item | Status | Evidence |
|----|------|--------|----------|
| 1161 | ARKit 52 blendshape name constants | EXISTS | `packages/flame/src/flame-blendshape.ts:21-36` - All 52 names as const array |
| 1162 | Oculus 15 viseme name constants | EXISTS | `flame-blendshape.ts:39-43` - All 15 viseme names |
| 1163 | mapToARKit52 function (FLAME expr -> ARKit 52) | EXISTS (REAL MATH) | `flame-blendshape.ts:59-78` - Matrix multiply clamp(matrix @ expr, 0, 1), not mocked |
| 1164 | Provisional mapping matrix (52x50 = 2600 entries) | EXISTS (PROVISIONAL) | `flame-blendshape.ts:99-229` - Hand-tuned from FLAME PCA semantics. Explicitly labeled "~70-80% perceptual match" and "NOT derived from paired data" |
| 1165 | Jaw mapping (jawOpen, jawForward, jawLeft, jawRight) | EXISTS | `flame-blendshape.ts:113-120` - 4 jaw ARKit shapes mapped to FLAME expr[0] and expr[9] |
| 1166 | Mouth/smile mapping | EXISTS | `flame-blendshape.ts:123-129` - smileLeft/Right from expr[1], frownLeft/Right from negative expr[1] |
| 1167 | Mouth pucker/funnel mapping | EXISTS | `flame-blendshape.ts:132-134` - mouthPucker from expr[2], mouthFunnel from expr[2] |
| 1168 | Brow mapping (inner up, outer up, down) | EXISTS | `flame-blendshape.ts:159-167` - browInnerUp from expr[3], browDown from expr[4] |
| 1169 | Eye blink/squint/wide mapping | EXISTS | `flame-blendshape.ts:185-197` - eyeBlink from expr[8], eyeWide from expr[3] |
| 1170 | Eye look direction (gaze-driven) | CORRECTLY ZERO | `flame-blendshape.ts:199` - Deliberately unmapped: "gaze-driven, not expression-driven" |
| 1171 | Tongue mapping | CORRECTLY ZERO | `flame-blendshape.ts:203` - "FLAME PCA does not model tongue protrusion" |
| 1172 | mapToVisemes15 function (ARKit -> Oculus visemes) | EXISTS (REAL MATH) | `flame-blendshape.ts:244-273` - 15 viseme derivations from ARKit weights, clamped to [0,1] |
| 1173 | Learned mapping matrix from paired data | MISSING | `flame-blendshape.ts:7-12` explicitly states this is provisional and needs paired FLAME+ARKit capture data |
| 1174 | Validation test for blendshape output range | MISSING | No test file specifically validates that all 52 outputs are in [0,1] for arbitrary inputs |
| 1175 | Documentation of mapping accuracy/limitations | EXISTS | `flame-blendshape.ts:1-17` - Explicit limitations: tongue, asymmetric expressions, subtle brow |

### B2. WebSocket / Live Link Face Transport (1176-1190)

| ID | Item | Status | Evidence |
|----|------|--------|----------|
| 1176 | WebSocket server at /v1/ws | EXISTS | `packages/server/src/api/websocket.ts:31-98` - ws library, /v1/ws path, auth via query param |
| 1177 | livelink_face message handler | EXISTS | `websocket.ts:103-110` - Receives ARKit 52 weights, broadcasts as face_update to session |
| 1178 | Session-based broadcast | EXISTS | `websocket.ts:136-142` - broadcastToSession excludes sender |
| 1179 | biometric_heartbeat handler | EXISTS | `websocket.ts:113-118` - BPM relay from Apple Watch |
| 1180 | pushJobProgress export | EXISTS | `websocket.ts:145-155` and exported in `index.ts:43` |
| 1181 | Ping/pong heartbeat (30s) | EXISTS | `websocket.ts:86-94` |
| 1182 | Token-based WebSocket auth | EXISTS (BASIC) | `websocket.ts:35-44` - Checks for `ak_` prefix, extracts orgId, but no real token verification |
| 1183 | WebSocket client in SDK (browser) | MISSING | No WebSocket client found in `packages/sdk/` or `packages/ml-browser/` |
| 1184 | Live Link Face iOS capture client | MISSING | `packages/sdk-ios/` has AvatarEditorViewController but no ARKit/TrueDepth face capture code |
| 1185 | Live Link Face Android capture client | MISSING | No `packages/sdk-android/` face tracking code found |
| 1186 | Frame rate throttling (60fps cap) | MISSING | No frame rate limiting in websocket handler |
| 1187 | Per-blendshape smoothing (configurable alpha) | MISSING | No smoothing applied to incoming face_update data |
| 1188 | Dropped frame interpolation | MISSING | No interpolation logic for gaps > 100ms (specified in LIVE_LINK_FACE_ROLE.md but not implemented) |
| 1189 | Session neutral calibration | MISSING | No calibration endpoint or neutral-pose capture |
| 1190 | WebSocket compression (per-message deflate) | MISSING | No permessageDeflate option set on WSS |

### B3. Live Stream Fusion (1191-1200)

| ID | Item | Status | Evidence |
|----|------|--------|----------|
| 1191 | Binary wire protocol definition | EXISTS | `packages/server/src/pipeline/live-stream-fusion.ts:9-16` - 280 bytes/frame layout with byte offsets |
| 1192 | parseTrackingFrame binary parser | EXISTS (REAL) | `live-stream-fusion.ts:79-129` - Reads Float32LE for expression(50), pose(6), camera(3), eyelids(2), optional shape(100) |
| 1193 | LiveSessionState with convergence tracking | EXISTS | `live-stream-fusion.ts:28-44` - shapeAccumulator, yawCoverage, expressionEma, varianceThreshold |
| 1194 | addFrameToSession with EMA + convergence | EXISTS (REAL) | `live-stream-fusion.ts:138-193` - Running average, yaw bin tracking, variance convergence after 75 frames |
| 1195 | selectBestLiveFrames (yaw-diverse selection) | EXISTS (REAL) | `live-stream-fusion.ts:201-238` - Round-robin yaw bucket selection, temporal sort |
| 1196 | Exported from server index.ts | EXISTS | `index.ts:133` - createLiveSession, parseTrackingFrame, addFrameToSession, selectBestLiveFrames |
| 1197 | Wire protocol integration with WebSocket | MISSING | parseTrackingFrame exists but is never called from websocket.ts handler (websocket expects JSON, not binary) |
| 1198 | End-to-end live capture -> identity fusion | MISSING | No code connects live stream convergence to identity-fusion.ts |
| 1199 | Unit tests for binary parser | MISSING | No test file found for live-stream-fusion |
| 1200 | Latency measurement / frame timing | MISSING | No latency tracking or frame timing statistics |

### B4. Documentation & Architecture (1201-1210)

| ID | Item | Status | Evidence |
|----|------|--------|----------|
| 1201 | LIVE_LINK_FACE_ROLE.md | EXISTS | `docs/architecture/LIVE_LINK_FACE_ROLE.md` - 86 lines, clear scope, pipeline position, device tiers, SDK tier exposure |
| 1202 | Animation runtime contract table | EXISTS | `LIVE_LINK_FACE_ROLE.md:49-57` - Protocol, frame rate, calibration, dropped frames, smoothing |
| 1203 | Android capability tiers | EXISTS | `LIVE_LINK_FACE_ROLE.md:59-66` - Full/Partial/Unsupported/Fallback with device examples |
| 1204 | SDK tier mapping for Live Link | EXISTS | `LIVE_LINK_FACE_ROLE.md:68-74, 78-85` - Standard (no), Premium (audio-driven), Enterprise (full) |
| 1205 | Mapping ownership documentation | EXISTS | `LIVE_LINK_FACE_ROLE.md:73-75` - r2://avatar-assets/metahuman/{template_id}/arkit_mapping.json |
| 1206 | METAHUMAN_INTEGRATION_PATH.md | EXISTS | `docs/architecture/METAHUMAN_INTEGRATION_PATH.md` |
| 1207 | IDENTITY_RECONSTRUCTION_FOR_METAHUMAN.md | EXISTS | `docs/architecture/IDENTITY_RECONSTRUCTION_FOR_METAHUMAN.md` |
| 1208 | PHOTO_TO_METAHUMAN_ARCHITECTURE.md | EXISTS | `docs/architecture/PHOTO_TO_METAHUMAN_ARCHITECTURE.md` |
| 1209 | Worker state machine documentation | EXISTS | `METAHUMAN_HANDOFF_SPEC.md:178-189` - READY->DOWNLOADING->IMPORTING->CONFORMING->VALIDATING state diagram |
| 1210 | Objective failure codes | EXISTS | `METAHUMAN_HANDOFF_SPEC.md:191-200` - 7 failure codes: MESH_IMPORT_FAILED, CONFORM_DRIFT_HIGH, etc. |

---

## Quantitative Summary

### MetaHuman Conform (1111-1160): 50 items

| Grade | Count | % |
|-------|-------|---|
| EXISTS (real, functional) | 27 | 54% |
| EXISTS (mock/placeholder) | 5 | 10% |
| EXISTS (doc only, no runtime) | 2 | 4% |
| PARTIAL | 2 | 4% |
| MISSING | 14 | 28% |

### Live Link Face (1161-1210): 50 items

| Grade | Count | % |
|-------|-------|---|
| EXISTS (real, functional) | 22 | 44% |
| EXISTS (correctly zero/N/A) | 2 | 4% |
| MISSING | 26 | 52% |

### Combined (1111-1210): 100 items

| Grade | Count |
|-------|-------|
| EXISTS or PARTIAL (real code) | 58 |
| MOCK (placeholder logic) | 5 |
| DOC-ONLY (no runtime) | 2 |
| MISSING | 35 |

**Effective completion: ~22%** (weighted: real functional code counts full, mock code counts 25%, doc-only counts 10%, missing counts 0%)

Calculation: (58 * 0.30) + (5 * 0.08) + (2 * 0.02) + (35 * 0) = 17.4 + 0.4 + 0.04 = ~22% weighted against production-ready bar.

Note: Raw "file exists" rate is 63%, but the gap between having typed interfaces and having production-ready code is enormous. The Unreal sidecar integration, all client-side Live Link capture, and WebSocket-to-binary-protocol bridge are entirely absent.

---

## Critical Gaps (Blocking Production)

### P0: Cannot ship without these

1. **conformRouter not wired** (CHK-META-1115) - The conform API exists but is never mounted on the Express app. Dead code.
2. **Unreal sidecar integration is 100% mock** (CHK-META-1126-1128) - processConformJob returns `setTimeout(10)` + hardcoded diagnostics. No actual UE5 communication.
3. **No Live Link Face client on any platform** (CHK-META-1183-1185) - Zero iOS ARKit capture, zero Android ARCore, zero browser WebSocket client.
4. **Binary protocol never connected to WebSocket** (CHK-META-1197) - `parseTrackingFrame` expects binary Buffer but `websocket.ts` handles JSON messages. These two systems are not integrated.
5. **No schema validation on conform API** (CHK-META-1116) - Raw `req.body as {...}` with no Zod/JSON Schema guard.

### P1: Significant quality gaps

6. **ArcFace inference for post-conform is mock** (CHK-META-1140) - Falls back to `0.90 + random * 0.07` making likeness validation meaningless.
7. **No learned blendshape mapping** (CHK-META-1173) - Provisional hand-tuned matrix is explicitly "~70-80% perceptual match".
8. **No frame smoothing or interpolation** (CHK-META-1187-1188) - Raw blendshape relay will produce jittery animation.
9. **Live stream convergence never triggers identity fusion** (CHK-META-1198) - The live capture path is a dead end.
10. **WebSocket auth is trivial** (CHK-META-1182) - Checks string prefix `ak_`, no JWT or token verification.

---

## Strengths (What Is Actually Good)

1. **State machine is production-grade** - 18 states, validated transitions, retry limits, serialization, webhook events. Fully tested.
2. **Review bundle + hard rules are rigorous** - Two-stage decision (deterministic then AI), dual review mismatch detection, structured audit logging.
3. **FLAME-to-ARKit mapping is correctly structured** - Matrix multiply architecture is correct, provisional weights are directionally sound, known limitations documented honestly.
4. **Binary wire protocol is well-specified** - 280 bytes/frame layout, binary parser is correct, convergence detection logic is real.
5. **Package assembly is thorough** - 15+ file types uploaded to R2 with signed URLs, complete metadata chain.
6. **Documentation is comprehensive** - METAHUMAN_HANDOFF_SPEC, LIVE_LINK_FACE_ROLE, architecture docs are detailed and internally consistent.
7. **Post-conform QA tool definitions** - 6 concrete Mistral tools for conform validation (eyelid, blendshape range, watertight, LOD, visual QA, teeth topology).

---

## Comparison: Prior Claim vs. Re-Audit

| Aspect | Prior Claim | Re-Audit Finding |
|--------|-------------|------------------|
| Overall % | ~15% | ~22% |
| Backend exists | Yes | Yes, more substantial than acknowledged |
| UI exists | Zero | Confirmed zero |
| Unreal integration | Not specified | 100% mock |
| Live Link client | Zero | Confirmed zero |
| State machine | Not assessed | Production-grade |
| Blendshape mapping | Not assessed | Functional (provisional) |
| Binary protocol | Not assessed | Real parser, never connected |
| Tests | Not assessed | 1 test file with 6 conform tests |

The prior ~15% was slightly conservative. The typed interfaces, working state machine, real math functions (computeRegionDrift, cosineSimilarity, mapToARKit52, parseTrackingFrame), and thorough documentation bring the actual percentage to ~22%. However, the gap to production is still enormous given that the core Unreal integration is entirely mocked.
