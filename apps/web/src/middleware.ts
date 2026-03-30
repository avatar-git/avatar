/**
 * Next.js Middleware — CSRF Protection (REM-SEC-004)
 *
 * State-changing requests (POST/PUT/PATCH/DELETE) to API routes must include
 * a Content-Type of application/json or multipart/form-data.
 *
 * Browsers cannot set Content-Type on cross-origin form POSTs beyond the
 * three "simple" types (text/plain, application/x-www-form-urlencoded,
 * multipart/form-data). By requiring application/json we block cross-site
 * form submissions. multipart/form-data is allowed for file upload routes.
 */

import { NextResponse, type NextRequest } from 'next/server';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function middleware(request: NextRequest) {
  // CSRF protection for API routes
  if (
    STATE_CHANGING_METHODS.has(request.method) &&
    request.nextUrl.pathname.startsWith('/api/')
  ) {
    const ct = request.headers.get('content-type') ?? '';
    if (!ct.includes('application/json') && !ct.includes('multipart/form-data')) {
      return NextResponse.json(
        { error: 'Invalid content type' },
        { status: 415 },
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: '/api/:path*',
};
