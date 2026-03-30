/**
 * Security Headers Middleware — CSP, HSTS, anti-sniffing.
 *
 * #393: Content Security Policy
 * #394: HTTP Strict Transport Security
 *
 * Compatible with helmet but zero-dependency implementation.
 */

import type { Request, Response, NextFunction } from 'express';

export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  // #394: HSTS — force HTTPS for 1 year, include subdomains, preload-eligible
  res.setHeader(
    'Strict-Transport-Security',
    'max-age=31536000; includeSubDomains; preload',
  );

  // #393: CSP — restrict resource loading origins
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'none'",
      "connect-src 'self' https://api.morphaze.com https://*.r2.cloudflarestorage.com https://*.r2.dev",
      "img-src 'self' data: https://*.r2.dev",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "frame-ancestors 'self' https://*.morphaze.com https://*.vercel.app",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  );

  // Anti-MIME-sniffing
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // Prevent clickjacking
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');

  // XSS protection (legacy browsers)
  res.setHeader('X-XSS-Protection', '1; mode=block');

  // Referrer policy
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  // Permissions policy (disable unused browser APIs)
  res.setHeader(
    'Permissions-Policy',
    'camera=(self), microphone=(self), geolocation=(), payment=()',
  );

  next();
}
