/**
 * Monthly Quota Enforcement — Prisma-backed MonthlyQuota model.
 *
 * Only checks on BILLABLE operations (avatar creation, MetaHuman conform).
 * 402 Payment Required when quota exceeded.
 * Quota increment deferred to res.on('finish') — rollback-safe.
 */

import type { Request, Response, NextFunction } from 'express';
import type { AuthenticatedRequest } from './auth.js';

const BILLABLE_ENDPOINTS = new Set([
  '/jobs/reconstruct',
  '/jobs/reconstruct/streaming',
  '/jobs/reconstruct/from-embeddings',
  '/jobs/metahuman/conform',
  '/generate/from-description',
  '/chat/generate',       // P3-P6: all chat pipelines
  '/stream/start',        // P2: live camera capture
]);

const PLAN_QUOTAS: Record<string, { limit: number; overageAllowed: boolean }> = {
  free: { limit: 100, overageAllowed: false },
  pro: { limit: 6000, overageAllowed: true },
  enterprise: { limit: 50000, overageAllowed: true },
};

export async function quotaMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (req.method !== 'POST') { next(); return; }
  if (!BILLABLE_ENDPOINTS.has(req.path)) { next(); return; }

  const authReq = req as AuthenticatedRequest;
  const orgId = req.ctx?.orgId ?? authReq.orgId ?? 'anonymous';
  const tier = authReq.planTier ?? 'free';
  const planQuota = PLAN_QUOTAS[tier] ?? PLAN_QUOTAS.free;

  try {
    const { prisma } = await import('../lib/prisma.js');

    // Get or create quota for current billing period
    const now = new Date();
    const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);

    let quota = await prisma.monthlyQuota.findUnique({
      where: { orgId_periodStart: { orgId, periodStart } },
    });

    if (!quota) {
      quota = await prisma.monthlyQuota.create({
        data: {
          orgId,
          periodStart,
          periodEnd,
          avatarsCreated: 0,
          avatarsLimit: planQuota.limit,
          overageRate: tier === 'pro' ? 0.05 : tier === 'enterprise' ? 0.02 : 0,
        },
      });
    }

    const remaining = quota.avatarsLimit - quota.avatarsCreated;
    res.setHeader('X-Quota-Remaining', Math.max(0, remaining));
    res.setHeader('X-Quota-Limit', quota.avatarsLimit);

    if (remaining <= 0 && !planQuota.overageAllowed) {
      res.status(402).json({
        code: 'quota_exceeded',
        message: `Monthly avatar limit (${quota.avatarsLimit}) reached. Upgrade your plan.`,
        used: quota.avatarsCreated,
        limit: quota.avatarsLimit,
      });
      return;
    }

    if (req.ctx) {
      req.ctx.isBillable = true;
      req.ctx.quotaRemaining = remaining - 1;
    }

    // Increment AFTER successful response (rollback-safe)
    res.on('finish', () => {
      if (res.statusCode < 400) {
        prisma.monthlyQuota.update({
          where: { orgId_periodStart: { orgId, periodStart } },
          data: { avatarsCreated: { increment: 1 } },
        }).catch(() => {});
      }
    });

    next();
  } catch (err) {
    // Fallback: allow request if Prisma unavailable (dev mode)
    console.warn('[quota] Prisma unavailable, skipping quota check');
    if (req.ctx) req.ctx.isBillable = true;
    next();
  }
}
