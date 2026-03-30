# Red Team Report: Morphaze Avatar Pipeline

**Date:** 2026-03-30
**Auditor:** Red Team Adversary (automated hostile review)
**Scope:** Full pipeline from photo capture through 3D render and export
**Files Audited:** 25+ source files across `apps/web/src`, `packages/ml-core`, `packages/flame`, API routes

---

## Executive Summary

The pipeline has improved significantly from its initial pseudo-random stub phase. DECA ONNX inference is real, texture projection is UV-aware, and quality checks are implemented. However, **21 findings remain**, including 4 CRITICAL and 6 HIGH severity issues that other teams missed or left unresolved. The most dangerous cluster involves the mass-assignment vulnerability in the state API, the complete absence of authentication on the QA route, silent ONNX failure producing a mean-face with no user warning, and NaN propagation through the FLAME math with zero guards.

---

## CRITICAL Findings

### C-1. Mass Assignment in PUT /api/avatar/state (CRITICAL)

**File:** `apps/web/src/app/api/avatar/state/route.ts`, lines 101-123

The PUT handler spreads arbitrary user-supplied JSON directly into the Prisma update:

```typescript
const { id, ...updateData } = body;
// ...
const updated = await prisma.avatar.update({
  where: { id },
  data: {
    ...updateData,           // <-- ATTACKER CONTROLS THIS
    version: { increment: 1 },
    updatedAt: new Date(),
  },
});
```

An authenticated user can overwrite ANY column on the Avatar record: `userId` (steal avatars), `status`, `verificationScore`, `verificationTier`, `plan`, or any other field. This is a textbook mass-assignment / attribute injection vulnerability.

**Impact:** Full data integrity compromise. Users can forge verification scores, change ownership, or corrupt records.
**Fix:** Whitelist allowed update fields explicitly.

---

### C-2. QA Route Has NO Authentication (CRITICAL)

**File:** `apps/web/src/app/api/avatar/qa/route.ts`, lines 199-268

The POST /api/avatar/qa endpoint accepts arbitrary metrics and runs quality evaluation **with no authentication check whatsoever**. Compare with every other route (restyle, fallback, asset-url, state) which all call `createServerSupabaseClient()` for auth.

**Impact:** Anyone can probe the QA system, spam the Mistral API (burning API credits), or use the endpoint for reconnaissance of threshold values.
**Fix:** Add Supabase auth check identical to other routes.

---

### C-3. Silent ONNX Failure Produces Mean-Face With No User Warning (CRITICAL)

**File:** `apps/web/src/hooks/useAvatarPipeline.ts`, lines 314-322

When DECA inference fails (model not loaded, WebGPU unavailable, OOM, network timeout), the catch block silently falls back to zeroed FLAME params (the statistical mean face). The status is set to `"complete"` with `shapeParamsAreReal: false` and `verificationScore: 0`.

**However**, the UI never checks `shapeParamsAreReal`. The user sees a rendered 3D head and the "complete" state with no indication that they are looking at a **generic mean face that has nothing to do with their photo**. The verification badge shows "0%" but this could easily be misinterpreted.

**Impact:** Users believe their avatar was generated from their photo when it was not. This is the highest-severity product truth violation.
**Fix:** When `shapeParamsAreReal === false`, the UI MUST show a clear warning banner: "ML inference failed -- this is a generic template, not your likeness."

---

### C-4. DECA Model URL is Static and Unsigned (CRITICAL)

**File:** `apps/web/src/hooks/useAvatarPipeline.ts`, line 466

```typescript
const DECA_MODEL_URL = "/models/deca_coarse_fp16.onnx";
```

The ONNX model is loaded from a relative URL with **no integrity hash passed** to the session manager's `expectedSHA256` field. The `DECACoarseEncoder.load()` call at line 48-54 of `coarse-encoder.ts` passes no `expectedSHA256`.

While the `ONNXSessionManager` supports SHA-256 verification (lines 62-65 of `onnx-loader.ts`), this feature is **never used for the DECA model**. A CDN compromise or MITM (on non-HTTPS dev setups) could replace the model with a trojan that exfiltrates face data or produces adversarial outputs.

