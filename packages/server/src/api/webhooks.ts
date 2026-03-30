/**
 * Webhook Management API — CRUD for webhook endpoint subscriptions
 *
 * POST   /v1/webhooks          — Create a new webhook endpoint
 * GET    /v1/webhooks          — List all webhook endpoints for the org
 * GET    /v1/webhooks/:id      — Get a single endpoint's details
 * DELETE /v1/webhooks/:id      — Deactivate (soft-delete) an endpoint
 * POST   /v1/webhooks/:id/test — Send a test webhook delivery
 *
 * Uses Prisma WebhookEndpoint model for persistence.
 * Integrates with the delivery infrastructure in ../webhooks/dispatcher.ts.
 */

import { Router } from 'express';
import { randomBytes } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { requireApiKey, type AuthenticatedRequest } from '../middleware/auth.js';
import { deliverWebhook, type WebhookEvent, type WebhookEndpointConfig } from '../webhooks/dispatcher.js';

const router = Router();
router.use(requireApiKey as any);

// ---- Helpers ----------------------------------------------------------------

/** Mask a secret, showing only the first 4 and last 4 characters. */
function maskSecret(secret: string): string {
  if (secret.length <= 8) return '****';
  return secret.slice(0, 4) + '****' + secret.slice(-4);
}

/** Validate that a URL string is a valid HTTPS URL. */
function isHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Known event types developers can subscribe to. */
const KNOWN_EVENT_TYPES = [
  'job.complete',
  'job.failed',
  'job.started',
  'asset.delivered',
  'asset.deleted',
  'reconstruction.complete',
  'reconstruction.failed',
  'export.ready',
  'test.ping',
];

// ---- POST /webhooks — Create a new webhook endpoint -------------------------

router.post('/webhooks', async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const orgId = authReq.orgId ?? 'default';
  const { url, eventTypes, secret } = req.body ?? {};

  // Validate URL
  if (!url || typeof url !== 'string') {
    return res.status(400).json({ code: 'invalid_url', message: 'url is required and must be a string' });
  }
  if (!isHttpsUrl(url)) {
    return res.status(400).json({ code: 'invalid_url', message: 'url must use HTTPS' });
  }

  // Validate eventTypes
  if (!eventTypes || !Array.isArray(eventTypes) || eventTypes.length === 0) {
    return res.status(400).json({ code: 'invalid_event_types', message: 'eventTypes must be a non-empty array of strings' });
  }

  // Auto-generate secret if not provided
  const endpointSecret = secret && typeof secret === 'string'
    ? secret
    : `whsec_${randomBytes(24).toString('hex')}`;

  try {
    const { prisma } = await import('../lib/prisma.js');

    const endpoint = await prisma.webhookEndpoint.create({
      data: {
        orgId,
        url,
        secret: endpointSecret,
        events: eventTypes,
        isActive: true,
      },
    });

    // Return the secret in full on creation (only time it's shown unmasked)
    res.status(201).json({
      id: endpoint.id,
      url: endpoint.url,
      eventTypes: endpoint.events,
      secret: endpointSecret,
      createdAt: endpoint.createdAt,
    });
  } catch (err) {
    console.error('[webhooks] Create failed:', err);
    res.status(500).json({ code: 'internal', message: 'Failed to create webhook endpoint' });
  }
});

// ---- GET /webhooks — List all webhook endpoints for the org -----------------

router.get('/webhooks', async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const orgId = authReq.orgId ?? 'default';

  try {
    const { prisma } = await import('../lib/prisma.js');

    const endpoints = await prisma.webhookEndpoint.findMany({
      where: { orgId, isActive: true },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      endpoints: endpoints.map((ep: any) => ({
        id: ep.id,
        url: ep.url,
        eventTypes: ep.events,
        secret: maskSecret(ep.secret),
        isActive: ep.isActive,
        createdAt: ep.createdAt,
        updatedAt: ep.updatedAt,
      })),
    });
  } catch (err) {
    console.error('[webhooks] List failed:', err);
    res.status(500).json({ code: 'internal', message: 'Failed to list webhook endpoints' });
  }
});

// ---- GET /webhooks/:id — Get a single endpoint -----------------------------

router.get('/webhooks/:id', async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const orgId = authReq.orgId ?? 'default';

  try {
    const { prisma } = await import('../lib/prisma.js');

    const endpoint = await prisma.webhookEndpoint.findFirst({
      where: { id: req.params.id, orgId },
    });

    if (!endpoint) {
      return res.status(404).json({ code: 'not_found', message: 'Webhook endpoint not found' });
    }

    res.json({
      id: endpoint.id,
      url: endpoint.url,
      eventTypes: endpoint.events,
      secret: maskSecret(endpoint.secret),
      isActive: endpoint.isActive,
      createdAt: endpoint.createdAt,
      updatedAt: endpoint.updatedAt,
    });
  } catch (err) {
    console.error('[webhooks] Get failed:', err);
    res.status(500).json({ code: 'internal', message: 'Failed to get webhook endpoint' });
  }
});

// ---- DELETE /webhooks/:id — Soft-delete (deactivate) an endpoint ------------

router.delete('/webhooks/:id', async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const orgId = authReq.orgId ?? 'default';

  try {
    const { prisma } = await import('../lib/prisma.js');

    const updated = await prisma.webhookEndpoint.updateMany({
      where: { id: req.params.id, orgId, isActive: true },
      data: { isActive: false },
    });

    if (updated.count === 0) {
      return res.status(404).json({ code: 'not_found', message: 'Webhook endpoint not found or already deactivated' });
    }

    res.json({ status: 'deactivated', id: req.params.id });
  } catch (err) {
    console.error('[webhooks] Delete failed:', err);
    res.status(500).json({ code: 'internal', message: 'Failed to deactivate webhook endpoint' });
  }
});

// ---- POST /webhooks/:id/test — Send a test delivery -------------------------

router.post('/webhooks/:id/test', async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const orgId = authReq.orgId ?? 'default';

  try {
    const { prisma } = await import('../lib/prisma.js');

    const endpoint = await prisma.webhookEndpoint.findFirst({
      where: { id: req.params.id, orgId, isActive: true },
    });

    if (!endpoint) {
      return res.status(404).json({ code: 'not_found', message: 'Webhook endpoint not found or inactive' });
    }

    const testEvent: WebhookEvent = {
      eventId: uuidv4(),
      orgId,
      event: 'test.ping',
      payload: {
        message: 'This is a test webhook delivery from Morphaze Avatar.',
        endpointId: endpoint.id,
        timestamp: new Date().toISOString(),
      },
      timestamp: new Date().toISOString(),
      idempotencyKey: `test_${uuidv4()}`,
    };

    const endpointConfig: WebhookEndpointConfig = {
      orgId,
      url: endpoint.url,
      secret: endpoint.secret,
      events: endpoint.events,
      active: endpoint.isActive,
    };

    // Fire delivery (note: this uses the full retry pipeline)
    const attempts = await deliverWebhook(testEvent, endpointConfig);
    const succeeded = attempts.some((a) => a.success);

    res.json({
      status: succeeded ? 'delivered' : 'failed',
      eventId: testEvent.eventId,
      attempts: attempts.length,
      lastHttpStatus: attempts[attempts.length - 1]?.httpStatus ?? null,
      lastError: attempts[attempts.length - 1]?.error ?? null,
    });
  } catch (err) {
    console.error('[webhooks] Test delivery failed:', err);
    res.status(500).json({ code: 'internal', message: 'Failed to send test delivery' });
  }
});

export { router as webhooksRouter };
