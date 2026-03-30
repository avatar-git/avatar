/**
 * Sentry Initialization for Next.js Web App
 *
 * Conditionally initializes @sentry/nextjs when NEXT_PUBLIC_SENTRY_DSN is set.
 * If the DSN is not configured or @sentry/nextjs is not installed, all exports
 * are safe no-ops — no runtime crash, no dependency requirement.
 *
 * Usage:
 *   import { init, captureException } from '@/lib/sentry';
 *   init();                           // call once at app startup
 *   captureException(new Error(...)); // report errors
 */

// @ts-ignore — @sentry/nextjs is an optional dependency, may not be installed
let SentryModule: any | null = null;
let initialized = false;

/**
 * Attempt to load @sentry/nextjs dynamically.
 * Returns null if the package is not installed.
 */
async function loadSentry(): Promise<any | null> {
  if (SentryModule) return SentryModule;
  try {
    // @ts-ignore — optional dependency
    SentryModule = await import('@sentry/nextjs');
    return SentryModule;
  } catch {
    // @sentry/nextjs not installed — all functions remain no-ops
    return null;
  }
}

/**
 * Initialize Sentry error tracking.
 *
 * No-op when NEXT_PUBLIC_SENTRY_DSN is not set or @sentry/nextjs is missing.
 */
export async function init(): Promise<void> {
  const dsn = typeof process !== 'undefined'
    ? process.env.NEXT_PUBLIC_SENTRY_DSN
    : undefined;

  if (!dsn) return;
  if (initialized) return;

  const Sentry = await loadSentry();
  if (!Sentry) return;

  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV ?? 'development',
    release: process.env.NEXT_PUBLIC_RELEASE ?? undefined,
    tracesSampleRate: 0.1,
  });

  initialized = true;
}

/**
 * Report an exception to Sentry.
 *
 * No-op when Sentry is not initialized (DSN unset or package missing).
 */
export function captureException(error: unknown): void {
  if (!SentryModule || !initialized) return;
  SentryModule.captureException(error);
}

/**
 * Report an informational message to Sentry.
 *
 * No-op when Sentry is not initialized.
 */
export function captureMessage(message: string): void {
  if (!SentryModule || !initialized) return;
  SentryModule.captureMessage(message);
}
