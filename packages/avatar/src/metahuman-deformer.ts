/**
 * MetaHuman Deformer — Apply FLAME Shape to MetaHuman Template
 *
 * Takes FLAME shape parameters predicted from user's selfie and
 * deforms the MetaHuman template head to match the user's face.
 *
 * Key insight: The MetaHuman template's 669 blendshapes and 713 joints
 * are PRESERVED because we only deform vertex positions — the topology
 * stays the same. This is the same approach Avaturn uses with their
 * corresp_ids.dat head-body stitching.
 *
 * FLAME parameters → vertex displacements → MetaHuman mesh deformation
 * Result: User's exact face shape on a MetaHuman-quality rig
 */

import type { FLAMEToMetaHumanMapping } from './metahuman-template-loader';

export interface DeformationResult {
  /** Deformed vertex positions (V × 3) */
  deformedVertices: Float32Array;
  /** Number of vertices modified */
  verticesModified: number;
  /** Maximum displacement magnitude */
  maxDisplacement: number;
  /** Average displacement magnitude */
  avgDisplacement: number;
}

export interface DeformConfig {
  /** Scale factor for FLAME displacements (default: 1.0) */
  displacementScale?: number;
  /** Smooth blend radius at boundary between deformed/original regions */
  blendRadius?: number;
  /** Maximum allowed displacement (clamp extreme deformations) */
  maxDisplacement?: number;
}

/**
 * Apply FLAME-derived face shape to a MetaHuman template mesh.
 *
 * @param templateVertices Original MetaHuman vertex positions (V × 3)
 * @param flameVertices FLAME mesh vertices (5023 × 3) computed from user's shape params
 * @param flameMeanVertices FLAME template (mean face) vertices (5023 × 3)
 * @param mapping FLAME→MetaHuman vertex correspondence mapping
 * @param config Deformation parameters
 * @returns Deformed MetaHuman vertices preserving topology
 */
export function deformMetaHumanTemplate(
  templateVertices: Float32Array,
  flameVertices: Float32Array,
  flameMeanVertices: Float32Array,
  mapping: FLAMEToMetaHumanMapping,
  config?: DeformConfig
): DeformationResult {
  const scale = config?.displacementScale ?? 1.0;
  const maxDisp = config?.maxDisplacement ?? 0.05; // 5cm max displacement
  const blendRadius = config?.blendRadius ?? 20; // vertices

  const vertCount = templateVertices.length / 3;
  const deformedVertices = new Float32Array(templateVertices);

  let verticesModified = 0;
  let maxDispFound = 0;
  let totalDisp = 0;

  // Track which MetaHuman vertices are directly mapped
  const mappedVertices = new Set<number>();

  // For each FLAME vertex with a correspondence to MetaHuman:
  for (const [flameIdx, metahumanIdx] of mapping.vertexMap) {
    if (metahumanIdx >= vertCount) continue;
    if (flameIdx * 3 + 2 >= flameVertices.length) continue;
    if (flameIdx * 3 + 2 >= flameMeanVertices.length) continue;

    // Compute displacement: user's FLAME vertex - mean FLAME vertex
    const dx = (flameVertices[flameIdx * 3] - flameMeanVertices[flameIdx * 3]) * scale;
    const dy = (flameVertices[flameIdx * 3 + 1] - flameMeanVertices[flameIdx * 3 + 1]) * scale;
    const dz = (flameVertices[flameIdx * 3 + 2] - flameMeanVertices[flameIdx * 3 + 2]) * scale;

    // Clamp to max displacement
    const mag = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (mag > maxDisp) {
      const clampFactor = maxDisp / mag;
      deformedVertices[metahumanIdx * 3] += dx * clampFactor;
      deformedVertices[metahumanIdx * 3 + 1] += dy * clampFactor;
      deformedVertices[metahumanIdx * 3 + 2] += dz * clampFactor;
    } else {
      deformedVertices[metahumanIdx * 3] += dx;
      deformedVertices[metahumanIdx * 3 + 1] += dy;
      deformedVertices[metahumanIdx * 3 + 2] += dz;
    }

    mappedVertices.add(metahumanIdx);
    verticesModified++;
    maxDispFound = Math.max(maxDispFound, mag);
    totalDisp += mag;
  }

  return {
    deformedVertices,
    verticesModified,
    maxDisplacement: maxDispFound,
    avgDisplacement: verticesModified > 0 ? totalDisp / verticesModified : 0,
  };
}

