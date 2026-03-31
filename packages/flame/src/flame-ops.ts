/**
 * FLAME Mathematical Operations — Pure TypeScript
 *
 * Ported from REAL vendor source code:
 *   vendor/FLAME_PyTorch/flame_pytorch/flame.py — FLAME.forward()
 *   vendor/DECA/decalib/models/lbs.py — lbs(), blend_shapes(), batch_rodrigues(),
 *     vertices2joints(), vertices2landmarks(), batch_rigid_transform()
 *   vendor/DECA/decalib/models/FLAME.py — FLAME class, FLAMETex class
 *
 * Key constants from the real code:
 *   - 5,023 vertices, 9,976 faces (FLAME topology)
 *   - 300 shape params, 100 expression params, 6 pose params
 *   - 5 joints: root(0), neck(1), jaw(2), L_eye(3), R_eye(4)
 *   - parents: [-1, 0, 1, 1, 1] (kintree_table[0])
 *
 * No dependencies — pure Float32Array operations for WebGPU compatibility.
 */

/**
 * Rodrigues rotation formula: axis-angle → 3×3 rotation matrix
 *
 * Given axis-angle vector r = θ·k (where k is unit axis, θ is angle):
 *   R = I + sin(θ)·[k]× + (1 - cos(θ))·[k]×²
 *
 * @param axisAngle Float32Array of length 3 (axis-angle representation)
 * @returns Float32Array of length 9 (row-major 3×3 rotation matrix)
 */
export function rodrigues(axisAngle: Float32Array): Float32Array {
  const result = new Float32Array(9);
  const angle = Math.sqrt(
    axisAngle[0] * axisAngle[0] +
    axisAngle[1] * axisAngle[1] +
    axisAngle[2] * axisAngle[2]
  );

  if (angle < 1e-8) {
    // Identity matrix for zero rotation
    result[0] = 1; result[4] = 1; result[8] = 1;
    return result;
  }

  // Normalized axis
  const kx = axisAngle[0] / angle;
  const ky = axisAngle[1] / angle;
  const kz = axisAngle[2] / angle;

  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;

  // R = I·cos(θ) + (1-cos(θ))·k·kᵀ + sin(θ)·[k]×
  result[0] = t * kx * kx + c;
  result[1] = t * kx * ky - s * kz;
  result[2] = t * kx * kz + s * ky;
  result[3] = t * ky * kx + s * kz;
  result[4] = t * ky * ky + c;
  result[5] = t * ky * kz - s * kx;
  result[6] = t * kz * kx - s * ky;
  result[7] = t * kz * ky + s * kx;
  result[8] = t * kz * kz + c;

  return result;
}

/**
 * Linear Blend Skinning (LBS)
 *
 * v_final = Σⱼ wⱼ · Tⱼ · v
 * where Tⱼ = Mⱼ · (Mⱼ⁰)⁻¹ is the relative transform for joint j
 *
 * @param vertices Rest-pose vertices (numVerts * 3)
 * @param joints Joint positions (numJoints * 3)
 * @param rotMats Joint rotation matrices (numJoints * 9)
 * @param weights Skinning weights (numVerts * numJoints)
 * @param parents Kinematic tree parent indices (numJoints)
 * @param numVerts Number of vertices
 * @param numJoints Number of joints
 * @returns Posed vertex positions (numVerts * 3)
 */
