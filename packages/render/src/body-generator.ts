/**
 * Procedural Body Mesh Generator — Parametric humanoid body for FLAME heads.
 *
 * FLAME only generates a head mesh (5023 vertices). This module creates a
 * procedural body mesh using primitive geometries (capsules, cylinders, boxes)
 * connected by a Mixamo-compatible skeleton.
 *
 * The body is parametric: height, build, shoulder width, hip width, musculature,
 * and gender presentation all modify the proportions. The mesh is properly
 * UV-mapped for skin texture application and skinned to bones at anatomically
 * correct joint locations.
 *
 * This procedural approach provides immediate visual results without external
 * 3D assets and can be upgraded to SMPL-X or GLB-based bodies later.
 *
 * Covers items: #340 (body mesh), #341 (body skeleton), #342 (body UV mapping)
 */

import {
  Bone,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  BoxGeometry,
  Float32BufferAttribute,
  Group,
  Matrix4,
  MeshStandardMaterial,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ---------------------------------------------------------------------------
// Public Types
// ---------------------------------------------------------------------------

export interface BodyConfig {
  /** Height scale (0.8 = short, 1.0 = average, 1.2 = tall) */
  height?: number;
  /** Build (0 = slim, 0.5 = average, 1 = heavy) */
  build?: number;
  /** Shoulder width scale */
  shoulders?: number;
  /** Hip width scale */
  hips?: number;
  /** Musculature (0 = lean, 1 = muscular) */
  musculature?: number;
  /** Gender presentation (affects body proportions) */
  presentation?: 'masculine' | 'feminine' | 'neutral';
  /** Skin color (should match head) */
  skinColor?: Color;
}

export interface BodyResult {
  mesh: SkinnedMesh;
  skeleton: Skeleton;
  /** Named bones for attaching clothing/accessories */
  bones: {
    head: Bone;
    neck: Bone;
    spine: Bone;
    hips: Bone;
    leftShoulder: Bone;
    rightShoulder: Bone;
    leftHand: Bone;
    rightHand: Bone;
    leftFoot: Bone;
    rightFoot: Bone;
  };
  /** Update body proportions without regenerating (adjusts bone scales) */
  updateConfig: (config: BodyConfig) => void;
  dispose: () => void;
}

// ---------------------------------------------------------------------------
// Constants — Anatomical Proportions
// ---------------------------------------------------------------------------

/**
 * Base measurements in meters for an average adult (170 cm).
 * All values are scaled by the height parameter.
 */
const BASE = {
  /** Total height in meters */
  totalHeight: 1.70,
  /** Torso length (bottom of pelvis to top of shoulders) */
  torsoLength: 0.52,
  /** Torso width at shoulders */
  shoulderWidth: 0.42,
  /** Torso width at waist */
  waistWidth: 0.30,
  /** Torso width at hips */
  hipWidth: 0.34,
  /** Torso depth front-to-back */
  torsoDepth: 0.22,
  /** Neck length */
  neckLength: 0.08,
  /** Neck radius */
  neckRadius: 0.055,
  /** Upper arm length */
  upperArmLength: 0.28,
  /** Lower arm length */
  lowerArmLength: 0.25,
  /** Arm radius */
  armRadius: 0.04,
  /** Upper leg length */
  upperLegLength: 0.42,
  /** Lower leg length */
  lowerLegLength: 0.40,
  /** Leg radius */
  legRadius: 0.055,
  /** Hand width/height/depth */
  handWidth: 0.08,
  handHeight: 0.10,
  handDepth: 0.025,
  /** Foot width/height/depth */
  footWidth: 0.09,
  footHeight: 0.06,
  footDepth: 0.24,
} as const;

/** Geometry detail: radial segments for capsules/cylinders */
const RADIAL_SEGMENTS = 12;
const HEIGHT_SEGMENTS = 1;
const CAP_SEGMENTS = 6;

// ---------------------------------------------------------------------------
// Gender Presentation Modifiers
// ---------------------------------------------------------------------------

interface PresentationModifiers {
  shoulderScale: number;
  hipScale: number;
  waistScale: number;
  chestScale: number;
  armRadiusScale: number;
  legRadiusScale: number;
  torsoTaper: number; // >1 = wider shoulders relative to hips
}

const PRESENTATION_MODIFIERS: Record<string, PresentationModifiers> = {
  masculine: {
    shoulderScale: 1.1,
    hipScale: 0.92,
    waistScale: 0.95,
    chestScale: 1.05,
    armRadiusScale: 1.1,
    legRadiusScale: 1.0,
    torsoTaper: 1.15,
  },
  feminine: {
    shoulderScale: 0.92,
    hipScale: 1.1,
    waistScale: 0.88,
    chestScale: 1.0,
    armRadiusScale: 0.9,
    legRadiusScale: 1.05,
    torsoTaper: 0.88,
  },
  neutral: {
    shoulderScale: 1.0,
    hipScale: 1.0,
    waistScale: 1.0,
    chestScale: 1.0,
    armRadiusScale: 1.0,
    legRadiusScale: 1.0,
    torsoTaper: 1.0,
  },
};

// ---------------------------------------------------------------------------
// Skeleton Builder
// ---------------------------------------------------------------------------

/**
 * Build a Mixamo-compatible bone hierarchy for the humanoid body.
 *
 * Bone names follow the Mixamo convention so animations from Mixamo
 * can be retargeted directly.
 *
 * Hierarchy:
 *   Hips
 *   ├── Spine
 *   │   ├── Spine1 (chest)
 *   │   │   ├── Neck
 *   │   │   │   └── Head
 *   │   │   ├── LeftShoulder
 *   │   │   │   └── LeftArm
 *   │   │   │       └── LeftForeArm
 *   │   │   │           └── LeftHand
 *   │   │   └── RightShoulder
 *   │   │       └── RightArm
 *   │   │           └── RightForeArm
 *   │   │               └── RightHand
 *   ├── LeftUpLeg
 *   │   └── LeftLeg
 *   │       └── LeftFoot
 *   └── RightUpLeg
 *       └── RightLeg
 *           └── RightFoot
 */
function buildSkeleton(
  heightScale: number,
  mods: PresentationModifiers,
  shoulderParam: number,
  hipParam: number,
): { rootBone: Bone; allBones: Bone[]; namedBones: BodyResult['bones'] } {
  const s = heightScale;

  // Helper to create and name a bone
  const makeBone = (name: string, x: number, y: number, z: number): Bone => {
    const bone = new Bone();
    bone.name = name;
    bone.position.set(x, y, z);
    return bone;
  };

  // Effective shoulder and hip widths
  const shoulderHalf =
    (BASE.shoulderWidth / 2) * s * mods.shoulderScale * (1 + shoulderParam * 0.15);
  const hipHalf =
    (BASE.hipWidth / 2) * s * mods.hipScale * (1 + hipParam * 0.15);

  // ── Build bone hierarchy ──

  const hips = makeBone('mixamorigHips', 0, BASE.upperLegLength * s + BASE.lowerLegLength * s + BASE.footHeight * s * 0.5, 0);
  const spine = makeBone('mixamorigSpine', 0, BASE.torsoLength * s * 0.33, 0);
  const spine1 = makeBone('mixamorigSpine1', 0, BASE.torsoLength * s * 0.33, 0);
  const neck = makeBone('mixamorigNeck', 0, BASE.torsoLength * s * 0.34, 0);
  const head = makeBone('mixamorigHead', 0, BASE.neckLength * s, 0);

  const leftShoulder = makeBone('mixamorigLeftShoulder', shoulderHalf * 0.3, 0, 0);
  const leftArm = makeBone('mixamorigLeftArm', shoulderHalf * 0.7, 0, 0);
  const leftForeArm = makeBone('mixamorigLeftForeArm', BASE.upperArmLength * s, 0, 0);
  const leftHand = makeBone('mixamorigLeftHand', BASE.lowerArmLength * s, 0, 0);

  const rightShoulder = makeBone('mixamorigRightShoulder', -shoulderHalf * 0.3, 0, 0);
  const rightArm = makeBone('mixamorigRightArm', -shoulderHalf * 0.7, 0, 0);
  const rightForeArm = makeBone('mixamorigRightForeArm', -BASE.upperArmLength * s, 0, 0);
  const rightHand = makeBone('mixamorigRightHand', -BASE.lowerArmLength * s, 0, 0);

  const leftUpLeg = makeBone('mixamorigLeftUpLeg', hipHalf, 0, 0);
  const leftLeg = makeBone('mixamorigLeftLeg', 0, -BASE.upperLegLength * s, 0);
  const leftFoot = makeBone('mixamorigLeftFoot', 0, -BASE.lowerLegLength * s, 0);

  const rightUpLeg = makeBone('mixamorigRightUpLeg', -hipHalf, 0, 0);
  const rightLeg = makeBone('mixamorigRightLeg', 0, -BASE.upperLegLength * s, 0);
  const rightFoot = makeBone('mixamorigRightFoot', 0, -BASE.lowerLegLength * s, 0);

  // Assemble hierarchy
  hips.add(spine);
  spine.add(spine1);
  spine1.add(neck);
  neck.add(head);

  spine1.add(leftShoulder);
  leftShoulder.add(leftArm);
  leftArm.add(leftForeArm);
  leftForeArm.add(leftHand);

  spine1.add(rightShoulder);
  rightShoulder.add(rightArm);
  rightArm.add(rightForeArm);
  rightForeArm.add(rightHand);

  hips.add(leftUpLeg);
  leftUpLeg.add(leftLeg);
  leftLeg.add(leftFoot);

  hips.add(rightUpLeg);
  rightUpLeg.add(rightLeg);
  rightLeg.add(rightFoot);

  // Collect all bones in order (index = bone index for skinning)
  const allBones = [
    hips,           // 0
    spine,          // 1
    spine1,         // 2
    neck,           // 3
    head,           // 4
    leftShoulder,   // 5
    leftArm,        // 6
    leftForeArm,    // 7
    leftHand,       // 8
    rightShoulder,  // 9
    rightArm,       // 10
    rightForeArm,   // 11
    rightHand,      // 12
    leftUpLeg,      // 13
    leftLeg,        // 14
    leftFoot,       // 15
    rightUpLeg,     // 16
    rightLeg,       // 17
    rightFoot,      // 18
  ];

  const namedBones: BodyResult['bones'] = {
    head,
    neck,
    spine,
    hips,
    leftShoulder,
    rightShoulder,
    leftHand,
    rightHand,
    leftFoot,
    rightFoot,
  };

  return { rootBone: hips, allBones, namedBones };
}

// ---------------------------------------------------------------------------
// Geometry Helpers
// ---------------------------------------------------------------------------

/** Bone index constants for skinning assignment */
const BONE_IDX = {
  HIPS: 0,
  SPINE: 1,
  SPINE1: 2,
  NECK: 3,
  HEAD: 4,
  L_SHOULDER: 5,
  L_ARM: 6,
  L_FOREARM: 7,
  L_HAND: 8,
  R_SHOULDER: 9,
  R_ARM: 10,
  R_FOREARM: 11,
  R_HAND: 12,
  L_UPLEG: 13,
  L_LEG: 14,
  L_FOOT: 15,
  R_UPLEG: 16,
  R_LEG: 17,
  R_FOOT: 18,
} as const;

/**
 * Assign uniform bone weights to all vertices of a geometry.
 * Each vertex gets weight 1.0 on the primary bone and 0 on up to 3 others.
 */
function assignBoneWeights(
  geom: BufferGeometry,
  primaryBone: number,
  secondaryBone?: number,
  blendRatio: number = 0.0,
): void {
  const vertexCount = geom.getAttribute('position').count;
  const skinIndices = new Float32Array(vertexCount * 4);
  const skinWeights = new Float32Array(vertexCount * 4);

  const primaryWeight = 1.0 - blendRatio;
  const secondaryWeight = blendRatio;

  for (let i = 0; i < vertexCount; i++) {
    const offset = i * 4;
    skinIndices[offset] = primaryBone;
    skinIndices[offset + 1] = secondaryBone ?? 0;
    skinIndices[offset + 2] = 0;
    skinIndices[offset + 3] = 0;

    skinWeights[offset] = primaryWeight;
    skinWeights[offset + 1] = secondaryWeight;
    skinWeights[offset + 2] = 0;
    skinWeights[offset + 3] = 0;
  }

  geom.setAttribute('skinIndex', new Float32BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new Float32BufferAttribute(skinWeights, 4));
}

/**
 * Assign blended bone weights based on vertex Y position within a limb segment.
 * Vertices near the top blend toward the parent bone, vertices near the bottom
 * blend toward the child bone.
 */
function assignGradientBoneWeights(
  geom: BufferGeometry,
  parentBone: number,
  childBone: number,
  yMin: number,
  yMax: number,
): void {
  const pos = geom.getAttribute('position');
  const vertexCount = pos.count;
  const skinIndices = new Float32Array(vertexCount * 4);
  const skinWeights = new Float32Array(vertexCount * 4);

  for (let i = 0; i < vertexCount; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, (y - yMin) / (yMax - yMin)));
    // t=0 at bottom (child), t=1 at top (parent)
    const parentWeight = t;
    const childWeight = 1 - t;

    const offset = i * 4;
    skinIndices[offset] = parentBone;
    skinIndices[offset + 1] = childBone;
    skinIndices[offset + 2] = 0;
    skinIndices[offset + 3] = 0;

    skinWeights[offset] = parentWeight;
    skinWeights[offset + 1] = childWeight;
    skinWeights[offset + 2] = 0;
    skinWeights[offset + 3] = 0;
  }

  geom.setAttribute('skinIndex', new Float32BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new Float32BufferAttribute(skinWeights, 4));
}

