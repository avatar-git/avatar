/**
 * Procedural Teeth & Tongue Generator — Mouth Interior Geometry for FLAME
 *
 * FLAME (Faces Learned with an Articulated Model and Expressions) provides
 * only the outer facial surface — there is no mouth interior. When the jaw
 * opens (jawOpen blendshape), the interior is empty black void.
 *
 * This module generates procedural geometry to fill that cavity:
 * - Upper dental arch (14 teeth: 4 incisors, 2 canines, 4 premolars, 4 molars)
 * - Lower dental arch (same layout, slightly smaller)
 * - Upper & lower gum arches connecting teeth to FLAME jaw edges
 * - Tongue (rounded ellipsoid positioned behind lower teeth)
 *
 * The geometry is designed to be parented to the FLAME skeleton:
 * - Upper teeth + upper gums: fixed relative to the skull (root bone)
 * - Lower teeth + lower gums + tongue: parented to jaw bone (joint index 1)
 *
 * Covers items: #251 (mouth interior), #283 (PBR materials)
 */

import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  Bone,
  Vector3,
  CatmullRomCurve3,
  CapsuleGeometry,
  SphereGeometry,
  LatheGeometry,
  Color,
  Matrix4,
  type MeshPhysicalMaterial,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  createToothMaterial,
  createGumMaterial,
  createTongueMaterial,
} from "./shaders/teeth-material";

// ---------------------------------------------------------------------------
// Public Types
// ---------------------------------------------------------------------------

export interface TeethConfig {
  /** Scale factor relative to FLAME head size (default: 1.0) */
  scale?: number;
  /** Tooth color (default: natural enamel white) */
  toothColor?: Color;
  /** Gum color (default: healthy pink) */
  gumColor?: Color;
  /** Tongue color (default: natural pink-red) */
  tongueColor?: Color;
  /** Whether to include tongue geometry (default: true) */
  includeTongue?: boolean;
  /** Detail level (default: 'medium') */
  detail?: "low" | "medium" | "high";
  /** Whether to include gum geometry (default: true) */
  includeGums?: boolean;
}

export interface TeethResult {
  /** Upper teeth mesh */
  upperTeethMesh: Mesh;
  /** Lower teeth mesh */
  lowerTeethMesh: Mesh;
  /** Combined reference (alias for upper, kept for API compat) */
  teethMesh: Mesh;
  /** Upper gum mesh */
  upperGumMesh: Mesh;
  /** Lower gum mesh */
  lowerGumMesh: Mesh;
  /** Combined gum reference */
  gumMesh: Mesh;
  /** Tongue mesh (undefined if includeTongue === false) */
  tongueMesh?: Mesh;
  /** Group containing all mouth interior meshes */
  mouthGroup: Group;
  /** Jaw bone for animation (lower teeth + tongue parent) */
  jawBone: Bone;
  /** Skull bone for animation (upper teeth parent) */
  skullBone: Bone;
  /** Dispose all geometry and materials */
  dispose: () => void;
}

// ---------------------------------------------------------------------------
// Constants — Dental Anatomy
// ---------------------------------------------------------------------------

/**
 * Tooth descriptor: position along the dental arch, dimensions, and type.
 * Angles are in radians from the front center of the arch.
 * Widths/heights are in FLAME-relative units (roughly centimeters).
 */
interface ToothDescriptor {
  /** Angle along the dental arch from center (0 = front center) */
  angle: number;
  /** Mesio-distal width */
  width: number;
  /** Crown height (incisal/occlusal to cervical) */
  height: number;
  /** Bucco-lingual depth */
  depth: number;
  /** Tooth type for shape variation */
  type: "incisor" | "canine" | "premolar" | "molar";
}

/**
 * Half-arch tooth layout (one side, mirrored for the other).
 * Angles increase from center toward the back of the mouth.
 * Dimensions in FLAME-space units (~1 unit = 1 meter for FLAME,
 * so teeth are ~0.008 units wide).
 */
