# Avatar / Morphaze — Project Instructions

## Project Overview

Browser-first avatar creation platform. Photo-to-3D pipeline using FLAME/DECA models, ONNX Runtime Web, and Three.js/R3F rendering. Monorepo managed with pnpm + Turborepo.

## Swarm Prompts

For orchestrated multi-agent work, load the appropriate prompt from `PROMPTS/NEW/`:

| Task | Prompt File |
| ---- | ----------- |
| Full swarm orchestration | `PROMPTS/NEW/master_swarm.md` |
| **3D Pipeline (Mixamo/Blender/Three.js)** | `PROMPTS/NEW/3D_Pipeline_Director_swarm.md` |
| Audit/diagnostic | `PROMPTS/NEW/audit_swarm.md` |
| Execution/implementation | `PROMPTS/NEW/execution_swarm.md` |
| Product delivery | `PROMPTS/NEW/product_swarm.md` |

## 3D Pipeline MCP Stack

The following MCP servers are configured for the 3D asset pipeline:

**Core 3D:** `blender` (uvx), `3d-asset-processing` (npm), `threejs-devtools` (npm, 47 tools), `openscad` (npm)
**Browser Debug:** `puppeteer`, `playwright`, `chrome-devtools`
**Planning:** `sequential-thinking`
**State:** `memory`, `sqlite`
**Operations:** `filesystem`, `docker`, `fetch`, `brave-search`
**Design:** `stitch`, `figma`, `excalidraw`
**Deployment:** `vercel` (npm)
**DevOps:** `github`, `neon`, `mongodb`
**UI:** `tailwindcss`, `shadcn-ui`, `storybook-mcp`

**MetaHuman/UE5:** StraySpark (200+ tools), UE Remote Control (ChiR24/Unreal_mcp), UnrealMCPBridge (appleweed) — these are GitHub-cloned Python servers, not npm. See `PROMPTS/NEW/3D_Pipeline_Director_swarm.md` Section 8 for setup.

**Mixamo Note:** No official Adobe Mixamo MCP exists. Mixamo integration works through three drones: Filesystem MCP (reads downloaded .fbx files), Blender MCP (applies Mixamo Control Rig and animations), and Shell/Bash (runs batch scripts like mixamo-batcher).

## Key Conventions

- All agents use `model="opus"` — no exceptions.
- FLAME package (`packages/flame/`) uses custom math intentionally — do not "fix" the linear algebra.
- Browser packages must never import `onnxruntime-node`. Use `onnxruntime-web` only.
- Prefer R3F hooks (`useGLTF`, `useAnimations`) over vanilla Three.js when generating web code.
- Target max 50k polygons for humanoid characters destined for web rendering.
- All 3D exports use `.glb` format with Y-Up orientation and Draco compression.

## Deployment Paths — READ BEFORE TOUCHING MODEL URLS OR VERCEL CONFIG

### ONNX model serving (CRITICAL)

Models are NOT served by Vercel directly. `apps/web/public/models/` is excluded via `.vercelignore`.

The pipeline resolves ONNX models via Vercel rewrite → public R2:

- **Local dev**: fetches from `/models/` (served from `apps/web/public/models/`)
- **Vercel production**: `/models/*` rewrite → `https://pub-9bc272cce2184b2693cf578dfb114d5c.r2.dev/models/*` (public R2)
- **Fallback (belt-and-suspenders)**: `/api/flame/<filename>` → authenticated R2 proxy (still whitelisted)

R2 public access is **enabled**. The public URL is `https://pub-9bc272cce2184b2693cf578dfb114d5c.r2.dev`.

When adding new ONNX models:

1. Upload the model file to R2 at `models/<filename>` using `scripts/upload_to_r2.sh`
2. The `/models/*` Vercel rewrite will serve it automatically at production
3. Optionally add to `ONNX_FILES` whitelist in `apps/web/src/app/api/flame/[...path]/route.ts` for fallback
4. Do NOT commit `.onnx`, `.bin`, or `.npy` files to git — `apps/web/public/models/` is gitignored

### R2 bucket

- **Account ID**: `85cdf893d59c8aec887b692d10f046ee`
- **Bucket**: `avatar-studio-assets`
- **Model path prefix**: `models/` (e.g. `models/deca_coarse_fp16.onnx`)
- **FLAME path prefix**: `flame/` (e.g. `flame/v_template.bin`)
- **Template path prefix**: `templates/` (served via Vercel rewrite `/templates/*`)
- **Public URL**: `https://pub-9bc272cce2184b2693cf578dfb114d5c.r2.dev` (public access enabled)
- **Bucket access**: Public read via managed domain; write uses `packages/server/src/lib/r2.ts` with S3 auth

### HF Space

- **URL**: `https://prodya-avatar-avatar-preprocess.hf.space/api/predict`
- **What it runs**: ReStyle GAN + GFPGAN v2.0.0 (face restoration)
- **Server integration**: `packages/server/src/lib/hf-space-client.ts`
- **Env vars**: `HF_TOKEN`, `RESTYLE_ENDPOINT_URL`, `GFPGAN_ENDPOINT_URL`
- **Cold start**: 30–60s on free tier — the client retries automatically; keep-alive pings every 10 min via `.github/workflows/hf-keepalive.yml`
- **Local code**: `scripts/hf_space/app.py` (v2.0.0)

### Vercel

- **Build**: `pnpm turbo build --filter=@morphaze/avatar-web`
- **Output**: `apps/web/.next`
- **Active rewrites**: `/models/*` and `/templates/*` → public R2 (`pub-9bc272cce2184b2693cf578dfb114d5c.r2.dev`)
- **COEP/COOP headers**: set globally for SharedArrayBuffer / ONNX WASM

### Git rules for binary files

- **Never commit** `.onnx`, `.bin`, `.npy`, `.pt`, `.pth`, `.safetensors` files
- `apps/web/public/models/` is gitignored — local models are for dev only, production reads from R2
- `models/`, `export_runs/`, `notebooks/`, `reports/` are all gitignored

### Platform status (all actions complete)

#### R2 public access — ENABLED

Public URL: `https://pub-9bc272cce2184b2693cf578dfb114d5c.r2.dev`. Vercel rewrites `/models/*` and `/templates/*` to this URL. The `/api/flame/` proxy remains as a fallback but is no longer the primary path.

#### HF Space — migrated to Prodya-Avatar/avatar-preprocess

New Space: `https://prodya-avatar-avatar-preprocess.hf.space`. Running ReStyle + GFPGAN v2.0.0. Old Space (`prodya-avatar-avatar-restyle`) is deprecated — do not use its URL.

#### HF Space keep-alive — ACTIVE

GitHub Actions workflow at `.github/workflows/hf-keepalive.yml` pings the Space every 10 minutes to prevent cold starts.

## Health Checks

```bash
pnpm typecheck        # TypeScript compilation
pnpm test:run         # Test suite
pnpm test:smoke       # Smoke tests
pnpm build            # Build verification
```

## Package Structure

- `apps/web/` — Next.js web application
- `packages/flame/` — FLAME 3D morphable model
- `packages/avatar/` — Avatar assembly (mesh, texture, VRM export)
- `packages/ml-browser/` — Browser ML inference (ONNX)
- `packages/ml-server/` — Server ML inference
- `packages/render/` — Three.js rendering
- `packages/sdk/` — Public SDK
- `packages/workers/` — Web Workers for heavy compute
- `scripts/export/` — ONNX model export pipeline
- `scripts/blender/` — Blender automation scripts
