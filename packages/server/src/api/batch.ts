/**
 * Batch Job Submission — For game studios generating 100+ NPCs.
 *
 * POST /jobs/batch
 *   Body: { items: BatchItem[], webhook: WebhookConfig, priority?, concurrency? }
 *   Returns: { batchId, jobIds[], estimatedMs }
 *
 * Fire-and-forget. Results delivered via webhook.
 * Per-org concurrency limit prevents resource exhaustion.
 */

import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { emitJobEvent } from './stream.js';
import { requireApiKey, type AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();
router.use(requireApiKey);

interface BatchItem {
  imageCount: number;
  metadata?: Record<string, unknown>;
}

interface WebhookConfig {
  url: string;
  headers?: Record<string, string>;
  events?: string[];
}

interface BatchRecord {
  batchId: string;
  jobIds: string[];
  total: number;
  completed: number;
  failed: number;
  status: 'processing' | 'completed' | 'partial_failure';
  webhook: WebhookConfig;
  createdAt: number;
}

// In-memory store (replace with Redis/DynamoDB in production)
const batches = new Map<string, BatchRecord>();

// Per-org concurrency tracking
const orgConcurrency = new Map<string, number>();
const MAX_ORG_CONCURRENCY = 10;
const MAX_QUEUE_DEPTH = 100;

router.post('/jobs/batch', (req, res) => {
  try {
    const { items, webhook, priority, concurrency } = req.body as {
      items: BatchItem[];
      webhook: WebhookConfig;
      priority?: 'normal' | 'high';
      concurrency?: number;
    };

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ code: 'invalid_batch', message: 'items array required' });
    }

    if (!webhook?.url) {
      return res.status(400).json({ code: 'webhook_required', message: 'webhook.url required for batch jobs' });
    }

    if (items.length > MAX_QUEUE_DEPTH) {
      return res.status(429).json({ code: 'queue_full', message: `Max ${MAX_QUEUE_DEPTH} items per batch` });
    }

    const orgId = (req as AuthenticatedRequest).orgId ?? 'default';
    const currentLoad = orgConcurrency.get(orgId) ?? 0;
    if (currentLoad >= MAX_ORG_CONCURRENCY) {
      return res.status(429).json({ code: 'concurrency_limit', message: `Org concurrency limit (${MAX_ORG_CONCURRENCY}) reached` });
    }

    const batchId = uuid();
    const jobIds = items.map(() => uuid());
    const maxConcurrency = Math.min(concurrency ?? 10, MAX_ORG_CONCURRENCY);

    const batch: BatchRecord = {
      batchId,
      jobIds,
      total: items.length,
      completed: 0,
      failed: 0,
      status: 'processing',
      webhook,
      createdAt: Date.now(),
    };

    batches.set(batchId, batch);
    orgConcurrency.set(orgId, currentLoad + 1);

    // Estimated time: ~800ms per item with server-side batching
    const estimatedMs = Math.ceil(items.length / maxConcurrency) * 800;

    res.status(202).json({ batchId, jobIds, estimatedMs });

    // Process batch in background (always release concurrency slot)
    processBatch(batch, items, maxConcurrency, orgId)
      .catch((err) => {
        console.error(`[batch] Batch ${batchId} failed:`, err);
        batch.status = 'partial_failure';
      })
      .finally(() => {
        const cur = orgConcurrency.get(orgId) ?? 1;
        orgConcurrency.set(orgId, Math.max(0, cur - 1));
      });
  } catch (err) {
    console.error('[batch] Error:', err);
    res.status(500).json({ code: 'internal', message: 'Failed to create batch' });
  }
});

router.get('/jobs/batch/:id', (req, res) => {
  const batch = batches.get(req.params.id);
  if (!batch) {
    return res.status(404).json({ code: 'not_found', message: 'Batch not found' });
  }

  res.json({
    batchId: batch.batchId,
    total: batch.total,
    completed: batch.completed,
    failed: batch.failed,
    status: batch.status,
  });
});

async function processBatch(
  batch: BatchRecord,
  items: BatchItem[],
  concurrency: number,
  orgId: string,
): Promise<void> {
  // Process in waves of `concurrency`
  for (let i = 0; i < items.length; i += concurrency) {
    const wave = items.slice(i, i + concurrency).map(async (item, j) => {
      const jobId = batch.jobIds[i + j];
      try {
        // In production: run the full pipeline for each item
        // For now, simulate processing
        await new Promise((resolve) => setTimeout(resolve, 800));
        batch.completed++;

        // Deliver webhook for each completed item
        deliverWebhook(batch.webhook, {
          event: 'batch.item.complete',
          batchId: batch.batchId,
          jobId,
          data: { status: 'completed' },
        });
      } catch (err) {
        batch.failed++;
        deliverWebhook(batch.webhook, {
          event: 'batch.item.failed',
          batchId: batch.batchId,
          jobId,
          data: { status: 'failed', error: String(err) },
        });
      }
    });

    await Promise.all(wave);
  }

  // Batch complete
  batch.status = batch.failed > 0 ? 'partial_failure' : 'completed';

  deliverWebhook(batch.webhook, {
    event: 'batch.complete',
    batchId: batch.batchId,
    data: {
      total: batch.total,
      completed: batch.completed,
      failed: batch.failed,
      status: batch.status,
    },
  });
  // Note: org concurrency slot is released in the .finally() block of the caller
}

async function deliverWebhook(config: WebhookConfig, payload: unknown): Promise<void> {
  try {
    await fetch(config.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...config.headers,
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    console.warn('[batch] Webhook delivery failed:', err);
  }
}

export { router as batchRouter };
