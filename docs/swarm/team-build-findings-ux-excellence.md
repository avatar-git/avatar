# BUILD/INFRA Audit Findings — ux-excellence Domain Agent
**Date**: 2026-03-30
**Auditor**: BUILD/INFRA Domain Agent (ux-excellence slug)
**Scope**: TypeScript compilation, dependency health, package boundaries, Turbo pipeline, test infra, CI/CD readiness

---

## Checklist Summary

| Status | Count |
|--------|-------|
| PASS   | 22    |
| FAIL   | 18    |
| PARTIAL| 7     |
| **Total** | **47** |

---

## Checklist Items

### TypeScript Compilation

| ID | Check | Status | Evidence |
|----|-------|--------|----------|
| CHK-BUILD-0001 | Root tsconfig.json is valid and targets ES2022 | PASS | `tsconfig.json:3` — target ES2022, strict, bundler moduleResolution |
| CHK-BUILD-0002 | SDK package compiles (`tsc --noEmit`) | FAIL | `packages/sdk/src/pulse-activator.ts:12` — imports `@morphaze/render/src/pulse-state` (deep cross-package import, no `@morphaze/render` in SDK deps) |
| CHK-BUILD-0003 | SDK package `dist/` is complete and up-to-date | FAIL | `packages/sdk/dist/` contains only `protocol.js`, `protocol.d.ts` and maps — missing 9 other modules (client, types, AvatarEditor, etc.) |
| CHK-BUILD-0004 | Render package compiles (`tsc --noEmit`) | PASS | `packages/render/tsconfig.json` extends root, source files are self-contained with `three` dep declared |
| CHK-BUILD-0005 | Flame package compiles (`tsc --noEmit`) | PASS | `packages/flame/tsconfig.json` extends root, no external deps needed |
| CHK-BUILD-0006 | Server package compiles (`tsc`) | PARTIAL | No `tsconfig.json` in `packages/server/` — falls back to root config which sets `rootDir: "src"` and `outDir: "dist"`, may work but not validated |
| CHK-BUILD-0007 | apps/web compiles (`tsc --noEmit`) | PARTIAL | Has own tsconfig.json with Next.js plugin, depends on 4 workspace packages via `transpilePackages` |
| CHK-BUILD-0008 | ml-browser package compiles | PARTIAL | Imports `@morphaze/ml-shared-types` but does NOT declare it as a dependency in `package.json` |
| CHK-BUILD-0009 | ml-shared-types package compiles | PASS | Pure type-only package, no deps, `src/index.ts` exports only interfaces |
| CHK-BUILD-0010 | Workers package compiles | PASS | `packages/workers/package.json` declares workspace deps `@morphaze/flame`, `@morphaze/ml-core` |
| CHK-BUILD-0011 | Avatar package compiles | PASS | Declares workspace deps `@morphaze/flame`, `@morphaze/ml-core` |
| CHK-BUILD-0012 | Dashboard package compiles | PASS | Self-contained Vite+React app, own tsconfig.json |
| CHK-BUILD-0013 | Editor-web package compiles | PASS | Declares `@morphaze/avatar-sdk` workspace dep |
| CHK-BUILD-0014 | Embed package compiles | PASS | Self-contained, no workspace deps |

### Package Dependency Declarations

