/**
 * Job Status API
 *
 * Tracks async reconstruction and packaging jobs.
 *
 * Endpoints:
 *   GET /job/:id      — Get job status, progress, steps
 *   GET /result/:id   — Get completed job result (identity package)
 */

import { Router, Request, Response } from 'express';

export const jobRouter = Router();

// Jobs are stored by the reconstruct and metahuman routers
// This router provides read-only access

jobRouter.get('/:id', (_req: Request, res: Response) => {
  // In production: look up job from database
  res.json({
    message: 'Job lookup — implement with database integration',
    jobId: _req.params.id,
  });
});

jobRouter.get('/result/:id', (_req: Request, res: Response) => {
  res.json({
    message: 'Result lookup — implement with database integration',
    jobId: _req.params.id,
  });
});
