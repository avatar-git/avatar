# Morphaze — HuggingFace Space Architecture Decision Record

**Date:** 2026-03-29
**Author:** Platform Architecture (automated)
**Status:** DEPLOYED

---

## Decision: Single Gradio Space for ML Preprocessing

### What IS deployed to HuggingFace Spaces

**Space:** `prodya/Avatar-restyle`
**URL:** https://prodya-avatar-avatar-restyle.hf.space/
**SDK:** Gradio 4.44.0
**Hardware:** ZeroGPU (T4/A10 auto-provisioned)

**Models:**
- ReStyle pSp FFHQ encoder (913 MB) — GAN inversion → W+ latent
- GFPGAN v1.4 (336 MB) — face restoration

**Purpose:** Stateless ML preprocessing service. Accepts a face image, returns cleaned face + latent code. No database, no auth, no state.

### What is NOT deployed to HuggingFace Spaces (and why)

| Component | Why Not HF |
|-----------|-----------|
| **apps/web (Next.js)** | Full-stack web app with Supabase, Stripe, R2. Too many secrets and services for HF Spaces. Deployed to **Vercel**. |
| **packages/server (Express)** | Heavy ML inference server needing 2GB+ ONNX models, WebSocket, Prisma, Stripe. Needs persistent process. Deployed to **dedicated server/Railway/Fly.io**. |
| **packages/dashboard** | Internal SPA. Static build served from **Vercel/CDN**. |
| **packages/editor-web** | 3D editor requiring WebGPU. Static build served from **CDN**. |
| **docker/blender-worker** | GPU-intensive Blender headless. Runs on **dedicated GPU instances** (not HF). |
| **scripts/export** | CI/CD pipeline for ONNX model export. Runs on **M4 Mac / Colab / CI runner**. |
| **ONNX browser models** | Already on **Cloudflare R2 CDN** with Service Worker caching. |
| **17GB vendor weights** | Way too large for HF Space. Used only during export, not at runtime. |

### Why a single Gradio Space (not Docker, not multiple Spaces)

1. **Gradio is the right SDK**: The Space is a pure ML inference API. No UI framework needed. Gradio auto-generates both UI and `/api/predict` REST endpoint.

2. **Single Space, not multiple**: ReStyle and GFPGAN share PyTorch + CUDA. Splitting them would double cold-start time and waste GPU allocation. One Space, two models, one dropdown.

3. **Not Docker**: Docker Space would add build complexity for no benefit. Gradio SDK handles dependencies, GPU allocation, and scaling automatically.

4. **Not Streamlit**: No interactive dashboards needed. Gradio is lighter and has better API support.

### Runtime Constraints

| Constraint | Value |
|-----------|-------|
| Cold start | ~30-60s (model loading on first request) |
| Warm inference | ~2-5s (ReStyle), ~1-3s (GFPGAN) |
| GPU memory | ~2.5 GB (both models loaded) |
| Max input | 4096×4096 pixels |
| Concurrency | 2 simultaneous, queue max 10 |
| Auto-sleep | After 15 min idle (HF managed) |
| Wakeup | ~30s on next request |

### Model/Asset Strategy

- **ReStyle weights** (913 MB): Downloaded manually to Space's `pretrained_models/` at deploy time. Not in git (LFS or download script).
- **GFPGAN weights** (336 MB): Same approach. Public URL available from GitHub releases.
- **restyle-encoder source**: Cloned into Space repo at deploy time (`git clone https://github.com/yuval-alaluf/restyle-encoder`).

### Integration Architecture

```
User → Browser (WebGPU) → Next.js API → Avatar Server
                                              │
                                              ├── GPU available? → Run DECA/MICA locally
                                              │
                                              └── No GPU / ReStyle needed?
                                                    │
                                                    └── HF Space API (https://prodya-avatar-avatar-restyle.hf.space/api/predict)
                                                          │
                                                          ├── ReStyle → W+ latent (9216 floats)
                                                          └── GFPGAN → Restored face (base64 PNG)
```

### Risks and Limitations

1. **Cold start latency**: First request after sleep takes 30-60s. Mitigated by server-side retry logic in `hf-space-client.ts`.
2. **HF uptime**: Free tier has no SLA. Mitigated by fallback URL support.
3. **Model weights not in git**: Must be manually downloaded on Space setup. Documented in README.md and deploy instructions.
4. **restyle-encoder dependency**: External git repo. Must be cloned into Space. Pinned to a known-good commit.
5. **Brand naming**: Space is at `prodya/Avatar-restyle` (old brand). Should be renamed to `morphaze/avatar-preprocess` when HF org is created.
