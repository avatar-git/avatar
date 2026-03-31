/**
 * Morph Target Pruner — Strip MetaHuman's 700+ morph targets to 52 ARKit.
 *
 * MetaHumans ship with 669+ blendshapes (ARKit + correctives + CTRL shapes).
 * For web delivery, only the 52 Apple ARKit Face Tracking shapes are needed.
 * Pruning saves 2-4MB in the exported GLB.
 *
 * Usage:
 *   import { pruneToARKit52 } from './morph-target-pruner';
 *   pruneToARKit52(headMesh); // Modifies in place
 */

import type { Mesh, BufferGeometry, BufferAttribute, InterleavedBufferAttribute } from 'three';

// Canonical ARKit 52 blendshape names
const ARKIT_52 = new Set([
  'eyeBlinkLeft', 'eyeLookDownLeft', 'eyeLookInLeft', 'eyeLookOutLeft',
  'eyeLookUpLeft', 'eyeSquintLeft', 'eyeWideLeft',
  'eyeBlinkRight', 'eyeLookDownRight', 'eyeLookInRight', 'eyeLookOutRight',
  'eyeLookUpRight', 'eyeSquintRight', 'eyeWideRight',
  'jawForward', 'jawLeft', 'jawRight', 'jawOpen',
  'mouthClose', 'mouthFunnel', 'mouthPucker', 'mouthLeft', 'mouthRight',
  'mouthSmileLeft', 'mouthSmileRight', 'mouthFrownLeft', 'mouthFrownRight',
  'mouthDimpleLeft', 'mouthDimpleRight', 'mouthStretchLeft', 'mouthStretchRight',
  'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper',
  'mouthPressLeft', 'mouthPressRight', 'mouthLowerDownLeft', 'mouthLowerDownRight',
  'mouthUpperUpLeft', 'mouthUpperUpRight',
  'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight',
  'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight',
  'noseSneerLeft', 'noseSneerRight',
  'tongueOut',
]);

// Also accept UE5 "Face_" prefixed names
const ARKIT_52_PREFIXED = new Set(
  Array.from(ARKIT_52).map((name) => `Face_${name}`),
);

/**
 * Check if a morph target name matches an ARKit 52 blendshape.
 * Handles multiple naming conventions: raw, Face_ prefixed, lowercase.
 */
function isARKitShape(name: string): boolean {
  return ARKIT_52.has(name) || ARKIT_52_PREFIXED.has(name) || ARKIT_52.has(name.toLowerCase());
}

/**
 * Prune a mesh's morph targets to only the 52 ARKit blendshapes.
 *
 * @param mesh - The Three.js Mesh with morphTargetDictionary and morphAttributes
 * @returns { kept: number, removed: number, savedBytes: number }
 */
export function pruneToARKit52(mesh: Mesh): {
  kept: number;
  removed: number;
  savedBytes: number;
} {
  const geometry = mesh.geometry as BufferGeometry;
  const dict = mesh.morphTargetDictionary;
  const influences = mesh.morphTargetInfluences;

  if (!dict || !influences) {
    return { kept: 0, removed: 0, savedBytes: 0 };
  }

  const morphAttributes = geometry.morphAttributes;
  const keepIndices: number[] = [];
  const keepNames: string[] = [];
  let removedBytes = 0;

  // Identify which morph targets to keep
  for (const [name, index] of Object.entries(dict)) {
    if (isARKitShape(name)) {
      keepIndices.push(index);
      keepNames.push(name);
    } else {
      // Estimate size: position (3 floats × vertices) per removed target
      const posAttr = morphAttributes.position?.[index] as BufferAttribute | undefined;
      if (posAttr) {
        removedBytes += posAttr.array.byteLength;
      }
      const normAttr = morphAttributes.normal?.[index] as BufferAttribute | undefined;
      if (normAttr) {
        removedBytes += normAttr.array.byteLength;
      }
    }
  }

  // Rebuild morph attributes with only kept targets
  for (const key of Object.keys(morphAttributes)) {
    const attrs = morphAttributes as Record<string, (BufferAttribute | InterleavedBufferAttribute)[]>;
    const oldArray = attrs[key] as BufferAttribute[];
    attrs[key] = keepIndices.map((i) => oldArray[i]).filter(Boolean);
  }

  // Rebuild dictionary and influences
  const newDict: Record<string, number> = {};
  const newInfluences: number[] = [];
  for (let i = 0; i < keepNames.length; i++) {
    newDict[keepNames[i]] = i;
    newInfluences.push(influences[keepIndices[i]] ?? 0);
  }

  mesh.morphTargetDictionary = newDict;
  mesh.morphTargetInfluences = newInfluences;

  const removed = Object.keys(dict).length - keepNames.length;
  return {
    kept: keepNames.length,
    removed,
    savedBytes: removedBytes,
  };
}

/** Get the canonical ARKit 52 blendshape name set. */
export function getARKit52Names(): string[] {
  return Array.from(ARKIT_52);
}
