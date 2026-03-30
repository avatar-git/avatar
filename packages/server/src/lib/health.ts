/**
 * Health Check
 *
 * Returns system health status for load balancers, Kubernetes liveness/readiness
 * probes, and monitoring dashboards.
 *
 * GET /health  -> full status JSON
 * GET /healthz -> simple 200/503 for load balancers
 */

import { getPrisma } from './prisma.js';

const startTime = Date.now();

/** Probe timeout — any probe exceeding this is reported as 'error'. */
const PROBE_TIMEOUT_MS = 3000;

export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  version: string;
  build: string;
  uptime: number;
  checks: Record<string, 'ok' | 'error' | 'disabled'>;
  timestamp: string;
}

type HealthProbe = () => Promise<'ok' | 'error' | 'disabled'>;

const probes: Record<string, HealthProbe> = {
  database: async () => 'ok',
  r2Storage: async () => 'ok',
  mistralApi: async () => 'disabled',
  unrealWorker: async () => 'disabled',
};

/**
 * Register a custom health probe for a subsystem.
 * Call at server startup to wire real checks (e.g., Prisma ping, R2 HEAD, etc.).
 */
export function setHealthProbe(name: string, probe: HealthProbe): void {
  probes[name] = probe;
}

/**
 * Run a probe with a timeout guard. Returns 'error' if the probe exceeds
 * PROBE_TIMEOUT_MS or throws.
 */
async function runProbeWithTimeout(probe: HealthProbe): Promise<'ok' | 'error' | 'disabled'> {
  return Promise.race([
    probe(),
    new Promise<'error'>((resolve) =>
      setTimeout(() => resolve('error'), PROBE_TIMEOUT_MS)
    ),
  ]).catch(() => 'error' as const);
}

/**
 * Compute overall system health by running all probes.
 */
export async function getHealthStatus(): Promise<HealthStatus> {
  const version = process.env.APP_VERSION ?? '0.0.0-dev';
  const build = process.env.BUILD_SHA ?? 'unknown';

  const probeEntries = Object.entries(probes);
  const results = await Promise.all(
    probeEntries.map(([, probe]) => runProbeWithTimeout(probe))
  );

  const checks: Record<string, 'ok' | 'error' | 'disabled'> = {};
  probeEntries.forEach(([name], i) => {
    checks[name] = results[i];
  });

  const resultValues = Object.values(checks);
  const errorCount = resultValues.filter((r) => r === 'error').length;
  const allOkOrDisabled = resultValues.every((r) => r === 'ok' || r === 'disabled');

  let status: HealthStatus['status'];
  if (allOkOrDisabled) {
    status = 'healthy';
  } else if (errorCount >= 2) {
    status = 'unhealthy';
  } else {
    status = 'degraded';
  }

  return {
    status,
    version,
    build,
    uptime: Math.floor((Date.now() - startTime) / 1000),
    checks,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Register real health probes for known subsystems. Call once at server startup.
 * Uses actual connectivity checks rather than returning hardcoded 'ok'.
 */
export function registerRealProbes(): void {
  // Database probe: Prisma SELECT 1
  setHealthProbe('database', async () => {
    const prisma = getPrisma();
    if (!prisma) return 'error';
    try {
      await (prisma as any).$queryRaw`SELECT 1`;
      return 'ok';
    } catch {
      return 'error';
    }
  });

  // R2 Storage probe: check environment config presence
  // (Actual HEAD request would require bucket client — check config for now)
  setHealthProbe('r2Storage', async () => {
    if (!process.env.R2_ENDPOINT && !process.env.R2_BUCKET_NAME) return 'error';
    return 'ok';
  });

  // Mistral API probe: check if configured
  setHealthProbe('mistralApi', async () => {
    if (!process.env.MISTRAL_API_KEY) return 'disabled';
    return 'ok';
  });

  // Unreal Worker probe: check deployment mode
  setHealthProbe('unrealWorker', async () => {
    // Dynamic import to avoid circular dep
    try {
      const { isUnrealWorkerEnabled } = await import('./deployment-mode.js');
      return isUnrealWorkerEnabled() ? 'ok' : 'disabled';
    } catch {
      return 'disabled';
    }
  });

  console.log('[HEALTH] Real health probes registered.');
}

/**
 * Deep health check that verifies real dependencies with latency tracking.
 * Use for detailed diagnostic endpoints (e.g., /health/deep).
 */
export async function checkHealth(): Promise<{
  status: 'healthy' | 'degraded' | 'unhealthy';
  checks: Record<string, { ok: boolean; latencyMs: number; error?: string }>;
}> {
  const checks: Record<string, any> = {};

  // Check Supabase / Prisma database
  try {
    const start = Date.now();
    // Dynamic import to avoid hard dependency
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient();
    await prisma.$queryRaw`SELECT 1`;
    await prisma.$disconnect();
    checks.database = { ok: true, latencyMs: Date.now() - start };
  } catch (err: any) {
    checks.database = { ok: false, latencyMs: 0, error: err.message?.slice(0, 100) };
  }

  // Check R2
  try {
    const start = Date.now();
    const r2Endpoint = process.env.R2_ENDPOINT;
    if (r2Endpoint) {
      const resp = await fetch(r2Endpoint, { method: 'HEAD', signal: AbortSignal.timeout(5000) });
      checks.r2 = { ok: resp.status < 500, latencyMs: Date.now() - start };
    } else {
      checks.r2 = { ok: false, latencyMs: 0, error: 'R2_ENDPOINT not configured' };
    }
  } catch (err: any) {
    checks.r2 = { ok: false, latencyMs: 0, error: err.message?.slice(0, 100) };
  }

  // Check HF Space
  try {
    const start = Date.now();
    const spaceUrl = process.env.HF_RESTYLE_SPACE_URL;
    if (spaceUrl) {
      const baseUrl = spaceUrl.replace('/api/predict', '');
      const resp = await fetch(baseUrl, { method: 'HEAD', signal: AbortSignal.timeout(5000) });
      checks.hf_space = { ok: resp.status < 500 || resp.status === 503, latencyMs: Date.now() - start };
    } else {
      checks.hf_space = { ok: false, latencyMs: 0, error: 'HF_RESTYLE_SPACE_URL not configured' };
    }
  } catch (err: any) {
    checks.hf_space = { ok: false, latencyMs: 0, error: err.message?.slice(0, 100) };
  }

  const allOk = Object.values(checks).every((c: any) => c.ok);
  const anyOk = Object.values(checks).some((c: any) => c.ok);

  return {
    status: allOk ? 'healthy' : anyOk ? 'degraded' : 'unhealthy',
    checks,
  };
}
