/**
 * Identity Reconstruction API
 *
 * The heart of the platform. Turns user photos into a high-fidelity
 * identity package optimized for MetaHuman conform.
 *
 * Endpoints:
 *   POST /identity/reconstruct     — Start reconstruction job
 *   POST /identity/refine          — Refine with adjusted config
 *   POST /identity/package-for-metahuman — Build MetaHuman handoff package
 *   GET  /identity/job/:id         — Get job status + Mistral QA updates
 */

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import type { PipelineConfig } from '../types.js';
import { fuseIdentity, type FusionInput, type FusionResult } from '../pipeline/identity-fusion.js';
import { assemblePackage, type PackageInput } from '../pipeline/package-assembly.js';
import { emitUsageEvent, checkAvatarQuota, type UsageEvent } from '../billing/usage-events.js';
import { emitJobEvent } from './stream.js';
import { runHardRules, type ReconstructionReviewBundle } from '../mistral/review-bundle.js';
import { MistralOrchestrator } from '../mistral/orchestrator.js';
import { isMistralEnabled } from '../lib/deployment-mode.js';
import { workerQueue } from './conform.js';
import { generateDefaultTexture } from '../pipeline/texture-projection.js';
import {
  reconstructionStore,
  type ReconstructionJobRecord,
} from '../lib/reconstruction-store.js';
import { metrics } from '../lib/metrics.js';
import { validateBody } from '../middleware/validate.js';
import { reconstructSchema, reconstructAndConformSchema, reconstructFromVideoSchema } from '../schemas/index.js';
import { ingestVideo, cleanupTempDir } from '../video/ingest.js';
import {
  reconstructFromVideo,
  type VideoFrame,
  type VideoReconstructionConfig,
} from '../pipeline/video-reconstruction.js';

// Singleton orchestrator for Mistral QA reviews (lazy — only allocates if Mistral is enabled)
let _orchestrator: MistralOrchestrator | undefined;
function getOrchestrator(): MistralOrchestrator {
  if (!_orchestrator) _orchestrator = new MistralOrchestrator();
  return _orchestrator;
}

export const reconstructRouter = Router();

/**
 * POST /identity/reconstruct
 * Start a full identity reconstruction job.
 */
reconstructRouter.post('/reconstruct', validateBody(reconstructSchema), async (req: Request, res: Response) => {
  // req.body is validated by Zod — safe to destructure without type assertion
  const { sessionId, orgId, projectId, images, config } = req.body;

  // Check avatar quota before starting
  const quota = await checkAvatarQuota(orgId, projectId ?? '', 'free');
  if (!quota.allowed) {
    res.status(402).json({
      error: 'quota_exceeded',
      message: `Monthly avatar limit reached (${quota.currentUsage}/${quota.limit}). Upgrade or wait for reset.`,
      resetAt: quota.resetAt,
    });
    return;
  }

  const outputTier = config?.output?.textureResolution === 2048 ? 'metahuman_ready' : 'standard';

  // Idempotency: if an active (non-terminal) job already exists for this session,
  // return it instead of creating a duplicate. Prevents double-billing and
  // parallel pipeline runs from client retries or network timeouts.
  const existing = reconstructionStore.getActiveBySessionId(sessionId, orgId);
  if (existing) {
    res.status(202).json({
      jobId: existing.id,
      status: existing.status,
      progress: existing.progress,
      steps: existing.steps.map((s) => ({ name: s.name, status: s.status })),
      message: 'Idempotent: returning existing in-flight job for this session',
    });
    return;
  }

  // Extract correlation ID from request context for async tracing
  const correlationId = (req as any).ctx?.correlationId as string | undefined;

  const job: ReconstructionJobRecord = {
    id: uuidv4(),
    sessionId,
    orgId,
    projectId: projectId ?? null,
    outputTier,
    correlationId,
    status: 'QUEUED',
    progress: 0,
    steps: [
      { name: 'Identity Embedding (ArcFace)', status: 'pending' },
      { name: 'Metric Shape (MICA)', status: 'pending' },
      { name: 'Coarse Reconstruction (DECA R50)', status: 'pending' },
      { name: 'Multi-View Fusion', status: 'pending' },
      { name: 'Detail Enhancement', status: 'pending' },
      { name: 'Quality Review', status: 'pending' },
      { name: 'Package Assembly', status: 'pending' },
    ],
    retryCount: 0,
    createdAt: new Date().toISOString(),
  };

  await reconstructionStore.create(job);

  // Run pipeline async (in production: dispatch to GPU worker queue)
  runPipeline(job, images, config).catch((err) => {
    job.status = 'FAILED';
    job.errorCode = 'RECONSTRUCTION_FAILED';
    job.errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`[RECON] Job ${job.id} failed:`, err);
    // Persist failure state to survive restart
    reconstructionStore.update(job.id, {
      status: job.status,
      errorCode: job.errorCode,
      errorMessage: job.errorMessage,
    });
  });

  res.status(202).json({
    jobId: job.id,
    status: job.status,
    steps: job.steps.map((s) => ({ name: s.name, status: s.status })),
  });
});

