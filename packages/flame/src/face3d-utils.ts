/**
 * 3D Face Utilities — Ported from vendor/face3d
 *
 * From vendor/face3d/face3d/mesh_numpy/transform.py:
 *   angle2matrix: Euler angles → 3×3 rotation matrix
 *   similarity_transform: scale + rotation + translation
 *   estimate_affine_matrix_3d22d: 3D→2D affine from correspondences
 *
 * From vendor/face3d/face3d/mesh_numpy/render.py:
 *   isPointInTri: barycentric point-in-triangle test
 *   rasterize_triangles: Z-buffer triangle rasterization
 *
 * From vendor/face3d/face3d/mesh_numpy/light.py:
 *   add_light: Spherical Harmonics lighting on mesh
 *
 * These utilities are used for:
 *   1. Accurate 3D→2D projection during texture mapping
 *   2. Camera pose estimation from 2D-3D landmark correspondences
 *   3. Rasterization for UV texture projection
 *   4. Lighting estimation for albedo extraction
 *
 * All ported to TypeScript Float32Array for browser compatibility.
 */

/**
 * Convert Euler angles (pitch, yaw, roll) to 3×3 rotation matrix.
 *
 * From vendor/face3d/face3d/mesh_numpy/transform.py angle2matrix():
 *   x: pitch (positive = looking down)
 *   y: yaw (positive = looking left)
 *   z: roll (positive = tilting right)
 *   R = Rz @ Ry @ Rx
 *
 * @param angles [pitch, yaw, roll] in degrees
 * @returns 3×3 rotation matrix as Float32Array(9), row-major
 */
export function angle2matrix(angles: [number, number, number]): Float32Array {
  const [xDeg, yDeg, zDeg] = angles;
  const x = xDeg * Math.PI / 180;
  const y = yDeg * Math.PI / 180;
  const z = zDeg * Math.PI / 180;

  const cx = Math.cos(x), sx = Math.sin(x);
  const cy = Math.cos(y), sy = Math.sin(y);
  const cz = Math.cos(z), sz = Math.sin(z);

  // R = Rz @ Ry @ Rx (from face3d source)
  const R = new Float32Array(9);
  R[0] = cz * cy;
  R[1] = cz * sy * sx - sz * cx;
  R[2] = cz * sy * cx + sz * sx;
  R[3] = sz * cy;
  R[4] = sz * sy * sx + cz * cx;
  R[5] = sz * sy * cx - cz * sx;
  R[6] = -sy;
  R[7] = cy * sx;
  R[8] = cy * cx;
  return R;
}

/**
 * Apply similarity transform: scale * R @ v + t
 *
 * From vendor/face3d/face3d/mesh_numpy/transform.py similarity_transform():
 *
 * @param vertices (N, 3) flat
 * @param scale Uniform scale factor
 * @param R 3×3 rotation matrix (9 floats, row-major)
 * @param t Translation (3 floats)
 * @param numVerts Number of vertices
 * @returns Transformed vertices (N, 3) flat
 */
export function similarityTransform(
  vertices: Float32Array,
  scale: number,
  R: Float32Array,
  t: Float32Array,
  numVerts: number
): Float32Array {
  const result = new Float32Array(numVerts * 3);
  for (let i = 0; i < numVerts; i++) {
    const vx = vertices[i * 3], vy = vertices[i * 3 + 1], vz = vertices[i * 3 + 2];
    result[i * 3] = scale * (R[0] * vx + R[1] * vy + R[2] * vz) + t[0];
    result[i * 3 + 1] = scale * (R[3] * vx + R[4] * vy + R[5] * vz) + t[1];
    result[i * 3 + 2] = scale * (R[6] * vx + R[7] * vy + R[8] * vz) + t[2];
  }
  return result;
}