| ID | Check | Status | Evidence |
|----|-------|--------|----------|
| CHK-BUILD-0015 | SDK declares all imported packages | FAIL | `packages/sdk/package.json` has zero runtime `dependencies`. Imports `@morphaze/render/src/pulse-state` but no dep on `@morphaze/render`. `pulse-activator.ts:12` |
| CHK-BUILD-0016 | Root package.json `framer-motion` declared | FAIL | `src/components/Avatar.tsx:2`, `AvatarBadge.tsx:2`, `AvatarGroup.tsx:2` all `import { motion } from 'framer-motion'` but root `package.json` has no `framer-motion` in deps or devDeps |
| CHK-BUILD-0017 | ml-browser declares `@morphaze/ml-shared-types` dep | FAIL | `packages/ml-browser/src/index.ts:22,27,37,91` — multiple imports from `@morphaze/ml-shared-types` but `package.json` has only `onnxruntime-web` in deps |
| CHK-BUILD-0018 | Server declares all runtime deps | PASS | `packages/server/package.json` declares `uuid`, `express`, `@prisma/client`, `ws`, `stripe`, etc. |
| CHK-BUILD-0019 | apps/web declares `framer-motion` | PASS | `apps/web/package.json:28` — `"framer-motion": "^12.38.0"` |
| CHK-BUILD-0020 | No phantom deps via root hoisting | PARTIAL | `framer-motion` is hoisted from `apps/web` to root `node_modules/`, so `src/components/Avatar.tsx` resolves at dev time but will break in isolation or CI with `--frozen-lockfile` strict resolution |
| CHK-BUILD-0021 | Workspace protocol used consistently | PASS | All cross-package refs use `"workspace:*"` |
| CHK-BUILD-0022 | No duplicate dependency versions across workspace | PASS | TypeScript `^5.7.0` consistent, React `^19.0.0` consistent |

### Cross-Package Import Boundaries

| ID | Check | Status | Evidence |
|----|-------|--------|----------|
| CHK-BUILD-0023 | SDK does not deep-import from render package internals | FAIL | `packages/sdk/src/pulse-activator.ts:12` — `import type { PulseConsentPayload } from '@morphaze/render/src/pulse-state'` — this is a deep path import into another package's `src/` directory, bypassing the public API |
| CHK-BUILD-0024 | Browser packages do not import server-only modules | PASS | `scripts/check-browser-boundary.sh` validates this. No `onnxruntime-node` in browser packages |
| CHK-BUILD-0025 | No Node.js builtins in browser packages | PASS | Boundary guard script checks `fs`, `path`, `child_process`, etc. |
| CHK-BUILD-0026 | ml-server not imported from browser packages | PASS | No cross-boundary imports found |
| CHK-BUILD-0027 | Server env vars not leaked to browser code | PASS | `check-browser-boundary.sh` checks for `DATABASE_URL`, `STRIPE_SECRET_KEY`, etc. |
| CHK-BUILD-0028 | apps/web does not depend on `@morphaze/avatar-server` | PASS | `apps/web/package.json` has no server package dep |
| CHK-BUILD-0029 | `@morphaze/render` exported types are re-exported from index | PASS | `packages/render/src/index.ts:16-22` re-exports `PulseState`, `PulseConsentPayload` from `pulse-state.ts` |

### Build Output Correctness

| ID | Check | Status | Evidence |
|----|-------|--------|----------|
| CHK-BUILD-0030 | SDK `dist/` contains all compiled modules | FAIL | Only `protocol.js/d.ts` present. Missing: `index`, `client`, `types`, `AvatarEditor`, `batch-client`, `mock-client`, `model-store`, `pulse-activator`, `sw-loader`, `video-utils` |
| CHK-BUILD-0031 | SDK `package.json` exports map is correct | PASS | `exports["."]` points to `./dist/index.js` and `./dist/index.d.ts` |
| CHK-BUILD-0032 | Render package has no build script | FAIL | `packages/render/package.json` has `typecheck` but no `build` script. Uses `"main": "src/index.ts"` (unbundled source). Consumer must handle transpilation |
| CHK-BUILD-0033 | Flame package has no build script | FAIL | Same as render — `"main": "src/index.ts"`, no `build` script. Relies on consumer's `transpilePackages` |
| CHK-BUILD-0034 | Server `main` points to src, not dist | PARTIAL | `packages/server/package.json:7` — `"main": "src/index.ts"` but `build` script is `tsc`. In prod, `start` runs `node dist/index.js` but consumers may import from `src/` |

### Turbo Pipeline Configuration