const HALF_ARCH_UPPER: ToothDescriptor[] = [
  // Central incisor
  { angle: 0.08, width: 0.0085, height: 0.011, depth: 0.007, type: "incisor" },
  // Lateral incisor
  { angle: 0.24, width: 0.007, height: 0.010, depth: 0.006, type: "incisor" },
  // Canine
  { angle: 0.40, width: 0.008, height: 0.012, depth: 0.008, type: "canine" },
  // First premolar
  { angle: 0.58, width: 0.007, height: 0.009, depth: 0.009, type: "premolar" },
  // Second premolar
  { angle: 0.74, width: 0.007, height: 0.009, depth: 0.009, type: "premolar" },
  // First molar
  { angle: 0.92, width: 0.010, height: 0.008, depth: 0.011, type: "molar" },
  // Second molar
  { angle: 1.12, width: 0.010, height: 0.007, depth: 0.011, type: "molar" },
];

/** Lower teeth are ~90% the size of upper teeth */
const LOWER_SCALE = 0.9;

/** Dental arch radii (semi-elliptical) */
const UPPER_ARCH_RADIUS_X = 0.030; // Wider (left-right)
const UPPER_ARCH_RADIUS_Z = 0.025; // Narrower (front-back)
const LOWER_ARCH_RADIUS_X = 0.028;
const LOWER_ARCH_RADIUS_Z = 0.023;

/** Vertical positions relative to FLAME mouth center */
const UPPER_Y_OFFSET = 0.005;  // Upper teeth sit slightly above mouth center
const LOWER_Y_OFFSET = -0.005; // Lower teeth sit slightly below

/** Detail level → capsule segments */
const DETAIL_SEGMENTS: Record<string, { radial: number; cap: number }> = {
  low: { radial: 4, cap: 2 },
  medium: { radial: 8, cap: 4 },
  high: { radial: 16, cap: 8 },
};

// ---------------------------------------------------------------------------
// Geometry Helpers
// ---------------------------------------------------------------------------

/**
 * Create a single tooth geometry using CapsuleGeometry, then scale and
 * reshape it according to the tooth type.
 */
function createToothGeometry(
  tooth: ToothDescriptor,
  detail: "low" | "medium" | "high",
): BufferGeometry {
  const seg = DETAIL_SEGMENTS[detail];

  // Base shape: capsule oriented along Y axis (height direction)
  const capsule = new CapsuleGeometry(
    Math.min(tooth.width, tooth.depth) * 0.45, // radius
    tooth.height * 0.5,                          // cylindrical length
    seg.cap,
    seg.radial,
  );

  // Scale to match tooth proportions
  const scaleX = tooth.width / (Math.min(tooth.width, tooth.depth) * 0.9);
  const scaleZ = tooth.depth / (Math.min(tooth.width, tooth.depth) * 0.9);
  capsule.scale(scaleX, 1.0, scaleZ);

  // For incisors: flatten the top to create a biting edge
  if (tooth.type === "incisor") {
    flattenTop(capsule, tooth.height * 0.35);
  }

  // For canines: sharpen the tip slightly
  if (tooth.type === "canine") {
    sharpenTip(capsule, 0.7);
  }

  return capsule;
}

/**
 * Flatten vertices above a threshold Y to create a biting edge.
 */
function flattenTop(geom: BufferGeometry, threshold: number): void {
  const pos = geom.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > threshold) {
      pos.setY(i, threshold + (y - threshold) * 0.2);
    }
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
}

/**
 * Taper vertices near the top to create a pointed canine shape.
 */
function sharpenTip(geom: BufferGeometry, taperStart: number): void {
  const pos = geom.getAttribute("position");
  const bbox = geom.boundingBox ?? (geom.computeBoundingBox(), geom.boundingBox!);
  const maxY = bbox.max.y;

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const normalizedY = y / maxY;
    if (normalizedY > taperStart) {
      const taper = 1.0 - (normalizedY - taperStart) / (1.0 - taperStart) * 0.5;
      pos.setX(i, pos.getX(i) * taper);
      pos.setZ(i, pos.getZ(i) * taper);
    }
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
}

