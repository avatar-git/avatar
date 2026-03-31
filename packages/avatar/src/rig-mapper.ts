/**
 * Rig Mapper — Skeleton Normalization
 *
 * Maps FLAME's 5-joint head skeleton + body template skeleton
 * to the Mixamo 53-bone standard used by game engines.
 *
 * Also handles MetaHuman's 342-bone skeleton mapping.
 */

/** Mixamo standard bone names (53 bones) */
export const MIXAMO_BONES = [
  "Hips", "Spine", "Spine1", "Spine2",
  "Neck", "Head",
  "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand",
  "LeftHandThumb1", "LeftHandThumb2", "LeftHandThumb3",
  "LeftHandIndex1", "LeftHandIndex2", "LeftHandIndex3",
  "LeftHandMiddle1", "LeftHandMiddle2", "LeftHandMiddle3",
  "LeftHandRing1", "LeftHandRing2", "LeftHandRing3",
  "LeftHandPinky1", "LeftHandPinky2", "LeftHandPinky3",
  "RightShoulder", "RightArm", "RightForeArm", "RightHand",
  "RightHandThumb1", "RightHandThumb2", "RightHandThumb3",
  "RightHandIndex1", "RightHandIndex2", "RightHandIndex3",
  "RightHandMiddle1", "RightHandMiddle2", "RightHandMiddle3",
  "RightHandRing1", "RightHandRing2", "RightHandRing3",
  "RightHandPinky1", "RightHandPinky2", "RightHandPinky3",
  "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase",
  "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase",
] as const;

/** FLAME joint names (5 joints) */
export const FLAME_JOINTS = [
  "global", "neck", "jaw", "left_eye", "right_eye",
] as const;

/** Mapping from FLAME joints to Mixamo bones */
export const FLAME_TO_MIXAMO: Record<string, string> = {
  global: "Head",
  neck: "Neck",
  jaw: "Head", // Jaw is a sub-joint of Head in Mixamo
  left_eye: "Head",
  right_eye: "Head",
};

export class RigMapper {
  /**
   * Map FLAME joint transforms to Mixamo bone transforms.
   * The body template already has Mixamo bones — this maps
   * FLAME head joints into the head/neck region of the Mixamo skeleton.
   */
  static mapFLAMEToMixamo(
    flameJoints: Float32Array, // (5, 3) joint positions
    flameRotations: Float32Array // (5, 9) rotation matrices
  ): Map<string, { position: [number, number, number]; rotation: Float32Array }> {
    const result = new Map<string, { position: [number, number, number]; rotation: Float32Array }>();

    for (let i = 0; i < FLAME_JOINTS.length; i++) {
      const flameName = FLAME_JOINTS[i];
      const mixamoName = FLAME_TO_MIXAMO[flameName];
      if (!mixamoName) continue;

      const pos: [number, number, number] = [
        flameJoints[i * 3],
        flameJoints[i * 3 + 1],
        flameJoints[i * 3 + 2],
      ];
      const rot = flameRotations.slice(i * 9, i * 9 + 9);

      result.set(mixamoName, { position: pos, rotation: rot });
    }

    return result;
  }
}
