/**
 * API Schema Definitions — Zod runtime validation for all API boundaries.
 *
 * Every schema includes a `schemaVersion` field for forward-compatible evolution.
 * Current schema version: 1 (initial).
 *
 * Rules:
 * - Additive fields (new optional fields) do NOT require version bump.
 * - Removed or renamed fields require major version bump.
 * - Type changes to existing fields require major version bump.
 * - All schemas are exported as both Zod objects and inferred TypeScript types.
 *
 * Resolves: No schema versioning or runtime validation across runtime boundaries.
 */

import { z } from 'zod';

// ---------------------------------------------------------------------------
// Schema Version — embedded in every versioned payload
// ---------------------------------------------------------------------------

/** Current schema version for API payloads. Bump on breaking changes. */
export const CURRENT_SCHEMA_VERSION = 1;

export const schemaVersionField = z.number().int().min(1).optional()
  .describe('Schema version for forward compatibility. Omit for v1.');

// ---------------------------------------------------------------------------
// Capture Schemas
// ---------------------------------------------------------------------------

export const captureSessionCreateSchema = z.object({
  userId: z.string().min(1).max(256).optional().default('anonymous'),
  tier: z.enum(['QUICK', 'STANDARD', 'ULTRA', 'SERVER']).optional().default('STANDARD'),
  inputMode: z.enum(['SINGLE_PHOTO', 'THREE_PHOTOS', 'MULTI_FRAME']).optional().default('THREE_PHOTOS'),
  imageCount: z.number().int().min(1).max(24).optional().default(3),
  schemaVersion: schemaVersionField,
});
export type CaptureSessionCreateInput = z.infer<typeof captureSessionCreateSchema>;

export const alignmentMetadataSchema = z.object({
  frameIndex: z.number().int().min(0),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  headPose: z.object({
    yaw: z.number().min(-180).max(180),
    pitch: z.number().min(-90).max(90),
    roll: z.number().min(-180).max(180),
  }),
  quality: z.number().min(0).max(1),
  sharpness: z.number().min(0).max(1),
});

export const captureAnalyzeSchema = z.object({
  sessionId: z.string().min(1),
  alignmentData: z.array(alignmentMetadataSchema).min(1).max(24),
  schemaVersion: schemaVersionField,
});
export type CaptureAnalyzeInput = z.infer<typeof captureAnalyzeSchema>;

// ---------------------------------------------------------------------------
// Reconstruction Schemas
// ---------------------------------------------------------------------------

const headPoseSchema = z.object({
  yaw: z.number(),
  pitch: z.number(),
  roll: z.number(),
});

const fusionImageSchema = z.object({
  frameIndex: z.number().int().min(0),
  headPose: headPoseSchema,
  quality: z.number().min(0).max(1).optional(),
});

const pipelineConfigSchema = z.object({
  coreModels: z.array(z.enum(['mica', 'deca_res50', 'deca_detail'])).optional(),
  preprocessing: z.object({
    gfpgan: z.boolean().optional(),
    esrgan: z.boolean().optional(),
    restyle: z.boolean().optional(),
  }).optional(),
  refinement: z.object({
    emoca: z.boolean().optional(),
    smirk: z.boolean().optional(),
    spectre: z.boolean().optional(),
  }).optional(),
  output: z.object({
    textureResolution: z.union([z.literal(512), z.literal(1024), z.literal(2048)]).optional(),
    includeDisplacement: z.boolean().optional(),
    includeNormalMap: z.boolean().optional(),
  }).optional(),
}).optional();

export const reconstructSchema = z.object({
  sessionId: z.string().min(1).max(256),
  orgId: z.string().min(1).max(256),
  projectId: z.string().max(256).optional(),
  images: z.array(fusionImageSchema).min(1).max(24),
  config: pipelineConfigSchema,
  schemaVersion: schemaVersionField,
});
export type ReconstructInput = z.infer<typeof reconstructSchema>;

export const reconstructAndConformSchema = reconstructSchema.extend({
  templateId: z.string().max(256).optional(),
});
export type ReconstructAndConformInput = z.infer<typeof reconstructAndConformSchema>;

