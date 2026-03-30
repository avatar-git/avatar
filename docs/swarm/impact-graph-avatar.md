# Dependency Impact Graph -- Morphaze Avatar Monorepo

> Generated: 2026-03-30
> Scope: All workspace packages in `packages/` and `apps/`

---

## 0. Per-Package Blast Radius

### Package: @morphaze/flame

Imported by: @morphaze/avatar (workspace:*), @morphaze/workers (workspace:*), apps/web (workspace:*), @morphaze/render (undeclared relative), @morphaze/ml-core (undeclared relative)
Entry points: `src/index.ts` -> flame-model.ts (FLAMEModel, FLAMEParams, FLAMEMesh), flame-loader.ts, flame-ops.ts (lbs, batchMatMul, rodrigues), flame-blendshape.ts (mapToARKit52, mapToVisemes15)
Blast radius: **HIGH** -- 5 packages depend on it; flame-model.ts alone is imported by 7+ consumers across 5 packages

### Package: @morphaze/ml-shared-types

Imported by: @morphaze/ml-browser (type re-export)
Entry points: `src/index.ts` -> FlameParams, DecaOutput, IdentityEmbedding, MicaShape, ReconstructionMetrics, IdentityPackage, BrowserTier, BrowserCapabilities
Blast radius: **MEDIUM** -- only 1 direct consumer (ml-browser), but types define canonical shapes used across the system; duplicate definitions exist in flame and apps/web

### Package: @morphaze/ml-core

Imported by: @morphaze/avatar (workspace:*), @morphaze/workers (workspace:*), apps/web (workspace:* + source import)
Entry points: `src/index.ts` -> ONNXSessionManager, WebGPUSession, FallbackStrategy, DECACoarseEncoder, DECADetailDecoder, decomposeParams, FaceLandmarkDetector
Blast radius: **HIGH** -- 3 packages + 12 internal consumers; onnx-loader.ts (ONNXSessionManager) is the single most-imported file in the repo

### Package: @morphaze/render

Imported by: apps/web (workspace:*), @morphaze/avatar-sdk (undeclared deep-path import)
Entry points: `src/index.ts` -> AvatarRenderer, skin/hair/eyes materials, PulseEffects, PulseMapper, PulseIdleDriver, PulseGlowEffect, PulseState, PulseConsentPayload
Blast radius: **HIGH** -- apps/web depends on it for all 3D rendering; SDK imports PulseConsentPayload via deep path bypass

### Package: @morphaze/avatar

Imported by: apps/web (workspace:*), @morphaze/workers (undeclared relative from texture.worker.ts)
Entry points: `src/index.ts` -> AvatarPipeline, TextureProjector, HeadBodyStitcher, AvatarExporter, RigMapper, loadManifest
Blast radius: **HIGH** -- core pipeline orchestrator; breaking pipeline.ts or mesh.ts impacts all avatar generation

### Package: @morphaze/avatar-sdk

Imported by: @morphaze/avatar-editor-web (workspace:*), create-morphaze-app (npm dep), apps/web (marketing page references only)
Entry points: `src/index.ts` -> AvatarClient, AvatarEditor, MockAvatarClient, AvatarBatchClient, ModelStore, registerAvatarServiceWorker
Blast radius: **MEDIUM** -- public API surface; editor-web is the main workspace consumer; external consumers via npm

### Package: @morphaze/avatar-server

Imported by: @morphaze/ml-server (undeclared relative path re-exports)
Entry points: `src/index.ts` -> captureRouter, reconstructRouter, healthRouter, metahumanRouter, jobRouter, ServerModelRegistry, uploadUrlsRouter, streamRouter, warmupRouter, cacheRouter
Blast radius: **HIGH** -- all server-side reconstruction flows; ml-server is a thin facade over its internals

### Package: @morphaze/ml-server

Imported by: (none directly -- facade package)
Entry points: `src/index.ts` -> re-exports from @morphaze/avatar-server internals (getSession, runInference, fuseIdentity, generateDetail, assemblePackage)
Blast radius: **LOW** -- thin re-export facade with no direct consumers in workspace

### Package: @morphaze/ml-browser

Imported by: (none declared in workspace)
Entry points: `src/index.ts` -> detectBrowserTier, getLoadPlan, scoreFrame, assertBrowserSafe, assertCommercialSafe
Blast radius: **LOW** -- no workspace consumers currently; provides runtime guards for browser ML models

### Package: @morphaze/workers

