/**
 * BVH Exporter — Pure TypeScript BioVision Hierarchy animation export.
 *
 * Converts a Three.js Skeleton + AnimationClip into the BVH text format,
 * which is the standard interchange format for motion capture data and is
 * supported by Blender, Maya, MotionBuilder, Unity, and Unreal Engine.
 *
 * BVH format:
 *   HIERARCHY — recursive bone tree with OFFSET and CHANNELS
 *   MOTION    — frame count, frame time, one line of channel values per frame
 *
 * The bone naming follows the Mixamo convention used throughout the Morphaze
 * pipeline (see packages/server/src/export/mixamo-rig.ts).
 */

import type {
  Skeleton,
  AnimationClip,
  Bone,
  KeyframeTrack,
} from 'three';
import { Quaternion as ThreeQuaternion, Euler as ThreeEuler } from 'three';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface BVHExportOptions {
  /** Frames per second for sampling the animation. Default: 30 */
  fps?: number;
  /** Scale factor applied to bone offsets (useful for unit conversion). Default: 1.0 */
  scale?: number;
  /** Rotation order for Euler angles in the BVH output. Default: 'ZYX' */
  rotationOrder?: 'ZYX' | 'XYZ' | 'YZX' | 'ZXY' | 'XZY' | 'YXZ';
}

interface BoneNode {
  bone: Bone;
  name: string;
  offset: [number, number, number];
  children: BoneNode[];
  isRoot: boolean;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Build a tree of BoneNode from a Three.js Skeleton.
 * The skeleton's bones array may not be in parent-first order,
 * so we reconstruct the hierarchy from bone.parent references.
 */
function buildBoneTree(skeleton: Skeleton, scale: number): BoneNode[] {
  const boneSet = new Set(skeleton.bones);
  const nodeMap = new Map<Bone, BoneNode>();

  // Create nodes
  for (const bone of skeleton.bones) {
    nodeMap.set(bone, {
      bone,
      name: sanitizeBoneName(bone.name),
      offset: [
        bone.position.x * scale,
        bone.position.y * scale,
        bone.position.z * scale,
      ],
      children: [],
      isRoot: false,
    });
  }

  // Wire parent-child relationships
  const roots: BoneNode[] = [];
  for (const bone of skeleton.bones) {
    const node = nodeMap.get(bone)!;
    const parentBone = bone.parent;

    if (parentBone && boneSet.has(parentBone as Bone)) {
      const parentNode = nodeMap.get(parentBone as Bone)!;
      parentNode.children.push(node);
    } else {
      node.isRoot = true;
      roots.push(node);
    }
  }

  return roots;
}

/**
 * Sanitize bone name for BVH compatibility.
 * BVH names must not contain spaces or special characters.
 */
function sanitizeBoneName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_:-]/g, '_');
}

/**
 * Write the HIERARCHY section for a single bone node (recursive).
 */
function writeHierarchy(
  node: BoneNode,
  depth: number,
  lines: string[],
  rotationOrder: string,
): void {
  const indent = '  '.repeat(depth);
  const keyword = node.isRoot ? 'ROOT' : 'JOINT';

  lines.push(`${indent}${keyword} ${node.name}`);
  lines.push(`${indent}{`);
  lines.push(
    `${indent}  OFFSET ${node.offset[0].toFixed(6)} ${node.offset[1].toFixed(6)} ${node.offset[2].toFixed(6)}`,
  );

  if (node.isRoot) {
    // Root joints have 6 channels: 3 position + 3 rotation
    lines.push(
      `${indent}  CHANNELS 6 Xposition Yposition Zposition ${formatRotationChannels(rotationOrder)}`,
    );
  } else {
    // Non-root joints have 3 rotation channels only
    lines.push(
      `${indent}  CHANNELS 3 ${formatRotationChannels(rotationOrder)}`,
    );
  }

  if (node.children.length === 0) {
    // End site for leaf bones
    lines.push(`${indent}  End Site`);
    lines.push(`${indent}  {`);
    lines.push(`${indent}    OFFSET 0.000000 0.000000 0.000000`);
    lines.push(`${indent}  }`);
  } else {
    for (const child of node.children) {
      writeHierarchy(child, depth + 1, lines, rotationOrder);
    }
  }

  lines.push(`${indent}}`);
}

/**
 * Format rotation channel names for the given Euler order.
 */
function formatRotationChannels(order: string): string {
  const channelMap: Record<string, string> = {
    X: 'Xrotation',
    Y: 'Yrotation',
    Z: 'Zrotation',
  };
  // BVH lists channels in the order they are applied (outermost first)
  return order
    .split('')
    .map((axis) => channelMap[axis])
    .join(' ');
}

/**
 * Flatten the bone tree into a depth-first ordered list matching
 * the BVH channel order in the HIERARCHY section.
 */
function flattenBoneTree(roots: BoneNode[]): BoneNode[] {
  const result: BoneNode[] = [];

  function walk(node: BoneNode): void {
    result.push(node);
    for (const child of node.children) {
      walk(child);
    }
  }

  for (const root of roots) {
    walk(root);
  }
  return result;
}

/**
 * Find the keyframe track for a given bone name and property.
 * Three.js track names follow the pattern: "boneName.property"
 */
