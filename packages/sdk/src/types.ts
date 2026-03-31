/**
 * Avatar SDK — Shared Types
 *
 * Re-exported from @morphaze/avatar-sdk for developer convenience.
 */

// ---------------------------------------------------------------------------
// Enums / Constants
//
// IMPORTANT: These are DEFAULT values. Tier names, plan names, and mode names
// are fully dynamic and configurable by the server. The SDK fetches the
// canonical list from GET /v1/config at init time.
//
// These defaults exist so the SDK works without a server round-trip and
// provides type hints during development. Production code should use
// the values returned by AvatarClient.getConfig() rather than these constants.
// ---------------------------------------------------------------------------

/** Default output tiers. Server may add, rename, or remove tiers. */
export const OutputTier = {
  Preview: 'preview',
  Standard: 'standard',
  MetaHumanReady: 'metahuman_ready',
  MetaHumanConformed: 'metahuman_conformed',
} as const;

/**
 * Output tier value. Use `string` in API-facing code to accept
 * server-defined custom tiers. Use `OutputTierValue` only for
 * compile-time checks against known defaults.
 */
export type OutputTierValue = (typeof OutputTier)[keyof typeof OutputTier];

export const ReasonCode = {
  LowConfidence: 'low_confidence',
  OcclusionDetected: 'occlusion_detected',
  InsufficientCoverage: 'insufficient_coverage',
  BlurryInput: 'blurry_input',
  LightingInconsistency: 'lighting_inconsistency',
  PoseOutOfRange: 'pose_out_of_range',
  TextureArtifact: 'texture_artifact',
} as const;

export type ReasonCodeValue = (typeof ReasonCode)[keyof typeof ReasonCode];

/** Default session modes. Server may define additional modes. */
export const SessionMode = {
  Quick: 'quick',
  Standard: 'standard',
  Ultra: 'ultra',
  Video: 'video',
  Live: 'live',
  TextToAvatar: 'text_to_avatar',
} as const;

export type SessionModeValue = (typeof SessionMode)[keyof typeof SessionMode];

// ---------------------------------------------------------------------------
// Dynamic Platform Config (fetched from server at runtime)
// ---------------------------------------------------------------------------

/** Server-defined tier configuration. Fetched via GET /v1/config. */
export interface TierConfig {
  id: string;
  label: string;
  description: string;
  latencyTarget: string;
  countsAsAvatar: boolean;
  requiredEntitlement: string | null;
}

/** Server-defined session mode configuration. */
export interface ModeConfig {
  id: string;
  label: string;
  maxFrames: number;
  minConfidence: number;
}

/** Server-defined billing plan. */
export interface PlanConfig {
  id: string;
  label: string;
  monthlyAvatars: number;
  overageRate: number;
  entitlements: string[];
}

/**
 * Full platform configuration returned by GET /v1/config.
 * All tier/mode/plan names are dynamic — the SDK never hardcodes them.
 */
export interface PlatformConfig {
  tiers: TierConfig[];
  modes: ModeConfig[];
  plans: PlanConfig[];
  defaultTier: string;
  defaultMode: string;
  captureModesAvailable: string[];
  sdkVersion: string;
  manifestVersion: string;
}

// ---------------------------------------------------------------------------
// SDK Event
// ---------------------------------------------------------------------------

export interface SDKEvent {
  type: string;
  data: unknown;
  timestamp: string;
}

// ---------------------------------------------------------------------------
// Client Config
// ---------------------------------------------------------------------------

export interface AvatarClientConfig {
  apiKey: string;
  baseUrl?: string;
  timeout?: number;
  onEvent?: (event: SDKEvent) => void;
}

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------

export interface CreateSessionOptions {
  /** Session mode. Use SessionMode constants or any server-defined mode string. */
  mode: SessionModeValue | string;
  /** Output tier. Use OutputTier constants or any server-defined tier string. */
  outputTier?: OutputTierValue | string;
  userId?: string;
  metadata?: Record<string, unknown>;
}

export interface SessionResponse {
  sessionId: string;
  uploadUrl: string;
  maxFrames: number;
  expiresAt: string;
}