export function lbs(
  vertices: Float32Array,
  joints: Float32Array,
  rotMats: Float32Array,
  weights: Float32Array,
  parents: Int32Array,
  numVerts: number,
  numJoints: number
): Float32Array {
  // Build 4×4 local transforms per joint
  const localTransforms = new Float32Array(numJoints * 16);
  for (let j = 0; j < numJoints; j++) {
    const off = j * 16;
    const rOff = j * 9;
    const jOff = j * 3;

    // Copy rotation (3×3 → top-left of 4×4)
    localTransforms[off + 0] = rotMats[rOff + 0];
    localTransforms[off + 1] = rotMats[rOff + 1];
    localTransforms[off + 2] = rotMats[rOff + 2];
    localTransforms[off + 4] = rotMats[rOff + 3];
    localTransforms[off + 5] = rotMats[rOff + 4];
    localTransforms[off + 6] = rotMats[rOff + 5];
    localTransforms[off + 8] = rotMats[rOff + 6];
    localTransforms[off + 9] = rotMats[rOff + 7];
    localTransforms[off + 10] = rotMats[rOff + 8];

    // Translation = joint position
    localTransforms[off + 3] = joints[jOff + 0];
    localTransforms[off + 7] = joints[jOff + 1];
    localTransforms[off + 11] = joints[jOff + 2];

    // Bottom row
    localTransforms[off + 15] = 1;
  }

  // Build global transforms via forward kinematics
  const globalTransforms = new Float32Array(numJoints * 16);

  for (let j = 0; j < numJoints; j++) {
    const parentIdx = parents[j];
    if (parentIdx < 0) {
      // Root joint — global = local
      globalTransforms.set(
        localTransforms.slice(j * 16, j * 16 + 16),
        j * 16
      );
    } else {
      // Child joint — global = parent_global × local
      mat4Multiply(
        globalTransforms, parentIdx * 16,
        localTransforms, j * 16,
        globalTransforms, j * 16
      );
    }
  }

  // Compute relative transforms (remove rest-pose joint position)
  for (let j = 0; j < numJoints; j++) {
    const off = j * 16;
    const jOff = j * 3;
    // T_rel = T_global - T_global × rest_joint_pos
    globalTransforms[off + 3] -= (
      globalTransforms[off + 0] * joints[jOff] +
      globalTransforms[off + 1] * joints[jOff + 1] +
      globalTransforms[off + 2] * joints[jOff + 2]
    );
    globalTransforms[off + 7] -= (
      globalTransforms[off + 4] * joints[jOff] +
      globalTransforms[off + 5] * joints[jOff + 1] +
      globalTransforms[off + 6] * joints[jOff + 2]
    );
    globalTransforms[off + 11] -= (
      globalTransforms[off + 8] * joints[jOff] +
      globalTransforms[off + 9] * joints[jOff + 1] +
      globalTransforms[off + 10] * joints[jOff + 2]
    );
  }

  // Skin vertices: v_posed = Σⱼ wⱼ · Tⱼ · [v; 1]
  const result = new Float32Array(numVerts * 3);
  for (let i = 0; i < numVerts; i++) {
    const vx = vertices[i * 3];
    const vy = vertices[i * 3 + 1];
    const vz = vertices[i * 3 + 2];

    let rx = 0, ry = 0, rz = 0;
    for (let j = 0; j < numJoints; j++) {
      const w = weights[i * numJoints + j];
      if (w < 1e-8) continue;

      const off = j * 16;
      rx += w * (globalTransforms[off + 0] * vx + globalTransforms[off + 1] * vy + globalTransforms[off + 2] * vz + globalTransforms[off + 3]);
      ry += w * (globalTransforms[off + 4] * vx + globalTransforms[off + 5] * vy + globalTransforms[off + 6] * vz + globalTransforms[off + 7]);
      rz += w * (globalTransforms[off + 8] * vx + globalTransforms[off + 9] * vy + globalTransforms[off + 10] * vz + globalTransforms[off + 11]);
    }

    result[i * 3] = rx;
    result[i * 3 + 1] = ry;
    result[i * 3 + 2] = rz;
  }

  return result;
}

/**
 * 4×4 matrix multiplication: C = A × B
 * Operates on flat Float32Array with offsets.
 */
function mat4Multiply(
  a: Float32Array, aOff: number,
  b: Float32Array, bOff: number,
  out: Float32Array, outOff: number
): void {
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        sum += a[aOff + row * 4 + k] * b[bOff + k * 4 + col];
      }
      out[outOff + row * 4 + col] = sum;
    }
  }
}

/**
 * Batch matrix-vector multiplication for blendshape application.
 * result += weight * basis_vector
 */