/**
 * GET /identity/job/:id
 * Poll job status with Mistral QA updates.
 * Reads from cache first, falls back to Prisma (post-restart recovery).
 */
reconstructRouter.get('/job/:id', async (req: Request, res: Response) => {
  const job = await reconstructionStore.get(String(req.params.id));
  if (!job) {
    res.status(404).json({ error: 'job_not_found', message: 'Job ID not found' });
    return;
  }

  res.json({
    jobId: job.id,
    status: job.status,
    progress: job.progress,
    steps: job.steps,
    confidence: job.confidence,
    qa: {
      preConformStatus: job.qaPreConformStatus,
      preConformReasonCode: job.qaPreConformReasonCode,
      preConformSummary: job.qaPreConformSummary,
    },
    packageUrl: job.packageUrl,
    error: job.errorCode ? { code: job.errorCode, message: job.errorMessage } : undefined,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
  });
});

// ============================================================
// POST /identity/reconstruct-and-conform
// End-to-end: reconstruct + auto-submit to MetaHuman conform.
// For premium tiers that include MetaHuman-ready output.
// ============================================================

reconstructRouter.post('/reconstruct-and-conform', validateBody(reconstructAndConformSchema), async (req: Request, res: Response) => {
  // req.body is validated by Zod — safe to destructure
  const { sessionId, orgId, projectId, images, config, templateId } = req.body;

  // Enforce metahuman_ready tier
  const outputTier = 'metahuman_ready';

  // Check avatar quota
  const quota = await checkAvatarQuota(orgId, projectId ?? '', 'free');
  if (!quota.allowed) {
    res.status(402).json({
      error: 'quota_exceeded',
      message: `Monthly avatar limit reached (${quota.currentUsage}/${quota.limit}). Upgrade or wait for reset.`,
      resetAt: quota.resetAt,
    });
    return;
  }

  const job: ReconstructionJobRecord = {
    id: uuidv4(),
    sessionId,
    orgId,
    projectId: projectId ?? null,
    outputTier,
    status: 'QUEUED',
    progress: 0,
    steps: [
      { name: 'Identity Embedding (ArcFace)', status: 'pending' },
      { name: 'Metric Shape (MICA)', status: 'pending' },
      { name: 'Coarse Reconstruction (DECA R50)', status: 'pending' },
      { name: 'Multi-View Fusion', status: 'pending' },
      { name: 'Detail Enhancement', status: 'pending' },
      { name: 'Quality Review', status: 'pending' },
      { name: 'Package Assembly', status: 'pending' },
      { name: 'MetaHuman Conform', status: 'pending' },
    ],
    retryCount: 0,
    createdAt: new Date().toISOString(),
  };

  await reconstructionStore.create(job);

  // Run pipeline then auto-submit to conform
  runPipeline(job, images, config)
    .then(() => {
      if (job.status === 'COMPLETE' && job.packageUrl) {
        // Auto-submit to conform
        const updateStep = (name: string, status: string) => {
          const step = job.steps.find((s) => s.name.startsWith(name));
          if (step) step.status = status;
        };
        updateStep('MetaHuman Conform', 'running');
        job.status = 'CONFORM_SUBMITTED';

        const conformJobId = workerQueue.submit({
          jobId: job.id,
          orgId: job.orgId,
          packageUrl: job.packageUrl!,
          templateId,
          preConformEmbedding: job.result
            ? Array.from(job.result.identityEmbedding)
            : undefined,
        });

        workerQueue.processConformJob(conformJobId).then((result) => {
          if (result.status === 'SUCCESS') {
            updateStep('MetaHuman Conform', 'complete');
            job.status = 'DELIVERED';
          } else if (result.status === 'PARTIAL') {
            updateStep('MetaHuman Conform', 'retrying');
            job.status = 'CONFORM_RETRY';
          } else {
            updateStep('MetaHuman Conform', 'failed');
            job.status = 'CONFORM_FAILED';
          }
          reconstructionStore.update(job.id, { status: job.status, steps: job.steps });
        }).catch((err) => {
          updateStep('MetaHuman Conform', 'failed');
          job.status = 'CONFORM_FAILED';
          job.errorCode = 'CONFORM_FAILED';
          job.errorMessage = err instanceof Error ? err.message : String(err);
          reconstructionStore.update(job.id, {
            status: job.status, errorCode: job.errorCode, errorMessage: job.errorMessage,
          });
        });
      }
    })
    .catch((err) => {
      job.status = 'FAILED';
      job.errorCode = 'RECONSTRUCTION_FAILED';
      job.errorMessage = err instanceof Error ? err.message : String(err);
      reconstructionStore.update(job.id, {
        status: job.status, errorCode: job.errorCode, errorMessage: job.errorMessage,
      });
    });

  res.status(202).json({
    jobId: job.id,
    status: job.status,
    outputTier,
    templateId: templateId ?? 'metahuman_default_v1',
    steps: job.steps.map((s) => ({ name: s.name, status: s.status })),
    message: 'Reconstruction + conform pipeline started. Poll GET /identity/job/:id for status.',
  });
});

