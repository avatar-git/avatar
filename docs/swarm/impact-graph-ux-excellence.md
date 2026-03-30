# Dependency Impact Graph — ux-excellence

> Generated: 2026-03-30
> Scope: Full monorepo import graph for Morphaze Avatar

---

## Package Dependency Matrix

| Package | npm name | Depends On (workspace) | Depended By (workspace) |
|---|---|---|---|
| `packages/ml-shared-types` | `@morphaze/ml-shared-types` | _(none)_ | ml-browser |
| `packages/flame` | `@morphaze/flame` | _(none)_ | avatar, workers, render (relative), ml-core (relative) |
| `packages/ml-core` | `@morphaze/ml-core` | _(none, but uses relative import to flame)_ | avatar, workers, apps/web |
| `packages/render` | `@morphaze/render` | _(none, but uses relative import to flame)_ | sdk (deep import), apps/web |
| `packages/avatar` | `@morphaze/avatar` | flame, ml-core | apps/web |
| `packages/workers` | `@morphaze/workers` | flame, ml-core, _(relative to avatar)_ | _(none — loaded via `new Worker()`)_ |
| `packages/sdk` | `@morphaze/avatar-sdk` | _(deep import to render/pulse-state)_ | editor-web, create-prodya-app |
| `packages/server` | `@morphaze/avatar-server` | _(none)_ | ml-server (relative re-exports) |
| `packages/ml-browser` | `@morphaze/ml-browser` | ml-shared-types | _(none — used at runtime)_ |
| `packages/ml-server` | `@morphaze/ml-server` | _(relative re-exports from server)_ | _(none — used at runtime)_ |
| `packages/editor-web` | `@morphaze/avatar-editor-web` | avatar-sdk | _(none — standalone app)_ |
| `packages/embed` | `@morphaze/avatar-embed` | _(none)_ | _(none — standalone widget)_ |
| `packages/dashboard` | `@morphaze/dashboard` | _(none)_ | _(none — standalone app)_ |
| `packages/create-prodya-app` | `create-morphaze-app` | _(none — templates reference avatar-sdk)_ | _(none — CLI tool)_ |
| `apps/web` | `@morphaze/avatar-web` | avatar, flame, ml-core, render | _(none — top-level app)_ |

### Dependency DAG (simplified)

```
ml-shared-types
  └─> ml-browser

flame (leaf)
  └─> avatar ─────────────> apps/web
  └─> workers                  ^
  └─> ml-core ─────────────────┘
  └─> render  ──> sdk ──> editor-web

server (standalone)
  └─> ml-server (re-exports via relative paths)
```

---

## High-Impact Files (Top 20)

Ranked by number of direct dependents (files that import from them). A change to these files has the widest blast radius.

| Rank | File | Direct Dependents | Risk if Changed |
|---:|---|---:|---|
| 1 | `packages/flame/src/flame-model.ts` | 5 | **CRITICAL** — Core FLAME types/model used by flame-loader, flame-ops re-export, avatar/pipeline, ml-core/dreamid-verifier, render/gaussian-avatar |
| 2 | `packages/ml-core/src/runtime/onnx-loader.ts` | 12 | **CRITICAL** — ONNXSessionManager imported by every ml-core adapter (deca, identity, emotion, speech, tracking, preprocessing) + workers + apps/web |
| 3 | `packages/server/src/types.ts` | 5+ | **HIGH** — CaptureSession, ReconstructionJob, MetaHumanPackage, IdentityResult used across all server API routes and pipeline modules |
| 4 | `packages/server/src/inference/onnx-server.ts` | 5 | **HIGH** — Server-side ONNX inference; consumed by identity-fusion, detail-refine, likeness-evaluator, warmup, ml-server re-exports |
| 5 | `packages/server/src/lib/job-store.ts` | 4 | **HIGH** — Job persistence used by reconstruct, from-embeddings, generate, deep-stack, unreal-worker |
| 6 | `packages/server/src/middleware/auth.ts` | 5 | **HIGH** — requireApiKey/AuthenticatedRequest used by keys, websocket, batch, from-embeddings, upload-urls |
| 7 | `apps/web/src/lib/i18n.tsx` | 7 | **HIGH** — useTranslation/useI18n consumed by page.tsx, CaptureModeTabs, SinglePhotoCapture, ThreePhotoCapture, UltraCapture360, VerificationBadge, LanguageSelector |
| 8 | `apps/web/src/hooks/useAvatarPipeline.ts` | 3 | **HIGH** — Hook + types consumed by page.tsx, AvatarReveal, ProcessingChoreography |
| 9 | `packages/flame/src/flame-ops.ts` | 2 | **MEDIUM** — lbs/batchMatMul/rodrigues used by flame-model + re-exported |
| 10 | `packages/render/src/pulse-state.ts` | 6 | **HIGH** — PulseState/PulsePreset types consumed by pulse-effects, pulse-mapper, pulse-idle, pulse-sources, mock, sdk/pulse-activator |
| 11 | `packages/render/src/idle-animation.ts` | 4 | **MEDIUM** — IdleAnimator type consumed by personality-engine, pulse-effects, pulse-idle, audio-life-bridge |
| 12 | `packages/server/src/pipeline/identity-fusion.ts` | 4 | **HIGH** — fuseIdentity used by reconstruct, chat-generate, ml-server re-exports |
| 13 | `packages/server/src/pipeline/package-assembly.ts` | 3 | **HIGH** — assemblePackage used by reconstruct, chat-generate, ml-server re-exports |
| 14 | `packages/server/src/lib/metrics.ts` | 3 | **MEDIUM** — metrics object used by health, reconstruct, unreal-worker |
| 15 | `packages/server/src/api/stream.ts` | 4 | **MEDIUM** — emitJobEvent used by reconstruct, chat-generate, deep-stack, batch |
| 16 | `packages/server/src/lib/event-context.ts` | 3 | **MEDIUM** — correlation ID + geo utils used by middleware/context, websocket, index re-export |
| 17 | `packages/sdk/src/types.ts` | 4 | **HIGH** — All SDK types consumed by client, mock-client, batch-client, index re-export |
| 18 | `packages/sdk/src/client.ts` | 3 | **HIGH** — AvatarClient class consumed by batch-client, video-utils, index re-export |
| 19 | `apps/web/src/lib/supabase/server.ts` | 4 | **HIGH** — createServerSupabaseClient used by restyle, fallback, state, asset-url API routes |
| 20 | `apps/web/src/lib/prisma.ts` | 2 | **MEDIUM** — Prisma client singleton used by session + state API routes |