function findTrack(
  clip: AnimationClip,
  boneName: string,
  property: string,
): KeyframeTrack | null {
  // Try exact match first, then match without the sanitization
  for (const track of clip.tracks) {
    const trackBoneName = track.name.split('.')[0];
    const trackProperty = track.name.split('.').slice(1).join('.');
    if (trackBoneName === boneName && trackProperty === property) {
      return track;
    }
  }
  return null;
}

/**
 * Interpolate a value from a keyframe track at the given time.
 * Returns the interpolated values as an array.
 */
function sampleTrack(
  track: KeyframeTrack,
  time: number,
  valueSize: number,
): number[] {
  const times = track.times as unknown as number[];
  const values = track.values as unknown as number[];

  // Clamp time to track range
  if (time <= times[0]) {
    return Array.from(values.slice(0, valueSize));
  }
  if (time >= times[times.length - 1]) {
    return Array.from(values.slice(values.length - valueSize));
  }

  // Find surrounding keyframes
  let i = 0;
  while (i < times.length - 1 && times[i + 1] < time) {
    i++;
  }

  const t0 = times[i];
  const t1 = times[i + 1];
  const alpha = (time - t0) / (t1 - t0);

  // Linear interpolation
  const result: number[] = [];
  for (let j = 0; j < valueSize; j++) {
    const v0 = values[i * valueSize + j];
    const v1 = values[(i + 1) * valueSize + j];
    result.push(v0 + (v1 - v0) * alpha);
  }
  return result;
}

/**
 * Convert a quaternion (from Three.js track data) to Euler angles in degrees.
 */
function quaternionToEulerDegrees(
  qx: number,
  qy: number,
  qz: number,
  qw: number,
  order: string,
): number[] {
  const q = new ThreeQuaternion(qx, qy, qz, qw).normalize();
  const euler = new ThreeEuler().setFromQuaternion(q, order as import("three").EulerOrder);

  const RAD2DEG = 180 / Math.PI;
  // Return in the order matching the BVH channel layout
  const components: Record<string, number> = {
    X: euler.x * RAD2DEG,
    Y: euler.y * RAD2DEG,
    Z: euler.z * RAD2DEG,
  };

  return order.split('').map((axis) => components[axis]);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Export a Three.js Skeleton and AnimationClip to BVH text format.
 *
 * @param skeleton - The Three.js Skeleton containing the bone hierarchy
 * @param clip - The AnimationClip to sample for motion data
 * @param options - Export configuration
 * @returns BVH-formatted string ready to write to a .bvh file
 *
 * @example
 * ```ts
 * const bvhText = exportBVH(avatar.skeleton, idleClip, { fps: 60 });
 * const blob = new Blob([bvhText], { type: 'text/plain' });
 * ```
 */
export function exportBVH(
  skeleton: Skeleton,
  clip: AnimationClip,
  options: BVHExportOptions = {},
): string {
  const {
    fps = 30,
    scale = 1.0,
    rotationOrder = 'ZYX',
  } = options;

  if (fps <= 0) {
    throw new Error('BVH export: fps must be positive');
  }

  // Build the bone hierarchy tree
  const roots = buildBoneTree(skeleton, scale);
  if (roots.length === 0) {
    throw new Error('BVH export: skeleton has no bones');
  }

  // --- HIERARCHY section ---
  const lines: string[] = ['HIERARCHY'];
  for (const root of roots) {
    writeHierarchy(root, 0, lines, rotationOrder);
  }

  // --- MOTION section ---
  const frameTime = 1 / fps;
  const frameCount = Math.max(1, Math.ceil(clip.duration * fps));
  const orderedBones = flattenBoneTree(roots);

  lines.push('MOTION');
  lines.push(`Frames: ${frameCount}`);
  lines.push(`Frame Time: ${frameTime.toFixed(6)}`);

  // For each frame, sample every bone's channels
  for (let frame = 0; frame < frameCount; frame++) {
    const time = frame * frameTime;
    const frameValues: number[] = [];

    for (const node of orderedBones) {
      const originalName = node.bone.name;

      if (node.isRoot) {
        // Root: 3 position channels + 3 rotation channels
        const posTrack = findTrack(clip, originalName, 'position');
        if (posTrack) {
          const pos = sampleTrack(posTrack, time, 3);
          frameValues.push(pos[0] * scale, pos[1] * scale, pos[2] * scale);
        } else {
          frameValues.push(
            node.offset[0],
            node.offset[1],
            node.offset[2],
          );
        }
      }

      // Rotation channels (all bones)
      const quatTrack = findTrack(clip, originalName, 'quaternion');
      if (quatTrack) {
        const quat = sampleTrack(quatTrack, time, 4);
        const eulerDeg = quaternionToEulerDegrees(
          quat[0],
          quat[1],
          quat[2],
          quat[3],
          rotationOrder,
        );
        frameValues.push(...eulerDeg);
      } else {
        // No rotation data for this bone at this frame — identity rotation
        frameValues.push(0, 0, 0);
      }
    }

    lines.push(frameValues.map((v) => v.toFixed(6)).join(' '));
  }

  return lines.join('\n') + '\n';
}