**Impact:** Model supply chain attack. Face biometrics sent to attacker-controlled model.
**Fix:** Pass `expectedSHA256` in the load config. Pin the hash in a constants file.

---

## HIGH Findings

### H-1. No NaN/Infinity Guards in FLAME Forward Pass (HIGH)

**File:** `apps/web/src/hooks/useAvatarPipeline.ts`, lines 325-342

The FLAME forward pass performs `vertices[v] += shapeParams[i] * shapedirs[...]` with zero NaN checks. If DECA returns even one NaN parameter (which can happen with adversarial inputs or model corruption), every downstream computation is poisoned:
- Vertex positions become NaN
- Bounding box computation (lines 402-411) produces NaN for min/max
- `meshScale` becomes `2.0 / NaN = NaN`
- The Rodrigues rotation (line 389) produces a NaN rotation matrix
- Three.js renders nothing or crashes

Similarly, no check exists on `isNaN()` or `Number.isFinite()` anywhere in the pipeline.

**Impact:** Complete silent pipeline failure with no error thrown. User sees blank viewport.
**Fix:** Add NaN guards after DECA inference output and after vertex computation.

---

### H-2. Module-Level Singleton ONNX State Never Disposed (HIGH)

**File:** `apps/web/src/hooks/useAvatarPipeline.ts`, lines 462-463

```typescript
let _onnxSessionManager: any = null;
let _decaEncoder: any = null;
```

These module-level singletons are typed `any` (type safety bypass) and are **never disposed**. The `ONNXSessionManager.dispose()` method exists but is never called. On page navigation in a SPA, old ONNX sessions accumulate GPU memory. The `useAvatarPipeline` hook's `reset()` function (line 1109) clears FLAME cache but never touches the ONNX session.

**Impact:** GPU memory leak on every pipeline re-initialization. On low-memory devices, this causes OOM crashes after 2-3 avatar generations.
**Fix:** Call `_onnxSessionManager.dispose()` in `reset()` and set singletons to null. Also type them properly instead of `any`.

---

### H-3. Blendshapes Map is Always Empty (HIGH)

**File:** `apps/web/src/hooks/useAvatarPipeline.ts`, line 450

```typescript
blendshapes: new Map(),
```

The `AvatarResult.blendshapes` field is always an empty Map. The UI claims "52 ARKit Weights" as a feature pill and the export dialog claims "52 ARKit Weights (metadata)" -- but the export code at `page.tsx:72-74` iterates `result.blendshapes` which is empty. The `userData.arkitBlendshapeWeights` in the exported GLB is `{}`.

The blendshape mapping function `mapToARKit52` exists in `packages/flame` but is **never called** anywhere in the pipeline.

**Impact:** The "52 ARKit Weights" claim on the landing page and in exports is false. Exported GLBs contain zero blendshape weight data. This is a product truth violation.
**Fix:** Either call `mapToARKit52` after FLAME forward pass and populate the Map, or remove the "52 ARKit Weights" claim from all UI surfaces.

---

### H-4. Texture Projection Can Produce All-Skin-Tone Output (HIGH)

**File:** `apps/web/src/hooks/useAvatarPipeline.ts`, lines 594-688

The texture projection fills the entire texture with `DEFAULT_SKIN = [200, 170, 140]` before projecting. If the camera params are wrong (e.g., `scale=0`, or the face is entirely back-facing due to pose), all triangles are either culled or project out of bounds, and the texture remains solid default skin color.

No validation exists after projection to check how many pixels were actually written. The `written` array (line 595) is allocated but never checked for coverage after the loop.

**Impact:** Users get a solid-colored blank face texture with no error. The quality check catches this (textureCoverage < 0.6), but only after the fact, and the pipeline still reports "complete".
**Fix:** After projection, count `written` pixels. If < 10%, throw an error or retry with adjusted params.

---

### H-5. Verify SSE Endpoint Has No Auth and Leaks Avatar Status (HIGH)

**File:** `apps/web/src/app/api/avatar/verify/route.ts`, lines 23-111