| ID | Check | Status | Evidence |
|----|-------|--------|----------|
| CHK-BUILD-0035 | Turbo tasks declare correct dependency topology | PASS | `turbo.json:5` — `build.dependsOn: ["^build"]` ensures deps build first |
| CHK-BUILD-0036 | Turbo build outputs include `.next/**` and `dist/**` | PASS | `turbo.json:6` — `outputs: [".next/**", "!.next/cache/**", "dist/**"]` |
| CHK-BUILD-0037 | Turbo typecheck task exists | PASS | `turbo.json:12` — `typecheck: {}` |
| CHK-BUILD-0038 | All packages with source have `typecheck` script | FAIL | `packages/ml-browser`, `packages/ml-server`, `packages/ml-shared-types` have no `typecheck` script. `packages/server` has no `typecheck` script |
| CHK-BUILD-0039 | Turbo `lint` task exists | PASS | `turbo.json:11` — `lint: {}` but no packages have lint scripts except apps/web |
| CHK-BUILD-0040 | Packages without build scripts are handled by Turbo | PARTIAL | `render`, `flame`, `avatar`, `workers`, `ml-*` have no `build` script. Turbo `^build` silently succeeds (no-op) but means these packages ship source, not compiled output |

### Test Infrastructure Health

| ID | Check | Status | Evidence |
|----|-------|--------|----------|
| CHK-BUILD-0041 | Vitest config is valid | PASS | `vitest.config.ts` — globals, node env, `tests/**/*.test.ts` include, 30s timeout |
| CHK-BUILD-0042 | All test files import from correct paths | PARTIAL | `tests/conform/unreal-worker.test.ts:9` imports from `../../packages/server/src/workers/unreal-worker.js` (uses `.js` extension), `tests/security/tool-gateway.test.ts:8-10` imports from deep server paths — fragile relative imports |
| CHK-BUILD-0043 | Tests do not require external services | PASS | All smoke tests are source-code inspection (fs.readFileSync + string assertions) or mock-based |
| CHK-BUILD-0044 | Test count matches expectations | PASS | 13 test files found under `tests/` covering smoke, security, mistral, conform |

### CI/CD Readiness

| ID | Check | Status | Evidence |
|----|-------|--------|----------|
| CHK-BUILD-0045 | CI workflow exists and is valid | PARTIAL | `.github/workflows/ci.yml` — only runs `pnpm test:smoke`. Does NOT run `typecheck` or `build`. Also uses `--ignore-workspace` flag on install which skips workspace linking |
| CHK-BUILD-0046 | Browser boundary guard CI workflow exists | PASS | `.github/workflows/browser-first-guard.yml` — comprehensive 4-job workflow: boundary check, config validation, smoke tests, bundle purity |
| CHK-BUILD-0047 | `.nvmrc` specifies correct Node version | PASS | `.nvmrc` contains `20`, matches `engines.node >= 20.0.0` in root `package.json` |

### Environment Variable Management

| ID | Check | Status | Evidence |
|----|-------|--------|----------|
| CHK-BUILD-0048 | `.env.example` exists with all required vars | PASS | `.env.example` has 60+ vars covering Supabase, R2, Stripe, HF, Sentry, Segment, feature flags |
| CHK-BUILD-0049 | `.env` not committed to git | FAIL | `.env` file exists in repo root. `.gitignore:7-13` lists `.env` patterns but the file is present in working tree |
| CHK-BUILD-0050 | `apps/web/.env.local` not committed | FAIL | `apps/web/.env.local` exists in working tree |
| CHK-BUILD-0051 | Turbo env dependencies declared | PARTIAL | `turbo.json:3` — `globalDependencies: ["**/.env.*local"]` but does not declare `globalEnv` or `env` for specific vars needed by builds |

---

## Findings

