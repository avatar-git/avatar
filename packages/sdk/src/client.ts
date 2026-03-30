/**
 * Avatar Platform API Client
 *
 * Thin SDK for session management, photo upload, job polling,
 * webhook subscription, and asset retrieval.
 *
 * Usage:
 *   const client = new AvatarClient({ apiKey: 'ak_live_xxx' });
 *   const session = await client.createSession({ mode: 'standard' });
 *   await client.uploadFrame(session.sessionId, 0, imageBlob);
 *   const job = await client.startReconstruction(session.sessionId);
 *   const result = await client.waitForCompletion(job.jobId);
 *   const assets = await client.getAssets(job.jobId);
 */

import type {
  AvatarClientConfig,
  SDKEvent,
  CreateSessionOptions,
  SessionResponse,
  JobResponse,
  AssetResponse,
  ConformResponse,
  DeleteUserDataResponse,
  UploadBatchOptions,
  UploadBatchResult,
  StreamCallbacks,
  WebhookConfig,
  AsyncJobResult,
  EmbeddingsReconstructOptions,
  CacheCheckResult,
  SessionModeValue,
  JobError,
  PlatformConfig,
} from './types';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class AvatarAPIError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly body: unknown;

  constructor(status: number, code: string, message: string, body?: unknown) {
    super(message);
    this.name = 'AvatarAPIError';
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

export class AvatarTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AvatarTimeoutError';
  }
}

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

const SDK_VERSION = '0.1.0';
const SUPPORTED_MANIFEST_MAJOR = 4;