The GET /api/avatar/verify endpoint takes an `avatarId` query param and subscribes to real-time Postgres changes for that avatar. **There is no authentication.** Any caller who can guess or enumerate avatar IDs can:
1. Monitor verification status of any user's avatar in real-time
2. Discover when avatars are being created (VERIFYING/READY/FAILED transitions)
3. Observe verification scores

The Supabase client is created with the **service role key** (line 19), giving full database access.

**Impact:** Information disclosure. Avatar status monitoring for any user without authentication.
**Fix:** Add Supabase auth check. Verify the requesting user owns the avatar.

---

### H-6. Face Alignment Can Produce Degenerate Crops (HIGH)

**File:** `apps/web/src/hooks/useAvatarPipeline.ts`, lines 545-550

The face alignment code runs inside a try/catch that silently swallows failures. But more critically, `FaceLandmarkDetector.cropFaceAligned` (in `face-detector.ts` lines 205-292) computes:

```typescript
const eyeDist = Math.sqrt(dx * dx + dy * dy);
const faceSize = eyeDist / 0.3;
const cropSize = faceSize * (1 + padding * 2);
const scale = targetSize / cropSize;
```

If both eyes map to the same pixel (degenerate face), `eyeDist = 0`, `faceSize = 0`, `cropSize = 0`, `scale = Infinity`. The canvas transform then uses `cos = Infinity`, producing garbage output that propagates through DECA inference.

**Impact:** Adversarial or degenerate input images crash the crop pipeline with Infinity-valued transforms. DECA receives garbage, outputs garbage params, mesh is corrupted.
**Fix:** Guard `eyeDist < MIN_THRESHOLD` (e.g., 5 pixels) and reject/skip alignment.

---

## MEDIUM Findings

### M-1. "WebGPU * 60fps" Badge is Unconditional (MEDIUM)

**File:** `apps/web/src/app/page.tsx`, line 1615

```html
<div className="...">WebGPU * 60fps</div>
```

This badge is hardcoded in the viewport overlay. It displays "WebGPU" even when:
- The browser has no WebGPU support (falls back to WebGL 2.0)
- The ONNX inference used WASM EP (CPU)
- The actual framerate is below 60fps

The `executionOrigin` from the pipeline state is available but never used to update this badge.

**Impact:** Misleading capability claim. Users on WebGL/WASM see "WebGPU" displayed.
**Fix:** Read `executionOrigin` from pipeline state and display actual rendering backend.

---

### M-2. IndexedDB State Stores Full Texture as JSON Array (MEDIUM)

**File:** `apps/web/src/hooks/useAvatarPipeline.ts`, lines 744-767

The `saveAvatarState` function converts the entire texture `Uint8Array` to a JSON array via `Array.from(texture)`:

```typescript
texture: Array.from(texture),  // 512*512*4 = 1,048,576 numbers as JSON
```

For a 512x512 texture, this creates a 1M-element JSON array (~6MB of JSON text). For ultra mode (2048x2048), this is 16M elements (~100MB of JSON text). This is then `JSON.stringify`'d and stored in IndexedDB.

**Impact:** Ultra mode state persistence OOMs on mobile devices. Even standard mode has a ~6MB JSON encode/decode penalty on every save.
**Fix:** Store the Uint8Array as a raw ArrayBuffer in IndexedDB, not JSON.

---

### M-3. Main Thread Blocking During Normal Map and AO Map Generation (MEDIUM)

**File:** `apps/web/src/hooks/useAvatarPipeline.ts`, lines 180-237

`generateNormalMap` and `generateAOMap` both iterate over all faces x all bounding-box pixels on the main thread. For ultra mode (2048x2048), the nested loop at line 197 iterates ~10K faces x variable bounding boxes. With large triangles in UV space, this can block the main thread for 200-500ms.

Neither function yields to the event loop or runs in a Web Worker.

**Impact:** UI jank/freeze during avatar generation, especially on mobile in ultra mode.
**Fix:** Move to a Web Worker or add `requestAnimationFrame` chunking.

---

### M-4. No Rate Limiting on Any API Route (MEDIUM)

**Files:** All routes in `apps/web/src/app/api/avatar/`

