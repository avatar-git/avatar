/**
 * Mistral QA — Topology Validation Tools (Reconstruction Stage)
 *
 * These tools validate FLAME mesh topology for MetaHuman compatibility.
 * Called by Mistral during the reconstruction quality review stage.
 *
 * NOTE: check_teeth_topology is included here but should ONLY be called
 * during POST-CONFORM validation. FLAME meshes have no teeth geometry —
 * teeth are added by the MetaHuman conform step.
 */

import type { ToolDefinition } from '../tools.js';

export const checkHairBoundary: ToolDefinition = {
  type: 'function',
  function: {
    name: 'check_hair_boundary',
    description:
      'Verify scalp line detection and hair boundary segmentation quality. ' +
      'Ensures hair groom can be fitted without gaps or overlap at forehead, temples, and nape.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Reconstruction job ID' },
        checkForehead: { type: 'boolean', description: 'Check forehead hairline region' },
        checkTemples: { type: 'boolean', description: 'Check temple regions' },
        checkNape: { type: 'boolean', description: 'Check nape/back of head region' },
      },
      required: ['jobId'],
    },
  },
};

export const checkEarGeometry: ToolDefinition = {
  type: 'function',
  function: {
    name: 'check_ear_geometry',
    description:
      'Validate ear mesh topology for glasses/earring attachment points. ' +
      'Check tragus, helix, and earlobe vertex positions against FLAME template.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Reconstruction job ID' },
        side: {
          type: 'string',
          enum: ['left', 'right', 'both'],
          description: 'Which ear(s) to check',
        },
      },
      required: ['jobId'],
    },
  },
};

export const checkNeckTransition: ToolDefinition = {
  type: 'function',
  function: {
    name: 'check_neck_transition',
    description:
      'Verify smooth neck-to-body transition zone. Check for color discontinuity, ' +
      'mesh seam visibility, and normal map blending at the neck boundary.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Reconstruction job ID' },
        bodyTemplateId: {
          type: 'string',
          description: 'MetaHuman body template ID for blending check',
        },
      },
      required: ['jobId'],
    },
  },
};

export const checkUVSeams: ToolDefinition = {
  type: 'function',
  function: {
    name: 'check_uv_seams',
    description:
      'Detect visible UV seam lines in projected textures. Check for color bleeding, ' +
      'mip-map discontinuity, and padding adequacy at UV island boundaries.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Reconstruction job ID' },
        textureType: {
          type: 'string',
          enum: ['albedo', 'normal', 'roughness'],
          description: 'Which texture map to check',
        },
        maxSeamPixels: {
          type: 'number',
          description: 'Max acceptable seam width in pixels (default: 2)',
        },
      },
      required: ['jobId', 'textureType'],
    },
  },
};

export const checkNormalContinuity: ToolDefinition = {
  type: 'function',
  function: {
    name: 'check_normal_continuity',
    description:
      'Verify normal map smoothness across face regions. Detect discontinuities ' +
      'that would cause lighting artifacts under different light directions.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Reconstruction job ID' },
        lightDirections: {
          type: 'array',
          items: { type: 'array', items: { type: 'number' } },
          description: 'Light direction vectors [x,y,z] to test (default: 8 × 45°)',
        },
      },
      required: ['jobId'],
    },
  },
};

/**
 * NOTE: This tool belongs in POST-CONFORM stage only.
 * FLAME meshes have no teeth — teeth are added by MetaHuman DNA conform.
 */
export const checkTeethTopology: ToolDefinition = {
  type: 'function',
  function: {
    name: 'check_teeth_topology',
    description:
      'POST-CONFORM ONLY. Verify that the conformed MetaHuman mesh includes proper ' +
      'teeth and tongue geometry with correct occlusion plane. ' +
      'Do NOT call this during reconstruction — FLAME has no teeth.',
    parameters: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'Reconstruction job ID' },
        conformJobId: { type: 'string', description: 'MetaHuman conform job ID (required)' },
        checkItems: {
          type: 'array',
          items: {
            type: 'string',
            enum: ['upper_teeth', 'lower_teeth', 'tongue', 'gum_line', 'occlusion_plane'],
          },
          description: 'Specific teeth components to verify',
        },
      },
      required: ['jobId', 'conformJobId'],
    },
  },
};

/** All reconstruction-stage topology tools */
export const topologyTools: ToolDefinition[] = [
  checkHairBoundary,
  checkEarGeometry,
  checkNeckTransition,
  checkUVSeams,
  checkNormalContinuity,
  // checkTeethTopology intentionally excluded — it's post-conform only
];
