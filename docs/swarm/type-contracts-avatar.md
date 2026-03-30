# Type Contract Audit: packages/ml-core

**Agent:** TYPE CONTRACT ENFORCER
**Skill:** SKL-FE-003 (TypeScript systems design)
**Date:** 2026-03-30
**Status:** 6 typecheck errors identified, 0 false positives

---

## Error 1: Cross-package import resolves outside monorepo package boundary

- **File:** `packages/ml-core/src/identity/dreamid-verifier.ts`, line 44
- **Error:** `TS2307: Cannot find module '../../flame/src/flame-model' or its corresponding type declarations.`
- **Root cause:** The import `import type { FLAMEParams, FLAMEMesh } from "../../flame/src/flame-model"` uses a filesystem-relative path that escapes `packages/ml-core/` and reaches into `packages/flame/src/`. In a monorepo with `moduleResolution: "bundler"`, TypeScript does not resolve cross-package imports via relative paths. The tsconfig has no `paths` alias and no project references for the flame package.
- **Recommended fix:** Replace with a package import (`import type { FLAMEParams, FLAMEMesh } from "@prodya/flame"`) and add `@prodya/flame` as a workspace dependency in ml-core's package.json, or add a tsconfig `paths` entry.
- **Impact if not fixed:** Every file that transitively imports from dreamid-verifier.ts (including tiered-verification.ts and the server build) will fail typecheck. The `FLAMEParams` and `FLAMEMesh` types are used only as type imports here, so runtime is unaffected, but CI typecheck blocks the build.

---

## Error 2: Import of non-existent export `ReStyleOutput`

- **File:** `packages/ml-core/src/identity/tiered-verification.ts`, line 52
- **Error:** `TS2305: Module '"../preprocessing/restyle-adapter"' has no exported member 'ReStyleOutput'.`
- **Root cause:** The file imports `ReStyleOutput` but restyle-adapter.ts only exports `ReStyleResult` (line 79) and `ReStyleConfig` (line 66). The name `ReStyleOutput` does not exist anywhere in the codebase. This is a naming mismatch -- the author likely intended `ReStyleResult`.
- **Recommended fix:** Change the import to `import type { ReStyleAdapter, ReStyleResult } from "../preprocessing/restyle-adapter"` and update all usages of `ReStyleOutput` in this file (lines 87, 179, 279) to `ReStyleResult`.
- **Impact if not fixed:** tiered-verification.ts cannot compile. The `TieredVerificationResult.restyleOutput` field type is unresolved, which cascades to any consumer of `TieredVerificationResult`.

---

## Error 3: Call to non-existent method `.preprocess()` on ReStyleAdapter

- **File:** `packages/ml-core/src/identity/tiered-verification.ts`, line 251
- **Error:** `TS2339: Property 'preprocess' does not exist on type 'ReStyleAdapter'.`
- **Root cause:** The code calls `this.config.restyleAdapter.preprocess(selfieBlob)` but the `ReStyleAdapter` class exposes `.encode()` (line 154 of restyle-adapter.ts), not `.preprocess()`. The method name mismatch suggests the adapter API was renamed from `preprocess` to `encode` without updating this caller.
- **Recommended fix:** Change `this.config.restyleAdapter.preprocess(selfieBlob)` to `this.config.restyleAdapter.encode(selfieBlob)`.
- **Impact if not fixed:** Server-tier escalation (the final identity recovery path) cannot be invoked. This is a real logic break, not just a type declaration issue -- the method does not exist at runtime either, so calling it would throw a TypeError.

---

## Error 4: `Uint8Array` not assignable to `BlobPart` in TypeScript 5.7+

