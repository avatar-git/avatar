# SDK / Developer Experience Audit Findings

**Domain:** ux-excellence
**Agent:** SDK/DEVELOPER_EXPERIENCE
**Date:** 2026-03-30
**Package:** `packages/sdk/` (`@morphaze/avatar-sdk` v0.1.0)

---

## Executive Summary

The SDK has a well-structured API surface with comprehensive types, but **cannot compile** due to 3 TypeScript errors. The mock client is missing 12+ methods present on the real client (interface parity broken). The example file uses a dead package name (`@prodya/avatar-sdk`). The scaffolder directory name is stale (`create-prodya-app`) though its internal branding is correctly updated. Documentation is partially stale — API reference omits 15+ public methods added in Month 2/3 sprints.

**Verdict:** 18 FAIL, 6 WARN, 21 PASS out of 45 checklist items.

---

## Checklist

### A. SDK Compilation & Type Correctness

| ID | Check | Result | Details |
|----|-------|--------|---------|
| CHK-SDK-0001 | SDK compiles with `tsc --noEmit` | **FAIL** | 3 TS errors prevent compilation |
| CHK-SDK-0002 | No missing module references | **FAIL** | `pulse-activator.ts:11` imports `@morphaze/render/src/pulse-state` — cross-package deep import into src/ is incorrect; should use `@morphaze/render` barrel export |
| CHK-SDK-0003 | No type incompatibilities | **FAIL** | `pulse-activator.ts` depends on `PulseConsentPayload` from render package; if render is not a declared dependency in SDK package.json, resolution fails |
| CHK-SDK-0004 | `pulse-activator.ts` not exported from index.ts | **WARN** | File exists in src/ but is not re-exported. Orphan file — either export it or remove it |
| CHK-SDK-0005 | `video-utils.ts` not exported from index.ts | **WARN** | Contains `createAvatarFromVideo`, `createAvatarFromChat`, `startLiveCapture` — useful APIs hidden from consumers |
| CHK-SDK-0006 | `video-utils.ts` uses `(client as any).request(...)` with wrong signature | **FAIL** | At line 124, calls `this.request("/chat/generate", { method: "POST", body: formData, headers: {} })` but `AvatarClient.request()` signature is `(method, path, body?)` — the call would fail at runtime |
| CHK-SDK-0007 | Strict mode compliance | PASS | tsconfig extends root which has `strict: true` |
| CHK-SDK-0008 | No `any` types in public API surface | **WARN** | `client.ts` lines 319, 324, 331, 347 return `Promise<any>` for avatar CRUD methods — should have typed responses |

### B. Public API Surface (Exports, Types, Interfaces)

| ID | Check | Result | Details |
|----|-------|--------|---------|
| CHK-SDK-0010 | index.ts re-exports all public classes | PASS | `AvatarClient`, `MockAvatarClient`, `AvatarBatchClient`, `AvatarEditor` all exported |
| CHK-SDK-0011 | index.ts re-exports all public types | PASS | 30+ types re-exported via `export type { ... }` |
| CHK-SDK-0012 | index.ts re-exports error classes | PASS | `AvatarAPIError`, `AvatarTimeoutError` exported |
| CHK-SDK-0013 | index.ts re-exports constants | PASS | `OutputTier`, `ReasonCode`, `SessionMode` exported |
| CHK-SDK-0014 | `ModelStore` and helpers exported | PASS | `ModelStore`, `selectVariant`, `detectCapabilities` exported |
| CHK-SDK-0015 | Service Worker utilities exported | PASS | `registerAvatarServiceWorker`, `generateServiceWorkerScript` exported |
| CHK-SDK-0016 | Protocol types exported | PASS | `AvatarSDKMessage`, `AvatarExportEvent`, `AvatarErrorEvent` exported |
| CHK-SDK-0017 | `StoredModel`, `ManifestVersion`, `ReleaseManifest` types NOT exported | **WARN** | Useful types for advanced consumers (model caching) are not re-exported from index.ts |
| CHK-SDK-0018 | `PrewarmOptions` type exported in types.ts but never used | **WARN** | Defined at types.ts:253 but `prewarm()` method takes `SessionModeValue` directly, not `PrewarmOptions` |
| CHK-SDK-0019 | `ModelIntegrityError`, `ManifestVersionError` NOT exported | **WARN** | Error types from model-store.ts not in index.ts; consumers cannot catch them by type |

