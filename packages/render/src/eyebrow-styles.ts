/**
 * Procedural Eyebrow Generator — Spline-Based Eyebrow Card Geometry
 *
 * Generates eyebrow geometry as short hair cards along curves that follow
 * the brow ridge above each eye socket. Each eyebrow preset defines the
 * arch shape, thickness, and density of the brow.
 *
 * Coordinates are relative to the FLAME head mesh center:
 * - Right eye socket center: approximately (0.032, 0.035, 0.04)
 * - Left eye socket center:  approximately (-0.032, 0.035, 0.04)
 * - Brow ridge sits ~0.01 above the eye socket center
 *
 * The eyebrow geometry is a set of very short ribbon cards oriented along
 * the growth direction of natural eyebrow hair:
 * - Inner brow (near nose): hair grows upward and slightly outward
 * - Mid brow (arch): hair grows outward along the brow curve
 * - Outer brow (tail): hair grows outward and slightly downward
 *
 * Covers items: #191 (eyebrow presets), #192 (eyebrow rendering)
 */

import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  Group,
  Vector3,
} from 'three';

// ---------------------------------------------------------------------------
// Public Types
// ---------------------------------------------------------------------------

/** A single eyebrow's shape definition. */
export interface EyebrowShapeDefinition {
  /** Control points for the brow ridge curve (medial to lateral) */
  archPoints: Vector3[];
  /** Thickness multiplier (affects card count and width) */
  thickness: number;
  /** Number of hair cards per brow */
  cardCount: number;
  /** Individual card width */
  cardWidth: number;
  /** Individual card length (how far each hair strand extends) */
  cardLength: number;
  /** Spread radius for random scatter */
  spread: number;
}

/** Full eyebrow preset definition (both brows). */
export interface EyebrowStyleDefinition {
  id: string;
  name: string;
  /** Right brow shape (left is auto-mirrored) */
  rightBrow: EyebrowShapeDefinition;
  /** Base color (typically derived from hair color) */
  baseColor: Color;
}

/** Result from generating eyebrow geometry. */
export interface EyebrowResult {
  /** Group containing both eyebrow meshes */
  group: Group;
  /** Right eyebrow mesh */
  rightMesh: Mesh;
  /** Left eyebrow mesh */
  leftMesh: Mesh;
  /** Dispose all geometry and materials */
  dispose: () => void;
}

// ---------------------------------------------------------------------------
// Constants — FLAME Eye Socket Landmarks
// ---------------------------------------------------------------------------

/** Right brow ridge (above right eye), medial to lateral */
const RIGHT_BROW_INNER = new Vector3(0.012, 0.048, 0.045);
const RIGHT_BROW_PEAK = new Vector3(0.032, 0.052, 0.042);
const RIGHT_BROW_OUTER = new Vector3(0.052, 0.046, 0.035);

// ---------------------------------------------------------------------------
// Geometry Generation
// ---------------------------------------------------------------------------

/** Deterministic PRNG (same as hair-generator). */
function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(s: string): number {
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
  }
  return hash;
}

/**
 * Build a single short hair card for an eyebrow strand.
 *
 * Each eyebrow hair is a very short ribbon (4-6 segments) that starts on
 * the brow ridge surface and extends outward in the growth direction.
 * The growth direction varies along the brow:
 * - Inner third: primarily upward
 * - Middle third: outward along the arch
 * - Outer third: outward and slightly downward
 */
function buildEyebrowCard(
  position: Vector3,
  growthDir: Vector3,
  cardWidth: number,
  cardLength: number,
  rng: () => number,
): { positions: number[]; normals: number[]; uvs: number[]; alphas: number[] } {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const alphas: number[] = [];

  const segments = 4;
  const up = new Vector3(0, 0, 1); // Face-forward as reference for "right" computation

  // Slight random variation in growth direction
  const variedGrowth = growthDir.clone().normalize();
  variedGrowth.x += (rng() - 0.5) * 0.15;
  variedGrowth.y += (rng() - 0.5) * 0.1;
  variedGrowth.z += (rng() - 0.5) * 0.05;
  variedGrowth.normalize();

  const right = new Vector3().crossVectors(variedGrowth, up).normalize();
  if (right.lengthSq() < 0.001) {
    right.crossVectors(variedGrowth, new Vector3(1, 0, 0)).normalize();
  }
  const faceNormal = new Vector3().crossVectors(right, variedGrowth).normalize();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const point = position.clone().addScaledVector(variedGrowth, t * cardLength);

    // Width tapers toward tip
    const halfW = cardWidth * 0.5 * (1 - t * 0.6);

    // Alpha: full at root, fades at tip
    const alpha = 1 - t * t;

    // Left vertex
    const left = point.clone().addScaledVector(right, -halfW);
    positions.push(left.x, left.y, left.z);
    normals.push(faceNormal.x, faceNormal.y, faceNormal.z);
    uvs.push(0, t);
    alphas.push(alpha);

    // Right vertex
    const rightPt = point.clone().addScaledVector(right, halfW);
    positions.push(rightPt.x, rightPt.y, rightPt.z);
    normals.push(faceNormal.x, faceNormal.y, faceNormal.z);
    uvs.push(1, t);
    alphas.push(alpha);
  }

  return { positions, normals, uvs, alphas };
}

