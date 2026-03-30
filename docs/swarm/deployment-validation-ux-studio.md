# Deployment Validation Report -- Avatar / Morphaze UX Studio

**Date:** 2026-03-30
**Scope:** CI/CD, Supabase, Vercel, Cloudflare R2, HuggingFace Space, Docker, Environment, Browser Boundary
**Mode:** Research-only audit (no files modified)

---

## 1. GitHub CI/CD Workflows

**Status: PASS (with warnings)**

Three workflow files exist in `.github/workflows/`:

| Workflow | File | Triggers | Jobs |
|---|---|---|---|
| CI | `ci.yml` | push to main, PRs | `test` (smoke tests via `pnpm test:smoke`) |
| Browser-First Guard | `browser-first-guard.yml` | push/PR to main (packages/apps/configs/tests paths) | `boundary-check`, `config-validation`, `typecheck`, `lint`, `smoke-tests`, `bundle-check` |
| Blender Worker | `blender-worker.yml` | push to `scripts/blender/**` or `docker/blender-worker/**`, manual dispatch | `build-and-push` (GHCR) |

### Findings

- **PASS** -- Typecheck job exists in `browser-first-guard.yml` (uses `pnpm typecheck` which maps to `turbo typecheck`).
- **PASS** -- Smoke tests exist in both `ci.yml` and `browser-first-guard.yml`.
- **PASS** -- Bundle purity check verifies `onnxruntime-node` is not in browser packages.
- **PASS** -- Browser/server import boundary guard runs `scripts/check-browser-boundary.sh`.
- **PASS** -- Config validation ensures `browser_native` tier is default and server-free.
- **WARNING** -- No dedicated `build` CI job. The `browser-first-guard.yml` runs typecheck and tests but does not run `pnpm build` to verify the production build succeeds. A build failure would only be caught at Vercel deploy time.
- **WARNING** -- No dedicated deploy workflow. Deployment appears to rely on Vercel's Git integration (auto-deploy on push to main). This is fine but should be documented.
- **WARNING** -- Lint job is a placeholder. It runs `grep`-based checks but not ESLint. Comment in workflow says "pending eslint config."
- **WARNING** -- `ci.yml` uses `--ignore-workspace` flag on pnpm install, which skips workspace protocol resolution. This may cause incomplete dependency installation for smoke tests.
- **WARNING** -- `browser-first-guard.yml` smoke-tests job uses `npm install` instead of `pnpm install`, inconsistent with the rest of the monorepo.

### Recommended Fixes

1. Add a `build` job to `browser-first-guard.yml` that runs `pnpm turbo build`.
2. Fix the `smoke-tests` job to use `pnpm install --frozen-lockfile` instead of `npm install`.
3. Fix `ci.yml` to remove `--ignore-workspace` or document why it is needed.
4. Configure ESLint and enable the lint job.

---

## 2. Vercel Deployment

**Status: PASS**

Two `vercel.json` files exist:

### Root `vercel.json`

- **PASS** -- Framework: `nextjs`
- **PASS** -- Install command: `pnpm install --frozen-lockfile`
- **PASS** -- Build command: `pnpm turbo build --filter=@morphaze/avatar-web`
- **PASS** -- Output directory: `apps/web/.next`
- **PASS** -- COEP/COOP headers set globally (`Cross-Origin-Embedder-Policy: require-corp`, `Cross-Origin-Opener-Policy: same-origin`). Required for `SharedArrayBuffer` / WebGPU.
- **PASS** -- Embed route overrides `X-Frame-Options: ALLOWALL` and sets `frame-ancestors *` for iframe embedding.
- **PASS** -- Rewrites proxy `/models/*` and `/templates/*` to R2 CDN.

### `apps/web/vercel.json`

- **PASS** -- Same COEP/COOP headers and R2 rewrites.
- **WARNING** -- Uses `npm install --legacy-peer-deps` and `npx next build` instead of pnpm. This file may be a legacy duplicate. The root `vercel.json` should take precedence when Vercel builds from root.

### `.vercelignore`

- **PASS** -- Excludes `models/flame_raw/`, `vendor/`, `*.zip`, `*.7z`, `.venv/`, `node_modules/`, `.git/`.
- **WARNING** -- Does not exclude `models/*.onnx`, `datasets/`, `notebooks/`, `export_runs/`, `reports/`, `PROMPTS/`, or `docs/`. These directories exist in the repo and will be uploaded to Vercel, wasting build time and storage.