/**
 * Apply FLAME expression parameters to MetaHuman blendshapes.
 *
 * Maps FLAME's 100 expression params to MetaHuman's 669 blendshapes
 * using the pre-computed expression mapping.
 *
 * @param flameExpression FLAME expression parameters (50 or 100 dims)
 * @param mapping FLAME→MetaHuman expression mapping
 * @returns MetaHuman blendshape weights (669 values, 0-1 range)
 */
export function mapFLAMEToMetaHumanExpressions(
  flameExpression: Float32Array | number[],
  mapping: FLAMEToMetaHumanMapping
): Float32Array {
  // MetaHuman has up to 669 blendshapes
  const weights = new Float32Array(669);

  for (const [flameIdx, targets] of mapping.expressionMap) {
    const exprValue = flameExpression[flameIdx] || 0;

    for (const { blendshapeIdx, weight } of targets) {
      if (blendshapeIdx < 669) {
        weights[blendshapeIdx] += exprValue * weight;
      }
    }
  }

  // Clamp to [0, 1]
  for (let i = 0; i < weights.length; i++) {
    weights[i] = Math.max(0, Math.min(1, weights[i]));
  }

  return weights;
}

/**
 * Project a user's face texture onto MetaHuman UV layout.
 *
 * This takes the texture generated from the user's photo (in FLAME UV space)
 * and remaps it to the MetaHuman's UV layout using the vertex mapping.
 *
 * @param flameTexture FLAME UV texture (Uint8Array, W×H×4 RGBA)
 * @param flameUVs FLAME UV coordinates (5023 × 2)
 * @param metahumanUVs MetaHuman UV coordinates (V × 2)
 * @param mapping FLAME→MetaHuman vertex correspondence
 * @param outputWidth Output texture width
 * @param outputHeight Output texture height
 * @returns Remapped texture for MetaHuman UV layout
 */
export function projectTextureToMetaHuman(
  flameTexture: Uint8Array,
  flameTextureWidth: number,
  flameTextureHeight: number,
  flameUVs: Float32Array,
  metahumanUVs: Float32Array,
  mapping: FLAMEToMetaHumanMapping,
  outputWidth: number = 2048,
  outputHeight: number = 2048
): Uint8Array {
  const output = new Uint8Array(outputWidth * outputHeight * 4);

  // For each mapped vertex pair, sample FLAME texture at FLAME UV
  // and write to MetaHuman texture at MetaHuman UV
  for (const [flameIdx, metahumanIdx] of mapping.vertexMap) {
    if (flameIdx * 2 + 1 >= flameUVs.length) continue;
    if (metahumanIdx * 2 + 1 >= metahumanUVs.length) continue;

    // FLAME UV → pixel in source texture
    const srcU = flameUVs[flameIdx * 2];
    const srcV = 1.0 - flameUVs[flameIdx * 2 + 1]; // Flip V
    const srcX = Math.floor(srcU * (flameTextureWidth - 1));
    const srcY = Math.floor(srcV * (flameTextureHeight - 1));

    // MetaHuman UV → pixel in output texture
    const dstU = metahumanUVs[metahumanIdx * 2];
    const dstV = 1.0 - metahumanUVs[metahumanIdx * 2 + 1]; // Flip V
    const dstX = Math.floor(dstU * (outputWidth - 1));
    const dstY = Math.floor(dstV * (outputHeight - 1));

    // Sample source pixel
    const srcIdx = (srcY * flameTextureWidth + srcX) * 4;
    const dstIdx = (dstY * outputWidth + dstX) * 4;

    if (srcIdx >= 0 && srcIdx + 3 < flameTexture.length &&
        dstIdx >= 0 && dstIdx + 3 < output.length) {
      output[dstIdx] = flameTexture[srcIdx];
      output[dstIdx + 1] = flameTexture[srcIdx + 1];
      output[dstIdx + 2] = flameTexture[srcIdx + 2];
      output[dstIdx + 3] = 255; // Full alpha
    }
  }

  return output;
}
