/**
 * Differential Geometry Regularizers — Phase 6 ISP-PRM
 *
 * Pure TypeScript utilities for mesh quality enforcement on FLAME topology.
 * Implements discrete differential geometry operators used as regularization
 * energies during avatar fitting and deformation.
 *
 * FLAME topology: 5,023 vertices, 9,976 faces (triangles).
 *
 * All vertex buffers use interleaved [x0,y0,z0, x1,y1,z1, ...] layout
 * matching the convention in flame-ops.ts and flame-model.ts.
 *
 * No external dependencies — pure Float32Array / Int32Array math.
 */

// ---------------------------------------------------------------------------
// 1. Mesh adjacency builder
// ---------------------------------------------------------------------------

/**
 * Build a vertex adjacency list from triangle faces.
 *
 * For each vertex i, adjacency[i] contains the sorted, deduplicated set of
 * vertex indices j such that (i,j) is an edge in at least one triangle.
 * This is the 1-ring neighborhood used by the discrete Laplacian.
 *
 * @param faces  Triangle index buffer — length must be a multiple of 3.
 *               Each consecutive triple (faces[k], faces[k+1], faces[k+2])
 *               defines one triangle.
 * @param numVerts  Total number of vertices in the mesh.
 * @returns An array of length numVerts where each element is an Int32Array
 *          of neighbor vertex indices.
 */
export function buildAdjacency(
  faces: Uint32Array,
  numVerts: number,
): Int32Array[] {
  // Use Sets during construction for O(1) dedup, then convert to Int32Array.
  const neighbors: Set<number>[] = new Array(numVerts);
  for (let i = 0; i < numVerts; i++) {
    neighbors[i] = new Set();
  }

  const numFaces = (faces.length / 3) | 0;
  for (let f = 0; f < numFaces; f++) {
    const off = f * 3;
    const a = faces[off];
    const b = faces[off + 1];
    const c = faces[off + 2];

    neighbors[a].add(b);
    neighbors[a].add(c);
    neighbors[b].add(a);
    neighbors[b].add(c);
    neighbors[c].add(a);
    neighbors[c].add(b);
  }

  const result: Int32Array[] = new Array(numVerts);
  for (let i = 0; i < numVerts; i++) {
    const arr = Array.from(neighbors[i]);
    arr.sort((x, y) => x - y);
    result[i] = new Int32Array(arr);
  }
  return result;
}

// ---------------------------------------------------------------------------
// 2. Uniform Laplacian operator
// ---------------------------------------------------------------------------

/**
 * Compute the discrete uniform (combinatorial) Laplacian of vertex positions.
 *
 * For each vertex v_i with 1-ring neighbors N(i):
 *
 *   L(v_i) = (1 / |N(i)|) * SUM_{j in N(i)} v_j  -  v_i
 *
 * This produces "delta coordinates" that encode local shape detail.
 * Zero delta means the vertex sits at the centroid of its neighbors.
 *
 * @param vertices  Vertex positions [x0,y0,z0, x1,y1,z1, ...], length = numVerts * 3.
 * @param adjacency  Per-vertex neighbor lists from {@link buildAdjacency}.
 * @param numVerts  Number of vertices.
 * @returns Delta coordinates as Float32Array of length numVerts * 3.
 */
export function computeLaplacian(
  vertices: Float32Array,
  adjacency: Int32Array[],
  numVerts: number,
): Float32Array {
  const delta = new Float32Array(numVerts * 3);

  for (let i = 0; i < numVerts; i++) {
    const nbrs = adjacency[i];
    const deg = nbrs.length;
    if (deg === 0) {
      // Isolated vertex: delta = 0
      continue;
    }

    const ix = i * 3;
    const iy = ix + 1;
    const iz = ix + 2;

    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (let k = 0; k < deg; k++) {
      const j = nbrs[k];
      sx += vertices[j * 3];
      sy += vertices[j * 3 + 1];
      sz += vertices[j * 3 + 2];
    }

    const invDeg = 1.0 / deg;
    delta[ix] = sx * invDeg - vertices[ix];
    delta[iy] = sy * invDeg - vertices[iy];
    delta[iz] = sz * invDeg - vertices[iz];
  }

  return delta;
}

// ---------------------------------------------------------------------------
// 3. Laplacian energy
// ---------------------------------------------------------------------------

