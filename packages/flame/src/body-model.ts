/**
 * Body Model Scaffold — SMPL-X Compatible Full-Body Architecture
 *
 * Provides the interface and scaffold for full-body mesh generation.
 * Currently uses a procedural body approximation attached to the FLAME
 * head mesh. Future: load actual SMPL-X weights for photorealistic bodies.
 *
 * SMPL-X specs (for reference):
 *   - 10,475 vertices (vs FLAME 5,023 head-only)
 *   - 20,908 faces
 *   - 10 shape PCA components (body shape)
 *   - 55 joints (22 body + 30 hand + 3 face)
 *   - Body proportions: height, weight, muscularity
 *
 * This scaffold generates a simple capsule/cylinder body approximation:
 *   - Head from FLAME (5023 verts, passed through)
 *   - Neck cylinder connecting head to torso
 *   - Torso as a tapered cylinder
 *   - Arms as cylinders (upper + lower + hand)
 *   - Legs as cylinders (upper + lower + foot)
 *   - Total ~8000-10000 verts depending on segment resolution
 *   - UV mapped for basic texturing
 */

// ---------------------------------------------------------------------------
// 1. Body parameter interface
// ---------------------------------------------------------------------------

export interface BodyParams {
  /** Total body height in meters (1.5 - 2.1) */
  height: number;
  /** Shoulder width relative to default (0.8 - 1.2) */
  shoulderWidth: number;
  /** Chest depth relative to default (0.8 - 1.2) */
  chestDepth: number;
  /** Waist width relative to default (0.7 - 1.3) */
  waistWidth: number;
  /** Hip width relative to default (0.8 - 1.2) */
  hipWidth: number;
  /** Arm length relative to default (0.9 - 1.1) */
  armLength: number;
  /** Leg length relative to default (0.9 - 1.1) */
  legLength: number;
  /** Muscularity factor: 0 = lean, 1 = muscular */
  muscularity: number;
  /** Body fat factor: 0 = lean, 1 = heavy */
  bodyFat: number;
}

export const DEFAULT_BODY_PARAMS: BodyParams = {
  height: 1.75,
  shoulderWidth: 1.0,
  chestDepth: 1.0,
  waistWidth: 1.0,
  hipWidth: 1.0,
  armLength: 1.0,
  legLength: 1.0,
  muscularity: 0.3,
  bodyFat: 0.2,
};

// ---------------------------------------------------------------------------
// 2. Full-body mesh output interface
// ---------------------------------------------------------------------------

export interface FullBodyMesh {
  /** All vertex positions: (totalVerts, 3) flattened [x0,y0,z0, x1,y1,z1, ...] */
  vertices: Float32Array;
  /** Triangle face indices: (totalFaces, 3) flattened */
  faces: Uint32Array;
  /** UV coordinates: (totalVerts, 2) flattened */
  uvs: Float32Array;
  /** Joint positions: (numJoints, 3) flattened */
  joints: Float32Array;
  /** Index offset where FLAME head vertices begin in the vertex buffer */
  headVertexOffset: number;
  /** Number of head vertices (always 5023 for FLAME) */
  headVertexCount: number;
  /** Total vertex count */
  totalVertexCount: number;
  /** Total face count */
  totalFaceCount: number;
}

// ---------------------------------------------------------------------------
// 3. Internal cylinder segment generator
// ---------------------------------------------------------------------------

/** Radial segments for body part cylinders */
const RADIAL_SEGMENTS = 12;

/**
 * Generate a tapered cylinder (frustum) oriented along the Y axis.
 *
 * The cylinder center is at the origin. Bottom at y = -height/2, top at y = +height/2.
 *
 * @returns { vertices, faces, uvs } with vertex count = (radialSegs + 1) * 2 + 2 caps
 */
function generateCylinder(
  radiusBottom: number,
  radiusTop: number,
  height: number,
  radialSegments: number,
  heightSegments: number = 1,
): { vertices: number[]; faces: number[]; uvs: number[] } {
  const verts: number[] = [];
  const fcs: number[] = [];
  const uvCoords: number[] = [];

  const totalRows = heightSegments + 1;

  // Side vertices
  for (let row = 0; row < totalRows; row++) {
    const t = row / heightSegments; // 0 at bottom, 1 at top
    const y = -height / 2 + t * height;
    const radius = radiusBottom + (radiusTop - radiusBottom) * t;
    const v = t; // UV v coordinate

    for (let seg = 0; seg <= radialSegments; seg++) {
      const theta = (seg / radialSegments) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      verts.push(radius * cosT, y, radius * sinT);
      uvCoords.push(seg / radialSegments, v);
    }
  }

  // Side faces
  const vertsPerRow = radialSegments + 1;
  for (let row = 0; row < heightSegments; row++) {
    for (let seg = 0; seg < radialSegments; seg++) {
      const a = row * vertsPerRow + seg;
      const b = a + 1;
      const c = a + vertsPerRow;
      const d = c + 1;

      fcs.push(a, c, b);
      fcs.push(b, c, d);
    }
  }

  return { vertices: verts, faces: fcs, uvs: uvCoords };
}

