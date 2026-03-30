/**
 * Mistral function-calling tool definitions for avatar QA pipeline.
 *
 * These schemas are passed to the Mistral API as available tools
 * during quality assessment reviews at each pipeline checkpoint.
 */

export interface ToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, unknown>;
      required: string[];
    };
  };
}

// ─── Capture-phase tools ───────────────────────────────────────────

export const checkAngleCoverage: ToolDefinition = {
  type: 'function',
  function: {
    name: 'check_angle_coverage',
    description: 'Evaluate whether captured photos provide sufficient angular coverage for the requested tier.',
    parameters: {
      type: 'object',
      properties: {
        sessionId: { type: 'string', description: 'Capture session identifier' },
        requiredAngles: { type: 'array', items: { type: 'string' }, description: 'List of required angle labels (e.g. front, left_45, right_45)' },
      },
      required: ['sessionId', 'requiredAngles'],
    },
  },
};

export const assessImageQuality: ToolDefinition = {
  type: 'function',
  function: {
    name: 'assess_image_quality',
    description: 'Score individual capture images for sharpness, lighting, and occlusion.',
    parameters: {
      type: 'object',
      properties: {
        imageIds: { type: 'array', items: { type: 'string' }, description: 'Image identifiers to assess' },
        minSharpness: { type: 'number', description: 'Minimum acceptable sharpness score (0-1)' },
      },
      required: ['imageIds'],
    },
  },
};

export const requestMorePhotos: ToolDefinition = {
  type: 'function',
  function: {
    name: 'request_more_photos',
    description: 'Signal that additional photos are needed from the user, specifying which angles or quality improvements.',
    parameters: {
      type: 'object',
      properties: {
        sessionId: { type: 'string', description: 'Capture session identifier' },
        missingAngles: { type: 'array', items: { type: 'string' }, description: 'Angles still needed' },
        qualityIssues: { type: 'array', items: { type: 'string' }, description: 'Quality problems to address' },
        userMessage: { type: 'string', description: 'Friendly message to display to the user' },
      },
      required: ['sessionId', 'missingAngles', 'userMessage'],
    },
  },
};

// ─── Reconstruction-phase tools ────────────────────────────────────

export const getReconstructionMetrics: ToolDefinition = {
  type: 'function',
  function: {
    name: 'get_reconstruction_metrics',
    description: 'Retrieve numerical quality metrics from the reconstruction pipeline output.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Reconstruction job identifier' },
        metricNames: { type: 'array', items: { type: 'string' }, description: 'Specific metrics to retrieve (e.g. identity_similarity, landmark_stability)' },
      },
      required: ['jobId'],
    },
  },
};

export const compareIdentityEmbeddings: ToolDefinition = {
  type: 'function',
  function: {
    name: 'compare_identity_embeddings',
    description: 'Compare ArcFace identity embeddings between input photos and reconstructed mesh renders.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Reconstruction job identifier' },
        threshold: { type: 'number', description: 'Minimum cosine similarity threshold' },
      },
      required: ['jobId'],
    },
  },
};

export const inspectTextureQuality: ToolDefinition = {
  type: 'function',
  function: {
    name: 'inspect_texture_quality',
    description: 'Analyze projected texture map for artifacts, seams, and coverage gaps.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Reconstruction job identifier' },
        textureType: { type: 'string', enum: ['albedo', 'normal', 'displacement'], description: 'Which texture map to inspect' },
      },
      required: ['jobId', 'textureType'],
    },
  },
};

export const checkLandmarkStability: ToolDefinition = {
  type: 'function',
  function: {
    name: 'check_landmark_stability',
    description: 'Verify that facial landmark positions are consistent across multiple reconstruction views.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Reconstruction job identifier' },
        maxVarianceMm: { type: 'number', description: 'Maximum allowed variance in millimeters' },
      },
      required: ['jobId'],
    },
  },
};

export const suggestRetryParams: ToolDefinition = {
  type: 'function',
  function: {
    name: 'suggest_retry_params',
    description: 'Propose adjusted pipeline parameters for a retry attempt based on failure analysis.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Reconstruction job identifier' },
        failureReasons: { type: 'array', items: { type: 'string' }, description: 'Identified failure reason codes' },
      },
      required: ['jobId', 'failureReasons'],
    },
  },
};

// ─── Post-conform tools ────────────────────────────────────────────

export const comparePrePostConform: ToolDefinition = {
  type: 'function',
  function: {
    name: 'compare_pre_post_conform',
    description: 'Compare identity metrics between pre-conform mesh and post-conform MetaHuman.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Reconstruction job identifier' },
        conformJobId: { type: 'string', description: 'MetaHuman conform job identifier' },
        regions: { type: 'array', items: { type: 'string' }, description: 'Face regions to compare (e.g. eyes, jaw, lips, nose, forehead)' },
      },
      required: ['jobId', 'conformJobId'],
    },
  },
};

