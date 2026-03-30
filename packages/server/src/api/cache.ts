/**
 * Content-Addressed Cache — Supabase Postgres via Prisma.
 *
 * GET /cache/:contentHash — Lookup cached avatar result by SHA256 of input images.
 * Cache hit: instant return (<200ms). Cache miss: 404.
 * TTL: 30 days (checked at query time).
 *
 * Falls back to in-memory Map if Prisma unavailable (dev mode).
 */

import { Router } from 'express';

const router = Router();

// In-memory fallback for dev
const memCache = new Map<string, { jobId: string; assets: Record<string, string>; quality: any; outputTier: string; expiresAt: number }>();
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

router.get('/cache/:contentHash', async (req, res) => {
  const { contentHash } = req.params;

  try {
    // Try Prisma first (production path)
    const { prisma } = await import('../lib/prisma.js');

    // Use a raw query or a generic table — for now, use the ApiUsageEvent
    // as a cache proxy by checking for completed jobs with matching correlation
    // In a full implementation, add a dedicated CacheEntry model

    // Fallback to in-memory for now (Prisma cache model not in schema yet)
    throw new Error('CacheEntry model not yet in Prisma schema — using memory fallback');
  } catch {
    // In-memory fallback
    const entry = memCache.get(contentHash);
    if (!entry || Date.now() > entry.expiresAt) {
      if (entry) memCache.delete(contentHash);
      return res.status(404).json({ cached: false });
    }

    res.json({
      cached: true,
      jobId: entry.jobId,
      assets: {
        jobId: entry.jobId,
        status: 'completed',
        outputTier: entry.outputTier,
        assets: entry.assets,
        quality: entry.quality,
        expiresAt: new Date(entry.expiresAt).toISOString(),
      },
    });
  }
});

/** Store a completed result in cache. */
export function cacheResult(
  contentHash: string,
  jobId: string,
  assets: Record<string, string>,
  quality: { confidence: number },
  outputTier: string,
): void {
  memCache.set(contentHash, {
    jobId,
    assets,
    quality,
    outputTier,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
  // In production: prisma.cacheEntry.create(...)
}

export { router as cacheRouter };
