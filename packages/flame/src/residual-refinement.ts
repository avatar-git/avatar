/**
 * Residual Vertex Refinement — ISP-PRM Phase 5
 *
 * Provides constrained vertex-level corrections on top of
 * the FLAME parametric mesh. The residual DeltaV is gated by
 * semantic regions and regularized by differential geometry.
 *
 * V* = V_FLAME(beta, psi, theta) + DeltaV
 *
 * DeltaV is NOT a free deformation — it is constrained by:
 * - Laplacian regularization (preserve local shape detail)
 * - Bilateral symmetry (left/right face consistency)
 * - Curvature plausibility (prevent implausible surface bumps)
 * - Semantic region gating (max displacement per region)
 *
 * This is a scaffold implementation. The actual refinement delta will
 * come from future optimization passes or a neural refinement network.
 */

import {
  buildAdjacency,
  laplacianEnergy,
  symmetryEnergy,
  buildFLAMESymmetryMap,
} from "./geometry-regularizers";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export interface RefinementConfig {
  /** Global regularization strength (0 = no regularization, 1 = maximum) */
  regularizationStrength: number;
  /** Maximum allowed displacement per vertex (meters, overridden by region weights) */
  globalMaxDisplacement: number;
  /** Laplacian smoothness weight */
  laplacianWeight: number;
  /** Symmetry enforcement weight */
  symmetryWeight: number;
  /** Curvature plausibility weight */
  curvatureWeight: number;
}

export const DEFAULT_REFINEMENT_CONFIG: RefinementConfig = {
  regularizationStrength: 0.8,
  globalMaxDisplacement: 0.005,
  laplacianWeight: 1.0,
  symmetryWeight: 0.5,
  curvatureWeight: 0.3,
};

// ---------------------------------------------------------------------------
// Result
// ---------------------------------------------------------------------------

export interface RefinementResult {
  /** Final refined vertices = base + clamped DeltaV */
  vertices: Float32Array;
  /** The applied DeltaV (after constraints) */
  appliedDelta: Float32Array;
  /** Diagnostics */
  diagnostics: {
    /** Max displacement magnitude applied */
    maxDisplacement: number;
    /** Mean displacement magnitude */
    meanDisplacement: number;
    /** Number of vertices that were displacement-clamped */
    clampedVertexCount: number;
    /** Laplacian energy of refined mesh vs base */
    laplacianEnergy: number;
    /** Symmetry energy of refined mesh */
    symmetryEnergy: number;
  };
}

// ---------------------------------------------------------------------------
// Displacement clamping
// ---------------------------------------------------------------------------

/**
 * Clamp a vertex displacement field by per-vertex magnitude limits.
 * Each vertex's displacement vector is scaled down if its magnitude
 * exceeds the corresponding weight value.
 *
 * @param deltaV  Displacement vectors [dx0,dy0,dz0, dx1,dy1,dz1, ...],
 *                length = numVerts * 3.
 * @param maxPerVertex  Per-vertex maximum displacement magnitude,
 *                      length = numVerts.
 * @param numVerts  Number of vertices.
 * @returns Object with the clamped displacement buffer and a count of
 *          how many vertices were clamped.
 */
export function clampDisplacements(
  deltaV: Float32Array,
  maxPerVertex: Float32Array,
  numVerts: number,
): { clamped: Float32Array; clampedCount: number } {
  const clamped = new Float32Array(deltaV.length);
  let clampedCount = 0;

  for (let i = 0; i < numVerts; i++) {
    const ix = i * 3;
    const iy = ix + 1;
    const iz = ix + 2;

    const dx = deltaV[ix];
    const dy = deltaV[iy];
    const dz = deltaV[iz];
    const mag = Math.sqrt(dx * dx + dy * dy + dz * dz);

    const limit = maxPerVertex[i];

    if (mag > limit && mag > 1e-12) {
      // Scale down to the limit
      const scale = limit / mag;
      clamped[ix] = dx * scale;
      clamped[iy] = dy * scale;
      clamped[iz] = dz * scale;
      clampedCount++;
    } else {
      clamped[ix] = dx;
      clamped[iy] = dy;
      clamped[iz] = dz;
    }
  }

  return { clamped, clampedCount };
}

// ---------------------------------------------------------------------------
// Main refinement entry point
// ---------------------------------------------------------------------------