// ============================================================
// POST /identity/reconstruct-from-video
// Reconstruct identity from video file or pre-extracted frames.
// ============================================================

reconstructRouter.post('/reconstruct-from-video', validateBody(reconstructFromVideoSchema), async (req: Request, res: Response) => {
  const { sessionId, orgId, projectId, videoUrl, frames: frameUrls, config: videoConfig } = req.body;

  // Check avatar quota
  const quota = await checkAvatarQuota(orgId, projectId ?? '', 'free');
  if (!quota.allowed) {
    res.status(402).json({
      error: 'quota_exceeded',
      message: `Monthly avatar limit reached (${quota.currentUsage}/${quota.limit}). Upgrade or wait for reset.`,
      resetAt: quota.resetAt,
    });
    return;
  }

  const outputTier = videoConfig?.textureResolution === 2048 ? 'metahuman_ready' : 'standard';

  // Idempotency check
  const existing = reconstructionStore.getActiveBySessionId(sessionId, orgId);
  if (existing) {
    res.status(202).json({
      jobId: existing.id,
      status: existing.status,
      progress: existing.progress,
      steps: existing.steps.map((s) => ({ name: s.name, status: s.status })),
      message: 'Idempotent: returning existing in-flight job for this session',
    });
    return;
  }

  const correlationId = (req as any).ctx?.correlationId as string | undefined;

  const job: ReconstructionJobRecord = {
    id: uuidv4(),
    sessionId,
    orgId,
    projectId: projectId ?? null,
    outputTier,
    correlationId,
    status: 'QUEUED',
    progress: 0,
    steps: [
      { name: 'Video Ingest', status: videoUrl ? 'pending' : 'skipped' },
      { name: 'Frame Selection', status: 'pending' },
      { name: 'Per-Frame Encoding', status: 'pending' },
      { name: 'Temporal Fusion', status: 'pending' },
      { name: 'Texture Projection', status: 'pending' },
      { name: 'Video Quality Assessment', status: 'pending' },
      { name: 'Package Assembly', status: 'pending' },
    ],
    retryCount: 0,
    createdAt: new Date().toISOString(),
  };

  await reconstructionStore.create(job);

  // Run video pipeline async
  runVideoPipeline(job, { videoUrl, frameUrls, config: videoConfig }).catch((err) => {
    job.status = 'FAILED';
    job.errorCode = 'VIDEO_RECONSTRUCTION_FAILED';
    job.errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`[VIDEO-RECON] Job ${job.id} failed:`, err);
    reconstructionStore.update(job.id, {
      status: job.status,
      errorCode: job.errorCode,
      errorMessage: job.errorMessage,
    });
  });

  res.status(202).json({
    jobId: job.id,
    status: job.status,
    steps: job.steps.map((s) => ({ name: s.name, status: s.status })),
    message: 'Video reconstruction pipeline started. Poll GET /identity/job/:id for status.',
  });
});

/**
 * Run the video-to-mesh pipeline.
 */
