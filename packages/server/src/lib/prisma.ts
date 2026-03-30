/**
 * Shared Prisma Client — Single instance for all server modules.
 *
 * Uses the same Supabase Postgres connection as the Next.js app.
 * Reads DATABASE_URL from environment variables.
 *
 * In development: hot-reload safe (global singleton).
 * In production: single instance per process.
 *
 * If DATABASE_URL is missing, prisma is null and getPrisma() returns null.
 * Callers must handle the null case (fall back to in-memory storage).
 */

import type { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  __morphaze_prisma?: PrismaClient | null;
  __morphaze_prisma_init?: boolean;
};

let _prisma: PrismaClient | null = null;
let _initialized = false;

let _initPromise: Promise<void> | null = null;

/**
 * Initialize the Prisma client asynchronously. Must be awaited once before
 * calling getPrisma(). Safe to call repeatedly — only initializes once.
 */
export async function initPrisma(): Promise<void> {
  if (_initialized) return;
  if (_initPromise) return _initPromise;

  _initPromise = (async () => {
    // Check global cache first (dev hot-reload safety)
    if (globalForPrisma.__morphaze_prisma_init) {
      _prisma = globalForPrisma.__morphaze_prisma ?? null;
      _initialized = true;
      return;
    }

    if (!process.env.DATABASE_URL) {
      console.warn(
        '[PRISMA] DATABASE_URL not set — running without database persistence. ' +
        'Jobs and state will be stored in-memory only (lost on restart).'
      );
      _initialized = true;
      globalForPrisma.__morphaze_prisma_init = true;
      globalForPrisma.__morphaze_prisma = null;
      return;
    }

    try {
      const { PrismaClient: PC } = await import('@prisma/client');
      _prisma = new PC({
        log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
      });
      console.log('[PRISMA] Connected to database.');
    } catch (err) {
      console.warn(
        `[PRISMA] Failed to initialize Prisma client: ${err instanceof Error ? err.message : err}. ` +
        'Running without database persistence.'
      );
      _prisma = null;
    }

    _initialized = true;
    globalForPrisma.__morphaze_prisma_init = true;
    globalForPrisma.__morphaze_prisma = _prisma;
  })();

  return _initPromise;
}

/**
 * Get the Prisma client synchronously. Returns null if not initialized
 * or DATABASE_URL is missing. Call initPrisma() during server startup.
 */
export function getPrisma(): PrismaClient | null {
  if (!_initialized) {
    // Auto-trigger initialization if not done yet (lazy path)
    initPrisma().catch(() => {});
    return null; // First call returns null; subsequent calls return the client
  }
  return _prisma;
}

/**
 * Backward-compatible named export for middleware that does:
 *   const { prisma } = await import('../lib/prisma.js');
 *
 * Returns a proxy object that lazily initializes and delegates to the real client.
 * If DATABASE_URL is not set, all calls will throw (caught by middleware try/catch).
 */
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrisma();
    if (!client) {
      throw new Error('[PRISMA] Client not available — DATABASE_URL missing or init failed.');
    }
    return (client as any)[prop];
  },
});

export default prisma;