/**
 * Laplacian smoothness energy comparing deformed to reference mesh.
 *
 *   E_lap = || L(V) - L(V_ref) ||^2
 *         = SUM_i || delta_i - delta_ref_i ||^2
 *
 * Minimizing this preserves the local shape detail of the reference mesh.
 *
 * @param vertices  Deformed vertex positions, length = numVerts * 3.
 * @param refVertices  Reference vertex positions, length = numVerts * 3.
 * @param adjacency  Per-vertex neighbor lists.
 * @param numVerts  Number of vertices.
 * @returns Scalar energy value (non-negative).
 */
export function laplacianEnergy(
  vertices: Float32Array,
  refVertices: Float32Array,
  adjacency: Int32Array[],
  numVerts: number,
): number {
  const deltaV = computeLaplacian(vertices, adjacency, numVerts);
  const deltaRef = computeLaplacian(refVertices, adjacency, numVerts);

  let energy = 0;
  const n = numVerts * 3;
  for (let i = 0; i < n; i++) {
    const d = deltaV[i] - deltaRef[i];
    energy += d * d;
  }
  return energy;
}

// ---------------------------------------------------------------------------
// 4. Symmetry regularizer
// ---------------------------------------------------------------------------

/**
 * A mapping between left/right symmetric vertex pairs, used by
 * {@link symmetryEnergy} to encourage bilateral face symmetry.
 */
export interface SymmetryMap {
  /** Array of [left_idx, right_idx] vertex pairs. */
  pairs: [number, number][];
  /** Per-pair weight, length = pairs.length. */
  weights: Float32Array;
}

/**
 * Build an approximate bilateral symmetry map for a FLAME mesh.
 *
 * For each vertex with positive X coordinate (right side), find the closest
 * vertex with a mirrored (negated) X coordinate on the left side.
 * Vertices near the midline (|x| < epsilon) are considered symmetric to
 * themselves and are excluded from the pair list.
 *
 * This is an approximation — the true FLAME symmetry map would come from
 * the topology definition. This function is useful as a fallback when the
 * topology file is unavailable.
 *
 * @param numVerts  Number of vertices (typically 5023 for FLAME).
 * @param vertices  Optional vertex positions to use for mirror matching.
 *                  If omitted, returns an empty map (no pairs).
 * @param tolerance  Maximum distance for a valid mirror match (default 0.005).
 * @returns A {@link SymmetryMap} with uniform weights of 1.0.
 */
export function buildFLAMESymmetryMap(
  numVerts: number,
  vertices?: Float32Array,
  tolerance: number = 0.005,
): SymmetryMap {
  if (!vertices) {
    return { pairs: [], weights: new Float32Array(0) };
  }

  const MIDLINE_EPS = 1e-4;

  // Collect indices of vertices with x > midline (right side)
  const rightIndices: number[] = [];
  const leftIndices: number[] = [];
  for (let i = 0; i < numVerts; i++) {
    const x = vertices[i * 3];
    if (x > MIDLINE_EPS) {
      rightIndices.push(i);
    } else if (x < -MIDLINE_EPS) {
      leftIndices.push(i);
    }
    // vertices on the midline are ignored (self-symmetric)
  }

  const pairs: [number, number][] = [];
  const tolSq = tolerance * tolerance;

  // For each right-side vertex, find closest left-side mirror vertex
  for (const ri of rightIndices) {
    const rx = vertices[ri * 3];
    const ry = vertices[ri * 3 + 1];
    const rz = vertices[ri * 3 + 2];

    // Mirror target: negate X
    const mx = -rx;

    let bestIdx = -1;
    let bestDistSq = Infinity;

    for (const li of leftIndices) {
      const dx = vertices[li * 3] - mx;
      const dy = vertices[li * 3 + 1] - ry;
      const dz = vertices[li * 3 + 2] - rz;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestIdx = li;
      }
    }

    if (bestIdx >= 0 && bestDistSq <= tolSq) {
      pairs.push([bestIdx, ri]); // [left_idx, right_idx]
    }
  }

  const weights = new Float32Array(pairs.length);
  weights.fill(1.0);

  return { pairs, weights };
}

/**
 * Bilateral symmetry energy.
 *
 * For each pair (left_i, right_i) with weight w_i:
 *
 *   E_sym = SUM_i  w_i * || v_{left_i} - S(v_{right_i}) ||^2
 *
 * where S reflects across the YZ plane: S(x,y,z) = (-x, y, z).
 *
 * @param vertices  Vertex positions [x0,y0,z0, ...], length = numVerts * 3.
 * @param symmetryMap  Symmetric vertex pairs and weights.
 * @returns Scalar energy value (non-negative).
 */
