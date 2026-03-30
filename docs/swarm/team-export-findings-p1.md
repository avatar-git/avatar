# Export & Portability Audit Findings (P1 Items 12 & 17)

**Audit date:** 2026-03-29
**Scope:** P1 Item 12 (exports portable but weakly described, lose provenance and premium semantics) and P1 Item 17 (no artifact lineage tracking across browser, export, and premium jobs)

---

## CHK-EXPORT-001 — GLB userData lacks identity embedding and FLAME params

**Severity:** HIGH
**Files:** `apps/web/src/app/page.tsx` (lines 148-164)

The browser `exportAvatarGLB` function writes a `mesh.userData.morphaze` block into GLB extras. The block contains version, topology, vertex count, texture resolution, and ARKit blendshape weights. However, it omits:

- **Identity embedding** (ArcFace 512-d vector) — needed to verify the exported avatar matches the source capture.
- **FLAME shape/expression/pose parameters** — the `AvatarResult` interface includes `flameParams` (shape, expression, pose arrays), but these are never serialized into the GLB.
- **Capture mode** (quick/standard/ultra) — the page tracks `captureMode` in React state but never passes it to `exportAvatarGLB` or includes it in userData.
- **Model versions** (ONNX opset, checkpoint hash) — no model version identifiers are recorded.

The `AvatarResult` type (in `apps/web/src/hooks/useAvatarPipeline.ts`) carries `flameParams` but the export function never reads them.

**REM-EXPORT-001:** Extend `mesh.userData.morphaze` to include `flameParams` (shape, expression, pose arrays), `captureMode`, model checkpoint hash, and an optional truncated identity embedding hash (not the raw vector, for privacy). The `exportAvatarGLB` function signature should accept these as additional parameters alongside the `AvatarResult`.

---

## CHK-EXPORT-002 — AvatarExportEvent protocol message omits provenance fields

**Severity:** HIGH
**Files:** `packages/sdk/src/protocol.ts` (lines 20-35)

The `AvatarExportEvent` interface, which is the SDK postMessage event fired on export, contains only: `url`, `dataUrl`, `avatarId`, `flameParams` (optional), and `sizeBytes`. Missing fields:

- `correlationId` — no way to trace the export back to the capture/reconstruction session.
- `captureMode` — consumers cannot distinguish quick vs ultra exports.
- `modelVersion` — no indication of which pipeline version produced the asset.
- `tier` — no indication of browser-native vs server-enhanced export.
- `exportedAt` — no timestamp.
- `manifestDigest` — no hash of the exported binary for integrity verification.

**REM-EXPORT-002:** Add `correlationId`, `captureMode`, `tier`, `modelVersion`, `exportedAt`, and `sha256` fields to `AvatarExportEvent`. Mark `flameParams` as required (not optional) since it is critical for re-editability.

---

## CHK-EXPORT-003 — AvatarExporter class produces zero metadata

**Severity:** HIGH
**Files:** `packages/avatar/src/exporter.ts` (lines 41-89)

The `AvatarExporter.exportGLB()` method takes a raw Three.js scene and export config, then returns only `{ data, sizeBytes, mimeType, filename }`. It does not:

- Inject any `userData` or glTF extras into the scene before export.
- Record provenance, FLAME params, or pipeline metadata.
- Accept any metadata parameters in its API.

This class is the reusable export path (separate from the inline `exportAvatarGLB` in page.tsx), so any consumer using it gets a bare GLB with no Morphaze metadata whatsoever.

**REM-EXPORT-003:** Add an optional `metadata` parameter to `AvatarExporter.exportGLB()` that injects a standardized `userData.morphaze` block (matching the schema from REM-EXPORT-001) into the scene root before calling GLTFExporter. Return metadata digest in `ExportResult`.

---

## CHK-EXPORT-004 — VRM exporter omits Morphaze provenance entirely

**Severity:** MEDIUM
**Files:** `packages/avatar/src/vrm-exporter.ts` (lines 293-401)

The `VRMExporter.exportVRM()` method builds a valid VRM 1.0 file with humanoid bones, expressions, and look-at config. However, it stores no Morphaze-specific provenance. The VRM meta block contains only VRM-standard fields (name, authors, license). There is no custom extension or extra field for:

- Source pipeline version
- FLAME topology version
- Capture mode or reconstruction tier
- Correlation ID linking back to the session

A re-imported VRM file cannot be identified as a Morphaze-produced asset without parsing the mesh topology heuristically.

**REM-EXPORT-004:** Add a `MORPHAZE_provenance` custom extension (or use glTF `extras` at root level) in the VRM export containing: `pipelineVersion`, `flameTopology`, `captureMode`, `correlationId`, `exportedAt`, and `sourceCheckpointHash`.

---

## CHK-EXPORT-005 — Manifest has provenance fields but no correlation to browser sessions

**Severity:** MEDIUM
**Files:** `scripts/export/manifest.py` (lines 15-36, 39-86)