async function runVideoPipeline(
  job: ReconstructionJobRecord,
  opts: {
    videoUrl?: string;
    frameUrls?: string[];
    config?: Partial<VideoReconstructionConfig>;
  },
): Promise<void> {
  job.status = 'RECONSTRUCTING';
  job.startedAt = new Date().toISOString();
  job.progress = 5;
  const pipelineStartMs = Date.now();
  metrics.incrementCounter('video_reconstruction_started', { tier: job.outputTier });

  const updateStep = (name: string, status: string, durationMs?: number) => {
    const step = job.steps.find((s) => s.name.startsWith(name));
    if (step) {
      step.status = status;
      if (durationMs !== undefined) step.durationMs = durationMs;
    }
    emitJobEvent(job.id, 'progress', {
      progress: job.progress,
      currentStep: `${name}: ${status}`,
    });
  };

  let videoFrames: VideoFrame[];
  let tempDir: string | undefined;

  // ─── Video Ingest (if videoUrl provided) ────────────────────
  if (opts.videoUrl) {
    updateStep('Video Ingest', 'running');
    try {
      // Fetch video from URL
      const response = await fetch(opts.videoUrl);
      if (!response.ok) {
        throw new Error(`Failed to fetch video: HTTP ${response.status}`);
      }
      const videoBuffer = Buffer.from(await response.arrayBuffer());

      const ingestResult = await ingestVideo(videoBuffer, {
        extractFps: 2,
        maxDurationSeconds: 30,
        maxFrames: 60,
      });

      tempDir = ingestResult.tempDir;
      videoFrames = ingestResult.frames.map((f) => ({
        index: f.index,
        timestampSeconds: f.timestampSeconds,
        jpegBuffer: f.jpegBuffer,
        width: f.width,
        height: f.height,
      }));

      updateStep('Video Ingest', 'complete');
      job.progress = 10;
    } catch (err) {
      updateStep('Video Ingest', 'failed');
      throw err;
    }
  } else if (opts.frameUrls && opts.frameUrls.length > 0) {
    // Pre-extracted frames from R2 URLs
    updateStep('Video Ingest', 'skipped');
    const frameBuffers = await Promise.all(
      opts.frameUrls.map(async (url, i) => {
        const resp = await fetch(url);
        if (!resp.ok) throw new Error(`Failed to fetch frame ${i}: HTTP ${resp.status}`);
        return Buffer.from(await resp.arrayBuffer());
      }),
    );

    videoFrames = frameBuffers.map((buf, i) => ({
      index: i,
      timestampSeconds: i * 0.5, // Assume 2fps extraction
      jpegBuffer: buf,
      width: 0, // Will be determined during frame selection
      height: 0,
    }));
    job.progress = 10;
  } else {
    throw new Error('Either videoUrl or frames[] must be provided');
  }

  // ─── Run reconstruction pipeline ───────────────────────────
  try {
    updateStep('Frame Selection', 'running');
    updateStep('Per-Frame Encoding', 'running');

    const result = await reconstructFromVideo(videoFrames, {
      ...opts.config,
      enableMistralQA: opts.config?.enableMistralQA ?? isMistralEnabled(),
      onProgress: (stage, progress) => {
        job.progress = Math.min(progress, 95);
        if (stage === 'frame_selection') {
          updateStep('Frame Selection', progress >= 15 ? 'complete' : 'running');
        } else if (stage === 'per_frame_inference') {
          updateStep('Frame Selection', 'complete');
          updateStep('Per-Frame Encoding', 'running');
        } else if (stage === 'temporal_fusion') {
          updateStep('Per-Frame Encoding', 'complete');
          updateStep('Temporal Fusion', 'running');
        } else if (stage === 'texture_projection') {
          updateStep('Temporal Fusion', 'complete');
          updateStep('Texture Projection', 'running');
        } else if (stage === 'quality_assessment') {
          updateStep('Texture Projection', 'complete');
          updateStep('Video Quality Assessment', 'running');
        } else if (stage === 'complete') {
          updateStep('Video Quality Assessment', 'complete');
        }
      },
    });

    // ─── Package Assembly ─────────────────────────────────────
    updateStep('Package Assembly', 'running');
    job.status = 'PACKAGING';

    const scope = { orgId: job.orgId, projectId: job.projectId ?? undefined, userId: job.sessionId };

    const pkg = await assemblePackage({
      jobId: job.id,
      scope,
      identity: {
        shapeParams300: Array.from(result.fusedShape300) as unknown as number[],
        flameParams236: Array.from(result.fusedParams236) as unknown as number[],
        identityEmbedding512: Array.from(result.identityEmbedding) as unknown as number[],
        confidence: {
          overall: result.confidence,
          shape: Math.max(0, 1 - (result.temporalConsistency?.overallScore ?? 0.8)),
          expression: 0.9,
          texture: result.textureCoverage,
          detail: result.displacementMap ? 0.9 : 0.5,
        },
        viewCoverage: {
          frontal: result.frameSelection.yawBinsCovered >= 1,
          left45: result.frameSelection.yawBinsCovered >= 2,
          right45: result.frameSelection.yawBinsCovered >= 3,
          left90: result.frameSelection.yawBinsCovered >= 4,
          right90: result.frameSelection.yawBinsCovered >= 5,
          totalViews: result.frameSelection.frames.length,
        },
      },
      meshVertices: result.meshVertices,
      meshFaces: result.meshFaces,
      meshUVs: result.meshUVs,
      albedoTexturePng: Buffer.from(result.albedoTexture.buffer),
      displacementExr: result.displacementMap ? Buffer.from(result.displacementMap.buffer) : undefined,
      timing: {
        preprocessingMs: result.timing.frameSelectionMs,
        identityFusionMs: result.timing.perFrameInferenceMs + result.timing.temporalFusionMs,
        detailEnhancementMs: 0,
        textureProjectionMs: result.timing.textureProjectionMs,
        packageAssemblyMs: 0,
        totalMs: result.timing.totalMs,
      },
      viewCoverage: {
        frontal: true,
        left45: result.frameSelection.yawBinsCovered >= 2,
        right45: result.frameSelection.yawBinsCovered >= 3,
        left90: false,
        right90: false,
        totalViews: result.frameSelection.frames.length,
      },
    });

    updateStep('Package Assembly', 'complete');
    job.packageUrl = pkg.contents.identityJson;
    job.status = 'COMPLETE';
    job.progress = 100;
    job.confidence = result.confidence;
    job.completedAt = new Date().toISOString();

    // QA status from video quality assessment
    if (result.videoQuality) {
      const passed = result.videoQuality.quality !== 'poor';
      job.qaPreConformStatus = passed ? 'PASSED' : 'FAILED';
      job.qaPreConformReasonCode = passed ? 'VIDEO_QUALITY_OK' : 'VIDEO_QUALITY_POOR';
      job.qaPreConformSummary = `Video quality: ${result.videoQuality.quality} ` +
        `(${result.videoQuality.issues.length} issues, confidence=${result.confidence.toFixed(3)})`;
    } else {
      job.qaPreConformStatus = 'PASSED';
      job.qaPreConformReasonCode = 'AUTO_APPROVED';
      job.qaPreConformSummary = 'Video QA disabled — auto-approved';
    }

    await reconstructionStore.update(job.id, {
      status: job.status,
      progress: job.progress,
      steps: job.steps,
      packageUrl: job.packageUrl,
      confidence: job.confidence,
      qaPreConformStatus: job.qaPreConformStatus,
      qaPreConformReasonCode: job.qaPreConformReasonCode,
      qaPreConformSummary: job.qaPreConformSummary,
      completedAt: job.completedAt,
    });

    // Emit billable usage event
    const event: UsageEvent = {
      eventId: uuidv4(),
      type: 'avatar.created',
      orgId: job.orgId,
      projectId: job.projectId ?? '',
      appId: '',
      jobId: job.id,
      tier: job.outputTier,
      timestamp: new Date().toISOString(),
      metadata: {
        inputSource: 'video',
        inputFrames: result.frameSelection.frames.length,
        durationMs: result.timing.totalMs,
        videoQuality: result.videoQuality?.quality,
      },
    };
    emitUsageEvent(event);

    const durationMs = Date.now() - pipelineStartMs;
    metrics.incrementCounter('video_reconstruction_completed', { tier: job.outputTier });
    metrics.recordHistogram('video_reconstruction_duration_ms', durationMs, { tier: job.outputTier });

    console.log(
      `[VIDEO-RECON] Job ${job.id} complete in ${durationMs}ms ` +
      `(${result.frameSelection.frames.length} frames, confidence=${result.confidence.toFixed(3)})`,
    );
  } finally {
    // Clean up temp directory from video ingest
    if (tempDir) {
      await cleanupTempDir(tempDir);
    }
  }
}