/**
 * Position a tooth geometry along the dental arch.
 *
 * The dental arch follows a semi-elliptical curve. Each tooth is placed
 * at its designated angle, with its biting surface facing inward/downward (upper)
 * or inward/upward (lower).
 *
 * @param geom       The tooth geometry to position
 * @param angle      Angle along the arch (0 = front center)
 * @param radiusX    Semi-major axis (left-right)
 * @param radiusZ    Semi-minor axis (front-back)
 * @param yOffset    Vertical offset from mouth center
 * @param isLower    Whether this is a lower tooth (flipped orientation)
 * @param isLeft     Whether this tooth is on the left side (mirrored)
 */
function positionToothOnArch(
  geom: BufferGeometry,
  angle: number,
  radiusX: number,
  radiusZ: number,
  yOffset: number,
  isLower: boolean,
  isLeft: boolean,
): BufferGeometry {
  const positioned = geom.clone();

  // Mirror angle for left side
  const a = isLeft ? -angle : angle;

  // Position on the semi-elliptical arch
  const x = Math.sin(a) * radiusX;
  const z = -Math.cos(a) * radiusZ; // Negative Z = forward (toward face front)

  // Rotation: tooth crown points down (upper) or up (lower)
  const rotMatrix = new Matrix4();

  if (isLower) {
    // Lower teeth: crown points upward, root points down
    rotMatrix.makeRotationX(Math.PI);
  }

  // Rotate tooth to follow the arch curve (face outward)
  const archRotation = new Matrix4().makeRotationY(a);

  const translation = new Matrix4().makeTranslation(x, yOffset, z);

  positioned.applyMatrix4(rotMatrix);
  positioned.applyMatrix4(archRotation);
  positioned.applyMatrix4(translation);

  return positioned;
}

/**
 * Generate a full dental arch (upper or lower) by creating and placing all teeth.
 */
function generateDentalArch(
  isLower: boolean,
  config: Required<Pick<TeethConfig, "detail" | "scale">>,
): BufferGeometry {
  const halfArch = HALF_ARCH_UPPER;
  const sizeScale = isLower ? LOWER_SCALE : 1.0;
  const radiusX = (isLower ? LOWER_ARCH_RADIUS_X : UPPER_ARCH_RADIUS_X) * config.scale;
  const radiusZ = (isLower ? LOWER_ARCH_RADIUS_Z : UPPER_ARCH_RADIUS_Z) * config.scale;
  const yOffset = (isLower ? LOWER_Y_OFFSET : UPPER_Y_OFFSET) * config.scale;

  const toothGeometries: BufferGeometry[] = [];

  for (const tooth of halfArch) {
    const scaledTooth: ToothDescriptor = {
      ...tooth,
      width: tooth.width * sizeScale * config.scale,
      height: tooth.height * sizeScale * config.scale,
      depth: tooth.depth * sizeScale * config.scale,
    };

    const toothGeom = createToothGeometry(scaledTooth, config.detail);

    // Right side
    toothGeometries.push(
      positionToothOnArch(toothGeom, tooth.angle, radiusX, radiusZ, yOffset, isLower, false),
    );

    // Left side (mirrored)
    toothGeometries.push(
      positionToothOnArch(toothGeom.clone(), tooth.angle, radiusX, radiusZ, yOffset, isLower, true),
    );
  }

  const merged = mergeGeometries(toothGeometries, false);
  if (!merged) {
    throw new Error("Failed to merge tooth geometries");
  }

  // Clean up individual geometries
  for (const g of toothGeometries) g.dispose();

  merged.computeVertexNormals();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();

  return merged;
}

// ---------------------------------------------------------------------------
// Gum Geometry
// ---------------------------------------------------------------------------