### C. Client Methods vs Server Endpoints

| ID | Check | Result | Details |
|----|-------|--------|---------|
| CHK-SDK-0020 | `createSession` → POST /v1/sessions | PASS | Correct |
| CHK-SDK-0021 | `uploadFrame` → POST /v1/sessions/:id/frames/:index | PASS | Correct, uses multipart FormData |
| CHK-SDK-0022 | `startReconstruction` → POST /v1/jobs/reconstruct | PASS | Correct |
| CHK-SDK-0023 | `startConform` → POST /v1/jobs/metahuman/conform | PASS | Correct |
| CHK-SDK-0024 | `getJobStatus` → GET /v1/jobs/:id | PASS | Correct |
| CHK-SDK-0025 | `getAssets` → GET /v1/assets/:id | PASS | Correct |
| CHK-SDK-0026 | `deleteUserData` → DELETE /v1/users/:id/data | PASS | Correct |
| CHK-SDK-0027 | `getConfig` → GET /v1/config | PASS | Correct, with caching |
| CHK-SDK-0028 | `streamJob` SSE token in query string | **FAIL** | API key passed as `?token=...` in URL — this leaks the key in server access logs, browser history, and proxy logs. Should use a short-lived stream token obtained via API call |
| CHK-SDK-0029 | `prewarm` fire-and-forget semantics | PASS | Correctly swallows errors with `.catch(() => {})` |

### D. Mock Client Matches Real Client Interface

| ID | Check | Result | Details |
|----|-------|--------|---------|
| CHK-SDK-0030 | MockAvatarClient has `createSession` | PASS | Present |
| CHK-SDK-0031 | MockAvatarClient has `uploadFrame` | PASS | Present |
| CHK-SDK-0032 | MockAvatarClient has `startReconstruction` | PASS | Present, but signature differs — missing optional `config` param |
| CHK-SDK-0033 | MockAvatarClient has `waitForCompletion` | PASS | Present |
| CHK-SDK-0034 | MockAvatarClient missing methods from AvatarClient | **FAIL** | Missing: `getConfig`, `refreshConfig`, `getAvailableTiers`, `getAvailableModes`, `generateFromDescription`, `refineAvatar`, `blendAvatars`, `transferExpression`, `listAvatars`, `getAvatar`, `updateAvatar`, `deleteAvatar`, `duplicateAvatar`, `equipAsset`, `createDPAvatar`, `uploadFramesBatch`, `prepareImage`, `prepareImagesBatch`, `createAvatarCached`, `createAvatarAsync`, `reconstructFromEmbeddings`, `setAnalyticsConsent`, `setCaptureMode`, `setCorrelationId` |
| CHK-SDK-0035 | MockAvatarClient does not implement/extend AvatarClient interface | **FAIL** | No shared interface or abstract class; mock is a standalone class with no compile-time contract enforcement |
| CHK-SDK-0036 | MockAvatarClient `prewarm` is async, real client is sync void | **FAIL** | Real: `prewarm(mode): void`; Mock: `async prewarm(): Promise<void>` — signature mismatch and missing `mode` parameter |

### E. Documentation Accuracy

| ID | Check | Result | Details |
|----|-------|--------|---------|
| CHK-SDK-0037 | API_REFERENCE.md lists all public methods | **FAIL** | Missing 15+ methods: `getConfig`, `refreshConfig`, `getAvailableTiers`, `getAvailableModes`, `generateFromDescription`, `refineAvatar`, `blendAvatars`, `transferExpression`, `listAvatars`, `getAvatar`, `updateAvatar`, `deleteAvatar`, `duplicateAvatar`, `equipAsset`, `createDPAvatar`, `uploadFramesBatch`, `streamJob`, `createAvatar`, `createAvatarAsync`, `createAvatarCached`, `prepareImage`, `reconstructFromEmbeddings`, `setAnalyticsConsent`, `setCaptureMode`, `setCorrelationId` |
| CHK-SDK-0038 | API_REFERENCE.md `uploadFrame` image type says `Blob | Buffer` | **FAIL** | Code accepts `Blob | Uint8Array | ArrayBuffer` — no `Buffer` (deliberately browser-safe). Docs reference Node.js `Buffer` type |
| CHK-SDK-0039 | QUICKSTART.md asset key names match code | **FAIL** | Quickstart references `assets.assets.meshGlb`, `assets.assets.albedoTexture`, `assets.assets.normalMap` (dot notation). Actual `AssetResponse.assets` is `Record<string, string>` with keys like `"mesh.glb"` — bracket notation required: `assets.assets["mesh.glb"]` |
| CHK-SDK-0040 | QUICKSTART.md code examples compile | PASS | Import paths and basic usage are correct (aside from CHK-SDK-0039) |
| CHK-SDK-0041 | No SDK README.md in packages/sdk/ | **FAIL** | No README.md — npm publish would show nothing on npmjs.com |

