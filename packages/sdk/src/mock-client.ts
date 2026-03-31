/**
 * Mock Avatar Client — Offline development mode.
 *
 * Returns pre-computed responses for all SDK API methods.
 * No network required. No API key needed. No credits consumed.
 *
 * Usage:
 *   import { MockAvatarClient } from '@morphaze/avatar-sdk/mock';
 *   const client = new MockAvatarClient();
 *   const session = await client.createSession({ mode: 'quick' });
 *   // Returns instantly with mock data
 *
 * Use cases:
 *   - Prototyping UI without API key
 *   - Unit testing SDK integrations
 *   - Offline development (planes, cafes, no billing anxiety)
 *   - CI/CD pipeline testing
 */

import type {
  CreateSessionOptions,
  SessionResponse,
  JobResponse,
  AssetResponse,
  ConformResponse,
  DeleteUserDataResponse,
  PlatformConfig,
  StreamCallbacks,
  JobError,
} from './types';

// ---------------------------------------------------------------------------
// Mock Data
// ---------------------------------------------------------------------------

const MOCK_SESSION: SessionResponse = {
  sessionId: 'mock_session_001',
  uploadUrl: 'https://mock.morphaze.com/upload',
  maxFrames: 24,
  expiresAt: new Date(Date.now() + 3600_000).toISOString(),
};

const MOCK_JOB_COMPLETED: JobResponse = {
  jobId: 'mock_job_001',
  status: 'completed',
  progress: 1.0,
  steps: [
    { name: 'face_detection', status: 'completed', durationMs: 15 },
    { name: 'identity_embedding', status: 'completed', durationMs: 20 },
    { name: 'shape_reconstruction', status: 'completed', durationMs: 35 },
    { name: 'texture_projection', status: 'completed', durationMs: 50 },
    { name: 'quality_review', status: 'completed', durationMs: 5 },
    { name: 'package_assembly', status: 'completed', durationMs: 150 },
  ],
  confidence: 0.94,
  qa: {
    preConformStatus: 'passed',
    preConformReasonCode: undefined,
    preConformSummary: 'Mock QA passed — all metrics within thresholds.',
  },
};

const MOCK_ASSETS: AssetResponse = {
  jobId: 'mock_job_001',
  status: 'ready',
  outputTier: 'standard',
  assets: {
    'mesh.glb': 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models/main/2.0/Duck/glTF-Binary/Duck.glb',
    'identity.json': '{"shape": [0.1, -0.2, 0.05], "confidence": 0.94}',
  },
  quality: {
    confidence: 0.94,
    shapeConsistency: 0.97,
    textureCoverage: 0.91,
  },
  expiresAt: new Date(Date.now() + 86400_000).toISOString(),
};

const MOCK_CONFIG: PlatformConfig = {
  tiers: [
    { id: 'preview', label: 'Preview', description: 'Quick preview', latencyTarget: '<3s', countsAsAvatar: false, requiredEntitlement: null },
    { id: 'standard', label: 'Standard', description: 'Standard 3D avatar', latencyTarget: '10-30s', countsAsAvatar: true, requiredEntitlement: 'apiAccess' },
  ],
  modes: [
    { id: 'quick', label: 'Quick (1 photo)', maxFrames: 1, minConfidence: 0.75 },
    { id: 'standard', label: 'Standard (3 photos)', maxFrames: 3, minConfidence: 0.85 },
    { id: 'ultra', label: 'Ultra (24 photos)', maxFrames: 24, minConfidence: 0.985 },
  ],
  plans: [
    { id: 'free', label: 'Free', monthlyAvatars: 100, overageRate: 0, entitlements: ['apiAccess'] },
  ],
  defaultTier: 'standard',
  defaultMode: 'quick',
  captureModesAvailable: ['selfie_1', 'selfie_3', 'selfie_24', 'chat_video'],
  sdkVersion: '0.1.0',
  manifestVersion: '4.1',
};

// ---------------------------------------------------------------------------
// Mock Client
// ---------------------------------------------------------------------------

export class MockAvatarClient {
  private latencyMs: number;

  /**
   * @param options.latencyMs Simulated network latency (default 100ms).
   *                          Set to 0 for instant responses in tests.
   */
  constructor(options?: { latencyMs?: number }) {
    this.latencyMs = options?.latencyMs ?? 100;
  }

  private async delay(): Promise<void> {
    if (this.latencyMs > 0) {
      await new Promise((r) => setTimeout(r, this.latencyMs));
    }
  }

  async getConfig(): Promise<PlatformConfig> {
    await this.delay();
    return { ...MOCK_CONFIG };
  }

  async createSession(_options: CreateSessionOptions): Promise<SessionResponse> {
    await this.delay();
    return { ...MOCK_SESSION, sessionId: `mock_session_${Date.now()}` };
  }

  async uploadFrame(
    _sessionId: string,
    _frameIndex: number,
    _image: Blob | Uint8Array | ArrayBuffer,
  ): Promise<{ uploaded: boolean }> {
    await this.delay();
    return { uploaded: true };
  }

  async startReconstruction(
    _sessionId: string,
  ): Promise<JobResponse> {
    await this.delay();
    return { ...MOCK_JOB_COMPLETED, jobId: `mock_job_${Date.now()}`, status: 'processing', progress: 0 };
  }

  async waitForCompletion(_jobId: string): Promise<JobResponse> {
    // Simulate processing time
    await new Promise((r) => setTimeout(r, Math.max(this.latencyMs * 5, 500)));
    return { ...MOCK_JOB_COMPLETED };
  }

  async streamJob(
    _jobId: string,
    callbacks: StreamCallbacks,
  ): Promise<JobResponse> {
    // Simulate progressive updates
    const steps = [0.15, 0.30, 0.60, 0.90, 1.0];
    for (const progress of steps) {
      await new Promise((r) => setTimeout(r, this.latencyMs));
      callbacks.onProgress?.(progress, `step_${Math.floor(progress * 10)}`, 100);
      if (progress === 0.6) {
        callbacks.onPreview?.(MOCK_ASSETS.assets['mesh.glb'], 'coarse_shape');
      }
    }
    const result = { ...MOCK_JOB_COMPLETED, assets: MOCK_ASSETS };
    callbacks.onComplete?.(result as any);
    return MOCK_JOB_COMPLETED;
  }

  async getAssets(_jobId: string): Promise<AssetResponse> {
    await this.delay();
    return { ...MOCK_ASSETS };
  }

  async startConform(_jobId: string): Promise<ConformResponse> {
    await this.delay();
    return { conformJobId: `mock_conform_${Date.now()}`, status: 'processing' };
  }

  async deleteUserData(_userId: string): Promise<DeleteUserDataResponse> {
    await this.delay();
    return { status: 'deleted' };
  }

  async prewarm(): Promise<void> {
    await this.delay();
  }

  async createAvatar(
    _images: (Blob | Uint8Array | ArrayBuffer)[],
  ): Promise<AssetResponse> {
    await new Promise((r) => setTimeout(r, this.latencyMs * 10));
    return { ...MOCK_ASSETS };
  }
}