// ---------------------------------------------------------------------------
// 4. Body part dimensions from BodyParams
// ---------------------------------------------------------------------------

interface BodyDimensions {
  // All in meters, Y-up coordinate system
  neckRadius: number;
  neckLength: number;
  neckY: number;           // Y position of neck base

  torsoTopRadius: number;
  torsoBottomRadius: number;
  torsoLength: number;
  torsoY: number;          // Y position of torso center

  upperArmRadius: number;
  upperArmLength: number;
  lowerArmRadius: number;
  lowerArmLength: number;
  handRadius: number;
  handLength: number;
  shoulderY: number;
  shoulderX: number;

  upperLegRadius: number;
  upperLegLength: number;
  lowerLegRadius: number;
  lowerLegLength: number;
  footRadius: number;
  footLength: number;
  hipY: number;
  hipX: number;
}

function computeDimensions(params: BodyParams): BodyDimensions {
  const scale = params.height / 1.75; // Normalize to default height
  const bulkFactor = 1.0 + params.bodyFat * 0.3 + params.muscularity * 0.15;

  const neckRadius = 0.055 * scale * bulkFactor;
  const neckLength = 0.08 * scale;

  const torsoLength = 0.50 * scale;
  const torsoTopRadius = 0.18 * scale * params.shoulderWidth * bulkFactor;
  const torsoBottomRadius = 0.14 * scale * params.hipWidth * bulkFactor;

  // Head is at the top; neck starts below head
  // Assume FLAME head center is at roughly y=0 and extends ~0.12m below
  const headBottomY = -0.12 * scale;
  const neckY = headBottomY - neckLength / 2;
  const torsoTopY = headBottomY - neckLength;
  const torsoY = torsoTopY - torsoLength / 2;
  const hipY = torsoTopY - torsoLength;

  const shoulderY = torsoTopY - 0.02 * scale;
  const shoulderX = torsoTopRadius + 0.02 * scale;

  const armScale = params.armLength * scale;
  const upperArmLength = 0.28 * armScale;
  const lowerArmLength = 0.25 * armScale;
  const handLength = 0.08 * armScale;
  const upperArmRadius = 0.04 * scale * bulkFactor;
  const lowerArmRadius = 0.035 * scale * bulkFactor;
  const handRadius = 0.025 * scale;

  const legScale = params.legLength * scale;
  const upperLegLength = 0.40 * legScale;
  const lowerLegLength = 0.38 * legScale;
  const footLength = 0.06 * legScale;
  const upperLegRadius = 0.06 * scale * bulkFactor;
  const lowerLegRadius = 0.045 * scale * bulkFactor;
  const footRadius = 0.04 * scale;
  const hipX = torsoBottomRadius * 0.5;

  return {
    neckRadius, neckLength, neckY,
    torsoTopRadius, torsoBottomRadius, torsoLength, torsoY,
    upperArmRadius, upperArmLength, lowerArmRadius, lowerArmLength,
    handRadius, handLength, shoulderY, shoulderX,
    upperLegRadius, upperLegLength, lowerLegRadius, lowerLegLength,
    footRadius, footLength, hipY, hipX,
  };
}

// ---------------------------------------------------------------------------
// 5. Mesh assembly helper
// ---------------------------------------------------------------------------

interface PartGeometry {
  vertices: number[];
  faces: number[];
  uvs: number[];
}

/**
 * Translate all vertices by (tx, ty, tz).
 */
function translatePart(part: PartGeometry, tx: number, ty: number, tz: number): void {
  for (let i = 0; i < part.vertices.length; i += 3) {
    part.vertices[i] += tx;
    part.vertices[i + 1] += ty;
    part.vertices[i + 2] += tz;
  }
}

/**
 * Offset UV v-coordinates to place each body part in a unique UV region.
 * Maps v from [0,1] to [vMin, vMax].
 */
