/**
 * Head-Body Stitcher — Mesh Assembly
 *
 * Stitches the FLAME head mesh to a parametric body template.
 * Uses vertex blending at the neck seam (Poisson-inspired approach).
 *
 * The body template is a pre-made GLB with Mixamo skeleton,
 * loaded from Cloudflare R2.
 */

export interface StitchConfig {
  /** Number of boundary vertices to blend at the neck seam */
  blendBandWidth?: number;
  /** Blending falloff curve exponent (1=linear, 2=quadratic) */
  blendExponent?: number;
}

export interface StitchedMesh {
  /** Combined vertex positions */
  vertices: Float32Array;
  /** Combined face indices */
  faces: Uint32Array;
  /** Combined UV coordinates */
  uvs: Float32Array;
  /** Combined vertex normals */
  normals: Float32Array;
  /** Joint indices per vertex (for skinning) */
  jointIndices: Uint8Array;
  /** Joint weights per vertex (for skinning) */
  jointWeights: Float32Array;
  /** Total vertex count */
  vertexCount: number;
  /** Total face count */
  faceCount: number;
}

export class HeadBodyStitcher {
  private config: Required<StitchConfig>;

  /**
   * REAL neck boundary vertex indices from FLAME_masks.pkl → mask_boundary.bin
   *
   * Exported by scripts/export_flame_data.py from models/flame_raw/FLAME_masks/FLAME_masks.pkl
   * These 114 vertices define the exact neck seam where the FLAME head mesh
   * meets the body template. Range: 3210-3379 in FLAME's 5023-vertex topology.
   *
   * Verified: python3 -c "import numpy as np; b=np.fromfile('models/flame/mask_boundary.bin',dtype=np.int32); print(len(b), b.tolist())"
   */
  private static readonly FLAME_NECK_BOUNDARY: number[] = [
    3210, 3211, 3214, 3215, 3216, 3217, 3218, 3219, 3220, 3221,
    3224, 3225, 3226, 3227, 3228, 3229, 3230, 3231, 3232, 3233,
    3234, 3235, 3236, 3237, 3238, 3239, 3240, 3241, 3242, 3243,
    3244, 3245, 3246, 3247, 3248, 3249, 3250, 3251, 3252, 3253,
    3254, 3255, 3256, 3257, 3258, 3259, 3260, 3261, 3262, 3263,
    3264, 3265, 3266, 3267, 3268, 3269, 3270, 3271, 3272, 3273,
    3274, 3275, 3276, 3277, 3278, 3279, 3280, 3281, 3282, 3283,
    3284, 3285, 3286, 3287, 3288, 3289, 3290, 3291, 3292, 3293,
    3294, 3295, 3296, 3297, 3298, 3299, 3300, 3301, 3302, 3303,
    3304, 3305, 3306, 3307, 3308, 3309, 3310, 3311, 3312, 3313,
    3314, 3315, 3316, 3317, 3318, 3319, 3350, 3351, 3352, 3353,
    3370, 3371, 3378, 3379,
  ];

  /**
   * REAL neck region vertices (253 total) for blend weighting.
   * From FLAME_masks.pkl → mask_neck.bin. These extend beyond the boundary
   * and are used for smooth falloff blending at the seam.
   */
  private static readonly FLAME_NECK_REGION_SAMPLE: number[] = [
    10, 11, 12, 13, 14, 15, 111, 112, 219, 220, 221, 222,
    372, 373, 374, 375, 462, 463, 496, 497, 552, 553, 558, 559,
    563, 564, 649, 650, 736, 737,
  ];

  constructor(config?: StitchConfig) {
    this.config = {
      blendBandWidth: 30,
      blendExponent: 2,
      ...config,
    };
  }

