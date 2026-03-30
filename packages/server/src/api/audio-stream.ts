/**
 * Audio Streaming — WebSocket-based bidirectional audio-to-blendshape pipeline.
 *
 * Extends the existing WebSocket server with a new message type for real-time
 * Audio2Face streaming:
 *
 *   Client → Server:  { type: 'audio_chunk', data: { samples: number[], sampleRate: number } }
 *   Server → Client:  { type: 'blendshapes', data: { weights: number[][], frameRate: number, timestamp: number } }
 *
 * Also provides a REST endpoint for non-WebSocket clients:
 *   POST /audio/stream — accepts an audio chunk, returns blendshape frames.
 *
 * This module is wired into the WebSocket message handler via
 * handleAudioStreamMessage(), which is called from websocket.ts.
 */

import { Router, type Request, type Response } from 'express';
import type { WebSocket } from 'ws';
import {
  runInference,
  float32Tensor,
  extractFloat32,
} from '../inference/onnx-server.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const A2F_SAMPLE_RATE = 16_000;
const A2F_OUTPUT_FPS = 60;
const A2F_BLENDSHAPE_COUNT = 52;
const A2F_IDENTITY_DIM = 256;
const A2F_EMOTION_DIM = 8;

// ---------------------------------------------------------------------------
// Per-client streaming state
// ---------------------------------------------------------------------------

export interface AudioStreamState {
  /** Accumulated samples not yet forming a full chunk. */
  buffer: Float32Array;
  /** Identity conditioning vector (persists across chunks). */
  identity: Float32Array;
  /** Emotion conditioning vector (persists across chunks). */
  emotion: Float32Array;
  /** Monotonic timestamp counter for output ordering. */
  sequenceNumber: number;
}

const clientStates = new Map<string, AudioStreamState>();

/** Create or retrieve per-client audio streaming state. */
export function getOrCreateStreamState(clientId: string): AudioStreamState {
  let state = clientStates.get(clientId);
  if (!state) {
    state = {
      buffer: new Float32Array(0),
      identity: new Float32Array(A2F_IDENTITY_DIM),
      emotion: new Float32Array(A2F_EMOTION_DIM),
      sequenceNumber: 0,
    };
    clientStates.set(clientId, state);
  }
  return state;
}

/** Clean up state when a client disconnects. */
export function removeStreamState(clientId: string): void {
  clientStates.delete(clientId);
}

// ---------------------------------------------------------------------------
// Core inference helper (shared between WS and REST paths)
// ---------------------------------------------------------------------------

async function inferBlendshapes(
  samples: Float32Array,
  identity: Float32Array,
  emotion: Float32Array,
): Promise<{ weights: number[][]; frameRate: number; durationMs: number }> {
  const audioTensor = float32Tensor(samples, [1, samples.length]);
  const identityTensor = float32Tensor(identity, [1, identity.length]);
  const emotionTensor = float32Tensor(emotion, [1, emotion.length]);

  const result = await runInference('audio2face', {
    audio: audioTensor,
    identity: identityTensor,
    emotion: emotionTensor,
  });

  const rawOutput = extractFloat32(result, Object.keys(result.outputs)[0]);
  const numFrames = Math.floor(rawOutput.length / A2F_BLENDSHAPE_COUNT);
  const weights: number[][] = [];

  for (let f = 0; f < numFrames; f++) {
    const offset = f * A2F_BLENDSHAPE_COUNT;
    const frame: number[] = [];
    for (let b = 0; b < A2F_BLENDSHAPE_COUNT; b++) {
      frame.push(Math.max(0, Math.min(1, rawOutput[offset + b])));
    }
    weights.push(frame);
  }

  return { weights, frameRate: A2F_OUTPUT_FPS, durationMs: result.durationMs };
}

// ---------------------------------------------------------------------------
// WebSocket message handler (called from websocket.ts handleMessage)
// ---------------------------------------------------------------------------

/**
 * Handle an incoming WebSocket audio streaming message.
 *
 * Message format:
 *   { type: 'audio_chunk', data: { samples: number[], sampleRate?: number, identity?: number[], emotion?: number[] } }
 *
 * Returns true if the message was handled, false if the type did not match.
 */
