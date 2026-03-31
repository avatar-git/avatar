/**
 * Request Context Middleware — Builds EventContext from every incoming request.
 *
 * Extracts identity from auth middleware, SDK metadata from headers,
 * geo info from IP (consent-gated), and generates correlation IDs.
 *
 * Must run AFTER auth middleware (needs req.orgId, req.apiKeyId).
 */

import type { Request, Response, NextFunction } from 'express';
import { generateCorrelationId, isEUCountry, type EventContext } from '../lib/event-context.js';

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      ctx: EventContext;
    }
  }
}

export function contextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const authReq = req as any; // From auth middleware

  const ctx: EventContext = {
    // Identity (from auth middleware)
    orgId: authReq.orgId ?? 'anonymous',
    projectId: authReq.projectId ?? 'default',
    apiKeyId: authReq.apiKeyId ?? 'none',

    // Session (from request body or params)
    sessionId: req.body?.sessionId ?? req.params?.sessionId,
    jobId: req.body?.jobId ?? req.params?.id,

    // Correlation ID (from header or generated)
    correlationId:
      (req.headers['x-correlation-id'] as string) ?? generateCorrelationId(),

    // Platform (from SDK headers)
    tier: req.body?.outputTier ?? req.body?.tier ?? 'standard',
    mode: req.body?.mode ?? 'standard',
    captureMode: req.headers['x-capture-mode'] as string,
    sdkType: (req.headers['x-sdk-type'] as string) ?? 'api',
    sdkVersion: (req.headers['x-sdk-version'] as string) ?? 'unknown',

    // Timing
    timestamp: new Date().toISOString(),

    // Consent (from SDK header)
    analyticsConsent: (req.headers['x-consent-analytics'] as string) === 'true',

    // Metering (set by rate-limit/quota middleware later)
    isBillable: false,
  };

  // Geo extraction (consent-gated for EU)
  const hasConsent = ctx.analyticsConsent;

  // Geo is extracted from Cloudflare headers (CF-IPCountry, cf-region, cf-city, cf-timezone).
  // These are real values injected by Cloudflare on every request when deployed behind CF.
  // No MaxMind or IP lookup is needed — Cloudflare provides this natively.
  const cfCountry = req.headers['cf-ipcountry'] as string;
  if (cfCountry) {
    const isEU = isEUCountry(cfCountry);

    // Always record country (not PII). City/region/company only with consent.
    ctx.geo = {
      country: cfCountry,
      isEU,
      ...(hasConsent || !isEU
        ? {
            region: req.headers['cf-region'] as string,
            city: req.headers['cf-city'] as string,
            timezone: req.headers['cf-timezone'] as string,
          }
        : {}),
    };
  }

  req.ctx = ctx;

  // Propagate correlation ID to response for client-side tracing
  res.setHeader('X-Correlation-ID', ctx.correlationId);

  // Track request start time for duration calculation
  const startTime = Date.now();
  res.on('finish', () => {
    ctx.requestDurationMs = Date.now() - startTime;
  });

  next();
}