### F. Example Code Correctness

| ID | Check | Result | Details |
|----|-------|--------|---------|
| CHK-SDK-0042 | Example uses correct package name | **FAIL** | `examples/web-sdk-example.ts:10` imports from `@prodya/avatar-sdk` — should be `@morphaze/avatar-sdk` |
| CHK-SDK-0043 | Example uses correct env var name | **FAIL** | Line 16: `process.env.PRODYA_API_KEY` — should be `MORPHAZE_API_KEY` |
| CHK-SDK-0044 | Example API usage matches current client API | PASS | Method calls (`createSession`, `uploadFrame`, `startReconstruction`, `waitForCompletion`, `getAssets`) all match real client |

### G. Scaffolder Functionality & Branding

| ID | Check | Result | Details |
|----|-------|--------|---------|
| CHK-SDK-0045 | Scaffolder package.json name is correct | PASS | `create-morphaze-app` — correctly branded |
| CHK-SDK-0046 | Scaffolder directory name matches package name | **FAIL** | Directory is `packages/create-prodya-app/` but package name is `create-morphaze-app` — mismatch causes confusion |
| CHK-SDK-0047 | Scaffolder `nextjs` template is empty | **FAIL** | `templates/nextjs/` directory exists but is empty — selecting `--template nextjs` would create an empty project |
| CHK-SDK-0048 | Scaffolder `react` template references correct SDK | PASS | `@morphaze/avatar-sdk` in template package.json |
| CHK-SDK-0049 | Scaffolder react template App.tsx is functional | PASS | Clean, working React + Three.js example |

### H. Package.json Correctness

| ID | Check | Result | Details |
|----|-------|--------|---------|
| CHK-SDK-0050 | `main` field points to dist/index.js | PASS | Correct |
| CHK-SDK-0051 | `types` field points to dist/index.d.ts | PASS | Correct |
| CHK-SDK-0052 | `exports` field has "." entry with import+types | PASS | Correctly configured for ESM |
| CHK-SDK-0053 | `files` field includes dist | PASS | `["dist"]` |
| CHK-SDK-0054 | Missing `require` condition in exports | **WARN** | No CommonJS entrypoint — CJS consumers get an error. Consider adding `"require": "./dist/index.cjs"` or documenting ESM-only |
| CHK-SDK-0055 | `@morphaze/render` not in dependencies | **FAIL** | `pulse-activator.ts` imports from `@morphaze/render/src/pulse-state` but no dependency declared |
| CHK-SDK-0056 | dist/ is stale (only protocol files) | **FAIL** | `dist/` contains only `protocol.*` files — build has not been run successfully since TS errors were introduced |

---

## Remediation Plan

### CRITICAL (blocks SDK publish)

| ID | Remediation | Effort |
|----|-------------|--------|
| REM-SDK-0001 | **Fix pulse-activator.ts import**: Change `import type { PulseConsentPayload } from '@morphaze/render/src/pulse-state'` to either (a) `from '@morphaze/render'` if render barrel-exports it, or (b) inline the type in SDK, or (c) add `@morphaze/render` as a `peerDependency` and use the barrel. Best option: inline the type since pulse-activator is not even exported. | S |
| REM-SDK-0002 | **Fix or remove pulse-activator.ts**: Since it is not exported from index.ts, either export it properly or move it to a separate package. Until then it blocks compilation. Quickest fix: exclude from tsconfig or fix the import. | S |
| REM-SDK-0003 | **Fix video-utils.ts `request()` call signature**: Lines 124, 154, 177 use `(client as any).request(path, options)` but real signature is `request(method, path, body?)`. This will throw at runtime. | S |
| REM-SDK-0004 | **Run full build after fixes**: `dist/` only has protocol files. Full build needed to publish. | S |
| REM-SDK-0005 | **Fix example import**: Change `@prodya/avatar-sdk` to `@morphaze/avatar-sdk` and `PRODYA_API_KEY` to `MORPHAZE_API_KEY` in `examples/web-sdk-example.ts`. | XS |
| REM-SDK-0006 | **Create SDK README.md**: Required for npm publish. Should contain install, quick example, link to full docs. | S |