/**
 * Generate a single eyebrow mesh from a shape definition.
 *
 * @param shape    The eyebrow shape definition
 * @param isRight  Whether this is the right brow (false = left, mirrored)
 * @param color    Hair color
 * @param seed     RNG seed for reproducible randomness
 */
function generateSingleBrow(
  shape: EyebrowShapeDefinition,
  isRight: boolean,
  color: Color,
  seed: number,
): Mesh {
  const rng = mulberry32(seed + (isRight ? 0 : 7919));

  // Mirror control points for left brow
  const archPoints = isRight
    ? shape.archPoints
    : shape.archPoints.map((p) => new Vector3(-p.x, p.y, p.z));

  const curve = new CatmullRomCurve3(archPoints, false, 'catmullrom', 0.5);

  const allPositions: number[] = [];
  const allNormals: number[] = [];
  const allUvs: number[] = [];
  const allAlphas: number[] = [];
  const allIndices: number[] = [];
  let vertexOffset = 0;

  const segments = 4; // per card

  for (let i = 0; i < shape.cardCount; i++) {
    // Sample a position along the brow curve
    const t = rng();
    const position = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);

    // Add random scatter perpendicular to the curve
    const scatterAngle = rng() * Math.PI * 2;
    const scatterR = rng() * shape.spread;
    position.x += Math.cos(scatterAngle) * scatterR * 0.5;
    position.y += Math.sin(scatterAngle) * scatterR;
    position.z += (rng() - 0.5) * shape.spread * 0.3;

    // Growth direction varies along the brow:
    // Inner (t < 0.3): primarily upward
    // Middle (0.3 < t < 0.7): along tangent, slightly upward
    // Outer (t > 0.7): along tangent, slightly downward
    const growthDir = new Vector3();
    if (t < 0.3) {
      growthDir.set(
        tangent.x * 0.3,
        0.8 + rng() * 0.2,
        0.2,
      );
    } else if (t < 0.7) {
      growthDir.set(
        tangent.x * 0.6,
        0.4 + rng() * 0.2,
        0.15,
      );
    } else {
      growthDir.set(
        tangent.x * 0.7,
        0.1 - rng() * 0.15,
        0.1,
      );
    }
    growthDir.normalize();

    // Slight random length variation
    const lengthMul = 0.7 + rng() * 0.6;

    const card = buildEyebrowCard(
      position,
      growthDir,
      shape.cardWidth * shape.thickness,
      shape.cardLength * lengthMul,
      rng,
    );

    allPositions.push(...card.positions);
    allNormals.push(...card.normals);
    allUvs.push(...card.uvs);
    allAlphas.push(...card.alphas);

    // Indices
    const vertCount = segments + 1;
    for (let j = 0; j < vertCount - 1; j++) {
      const base = vertexOffset + j * 2;
      allIndices.push(base, base + 1, base + 2);
      allIndices.push(base + 1, base + 3, base + 2);
    }
    vertexOffset += vertCount * 2;
  }

  // Build geometry
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(allPositions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(allNormals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(allUvs, 2));
  geometry.setAttribute('alpha', new Float32BufferAttribute(allAlphas, 1));
  geometry.setIndex(allIndices);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  // Material with vertex alpha
  const material = new MeshStandardMaterial({
    color,
    roughness: 0.5,
    metalness: 0.0,
    side: DoubleSide,
    transparent: true,
    alphaTest: 0.05,
    depthWrite: true,
  });

  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      'void main() {',
      `attribute float alpha;
varying float vBrowAlpha;
void main() {
  vBrowAlpha = alpha;`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      'void main() {',
      `varying float vBrowAlpha;
void main() {`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <output_fragment>',
      `#include <output_fragment>
  gl_FragColor.a *= vBrowAlpha;`,
    );
  };

  const mesh = new Mesh(geometry, material);
  mesh.name = isRight ? 'Eyebrow_Right' : 'Eyebrow_Left';
  mesh.renderOrder = 1;

  return mesh;
}