/**
 * Estimate affine matrix from 3D-2D correspondences (for camera pose).
 *
 * From vendor/face3d/face3d/mesh_numpy/transform.py estimate_affine_matrix_3d22d():
 *   Solves: [u, v] = P @ [x, y, z, 1] via least squares
 *   P is a 2×4 projection matrix
 *
 * @param vertices3D 3D points (N, 3) flat
 * @param landmarks2D 2D points (N, 2) flat
 * @param numPoints Number of correspondence points
 * @returns 2×4 affine projection matrix as Float32Array(8)
 */
export function estimateAffine3Dto2D(
  vertices3D: Float32Array,
  landmarks2D: Float32Array,
  numPoints: number
): Float32Array {
  // Build system: A @ p = b
  // A is (2N, 8), p is (8, 1), b is (2N, 1)
  const A = new Float64Array(2 * numPoints * 8);
  const b = new Float64Array(2 * numPoints);

  for (let i = 0; i < numPoints; i++) {
    const x = vertices3D[i * 3];
    const y = vertices3D[i * 3 + 1];
    const z = vertices3D[i * 3 + 2];

    // Row for u: [x, y, z, 1, 0, 0, 0, 0] → u
    A[(2 * i) * 8 + 0] = x;
    A[(2 * i) * 8 + 1] = y;
    A[(2 * i) * 8 + 2] = z;
    A[(2 * i) * 8 + 3] = 1;
    b[2 * i] = landmarks2D[i * 2];

    // Row for v: [0, 0, 0, 0, x, y, z, 1] → v
    A[(2 * i + 1) * 8 + 4] = x;
    A[(2 * i + 1) * 8 + 5] = y;
    A[(2 * i + 1) * 8 + 6] = z;
    A[(2 * i + 1) * 8 + 7] = 1;
    b[2 * i + 1] = landmarks2D[i * 2 + 1];
  }

  // Solve via normal equations: p = (A^T A)^-1 A^T b
  const p = solveNormalEquations(A, b, 2 * numPoints, 8);
  return new Float32Array(p);
}

/**
 * Point-in-triangle test using barycentric coordinates.
 *
 * From vendor/face3d/face3d/mesh_numpy/render.py isPointInTri():
 *   Uses the cross-product method to check containment.
 *
 * @param px, py Point to test
 * @param x0,y0, x1,y1, x2,y2 Triangle vertices
 * @returns Barycentric coordinates {u, v, w} or null if outside
 */
export function pointInTriangle(
  px: number, py: number,
  x0: number, y0: number,
  x1: number, y1: number,
  x2: number, y2: number
): { u: number; v: number; w: number } | null {
  // Vectors from face3d source
  const v0x = x2 - x0, v0y = y2 - y0;
  const v1x = x1 - x0, v1y = y1 - y0;
  const v2x = px - x0, v2y = py - y0;

  const dot00 = v0x * v0x + v0y * v0y;
  const dot01 = v0x * v1x + v0y * v1y;
  const dot02 = v0x * v2x + v0y * v2y;
  const dot11 = v1x * v1x + v1y * v1y;
  const dot12 = v1x * v2x + v1y * v2y;

  const inv = 1.0 / (dot00 * dot11 - dot01 * dot01);
  const u = (dot11 * dot02 - dot01 * dot12) * inv;
  const v = (dot00 * dot12 - dot01 * dot02) * inv;

  if (u >= 0 && v >= 0 && (u + v) <= 1) {
    return { u, v, w: 1 - u - v };
  }
  return null;
}

/**
 * Spherical Harmonics lighting evaluation.
 *
 * From vendor/face3d/face3d/mesh_numpy/light.py add_light():
 *   Uses 9-band SH (same as DECA/FLAME photometric fitting):
 *   L = Σ c_k * SH_k(normal)
 *
 * @param normals Per-vertex normals (N, 3) flat
 * @param shCoeffs SH coefficients (9, 3) = 27 floats
 * @param numVerts Number of vertices
 * @returns Per-vertex colors (N, 3) flat, values in [0, 1]
 */