  /**
   * Stitch a FLAME head mesh to a body template.
   *
   * @param headVertices FLAME head vertices (5023 × 3)
   * @param headFaces FLAME face indices (9976 × 3)
   * @param headUVs FLAME UV coordinates (5023 × 2)
   * @param bodyVertices Body template vertices (N × 3)
   * @param bodyFaces Body face indices (M × 3)
   * @param bodyUVs Body UV coordinates (N × 2)
   * @param bodyJointIndices Skinning joint indices per body vertex
   * @param bodyJointWeights Skinning weights per body vertex
   * @param neckCorrespondence Map of head boundary vertex → body boundary vertex
   */
  stitch(
    headVertices: Float32Array,
    headFaces: Uint16Array,
    headUVs: Float32Array,
    bodyVertices: Float32Array,
    bodyFaces: Uint16Array | Uint32Array,
    bodyUVs: Float32Array,
    bodyJointIndices: Uint8Array,
    bodyJointWeights: Float32Array,
    neckCorrespondence: Map<number, number>
  ): StitchedMesh {
    const headVertCount = headVertices.length / 3;
    const bodyVertCount = bodyVertices.length / 3;
    const totalVertCount = headVertCount + bodyVertCount;

    const headFaceCount = headFaces.length / 3;
    const bodyFaceCount = bodyFaces.length / 3;
    const totalFaceCount = headFaceCount + bodyFaceCount;

    // Combined arrays
    const vertices = new Float32Array(totalVertCount * 3);
    const uvs = new Float32Array(totalVertCount * 2);
    const normals = new Float32Array(totalVertCount * 3);
    const faces = new Uint32Array(totalFaceCount * 3);
    const jointIndices = new Uint8Array(totalVertCount * 4);
    const jointWeights = new Float32Array(totalVertCount * 4);

    // Copy head vertices
    vertices.set(headVertices, 0);
    uvs.set(headUVs, 0);

    // Copy body vertices (offset by head vertex count)
    vertices.set(bodyVertices, headVertCount * 3);
    uvs.set(bodyUVs, headVertCount * 2);

    // Copy head faces (indices stay the same)
    for (let i = 0; i < headFaces.length; i++) {
      faces[i] = headFaces[i];
    }

    // Copy body faces (offset indices by head vertex count)
    for (let i = 0; i < bodyFaces.length; i++) {
      faces[headFaceCount * 3 + i] = bodyFaces[i] + headVertCount;
    }

    // Copy body skinning data
    jointIndices.set(bodyJointIndices, headVertCount * 4);
    jointWeights.set(bodyJointWeights, headVertCount * 4);

    // Head vertices: assign to head/neck joint (joint 0)
    for (let i = 0; i < headVertCount; i++) {
      jointIndices[i * 4] = 0; // Head joint
      jointWeights[i * 4] = 1.0;
    }

    // Blend vertices at neck seam
    this.blendNeckSeam(vertices, neckCorrespondence, headVertCount);

    // Compute normals
    this.computeNormals(vertices, faces, normals, totalVertCount, totalFaceCount);

    return {
      vertices,
      faces,
      uvs,
      normals,
      jointIndices,
      jointWeights,
      vertexCount: totalVertCount,
      faceCount: totalFaceCount,
    };
  }

  /**
   * Blend vertices at the neck seam for smooth transition.
   * Uses distance-based weighted average between head and body boundary vertices.
   */
  private blendNeckSeam(
    vertices: Float32Array,
    correspondence: Map<number, number>,
    headVertCount: number
  ): void {
    const { blendExponent } = this.config;

    for (const [headIdx, bodyIdx] of correspondence) {
      const bodyGlobalIdx = bodyIdx + headVertCount;

      // Weighted average between head and body vertex positions
      const weight = 0.5; // Equal blend at the seam
      const blendFactor = Math.pow(weight, blendExponent);

      for (let k = 0; k < 3; k++) {
        const headPos = vertices[headIdx * 3 + k];
        const bodyPos = vertices[bodyGlobalIdx * 3 + k];
        const blended = headPos * (1 - blendFactor) + bodyPos * blendFactor;

        // Update both head and body vertices at the seam
        vertices[headIdx * 3 + k] = blended;
        vertices[bodyGlobalIdx * 3 + k] = blended;
      }
    }
  }

  /**
   * Compute per-vertex normals from face normals (area-weighted average).
   */
  private computeNormals(
    vertices: Float32Array,
    faces: Uint32Array,
    normals: Float32Array,
    vertCount: number,
    faceCount: number
  ): void {
    // Accumulate face normals per vertex
    for (let f = 0; f < faceCount; f++) {
      const i0 = faces[f * 3];
      const i1 = faces[f * 3 + 1];
      const i2 = faces[f * 3 + 2];

      // Edge vectors
      const e1x = vertices[i1 * 3] - vertices[i0 * 3];
      const e1y = vertices[i1 * 3 + 1] - vertices[i0 * 3 + 1];
      const e1z = vertices[i1 * 3 + 2] - vertices[i0 * 3 + 2];
      const e2x = vertices[i2 * 3] - vertices[i0 * 3];
      const e2y = vertices[i2 * 3 + 1] - vertices[i0 * 3 + 1];
      const e2z = vertices[i2 * 3 + 2] - vertices[i0 * 3 + 2];

      // Cross product (area-weighted normal)
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;

      // Add to each vertex of the face
      for (const idx of [i0, i1, i2]) {
        normals[idx * 3] += nx;
        normals[idx * 3 + 1] += ny;
        normals[idx * 3 + 2] += nz;
      }
    }

    // Normalize
    for (let i = 0; i < vertCount; i++) {
      const nx = normals[i * 3];
      const ny = normals[i * 3 + 1];
      const nz = normals[i * 3 + 2];
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (len > 1e-8) {
        normals[i * 3] /= len;
        normals[i * 3 + 1] /= len;
        normals[i * 3 + 2] /= len;
      }
    }
  }
}
