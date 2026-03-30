/**
 * FLAME Server-Side Forward Pass
 *
 * Node.js-compatible FLAME forward pass that loads binary data from disk,
 * caches it in memory, and computes mesh vertices from shape/expression/pose
 * parameters.
 *
 * Math ported from:
 *   packages/flame/src/flame-ops.ts  — rodrigues, lbs, blendShapes, vertices2joints
 *   packages/flame/src/flame-model.ts — FLAMEModel.forward()
 *
 * Binary data layout (from scripts/export_flame_data.py):
 *   v_template.bin   → Float32Array (5023 × 3)
 *   shapedirs.bin    → Float32Array (5023 × 3 × 100) row-major
 *   exprdirs.bin     → Float32Array (5023 × 3 × 50)  row-major
 *   posedirs.bin     → Float32Array (36 × 15069) TRANSPOSED
 *   J_regressor.bin  → Float32Array (5 × 5023)
 *   lbs_weights.bin  → Float32Array (5023 × 5)
 *   faces.bin        → Uint16Array  (9976 × 3)
 *   parents.bin      → Int32Array   (5,)
 *   tex_vt.bin       → Float32Array (5023 × 2) UVs (optional)
 */

import * as fs from 'fs';
import * as path from 'path';

// ============================================================
// Constants
// ============================================================

const NUM_VERTS = 5023;
const NUM_FACES = 9976;
const NUM_JOINTS = 5;
const NUM_SHAPE = 100;
const NUM_EXPR = 50;

// ============================================================
// Cached Model Data
// ============================================================

interface FLAMEServerData {
  vTemplate: Float32Array;   // (5023 × 3)
  shapedirs: Float32Array;   // (5023 × 3 × 100)
  exprdirs: Float32Array;    // (5023 × 3 × 50)
  posedirs: Float32Array;    // (36 × 15069)
  jRegressor: Float32Array;  // (5 × 5023)
  lbsWeights: Float32Array;  // (5023 × 5)
  faces: Uint16Array;        // (9976 × 3)
  parents: Int32Array;       // (5,)
  uvs: Float32Array;         // (5023 × 2)
}

let cachedData: FLAMEServerData | null = null;

/**
 * Resolve the path to the FLAME binary data directory.
 * Looks for models/flame/ relative to the project root.
 */
function resolveModelDir(): string {
  // Walk up from packages/server/src/model/ to project root
  const projectRoot = path.resolve(__dirname, '..', '..', '..', '..');
  const modelDir = path.join(projectRoot, 'models', 'flame');
  if (!fs.existsSync(modelDir)) {
    throw new Error(
      `FLAME model directory not found at ${modelDir}. ` +
      `Ensure models/flame/*.bin files are present.`
    );
  }
  return modelDir;
}

/**
 * Load all FLAME binary data from disk. Caches after first load.
 */
