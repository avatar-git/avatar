/**
 * FLAME-Rigged Gaussian Splatting Avatar
 *
 * Port of the binding mechanism from:
 *   vendor/GaussianAvatars/scene/flame_gaussian_model.py (FlameGaussianModel)
 *   vendor/GaussianAvatars/utils/graphics_utils.py (compute_face_orientation)
 *
 * Core concept (from GaussianAvatars CVPR 2024):
 *   Each 3D Gaussian is bound to exactly one FLAME triangle face.
 *   When FLAME animates (expressions, jaw, head rotation), the triangles
 *   move and the Gaussians follow automatically.
 *
 * Binding mechanism (from FlameGaussianModel):
 *   self.binding: (N_gaussians,) → face index each Gaussian is bound to
 *   Initialized as torch.arange(len(faces)) — one Gaussian per face
 *
 * Per-frame transform (from select_mesh_by_timestep):
 *   1. face_center = triangles.mean(dim=-2)  // centroid of each triangle
 *   2. face_orien_mat = compute_face_orientation(verts, faces)  // 3x3 rotation
 *   3. face_scaling = (edge_length_0 + projected_height) / 2
 *   4. xyz = face_orien_mat[binding] @ local_xyz + face_center[binding] * scale
 *   5. rotation = face_quat[binding] * local_quat  // quaternion product
 *   6. scaling = local_scaling * face_scaling[binding]
 *
 * For browser rendering: use Spark.js or gsplat.js to render the Gaussians
 * in a Three.js scene, updating positions each frame from FLAME params.
 */

import type { FLAMEMesh } from "@morphaze/flame";

export interface GaussianSplat {
  /** Local position relative to bound triangle (3 floats) */
  position: Float32Array;
  /** Local rotation as quaternion (4 floats) */
  rotation: Float32Array;
  /** Local scale (3 floats) */
  scale: Float32Array;
  /** Spherical harmonics coefficients for color (48 floats for degree 3) */
  sh: Float32Array;
  /** Opacity (1 float) */
  opacity: number;
  /** Index of the FLAME face this Gaussian is bound to */
  faceBinding: number;
}

export interface GaussianAvatarData {
  /** All Gaussian splats */
  splats: GaussianSplat[];
  /** Number of Gaussians per FLAME face (for adaptive density) */
  bindingCounter: Uint32Array;
}

/**
 * Compute per-face orientation matrix from FLAME mesh.
 *
 * Port of vendor/GaussianAvatars/utils/graphics_utils.py compute_face_orientation():
 *   edge0 = v1 - v0  (first edge of triangle)
 *   edge1 = v2 - v0  (second edge)
 *   normal = cross(edge0, edge1)  // face normal
 *   tangent = normalize(edge0)    // first axis
 *   bitangent = cross(normal, tangent)  // second axis
 *   R = [tangent | bitangent | normal]  // 3x3 rotation matrix
 */
