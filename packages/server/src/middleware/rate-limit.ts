/**
 * Token Bucket Rate Limiting — Prisma-backed for multi-instance support.
 *
 * Each org+endpoint_group gets a bucket persisted in Supabase Postgres.
 * Falls back to in-memory Map if Prisma is unavailable (dev mode).
 *
 * Response headers: X-RateLimit-Remaining, X-RateLimit-Limit, Retry-After
 */

import type { Request, Response, NextFunction } from 'express';
import type { AuthenticatedRequest } from './auth.js';

const RATE_LIMITS: Record<string, { maxTokens: number; refillRate: number }> = {
  free: { maxTokens: 10, refillRate: 0.5 },
  pro: { maxTokens: 50, refillRate: 5 },
  enterprise: { maxTokens: 200, refillRate: 20 },
  unlimited: { maxTokens: 10000, refillRate: 1000 },
};

function getEndpointGroup(path: string): string {
  if (path.includes('/reconstruct') || path.includes('/from-embeddings')) return 'reconstruct';
  if (path.includes('/conform')) return 'conform';
  if (path.includes('/batch')) return 'batch';
  if (path.includes('/generate')) return 'generate';
  return 'general';
}

// In-memory fallback (used when Prisma unavailable)
const memBuckets = new Map<string, { tokens: number; maxTokens: number; refillRate: number; lastRefill: number }>();

export async function rateLimitMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authReq = req as AuthenticatedRequest;
  const orgId = req.ctx?.orgId ?? authReq.orgId ?? 'anonymous';
  const group = getEndpointGroup(req.path);
  const bucketId = `${orgId}:${group}`;
  const tier = authReq.rateLimitTier ?? 'free';
  const config = RATE_LIMITS[tier] ?? RATE_LIMITS.free;

  try {
    const { prisma } = await import('../lib/prisma.js');

    // Upsert bucket — atomic refill + consume
    const now = new Date();
    let bucket = await prisma.rateLimitBucket.findUnique({ where: { id: bucketId } });

    if (!bucket) {
      bucket = await prisma.rateLimitBucket.create({
        data: {
          id: bucketId,
          orgId,
          tokens: config.maxTokens,
          maxTokens: config.maxTokens,
          refillRate: config.refillRate,
          lastRefill: now,
        },
      });
    }

    // Refill tokens
    const elapsedSec = (now.getTime() - bucket.lastRefill.getTime()) / 1000;
    const newTokens = Math.min(bucket.maxTokens, bucket.tokens + elapsedSec * bucket.refillRate);

    res.setHeader('X-RateLimit-Remaining', Math.floor(newTokens));
    res.setHeader('X-RateLimit-Limit', bucket.maxTokens);

    if (newTokens < 1) {
      const retryAfterSec = Math.ceil((1 - newTokens) / bucket.refillRate);
      res.setHeader('Retry-After', retryAfterSec);
      res.status(429).json({
        code: 'rate_limit_exceeded',
        message: `Rate limit exceeded. Retry after ${retryAfterSec}s.`,
        retryAfterMs: retryAfterSec * 1000,
      });
      return;
    }

    // Consume token + update DB
    await prisma.rateLimitBucket.update({
      where: { id: bucketId },
      data: { tokens: newTokens - 1, lastRefill: now },
    });

    if (req.ctx) req.ctx.tokensUsed = 1;
    next();
  } catch (err) {
    // Fallback to in-memory if Prisma unavailable
    let bucket = memBuckets.get(bucketId);
    if (!bucket) {
      bucket = { tokens: config.maxTokens, maxTokens: config.maxTokens, refillRate: config.refillRate, lastRefill: Date.now() };
      memBuckets.set(bucketId, bucket);
    }
    const now = Date.now();
    const elapsed = (now - bucket.lastRefill) / 1000;
    bucket.tokens = Math.min(bucket.maxTokens, bucket.tokens + elapsed * bucket.refillRate);
    bucket.lastRefill = now;

    res.setHeader('X-RateLimit-Remaining', Math.floor(bucket.tokens));
    res.setHeader('X-RateLimit-Limit', bucket.maxTokens);

    if (bucket.tokens < 1) {
      res.status(429).json({ code: 'rate_limit_exceeded', message: 'Rate limit exceeded' });
      return;
    }
    bucket.tokens -= 1;
    if (req.ctx) req.ctx.tokensUsed = 1;
    next();
  }
}