/**
 * Generate a gum arch — a curved strip that follows the dental arch
 * and extends slightly beyond the teeth toward the FLAME jaw edge.
 *
 * Uses LatheGeometry with a custom profile for the gum cross-section.
 */
function generateGumArch(
  isLower: boolean,
  config: Required<Pick<TeethConfig, "detail" | "scale">>,
): BufferGeometry {
  const seg = DETAIL_SEGMENTS[config.detail];
  const radiusX = (isLower ? LOWER_ARCH_RADIUS_X : UPPER_ARCH_RADIUS_X) * config.scale;
  const radiusZ = (isLower ? LOWER_ARCH_RADIUS_Z : UPPER_ARCH_RADIUS_Z) * config.scale;
  const yOffset = (isLower ? LOWER_Y_OFFSET : UPPER_Y_OFFSET) * config.scale;
  const archSegments = seg.radial * 4;

  // Gum dimensions
  const gumHeight = 0.006 * config.scale;
  const gumThickness = 0.003 * config.scale;

  // Build gum as a series of quad strips along the arch
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Number of cross-section points (inner edge, gum ridge, outer edge)
  const profilePoints = 4;

  for (let i = 0; i <= archSegments; i++) {
    // Arch angle from -1.2 to 1.2 radians (covers visible arch)
    const t = i / archSegments;
    const angle = -1.2 + t * 2.4;

    const cx = Math.sin(angle) * radiusX;
    const cz = -Math.cos(angle) * radiusZ;

    // Outward direction (perpendicular to arch, in XZ plane)
    const outX = Math.sin(angle);
    const outZ = -Math.cos(angle);

    // Profile points: from inner lip toward teeth
    const yDir = isLower ? -1 : 1;

    for (let j = 0; j < profilePoints; j++) {
      const pt = j / (profilePoints - 1);

      // Cross-section: starts at gum ridge, curves down to tooth line
      const px = cx + outX * gumThickness * (0.5 - pt * 0.5);
      const py = yOffset + yDir * gumHeight * (1.0 - pt);
      const pz = cz + outZ * gumThickness * (0.5 - pt * 0.5);

      positions.push(px, py, pz);
      normals.push(outX * 0.5, yDir * 0.5, outZ * 0.5);
      uvs.push(t, pt);
    }

    // Create quad faces between this strip and the previous
    if (i > 0) {
      for (let j = 0; j < profilePoints - 1; j++) {
        const curr = i * profilePoints + j;
        const prev = (i - 1) * profilePoints + j;

        indices.push(prev, curr, prev + 1);
        indices.push(prev + 1, curr, curr + 1);
      }
    }
  }

  const geom = new BufferGeometry();
  geom.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geom.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geom.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();

  return geom;
}

// ---------------------------------------------------------------------------
// Tongue Geometry
// ---------------------------------------------------------------------------

/**
 * Generate tongue geometry — a flattened ellipsoid with a medial groove.
 *
 * The tongue is modeled as a modified sphere:
 * - Flattened vertically (squashed Y)
 * - Elongated along Z (front-back)
 * - Wider at the back, tapering to a rounded tip at the front
 * - Slight medial groove along the top surface
 */