None of the API routes implement rate limiting. The QA route (already unauthenticated -- see C-2) can be spammed to burn Mistral API credits. The restyle and fallback routes proxy to HuggingFace Spaces, which have their own queue limits but no protection against a single user monopolizing the queue.

**Impact:** Cost abuse (Mistral API), denial of service (HF Space queue saturation).
**Fix:** Add rate limiting middleware. At minimum, rate limit the Mistral-calling QA route.

---

### M-5. Morph Target Geometry is Epsilon (Fake) (MEDIUM)

**File:** `apps/web/src/app/page.tsx`, lines 85-98

The exported GLB contains morph targets for jawOpen, eyeBlinkLeft, eyeBlinkRight with **epsilon displacements** (`deltas[1] = 1e-6`). These are not real morph deltas -- they exist only so GLTFExporter preserves the targets.

The comment says "Real morph deltas would come from FLAME" but they never do. Downstream tools that try to play these morphs will see zero visible movement.

**Impact:** Exported avatars claim morphTargetGeometryIncluded: true but the geometry is fake. This misleads SDK consumers.
**Fix:** Either compute real morph deltas from FLAME expression blendshapes, or set `morphTargetGeometryIncluded: false` and document that only metadata weights are included.

---

### M-6. `Int16Array` Face Indices Can Go Negative (MEDIUM)

**File:** `apps/web/src/hooks/useAvatarPipeline.ts`, lines 352-354

```typescript
const facesRaw = new Int16Array(fBuf); // 9976x3
const faces = new Uint32Array(facesRaw.length);
for (let i = 0; i < facesRaw.length; i++) {
  faces[i] = facesRaw[i];  // Int16 -> Uint32: negative becomes huge positive
}
```

If any FLAME face index stored as Int16 is negative (data corruption or format issue), the conversion to Uint32 wraps it to a very large positive number (e.g., -1 becomes 4294967295). This causes out-of-bounds vertex access in all subsequent loops, reading garbage memory or NaN.

**Impact:** Corrupted FLAME data produces garbage mesh with no error.
**Fix:** Validate that all face indices are >= 0 and < NUM_VERTS after conversion.

---

### M-7. Session URL Uses HTTP on Dev (MEDIUM)

**File:** `apps/web/src/app/api/avatar/session/route.ts`, line 85

```typescript
const baseUrl = process.env.VERCEL_URL ?? "https://avatar.vercel.app";
```

`VERCEL_URL` does not include the protocol. On Vercel, it returns something like `my-app-xxx.vercel.app` without `https://`. The resulting session URL would be `my-app-xxx.vercel.app/embed/...` which is not a valid URL.

**Impact:** Session URLs are broken on Vercel deployments.
**Fix:** Prepend `https://` to `VERCEL_URL`.

---

## LOW Findings

### L-1. dangerouslySetInnerHTML for Service Worker Registration (LOW)

**File:** `apps/web/src/app/layout.tsx`, line 67

The script block uses `dangerouslySetInnerHTML` with a hardcoded string literal. While the content is safe (no user input), this pattern is flagged by security scanners. The localStorage read (`morphaze-locale`) is also in this block.

**Impact:** Security scanner noise. No actual vulnerability since the string is compile-time constant.
**Fix:** Consider using a `<Script>` component from Next.js or an external script file.

---

### L-2. Unused `reject` Parameter in IndexedDB Helpers (LOW)

**File:** `apps/web/src/hooks/useAvatarPipeline.ts`, lines 137, 159

The `idbGet` and `idbPut` functions accept `reject` in their Promise constructors but never call it -- all error paths call `resolve(null)` or `resolve()`. This is defensive but hides legitimate errors.

**Impact:** IndexedDB errors are silently swallowed. Debugging cache issues is difficult.

---

### L-3. FAQ Claims "slightly longer processing times" for WebGL Fallback (LOW)

**File:** `apps/web/src/app/page.tsx`, line 1322

The FAQ states: "On browsers without WebGPU, the pipeline automatically falls back to WebGL 2.0 with slightly longer processing times."