// ---------------------------------------------------------------------------
// Video Reconstruction Schemas
// ---------------------------------------------------------------------------

export const reconstructFromVideoSchema = z.object({
  sessionId: z.string().min(1).max(256),
  orgId: z.string().min(1).max(256),
  projectId: z.string().max(256).optional(),
  /** Direct video URL (R2 presigned or public) */
  videoUrl: z.string().url().optional(),
  /** Pre-extracted frame URLs (R2 presigned) — alternative to videoUrl */
  frames: z.array(z.string().url()).min(1).max(60).optional(),
  config: z.object({
    targetFrames: z.number().int().min(4).max(24).optional(),
    minFrames: z.number().int().min(1).max(24).optional(),
    maxFrames: z.number().int().min(4).max(60).optional(),
    minSharpness: z.number().min(0).max(100).optional(),
    enableMistralQA: z.boolean().optional(),
    textureResolution: z.union([z.literal(512), z.literal(1024), z.literal(2048)]).optional(),
  }).optional(),
  schemaVersion: schemaVersionField,
}).refine(
  (data) => data.videoUrl || (data.frames && data.frames.length > 0),
  { message: 'Either videoUrl or frames[] must be provided' },
);
export type ReconstructFromVideoInput = z.infer<typeof reconstructFromVideoSchema>;

// ---------------------------------------------------------------------------
// Batch Schemas
// ---------------------------------------------------------------------------

export const batchItemSchema = z.object({
  id: z.string().min(1).max(256),
  imageCount: z.number().int().min(1).max(24),
  config: pipelineConfigSchema,
});

export const batchSubmitSchema = z.object({
  items: z.array(batchItemSchema).min(1).max(1000),
  webhook: z.object({
    url: z.string().url(),
    headers: z.record(z.string()).optional(),
    secret: z.string().optional(),
  }),
  priority: z.enum(['normal', 'high']).optional().default('normal'),
  concurrency: z.number().int().min(1).max(50).optional(),
  schemaVersion: schemaVersionField,
});
export type BatchSubmitInput = z.infer<typeof batchSubmitSchema>;

// ---------------------------------------------------------------------------
// Upload URL Schemas
// ---------------------------------------------------------------------------

export const uploadUrlsSchema = z.object({
  count: z.number().int().min(1).max(24),
  schemaVersion: schemaVersionField,
});
export type UploadUrlsInput = z.infer<typeof uploadUrlsSchema>;

// ---------------------------------------------------------------------------
// Consent Schemas
// ---------------------------------------------------------------------------

export const consentSchema = z.object({
  consentType: z.enum(['analytics', 'marketing', 'functional', 'biometric']),
  granted: z.boolean(),
  schemaVersion: schemaVersionField,
});
export type ConsentInput = z.infer<typeof consentSchema>;

// ---------------------------------------------------------------------------
// Job Response Schema (for API responses)
// ---------------------------------------------------------------------------

export const jobResponseSchema = z.object({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  jobId: z.string(),
  status: z.string(),
  progress: z.number().min(0).max(100).optional(),
  steps: z.array(z.object({
    name: z.string(),
    status: z.string(),
  })).optional(),
});

// ---------------------------------------------------------------------------
// Schema registry for documentation and discovery
// ---------------------------------------------------------------------------

export const SCHEMA_REGISTRY = {
  'capture.session.create': { schema: captureSessionCreateSchema, version: 1 },
  'capture.analyze': { schema: captureAnalyzeSchema, version: 1 },
  'reconstruct': { schema: reconstructSchema, version: 1 },
  'reconstruct-and-conform': { schema: reconstructAndConformSchema, version: 1 },
  'reconstruct-from-video': { schema: reconstructFromVideoSchema, version: 1 },
  'batch.submit': { schema: batchSubmitSchema, version: 1 },
  'upload-urls': { schema: uploadUrlsSchema, version: 1 },
  'consent': { schema: consentSchema, version: 1 },
} as const;