/**
 * Generate eyebrow geometry from a style definition.
 *
 * Creates both left and right eyebrow meshes in a group. The right brow
 * is generated from the definition directly; the left brow is automatically
 * mirrored across the YZ plane.
 *
 * @param style  Eyebrow style definition
 * @param color  Optional override color
 * @returns      EyebrowResult with both brow meshes and a dispose function
 */
export function generateEyebrowGeometry(
  style: EyebrowStyleDefinition,
  color?: Color,
): EyebrowResult {
  const finalColor = color ?? style.baseColor;
  const seed = hashString(style.id);

  const rightMesh = generateSingleBrow(style.rightBrow, true, finalColor, seed);
  const leftMesh = generateSingleBrow(style.rightBrow, false, finalColor, seed);

  const group = new Group();
  group.name = `Eyebrows_${style.id}`;
  group.add(rightMesh);
  group.add(leftMesh);

  return {
    group,
    rightMesh,
    leftMesh,
    dispose: () => {
      rightMesh.geometry.dispose();
      (rightMesh.material as MeshStandardMaterial).dispose();
      leftMesh.geometry.dispose();
      (leftMesh.material as MeshStandardMaterial).dispose();
      group.clear();
    },
  };
}

// ---------------------------------------------------------------------------
// Built-in Eyebrow Presets
// ---------------------------------------------------------------------------

/** 1. Natural — medium thickness, gentle arch. */
const NATURAL: EyebrowStyleDefinition = {
  id: 'brow_natural',
  name: 'Natural',
  rightBrow: {
    archPoints: [
      new Vector3(0.012, 0.048, 0.046),
      new Vector3(0.022, 0.051, 0.044),
      new Vector3(0.032, 0.053, 0.042),
      new Vector3(0.042, 0.051, 0.039),
      new Vector3(0.052, 0.047, 0.035),
    ],
    thickness: 1.0,
    cardCount: 40,
    cardWidth: 0.0015,
    cardLength: 0.005,
    spread: 0.003,
  },
  baseColor: new Color(0.15, 0.1, 0.08),
};

/** 2. Thick/Bushy — heavy, full brows. */
const THICK: EyebrowStyleDefinition = {
  id: 'brow_thick',
  name: 'Thick',
  rightBrow: {
    archPoints: [
      new Vector3(0.010, 0.048, 0.046),
      new Vector3(0.020, 0.051, 0.044),
      new Vector3(0.032, 0.053, 0.042),
      new Vector3(0.044, 0.051, 0.039),
      new Vector3(0.054, 0.048, 0.035),
    ],
    thickness: 1.6,
    cardCount: 65,
    cardWidth: 0.002,
    cardLength: 0.006,
    spread: 0.005,
  },
  baseColor: new Color(0.12, 0.08, 0.05),
};

/** 3. Thin/Refined — delicate, groomed brows. */
const THIN: EyebrowStyleDefinition = {
  id: 'brow_thin',
  name: 'Thin',
  rightBrow: {
    archPoints: [
      new Vector3(0.014, 0.048, 0.046),
      new Vector3(0.024, 0.051, 0.044),
      new Vector3(0.034, 0.053, 0.042),
      new Vector3(0.044, 0.051, 0.039),
      new Vector3(0.052, 0.048, 0.036),
    ],
    thickness: 0.5,
    cardCount: 25,
    cardWidth: 0.001,
    cardLength: 0.004,
    spread: 0.002,
  },
  baseColor: new Color(0.15, 0.1, 0.08),
};

/** 4. Straight — minimal arch, horizontal brows. */
const STRAIGHT: EyebrowStyleDefinition = {
  id: 'brow_straight',
  name: 'Straight',
  rightBrow: {
    archPoints: [
      new Vector3(0.012, 0.049, 0.046),
      new Vector3(0.022, 0.050, 0.044),
      new Vector3(0.032, 0.050, 0.042),
      new Vector3(0.042, 0.050, 0.039),
      new Vector3(0.052, 0.049, 0.035),
    ],
    thickness: 1.0,
    cardCount: 40,
    cardWidth: 0.0015,
    cardLength: 0.005,
    spread: 0.003,
  },
  baseColor: new Color(0.15, 0.1, 0.08),
};