- **File:** `packages/ml-core/src/preprocessing/restyle-adapter.ts`, lines 219 and 236
- **Error:** `TS2345: Argument of type 'Uint8Array' is not assignable to parameter of type 'BlobPart'.`
- **Root cause:** TypeScript 5.7 (the version in package.json: `^5.7.0`) changed `Uint8Array` to be generic (`Uint8Array<ArrayBufferLike>`). The `Blob` constructor's `BlobPart` type expects `Uint8Array<ArrayBuffer>` specifically, but the `Uint8Array` returned by `base64ToBytes()` is typed as `Uint8Array<ArrayBuffer>` implicitly via `new Uint8Array(length)`. However, if the tsconfig `lib` does not include the updated DOM types or if `@webgpu/types` pulls in conflicting lib definitions, the narrowed generic does not match. This is a known TypeScript 5.7 breaking change affecting `new Blob([uint8array])`.
- **Recommended fix:** Either (a) cast via `new Blob([bytes as BlobPart])`, (b) wrap as `new Blob([bytes.buffer])`, or (c) annotate `base64ToBytes` return type explicitly as `Uint8Array<ArrayBuffer>`.
- **Impact if not fixed:** Both `new Blob([cleanedImageBytes])` (line 219) and `new Blob([bytes])` (line 236) fail typecheck. This blocks the entire restyle-adapter module, which in turn blocks server-tier identity verification.

---

## Error 5: Object literal includes property `degradationReason` not in `DeviceCapability`

- **File:** `packages/ml-core/src/runtime/fallback-strategy.ts`, line 153
- **Error:** `TS2353: Object literal may only specify known properties, and 'degradationReason' does not exist in type 'DeviceCapability'.`
- **Root cause:** The `detect()` method returns an object literal with `degradationReason` (line 153), but the `DeviceCapability` interface (lines 13-32) has no such property. The property is computed locally (line 124) and used in the `CustomEvent` dispatch (line 137), but was also included in the return value without being declared in the interface.
- **Recommended fix:** Add `degradationReason: string | null` to the `DeviceCapability` interface definition.
- **Impact if not fixed:** `FallbackStrategy.detect()` fails typecheck. Any code importing `FallbackStrategy` or `DeviceCapability` from the runtime module will cascade-fail. Downstream, the server build imports device capability detection for SSR-safe tier selection.

---

## Error 6: Return type of `detect()` incompatible due to Error 5 (cascading)

- **File:** `packages/ml-core/src/runtime/fallback-strategy.ts`, line 69
- **Error:** `TS2322: Type '{ hasWebGPU: boolean; hasWebGL2: boolean; estimatedGPUMemoryMB: number; cpuCores: number; deviceMemoryGB: number; isMobile: boolean; tier: 1 | 2 | 3; onnxEP: "webgpu" | "webgl" | "wasm"; canRunML: boolean; degradationReason: string | null; }' is not assignable to type 'DeviceCapability'.`
- **Root cause:** This is the same root cause as Error 5 -- the returned object has an extra `degradationReason` property. TypeScript's excess property checking on object literals catches this. This is a single fix (add the property to the interface) that resolves both Error 5 and Error 6.
- **Recommended fix:** Same as Error 5 -- add `degradationReason: string | null` to `DeviceCapability`.
- **Impact if not fixed:** Same cascade as Error 5.

---

## Summary Table

| # | File | Line | Category | Fix Complexity |
|---|------|------|----------|----------------|
| 1 | dreamid-verifier.ts | 44 | Cross-package import path | Medium (needs package.json + tsconfig change) |
| 2 | tiered-verification.ts | 52 | Wrong export name | Trivial rename |
| 3 | tiered-verification.ts | 251 | Wrong method name | Trivial rename |
| 4 | restyle-adapter.ts | 219, 236 | TS 5.7 Uint8Array/BlobPart | Trivial cast or annotation |
| 5 | fallback-strategy.ts | 153 | Missing interface property | Trivial addition |
| 6 | fallback-strategy.ts | 69 | Cascade of #5 | Resolved by #5 |

## Cascade Analysis

The 6 errors originate from 4 independent root causes:

1. **Cross-package boundary** (Error 1) -- blocks dreamid-verifier.ts
2. **ReStyle naming mismatch** (Errors 2 + 3) -- blocks tiered-verification.ts and server-tier escalation
3. **TS 5.7 BlobPart change** (Error 4) -- blocks restyle-adapter.ts
4. **Missing interface property** (Errors 5 + 6) -- blocks fallback-strategy.ts

Because the server build imports from ml-core's barrel export, any single unresolved error prevents the entire `@prodya/ml-core` package from compiling, which then breaks the server build via its dependency on the package.
