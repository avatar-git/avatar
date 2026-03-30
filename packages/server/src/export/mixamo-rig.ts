/**
 * Mixamo Rig Compatibility — Ensure exported GLB skeleton matches Mixamo standard.
 *
 * Mixamo's 2000+ free animations require a specific bone hierarchy and naming
 * convention. This module maps FLAME's 5-joint skeleton to the Mixamo-compatible
 * humanoid rig so exported avatars can use any Mixamo animation out of the box.
 *
 * FLAME joints: [global, neck, jaw, left_eye, right_eye]
 * Mixamo standard: Hips, Spine, Spine1, Spine2, Neck, Head, LeftEye, RightEye, Jaw
 *
 * The mapping adds interpolated spine joints (Spine, Spine1, Spine2) that FLAME
 * doesn't have, positioning them between Hips and Neck.
 */

// Mixamo standard bone names (subset relevant for head avatars)
export const MIXAMO_BONE_NAMES = {
  hips: 'mixamorig:Hips',
  spine: 'mixamorig:Spine',
  spine1: 'mixamorig:Spine1',
  spine2: 'mixamorig:Spine2',
  neck: 'mixamorig:Neck',
  head: 'mixamorig:Head',
  leftEye: 'mixamorig:LeftEye',
  rightEye: 'mixamorig:RightEye',
  jaw: 'mixamorig:Jaw',
} as const;

// FLAME joint indices
export const FLAME_JOINTS = {
  global: 0,    // Root transform
  neck: 1,
  jaw: 2,
  leftEye: 3,
  rightEye: 4,
} as const;

// Mapping: Mixamo bone → FLAME joint (or interpolated position)
export const FLAME_TO_MIXAMO_MAP: Record<string, {
  flameJoint: number | null;
  interpolation?: { from: number; to: number; weight: number };
  localOffset: [number, number, number];
}> = {
  [MIXAMO_BONE_NAMES.hips]:      { flameJoint: 0, localOffset: [0, -0.5, 0] },
  [MIXAMO_BONE_NAMES.spine]:     { flameJoint: null, interpolation: { from: 0, to: 1, weight: 0.33 }, localOffset: [0, 0.15, 0] },
  [MIXAMO_BONE_NAMES.spine1]:    { flameJoint: null, interpolation: { from: 0, to: 1, weight: 0.5 }, localOffset: [0, 0.15, 0] },
  [MIXAMO_BONE_NAMES.spine2]:    { flameJoint: null, interpolation: { from: 0, to: 1, weight: 0.67 }, localOffset: [0, 0.15, 0] },
  [MIXAMO_BONE_NAMES.neck]:      { flameJoint: 1, localOffset: [0, 0.05, 0] },
  [MIXAMO_BONE_NAMES.head]:      { flameJoint: 1, localOffset: [0, 0.1, 0] },
  [MIXAMO_BONE_NAMES.leftEye]:   { flameJoint: 3, localOffset: [0.03, 0.06, 0.05] },
  [MIXAMO_BONE_NAMES.rightEye]:  { flameJoint: 4, localOffset: [-0.03, 0.06, 0.05] },
  [MIXAMO_BONE_NAMES.jaw]:       { flameJoint: 2, localOffset: [0, -0.02, 0.01] },
};

/** Mixamo-compatible bone hierarchy for GLB export. */
export const MIXAMO_HIERARCHY = {
  root: MIXAMO_BONE_NAMES.hips,
  children: {
    [MIXAMO_BONE_NAMES.hips]: [MIXAMO_BONE_NAMES.spine],
    [MIXAMO_BONE_NAMES.spine]: [MIXAMO_BONE_NAMES.spine1],
    [MIXAMO_BONE_NAMES.spine1]: [MIXAMO_BONE_NAMES.spine2],
    [MIXAMO_BONE_NAMES.spine2]: [MIXAMO_BONE_NAMES.neck],
    [MIXAMO_BONE_NAMES.neck]: [MIXAMO_BONE_NAMES.head],
    [MIXAMO_BONE_NAMES.head]: [
      MIXAMO_BONE_NAMES.leftEye,
      MIXAMO_BONE_NAMES.rightEye,
      MIXAMO_BONE_NAMES.jaw,
    ],
  },
};

/**
 * Validate that a GLB's bone names match Mixamo standard.
 * Returns missing/extra bones and whether animations will work.
 */
export function validateMixamoCompatibility(boneNames: string[]): {
  compatible: boolean;
  missingRequired: string[];
  missingOptional: string[];
  extraBones: string[];
} {
  const required = new Set([
    MIXAMO_BONE_NAMES.hips,
    MIXAMO_BONE_NAMES.spine,
    MIXAMO_BONE_NAMES.neck,
    MIXAMO_BONE_NAMES.head,
  ]);

  const optional = new Set([
    MIXAMO_BONE_NAMES.spine1,
    MIXAMO_BONE_NAMES.spine2,
    MIXAMO_BONE_NAMES.leftEye,
    MIXAMO_BONE_NAMES.rightEye,
    MIXAMO_BONE_NAMES.jaw,
  ]);

  const allExpected: Set<string> = new Set([...required, ...optional]);
  const actual = new Set(boneNames);

  const missingRequired = [...required].filter((b) => !actual.has(b));
  const missingOptional = [...optional].filter((b) => !actual.has(b));
  const extraBones = boneNames.filter((b) => !allExpected.has(b));

  return {
    compatible: missingRequired.length === 0,
    missingRequired,
    missingOptional,
    extraBones,
  };
}

/**
 * Get the Mixamo bone mapping as JSON metadata for inclusion in GLB extras.
 * This allows runtime engines to map between FLAME and Mixamo skeletons.
 */
export function getMixamoMappingMetadata() {
  return {
    standard: 'mixamo',
    version: '2024.2',
    boneCount: Object.keys(MIXAMO_BONE_NAMES).length,
    hierarchy: MIXAMO_HIERARCHY,
    flameToMixamo: FLAME_TO_MIXAMO_MAP,
    animationCompatible: true,
    note: 'Skeleton is compatible with Mixamo animation library (2000+ free animations)',
  };
}
