/**
 * Audio2Face Server Inference Route
 *
 * POST /api/audio2face/infer
 *   Input:  { audioSamples: number[], identity?: number[], emotion?: number[] }
 *   Output: { blendshapes: number[][], frameRate: number }
 *
 * Uses the shared onnx-server session pool for ONNX Runtime Node inference.
 * The Audio2Face ONNX model converts 16 kHz mono audio chunks into per-frame
 * blendshape weights (52 ARKit-compatible weights at 60 fps).
 *
 * Model: audio2face exported ONNX — registered in onnx-server model configs.
 */

import { Router, type Request, type Response } from 'express';
import {
  getSession,
  runInference,
  float32Tensor,
  extractFloat32,
  getModelConfigs,
} from '../inference/onnx-server.js';
import * as ort from 'onnxruntime-node';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Audio2Face operates at 16 kHz mono. */
const A2F_SAMPLE_RATE = 16_000;

/** Output frame rate — Audio2Face produces 60 fps blendshape streams. */
const A2F_OUTPUT_FPS = 60;

/**
 * Number of ARKit-compatible blendshape weights per frame.
 * NVIDIA Audio2Face maps to the Apple ARKit 52 blendshape standard.
 */
const A2F_BLENDSHAPE_COUNT = 52;

/** Default identity conditioning vector length (Audio2Face identity embedding). */
const A2F_IDENTITY_DIM = 256;

/** Default emotion conditioning vector length. */
const A2F_EMOTION_DIM = 8;

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

export const audio2faceRouter = Router();

/**
 * POST /api/audio2face/infer
 *
 * Accepts a chunk of 16 kHz mono audio samples and returns per-frame
 * blendshape weights suitable for driving a face rig in real time.
 */
audio2faceRouter.post('/infer', async (req: Request, res: Response) => {
  try {
    const { audioSamples, identity, emotion } = req.body as {
      audioSamples: number[];
      identity?: number[];
      emotion?: number[];
    };

    // ----- Validation --------------------------------------------------
    if (!audioSamples || !Array.isArray(audioSamples) || audioSamples.length === 0) {
      res.status(400).json({ error: 'audioSamples is required and must be a non-empty number array.' });
      return;
    }

    // Sanity: reject unreasonably large payloads (> 10 s of audio)
    if (audioSamples.length > A2F_SAMPLE_RATE * 10) {
      res.status(400).json({ error: 'audioSamples exceeds 10 seconds of audio (160 000 samples max).' });
      return;
    }

    // ----- Build input tensors -----------------------------------------
    const audioTensor = float32Tensor(
      new Float32Array(audioSamples),
      [1, audioSamples.length],
    );

    const feeds: Record<string, ort.Tensor> = { audio: audioTensor };

    // Optional: identity conditioning
    if (identity && identity.length > 0) {
      feeds.identity = float32Tensor(
        new Float32Array(identity),
        [1, identity.length],
      );
    } else {
      // Provide neutral identity vector (zeros)
      feeds.identity = float32Tensor(
        new Float32Array(A2F_IDENTITY_DIM),
        [1, A2F_IDENTITY_DIM],
      );
    }

    // Optional: emotion conditioning
    if (emotion && emotion.length > 0) {
      feeds.emotion = float32Tensor(
        new Float32Array(emotion),
        [1, emotion.length],
      );
    } else {
      // Neutral emotion (zeros)
      feeds.emotion = float32Tensor(
        new Float32Array(A2F_EMOTION_DIM),
        [1, A2F_EMOTION_DIM],
      );
    }

    // ----- Inference ---------------------------------------------------
    const result = await runInference('audio2face', feeds);
    const rawOutput = extractFloat32(result, Object.keys(result.outputs)[0]);

    // ----- Reshape output into per-frame blendshape arrays -------------
    // Model output shape: [1, numFrames, 52]
    const numFrames = Math.floor(rawOutput.length / A2F_BLENDSHAPE_COUNT);
    const blendshapes: number[][] = [];

    for (let f = 0; f < numFrames; f++) {
      const offset = f * A2F_BLENDSHAPE_COUNT;
      const frame: number[] = [];
      for (let b = 0; b < A2F_BLENDSHAPE_COUNT; b++) {
        // Clamp weights to [0, 1]
        frame.push(Math.max(0, Math.min(1, rawOutput[offset + b])));
      }
      blendshapes.push(frame);
    }

    res.json({
      blendshapes,
      frameRate: A2F_OUTPUT_FPS,
      durationMs: result.durationMs,
      numFrames,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Audio2Face inference failed';
    console.error('[Audio2Face]', message);

    // Distinguish "model not loaded" from generic errors
    if (message.includes('Unknown model') || message.includes('not found')) {
      res.status(503).json({
        error: 'Audio2Face model is not available. Ensure audio2face ONNX model is exported and accessible.',
        detail: message,
      });
      return;
    }

    res.status(500).json({ error: message });
  }
});

/**
 * GET /api/audio2face/status
 *
 * Returns whether the Audio2Face model is loaded and ready for inference.
 */
audio2faceRouter.get('/status', async (_req: Request, res: Response) => {
  try {
    const configs = getModelConfigs();
    const hasModel = 'audio2face' in configs;

    if (!hasModel) {
      res.json({ ready: false, reason: 'audio2face model not registered in model configs' });
      return;
    }

    // Try to get or load the session
    const session = await getSession('audio2face');
    res.json({
      ready: true,
      inputNames: session.inputNames,
      outputNames: session.outputNames,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.json({ ready: false, reason: message });
  }
});