/**
 * Apply constrained residual refinement to FLAME base mesh.
 *
 * In the current scaffold implementation, DeltaV is initialized to zero
 * and optionally accepts a pre-computed delta from an external source
 * (e.g., future neural refinement network).
 *
 * The delta is clamped per-vertex by region weights and globally by
 * maxDisplacement, then evaluated against Laplacian/symmetry constraints.
 *
 * @param baseVertices  FLAME parametric mesh vertex positions,
 *                      length = numVerts * 3.
 * @param faces  Triangle index buffer, length = numFaces * 3.
 * @param numVerts  Number of vertices in the mesh.
 * @param deltaV  Optional external displacement field (numVerts * 3).
 *                If omitted, zero displacement is applied.
 * @param regionWeights  Optional per-vertex maximum displacement from
 *                       semantic region gating (length = numVerts).
 *                       If omitted, globalMaxDisplacement is used uniformly.
 * @param config  Optional partial configuration overrides.
 * @returns The refined mesh, applied delta, and diagnostics.
 */
export function applyRefinement(
  baseVertices: Float32Array,
  faces: Uint32Array,
  numVerts: number,
  deltaV?: Float32Array,
  regionWeights?: Float32Array,
  config?: Partial<RefinementConfig>,
): RefinementResult {
  const cfg: RefinementConfig = { ...DEFAULT_REFINEMENT_CONFIG, ...config };

  // ------------------------------------------------------------------
  // 1. No delta provided — return base vertices unchanged
  // ------------------------------------------------------------------
  if (!deltaV) {
    const zeroDelta = new Float32Array(numVerts * 3);
    return {
      vertices: new Float32Array(baseVertices),
      appliedDelta: zeroDelta,
      diagnostics: {
        maxDisplacement: 0,
        meanDisplacement: 0,
        clampedVertexCount: 0,
        laplacianEnergy: 0,
        symmetryEnergy: 0,
      },
    };
  }

  // ------------------------------------------------------------------
  // 2. Build per-vertex magnitude limits
  // ------------------------------------------------------------------
  const maxPerVertex = new Float32Array(numVerts);
  if (regionWeights) {
    // Use region weights, but never exceed globalMaxDisplacement
    for (let i = 0; i < numVerts; i++) {
      maxPerVertex[i] = Math.min(regionWeights[i], cfg.globalMaxDisplacement);
    }
  } else {
    maxPerVertex.fill(cfg.globalMaxDisplacement);
  }

  // ------------------------------------------------------------------
  // 3. Clamp displacements per-vertex
  // ------------------------------------------------------------------
  const { clamped, clampedCount } = clampDisplacements(
    deltaV,
    maxPerVertex,
    numVerts,
  );

  // ------------------------------------------------------------------
  // 4. Compute refined vertices: V* = V_base + clamped DeltaV
  // ------------------------------------------------------------------
  const refined = new Float32Array(numVerts * 3);
  for (let i = 0; i < numVerts * 3; i++) {
    refined[i] = baseVertices[i] + clamped[i];
  }

  // ------------------------------------------------------------------
  // 5. Compute displacement statistics
  // ------------------------------------------------------------------
  let maxDisp = 0;
  let sumDisp = 0;
  for (let i = 0; i < numVerts; i++) {
    const ix = i * 3;
    const dx = clamped[ix];
    const dy = clamped[ix + 1];
    const dz = clamped[ix + 2];
    const mag = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (mag > maxDisp) maxDisp = mag;
    sumDisp += mag;
  }
  const meanDisp = numVerts > 0 ? sumDisp / numVerts : 0;

  // ------------------------------------------------------------------
  // 6. Compute diagnostic energies
  // ------------------------------------------------------------------
  const adjacency = buildAdjacency(faces, numVerts);

  // Laplacian energy: how much local detail changed vs. base
  const lapEnergy = laplacianEnergy(refined, baseVertices, adjacency, numVerts);

  // Symmetry energy: bilateral consistency of the refined mesh
  const symMap = buildFLAMESymmetryMap(numVerts, refined);
  const symEnergy = symmetryEnergy(refined, symMap);

  return {
    vertices: refined,
    appliedDelta: clamped,
    diagnostics: {
      maxDisplacement: maxDisp,
      meanDisplacement: meanDisp,
      clampedVertexCount: clampedCount,
      laplacianEnergy: lapEnergy,
      symmetryEnergy: symEnergy,
    },
  };
}
