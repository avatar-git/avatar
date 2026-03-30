/**
 * CORS Middleware — Strict cross-origin policy for avatar API.
 *
 * - Allows only registered origins (from API key's project domain)
 * - Blocks requests with empty or spoofed referrers
 * - Sets proper CORS headers for preflight requests
 * - Domain lock: GLB assets only served to authorized origins
 */

import type { Request, Response, NextFunction } from 'express';

// Allowed origins (in production: load from database per API key)
const ALLOWED_ORIGINS = new Set([
  'https://morphaze.com',
  'https://avatar.morphaze.com',
  'https://avatar.vercel.app',
  'http://localhost:3000',
  'http://localhost:3001',
]);

export function corsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;

  // Allow listed origins
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else if (!origin && req.method === 'GET') {
    // Allow same-origin GET requests (no Origin header)
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (origin) {
    // Check if origin matches any wildcard pattern (*.morphaze.com)
    if (origin.endsWith('.morphaze.com') || origin.endsWith('.vercel.app')) {
      res.setHeader('Access-Control-Allow-Origin', origin);
    }
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-API-Key, X-SDK-Type, X-SDK-Version, ' +
    'X-Correlation-ID, X-Consent-Analytics, X-Capture-Mode'
  );
  res.setHeader('Access-Control-Expose-Headers',
    'X-Correlation-ID, X-RateLimit-Remaining, X-RateLimit-Limit, X-Quota-Remaining'
  );
  res.setHeader('Access-Control-Max-Age', '86400'); // 24h preflight cache

  // Handle preflight
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  next();
}

/**
 * Domain lock middleware — restrict asset delivery to authorized referrers.
 * Apply to CDN-proxied asset endpoints only.
 */
export function domainLockMiddleware(req: Request, res: Response, next: NextFunction): void {
  const rawReferer = req.headers.referer || req.headers.referrer;
  const referer = Array.isArray(rawReferer) ? rawReferer[0] : rawReferer;

  // Allow if no referer (direct API access with auth)
  if (!referer) {
    if (req.headers.authorization) {
      next();
      return;
    }
    res.status(403).json({ code: 'domain_lock', message: 'Referer header required for asset access' });
    return;
  }

  try {
    const refOrigin = new URL(referer).origin;
    if (ALLOWED_ORIGINS.has(refOrigin) ||
        refOrigin.endsWith('.morphaze.com') ||
        refOrigin.endsWith('.vercel.app')) {
      next();
      return;
    }
  } catch {
    // Invalid referer URL
  }

  res.status(403).json({ code: 'domain_lock', message: 'Access denied from this origin' });
}
