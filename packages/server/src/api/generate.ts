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
import { jobStore } from '../lib/job-store.js';
import { textToFlameParams, type TextToFlameResult } from '../pipeline/text-to-flame.js';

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
// Pipeline — wired to Mistral text-to-FLAME when MISTRAL_API_KEY is set
// ---------------------------------------------------------------------------

/**
 * Convert Mistral's TextToFlameResult into our FlameParams format.
 */
function flameResultToParams(result: TextToFlameResult): FlameParams {
  return {
    shape100: Array.from(result.shapeParams),
    expression50: Array.from(result.expressionParams),
    pose6: Array.from(result.poseParams),
    skinToneRGB: parseSkinToneToRGB(result.textureHints.skinTone),
  };
}

/**
 * Map Mistral's skin tone descriptor to an approximate RGB triple.
 * This is a rough mapping — real texture generation uses the full pipeline.
 */
function parseSkinToneToRGB(skinTone: string): [number, number, number] {
  const toneMap: Record<string, [number, number, number]> = {
    'very light': [255, 224, 196],
    'light':      [245, 211, 180],
    'fair':       [235, 198, 165],
    'medium':     [210, 170, 140],
    'olive':      [195, 165, 130],
    'tan':        [180, 140, 110],
    'brown':      [150, 110, 80],
    'dark':       [120, 85, 60],
    'very dark':  [80, 55, 35],
  };
  const key = skinTone.toLowerCase().trim();
  return toneMap[key] ?? [200, 170, 150]; // default medium
}

async function processDescriptionPipeline(
  jobId: string,
  input: GenerateFromDescriptionBody,
): Promise<void> {
  await jobStore.update(jobId, { status: 'PROCESSING' });

  const mistralApiKey = process.env.MISTRAL_API_KEY ?? '';

  if (!mistralApiKey) {
    // Honest failure: Mistral is required for text-to-avatar generation
    await jobStore.update(jobId, {
      status: 'FAILED',
      error: 'MISTRAL_API_KEY not configured — text-to-avatar generation requires Mistral AI. ' +
             'Set the MISTRAL_API_KEY environment variable to enable this feature.',
      data: {
        description: input.description,
        style: input.style ?? 'realistic',
      },
    });
    return;
  }

  try {
    // Call Mistral to convert text description into FLAME parameters
    await jobStore.update(jobId, { progress: 10 });

    const flameResult = await textToFlameParams(
      input.description,
      input.style ?? 'realistic',
      mistralApiKey,
    );

    await jobStore.update(jobId, { progress: 50 });

    const flameParams = flameResultToParams(flameResult);

    // GLB generation requires a FLAME forward pass + texture + packaging.
    // That pipeline lives in reconstruct.ts and uses photo input, not text.
    // For text-to-avatar, GLB generation is not yet wired — return params only.
    const completedData: GenerateJobData = {
      description: input.description,
      style: input.style ?? 'realistic',
      flameParams,
      glbUrl: null as unknown as string | undefined,
      mistralConfidence: flameResult.confidence,
      mistralReasoning: flameResult.reasoning,
      textureHints: flameResult.textureHints,
    };

    await jobStore.update(jobId, {
      status: 'COMPLETED',
      progress: 100,
      data: completedData as Record<string, unknown>,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await jobStore.update(jobId, {
      status: 'FAILED',
      error: `Text-to-FLAME pipeline failed: ${message}`,
      data: {
        description: input.description,
        style: input.style ?? 'realistic',
      },
    });
  }
}

async function processRefinementPipeline(
  jobId: string,
  input: RefineBody,
  existingParams: FlameParams,
): Promise<void> {
  await jobStore.update(jobId, { status: 'PROCESSING' });

  const mistralApiKey = process.env.MISTRAL_API_KEY ?? '';

  if (!mistralApiKey) {
    // Honest failure: Mistral is required for refinement
    await jobStore.update(jobId, {
      status: 'FAILED',
      error: 'MISTRAL_API_KEY not configured — avatar refinement requires Mistral AI. ' +
             'Set the MISTRAL_API_KEY environment variable to enable this feature.',
    });
    return;
  }

  try {
    const record = await jobStore.get(jobId);
    const currentData = (record?.data ?? {}) as GenerateJobData;

    // Build a refinement prompt that includes the existing parameters as context
    const refinementDescription =
      `Refine the following avatar: Original description: "${currentData.description}". ` +
      `Current shape params (first 10): [${existingParams.shape100.slice(0, 10).join(', ')}]. ` +
      `Refinement request: "${input.refinement}". ` +
      `Adjust the FLAME parameters to reflect the refinement while preserving the base identity.`;

    await jobStore.update(jobId, { progress: 10 });

    const flameResult = await textToFlameParams(
      refinementDescription,
      currentData.style ?? 'realistic',
      mistralApiKey,
    );

    await jobStore.update(jobId, { progress: 50 });

    const flameParams = flameResultToParams(flameResult);

    await jobStore.update(jobId, {
      status: 'COMPLETED',
      progress: 100,
      data: {
        ...currentData,
        flameParams,
        glbUrl: null as unknown as string | undefined,
        mistralConfidence: flameResult.confidence,
        mistralReasoning: flameResult.reasoning,
        textureHints: flameResult.textureHints,
        refinedFrom: input.jobId,
      } as Record<string, unknown>,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await jobStore.update(jobId, {
      status: 'FAILED',
      error: `Refinement pipeline failed: ${message}`,
    });
  }
}
