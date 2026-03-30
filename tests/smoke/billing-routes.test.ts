/**
 * Smoke tests for billing API routes.
 *
 * Verifies:
 *   - billing.ts exports a Router
 *   - Router has checkout, webhook, usage, plans endpoints
 *   - Gracefully handles missing Stripe configuration (503 not crash)
 *   - .env.example contains STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET
 */
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// Suppress Stripe warning logs during tests
vi.spyOn(console, 'warn').mockImplementation(() => {});

describe('Billing Routes (packages/server/src/api/billing.ts)', () => {
  let billingRouter: any;

  beforeAll(async () => {
    // Ensure STRIPE_SECRET_KEY is NOT set so we test the unconfigured path
    delete process.env.STRIPE_SECRET_KEY;
    const mod = await import('../../packages/server/src/api/billing.js');
    billingRouter = mod.billingRouter;
  });

  // -----------------------------------------------------------------------
  // Structural checks
  // -----------------------------------------------------------------------

  it('exports a billingRouter', () => {
    expect(billingRouter).toBeDefined();
    // Express Router instances have a .stack property containing route layers
    expect(billingRouter.stack).toBeDefined();
    expect(Array.isArray(billingRouter.stack)).toBe(true);
  });

  it('has a POST /billing/checkout route', () => {
    const routes = extractRoutes(billingRouter);
    const match = routes.find((r) => r.method === 'post' && r.path === '/billing/checkout');
    expect(match).toBeDefined();
  });

  it('has a POST /billing/webhook route', () => {
    const routes = extractRoutes(billingRouter);
    const match = routes.find((r) => r.method === 'post' && r.path === '/billing/webhook');
    expect(match).toBeDefined();
  });

  it('has a GET /billing/usage route', () => {
    const routes = extractRoutes(billingRouter);
    const match = routes.find((r) => r.method === 'get' && r.path === '/billing/usage');
    expect(match).toBeDefined();
  });

  it('has a GET /billing/plans route', () => {
    const routes = extractRoutes(billingRouter);
    const match = routes.find((r) => r.method === 'get' && r.path === '/billing/plans');
    expect(match).toBeDefined();
  });

  // -----------------------------------------------------------------------
  // 503 graceful degradation (Stripe not configured)
  // -----------------------------------------------------------------------

  it('POST /billing/checkout returns 503 when Stripe is not configured', async () => {
    delete process.env.STRIPE_SECRET_KEY;

    const { status, body } = await simulateRequest(billingRouter, 'POST', '/billing/checkout', {
      planId: 'pro',
      successUrl: 'https://example.com/success',
      cancelUrl: 'https://example.com/cancel',
    });

    expect(status).toBe(503);
    expect(body.code).toBe('billing_unavailable');
  });

  it('POST /billing/webhook returns 503 when Stripe is not configured', async () => {
    delete process.env.STRIPE_SECRET_KEY;

    const { status, body } = await simulateRequest(
      billingRouter,
      'POST',
      '/billing/webhook',
      Buffer.from('{}'),
      { 'stripe-signature': 'test_sig' },
    );

    expect(status).toBe(503);
    expect(body.code).toBe('billing_unavailable');
  });

  it('GET /billing/plans returns plan list even without Stripe', async () => {
    delete process.env.STRIPE_SECRET_KEY;

    const { status, body } = await simulateRequest(billingRouter, 'GET', '/billing/plans');

    expect(status).toBe(200);
    expect(body.plans).toBeDefined();
    expect(Array.isArray(body.plans)).toBe(true);
    expect(body.plans.length).toBeGreaterThan(0);
    // Should include the default plans
    const planIds = body.plans.map((p: any) => p.id);
    expect(planIds).toContain('free');
    expect(planIds).toContain('pro');
  });

  it('GET /billing/usage returns quota info even without Stripe', async () => {
    delete process.env.STRIPE_SECRET_KEY;

    const { status, body } = await simulateRequest(billingRouter, 'GET', '/billing/usage');

    expect(status).toBe(200);
    expect(body).toHaveProperty('orgId');
    expect(body).toHaveProperty('planId');
    expect(body).toHaveProperty('periodStart');
    expect(body).toHaveProperty('periodEnd');
    expect(body).toHaveProperty('avatarsCreated');
    expect(body).toHaveProperty('avatarsLimit');
  });
});

