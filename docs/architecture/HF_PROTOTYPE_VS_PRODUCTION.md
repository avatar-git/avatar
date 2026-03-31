# HuggingFace: Prototype vs Production

## Current State

The platform currently uses HuggingFace Spaces for:
- **ReStyle GAN inversion** (mandatory for Server tier) — free ZeroGPU T4
- **GFPGAN face restoration** (optional fallback) — free ZeroGPU
- **General ML fallback** (for weak client GPUs) — free ZeroGPU

## What Can Live in HF Space

| Use Case | Appropriate | Notes |
|----------|-------------|-------|
| Demo / prototype UI | Yes | Gradio + ZeroGPU for demos |
| Internal tooling | Yes | Development workflows |
| Low-volume serving (<100 req/day) | Yes | Free tier adequate |
| Model storage (HF Hub) | Yes | Weight hosting and versioning |
| Single-model inference endpoint | Yes | HF Inference Endpoints (paid) |
| **Full multi-stage reconstruction** | **No** | Too many models, cold starts, no orchestration |
| **Unreal worker coordination** | **No** | HF Space cannot run Unreal Engine |
| **Production SLA serving** | **No** | Free tier has cold starts (30-60s), rate limits, no SLA |

## What Must Remain Portable

The architecture must not assume HF Space is the only backend. The server reconstruction pipeline must be deployable to:

| Target | When | Notes |
|--------|------|-------|
| HF Space | Prototype/demo | Free, limited, cold starts |
| HF Inference Endpoint | Light production | Managed, costs per request |
| Dedicated GPU VM | Production | AWS p3/g4, GCP A100, etc. |
| Containerized service | Scalable production | Docker + Kubernetes |
| Modal/Replicate | Alternative managed | Pay-per-second GPU |
| Local GPU | Development | RTX 3060+ |

## Separation Strategy

### Config-level separation

`configs/system/deployment_modes.json` defines each mode:

```json
{
  "demo_hf_space": {
    "server_gpu": false,
    "description": "Browser-only + HF Space fallback"
  },
  "production_backend": {
    "server_gpu": true,
    "description": "Dedicated GPU server for full reconstruction"
  }
}
```

### Code-level separation

Server reconstruction code (`packages/server/`) is framework-agnostic:
- Uses ONNX Runtime Node for inference (works anywhere Node.js runs)
- No Gradio dependency in core pipeline
- HF Space wrapper is a thin adapter, not the core logic

### Environment-level separation

```
# HF Space mode
DEPLOYMENT_MODE=demo_hf_space
RESTYLE_ENDPOINT_URL=https://user-restyle.hf.space/api/predict

# Production mode
DEPLOYMENT_MODE=production_backend
SERVER_GPU_ENDPOINT=http://gpu-server:8080/api
```

### Three-Phase Hosting Policy
**Phase 1: Prototype** — HF Space only for demos, internal UX, and testing. Test API keys. No SLA.
**Phase 2: Dedicated Inference** — Dedicated GPU endpoint (HF Inference Endpoint, Modal, or cloud VM) for server reconstruction. Platform API on separate backend.
**Phase 3: Full Production** — Dedicated GPU workers + queue orchestration + Unreal workers + CDN asset delivery + observability.

### Migration Triggers
Move to next phase when ANY of:
- Daily reconstruction requests > 100
- p95 cold-start latency > 30 seconds
- Reconstruction timeout rate > 5%
- Queue delay > 60 seconds
- Unreal job backlog > 10 minutes
- First paying SDK customer onboarded

### Deployment Compatibility Matrix
| Component | Node + ONNX Runtime | Python + PyTorch | Unreal Worker | Notes |
|-----------|---------------------|------------------|---------------|-------|
| Browser models serving | Yes | — | — | CDN/R2 |
| InsightFace embedding | Yes (ONNX) | Yes | — | |
| MICA inference | Partial (sharded) | Yes (native) | — | May need Python |
| DECA ResNet50 | Yes (ONNX export) | Yes (native) | — | |
| DECA Detail | Yes (ONNX export) | Yes (native) | — | |
| ReStyle GAN inversion | No | Yes (requires StyleGAN2) | — | Python-only |
| GFPGAN restoration | Yes (ONNX possible) | Yes (native) | — | |
| MetaHuman conform | — | — | Yes (UE5 only) | Separate process |
| Package assembly | Yes | Yes | — | |
| Developer API | Yes | Yes | — | |

### Mistral AI Across Deployment Modes

Mistral AI is called via external API — it works in all deployment modes:
| Mode | Mistral Available | Notes |
|------|------------------|-------|
| demo_hf_space | Yes | QA review adds ~2s per decision |
| developer_sandbox | Yes | Same API, test data |
| production_backend | Yes | Production API keys, full audit logging |

Mistral does not require GPU — it is an API call to Mistral's hosted service. Cost is per-token, metered as platform operational cost.

### Developer Sandbox Mode
Added between demo and production:
- Stable APIs with test API keys
- Synthetic/test data allowed
- Limited asset retention (7 days)
- Lower-priority job queues
- Mistral QA enabled (same behavior as production)
- No SLA guarantees
