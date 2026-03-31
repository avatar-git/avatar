/**
 * FLAME 2023 Open Parametric Face Model — Client-Side Implementation
 *
 * Port of the EXACT forward pass from:
 *   vendor/FLAME_PyTorch/flame_pytorch/flame.py (FLAME class)
 *   vendor/SplattingAvatar/model/smplx_utils/smplx/lbs.py (LBS function)
 *
 * FLAME forward equation (from source):
 *   betas = cat(shape_params[n_shape], expression_params[n_exp])
 *   v_shaped = v_template + einsum('bl,mkl->bmk', betas, shapedirs)
 *   J = einsum('bik,ji->bjk', v_shaped, J_regressor)
 *   rot_mats = batch_rodrigues(full_pose)  // (5, 3, 3)
 *   pose_feature = (rot_mats[1:] - I).flatten()  // (36,) skip root
 *   v_posed = v_shaped + matmul(pose_feature, posedirs).reshape(5023, 3)
 *   verts = LBS(v_posed, J, rot_mats, lbs_weights, parents)
 *
 * Kinematic tree (flat, depth 2):
 *   Joint 0 (root/head): parent = -1
 *   Joint 1 (neck): parent = 0
 *   Joint 2 (jaw): parent = 0
 *   Joint 3 (left eye): parent = 0
 *   Joint 4 (right eye): parent = 0
 *
 * Binary data from export_flame_data.py (real FLAME2023_Open.pkl):
 *   v_template: (5023, 3) float32
 *   shapedirs:  (5023, 3, n_shape) float32 — row-major C order
 *   exprdirs:   (5023, 3, n_exp) float32
 *   posedirs:   (36, 15069) float32 — TRANSPOSED in export (from FLAME_PyTorch)
 *   J_regressor: (5, 5023) float32
 *   lbs_weights: (5023, 5) float32
 *   faces: (9976, 3) uint16
 *
 * Data: 5,023 vertices, 9,976 faces, CC-BY-4.0 license (commercial OK)
 * All data loaded as typed ArrayBuffers from Cloudflare R2.
 */

import { lbs, batchMatMul, rodrigues } from "./flame-ops";

export interface FLAMEParams {
  /** Shape (identity) PCA coefficients — up to 300, typically use 100 */
  shape: Float32Array;
  /** Expression PCA coefficients — up to 100, typically use 50 */
  expression: Float32Array;
  /** Pose: [global_rot(3), jaw_rot(3)] as axis-angle — 6 dims */
  pose: Float32Array;
  /** Weak perspective camera: [scale, tx, ty] — 3 dims */
  camera?: Float32Array;
  /** SH lighting coefficients: 9×3 = 27 dims */
  light?: Float32Array;
}

export interface FLAMEMesh {
  /** Vertex positions: (5023, 3) flattened */
  vertices: Float32Array;
  /** Triangle face indices: (9976, 3) flattened */
  faces: Uint16Array;
  /** UV coordinates: (5023, 2) flattened */
  uvs: Float32Array;
  /** Joint locations: (5, 3) flattened */
  joints: Float32Array;
  /** Per-vertex normals: (5023, 3) flattened */
  normals?: Float32Array;
}

export interface FLAMEModelData {
  /** Template mesh vertices: (5023, 3) */
  v_template: Float32Array;
  /** Shape blend shapes: (5023*3, numShapeParams) — column-major for fast matmul */
  shapedirs: Float32Array;
  /** Expression blend shapes: (5023*3, numExprParams) */
  exprdirs: Float32Array;
  /** Pose-dependent blend shapes: (5023*3, 36) */
  posedirs: Float32Array;
  /** Joint regressor: (5, 5023) sparse → dense */
  J_regressor: Float32Array;
  /** LBS skinning weights: (5023, 5) */
  lbs_weights: Float32Array;
  /** Face indices: (9976, 3) */
  faces: Uint16Array;
  /** UV coordinates: (5023, 2) */
  uvs: Float32Array;
  /** Kinematic tree parent indices: (5,) */
  kintree_parents: Int32Array;
  /** Number of shape parameters available */
  numShapeParams: number;
  /** Number of expression parameters available */
  numExprParams: number;
}

export class FLAMEModel {
  private data: FLAMEModelData;
  private readonly NUM_VERTICES = 5023;
  private readonly NUM_JOINTS = 5; // neck, jaw, left_eye, right_eye, global
  private readonly NUM_FACES = 9976;