---

## App Component Graph (apps/web)

### Page --> Component Imports

```
app/page.tsx (main landing page)
  ├── @/components/capture/CaptureModeTabs
  ├── @/components/capture/SinglePhotoCapture
  ├── @/components/capture/ThreePhotoCapture
  ├── @/components/capture/UltraCapture360
  ├── @/components/ui/LanguageSelector
  ├── @/components/editor/BodyProportionSliders
  ├── @/components/AvatarViewport  (lazy loaded)
  ├── @/hooks/useAvatarPipeline
  └── @/lib/i18n

app/dashboard/page.tsx
  └── (self-contained, react only)

app/embed/avatar-editor/page.tsx
  └── three.js direct (GLTFLoader, OrbitControls, GLTFExporter)

app/layout.tsx
  └── next/font, globals.css

app/not-found.tsx
  └── next/link
```

### Component --> Component Imports

```
UltraCapture360
  ├── CircularProgressRing
  └── VerificationBadge

AvatarReveal
  └── @/hooks/useAvatarPipeline (type: AvatarResult)

ProcessingChoreography
  └── @/hooks/useAvatarPipeline (type: PipelineStatus)
```

### Component --> Lib Imports

```
@/lib/i18n  <──  CaptureModeTabs, SinglePhotoCapture, ThreePhotoCapture,
                  UltraCapture360, VerificationBadge, LanguageSelector, page.tsx

@/lib/supabase/server  <──  restyle/route, fallback/route, state/route, asset-url/route
@/lib/prisma           <──  session/route, state/route
```

### Hooks --> Consumers

```
useAvatarPipeline  <──  page.tsx, AvatarReveal (type), ProcessingChoreography (type)
```

### Package Imports from apps/web

```
@morphaze/ml-core  <──  SinglePhotoCapture (FaceLandmarkDetector)
framer-motion      <──  Nearly every component (27+ files)
@react-three/fiber <──  AvatarViewport
@react-three/drei  <──  AvatarViewport
three              <──  AvatarViewport, embed/avatar-editor/page
```

---

## Cross-Package Type Contracts

### 1. `@morphaze/ml-shared-types` --> consumers

| Export | Consumed By |
|---|---|
| `BrowserTier` | ml-browser (re-exported) |
| `BrowserCapabilities` | ml-browser (re-exported) |
| `FlameParams`, `DecaOutput`, `IdentityEmbedding`, `MicaShape`, `ReconstructionMetrics`, `IdentityPackage` | Defined but no direct workspace consumer found (intended for runtime use) |

### 2. `@morphaze/avatar` --> `apps/web`

Declared in `apps/web/package.json` as `workspace:*` dependency. The hook `useAvatarPipeline` re-declares matching types locally rather than importing from the package, indicating a type-duplication pattern (not a direct import contract yet).

Exports consumed at runtime through `apps/web`:
- `AvatarPipeline`, `AvatarResult`, `PipelineConfig` (via pipeline)
- `TextureProjector` (via texture)
- `loadManifest`, `getArtifactSHA256` (via manifest-loader)

### 3. `@morphaze/flame` --> `@morphaze/avatar`

| avatar file | flame export consumed |
|---|---|
| `pipeline.ts` | `FLAMEParams`, `FLAMEMesh` (type-only) |
| `texture.ts` | `FaceLandmark` from ml-core (not flame) |