/**
 * Create a tapered cylinder geometry for the torso.
 * Top radius differs from bottom radius to create natural body shape.
 */
function createTaperedTorso(
  topRadiusX: number,
  topRadiusZ: number,
  bottomRadiusX: number,
  bottomRadiusZ: number,
  height: number,
  waistRadiusX: number,
  waistRadiusZ: number,
): BufferGeometry {
  // Build torso as two cylinder sections: lower (hips→waist) and upper (waist→shoulders)
  const segments = RADIAL_SEGMENTS;
  const verticalSegments = 8;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let row = 0; row <= verticalSegments; row++) {
    const t = row / verticalSegments; // 0 = bottom (hips), 1 = top (shoulders)
    const y = -height / 2 + t * height;

    // Interpolate radius: bottom → waist (t=0.4) → top
    let radiusX: number;
    let radiusZ: number;
    if (t < 0.4) {
      const lt = t / 0.4;
      radiusX = bottomRadiusX + (waistRadiusX - bottomRadiusX) * lt;
      radiusZ = bottomRadiusZ + (waistRadiusZ - bottomRadiusZ) * lt;
    } else {
      const lt = (t - 0.4) / 0.6;
      radiusX = waistRadiusX + (topRadiusX - waistRadiusX) * lt;
      radiusZ = waistRadiusZ + (topRadiusZ - waistRadiusZ) * lt;
    }

    for (let col = 0; col <= segments; col++) {
      const theta = (col / segments) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const px = cosT * radiusX;
      const pz = sinT * radiusZ;

      positions.push(px, y, pz);

      // Approximate normal
      const nx = cosT / radiusX;
      const nz = sinT / radiusZ;
      const len = Math.sqrt(nx * nx + nz * nz);
      normals.push(nx / len, 0, nz / len);

      uvs.push(col / segments, t);
    }
  }

  // Build indices
  for (let row = 0; row < verticalSegments; row++) {
    for (let col = 0; col < segments; col++) {
      const a = row * (segments + 1) + col;
      const b = a + 1;
      const c = a + (segments + 1);
      const d = c + 1;

      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geom = new BufferGeometry();
  geom.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

// ---------------------------------------------------------------------------
// Resolved Config
// ---------------------------------------------------------------------------

interface ResolvedBody {
  heightScale: number;
  buildScale: number;
  shoulderParam: number;
  hipParam: number;
  muscleScale: number;
  mods: PresentationModifiers;
  skinColor: Color;
}

function resolveConfig(config?: BodyConfig): ResolvedBody {
  const presentation = config?.presentation ?? 'neutral';
  const mods = PRESENTATION_MODIFIERS[presentation];

  const heightScale = config?.height ?? 1.0;
  const buildScale = 1.0 + ((config?.build ?? 0.5) - 0.5) * 0.4; // 0.8 to 1.2
  const shoulderParam = config?.shoulders ?? 0;
  const hipParam = config?.hips ?? 0;
  const muscleScale = 1.0 + (config?.musculature ?? 0) * 0.2; // 1.0 to 1.2
  const skinColor = config?.skinColor ?? new Color(0.76, 0.60, 0.50);

  return { heightScale, buildScale, shoulderParam, hipParam, muscleScale, mods, skinColor };
}

// ---------------------------------------------------------------------------
// Main Generator
// ---------------------------------------------------------------------------

/**
 * Generate a procedural humanoid body mesh with a Mixamo-compatible skeleton.
 *
 * The body is constructed from primitive geometries (capsules, cylinders, boxes)
 * positioned at anatomically correct locations and skinned to a bone hierarchy.
 *
 * Usage:
 * ```typescript
 * const body = generateBodyMesh({ height: 1.0, build: 0.5, presentation: 'neutral' });
 * scene.add(body.mesh);
 *
 * // Attach FLAME head to the head bone
 * body.bones.head.add(flameHeadMesh);
 *
 * // Attach clothing
 * body.bones.spine.add(clothingMesh);
 * ```
 *
 * @param config  Body configuration parameters
 * @returns       BodyResult with mesh, skeleton, named bones, and dispose function
 */
export function generateBodyMesh(config?: BodyConfig): BodyResult {
  const rc = resolveConfig(config);
  const s = rc.heightScale;
  const b = rc.buildScale;
  const m = rc.muscleScale;
  const mods = rc.mods;

  // ── Build skeleton ──

  const { rootBone, allBones, namedBones } = buildSkeleton(
    s, mods, rc.shoulderParam, rc.hipParam,
  );

  // Calculate world positions for bone joints (needed for geometry placement)
  rootBone.updateWorldMatrix(true, true);

  // ── Compute dimensions ──

  const shoulderHalf = (BASE.shoulderWidth / 2) * s * mods.shoulderScale * (1 + rc.shoulderParam * 0.15);
  const hipHalf = (BASE.hipWidth / 2) * s * mods.hipScale * (1 + rc.hipParam * 0.15);
  const waistHalf = (BASE.waistWidth / 2) * s * mods.waistScale * b;
  const torsoLen = BASE.torsoLength * s;
  const torsoDepthHalf = (BASE.torsoDepth / 2) * s * b;
  const neckLen = BASE.neckLength * s;
  const neckR = BASE.neckRadius * s * b;
  const upperArmLen = BASE.upperArmLength * s;
  const lowerArmLen = BASE.lowerArmLength * s;
  const armR = BASE.armRadius * s * m * mods.armRadiusScale * b;
  const upperLegLen = BASE.upperLegLength * s;
  const lowerLegLen = BASE.lowerLegLength * s;
  const legR = BASE.legRadius * s * m * mods.legRadiusScale * b;

  // Hips Y position (pelvis center)
  const hipsY = upperLegLen + lowerLegLen + BASE.footHeight * s * 0.5;

  // ── Generate body part geometries ──

  const bodyParts: BufferGeometry[] = [];

  // --- Torso ---
  const torso = createTaperedTorso(
    shoulderHalf * 0.85,       // top X
    torsoDepthHalf,            // top Z
    hipHalf * 0.85,            // bottom X
    torsoDepthHalf * 0.9,      // bottom Z
    torsoLen,                  // height
    waistHalf * 0.85,          // waist X
    torsoDepthHalf * 0.85,     // waist Z
  );
  // Position torso so bottom aligns with hips bone
  torso.translate(0, hipsY + torsoLen / 2, 0);
  assignGradientBoneWeights(torso, BONE_IDX.SPINE1, BONE_IDX.HIPS, hipsY, hipsY + torsoLen);
  bodyParts.push(torso);

  // --- Neck ---
  const neckGeom = new CylinderGeometry(
    neckR * 0.85, neckR, neckLen, RADIAL_SEGMENTS, HEIGHT_SEGMENTS,
  );
  const neckY = hipsY + torsoLen;
  neckGeom.translate(0, neckY + neckLen / 2, 0);
  assignBoneWeights(neckGeom, BONE_IDX.NECK, BONE_IDX.SPINE1, 0.2);
  bodyParts.push(neckGeom);

  // --- Left Upper Arm ---
  const lUpperArm = new CapsuleGeometry(armR, upperArmLen - armR * 2, CAP_SEGMENTS, RADIAL_SEGMENTS);
  lUpperArm.rotateZ(Math.PI / 2); // Orient horizontally
  const armY = hipsY + torsoLen; // Shoulder height
  lUpperArm.translate(shoulderHalf + upperArmLen / 2, armY, 0);
  assignGradientBoneWeights(lUpperArm, BONE_IDX.L_ARM, BONE_IDX.L_FOREARM,
    // Use X axis for gradient since arm is horizontal
    shoulderHalf, shoulderHalf + upperArmLen);
  bodyParts.push(lUpperArm);

  // --- Left Lower Arm ---
  const lLowerArm = new CapsuleGeometry(armR * 0.85, lowerArmLen - armR * 2, CAP_SEGMENTS, RADIAL_SEGMENTS);
  lLowerArm.rotateZ(Math.PI / 2);
  lLowerArm.translate(shoulderHalf + upperArmLen + lowerArmLen / 2, armY, 0);
  assignBoneWeights(lLowerArm, BONE_IDX.L_FOREARM, BONE_IDX.L_HAND, 0.15);
  bodyParts.push(lLowerArm);

  // --- Left Hand ---
  const lHand = new BoxGeometry(
    BASE.handWidth * s, BASE.handHeight * s, BASE.handDepth * s,
  );
  lHand.translate(shoulderHalf + upperArmLen + lowerArmLen + BASE.handWidth * s / 2, armY, 0);
  assignBoneWeights(lHand, BONE_IDX.L_HAND);
  bodyParts.push(lHand);

  // --- Right Upper Arm (mirror) ---
  const rUpperArm = new CapsuleGeometry(armR, upperArmLen - armR * 2, CAP_SEGMENTS, RADIAL_SEGMENTS);
  rUpperArm.rotateZ(-Math.PI / 2);
  rUpperArm.translate(-shoulderHalf - upperArmLen / 2, armY, 0);
  assignBoneWeights(rUpperArm, BONE_IDX.R_ARM, BONE_IDX.R_FOREARM, 0.15);
  bodyParts.push(rUpperArm);

  // --- Right Lower Arm ---
  const rLowerArm = new CapsuleGeometry(armR * 0.85, lowerArmLen - armR * 2, CAP_SEGMENTS, RADIAL_SEGMENTS);
  rLowerArm.rotateZ(-Math.PI / 2);
  rLowerArm.translate(-shoulderHalf - upperArmLen - lowerArmLen / 2, armY, 0);
  assignBoneWeights(rLowerArm, BONE_IDX.R_FOREARM, BONE_IDX.R_HAND, 0.15);
  bodyParts.push(rLowerArm);

  // --- Right Hand ---
  const rHand = new BoxGeometry(
    BASE.handWidth * s, BASE.handHeight * s, BASE.handDepth * s,
  );
  rHand.translate(-shoulderHalf - upperArmLen - lowerArmLen - BASE.handWidth * s / 2, armY, 0);
  assignBoneWeights(rHand, BONE_IDX.R_HAND);
  bodyParts.push(rHand);

  // --- Left Upper Leg ---
  const lUpperLeg = new CapsuleGeometry(legR, upperLegLen - legR * 2, CAP_SEGMENTS, RADIAL_SEGMENTS);
  lUpperLeg.translate(hipHalf, hipsY - upperLegLen / 2, 0);
  assignGradientBoneWeights(lUpperLeg, BONE_IDX.L_UPLEG, BONE_IDX.L_LEG,
    hipsY - upperLegLen, hipsY);
  bodyParts.push(lUpperLeg);

  // --- Left Lower Leg ---
  const lLowerLeg = new CapsuleGeometry(legR * 0.85, lowerLegLen - legR * 2, CAP_SEGMENTS, RADIAL_SEGMENTS);
  lLowerLeg.translate(hipHalf, hipsY - upperLegLen - lowerLegLen / 2, 0);
  assignGradientBoneWeights(lLowerLeg, BONE_IDX.L_LEG, BONE_IDX.L_FOOT,
    hipsY - upperLegLen - lowerLegLen, hipsY - upperLegLen);
  bodyParts.push(lLowerLeg);

  // --- Left Foot ---
  const lFoot = new BoxGeometry(
    BASE.footWidth * s * b, BASE.footHeight * s, BASE.footDepth * s,
  );
  lFoot.translate(hipHalf, BASE.footHeight * s / 2, BASE.footDepth * s * 0.2);
  assignBoneWeights(lFoot, BONE_IDX.L_FOOT);
  bodyParts.push(lFoot);

  // --- Right Upper Leg ---
  const rUpperLeg = new CapsuleGeometry(legR, upperLegLen - legR * 2, CAP_SEGMENTS, RADIAL_SEGMENTS);
  rUpperLeg.translate(-hipHalf, hipsY - upperLegLen / 2, 0);
  assignGradientBoneWeights(rUpperLeg, BONE_IDX.R_UPLEG, BONE_IDX.R_LEG,
    hipsY - upperLegLen, hipsY);
  bodyParts.push(rUpperLeg);

  // --- Right Lower Leg ---
  const rLowerLeg = new CapsuleGeometry(legR * 0.85, lowerLegLen - legR * 2, CAP_SEGMENTS, RADIAL_SEGMENTS);
  rLowerLeg.translate(-hipHalf, hipsY - upperLegLen - lowerLegLen / 2, 0);
  assignGradientBoneWeights(rLowerLeg, BONE_IDX.R_LEG, BONE_IDX.R_FOOT,
    hipsY - upperLegLen - lowerLegLen, hipsY - upperLegLen);
  bodyParts.push(rLowerLeg);

  // --- Right Foot ---
  const rFoot = new BoxGeometry(
    BASE.footWidth * s * b, BASE.footHeight * s, BASE.footDepth * s,
  );
  rFoot.translate(-hipHalf, BASE.footHeight * s / 2, BASE.footDepth * s * 0.2);
  assignBoneWeights(rFoot, BONE_IDX.R_FOOT);
  bodyParts.push(rFoot);

  // ── Merge all body parts into a single geometry ──

  const mergedGeom = mergeGeometries(bodyParts, false);
  if (!mergedGeom) {
    throw new Error('Failed to merge body part geometries');
  }

  // Clean up individual geometries
  for (const g of bodyParts) g.dispose();

  mergedGeom.computeVertexNormals();
  mergedGeom.computeBoundingBox();
  mergedGeom.computeBoundingSphere();

  // ── Create material ──

  const material = new MeshStandardMaterial({
    color: rc.skinColor,
    roughness: 0.6,
    metalness: 0.0,
    flatShading: false,
  });

  // ── Create skinned mesh ──

  const skeleton = new Skeleton(allBones);
  const mesh = new SkinnedMesh(mergedGeom, material);
  mesh.name = 'AvatarBody';
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  mesh.add(rootBone);
  mesh.bind(skeleton);

  // ── Update function for live slider adjustments ──

  const updateConfig = (newConfig: BodyConfig): void => {
    const nr = resolveConfig(newConfig);

    // Update skin color
    material.color.copy(nr.skinColor);

    // Update bone scales to approximate body shape changes.
    // Full geometry regeneration is expensive so we use bone scaling
    // for interactive updates and regenerate only on final confirmation.
    const nm = nr.mods;
    const ns = nr.heightScale;
    const nb = nr.buildScale;
    const nmuscle = nr.muscleScale;

    // Scale hips bone for overall height
    namedBones.hips.scale.setScalar(ns / s);

    // Shoulder width via shoulder bone scale
    const newShoulderScale = nm.shoulderScale * (1 + nr.shoulderParam * 0.15);
    const oldShoulderScale = mods.shoulderScale * (1 + rc.shoulderParam * 0.15);
    const shoulderRatio = newShoulderScale / oldShoulderScale;
    namedBones.leftShoulder.scale.x = shoulderRatio;
    namedBones.rightShoulder.scale.x = shoulderRatio;

    // Build affects torso scale
    namedBones.spine.scale.set(nb / b, 1, nb / b);
  };

  // ── Dispose function ──

  const dispose = (): void => {
    mergedGeom.dispose();
    material.dispose();
    mesh.clear();
  };

  return {
    mesh,
    skeleton,
    bones: namedBones,
    updateConfig,
    dispose,
  };
}

// ---------------------------------------------------------------------------
// Utility: Map BodySliders params to BodyConfig
// ---------------------------------------------------------------------------

/**
 * Convert BodySliders BodyParams (UI-facing, using cm and -1..1 ranges)
 * to BodyConfig (generator-facing, using scale factors).
 */
export function bodyParamsToConfig(params: {
  height: number;
  weight: number;
  shoulders: number;
  hips: number;
  chest: number;
  waist: number;
  arms: number;
  legs: number;
}): BodyConfig {
  return {
    height: params.height / 170, // Normalize: 170cm = 1.0
    build: params.weight,
    shoulders: params.shoulders,
    hips: params.hips,
    musculature: Math.max(0, params.chest), // Map chest to musculature when positive
    presentation: 'neutral',
  };
}
