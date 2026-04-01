/**
 * ISP-PRM Gauss-Newton Solver Scaffold
 *
 * Iterative energy minimization over the ISP-PRM composite energy:
 *
 *   E_total = lambda_shape * E_shape
 *           + lambda_expr  * E_expr
 *           + lambda_pose  * E_pose
 *           + lambda_sym   * E_sym
 *           + lambda_lap   * E_lap
 *           + lambda_curv  * E_curv
 *
 * Uses gradient descent with finite-difference gradient approximation.
 * (Full Gauss-Newton would require the Jacobian, which is deferred to a
 * future iteration when ONNX-based DECA provides analytical derivatives.)
 *
 * Energy terms:
 *   E_shape — data term: vertex distance to reference (from DECA prediction)
 *   E_expr  — expression regularizer: penalizes large expression coefficients
 *   E_pose  — pose regularizer: penalizes large pose deviations
 *   E_sym   — bilateral symmetry: uses geometry-regularizers.symmetryEnergy
 *   E_lap   — Laplacian smoothness: uses geometry-regularizers.laplacianEnergy
 *   E_curv  — curvature plausibility: uses geometry-regularizers.curvaturePlausibilityEnergy
 *
 * All energy functions from geometry-regularizers.ts are reused directly.
 */

import {
  buildAdjacency,
  laplacianEnergy,
  symmetryEnergy,
  curvaturePlausibilityEnergy,
  buildFLAMESymmetryMap,
  type SymmetryMap,
} from "./geometry-regularizers";

// ---------------------------------------------------------------------------
// 1. Configuration
// ---------------------------------------------------------------------------

export interface ISPPRMSolverConfig {
  /** Weight for shape data term (vertex-to-reference distance) */
  lambdaShape: number;
  /** Weight for expression coefficient regularization */
  lambdaExpr: number;
  /** Weight for pose parameter regularization */
  lambdaPose: number;
  /** Weight for bilateral symmetry energy */
  lambdaSym: number;
  /** Weight for Laplacian smoothness energy */
  lambdaLap: number;
  /** Weight for curvature plausibility energy */
  lambdaCurv: number;
  /** Maximum number of optimization iterations */
  maxIterations: number;
  /** Convergence threshold: stop if |E_{k} - E_{k-1}| / E_{k-1} < threshold */
  convergenceThreshold: number;
  /** Gradient descent step size */
  learningRate: number;
  /** Finite difference epsilon for gradient approximation */
  fdEpsilon: number;
}

export const DEFAULT_SOLVER_CONFIG: ISPPRMSolverConfig = {
  lambdaShape: 1.0,
  lambdaExpr: 1.0,
  lambdaPose: 0.5,
  lambdaSym: 0.3,
  lambdaLap: 0.5,
  lambdaCurv: 0.2,
  maxIterations: 10,
  convergenceThreshold: 1e-4,
  learningRate: 0.01,
  fdEpsilon: 1e-5,
};

// ---------------------------------------------------------------------------
// 2. Solver result
// ---------------------------------------------------------------------------

export interface SolverResult {
  /** Optimized shape (identity) PCA coefficients */
  optimizedShape: Float32Array;
  /** Optimized expression PCA coefficients */
  optimizedExpr: Float32Array;
  /** Number of iterations actually performed */
  iterations: number;
  /** Whether the solver converged within maxIterations */
  converged: boolean;
  /** Final total energy value */
  finalEnergy: number;
  /** Energy value at each iteration (length = iterations + 1, includes initial) */
  energyHistory: number[];
  /** Per-term energy breakdown at final iteration */
  energyBreakdown: EnergyBreakdown;
}

export interface EnergyBreakdown {
  shape: number;
  expr: number;
  pose: number;
  sym: number;
  lap: number;
  curv: number;
  total: number;
}

// ---------------------------------------------------------------------------
// 3. FLAME forward model interface (minimal, avoids circular deps)
// ---------------------------------------------------------------------------

/**
 * Minimal interface for the FLAME model data needed by the solver.
 * This avoids importing the full FLAMEModel class and prevents circular
 * dependencies. The caller provides a forward function and topology data.
 */