// ---------------------------------------------------------------------------
// Job
// ---------------------------------------------------------------------------

export interface JobStep {
  name: string;
  status: string;
  durationMs?: number;
}

export interface JobQA {
  preConformStatus?: string;
  preConformReasonCode?: string;
  preConformSummary?: string;
}

export interface JobError {
  code: string;
  message: string;
}

export interface JobResponse {
  jobId: string;
  status: string;
  progress: number;
  steps: JobStep[];
  confidence?: number;
  qa?: JobQA;
  error?: JobError;
}

// ---------------------------------------------------------------------------
// Assets
// ---------------------------------------------------------------------------

export interface AssetQuality {
  confidence: number;
  shapeConsistency?: number;
  textureCoverage?: number;
}

export interface AssetResponse {
  jobId: string;
  status: string;
  outputTier: string;
  assets: Record<string, string>;
  quality: AssetQuality;
  expiresAt: string;
}

// ---------------------------------------------------------------------------
// Conform
// ---------------------------------------------------------------------------

export interface ConformResponse {
  conformJobId: string;
  status: string;
}

// ---------------------------------------------------------------------------
// Webhook
// ---------------------------------------------------------------------------

export interface WebhookPayload {
  event:
    | 'job.started' | 'job.progress' | 'job.completed' | 'job.failed'
    | 'job.preview.ready' | 'job.qa.passed' | 'job.qa.failed'
    | 'conform.completed' | 'conform.failed'
    | 'batch.progress' | 'batch.complete';
  jobId: string;
  timestamp: string;
  data: JobResponse | AssetResponse;
}

// ---------------------------------------------------------------------------
// GDPR
// ---------------------------------------------------------------------------

export interface DeleteUserDataResponse {
  status: string;
}

// ---------------------------------------------------------------------------
// Batch Upload
// ---------------------------------------------------------------------------

export interface UploadBatchOptions {
  concurrency?: number;
  onProgress?: (uploaded: number, total: number) => void;
}

export interface UploadBatchResult {
  uploaded: number;
  durationMs: number;
}

// ---------------------------------------------------------------------------
// SSE Streaming
// ---------------------------------------------------------------------------

export interface StreamCallbacks {
  onProgress?: (progress: number, step: string, etaMs?: number) => void;
  onPreview?: (previewUrl: string, stage: string) => void;
  onComplete?: (result: JobResponse & { assets: AssetResponse }) => void;
  onError?: (error: JobError) => void;
}

// ---------------------------------------------------------------------------
// Prewarm
// ---------------------------------------------------------------------------

export interface PrewarmOptions {
  mode: SessionModeValue;
}

// ---------------------------------------------------------------------------
// Webhook Config (for async jobs)
// ---------------------------------------------------------------------------

export interface WebhookConfig {
  url: string;
  headers?: Record<string, string>;
  events?: string[];
}

export interface AsyncJobResult {
  jobId: string;
  estimatedMs: number;
}

// ---------------------------------------------------------------------------
// From-Embeddings (mobile SDK path)
// ---------------------------------------------------------------------------

export interface EmbeddingFrame {
  frameIndex: number;
  arcfaceEmbedding: number[];
  flameParams: number[];
  headPose: number[];
  crop112Jpeg?: string; // base64-encoded JPEG
}

export interface EmbeddingsReconstructOptions {
  sessionId: string;
  frames: EmbeddingFrame[];
  hmac: string;
}

// ---------------------------------------------------------------------------
// Batch Jobs
// ---------------------------------------------------------------------------

export interface BatchItem {
  // Browser-safe: no Node.js Buffer dependency
  images: (Blob | Uint8Array | ArrayBuffer)[];
  metadata?: Record<string, unknown>;
}

export interface BatchSubmitResult {
  batchId: string;
  jobIds: string[];
  estimatedMs: number;
}

export interface BatchStatus {
  batchId: string;
  total: number;
  completed: number;
  failed: number;
  status: 'processing' | 'completed' | 'partial_failure';
}

// ---------------------------------------------------------------------------
// Content Cache
// ---------------------------------------------------------------------------

export interface CacheCheckResult {
  cached: boolean;
  jobId?: string;
  assets?: AssetResponse;
}