function remapUVs(part: PartGeometry, uScale: number, uOffset: number, vMin: number, vMax: number): void {
  for (let i = 0; i < part.uvs.length; i += 2) {
    part.uvs[i] = part.uvs[i] * uScale + uOffset;
    part.uvs[i + 1] = vMin + part.uvs[i + 1] * (vMax - vMin);
  }
}

/**
 * Merge multiple parts, offsetting face indices appropriately.
 */
function mergeParts(parts: PartGeometry[]): PartGeometry {
  const allVerts: number[] = [];
  const allFaces: number[] = [];
  const allUVs: number[] = [];
  let vertexOffset = 0;

  for (const part of parts) {
    allVerts.push(...part.vertices);
    allUVs.push(...part.uvs);
    for (const idx of part.faces) {
      allFaces.push(idx + vertexOffset);
    }
    vertexOffset += part.vertices.length / 3;
  }

  return { vertices: allVerts, faces: allFaces, uvs: allUVs };
}

// ---------------------------------------------------------------------------
// 6. Joint generation
// ---------------------------------------------------------------------------

/**
 * Generate approximate joint positions for the body scaffold.
 * Returns 22 body joints in SMPL-X order (body joints only, no hands/face).
 *
 * Joint order (SMPL-X body subset):
 *   0: pelvis, 1: left_hip, 2: right_hip, 3: spine1,
 *   4: left_knee, 5: right_knee, 6: spine2, 7: left_ankle,
 *   8: right_ankle, 9: spine3, 10: left_foot, 11: right_foot,
 *   12: neck, 13: left_collar, 14: right_collar, 15: head,
 *   16: left_shoulder, 17: right_shoulder, 18: left_elbow,
 *   19: right_elbow, 20: left_wrist, 21: right_wrist
 */
function generateJoints(dims: BodyDimensions): Float32Array {
  const joints = new Float32Array(22 * 3);

  function setJoint(idx: number, x: number, y: number, z: number): void {
    joints[idx * 3] = x;
    joints[idx * 3 + 1] = y;
    joints[idx * 3 + 2] = z;
  }

  const pelvisY = dims.hipY;
  const kneeY = pelvisY - dims.upperLegLength;
  const ankleY = kneeY - dims.lowerLegLength;
  const footY = ankleY - dims.footLength;

  setJoint(0, 0, pelvisY, 0);                              // pelvis
  setJoint(1, -dims.hipX, pelvisY, 0);                     // left_hip
  setJoint(2, dims.hipX, pelvisY, 0);                      // right_hip
  setJoint(3, 0, dims.torsoY + dims.torsoLength * 0.1, 0); // spine1
  setJoint(4, -dims.hipX, kneeY, 0);                       // left_knee
  setJoint(5, dims.hipX, kneeY, 0);                        // right_knee
  setJoint(6, 0, dims.torsoY + dims.torsoLength * 0.3, 0); // spine2
  setJoint(7, -dims.hipX, ankleY, 0);                      // left_ankle
  setJoint(8, dims.hipX, ankleY, 0);                       // right_ankle
  setJoint(9, 0, dims.shoulderY, 0);                        // spine3
  setJoint(10, -dims.hipX, footY, 0);                       // left_foot
  setJoint(11, dims.hipX, footY, 0);                        // right_foot
  setJoint(12, 0, dims.neckY, 0);                           // neck
  setJoint(13, -dims.shoulderX * 0.5, dims.shoulderY, 0);   // left_collar
  setJoint(14, dims.shoulderX * 0.5, dims.shoulderY, 0);    // right_collar
  setJoint(15, 0, 0, 0);                                    // head (FLAME origin)

  // Arms
  const elbowY = dims.shoulderY - dims.upperArmLength;
  const wristY = elbowY - dims.lowerArmLength;

  setJoint(16, -dims.shoulderX, dims.shoulderY, 0);         // left_shoulder
  setJoint(17, dims.shoulderX, dims.shoulderY, 0);           // right_shoulder
  setJoint(18, -dims.shoulderX, elbowY, 0);                  // left_elbow
  setJoint(19, dims.shoulderX, elbowY, 0);                   // right_elbow
  setJoint(20, -dims.shoulderX, wristY, 0);                  // left_wrist
  setJoint(21, dims.shoulderX, wristY, 0);                   // right_wrist

  return joints;
}

// ---------------------------------------------------------------------------
// 7. Main generation function
// ---------------------------------------------------------------------------