### Recommended Fixes

1. Add `models/`, `datasets/`, `notebooks/`, `export_runs/`, `reports/`, `PROMPTS/`, `docs/` to `.vercelignore`.
2. Consider removing `apps/web/vercel.json` if the root config is authoritative, to avoid confusion.

---

## 3. Supabase / Prisma Schema

**Status: PASS**

Schema file: `apps/web/prisma/schema.prisma`

### Models Verified

| Required Model | Present | Notes |
|---|---|---|
| User | YES | Includes supabaseId, plan, orgId, memberships |
| Avatar | YES | FLAME params, identity embedding, customization, multi-tenant (orgId) |
| CaptureFrame | YES | 24-frame support, MediaPipe landmarks, quality metrics |
| MetaHumanTemplate | YES | Gender, age, shape centroid, groom variants, DNA version |
| AvatarSession | YES | SDK session tokens, type enum, config JSON, expiry |
| AvatarExportJob | YES | Platform enum (WEB/UNITY/UNREAL/BLENDER/VRM), status tracking |
| BillingPlan | YES | Admin-configurable quotas, entitlements JSON, retention days |
| Organization | YES | Multi-tenant, Stripe IDs, webhook secret, plan relation |
| Project | YES | Per-project access token, domain, branding config |
| ApiKey | YES | Per-org API keys |
| ReconstructionJob | YES | Server-side reconstruction tracking |
| MonthlyQuota | YES | Monthly usage tracking per org |
| AnimationClip | YES | Animation storage |
| PersonalityProfile | YES | AI personality profiles |
| AvatarVersion | YES | Version history |
| Asset | YES | Garments, hair, accessories catalog |
| WebhookEndpoint | YES | Per-org webhook configuration |
| WebhookDelivery | YES | Delivery tracking |
| BillingEvent | YES | Append-only usage events |
| Membership | YES | Multi-org membership (replaces legacy User.orgId) |

- **PASS** -- Datasource uses `env("DATABASE_URL")` and `env("DIRECT_URL")` (no hardcoded connection strings).
- **PASS** -- Initial migration exists at `apps/web/prisma/migrations/0001_initial/migration.sql`.
- **PASS** -- Comprehensive indexes on foreign keys, status fields, and compound indexes.
- **WARNING** -- `UsageEvent` model was listed in requirements but is not present by that exact name. `BillingEvent` serves this purpose (with `billable` flag and `eventType` field). This is functionally equivalent.

### Recommended Fixes

None critical. Schema is comprehensive and well-indexed.

---

## 4. Cloudflare R2

**Status: PASS (with warnings)**

### Server-side R2 Client (`packages/server/src/lib/r2.ts`)

- **PASS** -- Uses `@aws-sdk/client-s3` with S3-compatible endpoint.
- **PASS** -- Lazy-initialized singleton client.
- **PASS** -- Tenant-scoped path builder (`{orgId}/{projectId}/{userId}/...`).
- **PASS** -- Presigned URL generation for upload/download.
- **PASS** -- GDPR erasure support via `deletePrefix()`.
- **PASS** -- Credential validation with descriptive error message.

### Browser-side R2 Loader (`packages/avatar/src/r2-loader.ts`)

- **PASS** -- Cache API integration (offline support after first download).
- **PASS** -- SHA-256 integrity verification for network-fetched assets.
- **PASS** -- Memory cache + Cache API + network fetch (3-tier caching).
- **PASS** -- Request deduplication for concurrent loads.
- **PASS** -- Comprehensive asset path catalog (`R2_ASSET_PATHS`).

### Upload Script (`scripts/upload_to_r2.sh`)

- **PASS** -- Uses AWS CLI with R2 profile, proper content types, cache headers.
- **PASS** -- Credentials read from environment variables, not hardcoded.

### Bucket Name Inconsistency

- **WARNING** -- The upload script defaults to `avatar-assets` (`R2_BUCKET_NAME:-avatar-assets`), but all server code and Vercel rewrites use `avatar-studio-assets`. The Vercel rewrites hardcode the bucket path as `avatar-studio-assets/models/` and `avatar-studio-assets/templates/`.
- **WARNING** -- Vercel rewrites contain a hardcoded R2 account ID in the URL (`85cdf893d59c8aec887b692d10f046ee.r2.cloudflarestorage.com`). This is the account ID, not a secret, but it couples the config to a specific account. Consider using `NEXT_PUBLIC_R2_PUBLIC_URL` environment variable in a Next.js rewrite config instead.