export function symmetryEnergy(
  vertices: Float32Array,
  symmetryMap: SymmetryMap,
): number {
  const { pairs, weights } = symmetryMap;
  let energy = 0;

  for (let k = 0; k < pairs.length; k++) {
    const [li, ri] = pairs[k];
    const w = weights[k];

    const lx = vertices[li * 3];
    const ly = vertices[li * 3 + 1];
    const lz = vertices[li * 3 + 2];

    // S(v_right) = (-rx, ry, rz)
    const srx = -vertices[ri * 3];
    const sry = vertices[ri * 3 + 1];
    const srz = vertices[ri * 3 + 2];

    const dx = lx - srx;
    const dy = ly - sry;
    const dz = lz - srz;

    energy += w * (dx * dx + dy * dy + dz * dz);
  }

  return energy;
}

// ---------------------------------------------------------------------------
// 5. Normal consistency
// ---------------------------------------------------------------------------

/**
 * Compute per-vertex normals from face geometry using area-weighted averaging.
 *
 * For each face, the (unnormalized) face normal is the cross product of two
 * edges. This is accumulated into each vertex of the face, then each vertex
 * normal is normalized to unit length. Area weighting is implicit: larger
 * triangles produce longer cross products and thus contribute more.
 *
 * @param vertices  Vertex positions, length = numVerts * 3.
 * @param faces  Triangle indices, length = numFaces * 3.
 * @param numVerts  Number of vertices.
 * @returns Per-vertex unit normals as Float32Array of length numVerts * 3.
 */
function computeVertexNormals(
  vertices: Float32Array,
  faces: Uint32Array,
  numVerts: number,
): Float32Array {
  const normals = new Float32Array(numVerts * 3);
  const numFaces = (faces.length / 3) | 0;

  for (let f = 0; f < numFaces; f++) {
    const off = f * 3;
    const ia = faces[off];
    const ib = faces[off + 1];
    const ic = faces[off + 2];

    // Edge vectors: e1 = B - A, e2 = C - A
    const ax = vertices[ia * 3], ay = vertices[ia * 3 + 1], az = vertices[ia * 3 + 2];
    const e1x = vertices[ib * 3] - ax;
    const e1y = vertices[ib * 3 + 1] - ay;
    const e1z = vertices[ib * 3 + 2] - az;
    const e2x = vertices[ic * 3] - ax;
    const e2y = vertices[ic * 3 + 1] - ay;
    const e2z = vertices[ic * 3 + 2] - az;

    // Face normal = e1 x e2 (area-weighted, unnormalized)
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;

    // Accumulate into each vertex of the triangle
    normals[ia * 3] += nx; normals[ia * 3 + 1] += ny; normals[ia * 3 + 2] += nz;
    normals[ib * 3] += nx; normals[ib * 3 + 1] += ny; normals[ib * 3 + 2] += nz;
    normals[ic * 3] += nx; normals[ic * 3 + 1] += ny; normals[ic * 3 + 2] += nz;
  }

  // Normalize each vertex normal to unit length
  for (let i = 0; i < numVerts; i++) {
    const ix = i * 3;
    const nx = normals[ix];
    const ny = normals[ix + 1];
    const nz = normals[ix + 2];
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (len > 1e-12) {
      const invLen = 1.0 / len;
      normals[ix] *= invLen;
      normals[ix + 1] *= invLen;
      normals[ix + 2] *= invLen;
    }
  }

  return normals;
}

/**
 * Normal consistency energy across neighboring vertices.
 *
 *   E_norm = SUM_{(i,j) in edges}  (1 - n_i . n_j)
 *
 * where n_i is the unit normal at vertex i. This energy is zero when all
 * neighboring normals are perfectly aligned and increases as the surface
 * becomes more creased or noisy.
 *
 * Note: each undirected edge is counted once (we iterate i < j to avoid
 * double-counting).
 *
 * @param vertices  Vertex positions, length = numVerts * 3.
 * @param faces  Triangle indices, length = numFaces * 3.
 * @param adjacency  Per-vertex neighbor lists.
 * @param numVerts  Number of vertices.
 * @returns Scalar energy value (non-negative).
 */
export function normalConsistencyEnergy(
  vertices: Float32Array,
  faces: Uint32Array,
  adjacency: Int32Array[],
  numVerts: number,
): number {
  const normals = computeVertexNormals(vertices, faces, numVerts);

  let energy = 0;

  for (let i = 0; i < numVerts; i++) {
    const nbrs = adjacency[i];
    const nix = normals[i * 3];
    const niy = normals[i * 3 + 1];
    const niz = normals[i * 3 + 2];

    for (let k = 0; k < nbrs.length; k++) {
      const j = nbrs[k];
      // Only count each edge once: process when i < j
      if (j <= i) continue;

      const dot =
        nix * normals[j * 3] +
        niy * normals[j * 3 + 1] +
        niz * normals[j * 3 + 2];

      energy += 1.0 - dot;
    }
  }

  return energy;
}

