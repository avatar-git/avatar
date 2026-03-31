/**
 * MetaHuman Template Deformer
 *
 * Deforms a MetaHuman template head mesh to match user's FLAME shape parameters.
 * Preserves all 669 blendshapes and 713 joints (topology unchanged).
 *
 * Algorithm:
 *   1. User's FLAME shape params (100 floats) describe their face identity
 *   2. The mapping.shapeDisplacementMatrix maps FLAME params → MetaHuman vertex deltas
 *   3. We add these deltas to the MetaHuman template vertices
 *   4. Result: MetaHuman mesh shaped like the user's face
 *
 * Why this works:
 *   - FLAME's 100 shape PCA components capture human face identity variation
 *   - The mapping matrix was pre-computed offline (scripts/flame_to_metahuman_mapper.py)
 *   - Adding vertex deltas doesn't change mesh topology → blendshapes still work
 */

import type { FLAMEToMetaHumanMapping } from "./template-loader";

export interface DeformResult {
  /** Deformed vertex positions (numVerts × 3) */
  vertices: Float32Array;
  /** Whether deformation was successful */
  success: boolean;
  /** RMS vertex displacement (for quality assessment) */
  rmsDisplacement: number;
}

/**
 * Deform MetaHuman template vertices to match FLAME shape params.
 *
 * @param templateVertices Original MetaHuman vertex positions (V × 3, flat)
 * @param flameShapeParams User's FLAME shape params (100 floats)
 * @param mapping Pre-computed FLAME→MetaHuman mapping
 * @returns Deformed vertices with same topology
 */
export function deformMetaHumanTemplate(
  templateVertices: Float32Array,
  flameShapeParams: Float32Array,
  mapping: FLAMEToMetaHumanMapping,
): DeformResult {
  const numVerts = templateVertices.length / 3;
  const numShapeParams = Math.min(flameShapeParams.length, 100);
  const result = new Float32Array(templateVertices);

  let sumDisplacementSq = 0;
  let verticesDeformed = 0;

  // Apply shape displacements: vertex_delta = Σ shape_param_i × displacement_vector_i
  // The shapeDisplacementMatrix is (100 × numMHVerts × 3) — each shape param
  // has a per-vertex displacement vector for the MetaHuman mesh
  const displacementsPerParam = numVerts * 3;

  for (let p = 0; p < numShapeParams; p++) {
    const weight = flameShapeParams[p];
    if (Math.abs(weight) < 1e-6) continue; // Skip near-zero params

    const paramOffset = p * displacementsPerParam;

    for (let v = 0; v < numVerts * 3; v++) {
      const delta = weight * mapping.shapeDisplacementMatrix[paramOffset + v];
      result[v] += delta;
    }
  }

  // Compute RMS displacement for quality assessment
  for (let v = 0; v < numVerts; v++) {
    const dx = result[v * 3] - templateVertices[v * 3];
    const dy = result[v * 3 + 1] - templateVertices[v * 3 + 1];
    const dz = result[v * 3 + 2] - templateVertices[v * 3 + 2];
    const dispSq = dx * dx + dy * dy + dz * dz;
    if (dispSq > 1e-10) {
      sumDisplacementSq += dispSq;
      verticesDeformed++;
    }
  }

  const rmsDisplacement = verticesDeformed > 0
    ? Math.sqrt(sumDisplacementSq / verticesDeformed)
    : 0;

  return { vertices: result, success: true, rmsDisplacement };
}

/**
 * Project user's face texture onto MetaHuman UV layout.
 *
 * The MetaHuman UV layout is different from FLAME's UV layout.
 * The mapping.vertexMap tells us which FLAME vertex corresponds to which
 * MetaHuman vertex → we transfer texture coordinates accordingly.
 */
export function projectTextureToMetaHuman(
  flameTexture: Uint8Array, // FLAME UV texture (width × height × 4 RGBA)
  flameWidth: number,
  flameHeight: number,
  metahumanUVs: Float32Array, // MetaHuman UV coordinates (V × 2)
  flameUVs: Float32Array, // FLAME UV coordinates (5023 × 2)
  vertexMap: Int32Array, // FLAME vertex → MetaHuman vertex
  outputWidth: number,
  outputHeight: number,
): Uint8Array {
  const output = new Uint8Array(outputWidth * outputHeight * 4);

  // For each MetaHuman vertex, find the corresponding FLAME vertex
  // and sample the FLAME texture at that UV position
  for (let mhVert = 0; mhVert < metahumanUVs.length / 2; mhVert++) {
    const flameVert = vertexMap[mhVert];
    if (flameVert < 0 || flameVert >= 5023) continue;

    // FLAME UV position
    const fu = flameUVs[flameVert * 2];
    const fv = flameUVs[flameVert * 2 + 1];

    // Sample from FLAME texture
    const sx = Math.floor(fu * flameWidth) % flameWidth;
    const sy = Math.floor((1 - fv) * flameHeight) % flameHeight;
    const srcIdx = (sy * flameWidth + sx) * 4;

    // MetaHuman UV position
    const mu = metahumanUVs[mhVert * 2];
    const mv = metahumanUVs[mhVert * 2 + 1];

    // Write to MetaHuman texture
    const dx = Math.floor(mu * outputWidth) % outputWidth;
    const dy = Math.floor((1 - mv) * outputHeight) % outputHeight;
    const dstIdx = (dy * outputWidth + dx) * 4;

    output[dstIdx] = flameTexture[srcIdx];
    output[dstIdx + 1] = flameTexture[srcIdx + 1];
    output[dstIdx + 2] = flameTexture[srcIdx + 2];
    output[dstIdx + 3] = 255;
  }

  return output;
}
