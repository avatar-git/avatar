# Development Guide

## Prerequisites

- **Node.js 20+** (see `.nvmrc` for the pinned version)
- **pnpm 9+** (`npm install -g pnpm` or use corepack: `corepack enable && corepack prepare pnpm@latest --activate`)

## Clone and Install

```bash
git clone <repo-url>
cd Avatar
pnpm install
```

## Environment Variables

```bash
cp .env.example .env
```

The default browser-only flow (photo upload, FLAME mesh, shape editing, GLB export) works without any external service keys. All variables in `.env.example` are documented with comments.

Optional services:

| Service | Purpose | Required? |
|---------|---------|-----------|
| Supabase | Auth, database | No -- only for user accounts |
| Cloudflare R2 | Asset storage, CDN | No -- only for cloud asset persistence |
| Stripe | Billing | No -- only for paid tiers |
| HuggingFace | ML preprocessing spaces | No -- only for server-enhanced pipeline |
| Sentry | Error tracking | No |

## Local Development

```bash
pnpm dev
```

This starts the Next.js dev server (typically on port 3000) via Turborepo. All packages are built and watched automatically.

## Building

```bash
pnpm build
```

Produces a production build of all packages and the web app.

## Testing

```bash
# Full test suite
pnpm test

# Smoke tests only
pnpm test:smoke
```

Tests use Vitest (see `vitest.config.ts` at the repo root).

## Project Structure

```
Avatar/
├── apps/
│   └── web/                # Main Next.js 15 application
├── packages/
│   ├── flame/              # FLAME model loading, PCA shape manipulation
│   ├── render/             # Three.js / R3F rendering pipeline
│   ├── editor-web/         # Browser-based 3D editor components
│   ├── ml-browser/         # Client-side ML utilities
│   ├── ml-core/            # Shared ML types and logic
│   ├── ml-server/          # Server-side ML inference
│   ├── ml-shared-types/    # Shared type definitions for ML
│   ├── sdk/                # Public JavaScript SDK
│   ├── sdk-android/        # Android SDK (planned)
│   ├── sdk-ios/            # iOS SDK (planned)
│   ├── sdk-unity/          # Unity SDK (planned)
│   ├── avatar/             # Avatar component library
│   ├── dashboard/          # Dashboard UI package
│   ├── embed/              # Embeddable widget
│   ├── server/             # Server utilities
│   └── workers/            # Background worker scripts
├── configs/                # Shared configs (ESLint, TypeScript, etc.)
├── datasets/               # Training/test data references
├── models/                 # Model weight files and references
├── scripts/                # Build and utility scripts
├── tests/                  # Integration and e2e tests
├── docs/                   # Documentation
├── docker/                 # Docker configuration
├── notebooks/              # Jupyter notebooks for experimentation
├── turbo.json              # Turborepo pipeline config
├── pnpm-workspace.yaml     # pnpm workspace definition
└── vitest.config.ts        # Test configuration
```

## Contributing

1. Create a feature branch from `main`.
2. Make your changes in the relevant package(s) under `packages/` or in `apps/web/`.
3. Run `pnpm test` and `pnpm build` to verify nothing is broken.
4. Keep commits focused -- one logical change per commit.
5. Open a pull request against `main` with a clear description of what changed and why.

### Code Style

- TypeScript throughout; avoid `any` where possible.
- Tailwind CSS 4 for styling; avoid inline style objects.
- Use the existing component patterns in each package as a reference.
- Prefer named exports over default exports.

### Commit Messages

Use concise, descriptive messages. Start with a verb: "Add ...", "Fix ...", "Update ...", "Remove ...".
