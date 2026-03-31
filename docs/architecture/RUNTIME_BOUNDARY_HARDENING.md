# Runtime Boundary Hardening

## Problem

Server-only model adapters remain reachable in the browser path (`packages/ml-core/`), increasing bundle size and confusing runtime boundaries.

## Solution: Physical Package Split

```
packages/
├── ml-browser/           # Browser-only models (ONNX, <250MB)
│   ├── insightface-det/
│   ├── insightface-arcface/
│   ├── tddfa-v2/
│   ├── deca-mbv2-preview/
│   ├── bisenet-optional/
│   └── shared-types/
├── ml-server/            # Server-only models (PyTorch/ONNX, multi-GB)
│   ├── mica/
│   ├── deca-res50/
│   ├── deca-detail/
│   ├── gfpgan/
│   ├── esrgan/
│   ├── restyle/
│   └── shared-types/
└── ml-shared-types/      # Shared interfaces (no model code)
    ├── flame-params.ts
    ├── identity-package.ts
    └── review-metrics.ts
```

## CI Enforcement Rules

### 1. Import Boundary Check
```bash
# Fail CI if browser bundle imports server package
grep -r "ml-server" packages/ml-browser/ && exit 1
```

### 2. Bundle Budget
| Target | Max Size | Check |
|--------|----------|-------|
| ml-browser (all models) | 250MB | `du -sh packages/ml-browser/models/` |
| ml-browser JS bundle | 500KB | Webpack/Vite bundle analyzer |
| ml-server | No limit | Server-side only |

### 3. Forbidden Modules in Browser Build
```json
{
  "forbidden_in_browser": [
    "mica",
    "deca-res50",
    "deca-detail",
    "gfpgan",
    "esrgan",
    "restyle",
    "emoca",
    "smirk",
    "spectre",
    "voca",
    "audio2face",
    "faceformer"
  ]
}
```

### 4. Runtime Manifest Enforcement
Browser build reads `runtime_targets.json` at build time. If a `server`-classified model appears in the browser dependency graph, build fails immediately.

## Migration Path (from packages/ml-core/)

### Phase 1: Identify
- List all imports in `packages/ml-core/src/`
- Tag each as browser-safe or server-only

### Phase 2: Extract shared types
- Move `FlameParams`, `IdentityPackage`, `ReviewMetrics` to `ml-shared-types`

### Phase 3: Split
- Move browser-safe adapters to `ml-browser`
- Move server-only adapters to `ml-server`
- Update all imports

### Phase 4: Enforce
- Add CI checks
- Add bundle budget
- Add build-time manifest validation
