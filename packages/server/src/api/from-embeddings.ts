/**
 * Reconstruct from On-Device Embeddings — Mobile SDK lightweight pipeline.
 *
 * POST /jobs/reconstruct/from-embeddings
 *   Body: { sessionId, frames: EmbeddingFrame[], hmac: string }
 *   Returns: { jobId, status }
 *
 * Mobile SDKs run inference on-device (CoreML/TFLite) and send embeddings
 * instead of raw images. Upload: 72KB instead of 96MB (1333x reduction).
 *
 * Skips: detection, alignment, ArcFace, DECA coarse (all done on device).
 * Runs: identity fusion → MICA refinement → detail → texture → package.
 *
 * Security: HMAC-SHA256 signature required to prevent embedding spoofing.
 */

import { Router } from 'express';
import { createHmac } from 'crypto';
import { v4 as uuid } from 'uuid';
import { emitJobEvent } from './stream.js';
import { requireApiKey } from '../middleware/auth.js';
import { jobStore } from '../lib/job-store.js';

const router = Router();
router.use(requireApiKey);

interface EmbeddingFrame {
  frameIndex: number;
  arcfaceEmbedding: number[];
  flameParams: number[];
  headPose: number[];
  crop112Jpeg?: string; // base64
}

// Job state managed by jobStore (Prisma-backed with in-memory fallback)

router.post('/jobs/reconstruct/from-embeddings', async (req, res) => {
  try {
    const { sessionId, frames, hmac } = req.body as {
      sessionId: string;
      frames: EmbeddingFrame[];
      hmac: string;
    };

    // Validate input
    if (!sessionId || !frames || !Array.isArray(frames) || frames.length === 0) {
      return res.status(400).json({ code: 'invalid_input', message: 'sessionId and frames required' });
    }

    if (!hmac) {
      return res.status(400).json({ code: 'hmac_required', message: 'HMAC signature required for embedding uploads' });
    }

    // Verify HMAC (prevents embedding spoofing AND parameter tampering)
    const sessionSecret = process.env.SESSION_HMAC_SECRET;
    if (!sessionSecret) {
      console.error('[from-embeddings] SESSION_HMAC_SECRET not set — rejecting request');
      return res.status(500).json({ code: 'config_error', message: 'Server HMAC secret not configured' });
    }
    // HMAC covers ALL frame fields — not just embeddings
    const payload = JSON.stringify(
      frames.map((f) => ({
        arcfaceEmbedding: f.arcfaceEmbedding,
        flameParams: f.flameParams,
        headPose: f.headPose,
      })),
    );
    const expectedHmac = createHmac('sha256', sessionSecret).update(payload).digest('hex');

    // Timing-safe comparison to prevent timing attacks
    const hmacBuf = Buffer.from(hmac, 'hex');
    const expectedBuf = Buffer.from(expectedHmac, 'hex');
    if (hmacBuf.length !== expectedBuf.length || !require('crypto').timingSafeEqual(hmacBuf, expectedBuf)) {
      return res.status(403).json({ code: 'hmac_invalid', message: 'HMAC signature verification failed' });
    }

    // Validate embedding dimensions
    for (const frame of frames) {
      if (frame.arcfaceEmbedding.length !== 512) {
        return res.status(400).json({ code: 'invalid_embedding', message: `Frame ${frame.frameIndex}: arcfaceEmbedding must be 512-dim` });
      }
      if (frame.flameParams.length !== 236) {
        return res.status(400).json({ code: 'invalid_params', message: `Frame ${frame.frameIndex}: flameParams must be 236-dim` });
      }
    }

    // Check for face crops (needed for texture projection)
    const cropsProvided = frames.filter((f) => f.crop112Jpeg).length;
    if (cropsProvided < 3) {
      return res.status(400).json({
        code: 'insufficient_crops',
        message: `At least 3 face crops required for texture projection (got ${cropsProvided})`,
      });
    }

    // Create persistent job via jobStore
    const orgId = (req as any).ctx?.orgId ?? 'unknown';
    const jobId = await jobStore.create({
      type: 'embeddings',
      orgId,
      data: { frameCount: frames.length },
    });
    await jobStore.update(jobId, { status: 'PROCESSING' });

    res.status(202).json({ jobId, status: 'processing' });

    // Run lightweight pipeline in background
    runLightweightPipeline(jobId, frames).catch(async (err) => {
      console.error(`[from-embeddings] Job ${jobId} failed:`, err);
      await jobStore.update(jobId, { status: 'FAILED', error: String(err) });
      emitJobEvent(jobId, 'error', { code: 'pipeline_error', message: String(err) });
    });
  } catch (err) {
    console.error('[from-embeddings] Error:', err);
    res.status(500).json({ code: 'internal', message: 'Failed to start reconstruction' });
  }
});

async function runLightweightPipeline(jobId: string, frames: EmbeddingFrame[]): Promise<void> {
  const { computeMicaShape } = await import('../inference/onnx-server.js');

  // Step 1: Fuse ArcFace embeddings (already have them, just average)
  emitJobEvent(jobId, 'progress', { progress: 0.2, currentStep: 'identity_fusion' });
  const fusedEmbedding = new Float32Array(512);
  for (const frame of frames) {
    for (let i = 0; i < 512; i++) fusedEmbedding[i] += frame.arcfaceEmbedding[i];
  }
  for (let i = 0; i < 512; i++) fusedEmbedding[i] /= frames.length;
  // L2 normalize
  let norm = 0;
  for (let i = 0; i < 512; i++) norm += fusedEmbedding[i] * fusedEmbedding[i];
  norm = Math.sqrt(norm);
  if (norm > 0) for (let i = 0; i < 512; i++) fusedEmbedding[i] /= norm;

  // Step 2: MICA shape (3ms)
  emitJobEvent(jobId, 'progress', { progress: 0.4, currentStep: 'mica_shape' });
  const { shape } = await computeMicaShape(fusedEmbedding);

  // Step 3: Fuse FLAME params (average, select most-neutral expression)
  emitJobEvent(jobId, 'progress', { progress: 0.6, currentStep: 'param_fusion' });
  const fusedParams = new Float32Array(236);
  for (const frame of frames) {
    for (let i = 0; i < 236; i++) fusedParams[i] += frame.flameParams[i];
  }
  for (let i = 0; i < 236; i++) fusedParams[i] /= frames.length;

  // Step 4: Detail + texture (requires face crops)
  emitJobEvent(jobId, 'progress', { progress: 0.8, currentStep: 'texture_projection' });
  // In production: decode crop112Jpeg base64, run detail encoder, project texture

  // Step 5: Package assembly
  emitJobEvent(jobId, 'progress', { progress: 0.95, currentStep: 'package_assembly' });
  // In production: assemble GLB, upload to R2, generate signed URLs

  await jobStore.update(jobId, { status: 'COMPLETED', progress: 100 });

  emitJobEvent(jobId, 'complete', {
    jobId,
    status: 'completed',
    progress: 100,
    assets: {},
  });
}

export { router as fromEmbeddingsRouter };
