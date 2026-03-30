# Build Health Audit Findings — viewport-anim (Iteration 0)

**Date:** 2026-03-30
**Auditor:** Build Health Audit Team
**Project:** /Volumes/Desktop2/Avatar/Avatar
**Branch:** main

---

## Summary

The monorepo build is **BROKEN**. The root cause is a conflation of concerns: a root `src/` directory containing React/framer-motion UI components is compiled by the root `tsconfig.json`, but `framer-motion` is not a root dependency. The `@morphaze/avatar-server` package has no `tsconfig.json`, so `tsc` falls back to the root tsconfig which includes `src/` (the root UI components, not server src). Multiple packages lack `tsconfig.json` entirely. Test infrastructure imports server internals directly via relative paths (fragile, breaks with workspace isolation). Dependencies like `uuid` are declared in `packages/server/package.json` but never installed at the root (and `pnpm install` may not have been run). Two junk files (`=0.4.0`, `=1.14.0`) from failed pip commands are checked in.

**Critical blockers:** 3 | **High:** 7 | **Medium:** 12

---

## Checklist

### CHK-BUILD-0001
- **Inspection:** Root `src/components/Avatar.tsx`, `AvatarBadge.tsx`, and `AvatarGroup.tsx` import `framer-motion`, but `framer-motion` is not listed in root `package.json` dependencies or devDependencies.
- **Verdict:** FAIL
- **Severity:** CRITICAL
- **Evidence:** `src/components/Avatar.tsx:2`, `src/components/AvatarBadge.tsx:2`, `src/components/AvatarGroup.tsx:2` all contain `import { motion } from 'framer-motion'`. Root `package.json` has no `framer-motion` entry. `node_modules/framer-motion` does not exist at root.
- **Remediation:** REM-BUILD-0001 — Either add `framer-motion` to root `package.json` devDependencies, or move root `src/components/` into a proper workspace package (e.g., `packages/ui`).