export const measureRegionalDrift: ToolDefinition = {
  type: 'function',
  function: {
    name: 'measure_regional_drift',
    description: 'Measure per-region identity drift between source and conformed mesh.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Reconstruction job identifier' },
        conformJobId: { type: 'string', description: 'MetaHuman conform job identifier' },
      },
      required: ['jobId', 'conformJobId'],
    },
  },
};

// ─── Description-to-FLAME tools ───────────────────────────────────

export const describeToFlameParams: ToolDefinition = {
  type: 'function',
  function: {
    name: 'describe_to_flame_params',
    description: 'Convert a text description of a face into FLAME 3D morphable model parameters. Returns shape, expression, pose, and skin tone values.',
    parameters: {
      type: 'object',
      properties: {
        description: { type: 'string', description: 'Natural language face description (e.g., "round face with high cheekbones, narrow jaw, prominent brow ridge")' },
        style: { type: 'string', enum: ['realistic', 'stylized'], description: 'Output style — realistic for high-fidelity rendering, stylized for artistic interpretation' },
        skinTone: { type: 'string', description: 'Skin tone description or hex color (e.g., "warm olive" or "#c4956a")' },
      },
      required: ['description'],
    },
  },
};

// ─── Decision tools ────────────────────────────────────────────────

export const emitDecision: ToolDefinition = {
  type: 'function',
  function: {
    name: 'emit_decision',
    description: 'Record the final QA decision for this review checkpoint.',
    parameters: {
      type: 'object',
      properties: {
        outcome: { type: 'string', enum: ['pass', 'fail_retry', 'reject', 'needs_review'], description: 'Review outcome' },
        reasonCode: { type: 'string', description: 'Structured reason code from reason_codes.json' },
        summary: { type: 'string', description: 'Human-readable summary of decision rationale' },
        confidence: { type: 'number', description: 'Confidence score (0-1)' },
      },
      required: ['outcome', 'reasonCode', 'summary', 'confidence'],
    },
  },
};

export const escalateToHuman: ToolDefinition = {
  type: 'function',
  function: {
    name: 'escalate_to_human',
    description: 'Flag the job for manual human review when automated QA cannot reach a confident decision.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Job identifier' },
        reason: { type: 'string', description: 'Why automated review is insufficient' },
        suggestedAction: { type: 'string', description: 'Recommended action for the human reviewer' },
      },
      required: ['jobId', 'reason'],
    },
  },
};

// ─── Topology + conform QA tools (v2) ──────────────────────────────

import { topologyTools } from './tools/topology.js';
import { postConformTools as conformQATools } from './tools/conform-qa.js';
import { videoQualityTools } from './tools/video-quality.js';

// ─── All tools grouped by stage ────────────────────────────────────

export const captureTools: ToolDefinition[] = [
  checkAngleCoverage,
  assessImageQuality,
  requestMorePhotos,
  emitDecision,
  escalateToHuman,
];

export const reconstructionTools: ToolDefinition[] = [
  getReconstructionMetrics,
  compareIdentityEmbeddings,
  inspectTextureQuality,
  checkLandmarkStability,
  ...topologyTools,  // 5 topology checks (hair, ear, neck, UV, normals)
  suggestRetryParams,
  emitDecision,
  escalateToHuman,
];

export const postConformTools: ToolDefinition[] = [
  comparePrePostConform,
  measureRegionalDrift,
  ...conformQATools,  // 6 conform checks (teeth, eyelid, blendshapes, watertight, LOD, visual QA)
  emitDecision,
  escalateToHuman,
];

export const videoReconstructionTools: ToolDefinition[] = [
  ...videoQualityTools,  // assess_video_quality, check_temporal_consistency
  getReconstructionMetrics,
  compareIdentityEmbeddings,
  inspectTextureQuality,
  checkLandmarkStability,
  suggestRetryParams,
  emitDecision,
  escalateToHuman,
];

export const descriptionTools: ToolDefinition[] = [
  describeToFlameParams,
  emitDecision,
  escalateToHuman,
];

export const allTools: ToolDefinition[] = [
  checkAngleCoverage,
  assessImageQuality,
  requestMorePhotos,
  getReconstructionMetrics,
  compareIdentityEmbeddings,
  inspectTextureQuality,
  checkLandmarkStability,
  ...topologyTools,
  ...videoQualityTools,
  suggestRetryParams,
  comparePrePostConform,
  measureRegionalDrift,
  ...conformQATools,
  describeToFlameParams,
  emitDecision,
  escalateToHuman,
];