Imported by: (none declared -- loaded via `new Worker()`)
Entry points: `src/index.ts` (types only), `src/ml.worker.ts`, `src/mesh.worker.ts`, `src/texture.worker.ts`
Blast radius: **LOW** -- workers run in separate threads; type-only exports from index.ts

### Package: @morphaze/avatar-embed

Imported by: (none)
Entry points: standalone Vite app
Blast radius: **LOW** -- self-contained iframe widget

### Package: @morphaze/avatar-editor-web

Imported by: (none -- standalone app)
Entry points: standalone Vite app; depends on @morphaze/avatar-sdk
Blast radius: **LOW** -- leaf consumer

### Package: @morphaze/dashboard

Imported by: (none -- standalone app)
Entry points: standalone Vite app
Blast radius: **LOW** -- leaf consumer; no workspace deps

### Package: create-morphaze-app

Imported by: (none -- CLI tool)
Entry points: `bin/cli.js`
Blast radius: **LOW** -- scaffolding tool

### Package: com.morphaze.avatar-sdk (Unity)

Imported by: (none -- non-TS package)
Entry points: Unity package (C#)
Blast radius: **LOW** -- completely isolated

### Package: @morphaze/avatar-web (apps/web)

Imported by: (none -- top-level app)
Entry points: Next.js app; depends on @morphaze/avatar, @morphaze/flame, @morphaze/ml-core, @morphaze/render
Blast radius: **LOW** -- leaf consumer (top of dependency tree)

---

## 1. Package Dependency Graph

### 1.1 Workspace Package Inventory

| Package | npm name | Runtime | Workspace deps |
|---------|----------|---------|----------------|
| `packages/flame` | `@morphaze/flame` | Shared (pure math) | *none* |
| `packages/ml-shared-types` | `@morphaze/ml-shared-types` | Shared (types only) | *none* |
| `packages/ml-core` | `@morphaze/ml-core` | Browser | *none* |
| `packages/ml-browser` | `@morphaze/ml-browser` | Browser | `@morphaze/ml-shared-types` |
| `packages/ml-server` | `@morphaze/ml-server` | Server | `@morphaze/server` (via relative path) |
| `packages/render` | `@morphaze/render` | Browser | *none* (but uses `@morphaze/flame` via relative path) |
| `packages/avatar` | `@morphaze/avatar` | Browser | `@morphaze/flame`, `@morphaze/ml-core` |
| `packages/sdk` | `@morphaze/avatar-sdk` | Browser | *none declared* (uses `@morphaze/render` via deep path) |
| `packages/workers` | `@morphaze/workers` | Browser (Web Worker) | `@morphaze/flame`, `@morphaze/ml-core` |
| `packages/server` | `@morphaze/avatar-server` | Server | *none declared* |
| `packages/embed` | `@morphaze/avatar-embed` | Browser | *none declared* |
| `packages/editor-web` | `@morphaze/avatar-editor-web` | Browser | `@morphaze/avatar-sdk` |
| `packages/dashboard` | `@morphaze/dashboard` | Browser | *none declared* |
| `packages/create-prodya-app` | `create-morphaze-app` | CLI tool | *none* |
| `packages/sdk-unity` | `com.morphaze.avatar-sdk` | Unity (non-TS) | *none* |
| `packages/sdk-ios` | -- | iOS (no package.json) | -- |
| `packages/sdk-android` | -- | Android (no package.json) | -- |
| `apps/web` | `@morphaze/avatar-web` | Browser + Server (Next.js) | `@morphaze/avatar`, `@morphaze/flame`, `@morphaze/ml-core`, `@morphaze/render` |

### 1.2 Dependency Graph (Mermaid)

```mermaid
graph TD
    subgraph "Leaf Packages (no workspace deps)"
        FLAME["@morphaze/flame<br/>FLAME 3DMM math"]
        ML_TYPES["@morphaze/ml-shared-types<br/>Type definitions only"]
        ML_CORE["@morphaze/ml-core<br/>ONNX Runtime Web"]
        SERVER["@morphaze/avatar-server<br/>Express + ONNX Node"]
        RENDER["@morphaze/render<br/>Three.js rendering"]
    end

    subgraph "Mid-level Packages"
        AVATAR["@morphaze/avatar<br/>Pipeline orchestrator"]
        ML_BROWSER["@morphaze/ml-browser<br/>Browser ML guard"]
        ML_SERVER["@morphaze/ml-server<br/>Server ML facade"]
        WORKERS["@morphaze/workers<br/>Web Worker types"]
        SDK["@morphaze/avatar-sdk<br/>Client SDK"]
    end

    subgraph "App-level"
        WEB["apps/web<br/>Next.js app"]
        EMBED["@morphaze/avatar-embed<br/>Iframe widget"]
        EDITOR["@morphaze/avatar-editor-web<br/>3D editor"]
        DASHBOARD["@morphaze/dashboard<br/>Dev portal"]
    end

    %% Declared workspace:* dependencies
    AVATAR -->|workspace:*| FLAME
    AVATAR -->|workspace:*| ML_CORE
    ML_BROWSER -.->|type import| ML_TYPES
    WORKERS -->|workspace:*| FLAME
    WORKERS -->|workspace:*| ML_CORE
    EDITOR -->|workspace:*| SDK
    WEB -->|workspace:*| AVATAR
    WEB -->|workspace:*| FLAME
    WEB -->|workspace:*| ML_CORE
    WEB -->|workspace:*| RENDER

    %% Undeclared cross-package imports (via relative paths)
    ML_SERVER -.->|"relative ../../server"| SERVER
    RENDER -.->|"relative ../flame"| FLAME
    ML_CORE -.->|"relative ../flame"| FLAME
    WORKERS -.->|"relative ../avatar"| AVATAR
    SDK -.->|"deep path @morphaze/render/src/..."| RENDER
```

### 1.3 Key Observations

- **Declared vs actual dependencies diverge.** Several packages import from siblings via relative paths (`../../server/src/...`) without declaring `workspace:*` dependencies. This means pnpm cannot enforce correct install order, and IDE resolution may break for contributors.
- **`@morphaze/ml-server` is a thin facade** that re-exports directly from `@morphaze/server` internals via relative paths. It does not declare `@morphaze/avatar-server` as a dependency.
- **`@morphaze/render` has an undeclared dependency on `@morphaze/flame`** via `../../../packages/flame/src/flame-model` in `gaussian-avatar.ts`.
- **`@morphaze/ml-core` has an undeclared dependency on `@morphaze/flame`** via `../../flame/src/flame-model` in `dreamid-verifier.ts`.

---

## 2. High-Impact Files (Top 20)

Ranked by number of direct importers across the codebase. Files imported by many other files represent the highest change-risk surface.

| Rank | File | Importers | Importing Packages | Risk |
|------|------|-----------|-------------------|------|
| 1 | `packages/ml-core/src/runtime/onnx-loader.ts` | ~12 | ml-core (8 internal), workers, server index re-export | **HIGH** |
| 2 | `packages/server/src/inference/onnx-server.ts` | ~8 | server (api/reconstruct, api/warmup, pipeline/identity-fusion, pipeline/detail-refine, pipeline/likeness-evaluator), ml-server facade | **HIGH** |
| 3 | `packages/render/src/pulse-state.ts` | ~8 | render (pulse-effects, pulse-mapper, pulse-idle, pulse-sources/mock, pulse-sources/index), sdk (pulse-activator), render/index re-export | **HIGH** |
| 4 | `packages/flame/src/flame-model.ts` | ~7 | flame (index, loader), avatar (pipeline), render (gaussian-avatar), ml-core (dreamid-verifier), workers (mesh.worker) | **HIGH** |
| 5 | `packages/flame/src/flame-ops.ts` | ~3 | flame (index, flame-model), re-exported to avatar, workers | **HIGH** |
| 6 | `packages/server/src/api/stream.ts` | ~6 | server (reconstruct, deep-stack, batch, from-embeddings, chat-generate), server/index | **HIGH** |
| 7 | `packages/server/src/lib/job-store.ts` | ~5 | server (generate, deep-stack, from-embeddings, unreal-worker), server/index | **HIGH** |
| 8 | `packages/server/src/middleware/auth.ts` | ~5 | server (upload-urls, batch, keys, websocket, quota, rate-limit) | **HIGH** |
| 9 | `packages/server/src/lib/metrics.ts` | ~4 | server (health, reconstruct, unreal-worker), server/index | MEDIUM |
| 10 | `packages/server/src/pipeline/identity-fusion.ts` | ~4 | server (reconstruct, chat-generate), ml-server facade, server/index | **HIGH** |
| 11 | `packages/server/src/types.ts` | ~4 | server (capture, metahuman, reconstruct, package-assembly), server/index | **HIGH** |
| 12 | `packages/server/src/lib/event-context.ts` | ~4 | server (websocket, context middleware, analytics), server/index | MEDIUM |
| 13 | `packages/server/src/lib/health.ts` | ~3 | server (health API, index, initializeServer) | MEDIUM |
| 14 | `packages/render/src/idle-animation.ts` | ~4 | render (pulse-effects, pulse-idle, personality-engine, audio-life-bridge) | MEDIUM |
| 15 | `packages/sdk/src/types.ts` | ~4 | sdk (client, mock-client, batch-client, index) | MEDIUM |
| 16 | `packages/sdk/src/client.ts` | ~3 | sdk (batch-client, video-utils, index) | MEDIUM |
| 17 | `packages/ml-core/src/deca/param-decomposer.ts` | ~2 | ml-core (coarse-encoder, index) | MEDIUM |
| 18 | `packages/server/src/mistral/review-bundle.ts` | ~3 | server (reconstruct, unreal-worker, dual-review, orchestrator) | MEDIUM |
| 19 | `packages/server/src/lib/prisma.ts` | ~3 | server (health, reconstruction-store, and likely others) | **HIGH** |
| 20 | `packages/ml-shared-types/src/index.ts` | ~3 | ml-browser (3 import statements) | MEDIUM |

### Blast Radius Summary

The single highest-impact file is **`packages/ml-core/src/runtime/onnx-loader.ts`** (`ONNXSessionManager`). It is imported by every ML adapter in ml-core (DECA, MICA, SMIRK, EMOCA, SPECTRE, VOCA, face-parser, face-restorer, SPARK, TEMPEH, metrical-tracker) plus the workers package. Any breaking change to `ONNXSessionManager` or its `EPSelectionEvent`/`EPSelectionCallback` types will cascade across nearly the entire ML stack.

The second critical node is **`packages/server/src/inference/onnx-server.ts`** which is the server-side equivalent -- used by reconstruction, warmup, detail-refine, likeness-evaluator, and re-exported through ml-server.

---

## 3. Cross-Package Type Boundaries

### 3.1 Types Exported and Consumed Across Packages

| Source Package | Exported Type(s) | Consumer Package(s) | Import Mechanism |
|---------------|-------------------|---------------------|------------------|
| `@morphaze/flame` | `FLAMEParams`, `FLAMEMesh`, `FLAMEModelData` | avatar, render, ml-core, workers | Mixed: `@morphaze/flame` (declared) and `../../flame/src/flame-model` (relative) |
| `@morphaze/ml-shared-types` | `BrowserTier`, `BrowserCapabilities`, `FlameParams`, `DecaOutput`, `IdentityEmbedding`, `MicaShape`, `ReconstructionMetrics`, `IdentityPackage` | ml-browser | Proper: `@morphaze/ml-shared-types` |
| `@morphaze/ml-core` | `FaceLandmark`, `FaceDetectionResult`, `ONNXSessionManager`, `EPSelectionEvent`, `EPSelectionCallback`, `ExecutionOrigin`, `DECACoarseOutput`, `FLAMEParamsRaw` | avatar, workers, apps/web | Proper: `@morphaze/ml-core` |
| `@morphaze/render` | `PulseConsentPayload`, `PulseState`, `PulseSourceType`, `PulsePreset` | sdk | **Violation**: deep path `@morphaze/render/src/pulse-state` |
| `@morphaze/server` (internal) | `ModelConfig`, `InferenceResult`, `TensorSpec`, `FusionInput`, `FusionResult`, `FusionImage` | ml-server | **Violation**: relative `../../server/src/...` paths |
| `@morphaze/server` | `CaptureSession`, `ReconstructionJob`, `MetaHumanPackage`, `IdentityResult`, `EventContext`, `GeoInfo`, `LiveSessionState`, `LiveTrackingFrame`, `ExecutionOrigin` | tests (direct relative) | Relative imports from test files |

### 3.2 Type Issues and Implicit `any` Risks

1. **Duplicate `FLAMEParams` definition.**
   - `packages/flame/src/flame-model.ts` exports `FLAMEParams` (the canonical definition).
   - `packages/ml-shared-types/src/index.ts` exports `FlameParams` (note: different casing, different shape -- uses `Float32Array` fields but different member set).
   - `apps/web/src/hooks/useAvatarPipeline.ts` defines its OWN `FLAMEParams` interface locally (lines 18-24) rather than importing from `@morphaze/flame`.
   - **Risk**: Three competing definitions of what FLAME parameters look like. If one changes, the others silently diverge.

2. **Duplicate `ReconstructionMetrics` definition.**
   - Defined in `@morphaze/ml-shared-types` (lines 50-59).
   - Also typed as part of `FusionResult` in `packages/server/src/pipeline/identity-fusion.ts`.
   - No shared import between them -- the server likely has its own version.

3. **Duplicate `ExecutionOrigin` type.**
   - Defined in `packages/ml-core/src/runtime/onnx-loader.ts` (browser-side).
   - Also defined in `packages/server/src/lib/event-context.ts` (server-side).
   - Both are string literal union types. If they fall out of sync, analytics pipelines may silently drop unrecognized values.

4. **Deep path import bypasses package boundary.**
   - `packages/sdk/src/pulse-activator.ts` imports `PulseConsentPayload` via `@morphaze/render/src/pulse-state`. This bypasses the `@morphaze/render` barrel export (which DOES export `PulseConsentPayload` from its `index.ts`). If render reorganizes its internals, this import breaks while proper consumers remain fine.

5. **Relative cross-package imports create invisible coupling.**
   - `packages/render/src/gaussian-avatar.ts` imports from `../../../packages/flame/src/flame-model` -- a path that only works from the monorepo root and would fail in any isolated build or publish scenario.
   - `packages/ml-core/src/identity/dreamid-verifier.ts` imports from `../../flame/src/flame-model` -- same issue.
   - `packages/workers/src/texture.worker.ts` imports from `../../avatar/src/texture/uv-inpainter` -- undeclared dependency.

6. **No runtime type checking at package boundaries.**
   There are no Zod schemas, io-ts codecs, or runtime validators at the boundary between browser and server packages. Type safety exists only at compile time. If the server changes the shape of `FusionResult` or `IdentityPackage`, the browser code using these types will silently accept stale data at runtime.

---

## 4. Browser/Server Separation Map

### 4.1 Classification

```
BROWSER-ONLY                 SHARED                    SERVER-ONLY
-----------                  ------                    -----------
@morphaze/ml-core            @morphaze/flame           @morphaze/avatar-server
@morphaze/ml-browser         @morphaze/ml-shared-types @morphaze/ml-server
@morphaze/render             @morphaze/avatar-sdk
@morphaze/avatar
@morphaze/workers
@morphaze/avatar-embed
@morphaze/avatar-editor-web
@morphaze/dashboard

HYBRID (Next.js SSR + CSR)
-----
apps/web (Next.js)
```

### 4.2 Boundary Enforcement

| Boundary | Enforcement | Status |
|----------|-------------|--------|
| ml-browser cannot load server models | **Runtime guard** (`assertBrowserSafe()`) in ml-browser | Enforced at runtime |
| ml-browser non-commercial model guard | **Runtime guard** (`assertCommercialSafe()`) in ml-browser | Enforced at runtime |
| ml-server cannot be imported from browser | **Convention only** -- description says "NEVER import from browser" | NOT enforced |
| server package uses `onnxruntime-node` | **Dependency** -- importing server from browser will fail at bundle time | Enforced by bundler (would crash) |
| ml-core uses `onnxruntime-web` | **Dependency** -- cannot run in Node without polyfills | Soft enforcement |
| render uses `three` + browser APIs | **Dependency** -- DOM/WebGL required | Enforced by runtime |
| flame is pure math (no runtime deps) | **By design** -- no deps at all | Enforced structurally |
| ml-shared-types has no runtime code | **By design** -- no deps, types only | Enforced structurally |

### 4.3 Boundary Violations

1. **`@morphaze/ml-server` reaches into `@morphaze/server` internals via relative paths.** This means ml-server is NOT independently buildable -- it can only work within the monorepo layout. The package.json declares no workspace dependency on server.

2. **`apps/web` is a Next.js hybrid app.** It imports browser packages (`@morphaze/avatar`, `@morphaze/ml-core`, `@morphaze/render`) but runs them in client components (`"use client"` directives). Server-side API routes (`src/app/api/...`) do NOT import workspace server packages -- they appear self-contained with Prisma + S3 + Supabase directly.

3. **No ESLint import restrictions are configured.** There is no `eslint-plugin-import` or `@nx/enforce-module-boundaries` rule preventing browser packages from accidentally importing server packages. The separation is purely conventional.

4. **`packages/render/src/gaussian-avatar.ts`** imports from flame via a triple-dot relative path that traverses outside the package boundary, creating an implicit shared dependency that is invisible to the package manager.

### 4.4 Boundary Diagram

```
                    +-------------------------------------------+
                    |              BROWSER RUNTIME               |
                    |                                            |
                    |  +-----------+   +----------+   +-------+ |
                    |  | ml-core   |   | render   |   | flame | |
                    |  | (ONNX Web)|   | (Three)  |<--| (math)| |
                    |  +-----+-----+   +-----+----+   +---+---+ |
                    |        |               |             |     |
                    |  +-----v-----+   +-----v----+       |     |
                    |  | avatar    +-->+ workers  +-------+     |
                    |  | (pipeline)|   | (threads)|             |
                    |  +-----------+   +----------+             |
                    |                                            |
                    |  +--------+  +---------+  +-----------+   |
                    |  | embed  |  | editor  |  | dashboard |   |
                    |  | (Vite) |  | (Vite)  |  | (Vite)    |   |
                    |  +--------+  +---------+  +-----------+   |
                    +-------------------------------------------+
                                       |
                                       | HTTP / WebSocket
                                       |
                    +-------------------------------------------+
                    |              SERVER RUNTIME                |
                    |                                            |
                    |  +-----------+   +-----------+             |
                    |  | server    |   | ml-server |             |
                    |  | (Express) |<--| (facade)  |             |
                    |  | ONNX Node |   |           |             |
                    |  | Prisma    |   +-----------+             |
                    |  | S3/R2    |                              |
                    |  | Stripe   |                              |
                    |  +-----------+                             |
                    +-------------------------------------------+
                                       |
                    +-------------------------------------------+
                    |              HYBRID (Next.js)              |
                    |                                            |
                    |  apps/web                                  |
                    |  - Client: imports avatar, ml-core, render |
                    |  - Server: Prisma, S3, Supabase directly   |
                    |  - NO workspace server package import      |
                    +-------------------------------------------+

    +-------------------+       +-------------------+
    | TYPE-ONLY SHARED  |       | NON-TS PACKAGES   |
    |                   |       |                   |
    | ml-shared-types   |       | sdk-unity (C#)    |
    | (no runtime deps) |       | sdk-ios (Swift)   |
    |                   |       | sdk-android (Kt)  |
    +-------------------+       | create-prodya-app |
                                +-------------------+
```

---

## 5. Recommendations

### 5.1 Critical Fixes

1. **Declare missing workspace dependencies.** The following need `workspace:*` entries added to their `package.json`:
   - `@morphaze/ml-server` should depend on `@morphaze/avatar-server`
   - `@morphaze/render` should depend on `@morphaze/flame`
   - `@morphaze/ml-core` should depend on `@morphaze/flame`
   - `@morphaze/workers` should depend on `@morphaze/avatar`

2. **Replace relative cross-package imports with proper `@morphaze/` imports.** Files affected:
   - `packages/render/src/gaussian-avatar.ts` -- use `@morphaze/flame`
   - `packages/ml-core/src/identity/dreamid-verifier.ts` -- use `@morphaze/flame`
   - `packages/workers/src/texture.worker.ts` -- use `@morphaze/avatar`
   - `packages/ml-server/src/index.ts` -- use `@morphaze/avatar-server`
   - `packages/sdk/src/pulse-activator.ts` -- use `@morphaze/render` (barrel export)

3. **Consolidate duplicate type definitions.**
   - Unify `FLAMEParams` into a single source (`@morphaze/flame` or `@morphaze/ml-shared-types`).
   - Remove the local redefinition in `apps/web/src/hooks/useAvatarPipeline.ts`.
   - Reconcile `ExecutionOrigin` between ml-core and server (publish from ml-shared-types).

### 5.2 Boundary Hardening

4. **Add ESLint import boundary rules** (e.g., `eslint-plugin-import/no-restricted-paths` or `@nx/enforce-module-boundaries`) to prevent browser packages from importing `onnxruntime-node`, `express`, `@prisma/client`, etc.

5. **Add runtime schema validation** (Zod) at the HTTP boundary between browser and server. The SDK already uses Zod on the server side (`packages/server/src/schemas/`). Extend this to validate outbound responses match the types consumed by browser code.

### 5.3 Structural Improvements

6. **Consider merging `@morphaze/ml-server` into `@morphaze/avatar-server`.** ml-server is currently just a re-export facade that reaches into server internals via relative paths. It adds indirection without encapsulation.

7. **The `apps/web` Next.js app does not import `@morphaze/avatar-server` at all.** Its API routes are self-contained. If this is intentional (separate deployment), document it. If not, the server logic should be shared.