### 4. `@morphaze/flame` --> `@morphaze/workers`

| worker file | flame export consumed |
|---|---|
| `mesh.worker.ts` | `FLAMEModel`, `FLAMELoader`, `mapToARKit52`, `getProvisionalARKitMapping` |

### 5. `@morphaze/render` --> `@morphaze/sdk`

| sdk file | render export consumed |
|---|---|
| `pulse-activator.ts` | `PulseConsentPayload` (deep import: `@morphaze/render/src/pulse-state`) |

**WARNING:** This is a deep/internal import, not going through the package entry point. Breaking change risk is higher.

### 6. `@morphaze/avatar-sdk` (Public API Surface)

Exports from `packages/sdk/src/index.ts`:
- **Classes:** `AvatarEditor`, `AvatarClient`, `MockAvatarClient`, `AvatarBatchClient`, `ModelStore`
- **Functions:** `registerAvatarServiceWorker`, `generateServiceWorkerScript`, `selectVariant`, `detectCapabilities`
- **Error classes:** `AvatarAPIError`, `AvatarTimeoutError`
- **Enums:** `OutputTier`, `ReasonCode`, `SessionMode`
- **Types (38 total):** `AvatarClientConfig`, `CreateSessionOptions`, `SessionResponse`, `JobResponse`, `AssetResponse`, `SDKEvent`, `ConformResponse`, `DeleteUserDataResponse`, `WebhookPayload`, `JobStep`, `JobQA`, `JobError`, `AssetQuality`, `OutputTierValue`, `ReasonCodeValue`, `SessionModeValue`, `UploadBatchOptions`, `UploadBatchResult`, `StreamCallbacks`, `WebhookConfig`, `AsyncJobResult`, `EmbeddingFrame`, `EmbeddingsReconstructOptions`, `BatchItem`, `BatchSubmitResult`, `BatchStatus`, `CacheCheckResult`, `PlatformConfig`, `TierConfig`, `ModeConfig`, `PlanConfig`, `AvatarEditorConfig`, `AvatarSDKMessage`, `AvatarExportEvent`, `AvatarErrorEvent`

Consumed by: `packages/editor-web`, `packages/create-prodya-app/templates/`

---

## Circular Dependencies

### Found: 0 true circular import chains

No package-level cycles exist. The DAG is clean:
```
ml-shared-types -> ml-browser (leaf)
flame -> avatar -> (consumed by apps/web)
flame -> workers (leaf)
ml-core -> avatar -> (consumed by apps/web)
ml-core -> workers (leaf)
render -> sdk -> editor-web (leaf)
server -> ml-server (leaf, via relative re-exports)
```

### Risky Patterns (Not Circular, But Fragile)

1. **Relative cross-package imports (bypassing workspace protocol):**
   - `packages/ml-core/src/identity/dreamid-verifier.ts` imports `../../flame/src/flame-model` (relative path to another package)
   - `packages/render/src/gaussian-avatar.ts` imports `../../../packages/flame/src/flame-model` (relative path to another package)
   - `packages/workers/src/texture.worker.ts` imports `../../avatar/src/texture/uv-inpainter` (relative path)
   - `packages/ml-server/src/index.ts` imports `../../server/src/inference/onnx-server.js` and pipeline modules (relative re-exports)

   **Risk:** These bypass the package entry points. Renaming or restructuring internal files in the target package will silently break the consumer. Should be converted to proper `workspace:*` dependencies importing through `index.ts`.

2. **Deep package import (bypassing entry point):**
   - `packages/sdk/src/pulse-activator.ts` imports `@morphaze/render/src/pulse-state` instead of `@morphaze/render`

   **Risk:** Internal file path change in render would break SDK. The type `PulseConsentPayload` is already exported from `packages/render/src/index.ts`, so this should import from `@morphaze/render` directly.

3. **Type duplication instead of import:**
   - `apps/web/src/hooks/useAvatarPipeline.ts` re-declares `FLAMEParams` and `AvatarResult` types that mirror `packages/avatar/src/pipeline.ts` exports, rather than importing them.

   **Risk:** Types can drift out of sync. Should import from `@morphaze/avatar`.

---

## Summary Statistics

| Metric | Value |
|---|---|
| Total workspace packages | 15 |
| Standalone apps (no workspace dependents) | 4 (embed, dashboard, editor-web, create-prodya-app) |
| Leaf packages (no workspace deps) | 3 (flame, ml-shared-types, render) |
| Hub packages (most connections) | avatar (2 deps, 1 consumer), ml-core (1 dep indirect, 3 consumers) |
| Top-level app | apps/web (4 workspace deps) |
| Cross-package relative imports (anti-pattern) | 5 instances |
| Deep package imports (anti-pattern) | 1 instance |
| Type duplication (anti-pattern) | 1 instance |
| Circular dependencies | 0 |
| Most-imported internal file | `ml-core/src/runtime/onnx-loader.ts` (12 dependents) |
| Most-connected package | `@morphaze/flame` (4 downstream consumers) |
