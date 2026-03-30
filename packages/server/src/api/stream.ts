/**
 * SSE Job Streaming — Real-time progress without polling.
 *
 * GET /jobs/:id/stream
 *   Returns: text/event-stream with progress, preview, complete, error events.
 *
 * Replaces polling loop (7-8 polls × 2s = 15s wasted) with push updates.
 * Client receives real-time progress at 15/30/60/90% + preview URLs.
 */

import { Router } from 'express';
import type { Request, Response } from 'express';
import { EventEmitter } from 'events';

const router = Router();

// Global job event bus — pipeline emits events here, SSE streams them to clients
export const jobEvents = new EventEmitter();
jobEvents.setMaxListeners(100);

router.get('/jobs/:id/stream', (req: Request, res: Response) => {
  // Auth: EventSource cannot send headers, so accept token via query param
  const token = req.query.token as string | undefined;
  const authHeader = req.headers.authorization;
  const apiKey = token ?? (authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined);
  if (!apiKey || !apiKey.startsWith('ak_')) {
    res.status(401).json({ code: 'unauthorized', message: 'API key required (query ?token= or Authorization header)' });
    return;
  }

  const jobId = req.params.id;

  // SSE headers
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no', // Disable nginx buffering
  });

  // Heartbeat every 15s to keep connection alive
  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 15_000);

  // Guard against double cleanup (race between terminal event and client disconnect)
  let cleaned = false;

  // Event handler
  const onEvent = (event: { type: string; jobId: string; data: unknown }) => {
    if (event.jobId !== jobId || cleaned) return;

    res.write(`event: ${event.type}\n`);
    res.write(`data: ${JSON.stringify(event.data)}\n\n`);

    // Close on terminal events
    if (event.type === 'complete' || event.type === 'error') {
      cleanup();
    }
  };

  jobEvents.on('job.event', onEvent);

  // Cleanup on client disconnect
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    clearInterval(heartbeat);
    jobEvents.off('job.event', onEvent);
    res.end();
  };

  req.on('close', cleanup);

  // Send initial connection event
  res.write(`event: connected\ndata: ${JSON.stringify({ jobId })}\n\n`);
});

/**
 * Emit a job event to all connected SSE clients.
 * Call this from the pipeline at each progress milestone.
 */
export function emitJobEvent(
  jobId: string,
  type: 'progress' | 'preview' | 'complete' | 'error',
  data: unknown,
): void {
  jobEvents.emit('job.event', { type, jobId, data });
}

export { router as streamRouter };