/**
 * Generate a procedural full-body mesh scaffold with a FLAME head attached.
 *
 * The body is constructed from tapered cylinders representing:
 * neck, torso, upper arms, lower arms, hands, upper legs, lower legs, feet.
 * The FLAME head vertices are prepended so that headVertexOffset = 0.
 *
 * This is a geometric scaffold — NOT a photorealistic body. Suitable for:
 * - Downstream clothing simulation
 * - Skeleton attachment
 * - Silhouette visualization
 * - Future replacement with actual SMPL-X weighted mesh
 *
 * @param headVertices  FLAME head vertex positions (5023 * 3 floats)
 * @param headFaces  FLAME head face indices (9976 * 3 entries)
 * @param bodyParams  Body shape parameters (uses defaults if omitted)
 * @returns A {@link FullBodyMesh} combining head and procedural body
 */
export function generateProceduralBody(
  headVertices: Float32Array,
  headFaces: Uint32Array,
  bodyParams: BodyParams = DEFAULT_BODY_PARAMS,
): FullBodyMesh {
  const params = { ...DEFAULT_BODY_PARAMS, ...bodyParams };
  const dims = computeDimensions(params);
  const segs = RADIAL_SEGMENTS;
  const heightSegs = 4; // segments along each body part's height

  // ── Generate body part geometries ──

  // Neck
  const neck = generateCylinder(dims.neckRadius, dims.neckRadius * 0.95, dims.neckLength, segs, 2);
  translatePart(neck, 0, dims.neckY, 0);
  remapUVs(neck, 0.25, 0, 0.8, 1.0);

  // Torso
  const torso = generateCylinder(dims.torsoBottomRadius, dims.torsoTopRadius, dims.torsoLength, segs, heightSegs);
  translatePart(torso, 0, dims.torsoY, 0);
  remapUVs(torso, 0.5, 0, 0.4, 0.8);

  // Left upper arm
  const lUpperArm = generateCylinder(dims.upperArmRadius, dims.upperArmRadius * 0.9, dims.upperArmLength, segs, 3);
  translatePart(lUpperArm, -dims.shoulderX, dims.shoulderY - dims.upperArmLength / 2, 0);
  remapUVs(lUpperArm, 0.125, 0.5, 0.6, 0.8);

  // Left lower arm
  const lLowerArm = generateCylinder(dims.lowerArmRadius, dims.lowerArmRadius * 0.85, dims.lowerArmLength, segs, 3);
  translatePart(lLowerArm, -dims.shoulderX, dims.shoulderY - dims.upperArmLength - dims.lowerArmLength / 2, 0);
  remapUVs(lLowerArm, 0.125, 0.5, 0.4, 0.6);

  // Left hand
  const lHand = generateCylinder(dims.handRadius, dims.handRadius * 0.7, dims.handLength, segs, 2);
  translatePart(lHand, -dims.shoulderX, dims.shoulderY - dims.upperArmLength - dims.lowerArmLength - dims.handLength / 2, 0);
  remapUVs(lHand, 0.125, 0.5, 0.3, 0.4);

  // Right upper arm
  const rUpperArm = generateCylinder(dims.upperArmRadius, dims.upperArmRadius * 0.9, dims.upperArmLength, segs, 3);
  translatePart(rUpperArm, dims.shoulderX, dims.shoulderY - dims.upperArmLength / 2, 0);
  remapUVs(rUpperArm, 0.125, 0.625, 0.6, 0.8);

  // Right lower arm
  const rLowerArm = generateCylinder(dims.lowerArmRadius, dims.lowerArmRadius * 0.85, dims.lowerArmLength, segs, 3);
  translatePart(rLowerArm, dims.shoulderX, dims.shoulderY - dims.upperArmLength - dims.lowerArmLength / 2, 0);
  remapUVs(rLowerArm, 0.125, 0.625, 0.4, 0.6);

  // Right hand
  const rHand = generateCylinder(dims.handRadius, dims.handRadius * 0.7, dims.handLength, segs, 2);
  translatePart(rHand, dims.shoulderX, dims.shoulderY - dims.upperArmLength - dims.lowerArmLength - dims.handLength / 2, 0);
  remapUVs(rHand, 0.125, 0.625, 0.3, 0.4);

  // Left upper leg
  const lUpperLeg = generateCylinder(dims.upperLegRadius, dims.upperLegRadius * 0.85, dims.upperLegLength, segs, heightSegs);
  translatePart(lUpperLeg, -dims.hipX, dims.hipY - dims.upperLegLength / 2, 0);
  remapUVs(lUpperLeg, 0.125, 0.75, 0.2, 0.4);

  // Left lower leg
  const lLowerLeg = generateCylinder(dims.lowerLegRadius, dims.lowerLegRadius * 0.8, dims.lowerLegLength, segs, heightSegs);
  translatePart(lLowerLeg, -dims.hipX, dims.hipY - dims.upperLegLength - dims.lowerLegLength / 2, 0);
  remapUVs(lLowerLeg, 0.125, 0.75, 0.0, 0.2);

  // Left foot
  const lFoot = generateCylinder(dims.footRadius, dims.footRadius * 0.8, dims.footLength, segs, 2);
  translatePart(lFoot, -dims.hipX, dims.hipY - dims.upperLegLength - dims.lowerLegLength - dims.footLength / 2, 0);
  remapUVs(lFoot, 0.125, 0.75, 0.0, 0.05);

  // Right upper leg
  const rUpperLeg = generateCylinder(dims.upperLegRadius, dims.upperLegRadius * 0.85, dims.upperLegLength, segs, heightSegs);
  translatePart(rUpperLeg, dims.hipX, dims.hipY - dims.upperLegLength / 2, 0);
  remapUVs(rUpperLeg, 0.125, 0.875, 0.2, 0.4);

  // Right lower leg
  const rLowerLeg = generateCylinder(dims.lowerLegRadius, dims.lowerLegRadius * 0.8, dims.lowerLegLength, segs, heightSegs);
  translatePart(rLowerLeg, dims.hipX, dims.hipY - dims.upperLegLength - dims.lowerLegLength / 2, 0);
  remapUVs(rLowerLeg, 0.125, 0.875, 0.0, 0.2);

  // Right foot
  const rFoot = generateCylinder(dims.footRadius, dims.footRadius * 0.8, dims.footLength, segs, 2);
  translatePart(rFoot, dims.hipX, dims.hipY - dims.upperLegLength - dims.lowerLegLength - dims.footLength / 2, 0);
  remapUVs(rFoot, 0.125, 0.875, 0.0, 0.05);

  // ── Merge all body parts ──
  const bodyParts = [
    neck, torso,
    lUpperArm, lLowerArm, lHand,
    rUpperArm, rLowerArm, rHand,
    lUpperLeg, lLowerLeg, lFoot,
    rUpperLeg, rLowerLeg, rFoot,
  ];

  const merged = mergeParts(bodyParts);

  // ── Combine head + body ──
  const headVertCount = headVertices.length / 3;
  const bodyVertCount = merged.vertices.length / 3;
  const totalVertCount = headVertCount + bodyVertCount;

  const headFaceCount = headFaces.length / 3;
  const bodyFaceCount = merged.faces.length / 3;
  const totalFaceCount = headFaceCount + bodyFaceCount;

  // Vertex positions: head first, then body
  const vertices = new Float32Array(totalVertCount * 3);
  vertices.set(headVertices, 0);
  for (let i = 0; i < merged.vertices.length; i++) {
    vertices[headVertCount * 3 + i] = merged.vertices[i];
  }

  // Face indices: head faces first, then body faces offset by head vertex count
  const faces = new Uint32Array(totalFaceCount * 3);
  for (let i = 0; i < headFaces.length; i++) {
    faces[i] = headFaces[i];
  }
  for (let i = 0; i < merged.faces.length; i++) {
    faces[headFaceCount * 3 + i] = merged.faces[i] + headVertCount;
  }

  // UVs: head UVs use a dedicated region, body UVs already remapped
  const uvs = new Float32Array(totalVertCount * 2);
  // Head UVs — if the head has UV data it should be passed separately;
  // for now, generate simple spherical projection for head vertices
  for (let i = 0; i < headVertCount; i++) {
    const x = headVertices[i * 3];
    const y = headVertices[i * 3 + 1];
    const z = headVertices[i * 3 + 2];
    // Simple cylindrical projection for head region
    const theta = Math.atan2(x, z);
    uvs[i * 2] = (theta / (2 * Math.PI)) + 0.5;
    uvs[i * 2 + 1] = (y + 0.15) / 0.3; // Normalize head Y range
  }
  for (let i = 0; i < bodyVertCount; i++) {
    uvs[(headVertCount + i) * 2] = merged.uvs[i * 2];
    uvs[(headVertCount + i) * 2 + 1] = merged.uvs[i * 2 + 1];
  }

  // ── Joints ──
  const joints = generateJoints(dims);

  return {
    vertices,
    faces,
    uvs,
    joints,
    headVertexOffset: 0,
    headVertexCount: headVertCount,
    totalVertexCount: totalVertCount,
    totalFaceCount: totalFaceCount,
  };
}
