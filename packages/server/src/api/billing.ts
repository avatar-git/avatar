/**
 * Billing API — Stripe checkout, webhooks, usage, and plan listing.
 *
 * Endpoints:
 *   POST /v1/billing/checkout  — Create Stripe Checkout session for plan upgrade
 *   POST /v1/billing/webhook   — Handle Stripe webhook events (raw body)
 *   GET  /v1/billing/usage     — Current billing period usage for the org
 *   GET  /v1/billing/plans     — List available billing plans
 *
 * All endpoints gracefully return 503 if Stripe is not configured
 * (STRIPE_SECRET_KEY missing), except /plans and /usage which work
 * without Stripe for read-only plan/quota info.
 */

import { Router, raw, Request, Response } from 'express';
import {
  createCheckoutSession,
  handleStripeWebhook,
} from '../billing/stripe-integration.js';
import {
  getAllPlans,
  checkAvatarQuota,
} from '../billing/usage-events.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

export const billingRouter = Router();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Returns true when Stripe integration is available. */
function isStripeConfigured(): boolean {
  return !!process.env.STRIPE_SECRET_KEY;
}

// ---------------------------------------------------------------------------
// POST /v1/billing/checkout
// ---------------------------------------------------------------------------

/**
 * Create a Stripe Checkout Session for plan upgrade.
 *
 * Body: { planId: string, successUrl: string, cancelUrl: string }
 * Returns: { checkoutUrl: string }
 */
billingRouter.post('/billing/checkout', async (req: Request, res: Response) => {
  if (!isStripeConfigured()) {
    res.status(503).json({
      code: 'billing_unavailable',
      message: 'Stripe billing is not configured. Set STRIPE_SECRET_KEY to enable.',
    });
    return;
  }

  const { planId, successUrl, cancelUrl } = req.body ?? {};

  if (!planId || !successUrl || !cancelUrl) {
    res.status(400).json({
      code: 'invalid_request',
      message: 'Missing required fields: planId, successUrl, cancelUrl',
    });
    return;
  }

  const authReq = req as AuthenticatedRequest;
  // In production the customerId comes from the org's Stripe record in the DB.
  // For now, fall back to orgId so the endpoint is testable without full DB wiring.
  const customerId = (req as any).stripeCustomerId ?? authReq.orgId ?? 'anonymous';

  try {
    const checkoutUrl = await createCheckoutSession(customerId, planId, successUrl, cancelUrl);

    if (!checkoutUrl) {
      res.status(400).json({
        code: 'invalid_plan',
        message: `Could not create checkout session for plan "${planId}". Check that the plan and its Stripe Price IDs are configured.`,
      });
      return;
    }

    res.json({ checkoutUrl });
  } catch (err: any) {
    console.error('[billing] Checkout session creation failed:', err.message);
    res.status(500).json({ code: 'checkout_failed', message: err.message });
  }
});

// ---------------------------------------------------------------------------
// POST /v1/billing/webhook
// ---------------------------------------------------------------------------

/**
 * Handle Stripe webhook events.
 *
 * IMPORTANT: This endpoint uses raw body parsing (not JSON) because Stripe
 * webhook signature verification requires the exact raw bytes.
 */
billingRouter.post(
  '/billing/webhook',
  raw({ type: 'application/json' }),
  async (req: Request, res: Response) => {
    if (!isStripeConfigured()) {
      res.status(503).json({
        code: 'billing_unavailable',
        message: 'Stripe billing is not configured.',
      });
      return;
    }

    const signature = req.headers['stripe-signature'] as string | undefined;

    if (!signature) {
      res.status(400).json({
        code: 'missing_signature',
        message: 'Missing Stripe-Signature header',
      });
      return;
    }

    try {
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body);
      const result = await handleStripeWebhook(rawBody, signature);
      res.json({ received: true, ...result });
    } catch (err: any) {
      console.error('[billing] Webhook processing failed:', err.message);
      res.status(400).json({ code: 'webhook_error', message: err.message });
    }
  },
);

// ---------------------------------------------------------------------------
// GET /v1/billing/usage
// ---------------------------------------------------------------------------

/**
 * Get current billing period usage for the authenticated org.
 *
 * Returns the MonthlyQuota for the current period including avatars created,
 * limit, and overage status.
 */
billingRouter.get('/billing/usage', async (req: Request, res: Response) => {
  const authReq = req as AuthenticatedRequest;
  const orgId = req.ctx?.orgId ?? authReq.orgId ?? 'anonymous';
  const planId = authReq.planTier ?? 'free';
  const projectId = authReq.projectId ?? 'default';

  try {
    const quota = await checkAvatarQuota(orgId, projectId, planId);

    const now = new Date();
    const periodStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString();

    res.json({
      orgId,
      planId,
      periodStart,
      periodEnd,
      avatarsCreated: quota.currentUsage,
      avatarsLimit: quota.limit,
      overageAvailable: quota.overageAvailable,
      resetAt: quota.resetAt,
    });
  } catch (err: any) {
    console.error('[billing] Usage query failed:', err.message);
    res.status(500).json({ code: 'usage_error', message: err.message });
  }
});

// ---------------------------------------------------------------------------
// GET /v1/billing/plans
// ---------------------------------------------------------------------------

/**
 * List all available billing plans.
 *
 * This endpoint works even without Stripe configured — plan definitions
 * are stored in-process (loaded from admin config at startup).
 */
billingRouter.get('/billing/plans', (_req: Request, res: Response) => {
  const plans = getAllPlans();
  res.json({ plans });
});