### CHK-BUILD-0002
- **Inspection:** Root `tsconfig.json` sets `"include": ["src"]` and `"rootDir": "src"`, which compiles root `src/` (React UI components with framer-motion) for any package that extends it without overriding `include`.
- **Verdict:** FAIL
- **Severity:** CRITICAL
- **Evidence:** `/tsconfig.json:24` — `"include": ["src"]`. The `@morphaze/avatar-server` has `"build": "tsc"` in its package.json but **no tsconfig.json** at `packages/server/tsconfig.json`, so `tsc` resolves upward to root tsconfig. This causes `tsc` to compile root `src/components/` which depends on `framer-motion`, producing TS2307.
- **Remediation:** REM-BUILD-0002 — Create `packages/server/tsconfig.json` that extends root but overrides `include` to `["src"]` (the server's own src), and does NOT include root `src/`. Alternatively, extract root `src/` to a dedicated package.

### CHK-BUILD-0003
- **Inspection:** `packages/server/` has no `tsconfig.json` file.
- **Verdict:** FAIL
- **Severity:** CRITICAL
- **Evidence:** `packages/server/tsconfig.json` does not exist. Confirmed via glob of `packages/*/tsconfig.json` — server is absent from results. The server's build script is `"build": "tsc"` which will use the nearest ancestor tsconfig (root).
- **Remediation:** REM-BUILD-0003 — Create `packages/server/tsconfig.json`:
  ```json
  {
    "extends": "../../tsconfig.json",
    "compilerOptions": {
      "outDir": "dist",
      "rootDir": "src",
      "jsx": "react-jsx",
      "declaration": false,
      "declarationMap": false
    },
    "include": ["src"],
    "exclude": ["node_modules", "dist"]
  }
  ```

### CHK-BUILD-0004
- **Inspection:** `packages/server/package.json` has no `typecheck` script, so `turbo typecheck` will skip it.
- **Verdict:** FAIL
- **Severity:** HIGH
- **Evidence:** `packages/server/package.json` scripts: `dev`, `build`, `start` only. No `typecheck`. Compare with `packages/avatar/package.json` which has `"typecheck": "tsc --noEmit"`.
- **Remediation:** REM-BUILD-0004 — Add `"typecheck": "tsc --noEmit"` to `packages/server/package.json` scripts (requires CHK-BUILD-0003 fix first).

### CHK-BUILD-0005
- **Inspection:** Root `src/` directory exists outside of `apps/` and `packages/`, containing a full React component library (Avatar, AvatarBadge, AvatarGroup, ThemeProvider, hooks, theme). It is not a workspace package and has no independent package.json.
- **Verdict:** FAIL
- **Severity:** HIGH
- **Evidence:** `src/index.ts` exports from `./components`, `./hooks`, `./theme`, `./types`. Root `tsconfig.json` compiles this via `"include": ["src"]`. Root `package.json` has `react` in devDependencies but NOT `framer-motion`. This directory is orphaned from the workspace graph — no workspace package depends on it.
- **Remediation:** REM-BUILD-0005 — Move `src/` to `packages/ui/` with its own `package.json` listing `framer-motion` and `react` as dependencies. Update root `tsconfig.json` to remove `"include": ["src"]`.

### CHK-BUILD-0006
- **Inspection:** `node_modules/uuid` is not installed at the project root, though `packages/server` lists `uuid` as a dependency.
- **Verdict:** FAIL
- **Severity:** HIGH
- **Evidence:** `node_modules/uuid` does not exist at root. `packages/server/package.json:26` lists `"uuid": "^11.0.0"`. pnpm hoists to `.pnpm` but the symlink may be missing. 10 server source files import from `uuid`.
- **Remediation:** REM-BUILD-0006 — Run `pnpm install` to ensure all workspace dependencies are resolved. If pnpm strict mode prevents hoisting, ensure server tests can resolve uuid via the workspace.

### CHK-BUILD-0007
- **Inspection:** Test files in `tests/conform/unreal-worker.test.ts` and `tests/security/tool-gateway.test.ts` import server internals via deep relative paths (`../../packages/server/src/...`).
- **Verdict:** FAIL
- **Severity:** HIGH
- **Evidence:** `tests/conform/unreal-worker.test.ts:9` — `import { UnrealWorkerQueue } from '../../packages/server/src/workers/unreal-worker.js'`. `tests/security/tool-gateway.test.ts:8-10` — imports from `../../packages/server/src/lib/security/...`. This bypasses workspace isolation and breaks if the server package is built/moved.
- **Remediation:** REM-BUILD-0007 — Either move tests into `packages/server/tests/` or configure vitest path aliases to resolve `@morphaze/avatar-server` properly. Server should export these modules from its public API.

### CHK-BUILD-0008
- **Inspection:** `tests/mistral/prompt-regression.test.ts` imports `runShadowValidation` and `deterministicDecision` from server internals at module scope (not inside a test), causing immediate execution during import.
- **Verdict:** FAIL
- **Severity:** HIGH
- **Evidence:** `tests/mistral/prompt-regression.test.ts:20-21` — `const reports = runShadowValidation("pre-conform"); report = reports[0];` is at describe-block scope, not in `beforeAll`. If `runShadowValidation` has side effects or requires env vars (like `MISTRAL_API_KEY`), this fails at import time.
- **Remediation:** REM-BUILD-0008 — Wrap `runShadowValidation()` calls in `beforeAll()` hooks.

### CHK-BUILD-0009
- **Inspection:** `tests/smoke/server-job-store-complete.test.ts` reads `packages/server/src/api/generate.ts` which must exist.
- **Verdict:** PASS
- **Severity:** N/A
- **Evidence:** File `packages/server/src/api/generate.ts` confirmed to exist.
- **Remediation:** None.

### CHK-BUILD-0010
- **Inspection:** `packages/ml-browser`, `packages/ml-server`, `packages/ml-shared-types`, and `packages/create-prodya-app` lack tsconfig.json files.
- **Verdict:** FAIL
- **Severity:** MEDIUM
- **Evidence:** None of these four packages have `tsconfig.json`. They also lack `build` or `typecheck` scripts. `turbo build` and `turbo typecheck` will silently skip them.
- **Remediation:** REM-BUILD-0010 — Add `tsconfig.json` and `typecheck` scripts to each package, or document them as non-TypeScript packages if intentional.

### CHK-BUILD-0011
- **Inspection:** `packages/ml-browser` and `packages/ml-server` have no `scripts` field at all in their package.json.
- **Verdict:** FAIL
- **Severity:** MEDIUM
- **Evidence:** `packages/ml-browser/package.json` — no `scripts` key. `packages/ml-server/package.json` — no `scripts` key. These packages cannot participate in turbo task pipelines.
- **Remediation:** REM-BUILD-0011 — Add at minimum `"scripts": { "typecheck": "tsc --noEmit" }` to both.

### CHK-BUILD-0012
- **Inspection:** `packages/ml-shared-types/package.json` has no `scripts`, no `devDependencies`, and no `typescript` dev dependency.
- **Verdict:** FAIL
- **Severity:** MEDIUM
- **Evidence:** `packages/ml-shared-types/package.json` — 8 lines total, contains only name/version/description/type/main.
- **Remediation:** REM-BUILD-0012 — Add typescript devDependency, tsconfig.json, and typecheck script.

### CHK-BUILD-0013
- **Inspection:** Junk files `=0.4.0` and `=1.14.0` exist at project root, created by failed `pip` commands.
- **Verdict:** FAIL
- **Severity:** MEDIUM
- **Evidence:** `/Volumes/Desktop2/Avatar/Avatar/=0.4.0` and `/Volumes/Desktop2/Avatar/Avatar/=1.14.0` — both contain `(eval):1: command not found: pip`. Created 2026-03-29.
- **Remediation:** REM-BUILD-0013 — Delete both files. Add `=*` to `.gitignore` to prevent recurrence from malformed pip install commands.

### CHK-BUILD-0014
- **Inspection:** Root `package.json` has `@aws-sdk/client-s3`, `@prisma/client`, and `dotenv` as production `dependencies`, but these belong in `packages/server` or `apps/web`.
- **Verdict:** FAIL
- **Severity:** MEDIUM
- **Evidence:** Root `package.json:36-40` — `dependencies` block with `@aws-sdk/client-s3`, `@prisma/client`, `dotenv`. The root package is `private: true` and should not have production dependencies — these are consumed by workspace packages which already declare them.
- **Remediation:** REM-BUILD-0014 — Move these to the workspace packages that need them, or to root `devDependencies` if needed for scripts.

### CHK-BUILD-0015
- **Inspection:** Root `tsconfig.json` sets `"jsx": "react-jsx"` which is correct for React components in `src/` but incorrect for the server package if it falls back to root config.
- **Verdict:** FAIL
- **Severity:** MEDIUM
- **Evidence:** Root `tsconfig.json:6` — `"jsx": "react-jsx"`. The server package has no JSX files but inherits this setting. Not harmful but indicates config confusion.
- **Remediation:** REM-BUILD-0015 — Once `packages/server/tsconfig.json` is created (REM-BUILD-0003), the server can omit or override jsx setting.

### CHK-BUILD-0016
- **Inspection:** `packages/avatar/tsconfig.json` extends root tsconfig, which has `"rootDir": "src"` and `"include": ["src"]`. The avatar package correctly overrides these.
- **Verdict:** PASS
- **Severity:** N/A
- **Evidence:** `packages/avatar/tsconfig.json` — extends root, sets own `outDir` and `rootDir`, and has `"include": ["src"]` (its own src).
- **Remediation:** None.

### CHK-BUILD-0017
- **Inspection:** `capacitor.config.ts` at root uses `process.env.NODE_ENV` which is not typed and references `@capacitor/cli` which is not in root dependencies.
- **Verdict:** FAIL
- **Severity:** MEDIUM
- **Evidence:** `capacitor.config.ts:23` — `import type { CapacitorConfig } from "@capacitor/cli"`. `@capacitor/cli` is not in root `package.json`. Root tsconfig `"include": ["src"]` does not include this file, so it won't cause build errors, but IDE will show errors.
- **Remediation:** REM-BUILD-0017 — Add `@capacitor/cli` to root devDependencies, or move capacitor config to `apps/web/`.

### CHK-BUILD-0018
- **Inspection:** `apps/web/package.json` lists `@morphaze/avatar`, `@morphaze/flame`, `@morphaze/ml-core`, `@morphaze/render` as workspace dependencies. These packages exist and have `package.json`.
- **Verdict:** PASS
- **Severity:** N/A
- **Evidence:** All four workspace packages confirmed present in `packages/`.
- **Remediation:** None.

### CHK-BUILD-0019
- **Inspection:** Circular dependency check — `packages/avatar` depends on `@morphaze/flame` and `@morphaze/ml-core`. Neither of those depend back on `avatar`.
- **Verdict:** PASS
- **Severity:** N/A
- **Evidence:** `packages/flame/package.json` — no dependencies. `packages/ml-core/package.json` — depends on `onnxruntime-web` and `@mediapipe/tasks-vision` (external only). No circular references detected in the workspace dependency graph.
- **Remediation:** None.

### CHK-BUILD-0020
- **Inspection:** `packages/workers` depends on `@morphaze/flame` and `@morphaze/ml-core`. Check for circular path back.
- **Verdict:** PASS
- **Severity:** N/A
- **Evidence:** `packages/workers/package.json` depends on `@morphaze/flame` (no deps) and `@morphaze/ml-core` (external only). No cycles.
- **Remediation:** None.

### CHK-BUILD-0021
- **Inspection:** Vitest config at root (`vitest.config.ts`) includes tests from `tests/**/*.test.ts` which import from `packages/server/src/` via relative paths. This works only when run from the root, not in isolation.
- **Verdict:** FAIL
- **Severity:** MEDIUM
- **Evidence:** `vitest.config.ts:8` — `include: ['tests/**/*.test.ts']`. Tests use `../../packages/server/src/...` imports. The vitest `resolve.alias` maps `@` to root `./src` (the orphaned UI code), not to any server code.
- **Remediation:** REM-BUILD-0021 — Add proper module resolution aliases for `@morphaze/avatar-server` in vitest config, or move server tests into `packages/server/`.

### CHK-BUILD-0022
- **Inspection:** `packages/editor-web` depends on `@morphaze/avatar-sdk` (workspace:*), but `packages/sdk` publishes as `@morphaze/avatar-sdk`. This linkage is correct.
- **Verdict:** PASS
- **Severity:** N/A
- **Evidence:** `packages/editor-web/package.json:18` — `"@morphaze/avatar-sdk": "workspace:*"`. `packages/sdk/package.json:2` — `"name": "@morphaze/avatar-sdk"`. Match confirmed.
- **Remediation:** None.

### CHK-BUILD-0023
- **Inspection:** `packages/sdk/package.json` has `"main": "dist/index.js"` and `"types": "dist/index.d.ts"`, requiring a build step before other packages can consume it. Turbo `dependsOn: ["^build"]` should handle this.
- **Verdict:** PASS (conditional)
- **Severity:** MEDIUM
- **Evidence:** `packages/sdk/package.json:6-7`. `turbo.json` build task has `"dependsOn": ["^build"]`. However, `packages/sdk/src/` must contain valid TypeScript for the build to succeed — not verified in this audit.
- **Remediation:** REM-BUILD-0023 — Verify `packages/sdk/src/index.ts` exists and compiles. Consider using `"main": "src/index.ts"` pattern like other packages for dev ergonomics.

### CHK-BUILD-0024
- **Inspection:** Root `src/hooks/useTheme.ts` and `src/hooks/useAvatar.ts` import from `react` (createContext, useContext, useState, etc.). `react` is only a root devDependency, meaning these cannot be published or used as a library.
- **Verdict:** FAIL
- **Severity:** MEDIUM
- **Evidence:** `src/hooks/useTheme.ts:1` — `import { createContext, useContext } from 'react'`. Root `package.json:21` — `"react": "^19.0.0"` in devDependencies. If root `src/` is meant to be a reusable package, react should be a peerDependency.
- **Remediation:** REM-BUILD-0024 — When extracting root `src/` to `packages/ui/` (REM-BUILD-0005), list `react` as a peerDependency and `framer-motion` as a dependency.

### CHK-BUILD-0025
- **Inspection:** `src/ai/models/adapters/` and `src/ai/models/pipelines/` are empty directories. `src/ai/models/base/` contains only `registry.ts` and `types.ts`.
- **Verdict:** FAIL
- **Severity:** MEDIUM
- **Evidence:** `src/ai/models/adapters/` — empty. `src/ai/models/pipelines/` — empty. These are stub directories with no code.
- **Remediation:** REM-BUILD-0025 — Either populate these or remove empty directories. Consider if `src/ai/` should live in `packages/ml-core/` instead.

### CHK-BUILD-0026
- **Inspection:** `vercel.json` references R2 bucket URL directly with account ID `85cdf893d59c8aec887b692d10f046ee` hardcoded.
- **Verdict:** FAIL
- **Severity:** MEDIUM
- **Evidence:** `vercel.json:38-39` — rewrites to `https://85cdf893d59c8aec887b692d10f046ee.r2.cloudflarestorage.com/...`. This is a hardcoded infrastructure secret (Cloudflare account ID).
- **Remediation:** REM-BUILD-0026 — Use Vercel environment variables or a CDN domain alias instead of hardcoding the R2 account ID.

### CHK-BUILD-0027
- **Inspection:** `packages/embed/package.json` depends on `@react-three/drei@^9.0.0` while `apps/web/package.json` depends on `@react-three/drei@^10.0.0`. Version mismatch across workspace.
- **Verdict:** FAIL
- **Severity:** MEDIUM
- **Evidence:** `packages/embed/package.json:17` — `"@react-three/drei": "^9.0.0"`. `apps/web/package.json:24` — `"@react-three/drei": "^10.0.0"`. Major version discrepancy.
- **Remediation:** REM-BUILD-0027 — Align `@react-three/drei` versions across workspace packages (prefer `^10.0.0`).

---

## Dependency Graph (Workspace References)

```
apps/web
  -> @morphaze/avatar -> @morphaze/flame, @morphaze/ml-core
  -> @morphaze/flame
  -> @morphaze/ml-core
  -> @morphaze/render

packages/editor-web -> @morphaze/avatar-sdk (packages/sdk)
packages/workers -> @morphaze/flame, @morphaze/ml-core

packages/server -> (no workspace deps, standalone)
packages/flame -> (leaf, no deps)
packages/ml-core -> (leaf, external only)
packages/render -> (leaf, external only)
packages/sdk -> (leaf, no deps)

root src/ -> (ORPHANED, not in workspace graph)
```

No circular dependencies detected.

---

## Priority Remediation Order

1. **REM-BUILD-0003** — Create `packages/server/tsconfig.json` (unblocks server build)
2. **REM-BUILD-0001 + REM-BUILD-0005** — Extract root `src/` to `packages/ui/` or add framer-motion to root deps (unblocks root tsc)
3. **REM-BUILD-0006** — Run `pnpm install` to resolve missing node_modules
4. **REM-BUILD-0004** — Add typecheck script to server
5. **REM-BUILD-0007 + REM-BUILD-0021** — Fix test import paths / vitest config
6. **REM-BUILD-0008** — Fix eager execution in prompt-regression tests
7. All MEDIUM items in any order