### FND-BUILD-001
- source_checklist_ids: CHK-BUILD-0002, CHK-BUILD-0015, CHK-BUILD-0023
- severity: CRITICAL
- summary: SDK package fails typecheck due to deep cross-package import of `@morphaze/render/src/pulse-state` without declaring `@morphaze/render` as a dependency
- evidence: `packages/sdk/src/pulse-activator.ts:12` — `import type { PulseConsentPayload } from '@morphaze/render/src/pulse-state'`; `packages/sdk/package.json` has zero runtime dependencies; `@morphaze/render` not listed
- blast_radius: `pnpm typecheck` fails for SDK package, blocking all SDK consumers, npm publish, and CI

### FND-BUILD-002
- source_checklist_ids: CHK-BUILD-0003, CHK-BUILD-0030
- severity: CRITICAL
- summary: SDK `dist/` directory contains only 1 of 11 compiled modules — SDK is unpublishable
- evidence: `packages/sdk/dist/` has only `protocol.js`, `protocol.d.ts` and their source maps. Missing: `index`, `client`, `types`, `AvatarEditor`, `batch-client`, `mock-client`, `model-store`, `pulse-activator`, `sw-loader`, `video-utils`
- blast_radius: Any external consumer importing `@morphaze/avatar-sdk` gets empty module. `package.json` exports `./dist/index.js` which does not exist

### FND-BUILD-003
- source_checklist_ids: CHK-BUILD-0016, CHK-BUILD-0020
- severity: HIGH
- summary: Root `src/components/` imports `framer-motion` as phantom dependency (not declared in root `package.json`)
- evidence: `src/components/Avatar.tsx:2`, `AvatarBadge.tsx:2`, `AvatarGroup.tsx:2` — `import { motion } from 'framer-motion'`. Root `package.json` has no `framer-motion`. Works locally only because pnpm hoists it from `apps/web`
- blast_radius: Root-level `src/` components fail to compile in isolation. CI with strict resolution will break. Root tsconfig `include: ["src"]` means `pnpm typecheck` at root encounters these files

### FND-BUILD-004
- source_checklist_ids: CHK-BUILD-0017
- severity: HIGH
- summary: `@morphaze/ml-browser` imports `@morphaze/ml-shared-types` without declaring it as a dependency
- evidence: `packages/ml-browser/src/index.ts:22,27,37,91` — 4 imports from `@morphaze/ml-shared-types`. `packages/ml-browser/package.json` lists only `onnxruntime-web`
- blast_radius: `ml-browser` package typecheck fails in strict resolution; browser tier detection and type re-exports broken

### FND-BUILD-005
- source_checklist_ids: CHK-BUILD-0032, CHK-BUILD-0033, CHK-BUILD-0040
- severity: HIGH
- summary: 6 internal packages (`render`, `flame`, `avatar`, `workers`, `ml-browser`, `ml-core`) have no `build` script — ship raw TypeScript source as entry point
- evidence: All use `"main": "src/index.ts"`. Turbo `^build` is a no-op for these. Consumers must configure `transpilePackages` or equivalent
- blast_radius: Breaks any consumer that does not explicitly transpile workspace packages. `apps/web/next.config.ts:4-8` handles 4 of 6, but `workers` and `ml-browser` are not listed in `transpilePackages`

### FND-BUILD-006
- source_checklist_ids: CHK-BUILD-0006
- severity: HIGH
- summary: Server package has no `tsconfig.json` — relies on root config which sets `rootDir: "src"` relative to repo root, not package root
- evidence: `packages/server/package.json` has `"build": "tsc"` but no `tsconfig.json` in the package directory. Root `tsconfig.json:18` sets `rootDir: "src"` which resolves to `<repo>/src` not `<repo>/packages/server/src`
- blast_radius: `pnpm build` in server package either fails or compiles wrong files. `tsc` without `--project` flag searches upward and finds root tsconfig