export function loadFLAMEData(): FLAMEServerData {
  if (cachedData) return cachedData;

  const dir = resolveModelDir();

  const readFloat32 = (name: string): Float32Array => {
    const buf = fs.readFileSync(path.join(dir, name));
    return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  };
  const readUint16 = (name: string): Uint16Array => {
    const buf = fs.readFileSync(path.join(dir, name));
    return new Uint16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2);
  };
  const readInt32 = (name: string): Int32Array => {
    const buf = fs.readFileSync(path.join(dir, name));
    return new Int32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  };

  const vTemplate = readFloat32('v_template.bin');
  const shapedirs = readFloat32('shapedirs.bin');
  const exprdirs = readFloat32('exprdirs.bin');
  const posedirs = readFloat32('posedirs.bin');
  const jRegressor = readFloat32('J_regressor.bin');
  const lbsWeights = readFloat32('lbs_weights.bin');
  const faces = readUint16('faces.bin');
  const parents = readInt32('parents.bin');

  // UVs — optional, fall back to zeros
  let uvs: Float32Array;
  try {
    uvs = readFloat32('tex_vt.bin');
    // If the UV file has more entries than NUM_VERTS*2 (e.g. separate UV topology),
    // truncate to the vertex count we need
    if (uvs.length > NUM_VERTS * 2) {
      uvs = uvs.slice(0, NUM_VERTS * 2);
    }
  } catch {
    uvs = new Float32Array(NUM_VERTS * 2);
  }

  // Sanity checks on loaded data
  if (vTemplate.length !== NUM_VERTS * 3) {
    throw new Error(`v_template.bin: expected ${NUM_VERTS * 3} floats, got ${vTemplate.length}`);
  }
  if (faces.length !== NUM_FACES * 3) {
    throw new Error(`faces.bin: expected ${NUM_FACES * 3} uint16s, got ${faces.length}`);
  }
  if (parents.length !== NUM_JOINTS) {
    throw new Error(`parents.bin: expected ${NUM_JOINTS} int32s, got ${parents.length}`);
  }
  if (lbsWeights.length !== NUM_VERTS * NUM_JOINTS) {
    throw new Error(`lbs_weights.bin: expected ${NUM_VERTS * NUM_JOINTS} floats, got ${lbsWeights.length}`);
  }

  cachedData = { vTemplate, shapedirs, exprdirs, posedirs, jRegressor, lbsWeights, faces, parents, uvs };
  console.log('[FLAME] Model data loaded and cached (' +
    `verts=${NUM_VERTS}, faces=${NUM_FACES}, ` +
    `shapedirs=${shapedirs.length}, exprdirs=${exprdirs.length})`);

  return cachedData;
}

// ============================================================
// Math Operations (adapted from flame-ops.ts)
// ============================================================