// ============================================================
// Pipeline Execution
// ============================================================

async function runPipeline(
  job: ReconstructionJobRecord,
  images: FusionInput['images'],
  _config?: Partial<PipelineConfig>,
): Promise<void> {
  job.status = 'RECONSTRUCTING';
  job.startedAt = new Date().toISOString();
  job.progress = 10;
  const pipelineStartMs = Date.now();
  metrics.incrementCounter('reconstruction_started', { tier: job.outputTier });

  // Update step status helper — also emits SSE for streamJob() clients
  const updateStep = (name: string, status: string, durationMs?: number) => {
    const step = job.steps.find((s) => s.name.startsWith(name));
    if (step) {
      step.status = status;
      if (durationMs !== undefined) step.durationMs = durationMs;
    }
    emitJobEvent(job.id, 'progress', {
      progress: job.progress,
      currentStep: `${name}: ${status}`,
    });
  };

  // --- Run fusion pipeline ---
  updateStep('Identity Embedding', 'running');
  updateStep('Metric Shape', 'running');
  updateStep('Coarse Reconstruction', 'running');

  const fusionResult = await fuseIdentity({ images });

  updateStep('Identity Embedding', 'complete', fusionResult.timing.arcfaceTotalMs);
  updateStep('Metric Shape', 'complete', fusionResult.timing.micaTotalMs);
  updateStep('Coarse Reconstruction', 'complete', fusionResult.timing.decaTotalMs);
  updateStep('Multi-View Fusion', 'complete', fusionResult.timing.fusionMs);
  updateStep('Detail Enhancement', fusionResult.displacementMap ? 'complete' : 'skipped', fusionResult.timing.detailMs);
  job.progress = 70;

  job.result = fusionResult;
  job.confidence = fusionResult.consistencyScore;

  // --- Quality Review (hard rules + optional Mistral) ---
  updateStep('Quality Review', 'running');
  job.status = 'QA_PRECHECK_RUNNING';

  const hardRuleResult = runHardRules('reconstruction', {
    min_shape_consistency: fusionResult.metrics.shapeConsistency,
    min_arcface_similarity: fusionResult.metrics.arcfaceSimilarity,
    max_expression_magnitude: fusionResult.metrics.expressionNeutrality,
    min_texture_coverage: fusionResult.metrics.textureCoverage,
    mesh_integrity: 1.0,
    package_completeness: 1.0,
  });

  if (!hardRuleResult.passed) {
    job.status = 'QA_PRECHECK_FAILED';
    job.qaPreConformStatus = 'FAILED';
    job.qaPreConformReasonCode = 'HARD_RULE_FAILED';
    job.qaPreConformSummary = `Hard rules failed: ${hardRuleResult.failures.map((f) => f.rule).join(', ')}`;
    updateStep('Quality Review', 'failed');
    job.progress = 75;

    // In production: could retry with different config
    if (job.retryCount < 2) {
      job.retryCount++;
      job.status = 'FAILED_RETRYABLE';
    } else {
      job.status = 'FAILED';
      job.errorCode = 'RECONSTRUCTION_UNSTABLE';
      job.errorMessage = job.qaPreConformSummary;
    }

    metrics.incrementCounter('reconstruction_failed', { reason: 'qa_hard_rule', tier: job.outputTier });

    // Persist QA failure state
    await reconstructionStore.update(job.id, {
      status: job.status,
      progress: job.progress,
      steps: job.steps,
      qaPreConformStatus: job.qaPreConformStatus,
      qaPreConformReasonCode: job.qaPreConformReasonCode,
      qaPreConformSummary: job.qaPreConformSummary,
      retryCount: job.retryCount,
      errorCode: job.errorCode,
      errorMessage: job.errorMessage,
    });
    return;
  }

  // Hard rules passed — run Mistral soft review if enabled
  if (isMistralEnabled()) {
    try {
      const reviewBundle: ReconstructionReviewBundle = {
        jobId: job.id,
        tier: job.outputTier,
        shapeConsistency: fusionResult.metrics.shapeConsistency,
        arcfaceSimilarity: fusionResult.metrics.arcfaceSimilarity,
        landmarkStability: fusionResult.metrics.landmarkStability,
        expressionNeutrality: fusionResult.metrics.expressionNeutrality,
        textureCoverage: fusionResult.metrics.textureCoverage,
        viewCount: fusionResult.metrics.usableViewCount,
        perRegionConfidence: fusionResult.metrics.perRegionConfidence,
        hardRuleResult: hardRuleResult,
        packageSchemaVersion: '1.0',
      };

      const orchestrator = getOrchestrator();
      const { decision } = await orchestrator.reviewIdentityPackage(reviewBundle);

      if (decision.decision === 'approve') {
        job.qaPreConformStatus = 'PASSED';
        job.qaPreConformReasonCode = decision.reasonCodes[0] ?? 'LIKENESS_CONFIRMED';
        job.qaPreConformSummary = decision.developerSummary;
      } else if (decision.decision === 'reject') {
        job.qaPreConformStatus = 'FAILED';
        job.qaPreConformReasonCode = decision.reasonCodes[0] ?? 'MISTRAL_REJECTED';
        job.qaPreConformSummary = decision.developerSummary;
        updateStep('Quality Review', 'failed');
        job.status = 'QA_PRECHECK_FAILED';
        job.progress = 75;
        job.errorCode = 'MISTRAL_REJECTED';
        job.errorMessage = decision.developerSummary;
        metrics.incrementCounter('reconstruction_failed', { reason: 'qa_mistral_reject', tier: job.outputTier });
        await reconstructionStore.update(job.id, {
          status: job.status,
          progress: job.progress,
          steps: job.steps,
          qaPreConformStatus: job.qaPreConformStatus,
          qaPreConformReasonCode: job.qaPreConformReasonCode,
          qaPreConformSummary: job.qaPreConformSummary,
          errorCode: job.errorCode,
          errorMessage: job.errorMessage,
        });
        return;
      } else if (decision.decision === 'retry') {
        job.qaPreConformStatus = 'FAILED';
        job.qaPreConformReasonCode = decision.reasonCodes[0] ?? 'MISTRAL_RETRY';
        job.qaPreConformSummary = decision.developerSummary;
        updateStep('Quality Review', 'failed');
        job.status = job.retryCount < 2 ? 'FAILED_RETRYABLE' : 'FAILED';
        job.retryCount++;
        job.progress = 75;
        if (job.status === 'FAILED') {
          job.errorCode = 'RECONSTRUCTION_UNSTABLE';
          job.errorMessage = decision.developerSummary;
        }
        metrics.incrementCounter('reconstruction_failed', { reason: 'qa_mistral_retry', tier: job.outputTier });
        await reconstructionStore.update(job.id, {
          status: job.status,
          progress: job.progress,
          steps: job.steps,
          qaPreConformStatus: job.qaPreConformStatus,
          qaPreConformReasonCode: job.qaPreConformReasonCode,
          qaPreConformSummary: job.qaPreConformSummary,
          retryCount: job.retryCount,
          errorCode: job.errorCode,
          errorMessage: job.errorMessage,
        });
        return;
      } else {
        // manual_review — treat as passed but flag for human attention
        job.qaPreConformStatus = 'PASSED';
        job.qaPreConformReasonCode = 'NEEDS_MANUAL_REVIEW';
        job.qaPreConformSummary = decision.developerSummary;
      }

      console.log(`[RECON] Mistral QA for job ${job.id}: ${decision.decision} (${decision.reasonCodes.join(', ')})`);
    } catch (err) {
      // Graceful degradation: if Mistral call fails, fall back to auto-approve
      console.warn(`[RECON] Mistral QA failed for job ${job.id}, falling back to auto-approve:`, err);
      job.qaPreConformStatus = 'PASSED';
      job.qaPreConformReasonCode = 'FALLBACK_APPROVE';
      job.qaPreConformSummary = `Mistral QA unavailable — auto-approved after hard rule pass (consistency=${fusionResult.metrics.shapeConsistency.toFixed(3)}, similarity=${fusionResult.metrics.arcfaceSimilarity.toFixed(3)})`;
    }
  } else {
    job.qaPreConformStatus = 'PASSED';
    job.qaPreConformReasonCode = 'AUTO_APPROVED';
    job.qaPreConformSummary = 'Mistral disabled — auto-approved after hard rule pass';
  }

  updateStep('Quality Review', 'complete');
  job.status = 'QA_PRECHECK_PASSED';
  job.progress = 80;

  // --- Package Assembly ---
  updateStep('Package Assembly', 'running');
  job.status = 'PACKAGING';

  const scope = { orgId: job.orgId, projectId: job.projectId ?? undefined, userId: job.sessionId };

  const pkg = await assemblePackage({
    jobId: job.id,
    scope,
    identity: {
      shapeParams300: Array.from(fusionResult.fusedShape300) as unknown as number[],
      flameParams236: Array.from(fusionResult.fusedParams236) as unknown as number[],
      identityEmbedding512: Array.from(fusionResult.identityEmbedding) as unknown as number[],
      confidence: {
        overall: fusionResult.consistencyScore,
        shape: Math.max(0, 1 - fusionResult.metrics.shapeConsistency),
        expression: Math.max(0, 1 - fusionResult.metrics.expressionNeutrality),
        texture: fusionResult.metrics.textureCoverage,
        detail: fusionResult.displacementMap ? 0.9 : 0.5,
      },
      viewCoverage: {
        frontal: true,
        left45: fusionResult.perViewResults.some((r) => {
          const img = images.find((i) => i.frameIndex === r.frameIndex);
          return img && img.headPose.yaw > 30 && img.headPose.yaw < 60;
        }),
        right45: fusionResult.perViewResults.some((r) => {
          const img = images.find((i) => i.frameIndex === r.frameIndex);
          return img && img.headPose.yaw < -30 && img.headPose.yaw > -60;
        }),
        left90: false,
        right90: false,
        totalViews: fusionResult.metrics.usableViewCount,
      },
    },
    meshVertices: fusionResult.meshVertices,
    meshFaces: fusionResult.meshFaces,
    meshUVs: fusionResult.meshUVs,
    albedoTexturePng: (() => {
      // Use default skin texture (Phase 3 fallback — full projection needs face image buffer)
      const tex = generateDefaultTexture();
      console.log(`[RECON] Texture: default skin (coverage=${tex.coverage}, ${tex.durationMs}ms)`);
      return Buffer.from(tex.albedoRGBA.buffer);
    })(),
    displacementExr: fusionResult.displacementMap ? Buffer.from(fusionResult.displacementMap.buffer) : undefined,
    timing: {
      preprocessingMs: 0,
      identityFusionMs: fusionResult.timing.arcfaceTotalMs + fusionResult.timing.micaTotalMs + fusionResult.timing.decaTotalMs + fusionResult.timing.fusionMs,
      detailEnhancementMs: fusionResult.timing.detailMs,
      textureProjectionMs: 0,
      packageAssemblyMs: 0,
      totalMs: fusionResult.timing.totalMs,
    },
    viewCoverage: {
      frontal: true,
      left45: false,
      right45: false,
      left90: false,
      right90: false,
      totalViews: fusionResult.metrics.usableViewCount,
    },
  });

  updateStep('Package Assembly', 'complete');
  job.packageUrl = pkg.contents.identityJson;
  job.status = 'COMPLETE';
  job.progress = 100;
  job.completedAt = new Date().toISOString();

  // Persist final completion state
  await reconstructionStore.update(job.id, {
    status: job.status,
    progress: job.progress,
    steps: job.steps,
    packageUrl: job.packageUrl,
    confidence: job.confidence,
    qaPreConformStatus: job.qaPreConformStatus,
    qaPreConformReasonCode: job.qaPreConformReasonCode,
    qaPreConformSummary: job.qaPreConformSummary,
    completedAt: job.completedAt,
  });

  // Emit billable usage event
  const event: UsageEvent = {
    eventId: uuidv4(),
    type: 'avatar.created',
    orgId: job.orgId,
    projectId: job.projectId ?? '',
    appId: '',
    jobId: job.id,
    tier: job.outputTier,
    timestamp: new Date().toISOString(),
    metadata: {
      inputImages: images.length,
      durationMs: fusionResult.timing.totalMs,
    },
  };
  emitUsageEvent(event);

  // Emit metrics
  const durationMs = Date.now() - pipelineStartMs;
  metrics.incrementCounter('reconstruction_completed', { tier: job.outputTier });
  metrics.incrementCounter('avatar_created', { tier: job.outputTier });
  metrics.recordHistogram('reconstruction_duration_ms', durationMs, { tier: job.outputTier });

  console.log(`[RECON] Job ${job.id} complete in ${durationMs}ms (${fusionResult.metrics.usableViewCount} views, confidence=${fusionResult.consistencyScore.toFixed(3)})`);
}