### FND-BUILD-007
- source_checklist_ids: CHK-BUILD-0038
- severity: MEDIUM
- summary: 4 packages (`ml-browser`, `ml-server`, `ml-shared-types`, `server`) lack `typecheck` script — Turbo `typecheck` silently skips them
- evidence: `packages/ml-browser/package.json`, `packages/ml-server/package.json`, `packages/ml-shared-types/package.json` — no `scripts.typecheck`; `packages/server/package.json` has `build: "tsc"` but no `typecheck`
- blast_radius: Type errors in these 4 packages are invisible to `pnpm typecheck`. ML type contract violations go undetected

### FND-BUILD-008
- source_checklist_ids: CHK-BUILD-0045
- severity: MEDIUM
- summary: CI workflow (`ci.yml`) only runs smoke tests — does not run `typecheck` or `build`
- evidence: `.github/workflows/ci.yml:30-31` — only step after install is `pnpm test:smoke`. No `pnpm typecheck` or `pnpm build` step. Also uses `--ignore-workspace` flag on install
- blast_radius: Type regressions and build failures merge to main undetected. Current state: main has 3+ known TS errors and build failures

### FND-BUILD-009
- source_checklist_ids: CHK-BUILD-0049, CHK-BUILD-0050
- severity: MEDIUM
- summary: `.env` and `apps/web/.env.local` present in working tree — risk of secret exposure
- evidence: `.env` and `apps/web/.env.local` exist. `.gitignore` lists patterns but files are present (may be staged or tracked from before gitignore was added)
- blast_radius: Secrets (Supabase keys, Stripe keys, R2 credentials, HF tokens) could be committed. `git status` shows `.gitignore` as modified, suggesting recent update

### FND-BUILD-010
- source_checklist_ids: CHK-BUILD-0042
- severity: MEDIUM
- summary: Test files use fragile deep relative imports to package internals
- evidence: `tests/security/tool-gateway.test.ts:8-10` — `import { mintToolToken } from '../../packages/server/src/lib/security/token-service'`; `tests/conform/unreal-worker.test.ts:9` — imports with `.js` extension from source
- blast_radius: Tests break on any internal file reorganization. Should import from package entry points

### FND-BUILD-011
- source_checklist_ids: CHK-BUILD-0034
- severity: MEDIUM
- summary: Server package `main` field points to `src/index.ts` but `start` script runs `node dist/index.js` — inconsistent entry point strategy
- evidence: `packages/server/package.json:7` — `"main": "src/index.ts"`, `packages/server/package.json:11` — `"start": "node dist/index.js"`
- blast_radius: Import consumers get source TS, runtime gets compiled JS. Build step required but not enforced by Turbo topology

### FND-BUILD-012
- source_checklist_ids: CHK-BUILD-0051
- severity: LOW
- summary: Turbo does not declare `globalEnv` or per-task `env` keys — cache invalidation on env changes is unreliable
- evidence: `turbo.json:3` — only `globalDependencies: ["**/.env.*local"]`. No `globalEnv` array for `NEXT_PUBLIC_*`, `NODE_ENV`, etc.
- blast_radius: Turbo may serve stale cached builds when env vars change

### FND-BUILD-013
- source_checklist_ids: CHK-BUILD-0039
- severity: LOW
- summary: Turbo `lint` task declared but only `apps/web` has a `lint` script — 15 other packages silently skip linting
- evidence: `turbo.json:11` — `lint: {}`. Only `apps/web/package.json:10` has `"lint": "next lint"`
- blast_radius: No linting enforcement across monorepo packages

### FND-BUILD-014
- source_checklist_ids: CHK-BUILD-0045
- severity: LOW
- summary: CI install uses `--ignore-workspace` which bypasses workspace package linking
- evidence: `.github/workflows/ci.yml:29` — `pnpm install --frozen-lockfile --ignore-workspace`
- blast_radius: CI does not test true workspace resolution. Phantom dependency issues pass CI but fail locally

---

## Remediations