// ---------------------------------------------------------------------------
// 6. Mean curvature estimate
// ---------------------------------------------------------------------------

/**
 * Approximate discrete mean curvature per vertex using the Laplacian.
 *
 * For a surface in R^3, the mean curvature vector is related to the
 * Laplace-Beltrami operator:
 *
 *   Delta(v_i) = 2 * H_i * n_i
 *
 * Using the uniform Laplacian as an approximation:
 *
 *   H_i ~ || L(v_i) || / 2
 *
 * This is a first-order approximation that works well for reasonably
 * uniform meshes like FLAME.
 *
 * @param vertices  Vertex positions, length = numVerts * 3.
 * @param adjacency  Per-vertex neighbor lists.
 * @param numVerts  Number of vertices.
 * @returns Per-vertex curvature estimates as Float32Array of length numVerts.
 */
export function estimateMeanCurvature(
  vertices: Float32Array,
  adjacency: Int32Array[],
  numVerts: number,
): Float32Array {
  const delta = computeLaplacian(vertices, adjacency, numVerts);
  const curvature = new Float32Array(numVerts);

  for (let i = 0; i < numVerts; i++) {
    const ix = i * 3;
    const dx = delta[ix];
    const dy = delta[ix + 1];
    const dz = delta[ix + 2];
    curvature[i] = Math.sqrt(dx * dx + dy * dy + dz * dz) * 0.5;
  }

  return curvature;
}

// ---------------------------------------------------------------------------
// 7. Curvature plausibility energy
// ---------------------------------------------------------------------------

/**
 * Curvature plausibility energy with robust (pseudo-Huber) penalty.
 *
 *   E_curv = SUM_i  rho( H_i - H_ref_i,  delta )
 *
 * where H_i is the discrete mean curvature of the deformed mesh, H_ref_i
 * is the reference mesh curvature, and rho is the pseudo-Huber loss:
 *
 *   rho(x, delta) = delta^2 * ( sqrt(1 + (x/delta)^2) - 1 )
 *
 * The pseudo-Huber loss is quadratic near zero and linear for large
 * deviations, making the energy robust to curvature outliers (e.g., ears,
 * nostrils) while still penalizing systematic curvature drift.
 *
 * @param vertices  Deformed vertex positions, length = numVerts * 3.
 * @param refVertices  Reference vertex positions, length = numVerts * 3.
 * @param adjacency  Per-vertex neighbor lists.
 * @param numVerts  Number of vertices.
 * @param delta  Pseudo-Huber transition parameter (default 0.1).
 *               Controls where the loss transitions from quadratic to linear.
 * @returns Scalar energy value (non-negative).
 */
export function curvaturePlausibilityEnergy(
  vertices: Float32Array,
  refVertices: Float32Array,
  adjacency: Int32Array[],
  numVerts: number,
  delta: number = 0.1,
): number {
  const H = estimateMeanCurvature(vertices, adjacency, numVerts);
  const Href = estimateMeanCurvature(refVertices, adjacency, numVerts);

  let energy = 0;
  for (let i = 0; i < numVerts; i++) {
    energy += pseudoHuber(H[i] - Href[i], delta);
  }
  return energy;
}

// ---------------------------------------------------------------------------
// 8. Pseudo-Huber robust penalty
// ---------------------------------------------------------------------------

/**
 * Pseudo-Huber loss function (smooth approximation to the Huber loss).
 *
 *   rho(x, delta) = delta^2 * ( sqrt(1 + (x / delta)^2) - 1 )
 *
 * Properties:
 * - Behaves like 0.5 * x^2 for |x| << delta (quadratic regime)
 * - Behaves like delta * |x| - 0.5 * delta^2 for |x| >> delta (linear regime)
 * - Continuously differentiable everywhere (C^inf)
 * - Always non-negative
 *
 * @param x  Input value.
 * @param delta  Transition parameter (must be > 0). Controls the
 *               crossover from quadratic to linear behavior.
 * @returns Non-negative penalty value.
 */
export function pseudoHuber(x: number, delta: number): number {
  const ratio = x / delta;
  return delta * delta * (Math.sqrt(1.0 + ratio * ratio) - 1.0);
}
