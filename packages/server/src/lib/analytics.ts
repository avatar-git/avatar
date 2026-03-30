/**
 * Segment Analytics — Server-side event tracking with GDPR consent gating.
 *
 * Events are only sent to Segment if:
 * 1. SEGMENT_WRITE_KEY is configured
 * 2. For EU users: analytics consent is granted
 * 3. For non-EU users: always (legitimate interest basis)
 *
 * All events are org-level (not user-level) to minimize PII exposure.
 */

import type { EventContext } from './event-context.js';

// Lazy-loaded Segment client
let analyticsClient: any = null;

function getClient(): any {
  if (analyticsClient) return analyticsClient;

  const writeKey = process.env.SEGMENT_WRITE_KEY;
  if (!writeKey) {
    return null; // Analytics disabled if no write key
  }

  try {
    const { Analytics } = require('@segment/analytics-node');
    analyticsClient = new Analytics({ writeKey });
    return analyticsClient;
  } catch {
    console.warn('[analytics] @segment/analytics-node not installed, analytics disabled');
    return null;
  }
}

/**
 * Track an event to Segment (consent-gated for EU).
 */
export function trackEvent(
  ctx: EventContext,
  event: string,
  properties?: Record<string, unknown>,
): void {
  // GDPR gate: EU users need explicit analytics consent
  if (ctx.geo?.isEU && !ctx.analyticsConsent) return;

  const client = getClient();
  if (!client) return;

  client.track({
    userId: ctx.orgId, // Org-level, not user-level (privacy)
    event,
    properties: {
      ...properties,
      orgId: ctx.orgId,
      projectId: ctx.projectId,
      tier: ctx.tier,
      mode: ctx.mode,
      captureMode: ctx.captureMode,
      sdkType: ctx.sdkType,
      sdkVersion: ctx.sdkVersion,
      country: ctx.geo?.country,
      region: ctx.geo?.region,
      company: ctx.geo?.company,
      isBillable: ctx.isBillable,
      correlationId: ctx.correlationId,
    },
    context: {
      ip: ctx.geo ? undefined : '0.0.0.0', // Anonymize if no geo consent
    },
    timestamp: new Date(ctx.timestamp),
  });
}

/**
 * Identify an organization in Segment (called on org creation/update).
 */
export function identifyOrg(
  orgId: string,
  traits: Record<string, unknown>,
): void {
  const client = getClient();
  if (!client) return;

  client.identify({
    userId: orgId,
    traits: {
      ...traits,
      type: 'organization',
    },
  });
}

/** Flush pending events (call on server shutdown). */
export async function flushAnalytics(): Promise<void> {
  const client = getClient();
  if (client?.closeAndFlush) {
    await client.closeAndFlush();
  }
}