export interface FLAMEForwardFn {
  /**
   * Run the FLAME forward pass: shape + expression params -> vertex positions.
   *
   * @param shape  Shape PCA coefficients
   * @param expression  Expression PCA coefficients
   * @param pose  Pose parameters (6 floats: global_rot + jaw_rot)
   * @returns Vertex positions as Float32Array of length 5023 * 3
   */
  (shape: Float32Array, expression: Float32Array, pose: Float32Array): Float32Array;
}

export interface FLAMETopology {
  /** Face indices: (9976, 3) */
  faces: Uint32Array;
  /** Number of vertices (5023) */
  numVerts: number;
  /** Template vertex positions for symmetry map construction */
  templateVertices: Float32Array;
}

// ---------------------------------------------------------------------------
// 4. Energy evaluation
// ---------------------------------------------------------------------------

/**
 * Evaluate the composite ISP-PRM energy for given parameters.
 */
function evaluateEnergy(
  shape: Float32Array,
  expression: Float32Array,
  pose: Float32Array,
  forward: FLAMEForwardFn,
  refVertices: Float32Array,
  topology: FLAMETopology,
  adjacency: Int32Array[],
  symmetryMap: SymmetryMap,
  config: ISPPRMSolverConfig,
): EnergyBreakdown {
  const currentVertices = forward(shape, expression, pose);
  const numVerts = topology.numVerts;

  // E_shape: vertex-to-reference L2 distance
  let eShape = 0;
  for (let i = 0; i < numVerts * 3; i++) {
    const d = currentVertices[i] - refVertices[i];
    eShape += d * d;
  }
  eShape /= numVerts; // Normalize by vertex count

  // E_expr: L2 regularization on expression coefficients
  let eExpr = 0;
  for (let i = 0; i < expression.length; i++) {
    eExpr += expression[i] * expression[i];
  }
  eExpr /= expression.length;

  // E_pose: L2 regularization on pose parameters
  let ePose = 0;
  for (let i = 0; i < pose.length; i++) {
    ePose += pose[i] * pose[i];
  }
  ePose /= pose.length;

  // E_sym: bilateral symmetry
  const eSym = symmetryEnergy(currentVertices, symmetryMap);

  // E_lap: Laplacian smoothness against reference
  const eLap = laplacianEnergy(currentVertices, refVertices, adjacency, numVerts);

  // E_curv: curvature plausibility against reference
  const eCurv = curvaturePlausibilityEnergy(currentVertices, refVertices, adjacency, numVerts);

  const total =
    config.lambdaShape * eShape +
    config.lambdaExpr * eExpr +
    config.lambdaPose * ePose +
    config.lambdaSym * eSym +
    config.lambdaLap * eLap +
    config.lambdaCurv * eCurv;

  return {
    shape: eShape,
    expr: eExpr,
    pose: ePose,
    sym: eSym,
    lap: eLap,
    curv: eCurv,
    total,
  };
}

// ---------------------------------------------------------------------------
// 5. Finite-difference gradient
// ---------------------------------------------------------------------------

/**
 * Compute gradient of total energy with respect to parameter vector
 * using central finite differences.
 *
 * @param params  Current parameter values (will be mutated temporarily)
 * @param evalFn  Function that evaluates the scalar energy for a given parameter array
 * @param epsilon  Finite difference step size
 * @returns Gradient vector (same length as params)
 */
function finiteDifferenceGradient(
  params: Float32Array,
  evalFn: (p: Float32Array) => number,
  epsilon: number,
): Float32Array {
  const n = params.length;
  const grad = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const original = params[i];

    // Forward step
    params[i] = original + epsilon;
    const fPlus = evalFn(params);

    // Backward step
    params[i] = original - epsilon;
    const fMinus = evalFn(params);

    // Central difference
    grad[i] = (fPlus - fMinus) / (2 * epsilon);

    // Restore
    params[i] = original;
  }

  return grad;
}

// ---------------------------------------------------------------------------
// 6. Main solver
// ---------------------------------------------------------------------------