In reality, the ONNX Runtime falls back to WASM (CPU), not WebGL 2.0. WASM inference is ~10-20x slower than WebGPU -- not "slightly longer." The fallback chain is WebGPU -> WebGL -> WASM, and WebGL may not support ONNX EP either.

**Impact:** User expectation mismatch. "Slightly longer" is misleading when the real slowdown is 10-20x.
**Fix:** Update FAQ to be honest about performance impact on fallback browsers.

---

### L-4. Ground Shadow Mesh in Viewport Not Disposed (LOW)

**File:** `apps/web/src/components/AvatarViewport.tsx`, lines 278-281

The ground contact shadow `<mesh>` with `<circleGeometry>` and `<meshStandardMaterial>` is created declaratively in R3F but is separate from the `FLAMEMesh` component's disposal logic. R3F handles this on unmount, but if the `Canvas` is forcibly removed (e.g., error boundary), these resources leak.

**Impact:** Minor GPU memory leak on error-path unmounts.

---

## Test Coverage Gaps

The following error paths have **no test coverage** (checked `tests/` directory):

1. No test for ONNX inference failure fallback path
2. No test for NaN propagation through FLAME math
3. No test for degenerate face alignment (zero eye distance)
4. No test for texture projection with bad camera params
5. No test for mass-assignment on PUT /api/avatar/state
6. No test for unauthenticated access to QA and verify routes
7. No test for IndexedDB state restoration with corrupted data
8. No test for GPU OOM recovery

Existing smoke tests (`tests/smoke/`) cover the happy path reasonably well but do not exercise adversarial inputs.

---

## Summary Table

| ID  | Severity | Category        | Summary                                           |
|-----|----------|-----------------|---------------------------------------------------|
| C-1 | CRITICAL | Security        | Mass assignment in PUT /api/avatar/state          |
| C-2 | CRITICAL | Security        | QA route has no authentication                    |
| C-3 | CRITICAL | Product Truth   | Silent ONNX failure shows mean-face as "complete" |
| C-4 | CRITICAL | Security        | DECA model loaded without integrity hash          |
| H-1 | HIGH     | Pipeline        | No NaN/Infinity guards in FLAME math              |
| H-2 | HIGH     | Memory          | ONNX session manager never disposed               |
| H-3 | HIGH     | Product Truth   | "52 ARKit Weights" claim is false (empty Map)     |
| H-4 | HIGH     | Pipeline        | Texture projection can output all-skin-tone       |
| H-5 | HIGH     | Security        | Verify SSE endpoint has no auth                   |
| H-6 | HIGH     | Pipeline        | Face alignment produces degenerate crops           |
| M-1 | MEDIUM   | Product Truth   | "WebGPU 60fps" badge is unconditional             |
| M-2 | MEDIUM   | Performance     | Full texture stored as JSON array in IndexedDB    |
| M-3 | MEDIUM   | Performance     | Normal/AO map generation blocks main thread       |
| M-4 | MEDIUM   | Security        | No rate limiting on any API route                 |
| M-5 | MEDIUM   | Product Truth   | Morph target geometry is epsilon (fake)            |
| M-6 | MEDIUM   | Pipeline        | Int16 face indices can wrap negative to huge uint  |
| M-7 | MEDIUM   | Security        | Session URL protocol missing on Vercel            |
| L-1 | LOW      | Security        | dangerouslySetInnerHTML for SW registration       |
| L-2 | LOW      | Code Quality    | Unused reject in IndexedDB promise helpers         |
| L-3 | LOW      | Product Truth   | FAQ understates WebGL/WASM fallback slowdown      |
| L-4 | LOW      | Memory          | Ground shadow mesh not in disposal scope           |

**Totals:** 4 CRITICAL, 6 HIGH, 7 MEDIUM, 4 LOW

---

## Recommended Fix Priority

1. **Immediate (block deploy):** C-1, C-2, C-3, H-5
2. **Before GA:** C-4, H-1, H-3, H-6, M-4
3. **Next sprint:** H-2, H-4, M-1, M-2, M-3, M-5, M-6, M-7
4. **Backlog:** L-1, L-2, L-3, L-4
