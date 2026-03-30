/**
 * Health & Metrics API
 *
 * GET /health   — Full health status JSON with dependency probes
 * GET /healthz  — Minimal liveness check (200/503) for load balancers
 * GET /metrics  — Prometheus text format or JSON metrics snapshot
 *
 * These endpoints are unauthenticated — they must be safe for public access.
 * Sensitive diagnostic details should NOT be included in public responses.
 */

import { Router, Request, Response } from 'express';
import { getHealthStatus } from '../lib/health.js';
import { metrics } from '../lib/metrics.js';

export const healthRouter = Router();

/**
 * GET /health
 * Full structured health check with dependency status.
 */
healthRouter.get('/health', async (_req: Request, res: Response) => {
  const health = await getHealthStatus();

  const httpStatus = health.status === 'unhealthy' ? 503 : 200;
  res.status(httpStatus).json(health);
});

/**
 * GET /healthz
 * Minimal liveness probe for load balancers and Kubernetes.
 * Returns 200 if the process is alive, 503 if critical dependencies are down.
 */
healthRouter.get('/healthz', async (_req: Request, res: Response) => {
  const health = await getHealthStatus();

  if (health.status === 'unhealthy') {
    res.status(503).send('unhealthy');
  } else {
    res.status(200).send('ok');
  }
});

/**
 * GET /metrics
 * Returns metrics in Prometheus text exposition format (default)
 * or JSON if Accept header requests it.
 */
healthRouter.get('/metrics', (_req: Request, res: Response) => {
  const accept = _req.headers.accept ?? '';

  if (accept.includes('application/json')) {
    res.json(metrics.getMetrics());
  } else {
    // Prometheus text format (default for scrapers)
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.send(metrics.toPrometheus());
  }
});
