# Morphaze Avatar Platform -- Production Implementation Blueprint

> Generated 2026-03-30 | Status: Pre-production gap analysis with exact implementation plans

---

## Table of Contents

1. [Security Gaps (Critical)](#1-security-gaps-critical)
2. [Testing Gaps](#2-testing-gaps)
3. [Performance Gaps](#3-performance-gaps)
4. [Analytics Gaps](#4-analytics-gaps)
5. [Dependency Summary](#5-dependency-summary)
6. [CI/CD Integration](#6-cicd-integration)

---

## 1. Security Gaps (Critical)

### 1.1 CSRF Protection

**Current state:** Zero CSRF protection. All POST/PUT/DELETE routes in `apps/web/src/app/api/` accept requests from any origin with valid auth cookies.

**Affected routes:**
- `apps/web/src/app/api/avatar/state/route.ts` (POST, PUT)
- `apps/web/src/app/api/avatar/restyle/route.ts` (POST)
- `apps/web/src/app/api/avatar/session/route.ts` (POST)
- `apps/web/src/app/api/avatar/fallback/route.ts` (POST)
- `apps/web/src/app/api/avatar/asset-url/route.ts` (POST)

**Implementation: Double-submit cookie pattern via Next.js middleware**

Install:
```bash
pnpm add -w csrf-csrf
```

**File: `apps/web/src/middleware.ts`** (NEW)
```typescript
import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';

const CSRF_COOKIE = '__csrf';
const CSRF_HEADER = 'x-csrf-token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function middleware(request: NextRequest) {
  const response = NextResponse.next();

  // Generate CSRF token if not present
  let token = request.cookies.get(CSRF_COOKIE)?.value;
  if (!token) {
    token = randomBytes(32).toString('hex');
    response.cookies.set(CSRF_COOKIE, token, {
      httpOnly: false,    // Client must read it to send in header
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
    });
  }

  // Validate on state-changing methods to /api/ routes
  if (!SAFE_METHODS.has(request.method) && request.nextUrl.pathname.startsWith('/api/')) {
    const headerToken = request.headers.get(CSRF_HEADER);
    const cookieToken = request.cookies.get(CSRF_COOKIE)?.value;

    // Skip CSRF for API-key-authenticated requests (SDK consumers)
    const hasApiKey = request.headers.get('x-api-key') || request.headers.get('authorization')?.startsWith('Bearer ak_');

    if (!hasApiKey && (!headerToken || !cookieToken || headerToken !== cookieToken)) {
      return NextResponse.json(
        { error: 'csrf_invalid', message: 'Missing or invalid CSRF token' },
        { status: 403 }
      );
    }
  }

  return response;
}

export const config = {
  matcher: ['/api/:path*'],
};
```

**Client-side integration** (add to fetch wrapper):
```typescript
function getCsrfToken(): string {
  return document.cookie.match(/(?:^|;\s*)__csrf=([^;]*)/)?.[1] ?? '';
}

// All mutation fetches must include:
headers: { 'x-csrf-token': getCsrfToken() }
```

---

### 1.2 Input Validation on Next.js API Routes

**Current state:** Server-side Express routes have Zod schemas (`packages/server/src/schemas/index.ts`) and a `validateBody` middleware (`packages/server/src/middleware/validate.ts`). But all 7 Next.js App Router API routes in `apps/web/src/app/api/` do raw `await request.json()` with no schema validation.

**Implementation: Create shared validation helper + per-route schemas**

Install in `apps/web`:
```bash
cd apps/web && pnpm add zod
```

**File: `apps/web/src/lib/api-validation.ts`** (NEW)
```typescript
import { ZodSchema, ZodError } from 'zod';
import { NextResponse } from 'next/server';

export function parseBody<T>(schema: ZodSchema<T>, body: unknown):
  | { success: true; data: T }
  | { success: false; response: NextResponse } {
  const result = schema.safeParse(body);
  if (!result.success) {
    return {
      success: false,
      response: NextResponse.json({
        error: 'validation_failed',
        message: 'Request body validation failed',
        issues: result.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
          code: i.code,
        })),
      }, { status: 400 }),
    };
  }
  return { success: true, data: result.data };
}
```

**File: `apps/web/src/lib/api-schemas.ts`** (NEW)
```typescript
import { z } from 'zod';

export const createAvatarSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  tier: z.enum(['QUICK', 'STANDARD', 'ULTRA', 'SERVER']).optional(),
  inputMode: z.enum(['SINGLE_PHOTO', 'THREE_PHOTOS', 'MULTI_FRAME', 'WEBCAM_LIVE']).optional(),
});

export const updateAvatarSchema = z.object({
  id: z.string().cuid(),
  name: z.string().min(1).max(100).optional(),
  flameShapeParams: z.array(z.number()).length(100).optional(),
  flameExprParams: z.array(z.number()).length(50).optional(),
  flamePoseParams: z.array(z.number()).length(6).optional(),
  customization: z.record(z.unknown()).optional(),
  status: z.enum([
    'CREATING', 'BROWSER_COMPLETE', 'VERIFYING', 'READY',
    'ENHANCING', 'EXPORTING', 'FAILED',
  ]).optional(),
}).strict();

export const createSessionSchema = z.object({
  apiKey: z.string().min(1),
  userId: z.string().min(1).max(256),
  type: z.enum(['create', 'edit_existing', 'create_or_edit']).optional(),
  avatarId: z.string().cuid().optional(),
  config: z.record(z.unknown()).optional(),
});

export const assetUrlSchema = z.object({
  key: z.string().min(1).max(512),
  operation: z.enum(['upload', 'download']),
  contentType: z.string().max(128).optional(),
});
```

**Then patch each route.** Example for `apps/web/src/app/api/avatar/state/route.ts` POST:
```typescript
// Before:
const body = await request.json();

// After:
import { parseBody } from '@/lib/api-validation';
import { createAvatarSchema } from '@/lib/api-schemas';

const raw = await request.json();
const parsed = parseBody(createAvatarSchema, raw);
if (!parsed.success) return parsed.response;
const body = parsed.data;
```

Apply the same pattern to all 5 POST/PUT routes.

---

### 1.3 Rate Limiting for Next.js Routes

**Current state:** `packages/server/src/middleware/rate-limit.ts` exists with Prisma-backed token bucket, but it is Express middleware. The Next.js App Router routes have zero rate limiting.

**Implementation: Upstash Redis rate limiter for Next.js edge**

Install:
```bash
cd apps/web && pnpm add @upstash/ratelimit @upstash/redis
```

**File: `apps/web/src/lib/rate-limit.ts`** (NEW)
```typescript
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { NextRequest, NextResponse } from 'next/server';

const redis = process.env.UPSTASH_REDIS_REST_URL
  ? new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN!,
    })
  : null;

// Tier-specific limiters
const limiters = {
  anonymous: redis ? new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(10, '1m'), prefix: 'rl:anon' }) : null,
  authenticated: redis ? new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(60, '1m'), prefix: 'rl:auth' }) : null,
  upload: redis ? new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(5, '1m'), prefix: 'rl:upload' }) : null,
};

export async function checkRateLimit(
  req: NextRequest,
  identifier: string,
  tier: keyof typeof limiters = 'authenticated',
): Promise<NextResponse | null> {
  const limiter = limiters[tier];
  if (!limiter) return null; // No Redis = no rate limiting (dev mode)

  const { success, limit, remaining, reset } = await limiter.limit(identifier);

  if (!success) {
    return NextResponse.json(
      { error: 'rate_limit_exceeded', message: 'Too many requests' },
      {
        status: 429,
        headers: {
          'X-RateLimit-Limit': limit.toString(),
          'X-RateLimit-Remaining': '0',
          'Retry-After': Math.ceil((reset - Date.now()) / 1000).toString(),
        },
      },
    );
  }
  return null; // Allowed
}
```

**Usage in each route (add to top of POST/PUT handlers):**
```typescript
import { checkRateLimit } from '@/lib/rate-limit';

// Inside handler:
const rateLimitResponse = await checkRateLimit(request, user.id, 'authenticated');
if (rateLimitResponse) return rateLimitResponse;
```

**Env vars to add to `.env.example`:**
```
UPSTASH_REDIS_REST_URL=https://xxx.upstash.io
UPSTASH_REDIS_REST_TOKEN=AX...
```

---

### 1.4 Security Headers in next.config.ts

**Current state:** `apps/web/next.config.ts` only sets COEP/COOP headers for SharedArrayBuffer. The Express middleware (`packages/server/src/middleware/security-headers.ts`) has full CSP/HSTS/X-Frame-Options but these do NOT apply to Next.js routes.

**Implementation: Add all security headers to `next.config.ts`**

**File: `apps/web/next.config.ts`** -- replace `headers()`:
```typescript
async headers() {
  return [
    {
      source: '/(.*)',
      headers: [
        // SharedArrayBuffer requirements
        { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },

        // HSTS -- 1 year, preload-eligible
        { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains; preload' },

        // CSP
        {
          key: 'Content-Security-Policy',
          value: [
            "default-src 'self'",
            "script-src 'self' 'unsafe-eval'",  // unsafe-eval needed for WASM
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: blob: https://*.r2.dev https://cdn.morphaze.com",
            "connect-src 'self' https://api.morphaze.com https://*.r2.cloudflarestorage.com https://*.r2.dev https://*.supabase.co wss://*.supabase.co https://*.ingest.sentry.io https://api.segment.io",
            "worker-src 'self' blob:",
            "child-src 'self' blob:",
            "frame-ancestors 'self' https://*.morphaze.com https://*.vercel.app",
            "base-uri 'self'",
            "form-action 'self'",
            "object-src 'none'",
          ].join('; '),
        },

        // Anti-MIME sniffing
        { key: 'X-Content-Type-Options', value: 'nosniff' },

        // Clickjacking protection
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },

        // XSS legacy
        { key: 'X-XSS-Protection', value: '1; mode=block' },

        // Referrer
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },

        // Permissions policy
        {
          key: 'Permissions-Policy',
          value: 'camera=(self), microphone=(self), geolocation=(), payment=()',
        },
      ],
    },
  ];
},
```

---

### 1.5 CORS Middleware for Next.js

**Current state:** `packages/server/src/middleware/cors.ts` handles CORS for Express. Next.js API routes have no CORS configuration.

**Implementation: Add CORS to `apps/web/src/middleware.ts`** (extend the CSRF middleware above):

```typescript
// Add to the middleware function, before CSRF check:
const ALLOWED_ORIGINS = new Set([
  'https://morphaze.com',
  'https://avatar.morphaze.com',
  'https://avatar.vercel.app',
  'http://localhost:3000',
  'http://localhost:3001',
]);

const origin = request.headers.get('origin');
if (origin) {
  const isAllowed = ALLOWED_ORIGINS.has(origin)
    || origin.endsWith('.morphaze.com')
    || origin.endsWith('.vercel.app');

  if (isAllowed) {
    response.headers.set('Access-Control-Allow-Origin', origin);
    response.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    response.headers.set('Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-API-Key, X-CSRF-Token, X-Correlation-ID');
    response.headers.set('Access-Control-Max-Age', '86400');
  }
}

if (request.method === 'OPTIONS') {
  return new NextResponse(null, { status: 204, headers: response.headers });
}
```

---

### 1.6 File Upload MIME Validation (Magic Bytes)

**Current state:** `apps/web/src/app/api/avatar/restyle/route.ts` checks file size but not MIME type. `fallback/route.ts` has no file validation.

**Implementation:**

**File: `apps/web/src/lib/mime-check.ts`** (NEW)
```typescript
const MAGIC_BYTES: Record<string, Uint8Array[]> = {
  'image/jpeg': [new Uint8Array([0xFF, 0xD8, 0xFF])],
  'image/png': [new Uint8Array([0x89, 0x50, 0x4E, 0x47])],
  'image/webp': [new Uint8Array([0x52, 0x49, 0x46, 0x46])], // RIFF header
  'image/heic': [
    new Uint8Array([0x00, 0x00, 0x00]),  // ftyp box (offset varies)
  ],
};

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Validate a Blob's actual content type by reading magic bytes.
 * Returns the detected MIME type or null if not a valid image.
 */
export async function validateImageMagicBytes(blob: Blob): Promise<string | null> {
  const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());

  for (const [mime, signatures] of Object.entries(MAGIC_BYTES)) {
    if (!ALLOWED_IMAGE_TYPES.has(mime)) continue;
    for (const sig of signatures) {
      if (sig.every((byte, i) => header[i] === byte)) {
        return mime;
      }
    }
  }
  return null;
}
```

**Add to restyle/route.ts and fallback/route.ts after `instanceof Blob` check:**
```typescript
import { validateImageMagicBytes } from '@/lib/mime-check';

const detectedMime = await validateImageMagicBytes(imageFile);
if (!detectedMime) {
  return NextResponse.json(
    { error: 'Invalid image format. Accepted: JPEG, PNG, WebP' },
    { status: 415 }
  );
}
```

---

### 1.7 Privacy Visibility Field

**Current state:** The `Avatar` model in `apps/web/prisma/schema.prisma` has no visibility/privacy field. All avatars are implicitly accessible to their owner but there is no concept of public/unlisted/private for sharing.

**Implementation: Add enum + field to Prisma schema**

Add to `apps/web/prisma/schema.prisma`:
```prisma
enum AvatarVisibility {
  PRIVATE     // Only owner can see (default)
  UNLISTED    // Accessible via direct link, not listed in public galleries
  PUBLIC      // Listed in public galleries, discoverable
}

// Inside model Avatar, after the 'status' field:
  visibility          AvatarVisibility @default(PRIVATE)
```

Then run:
```bash
cd apps/web && npx prisma migrate dev --name add-avatar-visibility
```

**Update `apps/web/src/app/api/avatar/state/route.ts` GET to enforce visibility:**
```typescript
// For non-owner access (e.g., shared links), check visibility:
if (avatar.userId !== currentUser.id) {
  if (avatar.visibility === 'PRIVATE') {
    return NextResponse.json({ error: 'Avatar not found' }, { status: 404 });
  }
}
```

---

### 1.8 Audit Logging with Pino

**Current state:** `packages/server/src/lib/logger.ts` implements a custom JSON logger with correlation IDs. `packages/server/src/lib/security/audit-logger.ts` uses an in-memory array. Neither uses Pino.

**Implementation: Replace custom logger with Pino for production-grade structured logging**

Install:
```bash
cd packages/server && pnpm add pino pino-pretty
cd apps/web && pnpm add pino
```

**File: `packages/server/src/lib/logger.ts`** -- replace contents:
```typescript
import pino from 'pino';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'fatal';

export interface LogContext {
  correlationId?: string;
  tenantId?: string;
  projectId?: string;
  jobId?: string;
  service?: string;
}

const rootLogger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  transport: process.env.NODE_ENV !== 'production'
    ? { target: 'pino-pretty', options: { colorize: true } }
    : undefined,
  formatters: {
    level: (label) => ({ level: label }),
  },
  redact: {
    paths: ['apiKey', 'password', 'secret', 'token', '*.authorization'],
    censor: '[REDACTED]',
  },
  serializers: pino.stdSerializers,
});

export type Logger = pino.Logger;

export function createLogger(defaultContext: LogContext = {}): Logger {
  return rootLogger.child(defaultContext);
}

export { rootLogger };
```

**Update audit-logger.ts to use Pino + persistent storage:**
```typescript
import { createLogger } from '../logger.js';

const auditLog = createLogger({ service: 'security-audit' });

export function logSecurityEvent(entry: Omit<SecurityAuditEntry, 'timestamp'>): void {
  const full = { ...entry, timestamp: new Date().toISOString() };
  auditLog.info(full, `[AUDIT] ${entry.event} ${entry.decision}`);

  // In production: also write to Prisma AuditLog table
  if (process.env.NODE_ENV === 'production') {
    import('../lib/prisma.js').then(({ prisma }) => {
      prisma.auditLog.create({ data: full }).catch(() => {});
    });
  }
}
```

---

### 1.9 Sentry Integration -- Complete Initialization

**Current state:** `packages/server/src/lib/sentry.ts` has `initSentry()` with `@sentry/node`, but:
- `initSentry()` is exported but never called in any entry point
- No `@sentry/nextjs` for the web app
- No browser-side Sentry SDK
- SENTRY_DSN exists in `.env.example`

**Implementation:**

**A. Server package -- call initSentry at startup**

Add to `packages/server/src/index.ts` (top of file, before other exports):
```typescript
import { initSentry } from './lib/sentry.js';
initSentry();
```

**B. Next.js app -- install @sentry/nextjs**

```bash
cd apps/web && pnpm add @sentry/nextjs
```

**File: `apps/web/sentry.client.config.ts`** (NEW)
```typescript
import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NODE_ENV,
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 1.0,
  integrations: [Sentry.browserTracingIntegration()],
});
```

**File: `apps/web/sentry.server.config.ts`** (NEW)
```typescript
import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV,
  tracesSampleRate: 0.1,
});
```

**File: `apps/web/sentry.edge.config.ts`** (NEW)
```typescript
import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: 0.1,
});
```

**Update `apps/web/next.config.ts`:**
```typescript
import { withSentryConfig } from '@sentry/nextjs';

// Wrap the export:
export default withSentryConfig(nextConfig, {
  org: 'morphaze',
  project: 'avatar-web',
  silent: true,
  widenClientFileUpload: true,
  hideSourceMaps: true,
});
```

**Add to `.env.example`:**
```
NEXT_PUBLIC_SENTRY_DSN=https://xxx@yyy.ingest.sentry.io/zzz
```

---

### 1.10 Session Timeout + Key Rotation

**Current state:** `apps/web/src/app/api/avatar/session/route.ts` creates sessions with 1-hour expiry but there is no periodic cleanup cron, no sliding expiry, and no API key rotation mechanism.

**Implementation:**

**A. Session timeout enforcement -- add sliding window to GET validation:**
```typescript
// In session/route.ts GET handler, after finding session:
const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes idle timeout

if (session.lastAccessedAt &&
    Date.now() - session.lastAccessedAt.getTime() > IDLE_TIMEOUT_MS) {
  return NextResponse.json({ error: 'Session timed out due to inactivity' }, { status: 410 });
}

// Update lastAccessedAt (requires schema addition)
await prisma.avatarSession.update({
  where: { token },
  data: { lastAccessedAt: new Date() },
});
```

**B. Add `lastAccessedAt` to Prisma schema:**
```prisma
model AvatarSession {
  // ... existing fields ...
  lastAccessedAt  DateTime? // Sliding timeout tracking
}
```

**C. API Key rotation -- add rotation endpoint and 90-day policy:**

Add Prisma fields:
```prisma
model ApiKey {
  // ... existing fields ...
  rotatedFromId   String?   // Previous key this was rotated from
  rotateAfter     DateTime? // When this key should be rotated
}
```

**File: `packages/server/src/api/keys.ts`** -- add rotation endpoint:
```typescript
// POST /api/keys/rotate
router.post('/rotate', requireApiKey, async (req, res) => {
  const newRawKey = `ak_${generateSecureToken(32)}`;
  const newHash = createHash('sha256').update(newRawKey).digest('hex');

  // Create new key, revoke old one atomically
  const [newKey] = await prisma.$transaction([
    prisma.apiKey.create({
      data: {
        keyHash: newHash,
        orgId: req.orgId,
        projectId: req.projectId,
        permissions: req.permissions,
        rateLimitTier: req.rateLimitTier,
        rotatedFromId: req.apiKeyId,
        rotateAfter: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days
      },
    }),
    prisma.apiKey.update({
      where: { id: req.apiKeyId },
      data: { revokedAt: new Date() },
    }),
  ]);

  res.json({ key: newRawKey, rotateAfter: newKey.rotateAfter });
});
```

---

## 2. Testing Gaps

### 2.1 Unit Tests for Core Packages

**Current state:** 10 test files exist under `tests/` (smoke + security), but zero tests for the core packages: `flame`, `avatar`, `render`, `ml-core`.

**Implementation:**

Install:
```bash
pnpm add -wD vitest @vitest/coverage-v8
```

**Update root `vitest.config.ts`:**
```typescript
import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: [
      'tests/**/*.test.ts',
      'packages/*/src/**/*.test.ts',
      'packages/*/__tests__/**/*.test.ts',
    ],
    testTimeout: 30_000,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'lcov'],
      include: [
        'packages/flame/src/**',
        'packages/avatar/src/**',
        'packages/render/src/**',
        'packages/ml-core/src/**',
        'packages/server/src/**',
      ],
      thresholds: {
        lines: 60,
        functions: 60,
        branches: 50,
        statements: 60,
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
```

**Example test files to create:**

**File: `packages/flame/__tests__/flame-ops.test.ts`**
```typescript
import { describe, it, expect } from 'vitest';
import { rodrigues, lbs } from '../src/flame-ops';

describe('rodrigues', () => {
  it('converts axis-angle [0,0,0] to identity rotation matrix', () => {
    const result = rodrigues(new Float32Array([0, 0, 0]));
    expect(result[0]).toBeCloseTo(1);
    expect(result[4]).toBeCloseTo(1);
    expect(result[8]).toBeCloseTo(1);
  });

  it('handles 90-degree rotation around Y axis', () => {
    const result = rodrigues(new Float32Array([0, Math.PI / 2, 0]));
    expect(result[0]).toBeCloseTo(0, 4);
    expect(result[2]).toBeCloseTo(1, 4);
  });
});

describe('lbs - linear blend skinning', () => {
  it('applies identity weights without deformation', () => {
    // Test with known FLAME vertex/weight data
  });
});
```

**File: `packages/avatar/__tests__/pipeline.test.ts`**
```typescript
import { describe, it, expect, vi } from 'vitest';
import { AvatarPipeline } from '../src/pipeline';

describe('AvatarPipeline', () => {
  it('initializes with default config', () => {
    const pipeline = new AvatarPipeline({ tier: 'QUICK' });
    expect(pipeline).toBeDefined();
  });

  it('rejects invalid tier', () => {
    expect(() => new AvatarPipeline({ tier: 'INVALID' as any }))
      .toThrow();
  });
});
```

**File: `packages/ml-core/__tests__/onnx-loader.test.ts`**
```typescript
import { describe, it, expect, vi } from 'vitest';
import { ONNXSessionManager } from '../src/runtime/onnx-loader';

describe('ONNXSessionManager', () => {
  it('throws when WebGPU not available and no fallback configured', async () => {
    const manager = new ONNXSessionManager({ backend: 'webgpu' });
    // Mock navigator.gpu as undefined
    await expect(manager.loadModel('nonexistent.onnx'))
      .rejects.toThrow();
  });
});
```

---

### 2.2 Integration Tests for API Routes

**File: `tests/integration/api-avatar-state.test.ts`** (NEW)
```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock Prisma
vi.mock('@/lib/prisma', () => ({
  prisma: {
    avatar: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  },
}));

// Mock Supabase
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: vi.fn(() => ({
    auth: {
      getUser: vi.fn(() => ({
        data: { user: { id: 'test-user-id', email: 'test@test.com' } },
      })),
    },
  })),
}));

describe('POST /api/avatar/state', () => {
  it('creates an avatar with valid input', async () => {
    const { POST } = await import('../../apps/web/src/app/api/avatar/state/route');
    const request = new Request('http://localhost/api/avatar/state', {
      method: 'POST',
      body: JSON.stringify({ name: 'Test Avatar', tier: 'QUICK' }),
      headers: { 'Content-Type': 'application/json' },
    });

    // Setup mocks...
    const response = await POST(request as any);
    expect(response.status).toBe(201);
  });

  it('rejects unauthenticated requests', async () => {
    // Override mock to return no user
    const response = await POST(request as any);
    expect(response.status).toBe(401);
  });
});
```

---

### 2.3 E2E Tests (Playwright)

Install:
```bash
pnpm add -wD @playwright/test
```

**File: `playwright.config.ts`** (NEW at root)
```typescript
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['html', { open: 'never' }], ['json', { outputFile: 'reports/e2e-results.json' }]],
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'mobile', use: { ...devices['iPhone 14'] } },
  ],
  webServer: {
    command: 'pnpm dev:web',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
  },
});
```

**File: `tests/e2e/photo-to-avatar.spec.ts`** (NEW)
```typescript
import { test, expect } from '@playwright/test';

test.describe('Photo to Avatar Flow', () => {
  test('uploads a photo and generates an avatar', async ({ page }) => {
    await page.goto('/');

    // Upload photo
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles('tests/fixtures/sample-face.jpg');

    // Wait for FLAME processing
    await expect(page.locator('[data-testid="avatar-preview"]'))
      .toBeVisible({ timeout: 30000 });

    // Verify 3D canvas renders
    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    // Export button should be enabled
    await expect(page.locator('[data-testid="export-button"]'))
      .toBeEnabled();
  });

  test('handles invalid file types gracefully', async ({ page }) => {
    await page.goto('/');
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles('tests/fixtures/not-an-image.txt');

    await expect(page.locator('[data-testid="error-message"]'))
      .toContainText(/invalid/i);
  });
});
```

---

### 2.4 Visual Regression Tests

Install:
```bash
pnpm add -wD @playwright/test pixelmatch pngjs
```

**File: `tests/e2e/visual-regression.spec.ts`** (NEW)
```typescript
import { test, expect } from '@playwright/test';

test.describe('Avatar Rendering Visual Regression', () => {
  test('default avatar matches baseline', async ({ page }) => {
    await page.goto('/editor?demo=true');
    await page.waitForSelector('canvas', { state: 'visible' });
    // Wait for render to stabilize
    await page.waitForTimeout(2000);

    await expect(page).toHaveScreenshot('default-avatar.png', {
      maxDiffPixelRatio: 0.02,  // 2% tolerance for GPU rendering variance
      animations: 'disabled',
    });
  });

  test('hair customization renders correctly', async ({ page }) => {
    await page.goto('/editor?demo=true');
    await page.click('[data-testid="hair-tab"]');
    await page.click('[data-testid="hair-option-1"]');
    await page.waitForTimeout(1000);

    await expect(page).toHaveScreenshot('hair-option-1.png', {
      maxDiffPixelRatio: 0.03,
    });
  });
});
```

---

### 2.5 Accessibility Tests

Install:
```bash
pnpm add -wD @axe-core/playwright
```

**File: `tests/e2e/accessibility.spec.ts`** (NEW)
```typescript
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Accessibility', () => {
  test('home page has no critical a11y violations', async ({ page }) => {
    await page.goto('/');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();

    expect(results.violations.filter(v => v.impact === 'critical')).toHaveLength(0);
  });

  test('avatar editor is keyboard navigable', async ({ page }) => {
    await page.goto('/editor?demo=true');
    const results = await new AxeBuilder({ page })
      .include('[data-testid="editor-panel"]')
      .analyze();

    expect(results.violations.filter(v => v.impact === 'critical')).toHaveLength(0);
  });
});
```

---

### 2.6 Code Coverage (v8 provider, 60%+ target)

Already configured in the updated `vitest.config.ts` above (section 2.1).

**Run coverage:**
```bash
pnpm test:run -- --coverage
```

**Add script to root `package.json`:**
```json
"test:coverage": "vitest run --coverage"
```

---

### 2.7 ESLint + Prettier Setup

**Current state:** No ESLint config at monorepo root. No Prettier config. `apps/web/package.json` has `"lint": "next lint"` but no ESLint config file.

**Implementation:**

Install:
```bash
pnpm add -wD eslint @eslint/js typescript-eslint eslint-plugin-react eslint-plugin-react-hooks prettier eslint-config-prettier
```

**File: `eslint.config.mjs`** (NEW at root)
```javascript
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactPlugin from 'eslint-plugin-react';
import reactHooksPlugin from 'eslint-plugin-react-hooks';
import prettierConfig from 'eslint-config-prettier';

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: {
      react: reactPlugin,
      'react-hooks': reactHooksPlugin,
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'warn',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
    settings: {
      react: { version: 'detect' },
    },
  },
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.next/**',
      '**/vendor/**',
      '**/models/**',
      '**/datasets/**',
    ],
  },
  prettierConfig,
);
```

**File: `.prettierrc`** (NEW at root)
```json
{
  "semi": true,
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100,
  "tabWidth": 2
}
```

**Add to root `package.json` scripts:**
```json
"lint": "eslint . --max-warnings 0",
"format": "prettier --write \"**/*.{ts,tsx,js,json,md}\"",
"format:check": "prettier --check \"**/*.{ts,tsx,js,json,md}\""
```

---

### 2.8 Pre-commit Hooks (Husky + lint-staged)

Install:
```bash
pnpm add -wD husky lint-staged
npx husky init
```

**File: `.husky/pre-commit`** (NEW)
```bash
npx lint-staged
```

**Add to root `package.json`:**
```json
"lint-staged": {
  "*.{ts,tsx}": ["eslint --fix --max-warnings 0", "prettier --write"],
  "*.{js,json,md}": ["prettier --write"]
}
```

**Run to initialize:**
```bash
pnpm exec husky init
echo "npx lint-staged" > .husky/pre-commit
```

---

### 2.9 Bundle Size Monitoring

Install:
```bash
pnpm add -wD @next/bundle-analyzer
```

**Update `apps/web/next.config.ts`:**
```typescript
import bundleAnalyzer from '@next/bundle-analyzer';

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

// Wrap export:
export default withBundleAnalyzer(nextConfig);
```

**File: `scripts/check-bundle-size.sh`** (NEW)
```bash
#!/bin/bash
set -e

cd apps/web
ANALYZE=true pnpm build

# Extract sizes from .next/build-manifest.json
node -e "
  const manifest = require('./.next/build-manifest.json');
  const pages = Object.entries(manifest.pages);
  let totalJS = 0;

  for (const [page, assets] of pages) {
    const jsSize = assets
      .filter(a => a.endsWith('.js'))
      .reduce((sum, a) => {
        const fs = require('fs');
        try { return sum + fs.statSync('.next/' + a).size; }
        catch { return sum; }
      }, 0);
    totalJS += jsSize;
  }

  const totalKB = Math.round(totalJS / 1024);
  console.log('Total JS bundle size:', totalKB, 'KB');

  // Fail if total exceeds 500KB (gzipped approx 150KB)
  if (totalKB > 500) {
    console.error('FAIL: Bundle size exceeds 500KB limit');
    process.exit(1);
  }
  console.log('PASS: Bundle size within limits');
"
```

---

### 2.10 GitHub Actions Workflows

**File: `.github/workflows/ci.yml`** (NEW)
```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

jobs:
  lint:
    name: Lint & Format
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 9
      - uses: actions/setup-node@v4
        with:
          node-version-file: '.nvmrc'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - run: pnpm lint
      - run: pnpm format:check

  typecheck:
    name: TypeScript
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 9
      - uses: actions/setup-node@v4
        with:
          node-version-file: '.nvmrc'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - run: pnpm typecheck

  test:
    name: Unit & Integration Tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 9
      - uses: actions/setup-node@v4
        with:
          node-version-file: '.nvmrc'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - run: pnpm test:coverage
      - name: Upload coverage
        uses: actions/upload-artifact@v4
        with:
          name: coverage
          path: coverage/

  e2e:
    name: E2E Tests
    runs-on: ubuntu-latest
    needs: [lint, typecheck]
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 9
      - uses: actions/setup-node@v4
        with:
          node-version-file: '.nvmrc'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - run: npx playwright install --with-deps chromium
      - run: npx playwright test --project=chromium
      - uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: playwright-report
          path: playwright-report/

  bundle-size:
    name: Bundle Size Check
    runs-on: ubuntu-latest
    needs: [lint, typecheck]
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 9
      - uses: actions/setup-node@v4
        with:
          node-version-file: '.nvmrc'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - run: cd apps/web && pnpm build
      - name: Check bundle size
        run: bash scripts/check-bundle-size.sh
```

---

## 3. Performance Gaps

### 3.1 LOD System (3 Levels)

**Current state:** `packages/render/src/renderer.ts` renders a single detail level. No LOD switching.

**File: `packages/render/src/lod-manager.ts`** (NEW)
```typescript
import * as THREE from 'three';

export enum LODLevel {
  FULL = 0,        // Desktop: full mesh, all textures at 2048
  SIMPLIFIED = 1,  // Tablet: decimated mesh, textures at 1024
  MOBILE = 2,      // Phone: low-poly, textures at 512
}

export interface LODConfig {
  full: { maxVertices: number; textureRes: number };
  simplified: { maxVertices: number; textureRes: number };
  mobile: { maxVertices: number; textureRes: number };
}

const DEFAULT_CONFIG: LODConfig = {
  full: { maxVertices: 50_000, textureRes: 2048 },
  simplified: { maxVertices: 15_000, textureRes: 1024 },
  mobile: { maxVertices: 5_000, textureRes: 512 },
};

export class LODManager {
  private lod: THREE.LOD;
  private currentLevel: LODLevel = LODLevel.FULL;
  private config: LODConfig;

  constructor(config: Partial<LODConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.lod = new THREE.LOD();
  }

  /**
   * Register meshes for each LOD level.
   * Distances are in world units from the camera.
   */
  addLevels(full: THREE.Mesh, simplified: THREE.Mesh, mobile: THREE.Mesh): void {
    this.lod.addLevel(full, 0);         // distance < 3
    this.lod.addLevel(simplified, 3);   // 3 <= distance < 8
    this.lod.addLevel(mobile, 8);       // distance >= 8
  }

  /** Get the LOD group to add to the scene. */
  getLODObject(): THREE.LOD {
    return this.lod;
  }

  /** Force a specific LOD level (e.g., based on device detection). */
  forceLevel(level: LODLevel): void {
    this.currentLevel = level;
    this.lod.levels.forEach((l, i) => {
      l.object.visible = i === level;
    });
  }

  /** Auto-detect best LOD based on device capabilities. */
  static detectOptimalLevel(): LODLevel {
    if (typeof navigator === 'undefined') return LODLevel.FULL;

    const isMobile = /iPhone|iPad|Android/i.test(navigator.userAgent);
    const memoryGB = (navigator as any).deviceMemory ?? 4;
    const cores = navigator.hardwareConcurrency ?? 4;

    if (isMobile || memoryGB <= 2) return LODLevel.MOBILE;
    if (memoryGB <= 4 || cores <= 4) return LODLevel.SIMPLIFIED;
    return LODLevel.FULL;
  }
}
```

---

### 3.2 FPS Monitoring

**File: `packages/render/src/fps-monitor.ts`** (NEW)
```typescript
export interface FPSStats {
  current: number;
  avg: number;
  min: number;
  max: number;
  frameCount: number;
}

export class FPSMonitor {
  private frameTimes: number[] = [];
  private lastFrameTime = 0;
  private readonly windowSize: number;
  private readonly onLowFPS?: (fps: number) => void;
  private readonly lowFPSThreshold: number;

  constructor(options: {
    windowSize?: number;
    lowFPSThreshold?: number;
    onLowFPS?: (fps: number) => void;
  } = {}) {
    this.windowSize = options.windowSize ?? 60;
    this.lowFPSThreshold = options.lowFPSThreshold ?? 24;
    this.onLowFPS = options.onLowFPS;
  }

  /** Call at the start of each requestAnimationFrame callback. */
  tick(): void {
    const now = performance.now();
    if (this.lastFrameTime > 0) {
      const delta = now - this.lastFrameTime;
      this.frameTimes.push(delta);
      if (this.frameTimes.length > this.windowSize) {
        this.frameTimes.shift();
      }

      const currentFPS = 1000 / delta;
      if (currentFPS < this.lowFPSThreshold && this.onLowFPS) {
        this.onLowFPS(currentFPS);
      }
    }
    this.lastFrameTime = now;
  }

  getStats(): FPSStats {
    if (this.frameTimes.length === 0) {
      return { current: 0, avg: 0, min: 0, max: 0, frameCount: 0 };
    }
    const fps = this.frameTimes.map((dt) => 1000 / dt);
    return {
      current: fps[fps.length - 1],
      avg: fps.reduce((a, b) => a + b, 0) / fps.length,
      min: Math.min(...fps),
      max: Math.max(...fps),
      frameCount: fps.length,
    };
  }

  reset(): void {
    this.frameTimes = [];
    this.lastFrameTime = 0;
  }
}
```

---

### 3.3 Dynamic Resolution Scaling

**File: `packages/render/src/dynamic-resolution.ts`** (NEW)
```typescript
import * as THREE from 'three';
import { FPSMonitor } from './fps-monitor';

export class DynamicResolutionScaler {
  private renderer: THREE.WebGLRenderer;
  private fpsMonitor: FPSMonitor;
  private currentScale = 1.0;
  private readonly minScale = 0.5;
  private readonly maxScale = 1.0;
  private readonly targetFPS: number;

  constructor(renderer: THREE.WebGLRenderer, targetFPS = 30) {
    this.renderer = renderer;
    this.targetFPS = targetFPS;

    this.fpsMonitor = new FPSMonitor({
      windowSize: 30,
      lowFPSThreshold: targetFPS * 0.8,
      onLowFPS: () => this.scaleDown(),
    });
  }

  tick(): void {
    this.fpsMonitor.tick();

    const stats = this.fpsMonitor.getStats();
    if (stats.frameCount > 30 && stats.avg > this.targetFPS * 1.2) {
      this.scaleUp();
    }
  }

  private scaleDown(): void {
    this.currentScale = Math.max(this.minScale, this.currentScale - 0.1);
    this.applyScale();
  }

  private scaleUp(): void {
    this.currentScale = Math.min(this.maxScale, this.currentScale + 0.05);
    this.applyScale();
  }

  private applyScale(): void {
    this.renderer.setPixelRatio(window.devicePixelRatio * this.currentScale);
  }

  getCurrentScale(): number {
    return this.currentScale;
  }
}
```

---

### 3.4 Virtualization for Catalogs

**Current state:** Asset catalogs (garments, hair, shoes) render all items. No virtualization.

Install:
```bash
cd apps/web && pnpm add @tanstack/react-virtual
```

**File: `apps/web/src/components/catalog/VirtualizedGrid.tsx`** (NEW)
```tsx
'use client';

import { useVirtualizer } from '@tanstack/react-virtual';
import { useRef } from 'react';

interface CatalogItem {
  id: string;
  name: string;
  thumbnailUrl: string;
  category: string;
}

interface Props {
  items: CatalogItem[];
  columns?: number;
  onSelect: (item: CatalogItem) => void;
}

export function VirtualizedCatalog({ items, columns = 3, onSelect }: Props) {
  const parentRef = useRef<HTMLDivElement>(null);
  const rowCount = Math.ceil(items.length / columns);

  const rowVirtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 160,
    overscan: 3,
  });

  return (
    <div ref={parentRef} style={{ height: '400px', overflow: 'auto' }}>
      <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, position: 'relative' }}>
        {rowVirtualizer.getVirtualItems().map((virtualRow) => {
          const startIdx = virtualRow.index * columns;
          const rowItems = items.slice(startIdx, startIdx + columns);

          return (
            <div
              key={virtualRow.index}
              style={{
                position: 'absolute',
                top: virtualRow.start,
                width: '100%',
                display: 'grid',
                gridTemplateColumns: `repeat(${columns}, 1fr)`,
                gap: '8px',
                padding: '4px',
              }}
            >
              {rowItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => onSelect(item)}
                  className="aspect-square rounded-lg overflow-hidden border hover:ring-2"
                >
                  <img
                    src={item.thumbnailUrl}
                    alt={item.name}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
```

---

### 3.5 Memory Management -- Dispose Patterns

**File: `packages/render/src/memory-manager.ts`** (NEW)
```typescript
import * as THREE from 'three';

/**
 * Centralized GPU resource disposal.
 * Tracks all Three.js resources and provides deterministic cleanup.
 */
export class MemoryManager {
  private textures = new WeakMap<object, THREE.Texture[]>();
  private geometries = new Set<THREE.BufferGeometry>();
  private materials = new Set<THREE.Material>();
  private renderTargets = new Set<THREE.WebGLRenderTarget>();

  trackTexture(owner: object, texture: THREE.Texture): void {
    const existing = this.textures.get(owner) ?? [];
    existing.push(texture);
    this.textures.set(owner, existing);
  }

  trackGeometry(geometry: THREE.BufferGeometry): void {
    this.geometries.add(geometry);
  }

  trackMaterial(material: THREE.Material): void {
    this.materials.add(material);
  }

  trackRenderTarget(target: THREE.WebGLRenderTarget): void {
    this.renderTargets.add(target);
  }

  /** Dispose all resources tracked for a specific owner. */
  disposeOwner(owner: object): void {
    const textures = this.textures.get(owner);
    if (textures) {
      textures.forEach((t) => t.dispose());
      this.textures.delete(owner);
    }
  }

  /** Dispose all tracked resources. Call on scene teardown. */
  disposeAll(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.renderTargets.forEach((rt) => rt.dispose());
    this.geometries.clear();
    this.materials.clear();
    this.renderTargets.clear();
  }

  /** Traverse a scene and dispose everything. */
  static disposeScene(scene: THREE.Scene): void {
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material?.dispose();
        }
      }
    });
    scene.clear();
  }

  /** Get approximate VRAM usage in MB. */
  estimateVRAM(): number {
    let bytes = 0;
    this.geometries.forEach((g) => {
      for (const attr of Object.values(g.attributes)) {
        bytes += (attr as THREE.BufferAttribute).array.byteLength;
      }
    });
    return bytes / (1024 * 1024);
  }
}
```

---

### 3.6 Lazy Loading -- Route-Level Code Splitting

**Implementation: Use Next.js dynamic imports for heavy components**

**File: `apps/web/src/app/editor/page.tsx`** -- use dynamic import:
```tsx
import dynamic from 'next/dynamic';

const AvatarEditor = dynamic(
  () => import('@/components/editor/AvatarEditor'),
  {
    loading: () => <EditorSkeleton />,
    ssr: false, // 3D rendering is client-only
  }
);

const WardrobePanel = dynamic(
  () => import('@/components/wardrobe/WardrobePanel'),
  { loading: () => <PanelSkeleton /> }
);

const ExportDialog = dynamic(
  () => import('@/components/export/ExportDialog'),
  { loading: () => null }  // Only loads when triggered
);
```

**ONNX model lazy loading** -- already partially implemented in `ml-core`, ensure models load on-demand:
```typescript
// In ONNXSessionManager, models should load only when first used
async getSession(modelName: string): Promise<InferenceSession> {
  if (!this.sessions.has(modelName)) {
    const session = await this.loadModel(modelName);
    this.sessions.set(modelName, session);
  }
  return this.sessions.get(modelName)!;
}
```

---

### 3.7 Web Worker Optimization -- SharedArrayBuffer

**Current state:** `next.config.ts` already sets COEP/COOP headers for SharedArrayBuffer support.

**File: `packages/workers/src/shared-buffer-pool.ts`** (NEW)
```typescript
/**
 * SharedArrayBuffer pool for zero-copy data transfer between
 * main thread and ML inference workers.
 *
 * Requires COEP: require-corp + COOP: same-origin headers.
 */
export class SharedBufferPool {
  private pool: SharedArrayBuffer[] = [];
  private readonly bufferSize: number;
  private readonly maxPoolSize: number;

  constructor(bufferSize: number, maxPoolSize = 4) {
    this.bufferSize = bufferSize;
    this.maxPoolSize = maxPoolSize;
  }

  /** Get a buffer from the pool or allocate a new one. */
  acquire(): SharedArrayBuffer {
    if (this.pool.length > 0) {
      return this.pool.pop()!;
    }
    return new SharedArrayBuffer(this.bufferSize);
  }

  /** Return a buffer to the pool. */
  release(buffer: SharedArrayBuffer): void {
    if (this.pool.length < this.maxPoolSize) {
      this.pool.push(buffer);
    }
    // Else: let GC collect it
  }

  /** Check if SharedArrayBuffer is available. */
  static isSupported(): boolean {
    return typeof SharedArrayBuffer !== 'undefined'
      && typeof Atomics !== 'undefined';
  }
}

/**
 * Typed view for FLAME parameter transfer.
 * Layout: [100 shape + 50 expr + 6 pose + 3 cam + 27 light = 186 floats]
 */
export class FLAMESharedBuffer {
  private sab: SharedArrayBuffer;
  readonly shape: Float32Array;
  readonly expr: Float32Array;
  readonly pose: Float32Array;
  readonly cam: Float32Array;
  readonly light: Float32Array;

  constructor(sab?: SharedArrayBuffer) {
    this.sab = sab ?? new SharedArrayBuffer(186 * 4);
    this.shape = new Float32Array(this.sab, 0, 100);
    this.expr = new Float32Array(this.sab, 400, 50);
    this.pose = new Float32Array(this.sab, 600, 6);
    this.cam = new Float32Array(this.sab, 624, 3);
    this.light = new Float32Array(this.sab, 636, 27);
  }

  getBuffer(): SharedArrayBuffer {
    return this.sab;
  }
}
```

---

## 4. Analytics Gaps

### 4.1 Client-Side Segment.js Integration

**Current state:** Server-side Segment is in `packages/server/src/lib/analytics.ts`. No client-side analytics.

Install:
```bash
cd apps/web && pnpm add @segment/analytics-next
```

**File: `apps/web/src/lib/analytics.ts`** (NEW)
```typescript
import { AnalyticsBrowser } from '@segment/analytics-next';

let analytics: AnalyticsBrowser | null = null;

export function getAnalytics(): AnalyticsBrowser | null {
  if (analytics) return analytics;

  const writeKey = process.env.NEXT_PUBLIC_SEGMENT_WRITE_KEY;
  if (!writeKey) return null;

  analytics = AnalyticsBrowser.load({ writeKey });
  return analytics;
}

export function trackEvent(event: string, properties?: Record<string, unknown>): void {
  getAnalytics()?.track(event, properties);
}

export function identifyUser(userId: string, traits?: Record<string, unknown>): void {
  getAnalytics()?.identify(userId, traits);
}

export function trackPage(name?: string, properties?: Record<string, unknown>): void {
  getAnalytics()?.page(name, properties);
}
```

**Add to `.env.example`:**
```
NEXT_PUBLIC_SEGMENT_WRITE_KEY=your_write_key
```

---

### 4.2 Feature Usage Events

**File: `apps/web/src/lib/track-features.ts`** (NEW)
```typescript
import { trackEvent } from './analytics';

export const FeatureEvents = {
  // Wardrobe
  wardrobeOpened: () => trackEvent('Wardrobe Opened'),
  garmentApplied: (id: string, category: string) =>
    trackEvent('Garment Applied', { garmentId: id, category }),
  garmentRemoved: (id: string) =>
    trackEvent('Garment Removed', { garmentId: id }),

  // Hair
  hairChanged: (styleId: string) =>
    trackEvent('Hair Changed', { styleId }),
  hairColorChanged: (color: string) =>
    trackEvent('Hair Color Changed', { color }),

  // Export
  exportStarted: (format: 'glb' | 'vrm' | 'fbx') =>
    trackEvent('Export Started', { format }),
  exportCompleted: (format: string, sizeBytes: number, durationMs: number) =>
    trackEvent('Export Completed', { format, sizeBytes, durationMs }),
  exportFailed: (format: string, error: string) =>
    trackEvent('Export Failed', { format, error }),

  // Scene
  sceneBackgroundChanged: (type: string) =>
    trackEvent('Scene Background Changed', { type }),
  sceneLightingChanged: (preset: string) =>
    trackEvent('Scene Lighting Changed', { preset }),
  cameraAngleChanged: (preset: string) =>
    trackEvent('Camera Angle Changed', { preset }),

  // Avatar creation
  avatarCreationStarted: (tier: string, inputMode: string) =>
    trackEvent('Avatar Creation Started', { tier, inputMode }),
  avatarCreationCompleted: (tier: string, durationMs: number) =>
    trackEvent('Avatar Creation Completed', { tier, durationMs }),
  avatarCreationFailed: (tier: string, error: string) =>
    trackEvent('Avatar Creation Failed', { tier, error }),

  // ML inference
  inferenceStarted: (model: string, backend: 'webgpu' | 'wasm' | 'server') =>
    trackEvent('ML Inference Started', { model, backend }),
  inferenceCompleted: (model: string, backend: string, durationMs: number) =>
    trackEvent('ML Inference Completed', { model, backend, durationMs }),
};
```

---

### 4.3 Error Monitoring (Sentry Browser SDK)

Already covered in section 1.9 above. The `@sentry/nextjs` integration handles both server and browser.

**Additionally, add error boundary tracking:**

**File: `apps/web/src/components/ErrorBoundary.tsx`** (NEW)
```tsx
'use client';

import * as Sentry from '@sentry/nextjs';
import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    Sentry.captureException(error, {
      contexts: { react: { componentStack: info.componentStack } },
    });
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? (
        <div className="p-8 text-center">
          <h2 className="text-xl font-semibold">Something went wrong</h2>
          <p className="mt-2 text-gray-500">We have been notified and are working on a fix.</p>
          <button
            onClick={() => this.setState({ hasError: false })}
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded"
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
```

---

### 4.4 Web Vitals Tracking

**File: `apps/web/src/lib/web-vitals.ts`** (NEW)
```typescript
import { onCLS, onFID, onLCP, onFCP, onTTFB, onINP } from 'web-vitals';
import { trackEvent } from './analytics';

export function reportWebVitals(): void {
  const sendVital = (metric: { name: string; value: number; rating: string; id: string }) => {
    trackEvent('Web Vital', {
      name: metric.name,
      value: Math.round(metric.name === 'CLS' ? metric.value * 1000 : metric.value),
      rating: metric.rating,
      metricId: metric.id,
    });
  };

  onCLS(sendVital);
  onFID(sendVital);
  onLCP(sendVital);
  onFCP(sendVital);
  onTTFB(sendVital);
  onINP(sendVital);
}
```

Install:
```bash
cd apps/web && pnpm add web-vitals
```

**Initialize in root layout:**
```tsx
// apps/web/src/app/layout.tsx
'use client';
import { useEffect } from 'react';

useEffect(() => {
  import('@/lib/web-vitals').then(({ reportWebVitals }) => reportWebVitals());
}, []);
```

---

### 4.5 Post-Download Rating UI

**File: `apps/web/src/components/export/PostDownloadRating.tsx`** (NEW)
```tsx
'use client';

import { useState } from 'react';
import { trackEvent } from '@/lib/analytics';

interface Props {
  avatarId: string;
  exportFormat: string;
  onClose: () => void;
}

export function PostDownloadRating({ avatarId, exportFormat, onClose }: Props) {
  const [rating, setRating] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const submit = () => {
    if (rating === null) return;

    trackEvent('Avatar Export Rated', {
      avatarId,
      exportFormat,
      rating,
      feedback: feedback.trim() || undefined,
    });

    // Persist to API
    fetch('/api/avatar/rating', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ avatarId, rating, feedback, exportFormat }),
    }).catch(() => {});

    setSubmitted(true);
    setTimeout(onClose, 1500);
  };

  if (submitted) {
    return (
      <div className="p-4 text-center">
        <p className="text-lg font-medium">Thank you for your feedback!</p>
      </div>
    );
  }

  return (
    <div className="p-6 bg-white rounded-xl shadow-lg max-w-sm">
      <h3 className="text-lg font-semibold">How was your avatar?</h3>
      <p className="text-sm text-gray-500 mt-1">Rate the quality of your exported avatar</p>

      <div className="flex gap-2 mt-4 justify-center">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            onClick={() => setRating(star)}
            className={`text-3xl transition-transform ${
              rating && star <= rating ? 'text-yellow-400 scale-110' : 'text-gray-300'
            }`}
            aria-label={`Rate ${star} stars`}
          >
            *
          </button>
        ))}
      </div>

      {rating && rating <= 3 && (
        <textarea
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="What could be improved?"
          className="mt-3 w-full border rounded-lg p-2 text-sm"
          rows={2}
        />
      )}

      <div className="flex gap-2 mt-4">
        <button onClick={onClose} className="flex-1 px-3 py-2 text-sm text-gray-600 border rounded-lg">
          Skip
        </button>
        <button
          onClick={submit}
          disabled={rating === null}
          className="flex-1 px-3 py-2 text-sm text-white bg-blue-600 rounded-lg disabled:opacity-50"
        >
          Submit
        </button>
      </div>
    </div>
  );
}
```

---

## 5. Dependency Summary

### New dependencies for `apps/web/package.json`

```json
{
  "dependencies": {
    "@sentry/nextjs": "^8.0.0",
    "@segment/analytics-next": "^1.70.0",
    "@tanstack/react-virtual": "^3.8.0",
    "@upstash/ratelimit": "^2.0.0",
    "@upstash/redis": "^1.34.0",
    "web-vitals": "^4.2.0",
    "zod": "^3.23.0"
  },
  "devDependencies": {
    "@next/bundle-analyzer": "^15.2.0"
  }
}
```

### New dependencies for root `package.json`

```json
{
  "devDependencies": {
    "@playwright/test": "^1.46.0",
    "@axe-core/playwright": "^4.9.0",
    "@vitest/coverage-v8": "^3.2.0",
    "eslint": "^9.0.0",
    "@eslint/js": "^9.0.0",
    "typescript-eslint": "^8.0.0",
    "eslint-plugin-react": "^7.35.0",
    "eslint-plugin-react-hooks": "^5.0.0",
    "eslint-config-prettier": "^10.0.0",
    "prettier": "^3.3.0",
    "husky": "^9.1.0",
    "lint-staged": "^15.2.0"
  }
}
```

### New dependencies for `packages/server/package.json`

```json
{
  "dependencies": {
    "pino": "^9.0.0"
  },
  "devDependencies": {
    "pino-pretty": "^11.0.0"
  }
}
```

---

## 6. CI/CD Integration

### Full workflow matrix

| Workflow | Trigger | Jobs |
|---|---|---|
| `.github/workflows/ci.yml` (NEW) | push/PR to main | lint, typecheck, test+coverage, e2e, bundle-size |
| `.github/workflows/browser-first-guard.yml` (existing) | push/PR to main | boundary-check, config-validation, smoke-tests, bundle-check |
| `.github/workflows/blender-worker.yml` (existing) | changes to scripts/blender, docker/blender-worker | Docker build/push |

### Root `package.json` scripts (final)

```json
{
  "scripts": {
    "dev": "turbo dev",
    "build": "turbo build",
    "lint": "eslint . --max-warnings 0",
    "typecheck": "turbo typecheck",
    "format": "prettier --write \"**/*.{ts,tsx,js,json,md}\"",
    "format:check": "prettier --check \"**/*.{ts,tsx,js,json,md}\"",
    "dev:web": "cd apps/web && next dev",
    "build:web": "cd apps/web && next build",
    "test": "vitest",
    "test:run": "vitest run",
    "test:coverage": "vitest run --coverage",
    "test:smoke": "vitest run tests/smoke",
    "test:e2e": "playwright test",
    "test:e2e:ui": "playwright test --ui",
    "prepare": "husky"
  }
}
```

### Env vars to add to `.env.example`

```
# Rate Limiting (Upstash Redis)
UPSTASH_REDIS_REST_URL=https://xxx.upstash.io
UPSTASH_REDIS_REST_TOKEN=AX...

# Client-side analytics
NEXT_PUBLIC_SEGMENT_WRITE_KEY=your_write_key
NEXT_PUBLIC_SENTRY_DSN=https://xxx@yyy.ingest.sentry.io/zzz
```

---

## Implementation Priority Order

### Phase 1: Security (Week 1) -- BLOCK PRODUCTION

1. Security headers in `next.config.ts` (1.4) -- 30 minutes
2. CSRF middleware (1.1) -- 2 hours
3. Input validation on API routes (1.2) -- 3 hours
4. File upload MIME validation (1.6) -- 1 hour
5. Sentry complete init (1.9) -- 2 hours
6. Rate limiting (1.3) -- 2 hours

### Phase 2: Security + Testing Foundation (Week 2)

7. CORS middleware (1.5) -- 1 hour
8. Privacy visibility field (1.7) -- 1 hour
9. Pino audit logging (1.8) -- 3 hours
10. Session timeout + key rotation (1.10) -- 3 hours
11. ESLint + Prettier + Husky (2.7, 2.8) -- 2 hours
12. CI workflow (2.10) -- 2 hours

### Phase 3: Testing (Weeks 3-4)

13. Core package unit tests (2.1) -- 5 days
14. API integration tests (2.2) -- 2 days
15. E2E tests (2.3) -- 3 days
16. Visual regression + accessibility (2.4, 2.5) -- 2 days
17. Coverage enforcement (2.6) -- 1 hour
18. Bundle size monitoring (2.9) -- 2 hours

### Phase 4: Performance + Analytics (Weeks 5-6)

19. LOD system (3.1) -- 3 days
20. FPS monitor + dynamic resolution (3.2, 3.3) -- 2 days
21. Virtualization (3.4) -- 1 day
22. Memory management (3.5) -- 2 days
23. Lazy loading (3.6) -- 1 day
24. SharedArrayBuffer worker pool (3.7) -- 2 days
25. Client analytics + web vitals (4.1, 4.2, 4.4) -- 2 days
26. Feature events + post-download rating (4.2, 4.5) -- 1 day
