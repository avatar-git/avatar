/**
 * Avatar Server — Identity Reconstruction Pipeline
 *
 * This server handles the heavy ML inference that cannot run in browser:
 * - MICA metric identity shape (ArcFace → 300 FLAME shape dims)
 * - DECA ResNet50 high-quality coarse reconstruction
 * - DECA Detail Decoder (wrinkle/pore displacement maps)
 * - Optional: GFPGAN/ESRGAN photo restoration
 * - Optional: EMOCA/SMIRK/SPECTRE expression refinement
 * - Texture preparation and cleanup
 * - MetaHuman handoff package assembly
 *
 * Architecture: Browser captures → Server reconstructs → Unreal conforms
 */

// Sentry error tracking
export { initSentry, captureException, captureMessage } from './lib/sentry.js';

export { captureRouter } from './api/capture.js';
export { reconstructRouter } from './api/reconstruct.js';
export { healthRouter } from './api/health.js';
export { metahumanRouter } from './api/metahuman.js';
export { jobRouter } from './api/job.js';
export { ServerModelRegistry } from './config/server-models.js';

// Ultra-fast pipeline endpoints
export { uploadUrlsRouter } from './api/upload-urls.js';
export { streamRouter, emitJobEvent } from './api/stream.js';
export { warmupRouter } from './api/warmup.js';
export { cacheRouter, cacheResult } from './api/cache.js';
export { fromEmbeddingsRouter } from './api/from-embeddings.js';
export { batchRouter } from './api/batch.js';

// Deep Stack: MetaHuman-to-Web pipeline
export { deepStackRouter } from './api/deep-stack.js';

// CORS + Domain Lock + Security Headers
export { corsMiddleware, domainLockMiddleware } from './middleware/cors.js';
export { securityHeadersMiddleware } from './middleware/security-headers.js';
export { CircuitBreaker } from './lib/circuit-breaker.js';

// Real-time infrastructure
export { attachWebSocketServer, pushJobProgress } from './api/websocket.js';
export { BlenderPool } from './workers/blender-pool.js';

// Audio2Face: audio capture → blendshape streaming
export { audio2faceRouter } from './api/audio2face.js';
export { audioStreamRouter, handleAudioStreamMessage } from './api/audio-stream.js';

// Observability, metering & marketing intelligence
export { consentRouter } from './api/consent.js';
export { keysRouter } from './api/keys.js';
export { contextMiddleware } from './middleware/context.js';
export { rateLimitMiddleware } from './middleware/rate-limit.js';
export { quotaMiddleware } from './middleware/quota.js';
export { trackEvent, identifyOrg, flushAnalytics } from './lib/analytics.js';
export { generateCorrelationId, isEUCountry } from './lib/event-context.js';
export type { EventContext, GeoInfo } from './lib/event-context.js';
export {
  createStripeCustomer,
  createCheckoutSession,
  reportUsage,
  handleStripeWebhook,
} from './billing/stripe-integration.js';
export { billingRouter } from './api/billing.js';

// Video-to-mesh reconstruction pipeline
export { reconstructFromVideo } from './pipeline/video-reconstruction.js';
export type { VideoFrame, VideoReconstructionConfig, VideoReconstructionResult } from './pipeline/video-reconstruction.js';

// Month 2: Video streaming + DNA blending + identity consistency
export { streamReconstructRouter } from './api/stream-reconstruct.js';
export { TemporalFusionEngine, fuseVideoFrames } from './pipeline/temporal-fusion.js';
export type { VideoFusionResult, SPARKTrackingFrameCompat } from './pipeline/temporal-fusion.js';
export { blendFlameParams, blendMicaShapes } from './blend/avatar-dna.js';
export { applyCanonicalPrior, updateCanonical, deleteCanonical } from './identity/canonical-store.js';
export { ExpressionRetargeter } from './transfer/expression-retarget.js';

// Month 3: Avatar CRUD + assets + body + privacy + config
export { avatarsRouter } from './api/avatars.js';
export { assetsRouter } from './api/assets/upload.js';
export { configRouter } from './api/config.js';
export { slidersToBetas, inferBody, mergeHeadAndBody } from './body/smplx-inference.js';
export type { BodyResult, BodyResultUnavailable, BodySliderParams } from './body/smplx-inference.js';
export { privatizeFLAMEShape } from './privacy/dp-avatar.js';
export { validateMixamoCompatibility, getMixamoMappingMetadata } from './export/mixamo-rig.js';

// Morphaze Pulse — Presence token API
export { presenceRouter } from './api/presence-token.js';

// Chat mode — 6 avatar generation pipelines (P2-P6)
export { chatGenerateRouter } from './api/chat-generate.js';

// HuggingFace Space integration (ReStyle + GFPGAN preprocessing)
export { restyleViaSpace, gfpganViaSpace, checkSpaceHealth } from './lib/hf-space-client.js';

// Observability: health probes + metrics
export { getHealthStatus, setHealthProbe, registerRealProbes, checkHealth } from './lib/health.js';
export { metrics } from './lib/metrics.js';
export type { ExecutionOrigin } from './lib/event-context.js';

/**
 * Initialize server subsystems. Call once at server startup BEFORE
 * accepting requests. Activates real health probes and logs readiness.
 *
 * Usage (in the consuming Express app):
 *   import { initializeServer } from '@morphaze/server';
 *   initializeServer();
 *   app.listen(3001);
 */
export async function initializeServer(): Promise<void> {
  const mode = process.env.DEPLOYMENT_MODE ?? 'dev_local';

  // Validate required environment variables for this deployment mode
  const { validateEnvironment } = await import('./lib/env-validator.js');
  const envResult = validateEnvironment(mode);
  if (!envResult.valid && mode.startsWith('production')) {
    throw new Error(
      `[SERVER] Cannot start in ${mode}: missing env vars: ${envResult.missing.join(', ')}`,
    );
  }

  // Activate real health probes (replace stubs with Prisma/R2/Mistral checks)
  const { registerRealProbes: activate } = await import('./lib/health.js');
  activate();

  console.log(`[SERVER] Initialized (mode=${mode}, health probes active, env ${envResult.valid ? 'OK' : 'DEGRADED'})`);
}

// Runtime validation helpers
export { validateRequired, validateStringField } from './lib/validate.js';

// Schema validation
export { validateBody, validateQuery } from './middleware/validate.js';
export {
  CURRENT_SCHEMA_VERSION,
  SCHEMA_REGISTRY,
  reconstructSchema,
  reconstructAndConformSchema,
  reconstructFromVideoSchema,
  captureSessionCreateSchema,
  captureAnalyzeSchema,
  batchSubmitSchema,
  uploadUrlsSchema,
  consentSchema,
} from './schemas/index.js';

// P0 Critical: Job persistence, license gate, GDPR compliance
export { jobStore } from './lib/job-store.js';
export { reconstructionStore } from './lib/reconstruction-store.js';
export { assertModelLicensed, getModelLicenseClass, getAllowedModels } from './lib/license-guard.js';
export { eraseUserData } from './privacy/erasure-handler.js';
export { runRetentionCron, startRetentionCron } from './privacy/retention-cron.js';
export { createLiveSession, parseTrackingFrame, addFrameToSession, selectBestLiveFrames } from './pipeline/live-stream-fusion.js';
export type { LiveSessionState, LiveTrackingFrame } from './pipeline/live-stream-fusion.js';

export type {
  CaptureSession,
  ReconstructionJob,
  MetaHumanPackage,
  IdentityResult,
} from './types.js';