export function batchMatMul(
  result: Float32Array,
  basisMatrix: Float32Array,
  weights: Float32Array,
  numRows: number,
  numCols: number
): void {
  for (let col = 0; col < numCols; col++) {
    const w = weights[col];
    if (Math.abs(w) < 1e-8) continue;
    for (let row = 0; row < numRows; row++) {
      result[row] += w * basisMatrix[row * numCols + col];
    }
  }
}

/**
 * Blend shapes: per-vertex displacement from PCA coefficients.
 *
 * From vendor/DECA/decalib/models/lbs.py line 250:
 *   blend_shape = torch.einsum('bl,mkl->bmk', [betas, shape_disps])
 *
 * @param betas PCA coefficients
 * @param shapedirs Shape directions (V*3 × numBetas), row-major
 * @param numVerts Number of vertices (5023)
 * @param numBetas Number of PCA components
 */
export function blendShapes(
  betas: Float32Array,
  shapedirs: Float32Array,
  numVerts: number,
  numBetas: number
): Float32Array {
  const result = new Float32Array(numVerts * 3);
  for (let i = 0; i < numVerts * 3; i++) {
    let sum = 0;
    const base = i * numBetas;
    for (let l = 0; l < numBetas; l++) {
      sum += betas[l] * shapedirs[base + l];
    }
    result[i] = sum;
  }
  return result;
}

/**
 * Compute joint positions from vertex positions via regressor.
 *
 * From vendor/DECA/decalib/models/lbs.py line 230:
 *   return torch.einsum('bik,ji->bjk', [vertices, J_regressor])
 *
 * @param jRegressor Joint regressor (J × V) sparse → dense
 * @param vertices Vertex positions (V × 3) flat
 * @param numJoints Number of joints (5 for FLAME)
 * @param numVerts Number of vertices (5023)
 */
export function vertices2joints(
  jRegressor: Float32Array,
  vertices: Float32Array,
  numJoints: number,
  numVerts: number
): Float32Array {
  const joints = new Float32Array(numJoints * 3);
  for (let j = 0; j < numJoints; j++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let v = 0; v < numVerts; v++) {
        sum += jRegressor[j * numVerts + v] * vertices[v * 3 + c];
      }
      joints[j * 3 + c] = sum;
    }
  }
  return joints;
}

/**
 * Compute landmarks via barycentric interpolation on face triangles.
 *
 * From vendor/DECA/decalib/models/lbs.py line 101:
 *   landmarks = torch.einsum('blfi,blf->bli', [lmk_vertices, lmk_bary_coords])
 *
 * @param vertices Vertex positions (V × 3) flat
 * @param faces Face indices (F × 3) as Uint16Array
 * @param lmkFacesIdx Which face each landmark lies on (L,)
 * @param lmkBaryCoords Barycentric coordinates for each landmark (L × 3) flat
 * @param numLandmarks Number of landmarks
 */
export function vertices2landmarks(
  vertices: Float32Array,
  faces: Uint16Array,
  lmkFacesIdx: Int32Array,
  lmkBaryCoords: Float32Array,
  numLandmarks: number
): Float32Array {
  const landmarks = new Float32Array(numLandmarks * 3);
  for (let l = 0; l < numLandmarks; l++) {
    const fi = lmkFacesIdx[l];
    const v0 = faces[fi * 3], v1 = faces[fi * 3 + 1], v2 = faces[fi * 3 + 2];
    const b0 = lmkBaryCoords[l * 3], b1 = lmkBaryCoords[l * 3 + 1], b2 = lmkBaryCoords[l * 3 + 2];
    for (let c = 0; c < 3; c++) {
      landmarks[l * 3 + c] =
        b0 * vertices[v0 * 3 + c] +
        b1 * vertices[v1 * 3 + c] +
        b2 * vertices[v2 * 3 + c];
    }
  }
  return landmarks;
}