function generateTongueGeometry(
  config: Required<Pick<TeethConfig, "detail" | "scale">>,
): BufferGeometry {
  const seg = DETAIL_SEGMENTS[config.detail];
  const segments = seg.radial * 3;

  // Tongue dimensions (in FLAME space)
  const lengthZ = 0.035 * config.scale;   // Front-to-back
  const widthX = 0.022 * config.scale;    // Side-to-side at widest
  const heightY = 0.008 * config.scale;   // Vertical thickness

  const sphere = new SphereGeometry(1.0, segments, segments);
  const pos = sphere.getAttribute("position");

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Scale to tongue proportions
    x *= widthX;
    y *= heightY;
    z *= lengthZ;

    // Taper toward the tip (negative Z = front)
    const zNorm = (z + lengthZ) / (2 * lengthZ); // 0 at back, 1 at front
    const taper = 1.0 - zNorm * 0.4; // Narrower at front
    x *= taper;
    y *= 0.8 + zNorm * 0.2; // Slightly thinner at front

    // Medial groove on top surface
    if (y > 0) {
      const grooveDepth = 0.15 * heightY;
      const grooveWidth = 0.3;
      const grooveFactor = Math.exp(-(x * x) / (2 * grooveWidth * grooveWidth * widthX * widthX));
      y -= grooveDepth * grooveFactor * (y / heightY);
    }

    // Flatten the bottom
    if (y < 0) {
      y *= 0.6;
    }

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;

  // Position: behind lower teeth, slightly below center
  const yOffset = LOWER_Y_OFFSET * config.scale * 0.5;
  const zOffset = LOWER_ARCH_RADIUS_Z * config.scale * 0.3; // Behind lower teeth
  sphere.translate(0, yOffset, zOffset);

  sphere.computeVertexNormals();
  sphere.computeBoundingBox();
  sphere.computeBoundingSphere();

  return sphere;
}

// ---------------------------------------------------------------------------
// Main Generator
// ---------------------------------------------------------------------------

/**
 * Generate complete mouth interior geometry (teeth, gums, tongue) that
 * fits inside the FLAME head model's mouth cavity.
 *
 * Usage:
 * ```typescript
 * const result = generateTeethGeometry({ scale: 1.0, detail: 'medium' });
 * scene.add(result.mouthGroup);
 *
 * // To animate jaw open:
 * result.jawBone.rotation.x = jawOpenAmount * 0.5; // ~30 degrees max
 * ```
 *
 * @param config  Configuration for teeth generation
 * @returns       TeethResult with all meshes, bones, and a dispose function
 */
