/**
 * Description-Based Avatar Generation API
 *
 * POST /generate/from-description
 * Input: { description, style?, skinTone?, orgId, projectId }
 * Flow: Mistral -> FLAME params -> FLAME forward -> texture -> package -> deliver
 *
 * POST /generate/refine
 * Input: { jobId, refinement, orgId }
 * Flow: Load existing params -> Mistral adjusts -> FLAME forward -> update package
 */

import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { jobStore } from '../lib/job-store.js';

export const generateRouter = Router();

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface GenerateFromDescriptionBody {
  description: string;
  style?: 'realistic' | 'stylized';
  skinTone?: string;
  orgId: string;
  projectId: string;
}

interface RefineBody {
  jobId: string;
  refinement: string;
  orgId: string;
}

// GenerateJob interface removed — job state now stored in jobStore.JobRecord.data
// using the GenerateJobData interface below.

interface FlameParams {
  shape100: number[];
  expression50: number[];
  pose6: number[];
  skinToneRGB: [number, number, number];
}

/** Type-specific data stored in jobStore.data for generate jobs */
interface GenerateJobData {
  description: string;
  style: string;
  flameParams?: FlameParams;
  glbUrl?: string;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// POST /generate/from-description
// ---------------------------------------------------------------------------

generateRouter.post('/from-description', async (req: Request, res: Response) => {
  const body = req.body as GenerateFromDescriptionBody;

  if (!body.description || !body.orgId || !body.projectId) {
    res.status(400).json({
      code: 'invalid_input',
      message: 'description, orgId, and projectId are required',
    });
    return;
  }

  const jobData: GenerateJobData = {
    description: body.description,
    style: body.style ?? 'realistic',
  };

  const jobId = await jobStore.create({
    type: 'generate',
    orgId: body.orgId,
    projectId: body.projectId,
    data: jobData as Record<string, unknown>,
  });

  processDescriptionPipeline(jobId, body).catch(async (err) => {
    await jobStore.update(jobId, { status: 'FAILED', error: String(err) });
    console.error(`[generate] Pipeline failed for ${jobId}:`, err);
  });

  res.status(202).json({
    jobId,
    status: 'pending',
    message: 'Avatar generation started from description',
  });
});

// ---------------------------------------------------------------------------
// POST /generate/refine
// ---------------------------------------------------------------------------

generateRouter.post('/refine', async (req: Request, res: Response) => {
  const body = req.body as RefineBody;

  if (!body.jobId || !body.refinement || !body.orgId) {
    res.status(400).json({
      code: 'invalid_input',
      message: 'jobId, refinement, and orgId are required',
    });
    return;
  }

  const existingRecord = await jobStore.get(body.jobId);
  if (!existingRecord) {
    res.status(404).json({ code: 'not_found', message: 'Job not found' });
    return;
  }

  const existingData = existingRecord.data as GenerateJobData;
  if (!existingData.flameParams) {
    res.status(409).json({
      code: 'not_ready',
      message: 'Original generation has not completed yet',
    });
    return;
  }

  const refinedData: GenerateJobData = {
    description: `${existingData.description} | Refinement: ${body.refinement}`,
    style: existingData.style,
    flameParams: existingData.flameParams,
  };

  const refinedJobId = await jobStore.create({
    type: 'generate',
    orgId: body.orgId,
    data: refinedData as Record<string, unknown>,
  });

  processRefinementPipeline(refinedJobId, body, existingData.flameParams).catch(
    async (err) => {
      await jobStore.update(refinedJobId, { status: 'FAILED', error: String(err) });
      console.error(`[generate] Refinement failed for ${refinedJobId}:`, err);
    }
  );

  res.status(202).json({
    jobId: refinedJobId,
    status: 'pending',
    message: 'Avatar refinement started',
  });
});

// ---------------------------------------------------------------------------
// GET /generate/status/:jobId
// ---------------------------------------------------------------------------

generateRouter.get('/status/:jobId', async (req: Request, res: Response) => {
  const record = await jobStore.get(String(req.params.jobId));
  if (!record) {
    res.status(404).json({ code: 'not_found', message: 'Job not found' });
    return;
  }
  const data = record.data as GenerateJobData;
  res.json({
    jobId: record.id,
    status: record.status.toLowerCase(),
    description: data.description,
    style: data.style,
    flameParams: data.flameParams,
    glbUrl: data.glbUrl,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  });
});

// ---------------------------------------------------------------------------
// Pipeline stubs (integrate with FLAME + Mistral in production)
// ---------------------------------------------------------------------------

async function processDescriptionPipeline(
  jobId: string,
  input: GenerateFromDescriptionBody,
): Promise<void> {
  await jobStore.update(jobId, { status: 'PROCESSING' });

  // Placeholder until Mistral + FLAME pipeline services are connected
  const completedData: GenerateJobData = {
    description: input.description,
    style: input.style ?? 'realistic',
    flameParams: {
      shape100: Array(100).fill(0),
      expression50: Array(50).fill(0),
      pose6: [0, 0, 0, 0, 0, 0],
      skinToneRGB: [200, 170, 150],
    },
    glbUrl: `https://assets.morphaze.com/avatars/${jobId}.glb`,
  };

  await jobStore.update(jobId, {
    status: 'COMPLETED',
    progress: 100,
    data: completedData as Record<string, unknown>,
  });
}

async function processRefinementPipeline(
  jobId: string,
  _input: RefineBody,
  _existingParams: FlameParams,
): Promise<void> {
  await jobStore.update(jobId, { status: 'PROCESSING' });

  // Placeholder until Mistral refinement is connected
  const record = await jobStore.get(jobId);
  const currentData = (record?.data ?? {}) as GenerateJobData;

  await jobStore.update(jobId, {
    status: 'COMPLETED',
    progress: 100,
    data: {
      ...currentData,
      glbUrl: `https://assets.morphaze.com/avatars/${jobId}.glb`,
    },
  });
}