/** 5. High Arch — dramatic upward curve. */
const HIGH_ARCH: EyebrowStyleDefinition = {
  id: 'brow_high_arch',
  name: 'High Arch',
  rightBrow: {
    archPoints: [
      new Vector3(0.012, 0.049, 0.046),
      new Vector3(0.022, 0.054, 0.044),
      new Vector3(0.030, 0.058, 0.042),
      new Vector3(0.040, 0.055, 0.039),
      new Vector3(0.050, 0.047, 0.035),
    ],
    thickness: 0.9,
    cardCount: 38,
    cardWidth: 0.0014,
    cardLength: 0.005,
    spread: 0.003,
  },
  baseColor: new Color(0.15, 0.1, 0.08),
};

/** 6. Rounded — soft, curved arch. */
const ROUNDED: EyebrowStyleDefinition = {
  id: 'brow_rounded',
  name: 'Rounded',
  rightBrow: {
    archPoints: [
      new Vector3(0.012, 0.048, 0.046),
      new Vector3(0.020, 0.052, 0.045),
      new Vector3(0.028, 0.054, 0.043),
      new Vector3(0.036, 0.054, 0.041),
      new Vector3(0.044, 0.052, 0.038),
      new Vector3(0.052, 0.048, 0.035),
    ],
    thickness: 1.0,
    cardCount: 42,
    cardWidth: 0.0015,
    cardLength: 0.005,
    spread: 0.003,
  },
  baseColor: new Color(0.15, 0.1, 0.08),
};

/** 7. Angular — sharp peak at the arch. */
const ANGULAR: EyebrowStyleDefinition = {
  id: 'brow_angular',
  name: 'Angular',
  rightBrow: {
    archPoints: [
      new Vector3(0.012, 0.048, 0.046),
      new Vector3(0.022, 0.050, 0.044),
      new Vector3(0.031, 0.056, 0.042),  // Sharp peak
      new Vector3(0.034, 0.056, 0.041),  // Sharp peak
      new Vector3(0.044, 0.048, 0.038),
      new Vector3(0.052, 0.045, 0.035),
    ],
    thickness: 0.9,
    cardCount: 38,
    cardWidth: 0.0014,
    cardLength: 0.005,
    spread: 0.0025,
  },
  baseColor: new Color(0.15, 0.1, 0.08),
};

/** 8. Feathered — soft, wispy texture with natural irregularity. */
const FEATHERED: EyebrowStyleDefinition = {
  id: 'brow_feathered',
  name: 'Feathered',
  rightBrow: {
    archPoints: [
      new Vector3(0.011, 0.048, 0.046),
      new Vector3(0.021, 0.051, 0.044),
      new Vector3(0.031, 0.053, 0.042),
      new Vector3(0.041, 0.052, 0.039),
      new Vector3(0.051, 0.048, 0.035),
    ],
    thickness: 0.8,
    cardCount: 55,
    cardWidth: 0.001,
    cardLength: 0.006,
    spread: 0.004,
  },
  baseColor: new Color(0.18, 0.12, 0.08),
};

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

/** All built-in eyebrow style definitions, keyed by ID. */
export const EYEBROW_STYLE_REGISTRY: ReadonlyMap<string, EyebrowStyleDefinition> = new Map([
  [NATURAL.id, NATURAL],
  [THICK.id, THICK],
  [THIN.id, THIN],
  [STRAIGHT.id, STRAIGHT],
  [HIGH_ARCH.id, HIGH_ARCH],
  [ROUNDED.id, ROUNDED],
  [ANGULAR.id, ANGULAR],
  [FEATHERED.id, FEATHERED],
]);

/** Ordered list of all built-in eyebrow style IDs for UI iteration. */
export const EYEBROW_STYLE_IDS: readonly string[] = [
  'brow_natural',
  'brow_thick',
  'brow_thin',
  'brow_straight',
  'brow_high_arch',
  'brow_rounded',
  'brow_angular',
  'brow_feathered',
];

/**
 * Look up an eyebrow style definition by ID.
 */
export function getEyebrowStyle(id: string): EyebrowStyleDefinition | undefined {
  return EYEBROW_STYLE_REGISTRY.get(id);
}

/**
 * Get all built-in eyebrow style definitions as an array.
 */
export function getAllEyebrowStyles(): EyebrowStyleDefinition[] {
  return EYEBROW_STYLE_IDS.map((id) => EYEBROW_STYLE_REGISTRY.get(id)!);
}