  constructor(data: FLAMEModelData) {
    this.data = data;
  }

  /**
   * Sanitize FLAME parameters before the forward pass.
   * Prevents NaN propagation, clamps extreme values, and warns on dimension mismatch.
   *
   * Clamping bounds:
   *   shape/expression: ±5.0 (FLAME PCA coefficients are standardized; ±5σ is extremely generous)
   *   pose: ±π (axis-angle rotation cannot exceed π radians)
   */
  private sanitizeParams(params: FLAMEParams): { shape: Float32Array; expression: Float32Array; pose: Float32Array } {
    const SHAPE_CLAMP = 5.0;
    const EXPR_CLAMP = 5.0;
    const POSE_CLAMP = Math.PI;

    const cleanFloat32 = (src: Float32Array, clamp: number): Float32Array => {
      const out = new Float32Array(src.length);
      for (let i = 0; i < src.length; i++) {
        let v = src[i];
        // Replace NaN/Inf with 0
        if (!Number.isFinite(v)) v = 0;
        // Clamp to bounds
        if (v > clamp) v = clamp;
        if (v < -clamp) v = -clamp;
        out[i] = v;
      }
      return out;
    };

    // Warn if shape dimensions exceed what shapedirs supports (e.g., MICA 300 → FLAME 100)
    if (params.shape.length > this.data.numShapeParams) {
      if (typeof console !== "undefined") {
        console.warn(
          `[FLAMEModel] Shape params (${params.shape.length}) exceed shapedirs capacity (${this.data.numShapeParams}). ` +
          `Extra dimensions will be truncated. If using MICA (300-dim), only the first ${this.data.numShapeParams} PCA components are applied.`
        );
      }
    }

    // Ensure pose is at least 6 elements (pad with zeros if short)
    let poseInput = params.pose ?? new Float32Array(6);
    if (poseInput.length < 6) {
      const padded = new Float32Array(6);
      padded.set(poseInput);
      poseInput = padded;
    }

    return {
      shape: cleanFloat32(params.shape, SHAPE_CLAMP),
      expression: cleanFloat32(params.expression, EXPR_CLAMP),
      pose: cleanFloat32(poseInput, POSE_CLAMP),
    };
  }