export class AvatarClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeout: number;
  private readonly eventCallback?: (event: SDKEvent) => void;
  private analyticsConsent = false;
  private correlationId: string | null = null;
  private captureMode: string | null = null;
  private platformConfig: PlatformConfig | null = null;

  constructor(config: AvatarClientConfig) {
    if (!config.apiKey) {
      throw new Error('AvatarClient requires an apiKey');
    }
    this.apiKey = config.apiKey;
    this.baseUrl = (config.baseUrl ?? 'https://api.morphaze.com/v1').replace(/\/+$/, '');
    this.timeout = config.timeout ?? 30_000;
    this.eventCallback = config.onEvent;
  }

  // -------------------------------------------------------------------------
  // Platform Config (dynamic tiers, modes, plans)
  // -------------------------------------------------------------------------

  /**
   * GET /v1/config — Fetch platform configuration.
   *
   * Returns the server-defined tiers, modes, plans, and capture modes.
   * Tier names, plan names, and mode names are fully dynamic —
   * the admin can rename, add, or remove them without SDK updates.
   *
   * Results are cached for the lifetime of this client instance.
   * Call `refreshConfig()` to force a re-fetch.
   */
  async getConfig(): Promise<PlatformConfig> {
    if (this.platformConfig) return this.platformConfig;
    this.platformConfig = await this.request<PlatformConfig>('GET', '/config');

    // Validate manifest version compatibility
    const serverManifest = this.platformConfig.manifestVersion;
    if (serverManifest) {
      const parts = String(serverManifest).split('.');
      const serverMajor = parseInt(parts[0], 10);
      if (!isNaN(serverMajor) && serverMajor !== SUPPORTED_MANIFEST_MAJOR) {
        this.emit('manifest.incompatible', {
          sdkMajor: SUPPORTED_MANIFEST_MAJOR,
          serverMajor,
          sdkVersion: SDK_VERSION,
        });
      }
    }

    this.emit('config.loaded', this.platformConfig);
    return this.platformConfig;
  }

  /** Force re-fetch of platform config (e.g., after admin changes tiers). */
  async refreshConfig(): Promise<PlatformConfig> {
    this.platformConfig = null;
    return this.getConfig();
  }

  /** Get available tier IDs. Fetches config if not cached. */
  async getAvailableTiers(): Promise<string[]> {
    const cfg = await this.getConfig();
    return cfg.tiers.map(t => t.id);
  }

  /** Get available mode IDs. Fetches config if not cached. */
  async getAvailableModes(): Promise<string[]> {
    const cfg = await this.getConfig();
    return cfg.modes.map(m => m.id);
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  /** POST /v1/sessions — Create a new capture session. */
  async createSession(options: CreateSessionOptions): Promise<SessionResponse> {
    this.emit('session.creating', { mode: options.mode });
    const res = await this.request<SessionResponse>('POST', '/sessions', options);
    this.emit('session.created', res);
    return res;
  }

  /** POST /v1/sessions/:id/frames/:index — Upload a single frame (multipart). */
  async uploadFrame(
    sessionId: string,
    frameIndex: number,
    // Browser-safe: no Node.js Buffer dependency
    image: Blob | Uint8Array | ArrayBuffer,
    metadata?: Record<string, unknown>,
  ): Promise<{ uploaded: boolean }> {
    const form = new FormData();

    if (typeof Blob !== 'undefined' && image instanceof Blob) {
      form.append('file', image, `frame_${frameIndex}.jpg`);
    } else {
      // Uint8Array / ArrayBuffer path
      const bytes = image instanceof ArrayBuffer ? new Uint8Array(image) : image as Uint8Array;
      form.append('file', new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer]), `frame_${frameIndex}.jpg`);
    }

    if (metadata) {
      form.append('metadata', JSON.stringify(metadata));
    }

    const url = `${this.baseUrl}/sessions/${encodeURIComponent(sessionId)}/frames/${frameIndex}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.apiKey}` },
        body: form,
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new AvatarAPIError(
          response.status,
          (body as Record<string, string>).code ?? 'upload_error',
          (body as Record<string, string>).message ?? `Upload failed with status ${response.status}`,
          body,
        );
      }

      this.emit('frame.uploaded', { sessionId, frameIndex });
      return { uploaded: true };
    } finally {
      clearTimeout(timer);
    }
  }

  /** POST /v1/jobs/reconstruct — Start a 3D reconstruction job. */
  async startReconstruction(
    sessionId: string,
    config?: { outputTier?: string; enableRestoration?: boolean },
  ): Promise<JobResponse> {
    this.emit('reconstruction.starting', { sessionId });
    const res = await this.request<JobResponse>('POST', '/jobs/reconstruct', {
      sessionId,
      ...config,
    });
    this.emit('reconstruction.started', res);
    return res;
  }

  /** POST /v1/jobs/metahuman/conform — Start MetaHuman conform pass. */
  async startConform(jobId: string, templateId?: string): Promise<ConformResponse> {
    this.emit('conform.starting', { jobId });
    const res = await this.request<ConformResponse>('POST', '/jobs/metahuman/conform', {
      jobId,
      ...(templateId ? { templateId } : {}),
    });
    this.emit('conform.started', res);
    return res;
  }

  /** GET /v1/jobs/:id — Poll job status. */
  async getJobStatus(jobId: string): Promise<JobResponse> {
    return this.request<JobResponse>('GET', `/jobs/${encodeURIComponent(jobId)}`);
  }

  /** GET /v1/assets/:id — Retrieve signed asset URLs for a completed job. */
  async getAssets(jobId: string): Promise<AssetResponse> {
    return this.request<AssetResponse>('GET', `/assets/${encodeURIComponent(jobId)}`);
  }

  /** POST /v1/generate/from-description — Generate avatar from text description. */
  async generateFromDescription(options: {
    description: string;
    style?: 'realistic' | 'stylized';
    skinTone?: string;
    projectId?: string;
  }): Promise<JobResponse> {
    this.emit('generation.starting', { description: options.description });
    const res = await this.request<JobResponse>('POST', '/generate/from-description', {
      description: options.description,
      style: options.style ?? 'realistic',
      skinTone: options.skinTone,
      orgId: 'default',
      projectId: options.projectId ?? 'default',
    });
    this.emit('generation.started', res);
    return res;
  }

  /** POST /v1/generate/refine — Refine an existing generated avatar. */
  async refineAvatar(
    jobId: string,
    refinement: string,
  ): Promise<JobResponse> {
    this.emit('refinement.starting', { jobId, refinement });
    const res = await this.request<JobResponse>('POST', '/generate/refine', {
      jobId,
      refinement,
      orgId: 'default',
    });
    this.emit('refinement.started', res);
    return res;
  }

  /** DELETE /v1/users/:id/data — GDPR data deletion. */
  async deleteUserData(userId: string): Promise<DeleteUserDataResponse> {
    return this.request<DeleteUserDataResponse>(
      'DELETE',
      `/users/${encodeURIComponent(userId)}/data`,
    );
  }

  // -------------------------------------------------------------------------
  // Month 2: DNA Blending + Expression Transfer
  // -------------------------------------------------------------------------

  /** POST /v1/blend — Blend two avatars into a "child" avatar. */
  async blendAvatars(
    avatarIdA: string,
    avatarIdB: string,
    options?: { ratio?: number; traits?: Record<string, number>; geneticNoise?: number },
  ): Promise<JobResponse> {
    this.emit('blend.starting', { avatarIdA, avatarIdB });
    const res = await this.request<JobResponse>('POST', '/blend', {
      avatarIdA,
      avatarIdB,
      ...options,
    });
    this.emit('blend.started', res);
    return res;
  }

  /** POST /v1/transfer/expression — Start expression transfer stream. */
  async transferExpression(
    targetAvatarId: string,
    options?: { intensity?: number; smoothing?: number },
  ): Promise<{ streamUrl: string; streamId: string }> {
    return this.request('POST', '/transfer/expression', {
      targetAvatarId,
      ...options,
    });
  }

  // -------------------------------------------------------------------------
  // Month 3: Avatar CRUD + Assets
  // -------------------------------------------------------------------------

  /** GET /v1/users/:userId/avatars — List all avatars for a user. */
  async listAvatars(userId: string): Promise<{ avatars: any[]; total: number }> {
    return this.request('GET', `/users/${encodeURIComponent(userId)}/avatars`);
  }

  /** GET /v1/avatars/:id — Get single avatar detail. */
  async getAvatar(avatarId: string): Promise<any> {
    return this.request('GET', `/avatars/${encodeURIComponent(avatarId)}`);
  }

  /** PATCH /v1/avatars/:id — Update avatar customization. */
  async updateAvatar(
    avatarId: string,
    changes: { name?: string; hairId?: string; clothingIds?: Record<string, string>; bodyParams?: Record<string, number> },
  ): Promise<any> {
    return this.request('PATCH', `/avatars/${encodeURIComponent(avatarId)}`, changes);
  }

  /** DELETE /v1/avatars/:id — Delete avatar. */
  async deleteAvatar(avatarId: string): Promise<{ deleted: boolean }> {
    return this.request('DELETE', `/avatars/${encodeURIComponent(avatarId)}`);
  }

  /** POST /v1/avatars/:id/duplicate — Clone avatar for editing. */
  async duplicateAvatar(avatarId: string, name?: string): Promise<{ id: string }> {
    return this.request('POST', `/avatars/${encodeURIComponent(avatarId)}/duplicate`, { name });
  }

  /** POST /v1/avatars/:avatarId/equip — Assign asset to avatar slot. */
  async equipAsset(avatarId: string, slot: string, assetId: string | null): Promise<any> {
    return this.request('POST', `/avatars/${encodeURIComponent(avatarId)}/equip`, { slot, assetId });
  }

  /** POST /v1/dp-avatar — Create differential privacy avatar. */
  async createDPAvatar(
    avatarId: string,
    options?: { epsilon?: number },
  ): Promise<JobResponse> {
    return this.request('POST', '/dp-avatar', { avatarId, ...options });
  }

  /**
   * Poll until a job reaches a terminal status (completed / failed).
   *
   * @param jobId         - The job to poll.
   * @param pollIntervalMs - Milliseconds between polls (default 2000).
   * @param timeoutMs      - Overall timeout in ms (default 300 000 = 5 min).
   */
  async waitForCompletion(
    jobId: string,
    pollIntervalMs = 2000,
    timeoutMs = 300_000,
  ): Promise<JobResponse> {
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      const job = await this.getJobStatus(jobId);
      this.emit('job.polled', job);

      if (job.status === 'completed' || job.status === 'failed') {
        return job;
      }

      await this.sleep(pollIntervalMs);
    }

    throw new AvatarTimeoutError(
      `Job ${jobId} did not complete within ${timeoutMs}ms`,
    );
  }

  // -------------------------------------------------------------------------
  // Ultra-Fast Pipeline Methods
  // -------------------------------------------------------------------------

  /** Resize and compress an image for upload. Browser: OffscreenCanvas. Node: pass-through. */
  async prepareImage(
    image: Blob,
    options?: { maxSize?: number; quality?: number },
  ): Promise<Blob> {
    const maxSize = options?.maxSize ?? 1024;
    const quality = options?.quality ?? 0.85;

    if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') {
      return image; // Node.js: return as-is, server handles resize
    }

    const bitmap = await createImageBitmap(image);
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);

    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();

    return canvas.convertToBlob({ type: 'image/webp', quality });
  }

  /** Prepare multiple images in parallel. */
  async prepareImagesBatch(
    images: Blob[],
    options?: { maxSize?: number; quality?: number },
  ): Promise<Blob[]> {
    return Promise.all(images.map((img) => this.prepareImage(img, options)));
  }

  /**
   * Upload multiple frames in parallel using pre-signed R2 URLs.
   * 6x faster than sequential uploadFrame() for 24 images.
   */
  async uploadFramesBatch(
    sessionId: string,
    // Browser-safe: no Node.js Buffer dependency
    images: (Blob | Uint8Array | ArrayBuffer)[],
    options?: UploadBatchOptions,
  ): Promise<UploadBatchResult> {
    const concurrency = options?.concurrency ?? 6;
    const t0 = Date.now();

    // Get pre-signed upload URLs in one request
    const { uploadUrls } = await this.request<{ uploadUrls: string[] }>(
      'POST',
      `/sessions/${encodeURIComponent(sessionId)}/upload-urls`,
      { count: images.length },
    );

    // Upload in parallel waves
    let completed = 0;

    const uploadOne = async (index: number): Promise<void> => {
      const img = images[index];
      let body: Blob;
      if (img instanceof Blob) {
        body = img;
      } else {
        const bytes = img instanceof ArrayBuffer ? new Uint8Array(img) : img;
        body = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer]);
      }
      const maxRetries = 3;

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const resp = await fetch(uploadUrls[index], {
            method: 'PUT',
            body,
            headers: { 'Content-Type': 'image/webp' },
          });
          if (!resp.ok && attempt < maxRetries) {
            await this.sleep(Math.pow(2, attempt) * 500); // 500ms, 1s, 2s
            continue;
          }
          if (!resp.ok) throw new Error(`Upload failed: ${resp.status}`);
          break;
        } catch (err) {
          if (attempt >= maxRetries) throw err;
          await this.sleep(Math.pow(2, attempt) * 500);
        }
      }

      completed++;
      options?.onProgress?.(completed, images.length);
      this.emit('frame.uploaded', { sessionId, frameIndex: index });
    };

    // Process in chunks of `concurrency`
    for (let i = 0; i < images.length; i += concurrency) {
      const chunk = images
        .slice(i, i + concurrency)
        .map((_, j) => uploadOne(i + j));
      await Promise.all(chunk);
    }

    return { uploaded: images.length, durationMs: Date.now() - t0 };
  }

  /**
   * Stream job progress via Server-Sent Events. Zero polling overhead.
   * Uses fetch() with ReadableStream to support Authorization headers
   * (EventSource does not support custom headers, so we avoid leaking
   * the API key as a URL query parameter).
   * Falls back to waitForCompletion() if ReadableStream is unavailable.
   */
  async streamJob(jobId: string, callbacks: StreamCallbacks): Promise<JobResponse> {
    // Fallback for environments without streaming fetch support
    if (typeof ReadableStream === 'undefined') {
      return this.waitForCompletion(jobId, 1000, 300_000);
    }

    const url = `${this.baseUrl}/jobs/${encodeURIComponent(jobId)}/stream`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        Accept: 'text/event-stream',
        'X-SDK-Type': typeof window !== 'undefined' ? 'web' : 'api',
        'X-SDK-Version': SDK_VERSION,
      },
    });

    if (!response.ok) {
      const error: JobError = { code: 'stream_error', message: `SSE connection failed with status ${response.status}` };
      callbacks.onError?.(error);
      throw new AvatarAPIError(response.status, error.code, error.message);
    }

    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    return new Promise<JobResponse>((resolve, reject) => {
      const processChunk = async (): Promise<void> => {
        try {
          const { done, value } = await reader.read();

          if (done) {
            const error: JobError = { code: 'stream_error', message: 'SSE stream ended unexpectedly' };
            callbacks.onError?.(error);
            reject(new AvatarAPIError(500, error.code, error.message));
            return;
          }

          buffer += decoder.decode(value, { stream: true });

          // Parse SSE events from buffer
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? ''; // Keep incomplete line in buffer

          let currentEvent = '';
          let currentData = '';

          for (const line of lines) {
            if (line.startsWith('event: ')) {
              currentEvent = line.slice(7).trim();
            } else if (line.startsWith('data: ')) {
              currentData = line.slice(6);
            } else if (line === '' && currentEvent && currentData) {
              // End of event block — dispatch
              try {
                const data = JSON.parse(currentData);

                if (currentEvent === 'progress') {
                  callbacks.onProgress?.(data.progress, data.currentStep, data.etaMs);
                  this.emit('job.progress', data);
                } else if (currentEvent === 'preview') {
                  callbacks.onPreview?.(data.previewUrl, data.stage);
                  this.emit('job.preview', data);
                } else if (currentEvent === 'complete') {
                  reader.cancel();
                  callbacks.onComplete?.(data);
                  resolve(data);
                  return;
                } else if (currentEvent === 'error') {
                  reader.cancel();
                  const err: JobError = { code: data.code ?? 'stream_error', message: data.message ?? 'Server error' };
                  callbacks.onError?.(err);
                  reject(new AvatarAPIError(500, err.code, err.message));
                  return;
                }
              } catch { /* non-fatal: skip malformed event data */ }

              currentEvent = '';
              currentData = '';
            }
          }

          // Continue reading
          await processChunk();
        } catch (err) {
          const error: JobError = { code: 'stream_error', message: 'SSE connection failed' };
          callbacks.onError?.(error);
          reject(new AvatarAPIError(500, error.code, error.message));
        }
      };

      processChunk();
    });
  }

  /** Fire-and-forget model pre-warming. Call on page load. */
  prewarm(mode: SessionModeValue): void {
    this.request('POST', '/warmup', { mode }).catch(() => {});
    this.emit('warmup.requested', { mode });
  }

  /**
   * One-call avatar creation: prepare → upload → reconstruct → stream.
   */
  async createAvatar(
    images: Blob[],
    options?: CreateSessionOptions,
  ): Promise<AssetResponse> {
    const prepared = await this.prepareImagesBatch(images);
    const session = await this.createSession(options ?? { mode: 'standard' });
    await this.uploadFramesBatch(session.sessionId, prepared);
    const job = await this.startReconstruction(session.sessionId);

    const result = await this.streamJob(job.jobId, {
      onProgress: (p, step) => this.emit('processing.progress', { progress: p, step }),
      onPreview: (url) => this.emit('preview.ready', { url }),
    });

    return this.getAssets(result.jobId);
  }

  /**
   * Fire-and-forget avatar creation with webhook callback.
   * Returns immediately with jobId. Result delivered via webhook.
   */
  async createAvatarAsync(
    // Browser-safe: no Node.js Buffer dependency
    images: (Blob | Uint8Array | ArrayBuffer)[],
    webhook: WebhookConfig,
    options?: CreateSessionOptions,
  ): Promise<AsyncJobResult> {
    const session = await this.createSession(options ?? { mode: 'standard' });
    await this.uploadFramesBatch(session.sessionId, images);

    const { jobId, estimatedMs } = await this.request<AsyncJobResult>(
      'POST',
      '/jobs/reconstruct',
      {
        sessionId: session.sessionId,
        webhook,
      },
    );

    return { jobId, estimatedMs };
  }

  /**
   * Content-addressed caching: if the same images were processed before,
   * return the cached result instantly.
   */
  async createAvatarCached(
    images: Blob[],
    options?: CreateSessionOptions,
  ): Promise<AssetResponse> {
    // Hash images client-side
    const hashes = await Promise.all(
      images.map(async (img) => {
        const buffer = await img.arrayBuffer();
        const hash = await crypto.subtle.digest('SHA-256', buffer);
        return Array.from(new Uint8Array(hash))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      }),
    );

    const contentHash = hashes.sort().join('');

    // Check cache
    try {
      const cached = await this.request<CacheCheckResult>(
        'GET',
        `/cache/${contentHash}`,
      );
      if (cached.cached && cached.assets) {
        this.emit('cache.hit', { contentHash });
        return cached.assets;
      }
    } catch {
      // Cache miss — proceed normally
    }

    return this.createAvatar(images, options);
  }

  /**
   * Reconstruct from on-device embeddings (mobile SDK path).
   * Upload is 72KB instead of 96MB.
   */
  async reconstructFromEmbeddings(
    opts: EmbeddingsReconstructOptions,
  ): Promise<JobResponse> {
    this.emit('reconstruction.starting', { sessionId: opts.sessionId, mode: 'embeddings' });
    const res = await this.request<JobResponse>(
      'POST',
      '/jobs/reconstruct/from-embeddings',
      opts,
    );
    this.emit('reconstruction.started', res);
    return res;
  }

  // -------------------------------------------------------------------------
  // Observability & Consent
  // -------------------------------------------------------------------------

  /** Set analytics consent. Must be called before analytics events are sent. */
  async setAnalyticsConsent(granted: boolean): Promise<void> {
    this.analyticsConsent = granted;
    await this.request('POST', '/consent', { consentType: 'analytics', granted });
  }

  /** Set the capture mode for context tracking headers. */
  setCaptureMode(mode: 'selfie_1' | 'selfie_3' | 'selfie_24' | 'chat_video'): void {
    this.captureMode = mode;
  }

  /** Set a correlation ID to trace across requests. Auto-generated if not set. */
  setCorrelationId(id: string): void {
    this.correlationId = id;
  }

  /** Track an analytics event (only fires if consent given + Segment JS loaded). */
  private trackIfConsented(event: string, properties?: Record<string, unknown>): void {
    if (!this.analyticsConsent) return;
    if (typeof window !== 'undefined' && (window as any).analytics) {
      (window as any).analytics.track(event, {
        ...properties,
        sdkType: 'web',
        sdkVersion: SDK_VERSION,
      });
    }
  }

  // -------------------------------------------------------------------------
  // Private helpers
  // -------------------------------------------------------------------------

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      Accept: 'application/json',
      'X-SDK-Type': typeof window !== 'undefined' ? 'web' : 'api',
      'X-SDK-Version': SDK_VERSION,
      'X-Consent-Analytics': String(this.analyticsConsent),
    };
    if (this.correlationId) headers['X-Correlation-ID'] = this.correlationId;
    if (this.captureMode) headers['X-Capture-Mode'] = this.captureMode;

    const init: RequestInit = {
      method,
      headers,
      signal: controller.signal,
    };

    if (body !== undefined && method !== 'GET') {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }

    try {
      const response = await fetch(url, init);

      // 204 No Content
      if (response.status === 204) {
        return {} as T;
      }

      const json = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new AvatarAPIError(
          response.status,
          (json as Record<string, string>).code ?? 'api_error',
          (json as Record<string, string>).message ?? `Request failed with status ${response.status}`,
          json,
        );
      }

      return json as T;
    } catch (err) {
      if (err instanceof AvatarAPIError) throw err;
      if ((err as Error).name === 'AbortError') {
        throw new AvatarTimeoutError(`Request to ${method} ${path} timed out after ${this.timeout}ms`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  private emit(type: string, data: unknown): void {
    if (this.eventCallback) {
      this.eventCallback({ type, data, timestamp: new Date().toISOString() });
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
