# Morphaze Avatar Studio

Browser-native 3D avatar creation from a single photo. Upload a face photo, get a rigged FLAME mesh with projected texture, edit face shape in real time, and export as GLB -- all running client-side with zero server cost for the default flow.

## What It Does

- **FLAME mesh generation** from a single photo (browser-native)
- **Real-time face shape editing** with 6 PCA sliders
- **Photo texture projection** onto the 3D mesh
- **GLB export** with mesh, texture, and ARKit weight metadata
- **WebGPU/WebGL rendering** with PBR materials via Three.js / React Three Fiber
- **Offline-capable** after first load (Service Worker + IndexedDB)
- **12-language i18n** framework (English + Arabic complete)

## Tech Stack

| Layer     | Technology                               |
| --------- | ---------------------------------------- |
| Framework | Next.js 15, React 19                     |
| 3D        | Three.js, React Three Fiber, FLAME model |
| Styling   | Tailwind CSS 4, Framer Motion            |
| Export    | GLB (glTF Binary)                        |
| Infra     | Turborepo monorepo, pnpm workspaces      |

## Quick Start

```bash
# Prerequisites: Node 20+, pnpm 9+

# Clone and install
git clone <repo-url>
cd Avatar
pnpm install

# Configure environment
cp .env.example .env
# Edit .env — the app runs without external services for the default flow

# Start dev server
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Monorepo Structure

```text
apps/
  web/              # Main Next.js application
packages/
  flame/            # FLAME model utilities
  render/           # 3D rendering pipeline
  editor-web/       # Browser-based editor
  ml-browser/       # Client-side ML helpers
  ml-core/          # Shared ML types and logic
  sdk/              # Public SDK
  avatar/           # Avatar component library
  dashboard/        # Dashboard UI
  server/           # Server utilities
  workers/          # Background workers
```

## Environment Variables

See [`.env.example`](.env.example) for the full list. The default browser-only flow works without any external service keys. Optional integrations include Supabase (auth/db), Cloudflare R2 (asset storage), Stripe (billing), and HuggingFace (ML preprocessing).

## Scripts

| Command            | Description              |
| ------------------ | ------------------------ |
| `pnpm dev`         | Start development server |
| `pnpm build`       | Production build         |
| `pnpm test`        | Run test suite           |
| `pnpm test:smoke`  | Run smoke tests          |

## Documentation

- [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) -- Developer setup guide
- [`docs/CAPABILITIES.md`](docs/CAPABILITIES.md) -- What works today vs. what's planned

## License

MIT