  /**
   * Compute the FLAME mesh from parameters.
   * This is the FLAME forward model — pure math, no neural network.
   *
   * Input sanitization:
   *   - NaN/Inf values are replaced with 0
   *   - Shape/expression clamped to ±5.0 (PCA coefficient bound)
   *   - Pose clamped to ±π (axis-angle bound)
   *   - Dimension mismatch logged as warning (not an error)
   *
   * Performance: ~20-50ms on a modern CPU (Web Worker)
   */
  forward(params: FLAMEParams): FLAMEMesh {
    const { shape, expression, pose } = this.sanitizeParams(params);
    const { v_template, shapedirs, exprdirs, posedirs, J_regressor, lbs_weights, faces, uvs, kintree_parents } = this.data;

    const numVerts = this.NUM_VERTICES;
    const numJoints = this.NUM_JOINTS;

    // ============================================================
    // STEP 1: Shape blendshapes (from FLAME_PyTorch lbs.blend_shapes)
    //   v_shaped = v_template + einsum('bl,mkl->bmk', betas, shapedirs)
    //
    // Binary layout: shapedirs stored as (5023, 3, N) row-major from numpy
    //   Memory: [v0_x_d0, v0_x_d1, ..., v0_x_dN, v0_y_d0, ..., v0_y_dN, v0_z_d0, ...]
    //   Index: shapedirs[(vi*3 + axis) * N + dim]
    // ============================================================
    const v = new Float32Array(numVerts * 3);
    v.set(v_template);

    const nShape = Math.min(shape.length, this.data.numShapeParams);
    const N_S = this.data.numShapeParams;
    for (let vi = 0; vi < numVerts; vi++) {
      for (let axis = 0; axis < 3; axis++) {
        let sum = 0;
        const baseIdx = (vi * 3 + axis) * N_S;
        for (let d = 0; d < nShape; d++) {
          sum += shape[d] * shapedirs[baseIdx + d];
        }
        v[vi * 3 + axis] += sum;
      }
    }

    // ============================================================
    // STEP 2: Expression blendshapes (same einsum pattern)
    //   v_shaped += einsum('bl,mkl->bmk', expr, exprdirs)
    //   Binary layout: exprdirs (5023, 3, N_exp) row-major
    // ============================================================
    const nExpr = Math.min(expression.length, this.data.numExprParams);
    const N_E = this.data.numExprParams;
    for (let vi = 0; vi < numVerts; vi++) {
      for (let axis = 0; axis < 3; axis++) {
        let sum = 0;
        const baseIdx = (vi * 3 + axis) * N_E;
        for (let d = 0; d < nExpr; d++) {
          sum += expression[d] * exprdirs[baseIdx + d];
        }
        v[vi * 3 + axis] += sum;
      }
    }

    // ============================================================
    // STEP 3: Joint regression (from smplx.lbs)
    //   J = einsum('bik,ji->bjk', v_shaped, J_regressor)
    //   J_regressor is (5, 5023) row-major — one row per joint
    // ============================================================
    const joints = new Float32Array(numJoints * 3);
    for (let j = 0; j < numJoints; j++) {
      for (let k = 0; k < 3; k++) {
        let sum = 0;
        const rowBase = j * numVerts;
        for (let vi = 0; vi < numVerts; vi++) {
          sum += J_regressor[rowBase + vi] * v[vi * 3 + k];
        }
        joints[j * 3 + k] = sum;
      }
    }

    // ============================================================
    // STEP 4: Axis-angle → rotation matrices (batch_rodrigues)
    //   full_pose = cat([global_rot(3), neck(3), jaw(3), left_eye(3), right_eye(3)])
    //   From FLAME_PyTorch: full_pose is 15 dims (5 joints × 3)
    //   We receive pose as [global_rot(3), jaw(3)] = 6 dims
    //   Neck and eyes default to zero (identity rotation)
    // ============================================================
    // Build full_pose: [global(3), neck(3), jaw(3), left_eye(3), right_eye(3)]
    const fullPose = new Float32Array(15);
    fullPose[0] = pose[0]; fullPose[1] = pose[1]; fullPose[2] = pose[2]; // global
    // neck = 0,0,0 (indices 3,4,5)
    fullPose[6] = pose[3]; fullPose[7] = pose[4]; fullPose[8] = pose[5]; // jaw
    // left_eye = 0,0,0 (indices 9,10,11)
    // right_eye = 0,0,0 (indices 12,13,14)

    const rotMats = new Float32Array(numJoints * 9);
    for (let j = 0; j < numJoints; j++) {
      const aa = fullPose.subarray(j * 3, j * 3 + 3);
      const rm = rodrigues(aa);
      rotMats.set(rm, j * 9);
    }

    // ============================================================
    // STEP 5: Pose-dependent corrective blendshapes (from smplx.lbs)
    //   pose_feature = (rot_mats[:, 1:, :, :] - eye(3)).view(B, -1)  // (36,)
    //   pose_offsets = matmul(pose_feature, posedirs).view(B, -1, 3)
    //
    //   posedirs binary layout: (36, 15069) row-major — TRANSPOSED in export
    //   Index: posedirs[feat_idx * 15069 + vert_component]
    //   Only joints 1..4 contribute (skip root joint 0)
    // ============================================================
    const poseFeature = new Float32Array(36); // 4 joints × 9 rotation elements
    for (let j = 1; j < numJoints; j++) { // skip joint 0 (root)
      for (let k = 0; k < 9; k++) {
        const identity = (k === 0 || k === 4 || k === 8) ? 1.0 : 0.0;
        poseFeature[(j - 1) * 9 + k] = rotMats[j * 9 + k] - identity;
      }
    }

    // pose_offsets = poseFeature(36) @ posedirs(36, 15069) → (15069,)
    const V3 = numVerts * 3; // 15069
    for (let vc = 0; vc < V3; vc++) {
      let sum = 0;
      for (let f = 0; f < 36; f++) {
        if (Math.abs(poseFeature[f]) < 1e-8) continue;
        sum += poseFeature[f] * posedirs[f * V3 + vc];
      }
      v[vc] += sum;
    }

    // 6. Linear Blend Skinning (LBS)
    const vFinal = lbs(v, joints, rotMats, lbs_weights, kintree_parents, numVerts, numJoints);

    return {
      vertices: vFinal,
      faces,
      uvs,
      joints,
    };
  }

  /** Get the number of vertices in the model */
  get vertexCount(): number {
    return this.NUM_VERTICES;
  }

  /** Get the face count */
  get faceCount(): number {
    return this.NUM_FACES;
  }
}
