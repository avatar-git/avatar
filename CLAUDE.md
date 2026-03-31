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

The pipeline uses a CDN→R2 fallback pattern in `apps/web/src/hooks/useAvatarPipeline.ts`:

- **Local dev**: fetches from `/models/` (served from `apps/web/public/models/`)
- **Vercel production**: `/models/` returns 404 → falls back to `/api/flame/<filename>` → authenticated R2 proxy

**Do NOT add `/models/*` as a Vercel rewrite** — the R2 bucket is private (requires AWS auth). The rewrite was intentionally removed.

When adding new ONNX models:

1. Add the filename to `ONNX_FILES` in `apps/web/src/app/api/flame/[...path]/route.ts`
2. Use `resolveONNXModelUrl(cdnPath, fallbackPath)` in `useAvatarPipeline.ts`
3. Upload the model file to R2 at `models/<filename>` using `scripts/upload_to_r2.sh`
4. Do NOT commit `.onnx`, `.bin`, or `.npy` files to git — `apps/web/public/models/` is gitignored

### R2 bucket

- **Account ID**: `85cdf893d59c8aec887b692d10f046ee`
- **Bucket**: `avatar-studio-assets`
- **Model path prefix**: `models/` (e.g. `models/deca_coarse_fp16.onnx`)
- **FLAME path prefix**: `flame/` (e.g. `flame/v_template.bin`)
- **Template path prefix**: `templates/` (served via Vercel rewrite `/templates/*`)
- **Bucket access**: Private — use `packages/server/src/lib/r2.ts` for server-side ops, `/api/flame/` proxy for browser access

### HF Space

- **URL**: `https://prodya-avatar-avatar-restyle.hf.space/api/predict`
- **What it runs**: ReStyle GAN + GFPGAN v1.4 (face restoration)
- **Server integration**: `packages/server/src/lib/hf-space-client.ts`
- **Env vars**: `HF_TOKEN`, `RESTYLE_ENDPOINT_URL`, `GFPGAN_ENDPOINT_URL`
- **Cold start**: 30–60s on free tier — the client retries automatically
- **Local code**: `scripts/hf_space/app.py` (v2.0.0)

### Vercel

- **Build**: `pnpm turbo build --filter=@morphaze/avatar-web`
- **Output**: `apps/web/.next`
- **Active rewrites**: `/templates/*` → R2 only (no `/models/*` rewrite — bucket is private)
- **COEP/COOP headers**: set globally for SharedArrayBuffer / ONNX WASM

### Git rules for binary files

- **Never commit** `.onnx`, `.bin`, `.npy`, `.pt`, `.pth`, `.safetensors` files
- `apps/web/public/models/` is gitignored — local models are for dev only, production reads from R2
- `models/`, `export_runs/`, `notebooks/`, `reports/` are all gitignored

### Pending platform actions (require human + Cloudflare/HF dashboard — NOT done yet)

These are known gaps. Do NOT write code that assumes they are complete:

#### 1. R2 public bucket access — NOT enabled yet

The R2 bucket is currently private. Once enabled (via Cloudflare dashboard → R2 → Public Access), a `pub-*.r2.dev` or `cdn.morphaze.com` URL will be available and the `/api/flame/` proxy can be retired. Until then, all browser model access MUST go through the `/api/flame/` proxy. Do not add a `/models/*` Vercel rewrite pointing to the S3 endpoint — it requires auth and will 400.

#### 2. HF Space org migration — NOT done yet

The Space is currently at `prodya/Avatar-restyle` → `https://prodya-avatar-avatar-restyle.hf.space`. It has NOT been migrated to `morphaze/avatar-preprocess`. Always use the `prodya-avatar-avatar-restyle.hf.space` URL in env vars and code until migration is confirmed. Do not change Space URLs without verifying the new Space is live first.

#### 3. HF Space keep-alive — NOT set up yet

The free-tier Space sleeps after inactivity (cold start: 30–60s). No automated ping is configured. The `hf-space-client.ts` already handles retries on 503. Do not assume the Space is warm. If adding latency-sensitive features that depend on the Space, note the cold-start risk in code comments.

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