export async function handleAudioStreamMessage(
  ws: WebSocket,
  clientId: string,
  msg: { type: string; data: any },
): Promise<boolean> {
  if (msg.type === 'audio_stream_config') {
    // Allow the client to update identity / emotion conditioning mid-stream
    const state = getOrCreateStreamState(clientId);
    if (msg.data.identity && Array.isArray(msg.data.identity)) {
      state.identity = new Float32Array(msg.data.identity);
    }
    if (msg.data.emotion && Array.isArray(msg.data.emotion)) {
      state.emotion = new Float32Array(msg.data.emotion);
    }
    ws.send(JSON.stringify({ type: 'audio_stream_config_ack', data: { ok: true } }));
    return true;
  }

  if (msg.type === 'audio_chunk') {
    const state = getOrCreateStreamState(clientId);
    const { samples, identity, emotion } = msg.data as {
      samples: number[];
      identity?: number[];
      emotion?: number[];
    };

    if (!samples || !Array.isArray(samples) || samples.length === 0) {
      ws.send(JSON.stringify({
        type: 'error',
        data: { message: 'audio_chunk requires data.samples as a non-empty number array' },
      }));
      return true;
    }

    // Update conditioning vectors if provided with this chunk
    if (identity && identity.length > 0) {
      state.identity = new Float32Array(identity);
    }
    if (emotion && emotion.length > 0) {
      state.emotion = new Float32Array(emotion);
    }

    try {
      const audioSamples = new Float32Array(samples);
      const { weights, frameRate, durationMs } = await inferBlendshapes(
        audioSamples,
        state.identity,
        state.emotion,
      );

      state.sequenceNumber += 1;

      ws.send(JSON.stringify({
        type: 'blendshapes',
        data: {
          weights,
          frameRate,
          timestamp: Date.now(),
          sequenceNumber: state.sequenceNumber,
          durationMs,
        },
      }));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Audio2Face inference failed';
      console.error(`[AudioStream] Inference error for ${clientId}:`, message);
      ws.send(JSON.stringify({
        type: 'error',
        data: { message: `Audio2Face inference failed: ${message}` },
      }));
    }

    return true;
  }

  // Not an audio-stream message type
  return false;
}

// ---------------------------------------------------------------------------
// REST Router (POST /audio/stream)
// ---------------------------------------------------------------------------

export const audioStreamRouter = Router();

/**
 * POST /audio/stream
 *
 * Stateless REST endpoint for one-shot audio → blendshape inference.
 * For real-time streaming, prefer the WebSocket path.
 */
audioStreamRouter.post('/stream', async (req: Request, res: Response) => {
  try {
    const { audioSamples, identity, emotion } = req.body as {
      audioSamples: number[];
      identity?: number[];
      emotion?: number[];
    };

    if (!audioSamples || !Array.isArray(audioSamples) || audioSamples.length === 0) {
      res.status(400).json({ error: 'audioSamples is required and must be a non-empty number array.' });
      return;
    }

    if (audioSamples.length > A2F_SAMPLE_RATE * 10) {
      res.status(400).json({ error: 'audioSamples exceeds maximum 10 seconds.' });
      return;
    }

    const identityVec = identity && identity.length > 0
      ? new Float32Array(identity)
      : new Float32Array(A2F_IDENTITY_DIM);

    const emotionVec = emotion && emotion.length > 0
      ? new Float32Array(emotion)
      : new Float32Array(A2F_EMOTION_DIM);

    const { weights, frameRate, durationMs } = await inferBlendshapes(
      new Float32Array(audioSamples),
      identityVec,
      emotionVec,
    );

    res.json({
      blendshapes: weights,
      frameRate,
      timestamp: Date.now(),
      durationMs,
      numFrames: weights.length,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Audio stream inference failed';
    console.error('[AudioStream REST]', message);

    if (message.includes('Unknown model') || message.includes('not found')) {
      res.status(503).json({
        error: 'Audio2Face model not available.',
        detail: message,
      });
      return;
    }

    res.status(500).json({ error: message });
  }
});