/** Rodrigues: axis-angle (3) -> rotation matrix (9, row-major) */
function rodrigues(axisAngle: Float32Array): Float32Array {
  const result = new Float32Array(9);
  const angle = Math.sqrt(
    axisAngle[0] * axisAngle[0] +
    axisAngle[1] * axisAngle[1] +
    axisAngle[2] * axisAngle[2]
  );

  if (angle < 1e-8) {
    result[0] = 1; result[4] = 1; result[8] = 1;
    return result;
  }

  const kx = axisAngle[0] / angle;
  const ky = axisAngle[1] / angle;
  const kz = axisAngle[2] / angle;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;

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

/** 4x4 matrix multiply: out = a * b (all flat Float32Array with offsets) */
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

/** Linear Blend Skinning */
function lbs(
  vertices: Float32Array,
  joints: Float32Array,
  rotMats: Float32Array,
  weights: Float32Array,
  parents: Int32Array,
  numVerts: number,
  numJoints: number
): Float32Array {
  // Build 4x4 local transforms
  const localTransforms = new Float32Array(numJoints * 16);
  for (let j = 0; j < numJoints; j++) {
    const off = j * 16;
    const rOff = j * 9;
    const jOff = j * 3;

    localTransforms[off + 0] = rotMats[rOff + 0];
    localTransforms[off + 1] = rotMats[rOff + 1];
    localTransforms[off + 2] = rotMats[rOff + 2];
    localTransforms[off + 4] = rotMats[rOff + 3];
    localTransforms[off + 5] = rotMats[rOff + 4];
    localTransforms[off + 6] = rotMats[rOff + 5];
    localTransforms[off + 8] = rotMats[rOff + 6];
    localTransforms[off + 9] = rotMats[rOff + 7];
    localTransforms[off + 10] = rotMats[rOff + 8];

    localTransforms[off + 3] = joints[jOff + 0];
    localTransforms[off + 7] = joints[jOff + 1];
    localTransforms[off + 11] = joints[jOff + 2];
    localTransforms[off + 15] = 1;
  }

  // Forward kinematics
  const globalTransforms = new Float32Array(numJoints * 16);
  for (let j = 0; j < numJoints; j++) {
    const parentIdx = parents[j];
    if (parentIdx < 0) {
      globalTransforms.set(localTransforms.slice(j * 16, j * 16 + 16), j * 16);
    } else {
      mat4Multiply(globalTransforms, parentIdx * 16, localTransforms, j * 16, globalTransforms, j * 16);
    }
  }

  // Relative transforms (remove rest-pose joint position)
  for (let j = 0; j < numJoints; j++) {
    const off = j * 16;
    const jOff = j * 3;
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

  // Skin vertices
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

// ============================================================
// Geometry Assertions
// ============================================================

function assertGeometry(vertices: Float32Array): void {
  // Check not all zeros
  let allZero = true;
  for (let i = 0; i < vertices.length; i++) {
    if (vertices[i] !== 0) { allZero = false; break; }
  }
  if (allZero) {
    throw new Error('[FLAME] Assertion failed: all vertices are zero — forward pass produced no geometry');
  }

  // Check no NaN/Inf
  for (let i = 0; i < vertices.length; i++) {
    if (!isFinite(vertices[i])) {
      throw new Error(`[FLAME] Assertion failed: vertex data contains NaN/Inf at index ${i} (value=${vertices[i]})`);
    }
  }

  // Check bounding box reasonable (FLAME head ~15-25cm in any axis)
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < vertices.length / 3; i++) {
    const x = vertices[i * 3], y = vertices[i * 3 + 1], z = vertices[i * 3 + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }

  const sizeX = maxX - minX;
  const sizeY = maxY - minY;
  const sizeZ = maxZ - minZ;
  const maxDim = Math.max(sizeX, sizeY, sizeZ);

  // FLAME uses meters — head is roughly 0.15-0.35m in any dimension
  // Allow generous range (0.05 to 1.0) to handle extreme shapes
  if (maxDim < 0.05 || maxDim > 1.0) {
    console.warn(
      `[FLAME] Warning: bounding box dimension ${maxDim.toFixed(4)}m ` +
      `outside expected range [0.05, 1.0]m — bbox=(${sizeX.toFixed(3)}, ${sizeY.toFixed(3)}, ${sizeZ.toFixed(3)})`
    );
  }
}

// ============================================================
// Public API
// ============================================================

export interface FLAMEForwardResult {
  /** Posed vertex positions (5023 * 3 = 15069 floats) */
  vertices: Float32Array;
  /** Triangle face indices (9976 * 3 = 29928 uint16s) — static */
  faces: Uint16Array;
  /** UV coordinates (5023 * 2 = 10046 floats) — static */
  uvs: Float32Array;
}

/**
 * Run the FLAME forward pass on the server.
 *
 * Takes shape, expression, and pose parameters and produces a posed mesh.
 * Loads binary data from disk on first call, caches for subsequent calls.
 *
 * @param shape100 - Shape (identity) PCA coefficients, up to 100 dims
 * @param expression50 - Expression PCA coefficients, up to 50 dims
 * @param pose6 - Pose: [global_rot(3), jaw_rot(3)] as axis-angle
 * @returns Posed mesh with vertices, faces, and UVs
 */
export function flameForward(
  shape100: Float32Array,
  expression50: Float32Array,
  pose6: Float32Array,
): FLAMEForwardResult {
  const data = loadFLAMEData();

  const nShape = Math.min(shape100.length, NUM_SHAPE);
  const nExpr = Math.min(expression50.length, NUM_EXPR);

  // ============================================================
  // Step 1: Shape blendshapes
  //   v = v_template + shapedirs @ shape_params
  //   shapedirs layout: (5023, 3, N_SHAPE) row-major
  //   Index: shapedirs[(vi*3 + axis) * N_SHAPE + dim]
  // ============================================================
  const v = new Float32Array(NUM_VERTS * 3);
  v.set(data.vTemplate);

  const N_S = NUM_SHAPE;
  for (let vi = 0; vi < NUM_VERTS; vi++) {
    for (let axis = 0; axis < 3; axis++) {
      let sum = 0;
      const baseIdx = (vi * 3 + axis) * N_S;
      for (let d = 0; d < nShape; d++) {
        sum += shape100[d] * data.shapedirs[baseIdx + d];
      }
      v[vi * 3 + axis] += sum;
    }
  }

  // ============================================================
  // Step 2: Expression blendshapes
  //   v += exprdirs @ expr_params
  //   exprdirs layout: (5023, 3, N_EXPR) row-major
  // ============================================================
  const N_E = NUM_EXPR;
  for (let vi = 0; vi < NUM_VERTS; vi++) {
    for (let axis = 0; axis < 3; axis++) {
      let sum = 0;
      const baseIdx = (vi * 3 + axis) * N_E;
      for (let d = 0; d < nExpr; d++) {
        sum += expression50[d] * data.exprdirs[baseIdx + d];
      }
      v[vi * 3 + axis] += sum;
    }
  }

  // ============================================================
  // Step 3: Joint regression
  //   J = J_regressor @ v
  //   J_regressor: (5, 5023) row-major
  // ============================================================
  const joints = new Float32Array(NUM_JOINTS * 3);
  for (let j = 0; j < NUM_JOINTS; j++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      const rowBase = j * NUM_VERTS;
      for (let vi = 0; vi < NUM_VERTS; vi++) {
        sum += data.jRegressor[rowBase + vi] * v[vi * 3 + c];
      }
      joints[j * 3 + c] = sum;
    }
  }

  // ============================================================
  // Step 4: Pose rotation matrices
  //   full_pose = [global(3), neck(3)=0, jaw(3), L_eye(3)=0, R_eye(3)=0]
  // ============================================================
  const fullPose = new Float32Array(NUM_JOINTS * 3); // 15 dims
  fullPose[0] = pose6[0]; fullPose[1] = pose6[1]; fullPose[2] = pose6[2]; // global
  // neck stays 0 (index 3-5)
  fullPose[6] = pose6[3]; fullPose[7] = pose6[4]; fullPose[8] = pose6[5]; // jaw
  // eyes stay 0 (index 9-14)

  const rotMats = new Float32Array(NUM_JOINTS * 9);
  for (let j = 0; j < NUM_JOINTS; j++) {
    const aa = fullPose.subarray(j * 3, j * 3 + 3);
    rotMats.set(rodrigues(aa), j * 9);
  }

  // ============================================================
  // Step 5: Pose-dependent corrective blendshapes
  //   pose_feature = (rot_mats[1:] - I).flatten()  → (36,)
  //   v += pose_feature @ posedirs  (posedirs is 36 × 15069)
  // ============================================================
  const poseFeature = new Float32Array(36); // 4 joints × 9
  for (let j = 1; j < NUM_JOINTS; j++) {
    for (let k = 0; k < 9; k++) {
      const identity = (k === 0 || k === 4 || k === 8) ? 1.0 : 0.0;
      poseFeature[(j - 1) * 9 + k] = rotMats[j * 9 + k] - identity;
    }
  }

  const V3 = NUM_VERTS * 3; // 15069
  for (let vc = 0; vc < V3; vc++) {
    let sum = 0;
    for (let f = 0; f < 36; f++) {
      if (Math.abs(poseFeature[f]) < 1e-8) continue;
      sum += poseFeature[f] * data.posedirs[f * V3 + vc];
    }
    v[vc] += sum;
  }

  // ============================================================
  // Step 6: Linear Blend Skinning
  // ============================================================
  const vFinal = lbs(v, joints, rotMats, data.lbsWeights, data.parents, NUM_VERTS, NUM_JOINTS);

  // ============================================================
  // Scale: FLAME outputs meters, MetaHuman/UE5 expects centimeters
  // ============================================================
  const vScaled = new Float32Array(vFinal.length);
  for (let i = 0; i < vFinal.length; i++) {
    vScaled[i] = vFinal[i] * 100; // meters → centimeters
  }

  // ============================================================
  // Geometry assertions
  // ============================================================
  assertGeometry(vScaled);

  return {
    vertices: vScaled,
    faces: data.faces,
    uvs: data.uvs,
  };
}

/**
 * Preload FLAME data into memory. Call at server startup to avoid
 * first-request latency.
 */
export function preloadFLAMEData(): void {
  loadFLAMEData();
}

/**
 * Clear the cached FLAME data (useful for tests).
 */
export function clearFLAMECache(): void {
  cachedData = null;
}
