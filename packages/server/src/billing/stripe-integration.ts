/**
 * Stripe Billing Integration — Subscription management + usage-based overage.
 *
 * Base plan: Monthly subscription (Free/Pro/Enterprise)
 * Overage: Per-avatar charge when monthly quota exceeded (Pro/Enterprise only)
 *
 * Flow:
 * 1. Org signs up → createStripeCustomer()
 * 2. Upgrade → createSubscription() → Stripe Checkout Session
 * 3. Avatar created → recordUsage() (if over quota)
 * 4. Stripe invoice.paid webhook → update org billing status
 */

// Plan → Stripe Price ID mapping (configure in Stripe Dashboard)
const PLAN_PRICES: Record<string, { priceId: string; overagePriceId?: string }> = {
  free: { priceId: '' }, // No Stripe price for free
  pro: {
    priceId: process.env.STRIPE_PRO_PRICE_ID ?? '',
    overagePriceId: process.env.STRIPE_PRO_OVERAGE_PRICE_ID ?? '',
  },
  enterprise: {
    priceId: process.env.STRIPE_ENTERPRISE_PRICE_ID ?? '',
    overagePriceId: process.env.STRIPE_ENTERPRISE_OVERAGE_PRICE_ID ?? '',
  },
};

let stripeClient: any = null;

function getStripe(): any {
  if (stripeClient) return stripeClient;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    console.warn('[billing] STRIPE_SECRET_KEY not set — billing disabled');
    return null;
  }
  try {
    const Stripe = require('stripe');
    stripeClient = new Stripe(key, { apiVersion: '2024-12-18' });
    return stripeClient;
  } catch {
    console.warn('[billing] stripe package not installed');
    return null;
  }
}

/** Create a Stripe customer for a new organization. */
export async function createStripeCustomer(
  orgId: string,
  orgName: string,
  email: string,
): Promise<string | null> {
  const stripe = getStripe();
  if (!stripe) return null;

  const customer = await stripe.customers.create({
    name: orgName,
    email,
    metadata: { orgId },
  });

  return customer.id;
}

/** Create a Stripe Checkout Session for subscription upgrade. */
export async function createCheckoutSession(
  customerId: string,
  planId: string,
  successUrl: string,
  cancelUrl: string,
): Promise<string | null> {
  const stripe = getStripe();
  if (!stripe) return null;

  const plan = PLAN_PRICES[planId];
  if (!plan?.priceId) return null;

  const lineItems: any[] = [{ price: plan.priceId, quantity: 1 }];

  // Add metered overage price if plan supports it
  if (plan.overagePriceId) {
    lineItems.push({ price: plan.overagePriceId });
  }

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: 'subscription',
    line_items: lineItems,
    success_url: successUrl,
    cancel_url: cancelUrl,
  });

  return session.url;
}

/** Report metered usage to Stripe (for overage billing). */
export async function reportUsage(
  subscriptionItemId: string,
  quantity: number,
): Promise<void> {
  const stripe = getStripe();
  if (!stripe) return;

  await stripe.subscriptionItems.createUsageRecord(subscriptionItemId, {
    quantity,
    timestamp: Math.floor(Date.now() / 1000),
    action: 'increment',
  });
}

/** Handle Stripe webhook events. */
export async function handleStripeWebhook(
  rawBody: Buffer,
  signature: string,
): Promise<{ event: string; orgId?: string }> {
  const stripe = getStripe();
  if (!stripe) return { event: 'ignored' };

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return { event: 'error', orgId: undefined };
  }

  let event: any;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    throw new Error(`Stripe webhook signature verification failed: ${err}`);
  }

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      const orgId = session.metadata?.orgId;
      // In production: update Organization.stripeCustomerId, stripeSubscriptionId
      return { event: 'subscription_created', orgId };
    }

    case 'invoice.paid': {
      const invoice = event.data.object;
      return { event: 'invoice_paid', orgId: invoice.metadata?.orgId };
    }

    case 'invoice.payment_failed': {
      const invoice = event.data.object;
      // In production: downgrade org to free tier, notify admin
      return { event: 'payment_failed', orgId: invoice.metadata?.orgId };
    }

    case 'customer.subscription.deleted': {
      const subscription = event.data.object;
      return { event: 'subscription_cancelled', orgId: subscription.metadata?.orgId };
    }

    default:
      return { event: event.type };
  }
}