export function computeFaceOrientations(
  vertices: Float32Array,
  faces: Uint16Array,
  numFaces: number
): {
  centers: Float32Array;    // (numFaces, 3) face centroids
  orientations: Float32Array; // (numFaces, 9) row-major 3x3 rotation matrices
  scalings: Float32Array;   // (numFaces,) face scale factors
} {
  const centers = new Float32Array(numFaces * 3);
  const orientations = new Float32Array(numFaces * 9);
  const scalings = new Float32Array(numFaces);

  for (let f = 0; f < numFaces; f++) {
    const i0 = faces[f * 3];
    const i1 = faces[f * 3 + 1];
    const i2 = faces[f * 3 + 2];

    // Vertex positions
    const v0x = vertices[i0 * 3], v0y = vertices[i0 * 3 + 1], v0z = vertices[i0 * 3 + 2];
    const v1x = vertices[i1 * 3], v1y = vertices[i1 * 3 + 1], v1z = vertices[i1 * 3 + 2];
    const v2x = vertices[i2 * 3], v2y = vertices[i2 * 3 + 1], v2z = vertices[i2 * 3 + 2];

    // Face center (centroid)
    centers[f * 3] = (v0x + v1x + v2x) / 3;
    centers[f * 3 + 1] = (v0y + v1y + v2y) / 3;
    centers[f * 3 + 2] = (v0z + v1z + v2z) / 3;

    // Edge vectors
    const e0x = v1x - v0x, e0y = v1y - v0y, e0z = v1z - v0z;
    const e1x = v2x - v0x, e1y = v2y - v0y, e1z = v2z - v0z;

    // Edge lengths for scale
    const len0 = Math.sqrt(e0x * e0x + e0y * e0y + e0z * e0z);

    // Normal = cross(e0, e1)
    let nx = e0y * e1z - e0z * e1y;
    let ny = e0z * e1x - e0x * e1z;
    let nz = e0x * e1y - e0y * e1x;
    const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (nLen > 1e-8) { nx /= nLen; ny /= nLen; nz /= nLen; }

    // Tangent = normalize(e0)
    let tx = e0x, ty = e0y, tz = e0z;
    if (len0 > 1e-8) { tx /= len0; ty /= len0; tz /= len0; }

    // Bitangent = cross(normal, tangent)
    const bx = ny * tz - nz * ty;
    const by = nz * tx - nx * tz;
    const bz = nx * ty - ny * tx;

    // Orientation matrix: [tangent | bitangent | normal] (column-major → row-major)
    orientations[f * 9 + 0] = tx; orientations[f * 9 + 1] = bx; orientations[f * 9 + 2] = nx;
    orientations[f * 9 + 3] = ty; orientations[f * 9 + 4] = by; orientations[f * 9 + 5] = ny;
    orientations[f * 9 + 6] = tz; orientations[f * 9 + 7] = bz; orientations[f * 9 + 8] = nz;

    // Scale = average of edge length and projected height
    // From GaussianAvatars: face_scaling = (s0 + s1) / 2
    // s0 = length(v1-v0), s1 = area * 2 / s0 (projected height)
    const area = nLen / 2;
    const height = len0 > 1e-8 ? (area * 2) / len0 : 0;
    scalings[f] = (len0 + height) / 2;
  }

  return { centers, orientations, scalings };
}

/**
 * Initialize one Gaussian per FLAME face (default initialization).
 *
 * From FlameGaussianModel.__init__:
 *   self.binding = torch.arange(len(self.flame_model.faces))
 *   Each Gaussian starts at face center with identity rotation and unit scale.
 */
export function initializeGaussiansFromFLAME(
  mesh: FLAMEMesh,
  numFaces: number
): GaussianAvatarData {
  const splats: GaussianSplat[] = [];

  for (let f = 0; f < numFaces; f++) {
    splats.push({
      position: new Float32Array([0, 0, 0]),  // local origin = face center
      rotation: new Float32Array([1, 0, 0, 0]),  // identity quaternion
      scale: new Float32Array([0.001, 0.001, 0.001]),  // small initial scale
      sh: new Float32Array(48),  // will be filled during training/optimization
      opacity: 0.5,
      faceBinding: f,
    });
  }

  const bindingCounter = new Uint32Array(numFaces);
  bindingCounter.fill(1);

  return { splats, bindingCounter };
}

/**
 * Update Gaussian world positions from FLAME mesh animation.
 *
 * From FlameGaussianModel.get_xyz:
 *   xyz = face_orien_mat[binding] @ _xyz + face_center[binding] * face_scaling[binding]
 *
 * This runs every frame when FLAME parameters change.
 */
export function updateGaussianPositions(
  splats: GaussianSplat[],
  centers: Float32Array,
  orientations: Float32Array,
  scalings: Float32Array
): Float32Array {
  const numSplats = splats.length;
  const worldPositions = new Float32Array(numSplats * 3);

  for (let i = 0; i < numSplats; i++) {
    const f = splats[i].faceBinding;
    const lx = splats[i].position[0];
    const ly = splats[i].position[1];
    const lz = splats[i].position[2];
    const s = scalings[f];

    // Rotate local position by face orientation
    const r = f * 9;
    const wx = orientations[r] * lx + orientations[r + 1] * ly + orientations[r + 2] * lz;
    const wy = orientations[r + 3] * lx + orientations[r + 4] * ly + orientations[r + 5] * lz;
    const wz = orientations[r + 6] * lx + orientations[r + 7] * ly + orientations[r + 8] * lz;

    // Translate to face center (scaled)
    worldPositions[i * 3] = wx * s + centers[f * 3];
    worldPositions[i * 3 + 1] = wy * s + centers[f * 3 + 1];
    worldPositions[i * 3 + 2] = wz * s + centers[f * 3 + 2];
  }

  return worldPositions;
}
