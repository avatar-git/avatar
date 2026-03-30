/**
 * Model Pre-Warming — Eliminate cold-start latency.
 *
 * POST /warmup
 *   Body: { mode: 'quick' | 'standard' | 'ultra' }
 *   Returns: 202 Accepted (fire-and-forget)
 *
 * Pre-loads ONNX sessions into GPU memory for the specified capture mode.
 * Call this on SDK init or page load, before the user takes a photo.
 */

import { Router } from 'express';
import { getSession } from '../inference/onnx-server';

const router = Router();

// Models required per capture mode
const MODE_MODELS: Record<string, string[]> = {
  quick: ['arcface', 'mica', 'deca_coarse_r50'],
  standard: ['arcface', 'mica', 'deca_coarse_r50', 'bisenet'],
  ultra: ['arcface', 'mica', 'deca_coarse_r50', 'deca_detail', 'bisenet', 'gfpgan'],
};

router.post('/warmup', (req, res) => {
  const { mode } = req.body ?? {};
  const models = MODE_MODELS[mode] ?? MODE_MODELS.standard;

  // Return immediately — don't block the client
  res.status(202).json({ status: 'warming', models: models.length });

  // Warm models in background
  (async () => {
    const start = Date.now();
    for (const modelId of models) {
      try {
        await getSession(modelId);
      } catch (err) {
        console.warn(`[warmup] Failed to warm ${modelId}:`, err);
      }
    }
    console.log(`[warmup] ${mode}: ${models.length} models warmed in ${Date.now() - start}ms`);
  })();
});

export { router as warmupRouter };