### Recommended Fixes

1. Fix `scripts/upload_to_r2.sh` default bucket name from `avatar-assets` to `avatar-studio-assets` to match all other references.
2. Consider using Vercel environment variables for the R2 endpoint in rewrites instead of hardcoding.

---

## 5. HuggingFace Space

**Status: PASS**

### Space Configuration (`scripts/hf_space/`)

- **PASS** -- `README.md` contains valid HF Space metadata (Gradio SDK 4.44.0, MIT license).
- **PASS** -- `app.py` implements both ReStyle and GFPGAN endpoints via Gradio.
- **PASS** -- Input validation (size limits, aspect ratio, blank detection).
- **PASS** -- Singleton model loading (lazy, GPU memory efficient).
- **PASS** -- OOM handling with `torch.cuda.empty_cache()`.
- **PASS** -- Queue enabled with `max_size=10`, `concurrency_limit=2`.
- **PASS** -- `requirements.txt` pins major versions.

### Server Integration (`packages/server/src/lib/hf-space-client.ts`)

- **PASS** -- Retry logic (2 retries with exponential backoff).
- **PASS** -- Timeout (30s per request).
- **PASS** -- Primary + fallback URL pattern.
- **PASS** -- Health check endpoint.
- **PASS** -- Graceful degradation (returns error object, does not throw).

### Deployment Modes (`configs/system/deployment_modes.json`)

- **PASS** -- `demo_hf_space` mode configured with `hf_space_fallback: true`.
- **PASS** -- `production_backend` defaults to `browser_native` tier, Unreal disabled.
- **PASS** -- Tier requirements properly define which tiers need server GPU.

### Recommended Fixes

None critical. The HF Space integration is well-designed.

---

## 6. Docker (Blender Worker)

**Status: PASS**

### Dockerfile (`docker/blender-worker/Dockerfile`)

- **PASS** -- Base image: `nvidia/cuda:12.1.0-base-ubuntu22.04`.
- **PASS** -- Blender 4.2.1 installed from official tarball.
- **PASS** -- Headless configuration (`NVIDIA_VISIBLE_DEVICES=all`, `NVIDIA_DRIVER_CAPABILITIES=compute,utility,graphics`).
- **PASS** -- First-run provisioning pattern (`.provisioned` sentinel file).
- **PASS** -- Scripts copied from `scripts/blender/`.

### CI (`blender-worker.yml`)

- **PASS** -- Builds and pushes to GHCR (`ghcr.io/{repo}/blender-worker`).
- **PASS** -- Tags with `latest` and commit SHA.
- **PASS** -- Uses GitHub Actions cache (`cache-from: type=gha`).
- **PASS** -- Verifies Blender version in built image.
- **PASS** -- Only triggers on changes to `scripts/blender/**` or `docker/blender-worker/**`.

### Recommended Fixes

None critical.

---

## 7. Environment Variables

**Status: PASS (with warnings)**

### `.env.example` (root)

Comprehensive environment template covering:

| Category | Variables | Status |
|---|---|---|
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `DIRECT_URL` | PASS |
| R2 | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY`, `R2_SECRET_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT`, `NEXT_PUBLIC_R2_PUBLIC_URL` | PASS |
| Stripe | `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRO_PRICE_ID`, `STRIPE_ENTERPRISE_PRICE_ID` | PASS |
| HuggingFace | `HF_TOKEN`, `HF_RESTYLE_SPACE_URL`, `HF_FALLBACK_SPACE_URL`, `RESTYLE_ENDPOINT_URL`, `GFPGAN_ENDPOINT_URL` | PASS |
| AI | `MISTRAL_API_KEY`, `AI_GATEWAY_API_KEY` | PASS |
| Observability | `SENTRY_DSN`, `SEGMENT_WRITE_KEY`, `NEXT_PUBLIC_POSTHOG_KEY` | PASS |
| Feature Flags | 25+ `NEXT_PUBLIC_ENABLE_*` flags | PASS |

### `packages/server/.env.example`

- **PASS** -- Contains `SESSION_HMAC_SECRET`, `ANTHROPIC_API_KEY`, `PORT`, `NODE_ENV`.
- **WARNING** -- Root `.env.example` does not include `SESSION_HMAC_SECRET` or `ANTHROPIC_API_KEY`. Developers may miss these.

### `.gitignore`

- **PASS** -- Excludes `.env`, `.env.*`, `.env.local`, `.env.production`, `.env*.local`, `*.env`.
- **PASS** -- Excludes `models/*.onnx`, `vendor/`, `metahuman-templates/`, `*.glb`.

### Hardcoded Secret Scan

- **PASS** -- No hardcoded API keys, tokens, or secrets found in committed source files.
- **PASS** -- The `whsec_` pattern found in code is a prefix used to generate new secrets at runtime (`randomBytes(24).toString('hex')`), not an actual secret.
- **PASS** -- `.env.example` contains only placeholder values (`sk_test_...`, `eyJ...`, `hf_...`).

### Recommended Fixes

1. Add `SESSION_HMAC_SECRET` and `ANTHROPIC_API_KEY` to the root `.env.example`.
2. Add `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` to root `.env.example` (server code supports both naming conventions).

---

## 8. Browser-First Boundary

**Status: PASS**

### Boundary Check Script (`scripts/check-browser-boundary.sh`)

- **PASS** -- Auto-discovers browser packages (any package without `onnxruntime-node`).
- **PASS** -- Checks 3 categories: forbidden imports, package.json deps, server env vars.
- **PASS** -- Forbidden imports include: `onnxruntime-node`, `@prisma/client`, `express`, `stripe`, `sharp`, `bullmq`.
- **PASS** -- Node.js built-in checks: `fs`, `path`, `child_process`, `net`, `http`, `https`, etc.
- **PASS** -- Server env var checks: `DATABASE_URL`, `STRIPE_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, etc.
- **PASS** -- Excludes `apps/web/src/app/api/` (Next.js API routes are server-side by design).

### CI Integration

- **PASS** -- Runs in `browser-first-guard.yml` on every PR and push to main.
- **PASS** -- Bundle purity check verifies no `onnxruntime-node` in browser packages.
- **PASS** -- Config validation ensures `browser_native` tier does not require server GPU or Unreal.
- **PASS** -- Runtime guard check verifies `assertBrowserSafe`, `assertCommercialSafe`, and `FORBIDDEN_IN_BROWSER` exist in `packages/ml-browser/src/index.ts`.

---

## Summary

| Service | Status | Critical Issues | Warnings |
|---|---|---|---|
| GitHub CI/CD | PASS | 0 | 4 (no build job, npm/pnpm mismatch, placeholder lint, --ignore-workspace) |
| Vercel | PASS | 0 | 2 (legacy apps/web/vercel.json, .vercelignore incomplete) |
| Supabase/Prisma | PASS | 0 | 0 |
| Cloudflare R2 | PASS | 0 | 2 (bucket name mismatch in upload script, hardcoded account ID) |
| HuggingFace Space | PASS | 0 | 0 |
| Docker | PASS | 0 | 0 |
| Environment | PASS | 0 | 2 (missing vars in root .env.example) |
| Browser Boundary | PASS | 0 | 0 |

### Pre-Deploy Checklist (Priority Order)

1. **Fix R2 bucket name** in `scripts/upload_to_r2.sh` (change default from `avatar-assets` to `avatar-studio-assets`).
2. **Add a `build` job** to CI that runs `pnpm turbo build` to catch build failures before deploy.
3. **Fix `npm install`** in smoke-tests job to use `pnpm install --frozen-lockfile`.
4. **Expand `.vercelignore`** to exclude `models/`, `datasets/`, `notebooks/`, `export_runs/`, `reports/`, `docs/`.
5. **Sync `.env.example`** files -- add `SESSION_HMAC_SECRET` and `ANTHROPIC_API_KEY` to root.
6. **Configure ESLint** and enable the lint CI job.
7. **Remove or reconcile** `apps/web/vercel.json` with root `vercel.json`.

### Security Assessment

- **No hardcoded secrets found** in any committed files.
- **`.gitignore` properly excludes** all `.env*` patterns and sensitive model files.
- **Tenant isolation** is enforced at the R2 path level and database schema level.
- **GDPR erasure** is supported via `deletePrefix()` in the R2 client.
- **Browser boundary** is enforced by CI and runtime guards.

### Overall Verdict: READY FOR FIRST DEPLOY

All critical infrastructure is configured correctly. The warnings above are quality improvements that should be addressed before production traffic, but none block an initial deployment.