/**
 * Run ISP-PRM iterative energy minimization.
 *
 * Optimizes shape and expression parameters to minimize the composite energy
 * E_total, using gradient descent with finite-difference gradients.
 *
 * The pose parameters are held fixed during optimization (they come from
 * the DECA prediction and are considered reliable). Only shape and expression
 * coefficients are optimized.
 *
 * @param shape  Initial shape PCA coefficients (will not be mutated)
 * @param expression  Initial expression PCA coefficients (will not be mutated)
 * @param pose  Pose parameters (6 floats, held fixed)
 * @param forward  FLAME forward function: (shape, expr, pose) -> vertices
 * @param topology  FLAME mesh topology (faces, numVerts, template vertices)
 * @param refVertices  Reference (target) vertex positions from DECA
 * @param config  Solver configuration (partial — missing fields use defaults)
 * @returns Optimization result with converged parameters and energy history
 */
export function solveSingleStep(
  shape: Float32Array,
  expression: Float32Array,
  pose: Float32Array,
  forward: FLAMEForwardFn,
  topology: FLAMETopology,
  refVertices: Float32Array,
  config?: Partial<ISPPRMSolverConfig>,
): SolverResult {
  const cfg: ISPPRMSolverConfig = { ...DEFAULT_SOLVER_CONFIG, ...config };

  // Build topology structures (cached per solve call)
  const adjacency = buildAdjacency(topology.faces, topology.numVerts);
  const symmetryMap = buildFLAMESymmetryMap(topology.numVerts, topology.templateVertices);

  // Working copies of optimizable parameters
  const curShape = new Float32Array(shape);
  const curExpr = new Float32Array(expression);
  const fixedPose = new Float32Array(pose);

  // Concatenated parameter vector for gradient computation
  const paramLen = curShape.length + curExpr.length;

  // Helper: pack shape + expr into a single vector
  function packParams(): Float32Array {
    const packed = new Float32Array(paramLen);
    packed.set(curShape, 0);
    packed.set(curExpr, curShape.length);
    return packed;
  }

  // Helper: unpack single vector into shape + expr
  function unpackParams(packed: Float32Array): void {
    curShape.set(packed.subarray(0, curShape.length));
    curExpr.set(packed.subarray(curShape.length, paramLen));
  }

  // Helper: evaluate total energy for a packed parameter vector
  function evalPacked(packed: Float32Array): number {
    const s = packed.subarray(0, curShape.length);
    const e = packed.subarray(curShape.length, paramLen);
    const breakdown = evaluateEnergy(
      s, e, fixedPose, forward, refVertices,
      topology, adjacency, symmetryMap, cfg,
    );
    return breakdown.total;
  }

  // ── Optimization loop ──
  const energyHistory: number[] = [];

  // Initial energy
  let currentBreakdown = evaluateEnergy(
    curShape, curExpr, fixedPose, forward, refVertices,
    topology, adjacency, symmetryMap, cfg,
  );
  energyHistory.push(currentBreakdown.total);

  let converged = false;
  let iter = 0;

  for (iter = 0; iter < cfg.maxIterations; iter++) {
    const packed = packParams();

    // Compute gradient via finite differences
    const grad = finiteDifferenceGradient(packed, evalPacked, cfg.fdEpsilon);

    // Gradient descent step
    for (let i = 0; i < paramLen; i++) {
      packed[i] -= cfg.learningRate * grad[i];
    }

    unpackParams(packed);

    // Evaluate new energy
    currentBreakdown = evaluateEnergy(
      curShape, curExpr, fixedPose, forward, refVertices,
      topology, adjacency, symmetryMap, cfg,
    );
    energyHistory.push(currentBreakdown.total);

    // Convergence check: relative energy change
    const prevEnergy = energyHistory[energyHistory.length - 2];
    const currEnergy = currentBreakdown.total;

    if (prevEnergy > 0) {
      const relChange = Math.abs(currEnergy - prevEnergy) / prevEnergy;
      if (relChange < cfg.convergenceThreshold) {
        converged = true;
        iter++;
        break;
      }
    }

    // Also stop if energy is essentially zero
    if (currEnergy < 1e-12) {
      converged = true;
      iter++;
      break;
    }
  }

  return {
    optimizedShape: new Float32Array(curShape),
    optimizedExpr: new Float32Array(curExpr),
    iterations: iter,
    converged,
    finalEnergy: currentBreakdown.total,
    energyHistory,
    energyBreakdown: currentBreakdown,
  };
}