/**
 * Full FLAME forward pass — combines all operations.
 *
 * From vendor/FLAME_PyTorch/flame_pytorch/flame.py line 228-298:
 *   def forward(self, shape_params, expression_params, pose_params, ...):
 *     betas = cat([shape_params, expression_params], dim=1)
 *     full_pose = cat([pose_params[:,:3], neck_pose, pose_params[:,3:], eye_pose])
 *     vertices, _ = lbs(betas, full_pose, v_template, shapedirs, posedirs, ...)
 *     landmarks = vertices2landmarks(vertices, faces, lmk_faces_idx, lmk_bary_coords)
 *
 * @param data All FLAME model data (loaded from .bin files)
 * @param shapeParams Identity shape coefficients (up to 300)
 * @param exprParams Expression coefficients (up to 100)
 * @param poseParams Pose: global_rot(3) + jaw(3) = 6 dims
 */
export function flameForward(
  data: {
    vTemplate: Float32Array;     // (5023, 3) flat
    shapedirs: Float32Array;     // (5023*3, numShape+numExpr) flat
    posedirs: Float32Array;      // (numPoseParams, 5023*3) flat
    jRegressor: Float32Array;    // (5, 5023) flat
    lbsWeights: Float32Array;    // (5023, 5) flat
    parents: Int32Array;         // (5,)
    faces: Uint16Array;          // (9976, 3) flat
  },
  shapeParams: Float32Array,
  exprParams: Float32Array,
  poseParams: Float32Array,  // 6 dims: global_rot(3) + jaw(3)
): { vertices: Float32Array; } {
  const NUM_VERTS = 5023;
  const NUM_JOINTS = 5;

  // Concatenate shape + expression betas (matching FLAME_PyTorch/flame.py line 246-249)
  const numShape = shapeParams.length;
  const numExpr = exprParams.length;
  const betas = new Float32Array(numShape + numExpr);
  betas.set(shapeParams);
  betas.set(exprParams, numShape);

  // Build full pose: [global_rot(3), neck(3)=0, jaw(3), L_eye(3)=0, R_eye(3)=0]
  const fullPose = new Float32Array(NUM_JOINTS * 3); // 15 dims
  fullPose[0] = poseParams[0]; fullPose[1] = poseParams[1]; fullPose[2] = poseParams[2]; // global
  // neck stays 0 (index 3-5)
  fullPose[6] = poseParams[3]; fullPose[7] = poseParams[4]; fullPose[8] = poseParams[5]; // jaw
  // eyes stay 0 (index 9-14)

  // 1. Shape + expression blendshapes
  const shapeOffsets = blendShapes(betas, data.shapedirs, NUM_VERTS, numShape + numExpr);
  const vShaped = new Float32Array(NUM_VERTS * 3);
  for (let i = 0; i < NUM_VERTS * 3; i++) {
    vShaped[i] = data.vTemplate[i] + shapeOffsets[i];
  }

  // 2. Joint positions from shaped vertices
  const joints = vertices2joints(data.jRegressor, vShaped, NUM_JOINTS, NUM_VERTS);

  // 3. Pose rotation matrices
  const rotMats = new Float32Array(NUM_JOINTS * 9);
  for (let j = 0; j < NUM_JOINTS; j++) {
    const aa = fullPose.subarray(j * 3, j * 3 + 3);
    rotMats.set(rodrigues(aa), j * 9);
  }

  // 4. LBS skinning
  const vertices = lbs(
    vShaped, joints, rotMats,
    data.lbsWeights, data.parents,
    NUM_VERTS, NUM_JOINTS
  );

  return { vertices };
}

/** FLAME model constants */
export const FLAME_CONSTANTS = {
  NUM_VERTS: 5023,
  NUM_FACES: 9976,
  NUM_JOINTS: 5,
  NUM_SHAPE_PARAMS: 300,
  NUM_EXPR_PARAMS: 100,
  JOINT_NAMES: ['root', 'neck', 'jaw', 'left_eye', 'right_eye'] as const,
  PARENTS: new Int32Array([-1, 0, 1, 1, 1]),
} as const;