export function generateTeethGeometry(config?: TeethConfig): TeethResult {
  const scale = config?.scale ?? 1.0;
  const detail = config?.detail ?? "medium";
  const includeTongue = config?.includeTongue ?? true;
  const includeGums = config?.includeGums ?? true;

  const resolvedConfig = { scale, detail };

  // ── Create skeleton ──

  const skullBone = new Bone();
  skullBone.name = "MouthSkull";

  const jawBone = new Bone();
  jawBone.name = "MouthJaw";
  // Jaw pivot is approximately at the TMJ joint location
  jawBone.position.set(0, 0.01 * scale, 0.015 * scale);
  skullBone.add(jawBone);

  // ── Create materials ──

  const toothMat = createToothMaterial({
    color: config?.toothColor,
  });

  const gumMat = createGumMaterial({
    color: config?.gumColor,
  });

  const tongueMat = createTongueMaterial({
    color: config?.tongueColor,
  });

  // ── Generate geometry ──

  const upperTeethGeom = generateDentalArch(false, resolvedConfig);
  const lowerTeethGeom = generateDentalArch(true, resolvedConfig);

  const upperTeethMesh = new Mesh(upperTeethGeom, toothMat);
  upperTeethMesh.name = "UpperTeeth";
  upperTeethMesh.castShadow = true;
  upperTeethMesh.receiveShadow = true;

  const lowerTeethMesh = new Mesh(lowerTeethGeom, toothMat);
  lowerTeethMesh.name = "LowerTeeth";
  lowerTeethMesh.castShadow = true;
  lowerTeethMesh.receiveShadow = true;

  // ── Gums ──

  let upperGumMesh: Mesh;
  let lowerGumMesh: Mesh;

  if (includeGums) {
    const upperGumGeom = generateGumArch(false, resolvedConfig);
    const lowerGumGeom = generateGumArch(true, resolvedConfig);

    upperGumMesh = new Mesh(upperGumGeom, gumMat);
    upperGumMesh.name = "UpperGum";
    upperGumMesh.castShadow = false;
    upperGumMesh.receiveShadow = true;

    lowerGumMesh = new Mesh(lowerGumGeom, gumMat);
    lowerGumMesh.name = "LowerGum";
    lowerGumMesh.castShadow = false;
    lowerGumMesh.receiveShadow = true;
  } else {
    // Empty placeholder meshes
    upperGumMesh = new Mesh(new BufferGeometry(), gumMat);
    upperGumMesh.name = "UpperGum";
    lowerGumMesh = new Mesh(new BufferGeometry(), gumMat);
    lowerGumMesh.name = "LowerGum";
  }

  // ── Tongue ──

  let tongueMesh: Mesh | undefined;
  if (includeTongue) {
    const tongueGeom = generateTongueGeometry(resolvedConfig);
    tongueMesh = new Mesh(tongueGeom, tongueMat);
    tongueMesh.name = "Tongue";
    tongueMesh.castShadow = false;
    tongueMesh.receiveShadow = true;
  }

  // ── Assemble hierarchy ──
  //
  // Upper teeth + upper gums → parented to skull (fixed)
  // Lower teeth + lower gums + tongue → parented to jaw (moves with jaw)

  skullBone.add(upperTeethMesh);
  skullBone.add(upperGumMesh);

  jawBone.add(lowerTeethMesh);
  jawBone.add(lowerGumMesh);
  if (tongueMesh) {
    jawBone.add(tongueMesh);
  }

  // ── Create group ──

  const mouthGroup = new Group();
  mouthGroup.name = "MouthInterior";
  mouthGroup.add(skullBone);

  // ── Dispose function ──

  const dispose = (): void => {
    upperTeethMesh.geometry.dispose();
    lowerTeethMesh.geometry.dispose();
    upperGumMesh.geometry.dispose();
    lowerGumMesh.geometry.dispose();
    tongueMesh?.geometry.dispose();

    toothMat.dispose();
    gumMat.dispose();
    tongueMat.dispose();

    mouthGroup.clear();
  };

  return {
    upperTeethMesh,
    lowerTeethMesh,
    teethMesh: upperTeethMesh, // Compat alias
    upperGumMesh,
    lowerGumMesh,
    gumMesh: upperGumMesh, // Compat alias
    tongueMesh,
    mouthGroup,
    jawBone,
    skullBone,
    dispose,
  };
}

// ---------------------------------------------------------------------------
// Animation Helpers
// ---------------------------------------------------------------------------

/**
 * Apply FLAME jawOpen blendshape value to the teeth jaw bone.
 *
 * FLAME's jawOpen parameter ranges from 0 (closed) to ~1 (fully open).
 * This maps it to a rotation around the TMJ (temporomandibular joint).
 *
 * @param jawBone     The jaw bone from TeethResult
 * @param jawOpen     FLAME jawOpen blendshape value [0, 1]
 * @param maxAngle    Maximum jaw opening angle in radians (default: ~25 degrees)
 */
export function applyJawOpen(
  jawBone: Bone,
  jawOpen: number,
  maxAngle: number = 0.44, // ~25 degrees
): void {
  // Jaw rotates around X axis (chin drops down)
  jawBone.rotation.x = -jawOpen * maxAngle;
}

/**
 * Apply a simple tongue position offset for speech/expression.
 *
 * @param tongueMesh  The tongue mesh from TeethResult
 * @param protrusion  How far forward the tongue extends [0, 1]
 * @param elevation   Tongue tip elevation [-1, 1] (negative = down)
 * @param scale       Global scale factor
 */
export function applyTonguePosition(
  tongueMesh: Mesh,
  protrusion: number,
  elevation: number,
  scale: number = 1.0,
): void {
  const maxProtrusion = 0.015 * scale;
  const maxElevation = 0.005 * scale;

  tongueMesh.position.z = -protrusion * maxProtrusion; // Forward = negative Z
  tongueMesh.position.y = elevation * maxElevation;

  // Slight rotation when protruding
  tongueMesh.rotation.x = protrusion * 0.15;
}
