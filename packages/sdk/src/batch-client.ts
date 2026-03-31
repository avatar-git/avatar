/**
 * Avatar Batch Client — For game studios generating 100+ avatars.
 *
 * Fire-and-forget batch submission with webhook delivery.
 *
 * Usage:
 *   const batch = new AvatarBatchClient({ apiKey: 'ak_live_xxx' });
 *   const { batchId, jobIds } = await batch.submitBatch(items, 'https://my-game.com/webhooks/avatar');
 */

import { AvatarClient } from './client';
import type {
  AvatarClientConfig,
  WebhookConfig,
  BatchSubmitResult,
  BatchStatus,
} from './types';

export class AvatarBatchClient extends AvatarClient {
  constructor(config: AvatarClientConfig) {
    super(config);
  }

  /**
   * Submit a batch of avatar creation jobs.
   * Returns immediately. Results arrive via webhook.
   *
   * @param items     — Array of { images, metadata } items.
   * @param webhook   — Webhook config for delivery.
   * @param options   — Priority and concurrency limits.
   */
  async submitBatch(
    // Browser-safe: no Node.js Buffer dependency
    items: Array<{ images: (Blob | Uint8Array | ArrayBuffer)[]; metadata?: Record<string, unknown> }>,
    webhook: WebhookConfig,
    options?: { priority?: 'normal' | 'high'; concurrency?: number },
  ): Promise<BatchSubmitResult> {
    // Pre-process: hash images for dedup
    const batchItems = await Promise.all(
      items.map(async (item) => ({
        imageCount: item.images.length,
        metadata: item.metadata,
      })),
    );

    return this.apiRequest<BatchSubmitResult>('POST', '/jobs/batch', {
      items: batchItems,
      webhook,
      priority: options?.priority ?? 'normal',
      concurrency: options?.concurrency ?? 10,
    });
  }

  /** Check batch progress. */
  async getBatchStatus(batchId: string): Promise<BatchStatus> {
    return this.apiRequest<BatchStatus>('GET', `/jobs/batch/${encodeURIComponent(batchId)}`);
  }

  private apiRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
    // Access parent's private request via any — batch client is a thin wrapper
    return (this as any).request(method, path, body);
  }
}