// ---------------------------------------------------------------------------
// .env.example validation
// ---------------------------------------------------------------------------

describe('.env.example Stripe configuration', () => {
  let envContent: string;

  beforeAll(() => {
    const envPath = path.resolve(__dirname, '../../.env.example');
    envContent = readFileSync(envPath, 'utf-8');
  });

  it('contains STRIPE_SECRET_KEY', () => {
    expect(envContent).toContain('STRIPE_SECRET_KEY=');
  });

  it('contains STRIPE_WEBHOOK_SECRET', () => {
    expect(envContent).toContain('STRIPE_WEBHOOK_SECRET=');
  });

  it('contains NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY', () => {
    expect(envContent).toContain('NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=');
  });

  it('contains STRIPE_PRO_PRICE_ID', () => {
    expect(envContent).toContain('STRIPE_PRO_PRICE_ID=');
  });

  it('contains STRIPE_ENTERPRISE_PRICE_ID', () => {
    expect(envContent).toContain('STRIPE_ENTERPRISE_PRICE_ID=');
  });

  it('marks STRIPE_SECRET_KEY as REQUIRED', () => {
    // The comment above STRIPE_SECRET_KEY should indicate it is required
    const lines = envContent.split('\n');
    const keyLineIdx = lines.findIndex((l) => l.startsWith('STRIPE_SECRET_KEY='));
    expect(keyLineIdx).toBeGreaterThan(0);
    // Check that a preceding comment line mentions REQUIRED
    const precedingLines = lines.slice(Math.max(0, keyLineIdx - 3), keyLineIdx).join('\n');
    expect(precedingLines).toMatch(/REQUIRED/i);
  });

  it('marks STRIPE_WEBHOOK_SECRET as REQUIRED', () => {
    const lines = envContent.split('\n');
    const keyLineIdx = lines.findIndex((l) => l.startsWith('STRIPE_WEBHOOK_SECRET='));
    expect(keyLineIdx).toBeGreaterThan(0);
    const precedingLines = lines.slice(Math.max(0, keyLineIdx - 3), keyLineIdx).join('\n');
    expect(precedingLines).toMatch(/REQUIRED/i);
  });
});

// ===========================================================================
// Test Helpers — Lightweight Express Router invocation without supertest
// ===========================================================================

interface RouteInfo {
  method: string;
  path: string;
}

/** Extract route definitions from an Express Router. */
function extractRoutes(router: any): RouteInfo[] {
  const routes: RouteInfo[] = [];
  for (const layer of router.stack) {
    if (layer.route) {
      const methods = Object.keys(layer.route.methods);
      for (const method of methods) {
        routes.push({ method, path: layer.route.path });
      }
    }
  }
  return routes;
}

/**
 * Simulate an HTTP request against an Express Router without starting a server.
 * Creates minimal req/res mocks that satisfy Express handler expectations.
 */
async function simulateRequest(
  router: any,
  method: string,
  urlPath: string,
  body?: any,
  headers?: Record<string, string>,
): Promise<{ status: number; body: any }> {
  return new Promise((resolve) => {
    let statusCode = 200;
    let responseBody: any = {};

    const req: any = {
      method: method.toUpperCase(),
      url: urlPath,
      path: urlPath,
      baseUrl: '',
      headers: {
        'content-type': 'application/json',
        ...headers,
      },
      body: body ?? {},
      params: {},
      query: {},
      ctx: {},
      get(name: string) {
        return this.headers[name.toLowerCase()];
      },
      app: { get: () => null },
    };

    const res: any = {
      statusCode: 200,
      _headers: {} as Record<string, string>,
      status(code: number) {
        statusCode = code;
        this.statusCode = code;
        return this;
      },
      json(data: any) {
        responseBody = data;
        resolve({ status: statusCode, body: responseBody });
      },
      send(data: any) {
        responseBody = data;
        resolve({ status: statusCode, body: responseBody });
      },
      setHeader(key: string, val: string) {
        this._headers[key.toLowerCase()] = val;
      },
    };

    // Use Express router.handle to dispatch
    router.handle(req, res, (err?: any) => {
      if (err) {
        resolve({ status: 500, body: { error: err.message } });
      } else {
        // No route matched
        resolve({ status: 404, body: { error: 'not found' } });
      }
    });
  });
}
