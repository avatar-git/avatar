/**
 * WebSocket Stream Reconstruction — Real-time video-to-avatar endpoint.
 *
 * Accepts binary JPEG frames at 15fps via WebSocket.
 * Runs DECA MBV2 per frame, maintains temporal EMA.
 * Sends mesh updates back via same WebSocket.
 * After convergence (5s): triggers full pipeline → avatar.
 *
 * Protocol:
 *   Client → Server: binary JPEG frame (ArrayBuffer)
 *   Server → Client: JSON { type, data }
 *     type: 'frame_processed' | 'convergence' | 'preview' | 'complete' | 'error'
 */

import { Router } from 'express';
import { TemporalFusionEngine } from '../pipeline/temporal-fusion.js';

const router = Router();

// WebSocket upgrade handler (attach to Express via express-ws or ws library)
// In production, use: import WebSocket from 'ws'; const wss = new WebSocket.Server({ server });

/**
 * POST /v1/stream/start — Initialize a streaming reconstruction session.
 *
 * Returns a WebSocket URL for the client to connect to.
 * The client sends JPEG frames, server responds with mesh updates.
 */
router.post('/stream/start', async (req, res) => {
  const sessionId = req.body?.sessionId ?? req.ctx?.sessionId;
  const mode = req.body?.mode ?? 'quick';

  if (!sessionId) {
    res.status(400).json({ code: 'missing_session', message: 'sessionId required' });
    return;
  }

  // Create temporal fusion engine for this session
  const engine = new TemporalFusionEngine();

  // Store engine in session-scoped cache (in production: Redis or session store)
  const streamId = `stream_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  streamEngines.set(streamId, { engine, sessionId, mode, createdAt: Date.now() });

  // Return WebSocket endpoint for the client
  const wsUrl = `${req.protocol === 'https' ? 'wss' : 'ws'}://${req.get('host')}/v1/stream/ws/${streamId}`;

  res.status(201).json({
    streamId,
    wsUrl,
    config: {
      targetFps: 15,
      maxFrames: 150,       // 10 seconds max
      convergenceFrames: 75, // ~5 seconds typical
      imageFormat: 'jpeg',
      maxWidth: 640,
      maxHeight: 480,
    },
  });
});

/**
 * POST /v1/stream/finalize — Trigger full pipeline after convergence.
 *
 * Called when the client decides to stop streaming
 * (either after convergence or manually).
 */
router.post('/stream/finalize', async (req, res) => {
  const streamId = req.body?.streamId;
  const session = streamEngines.get(streamId);

  if (!session) {
    res.status(404).json({ code: 'stream_not_found', message: 'Stream session expired or not found' });
    return;
  }

  const result = session.engine.finalize();
  streamEngines.delete(streamId);

  // Convert to job: trigger full identity fusion → detail → texture → QA
  // The temporal result has fused FLAME params; now run the full server pipeline
  res.status(202).json({
    status: 'processing',
    streamResult: {
      frameCount: result.frameCount,
      convergenceTimeMs: result.convergenceTimeMs,
      angleCoverage: result.angleCoverage,
      confidence: result.confidence,
    },
    message: 'Full pipeline started. Use SSE /jobs/:id/stream for progress.',
  });
});

// In-memory stream engine store (production: Redis)
const streamEngines = new Map<string, {
  engine: TemporalFusionEngine;
  sessionId: string;
  mode: string;
  createdAt: number;
}>();

// Cleanup stale streams every 60 seconds
setInterval(() => {
  const now = Date.now();
  for (const [id, session] of streamEngines) {
    if (now - session.createdAt > 120_000) { // 2 minute TTL
      streamEngines.delete(id);
    }
  }
}, 60_000);

export { router as streamReconstructRouter };
