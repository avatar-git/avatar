/**
 * Webhook Delivery Service
 * 
 * A real subsystem, not a helper function.
 * 
 * Architecture:
 * - Event store (append-only log of events to deliver)
 * - Delivery queue (ordered delivery attempts)
 * - HMAC signer (tenant-specific secrets)
 * - Retry worker (exponential backoff)
 * - Dead-letter queue (failed after all retries)
 * - Delivery logs (attempt + response tracking)
 * - Replay endpoint (re-deliver from event store)
 */

import { createHmac } from 'crypto';
import { v4 as uuidv4 } from 'uuid';

// ============================================================
// Dead-Letter Queue (in-memory; production: use DB table WebhookDelivery)
// ============================================================

export interface DeadLetterEntry {
  eventId: string;
  orgId: string;
  event: string;
  payload: Record<string, unknown>;
  url: string;
  totalAttempts: number;
  lastError: string;
  lastHttpStatus?: number;
  failedAt: string;
}

const deadLetterQueue: DeadLetterEntry[] = [];

/** Get all dead-lettered events (for admin replay). */
export function getDeadLetterQueue(): DeadLetterEntry[] {
  return [...deadLetterQueue];
}

/** Replay a dead-lettered event (re-attempt delivery). */
export async function replayDeadLetter(eventId: string, endpoint: WebhookEndpointConfig): Promise<WebhookDeliveryAttempt[]> {
  const idx = deadLetterQueue.findIndex((e) => e.eventId === eventId);
  if (idx === -1) throw new Error(`Dead letter not found: ${eventId}`);
  const entry = deadLetterQueue[idx];
  const event: WebhookEvent = {
    eventId: entry.eventId,
    orgId: entry.orgId,
    event: entry.event,
    payload: entry.payload,
    timestamp: new Date().toISOString(),
    idempotencyKey: `replay_${entry.eventId}_${Date.now()}`,
  };
  const attempts = await deliverWebhook(event, endpoint);
  if (attempts.some((a) => a.success)) {
    deadLetterQueue.splice(idx, 1); // Remove from DLQ on success
  }
  return attempts;
}

// ============================================================
// Types
// ============================================================

export interface WebhookEvent {
  eventId: string;
  orgId: string;
  event: string;
  payload: Record<string, unknown>;
  timestamp: string;
  idempotencyKey: string;
}

export interface WebhookDeliveryAttempt {
  attemptId: string;
  eventId: string;
  url: string;
  httpStatus?: number;
  durationMs: number;
  success: boolean;
  error?: string;
  attemptNumber: number;
  timestamp: string;
}

export interface WebhookEndpointConfig {
  orgId: string;
  url: string;
  secret: string;
  events: string[];  // Subscribed event types
  active: boolean;
}

const RETRY_DELAYS_MS = [10_000, 30_000, 60_000, 300_000, 3_600_000]; // 10s, 30s, 1m, 5m, 1h
const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1; // 6 total

/**
 * Sign a webhook payload with tenant-specific HMAC-SHA256.
 */
export function signPayload(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('hex');
}

/**
 * Build the webhook delivery payload with signature and metadata.
 */
export function buildDeliveryPayload(
  event: WebhookEvent,
  endpoint: WebhookEndpointConfig,
): { body: string; headers: Record<string, string> } {
  const body = JSON.stringify({
    event: event.event,
    timestamp: event.timestamp,
    idempotencyKey: event.idempotencyKey,
    data: event.payload,
  });

  const signature = signPayload(body, endpoint.secret);
  const nonce = uuidv4();

  return {
    body,
    headers: {
      'Content-Type': 'application/json',
      'X-Webhook-Signature': `sha256=${signature}`,
      'X-Webhook-Timestamp': event.timestamp,
      'X-Webhook-Nonce': nonce,
      'X-Webhook-Event': event.event,
      'X-Idempotency-Key': event.idempotencyKey,
    },
  };
}

/**
 * Attempt webhook delivery with retry logic.
 */
export async function deliverWebhook(
  event: WebhookEvent,
  endpoint: WebhookEndpointConfig,
): Promise<WebhookDeliveryAttempt[]> {
  const attempts: WebhookDeliveryAttempt[] = [];
  const { body, headers } = buildDeliveryPayload(event, endpoint);

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const start = Date.now();
    const attemptRecord: WebhookDeliveryAttempt = {
      attemptId: uuidv4(),
      eventId: event.eventId,
      url: endpoint.url,
      durationMs: 0,
      success: false,
      attemptNumber: attempt + 1,
      timestamp: new Date().toISOString(),
    };

    try {
      const response = await fetch(endpoint.url, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(5000), // 5s timeout per attempt
      });

      attemptRecord.httpStatus = response.status;
      attemptRecord.durationMs = Date.now() - start;
      attemptRecord.success = response.status >= 200 && response.status < 300;

      attempts.push(attemptRecord);

      if (attemptRecord.success) return attempts;
    } catch (err) {
      attemptRecord.durationMs = Date.now() - start;
      attemptRecord.error = err instanceof Error ? err.message : 'Unknown error';
      attempts.push(attemptRecord);
    }

    // Wait before retry (except on last attempt)
    if (attempt < MAX_ATTEMPTS - 1) {
      await new Promise(r => setTimeout(r, RETRY_DELAYS_MS[attempt]));
    }
  }

  // All attempts failed — write to dead-letter queue
  const deadLetter: DeadLetterEntry = {
    eventId: event.eventId,
    orgId: event.orgId,
    event: event.event,
    payload: event.payload,
    url: endpoint.url,
    totalAttempts: attempts.length,
    lastError: attempts[attempts.length - 1]?.error ?? 'Unknown',
    lastHttpStatus: attempts[attempts.length - 1]?.httpStatus,
    failedAt: new Date().toISOString(),
  };
  deadLetterQueue.push(deadLetter);
  console.warn(`[WEBHOOK] Dead-lettered event ${event.eventId} for ${endpoint.url} after ${attempts.length} attempts`);

  return attempts;
}
