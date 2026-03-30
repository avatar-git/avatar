/**
 * Conform API
 *
 * REST endpoints for MetaHuman conform operations.
 * Bridges the API layer to the UnrealWorkerQueue and state machine.
 *
 * Endpoints:
 *   POST /conform/submit     - Submit approved package for MetaHuman conform
 *   GET  /conform/:id        - Get conform job status + validation results
 *   POST /conform/:id/retry  - Retry with different template
 */

import { Router, Request, Response } from 'express';
import { UnrealWorkerQueue, type ConformJob } from '../workers/unreal-worker.js';
import { ReviewStateMachine } from '../mistral/state-machine.js';

export const conformRouter = Router();

// Shared worker queue (in production: injected via DI / singleton)
const workerQueue = new UnrealWorkerQueue();

// ============================================================
// POST /conform/submit
// Submit an approved identity package for MetaHuman conform.
// ============================================================

conformRouter.post('/submit', async (req: Request, res: Response) => {
  const {
    jobId,
    orgId,
    packageUrl,
    templateId,
    preConformEmbedding,
    preConformLandmarks68,
  } = req.body as {
    jobId: string;
    orgId: string;
    packageUrl: string;
    templateId?: string;
    preConformEmbedding?: number[];
    preConformLandmarks68?: number[][];
  };

  if (!jobId || !orgId || !packageUrl) {
    res.status(400).json({
      error: 'missing_fields',
      message: 'jobId, orgId, and packageUrl are required',
    });
    return;
  }

  try {
    const conformJobId = workerQueue.submit({
      jobId,
      orgId,
      packageUrl,
      templateId,
      preConformEmbedding,
      preConformLandmarks68,
    });

    // Start processing asynchronously
    workerQueue.processConformJob(conformJobId).catch((err) => {
      console.error(`[CONFORM] Job ${conformJobId} processing failed:`, err);
    });

    const sm = workerQueue.getStateMachine(jobId);

    res.status(202).json({
      conformJobId,
      jobId,
      status: 'QUEUED',
      templateId: templateId ?? 'metahuman_default_v1',
      stateMachine: sm ? { state: sm.state, transitions: sm.transitions.length } : undefined,
      message: 'Conform job submitted. Poll GET /conform/:id for status.',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: 'submit_failed', message: msg });
  }
});

// ============================================================
// GET /conform/:id
// Get conform job status and validation results.
// ============================================================

conformRouter.get('/:id', (req: Request, res: Response) => {
  const conformJobId = req.params.id;
  const job = workerQueue.getStatus(conformJobId);

  if (!job) {
    res.status(404).json({ error: 'not_found', message: `Conform job ${conformJobId} not found` });
    return;
  }

  const result = workerQueue.getResult(conformJobId);
  const sm = workerQueue.getStateMachine(job.jobId);

  res.json({
    conformJobId: job.id,
    jobId: job.jobId,
    orgId: job.orgId,
    templateId: job.templateId,
    status: job.status,
    retryCount: job.retryCount,
    maxRetries: job.maxRetries,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    error: job.error,
    result: result
      ? {
          status: result.status,
          assetPath: result.assetPath,
          conformDiagnostics: result.conformDiagnostics,
          validation: result.validationResult
            ? {
                identitySimilarity: result.validationResult.identitySimilarity,
                regionDrift: result.validationResult.regionDrift,
                likenessHeatmap: result.validationResult.likenessHeatmap,
                meshFitDiagnostics: result.validationResult.meshFitDiagnostics,
                renders: result.validationResult.renders,
              }
            : undefined,
        }
      : undefined,
    stateMachine: sm
      ? {
          currentState: sm.state,
          isTerminal: sm.isTerminal(),
          transitionCount: sm.transitions.length,
          transitions: sm.transitions.slice(-5), // Last 5 transitions
        }
      : undefined,
  });
});

// ============================================================
// POST /conform/:id/retry
// Retry a failed conform job with an optional different template.
// ============================================================

conformRouter.post('/:id/retry', async (req: Request, res: Response) => {
  const conformJobId = req.params.id;
  const { templateId } = req.body as { templateId?: string };

  const job = workerQueue.getStatus(conformJobId);
  if (!job) {
    res.status(404).json({ error: 'not_found', message: `Conform job ${conformJobId} not found` });
    return;
  }

  if (job.status !== 'FAILED' && job.status !== 'RETRY_PENDING') {
    res.status(409).json({
      error: 'invalid_state',
      message: `Cannot retry job in state ${job.status}. Only FAILED or RETRY_PENDING jobs can be retried.`,
    });
    return;
  }

  const sm = workerQueue.getStateMachine(job.jobId);
  if (sm && !sm.canRetry('conform')) {
    res.status(409).json({
      error: 'max_retries_exceeded',
      message: `Conform retry limit reached (${sm.getRetryCount('conform')}/${3})`,
      currentState: sm.state,
    });
    return;
  }

  try {
    const newConformJobId = workerQueue.retryJob(conformJobId, templateId);

    // Transition state machine for retry
    if (sm && sm.state === 'RETRY_CONFORM') {
      sm.transition('CONFORM_SUBMITTED', `Retry with template ${templateId ?? job.templateId}`);
    }

    // Start processing asynchronously
    workerQueue.processConformJob(newConformJobId).catch((err) => {
      console.error(`[CONFORM] Retry job ${newConformJobId} processing failed:`, err);
    });

    res.status(202).json({
      conformJobId: newConformJobId,
      previousConformJobId: conformJobId,
      jobId: job.jobId,
      templateId: templateId ?? job.templateId,
      retryCount: job.retryCount + 1,
      status: 'QUEUED',
      stateMachine: sm ? { state: sm.state } : undefined,
      message: 'Retry conform job submitted.',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: 'retry_failed', message: msg });
  }
});

/**
 * Export the worker queue for use by other modules (e.g., reconstruct-and-conform).
 */
export { workerQueue };