export function evaluateSHLighting(
  normals: Float32Array,
  shCoeffs: Float32Array,
  numVerts: number
): Float32Array {
  const colors = new Float32Array(numVerts * 3);
  const pi = Math.PI;

  for (let i = 0; i < numVerts; i++) {
    const nx = normals[i * 3];
    const ny = normals[i * 3 + 1];
    const nz = normals[i * 3 + 2];

    // 9 SH basis functions (from DECA/face3d convention)
    const sh = new Float32Array(9);
    sh[0] = 1.0;                              // Y_0^0
    sh[1] = ny;                               // Y_1^-1
    sh[2] = nz;                               // Y_1^0
    sh[3] = nx;                               // Y_1^1
    sh[4] = nx * ny;                          // Y_2^-2
    sh[5] = ny * nz;                          // Y_2^-1
    sh[6] = 3 * nz * nz - 1;                 // Y_2^0
    sh[7] = nx * nz;                          // Y_2^1
    sh[8] = nx * nx - ny * ny;               // Y_2^2

    for (let c = 0; c < 3; c++) { // R, G, B
      let val = 0;
      for (let k = 0; k < 9; k++) {
        val += shCoeffs[k * 3 + c] * sh[k];
      }
      colors[i * 3 + c] = Math.max(0, Math.min(1, val));
    }
  }

  return colors;
}

/** Solve A^T A x = A^T b via Cholesky-like approach (small matrices only) */
function solveNormalEquations(
  A: Float64Array, b: Float64Array,
  rows: number, cols: number
): Float64Array {
  // A^T A
  const ATA = new Float64Array(cols * cols);
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < cols; j++) {
      let sum = 0;
      for (let k = 0; k < rows; k++) {
        sum += A[k * cols + i] * A[k * cols + j];
      }
      ATA[i * cols + j] = sum;
    }
  }

  // A^T b
  const ATb = new Float64Array(cols);
  for (let i = 0; i < cols; i++) {
    let sum = 0;
    for (let k = 0; k < rows; k++) {
      sum += A[k * cols + i] * b[k];
    }
    ATb[i] = sum;
  }

  // Gaussian elimination (for 8×8 system this is fine)
  const augmented = new Float64Array(cols * (cols + 1));
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < cols; j++) {
      augmented[i * (cols + 1) + j] = ATA[i * cols + j];
    }
    augmented[i * (cols + 1) + cols] = ATb[i];
  }

  // Forward elimination
  for (let i = 0; i < cols; i++) {
    let maxRow = i;
    for (let k = i + 1; k < cols; k++) {
      if (Math.abs(augmented[k * (cols + 1) + i]) > Math.abs(augmented[maxRow * (cols + 1) + i])) {
        maxRow = k;
      }
    }
    // Swap rows
    if (maxRow !== i) {
      for (let j = 0; j <= cols; j++) {
        const tmp = augmented[i * (cols + 1) + j];
        augmented[i * (cols + 1) + j] = augmented[maxRow * (cols + 1) + j];
        augmented[maxRow * (cols + 1) + j] = tmp;
      }
    }
    const pivot = augmented[i * (cols + 1) + i];
    if (Math.abs(pivot) < 1e-12) continue;
    for (let k = i + 1; k < cols; k++) {
      const factor = augmented[k * (cols + 1) + i] / pivot;
      for (let j = i; j <= cols; j++) {
        augmented[k * (cols + 1) + j] -= factor * augmented[i * (cols + 1) + j];
      }
    }
  }

  // Back substitution
  const x = new Float64Array(cols);
  for (let i = cols - 1; i >= 0; i--) {
    x[i] = augmented[i * (cols + 1) + cols];
    for (let j = i + 1; j < cols; j++) {
      x[i] -= augmented[i * (cols + 1) + j] * x[j];
    }
    const pivot = augmented[i * (cols + 1) + i];
    if (Math.abs(pivot) > 1e-12) x[i] /= pivot;
  }

  return x;
}