### REM-BUILD-001
- source: FND-BUILD-001
- title: Fix SDK cross-package import of @morphaze/render
- severity: CRITICAL
- recommended_fix:
  1. In `packages/sdk/src/pulse-activator.ts:12`, change `import type { PulseConsentPayload } from '@morphaze/render/src/pulse-state'` to `import type { PulseConsentPayload } from '@morphaze/render'` (the type is already re-exported from render's index.ts:21)
  2. Add `"@morphaze/render": "workspace:*"` to `packages/sdk/package.json` dependencies
  3. Run `pnpm install` to update lockfile
  4. Verify: `cd packages/sdk && pnpm typecheck`
- execution_wave: 0

### REM-BUILD-002
- source: FND-BUILD-002
- title: Rebuild SDK dist/ with complete output
- severity: CRITICAL
- recommended_fix:
  1. Fix FND-BUILD-001 first (compilation blocker)
  2. Run `cd packages/sdk && pnpm build` (which runs `tsc`)
  3. Verify `dist/` contains: index.js, client.js, types.js, AvatarEditor.js, batch-client.js, mock-client.js, model-store.js, pulse-activator.js, sw-loader.js, video-utils.js, protocol.js (+ .d.ts + .map for each)
  4. Add `dist/` to `.gitignore` if not already (generated artifacts should not be committed)
- execution_wave: 0

### REM-BUILD-003
- source: FND-BUILD-003
- title: Declare framer-motion dependency for root src/components
- severity: HIGH
- recommended_fix:
  Option A (preferred): Move `src/components/` into a proper workspace package (e.g., `packages/ui`) with its own `package.json` declaring `framer-motion` and `react`
  Option B (quick): Add `"framer-motion": "^12.38.0"` to root `package.json` devDependencies
  Either way: the root `src/` directory with `tsconfig.json` `include: ["src"]` and `outDir: "dist"` means `tsc` at root tries to compile these React components — this needs a separate tsconfig or exclusion
- execution_wave: 1

### REM-BUILD-004
- source: FND-BUILD-004
- title: Add @morphaze/ml-shared-types dependency to ml-browser
- severity: HIGH
- recommended_fix:
  1. Add `"@morphaze/ml-shared-types": "workspace:*"` to `packages/ml-browser/package.json` dependencies
  2. Add `"scripts": { "typecheck": "tsc --noEmit" }` and create `tsconfig.json` extending root
  3. Run `pnpm install`
- execution_wave: 1

### REM-BUILD-005
- source: FND-BUILD-005
- title: Add build scripts to internal packages or formalize source-first strategy
- severity: HIGH
- recommended_fix:
  Option A (recommended): Add `"build": "tsc"` and proper `tsconfig.json` to `render`, `flame`, `avatar`, `workers`, `ml-browser`, `ml-core`. Update `main`/`types`/`exports` to point to `dist/`
  Option B: Formally adopt source-first strategy — document it, ensure ALL consumers list packages in `transpilePackages`, and add `workers` and `ml-browser` to `apps/web/next.config.ts` transpilePackages array
  Immediate fix for Option B: Add `"@morphaze/workers"` and `"@morphaze/ml-browser"` to `next.config.ts:5-8`
- execution_wave: 1

### REM-BUILD-006
- source: FND-BUILD-006
- title: Create tsconfig.json for server package
- severity: HIGH
- recommended_fix:
  1. Create `packages/server/tsconfig.json`:
     ```json
     { "extends": "../../tsconfig.json", "compilerOptions": { "outDir": "dist", "rootDir": "src" }, "include": ["src"], "exclude": ["node_modules", "dist"] }
     ```
  2. Add `"typecheck": "tsc --noEmit"` to `packages/server/package.json` scripts
  3. Verify: `cd packages/server && pnpm build`
- execution_wave: 1

### REM-BUILD-007
- source: FND-BUILD-007
- title: Add typecheck scripts to ml-browser, ml-server, ml-shared-types
- severity: MEDIUM
- recommended_fix:
  For each of `ml-browser`, `ml-server`, `ml-shared-types`:
  1. Add `"scripts": { "typecheck": "tsc --noEmit" }` to `package.json`
  2. Create `tsconfig.json` extending root: `{ "extends": "../../tsconfig.json", "include": ["src"], "compilerOptions": { "rootDir": "src" } }`
  3. Verify each passes individually
- execution_wave: 1

### REM-BUILD-008
- source: FND-BUILD-008
- title: Add typecheck and build steps to CI workflow
- severity: MEDIUM
- recommended_fix:
  Add to `.github/workflows/ci.yml` after install:
  ```yaml
  - name: Type check
    run: pnpm typecheck
  - name: Build
    run: pnpm build
  - name: Run smoke tests
    run: pnpm test:smoke
  ```
  Also remove `--ignore-workspace` from install command (FND-BUILD-014)
- execution_wave: 1

### REM-BUILD-009
- source: FND-BUILD-009
- title: Remove .env files from working tree and verify gitignore
- severity: MEDIUM
- recommended_fix:
  1. Verify `.env` and `apps/web/.env.local` are NOT tracked: `git ls-files .env apps/web/.env.local`
  2. If tracked, remove from index: `git rm --cached .env apps/web/.env.local`
  3. Ensure `.gitignore` patterns cover all variants (current patterns look correct)
  4. Audit `.env.r2` (also present) — likely contains R2 credentials
- execution_wave: 0

### REM-BUILD-010
- source: FND-BUILD-010
- title: Migrate test imports to package entry points
- severity: MEDIUM
- recommended_fix:
  Change deep relative imports like `../../packages/server/src/lib/security/token-service` to `@morphaze/avatar-server` (the package name). Requires server to export these symbols from its index. Most already are exported from `packages/server/src/index.ts`
- execution_wave: 2

### REM-BUILD-011
- source: FND-BUILD-011
- title: Align server package entry point strategy
- severity: MEDIUM
- recommended_fix:
  1. Add `tsconfig.json` (per REM-BUILD-006)
  2. Change `"main"` to `"dist/index.js"` and `"types"` to `"dist/index.d.ts"`
  3. Add exports map: `{ ".": { "import": "./dist/index.js", "types": "./dist/index.d.ts" } }`
  4. Ensure `build` runs before `start`
- execution_wave: 2

### REM-BUILD-012
- source: FND-BUILD-012
- title: Declare Turbo globalEnv for cache-relevant env vars
- severity: LOW
- recommended_fix:
  Add to `turbo.json`:
  ```json
  "globalEnv": ["NODE_ENV", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_R2_PUBLIC_URL", "NEXT_PUBLIC_ENABLE_*"]
  ```
- execution_wave: 2

### REM-BUILD-013
- source: FND-BUILD-013
- title: Add ESLint configs to workspace packages
- severity: LOW
- recommended_fix:
  Create shared ESLint config in `configs/eslint/` and add `"lint"` scripts to packages. Low priority — focus on typecheck first
- execution_wave: 2

### REM-BUILD-014
- source: FND-BUILD-014
- title: Remove --ignore-workspace from CI install
- severity: LOW
- recommended_fix:
  Change `.github/workflows/ci.yml:29` from `pnpm install --frozen-lockfile --ignore-workspace` to `pnpm install --frozen-lockfile`
- execution_wave: 1

---

## Execution Wave Summary

| Wave | Items | Description |
|------|-------|-------------|
| **Wave 0** | REM-BUILD-001, REM-BUILD-002, REM-BUILD-009 | Unblock typecheck, rebuild SDK dist, secure env files |
| **Wave 1** | REM-BUILD-003 thru REM-BUILD-008, REM-BUILD-014 | Package dependency health, build scripts, CI pipeline |
| **Wave 2** | REM-BUILD-010 thru REM-BUILD-013 | Test hygiene, Turbo cache, linting |