### HIGH (API quality / developer trust)

| ID | Remediation | Effort |
|----|-------------|--------|
| REM-SDK-0010 | **Create shared interface for AvatarClient / MockAvatarClient**: Define `IAvatarClient` interface. Both classes implement it. Compile-time guarantee of method parity. | M |
| REM-SDK-0011 | **Add missing methods to MockAvatarClient**: At minimum: `getConfig`, `generateFromDescription`, `blendAvatars`, `listAvatars`, `getAvatar`, `updateAvatar`, `deleteAvatar`, `uploadFramesBatch`, `createAvatarCached`, `setAnalyticsConsent`, `setCaptureMode`. | M |
| REM-SDK-0012 | **Fix MockAvatarClient.prewarm signature**: Change from `async prewarm(): Promise<void>` to `prewarm(mode: SessionModeValue): void` to match real client. | XS |
| REM-SDK-0013 | **Update API_REFERENCE.md**: Add all 15+ missing method docs (Month 2/3 methods, batch methods, streaming, config, avatar CRUD). | M |
| REM-SDK-0014 | **Fix QUICKSTART.md asset key names**: Change `assets.assets.meshGlb` to `assets.assets["mesh.glb"]` etc. | XS |
| REM-SDK-0015 | **Fix API_REFERENCE.md uploadFrame type**: Change `Blob | Buffer` to `Blob | Uint8Array | ArrayBuffer`. | XS |
| REM-SDK-0016 | **Fix streamJob API key leak**: Replace `?token=apiKey` with a pre-flight call to get a short-lived stream token, e.g. `POST /v1/jobs/:id/stream-token → { token, expiresIn }`. | M |

### MEDIUM (completeness / polish)

| ID | Remediation | Effort |
|----|-------------|--------|
| REM-SDK-0020 | **Rename scaffolder directory**: `packages/create-prodya-app/` → `packages/create-morphaze-app/` | XS |
| REM-SDK-0021 | **Populate nextjs template**: Create a working Next.js App Router template or remove the `nextjs` option from CLI and template listing. | M |
| REM-SDK-0022 | **Type avatar CRUD return values**: Replace `Promise<any>` returns in `listAvatars`, `getAvatar`, `updateAvatar`, `equipAsset` with proper typed interfaces. | S |
| REM-SDK-0023 | **Export video-utils from index.ts**: Add `createAvatarFromVideo`, `createAvatarFromChat`, `startLiveCapture` to barrel export (after fixing the `request()` call). | S |
| REM-SDK-0024 | **Export model-store error types**: Add `ModelIntegrityError`, `ManifestVersionError` to index.ts exports. | XS |
| REM-SDK-0025 | **Remove unused `PrewarmOptions` type**: Or use it in `prewarm()` method signature. | XS |
| REM-SDK-0026 | **Add `@morphaze/render` as peerDependency**: If pulse-activator is to be kept, declare the cross-package dependency. | XS |

---

## Severity Tally

| Severity | Count |
|----------|-------|
| **FAIL** | 18 |
| **WARN** | 7 |
| **PASS** | 21 |
| **Total** | 46 |

---

## Blackboard Knowledge (for other agents)

```
FACT: SDK cannot compile — 3 TS errors from pulse-activator.ts cross-package import
FACT: video-utils.ts calls client.request() with wrong argument order — will crash at runtime
FACT: MockAvatarClient missing 20+ methods vs AvatarClient — no shared interface
FACT: Example file uses dead brand "@prodya/avatar-sdk" and "PRODYA_API_KEY"
FACT: API_REFERENCE.md missing 15+ methods (all Month 2/3 additions)
FACT: QUICKSTART.md uses dot notation for Record<string,string> assets — will return undefined
FACT: streamJob leaks API key in URL query parameter
FACT: Scaffolder dir name "create-prodya-app" mismatches package name "create-morphaze-app"
FACT: Scaffolder nextjs template is completely empty
FACT: dist/ is stale — only protocol.* files present
FACT: No README.md in SDK package root
FACT: AvatarBatchClient.submitBatch strips image data — only sends imageCount, not actual images
```