`ManifestEntry` in the Python export pipeline tracks: `sha256`, `source_checkpoint`, `source_sha256`, `exporter`, `tier`, `validation`, `param_layout`, and `benchmark`. This is the richest provenance in the codebase. However:

- There is no `correlationId` field linking a manifest entry back to the browser session or API request that triggered the export.
- There is no `captureMode` field.
- There is no `identityHash` field.
- The `ManifestBuilder` generates a `run_id` from timestamp + profile but this is not connected to the `correlationId` from `EventContext`.

The manifest system and the SDK/browser export system are completely disconnected provenance silos.

**REM-EXPORT-005:** Add `correlationId`, `captureMode`, and `identityHash` fields to `ManifestEntry`. Thread the `correlationId` from the API request context (via `EventContext`) into `ManifestBuilder` so server-side exports link back to the originating session.

---

## CHK-EXPORT-006 — correlationId exists in EventContext but never reaches exports

**Severity:** HIGH
**Files:** `packages/server/src/lib/event-context.ts` (line 46), `packages/sdk/src/client.ts` (line 75, 690)

The server has a well-defined `EventContext` with `correlationId`, `captureMode`, `executionOrigin`, `tier`, and `sdkVersion`. The SDK client sends `X-Correlation-ID` and `X-Capture-Mode` headers on API requests. However:

- The `exportAvatarGLB` browser function has no access to any correlation ID — it operates on a bare `AvatarResult`.
- The SDK `AvatarExportEvent` postMessage does not carry `correlationId`.
- The Python manifest system (`ManifestBuilder`) does not receive or store `correlationId`.

There are three disconnected tracing domains: (1) server EventContext, (2) browser export, (3) Python manifest. No single ID connects a capture session through reconstruction to the final exported artifact.

**REM-EXPORT-006:** Propagate `correlationId` end-to-end: (a) store it in `AvatarResult` when the pipeline completes, (b) include it in `exportAvatarGLB` userData, (c) include it in the `AvatarExportEvent` postMessage, (d) pass it to `ManifestBuilder` for server-side exports.

---

## CHK-EXPORT-007 — No export-to-import round-trip validation

**Severity:** MEDIUM
**Files:** All export paths searched; no round-trip tests found.

There is no test or validation routine that:

1. Exports an avatar as GLB/VRM.
2. Re-imports the exported file.
3. Verifies that FLAME params, blendshapes, skeleton, and metadata survive the round trip.
4. Compares vertex positions or identity similarity before/after.

The search for "round-trip", "reimport", and "validate import" across all packages returned no relevant results. The only validation in the codebase is the manifest dependency graph check (`check_dependency_graph`), which validates inter-model dependencies, not export fidelity.

**REM-EXPORT-007:** Create a round-trip integration test: export GLB via `AvatarExporter`, re-import via `GLTFLoader`, and assert that (a) `userData.morphaze` metadata is preserved, (b) vertex count and face count match, (c) morph target names survive, (d) FLAME params (if embedded) can be extracted and match originals within tolerance.

---

## CHK-EXPORT-008 — Browser export uses synthetic morph targets instead of real FLAME deltas

**Severity:** LOW
**Files:** `apps/web/src/app/page.tsx` (lines 82-95)

The browser export creates morph targets with epsilon displacements (`1e-6`) purely to make GLTFExporter preserve the target slots. The comment explicitly states: "Real morph deltas would come from FLAME; here we use epsilon displacements." Downstream tools (Unity, Unreal, Blender) importing this GLB will see named morph targets but they will produce no visible deformation. The `arkitWeightsProvisional: true` flag in userData signals this, but it is easy to miss.

**REM-EXPORT-008:** Either (a) compute real FLAME expression basis deltas from the expression model and embed them as morph targets, or (b) add a prominent `morphTargetsPlaceholder: true` field to the GLB extras and document that actual blendshape geometry requires a server-enhanced export tier.

---

## Summary Table

| ID | Severity | Category | Summary |
|----|----------|----------|---------|
| CHK-EXPORT-001 | HIGH | Provenance | GLB userData missing FLAME params, identity, capture mode, model version |
| CHK-EXPORT-002 | HIGH | Protocol | AvatarExportEvent SDK message missing correlation and provenance fields |
| CHK-EXPORT-003 | HIGH | API | AvatarExporter class produces metadata-free GLB |
| CHK-EXPORT-004 | MEDIUM | VRM | VRM exporter has no Morphaze provenance extension |
| CHK-EXPORT-005 | MEDIUM | Manifest | Python manifest lacks correlationId and browser session linkage |
| CHK-EXPORT-006 | HIGH | Lineage | correlationId does not propagate from EventContext to any export path |
| CHK-EXPORT-007 | MEDIUM | Testing | No export-to-import round-trip validation exists |
| CHK-EXPORT-008 | LOW | Fidelity | Browser export uses placeholder morph targets, not real FLAME deltas |

**HIGH findings:** 4
**MEDIUM findings:** 3
**LOW findings:** 1
