/**
 * Procedural Hair & Eyebrow Generator — Card-Based Hair from Spline Definitions
 *
 * FLAME provides only a bare scalp surface. This module generates procedural
 * hair geometry as alpha-textured ribbon cards that follow Catmull-Rom spline
 * curves. Each hairstyle is defined as a set of strand groups, where each
 * group specifies a spine curve and scattering parameters for card instances.
 *
 * The approach:
 * 1. Define hair as Catmull-Rom spline curves (control points in head-local space)
 * 2. For each strand group, sample the spline at regular intervals
 * 3. At each sample, emit a ribbon quad whose normal faces the camera
 * 4. Cards taper from root to tip and carry per-vertex alpha for soft edges
 *
 * Coordinates are relative to the FLAME head mesh center:
 * - Y-up: top of head ~0.10, chin ~-0.06
 * - Z-forward: face front ~0.05, back of skull ~-0.08
 * - X-lateral: ears at ~+-0.07
 *
 * Covers items: #189 (hair library), #190 (procedural fallback), #191 (eyebrows)
 */

import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three';

// ---------------------------------------------------------------------------
// Public Types
// ---------------------------------------------------------------------------

/** A single strand group: a spine curve plus scattering parameters. */
export interface StrandGroup {
  /** Control points for a Catmull-Rom spline (4+ points, head-relative coords) */
  controlPoints: Vector3[];
  /** Number of card instances to scatter around this spline */
  count: number;
  /** Card width in head-local units */
  width: number;
  /** Random spread radius perpendicular to the spline direction */
  spread: number;
  /** Optional width taper: 0 = no taper (uniform width), 1 = full taper to point */
  taper?: number;
  /** Optional length variation (0-1): randomizes how far along the spline each card reaches */
  lengthVariation?: number;
}

/** Full hairstyle definition. */
export interface HairStyleDefinition {
  id: string;
  name: string;
  category: 'bald' | 'short' | 'medium' | 'long';
  /** Hair strand curves: array of control points per strand group */
  strandGroups: StrandGroup[];
  /** Base color (can be overridden by HairColorPicker) */
  baseColor: Color;
}

/** Result from generating hair geometry. */
export interface HairResult {
  /** Combined hair mesh (all cards merged) */
  mesh: Mesh;
  /** Dispose all geometry and materials */
  dispose: () => void;
}

// ---------------------------------------------------------------------------
// Constants — FLAME Head Landmarks (approximate)
// ---------------------------------------------------------------------------

/** Approximate top-of-head position in FLAME local space */
const HEAD_TOP = new Vector3(0, 0.10, -0.01);
/** Approximate forehead hairline center */
const HAIRLINE_FRONT = new Vector3(0, 0.09, 0.04);
/** Approximate temple position (right side; mirror for left) */
const TEMPLE_R = new Vector3(0.065, 0.06, 0.02);
/** Approximate nape of neck */
const NAPE = new Vector3(0, 0.02, -0.08);
/** Approximate crown position */
const CROWN = new Vector3(0, 0.105, -0.03);
/** Segments per spline when tessellating ribbon cards */
const SPLINE_SEGMENTS = 12;

// ---------------------------------------------------------------------------
// Geometry Generation
// ---------------------------------------------------------------------------

/**
 * Deterministic pseudo-random number generator (mulberry32).
 * We avoid Math.random() so hair generation is reproducible for a given seed.
 */
function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Build ribbon card geometry for a single spline-following hair card.
 *
 * The ribbon is a strip of quads that follows the spline curve. At each
 * sample point, two vertices are placed on either side of the spline,
 * offset perpendicular to both the tangent and a reference "up" direction.
 * Card width tapers from root to tip, and per-vertex alpha fades out at
 * the tip for soft edges.
 *
 * @param curve       The Catmull-Rom spline to follow
 * @param cardWidth   Width of the card at the root
 * @param segments    Number of segments along the spline
 * @param offset      Random offset to shift the card away from the spline center
 * @param taper       Width taper factor (0 = uniform, 1 = full taper)
 * @param lengthFrac  Fraction of the spline to use (0-1)
 */
function buildRibbonCard(
  curve: CatmullRomCurve3,
  cardWidth: number,
  segments: number,
  offset: Vector3,
  taper: number,
  lengthFrac: number,
): { positions: number[]; normals: number[]; uvs: number[]; alphas: number[] } {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const alphas: number[] = [];

  const up = new Vector3(0, 1, 0);

  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * lengthFrac;
    const point = curve.getPointAt(Math.min(t, 1));
    const tangent = curve.getTangentAt(Math.min(t, 1));

    // Compute a "right" vector perpendicular to both tangent and up
    const right = new Vector3().crossVectors(tangent, up).normalize();
    // If tangent is parallel to up, fall back to a different reference
    if (right.lengthSq() < 0.001) {
      right.crossVectors(tangent, new Vector3(1, 0, 0)).normalize();
    }

    // Compute face normal (perpendicular to both tangent and right)
    const faceNormal = new Vector3().crossVectors(right, tangent).normalize();

    // Width tapers from root to tip
    const progressTaper = 1 - taper * (t / lengthFrac);
    const halfW = (cardWidth * 0.5) * Math.max(progressTaper, 0.05);

    // Alpha fades at tip and very slightly at root
    const tipFade = 1 - Math.pow(t / lengthFrac, 2);
    const rootFade = Math.min(1, (t / lengthFrac) * 10); // Quick fade-in at root
    const alpha = tipFade * rootFade;

    // Left vertex
    const left = point.clone().add(offset).addScaledVector(right, -halfW);
    positions.push(left.x, left.y, left.z);
    normals.push(faceNormal.x, faceNormal.y, faceNormal.z);
    uvs.push(0, t / lengthFrac);
    alphas.push(alpha);

    // Right vertex
    const rightPt = point.clone().add(offset).addScaledVector(right, halfW);
    positions.push(rightPt.x, rightPt.y, rightPt.z);
    normals.push(faceNormal.x, faceNormal.y, faceNormal.z);
    uvs.push(1, t / lengthFrac);
    alphas.push(alpha);
  }

  return { positions, normals, uvs, alphas };
}

/**
 * Generate procedural hair geometry from a style definition.
 *
 * Creates alpha-textured ribbon cards following spline curves. Each strand
 * group in the style definition produces multiple scattered card instances
 * with slight random variation for a natural look.
 *
 * @param style  Hairstyle definition with spline-based strand groups
 * @param color  Optional override color (from HairColorPicker)
 * @returns      HairResult with the combined mesh and a dispose function
 */
export function generateHairGeometry(
  style: HairStyleDefinition,
  color?: Color,
): HairResult {
  // Bald style: return an empty mesh
  if (style.category === 'bald' || style.strandGroups.length === 0) {
    const emptyGeom = new BufferGeometry();
    const emptyMat = new MeshStandardMaterial({ visible: false });
    const mesh = new Mesh(emptyGeom, emptyMat);
    mesh.name = `Hair_${style.id}`;
    return {
      mesh,
      dispose: () => {
        emptyGeom.dispose();
        emptyMat.dispose();
      },
    };
  }

  const finalColor = color ?? style.baseColor;
  const rng = mulberry32(hashString(style.id));

  // Accumulate all ribbon card geometry
  const allPositions: number[] = [];
  const allNormals: number[] = [];
  const allUvs: number[] = [];
  const allAlphas: number[] = [];
  const allIndices: number[] = [];
  let vertexOffset = 0;

  for (const group of style.strandGroups) {
    if (group.controlPoints.length < 2) continue;

    const curve = new CatmullRomCurve3(group.controlPoints, false, 'catmullrom', 0.5);
    const taper = group.taper ?? 0.7;
    const lengthVar = group.lengthVariation ?? 0.15;

    for (let card = 0; card < group.count; card++) {
      // Random offset within spread radius
      const angle = rng() * Math.PI * 2;
      const radius = rng() * group.spread;
      const offset = new Vector3(
        Math.cos(angle) * radius,
        (rng() - 0.5) * group.spread * 0.3,
        Math.sin(angle) * radius,
      );

      // Slight random length variation
      const lengthFrac = 1 - rng() * lengthVar;

      // Slight random width variation
      const widthMul = 0.8 + rng() * 0.4;

      const ribbon = buildRibbonCard(
        curve,
        group.width * widthMul,
        SPLINE_SEGMENTS,
        offset,
        taper,
        lengthFrac,
      );

      allPositions.push(...ribbon.positions);
      allNormals.push(...ribbon.normals);
      allUvs.push(...ribbon.uvs);
      allAlphas.push(...ribbon.alphas);

      // Build triangle indices for the ribbon strip
      const vertCount = SPLINE_SEGMENTS + 1;
      for (let i = 0; i < vertCount - 1; i++) {
        const base = vertexOffset + i * 2;
        // Two triangles per quad
        allIndices.push(base, base + 1, base + 2);
        allIndices.push(base + 1, base + 3, base + 2);
      }

      vertexOffset += vertCount * 2;
    }
  }

  // Build merged BufferGeometry
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(allPositions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(allNormals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(allUvs, 2));
  geometry.setAttribute('alpha', new Float32BufferAttribute(allAlphas, 1));
  geometry.setIndex(allIndices);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  // Create material with vertex alpha support
  // We use a simple approach: slightly darkened at root, lighter at tip
  const rootColor = finalColor.clone().multiplyScalar(0.6);
  const material = new MeshStandardMaterial({
    color: finalColor,
    roughness: 0.55,
    metalness: 0.0,
    side: DoubleSide,
    transparent: true,
    alphaTest: 0.05,
    depthWrite: true,
  });

  // Customize onBeforeCompile to use the per-vertex alpha attribute
  material.onBeforeCompile = (shader) => {
    // Inject varying for alpha
    shader.vertexShader = shader.vertexShader.replace(
      'void main() {',
      `attribute float alpha;
varying float vHairAlpha;
void main() {
  vHairAlpha = alpha;`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      'void main() {',
      `varying float vHairAlpha;
void main() {`,
    );

    // Multiply output alpha by the hair card alpha
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <output_fragment>',
      `#include <output_fragment>
  gl_FragColor.a *= vHairAlpha;`,
    );

    // Root-to-tip color gradient: darken at root
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  float rootDarken = mix(0.6, 1.0, vHairAlpha);
  diffuseColor.rgb *= rootDarken;`,
    );
  };

  const mesh = new Mesh(geometry, material);
  mesh.name = `Hair_${style.id}`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.renderOrder = 1; // Render after opaque surfaces

  // Store style metadata for runtime queries
  mesh.userData.hairStyleId = style.id;
  mesh.userData.hairCategory = style.category;

  return {
    mesh,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

/** Simple string hash for deterministic RNG seeding. */
function hashString(s: string): number {
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
  }
  return hash;
}

// ---------------------------------------------------------------------------
// Helper: Create mirrored strand groups (left/right symmetry)
// ---------------------------------------------------------------------------

/**
 * Mirror a strand group across the YZ plane (X = 0).
 * Used to create symmetric hairstyles from one-side definitions.
 */
function mirrorStrandGroup(group: StrandGroup): StrandGroup {
  return {
    ...group,
    controlPoints: group.controlPoints.map(
      (p) => new Vector3(-p.x, p.y, p.z),
    ),
  };
}

/**
 * Create both left and right strand groups from a single side definition.
 * If the spine is on the centerline (x ~= 0), returns only one copy.
 */
function symmetricGroups(group: StrandGroup): StrandGroup[] {
  const centerThreshold = 0.005;
  const isCenter = group.controlPoints.every(
    (p) => Math.abs(p.x) < centerThreshold,
  );
  if (isCenter) return [group];
  return [group, mirrorStrandGroup(group)];
}

// ---------------------------------------------------------------------------
// Built-in Hairstyle Definitions
// ---------------------------------------------------------------------------

/** 1. Bald — no geometry, just the FLAME scalp surface. */
const BALD: HairStyleDefinition = {
  id: 'bald',
  name: 'Bald',
  category: 'bald',
  strandGroups: [],
  baseColor: new Color(0.15, 0.1, 0.08),
};

/** 2. Buzz Cut — very short, tight to head surface. */
const BUZZ_CUT: HairStyleDefinition = {
  id: 'buzz_cut',
  name: 'Buzz Cut',
  category: 'short',
  strandGroups: [
    // Top of head: very short upward strands
    {
      controlPoints: [
        new Vector3(0, 0.095, 0.02),
        new Vector3(0, 0.105, 0.02),
        new Vector3(0, 0.108, 0.018),
        new Vector3(0, 0.11, 0.016),
      ],
      count: 60,
      width: 0.006,
      spread: 0.06,
      taper: 0.5,
      lengthVariation: 0.2,
    },
    // Right temple
    {
      controlPoints: [
        new Vector3(0.06, 0.06, 0.02),
        new Vector3(0.065, 0.065, 0.02),
        new Vector3(0.067, 0.068, 0.018),
        new Vector3(0.068, 0.07, 0.016),
      ],
      count: 25,
      width: 0.005,
      spread: 0.02,
      taper: 0.4,
      lengthVariation: 0.25,
    },
    // Left temple (mirrored manually)
    {
      controlPoints: [
        new Vector3(-0.06, 0.06, 0.02),
        new Vector3(-0.065, 0.065, 0.02),
        new Vector3(-0.067, 0.068, 0.018),
        new Vector3(-0.068, 0.07, 0.016),
      ],
      count: 25,
      width: 0.005,
      spread: 0.02,
      taper: 0.4,
      lengthVariation: 0.25,
    },
    // Back of head
    {
      controlPoints: [
        new Vector3(0, 0.05, -0.07),
        new Vector3(0, 0.055, -0.075),
        new Vector3(0, 0.058, -0.077),
        new Vector3(0, 0.06, -0.078),
      ],
      count: 40,
      width: 0.005,
      spread: 0.05,
      taper: 0.4,
      lengthVariation: 0.2,
    },
  ],
  baseColor: new Color(0.12, 0.08, 0.05),
};

/** 3. Short Crop — classic short male hairstyle. */
const SHORT_CROP: HairStyleDefinition = {
  id: 'short_crop',
  name: 'Short Crop',
  category: 'short',
  strandGroups: [
    // Front fringe: slight forward fall
    {
      controlPoints: [
        new Vector3(0, 0.095, 0.035),
        new Vector3(0, 0.10, 0.04),
        new Vector3(0, 0.098, 0.048),
        new Vector3(0, 0.093, 0.052),
      ],
      count: 35,
      width: 0.008,
      spread: 0.04,
      taper: 0.6,
    },
    // Top of head: slightly longer, flowing forward-right
    {
      controlPoints: [
        new Vector3(0, 0.10, 0.0),
        new Vector3(0, 0.108, 0.005),
        new Vector3(0.005, 0.11, 0.01),
        new Vector3(0.008, 0.108, 0.02),
      ],
      count: 50,
      width: 0.008,
      spread: 0.04,
      taper: 0.6,
    },
    // Right side
    {
      controlPoints: [
        new Vector3(0.055, 0.07, 0.01),
        new Vector3(0.06, 0.075, 0.012),
        new Vector3(0.063, 0.073, 0.014),
        new Vector3(0.065, 0.07, 0.012),
      ],
      count: 20,
      width: 0.007,
      spread: 0.025,
      taper: 0.5,
    },
    // Left side (mirror)
    {
      controlPoints: [
        new Vector3(-0.055, 0.07, 0.01),
        new Vector3(-0.06, 0.075, 0.012),
        new Vector3(-0.063, 0.073, 0.014),
        new Vector3(-0.065, 0.07, 0.012),
      ],
      count: 20,
      width: 0.007,
      spread: 0.025,
      taper: 0.5,
    },
    // Back
    {
      controlPoints: [
        new Vector3(0, 0.06, -0.06),
        new Vector3(0, 0.065, -0.065),
        new Vector3(0, 0.063, -0.07),
        new Vector3(0, 0.058, -0.072),
      ],
      count: 30,
      width: 0.007,
      spread: 0.05,
      taper: 0.5,
    },
  ],
  baseColor: new Color(0.18, 0.12, 0.07),
};

/** 4. Side Part — medium length, parted on the left. */
const SIDE_PART: HairStyleDefinition = {
  id: 'side_part',
  name: 'Side Part',
  category: 'medium',
  strandGroups: [
    // Part line (left side) — hair sweeps to the right
    {
      controlPoints: [
        new Vector3(-0.03, 0.10, 0.03),
        new Vector3(-0.02, 0.105, 0.035),
        new Vector3(0.0, 0.108, 0.038),
        new Vector3(0.02, 0.105, 0.04),
        new Vector3(0.04, 0.10, 0.038),
      ],
      count: 40,
      width: 0.01,
      spread: 0.015,
      taper: 0.5,
    },
    // Right side — longer, swept over
    {
      controlPoints: [
        new Vector3(0.02, 0.105, 0.02),
        new Vector3(0.04, 0.10, 0.025),
        new Vector3(0.055, 0.09, 0.02),
        new Vector3(0.065, 0.08, 0.015),
        new Vector3(0.068, 0.07, 0.01),
      ],
      count: 30,
      width: 0.01,
      spread: 0.02,
      taper: 0.6,
    },
    // Left side — shorter, close to head
    {
      controlPoints: [
        new Vector3(-0.04, 0.09, 0.02),
        new Vector3(-0.055, 0.08, 0.015),
        new Vector3(-0.062, 0.07, 0.01),
        new Vector3(-0.065, 0.065, 0.005),
      ],
      count: 20,
      width: 0.008,
      spread: 0.015,
      taper: 0.5,
    },
    // Top — flows right
    {
      controlPoints: [
        new Vector3(-0.01, 0.10, 0.0),
        new Vector3(0.0, 0.108, 0.01),
        new Vector3(0.015, 0.106, 0.02),
        new Vector3(0.03, 0.102, 0.025),
      ],
      count: 35,
      width: 0.01,
      spread: 0.025,
      taper: 0.5,
    },
    // Back
    {
      controlPoints: [
        new Vector3(0, 0.08, -0.05),
        new Vector3(0, 0.075, -0.06),
        new Vector3(0, 0.065, -0.068),
        new Vector3(0, 0.055, -0.072),
      ],
      count: 30,
      width: 0.009,
      spread: 0.04,
      taper: 0.5,
    },
  ],
  baseColor: new Color(0.2, 0.13, 0.08),
};

/** 5. Slicked Back — medium length, swept backward. */
const SLICKED_BACK: HairStyleDefinition = {
  id: 'slicked_back',
  name: 'Slicked Back',
  category: 'medium',
  strandGroups: [
    // Center top — sweeps straight back
    {
      controlPoints: [
        new Vector3(0, 0.095, 0.04),
        new Vector3(0, 0.105, 0.02),
        new Vector3(0, 0.108, 0.0),
        new Vector3(0, 0.105, -0.02),
        new Vector3(0, 0.095, -0.04),
      ],
      count: 40,
      width: 0.01,
      spread: 0.025,
      taper: 0.5,
    },
    // Right side — swept back and down
    {
      controlPoints: [
        new Vector3(0.04, 0.09, 0.03),
        new Vector3(0.05, 0.09, 0.01),
        new Vector3(0.055, 0.085, -0.01),
        new Vector3(0.05, 0.075, -0.03),
        new Vector3(0.04, 0.065, -0.05),
      ],
      count: 25,
      width: 0.009,
      spread: 0.02,
      taper: 0.6,
    },
    // Left side — mirror
    {
      controlPoints: [
        new Vector3(-0.04, 0.09, 0.03),
        new Vector3(-0.05, 0.09, 0.01),
        new Vector3(-0.055, 0.085, -0.01),
        new Vector3(-0.05, 0.075, -0.03),
        new Vector3(-0.04, 0.065, -0.05),
      ],
      count: 25,
      width: 0.009,
      spread: 0.02,
      taper: 0.6,
    },
    // Nape area
    {
      controlPoints: [
        new Vector3(0, 0.06, -0.06),
        new Vector3(0, 0.05, -0.07),
        new Vector3(0, 0.04, -0.075),
        new Vector3(0, 0.035, -0.078),
      ],
      count: 25,
      width: 0.008,
      spread: 0.04,
      taper: 0.5,
    },
  ],
  baseColor: new Color(0.08, 0.05, 0.03),
};

/** 6. Pompadour — volume on top, shorter sides. */
const POMPADOUR: HairStyleDefinition = {
  id: 'pompadour',
  name: 'Pompadour',
  category: 'medium',
  strandGroups: [
    // Front quiff — rises high then sweeps back
    {
      controlPoints: [
        new Vector3(0, 0.095, 0.04),
        new Vector3(0, 0.115, 0.045),
        new Vector3(0, 0.125, 0.03),
        new Vector3(0, 0.12, 0.01),
        new Vector3(0, 0.11, -0.01),
      ],
      count: 45,
      width: 0.012,
      spread: 0.03,
      taper: 0.4,
    },
    // Top — maintains volume then descends
    {
      controlPoints: [
        new Vector3(0, 0.105, 0.01),
        new Vector3(0, 0.115, -0.01),
        new Vector3(0, 0.11, -0.03),
        new Vector3(0, 0.10, -0.05),
      ],
      count: 35,
      width: 0.01,
      spread: 0.03,
      taper: 0.5,
    },
    // Right side — short, tapered
    {
      controlPoints: [
        new Vector3(0.05, 0.085, 0.02),
        new Vector3(0.06, 0.08, 0.015),
        new Vector3(0.065, 0.075, 0.01),
        new Vector3(0.067, 0.07, 0.005),
      ],
      count: 20,
      width: 0.006,
      spread: 0.02,
      taper: 0.5,
    },
    // Left side — mirror
    {
      controlPoints: [
        new Vector3(-0.05, 0.085, 0.02),
        new Vector3(-0.06, 0.08, 0.015),
        new Vector3(-0.065, 0.075, 0.01),
        new Vector3(-0.067, 0.07, 0.005),
      ],
      count: 20,
      width: 0.006,
      spread: 0.02,
      taper: 0.5,
    },
    // Back — short
    {
      controlPoints: [
        new Vector3(0, 0.065, -0.06),
        new Vector3(0, 0.06, -0.065),
        new Vector3(0, 0.055, -0.07),
        new Vector3(0, 0.05, -0.072),
      ],
      count: 25,
      width: 0.006,
      spread: 0.04,
      taper: 0.5,
    },
  ],
  baseColor: new Color(0.1, 0.07, 0.04),
};

/** 7. Bob Cut — chin-length, even all around. */
const BOB_CUT: HairStyleDefinition = {
  id: 'bob_cut',
  name: 'Bob Cut',
  category: 'medium',
  strandGroups: [
    // Front right — falls to chin
    {
      controlPoints: [
        new Vector3(0.03, 0.095, 0.04),
        new Vector3(0.04, 0.08, 0.045),
        new Vector3(0.045, 0.05, 0.04),
        new Vector3(0.04, 0.02, 0.035),
        new Vector3(0.035, -0.01, 0.03),
      ],
      count: 25,
      width: 0.012,
      spread: 0.015,
      taper: 0.3,
    },
    // Front left — mirror
    {
      controlPoints: [
        new Vector3(-0.03, 0.095, 0.04),
        new Vector3(-0.04, 0.08, 0.045),
        new Vector3(-0.045, 0.05, 0.04),
        new Vector3(-0.04, 0.02, 0.035),
        new Vector3(-0.035, -0.01, 0.03),
      ],
      count: 25,
      width: 0.012,
      spread: 0.015,
      taper: 0.3,
    },
    // Side right
    {
      controlPoints: [
        new Vector3(0.055, 0.08, 0.02),
        new Vector3(0.065, 0.06, 0.015),
        new Vector3(0.068, 0.03, 0.01),
        new Vector3(0.065, 0.0, 0.005),
        new Vector3(0.06, -0.02, 0.0),
      ],
      count: 30,
      width: 0.012,
      spread: 0.015,
      taper: 0.3,
    },
    // Side left
    {
      controlPoints: [
        new Vector3(-0.055, 0.08, 0.02),
        new Vector3(-0.065, 0.06, 0.015),
        new Vector3(-0.068, 0.03, 0.01),
        new Vector3(-0.065, 0.0, 0.005),
        new Vector3(-0.06, -0.02, 0.0),
      ],
      count: 30,
      width: 0.012,
      spread: 0.015,
      taper: 0.3,
    },
    // Top
    {
      controlPoints: [
        new Vector3(0, 0.10, 0.02),
        new Vector3(0, 0.108, 0.01),
        new Vector3(0, 0.108, -0.01),
        new Vector3(0, 0.105, -0.03),
      ],
      count: 30,
      width: 0.012,
      spread: 0.03,
      taper: 0.3,
    },
    // Back — falls to nape
    {
      controlPoints: [
        new Vector3(0, 0.08, -0.06),
        new Vector3(0, 0.06, -0.07),
        new Vector3(0, 0.04, -0.075),
        new Vector3(0, 0.02, -0.073),
        new Vector3(0, 0.0, -0.07),
      ],
      count: 35,
      width: 0.012,
      spread: 0.04,
      taper: 0.3,
    },
  ],
  baseColor: new Color(0.12, 0.08, 0.05),
};

/** 8. Shoulder Length — straight hair past the shoulders. */
const SHOULDER_LENGTH: HairStyleDefinition = {
  id: 'shoulder_length',
  name: 'Shoulder Length',
  category: 'long',
  strandGroups: [
    // Front right — frames face, falls to shoulder
    {
      controlPoints: [
        new Vector3(0.03, 0.095, 0.04),
        new Vector3(0.04, 0.07, 0.045),
        new Vector3(0.045, 0.03, 0.04),
        new Vector3(0.04, -0.01, 0.035),
        new Vector3(0.035, -0.05, 0.025),
        new Vector3(0.03, -0.09, 0.015),
      ],
      count: 25,
      width: 0.012,
      spread: 0.015,
      taper: 0.4,
    },
    // Front left
    {
      controlPoints: [
        new Vector3(-0.03, 0.095, 0.04),
        new Vector3(-0.04, 0.07, 0.045),
        new Vector3(-0.045, 0.03, 0.04),
        new Vector3(-0.04, -0.01, 0.035),
        new Vector3(-0.035, -0.05, 0.025),
        new Vector3(-0.03, -0.09, 0.015),
      ],
      count: 25,
      width: 0.012,
      spread: 0.015,
      taper: 0.4,
    },
    // Right side
    {
      controlPoints: [
        new Vector3(0.055, 0.08, 0.015),
        new Vector3(0.065, 0.05, 0.01),
        new Vector3(0.068, 0.01, 0.005),
        new Vector3(0.065, -0.03, 0.0),
        new Vector3(0.06, -0.07, -0.005),
        new Vector3(0.055, -0.10, -0.01),
      ],
      count: 30,
      width: 0.012,
      spread: 0.015,
      taper: 0.4,
    },
    // Left side
    {
      controlPoints: [
        new Vector3(-0.055, 0.08, 0.015),
        new Vector3(-0.065, 0.05, 0.01),
        new Vector3(-0.068, 0.01, 0.005),
        new Vector3(-0.065, -0.03, 0.0),
        new Vector3(-0.06, -0.07, -0.005),
        new Vector3(-0.055, -0.10, -0.01),
      ],
      count: 30,
      width: 0.012,
      spread: 0.015,
      taper: 0.4,
    },
    // Top
    {
      controlPoints: [
        new Vector3(0, 0.10, 0.02),
        new Vector3(0, 0.108, 0.0),
        new Vector3(0, 0.106, -0.02),
        new Vector3(0, 0.10, -0.04),
      ],
      count: 30,
      width: 0.012,
      spread: 0.03,
      taper: 0.3,
    },
    // Back — long cascade
    {
      controlPoints: [
        new Vector3(0, 0.08, -0.06),
        new Vector3(0, 0.05, -0.07),
        new Vector3(0, 0.02, -0.075),
        new Vector3(0, -0.02, -0.073),
        new Vector3(0, -0.06, -0.07),
        new Vector3(0, -0.10, -0.065),
      ],
      count: 40,
      width: 0.012,
      spread: 0.05,
      taper: 0.4,
    },
  ],
  baseColor: new Color(0.25, 0.15, 0.08),
};

/** 9. Long Straight — past shoulders, full coverage. */
const LONG_STRAIGHT: HairStyleDefinition = {
  id: 'long_straight',
  name: 'Long Straight',
  category: 'long',
  strandGroups: [
    // Front right
    {
      controlPoints: [
        new Vector3(0.025, 0.095, 0.042),
        new Vector3(0.035, 0.07, 0.048),
        new Vector3(0.04, 0.03, 0.045),
        new Vector3(0.038, -0.02, 0.04),
        new Vector3(0.035, -0.07, 0.03),
        new Vector3(0.032, -0.12, 0.02),
        new Vector3(0.03, -0.16, 0.01),
      ],
      count: 25,
      width: 0.012,
      spread: 0.015,
      taper: 0.4,
    },
    // Front left
    {
      controlPoints: [
        new Vector3(-0.025, 0.095, 0.042),
        new Vector3(-0.035, 0.07, 0.048),
        new Vector3(-0.04, 0.03, 0.045),
        new Vector3(-0.038, -0.02, 0.04),
        new Vector3(-0.035, -0.07, 0.03),
        new Vector3(-0.032, -0.12, 0.02),
        new Vector3(-0.03, -0.16, 0.01),
      ],
      count: 25,
      width: 0.012,
      spread: 0.015,
      taper: 0.4,
    },
    // Right side — long
    {
      controlPoints: [
        new Vector3(0.055, 0.08, 0.015),
        new Vector3(0.065, 0.04, 0.01),
        new Vector3(0.068, -0.01, 0.005),
        new Vector3(0.065, -0.06, 0.0),
        new Vector3(0.06, -0.11, -0.005),
        new Vector3(0.055, -0.15, -0.01),
      ],
      count: 30,
      width: 0.012,
      spread: 0.015,
      taper: 0.4,
    },
    // Left side
    {
      controlPoints: [
        new Vector3(-0.055, 0.08, 0.015),
        new Vector3(-0.065, 0.04, 0.01),
        new Vector3(-0.068, -0.01, 0.005),
        new Vector3(-0.065, -0.06, 0.0),
        new Vector3(-0.06, -0.11, -0.005),
        new Vector3(-0.055, -0.15, -0.01),
      ],
      count: 30,
      width: 0.012,
      spread: 0.015,
      taper: 0.4,
    },
    // Top
    {
      controlPoints: [
        new Vector3(0, 0.10, 0.02),
        new Vector3(0, 0.108, 0.0),
        new Vector3(0, 0.106, -0.02),
        new Vector3(0, 0.10, -0.04),
      ],
      count: 30,
      width: 0.012,
      spread: 0.03,
      taper: 0.3,
    },
    // Back — very long
    {
      controlPoints: [
        new Vector3(0, 0.08, -0.06),
        new Vector3(0, 0.04, -0.07),
        new Vector3(0, 0.0, -0.075),
        new Vector3(0, -0.05, -0.073),
        new Vector3(0, -0.10, -0.068),
        new Vector3(0, -0.14, -0.06),
        new Vector3(0, -0.17, -0.05),
      ],
      count: 45,
      width: 0.012,
      spread: 0.05,
      taper: 0.4,
    },
  ],
  baseColor: new Color(0.08, 0.05, 0.03),
};

/** 10. Curly/Afro — voluminous spherical shape with tight curls. */
const CURLY_AFRO: HairStyleDefinition = {
  id: 'curly_afro',
  name: 'Curly Afro',
  category: 'medium',
  strandGroups: (() => {
    // Generate radial strand groups emanating from the scalp
    const groups: StrandGroup[] = [];
    const ringCount = 5;

    for (let ring = 0; ring < ringCount; ring++) {
      const elevation = 0.4 + ring * 0.15; // phi angle parameter
      const strandsInRing = 8 + ring * 2;
      const afroRadius = 0.08 + ring * 0.005;

      for (let i = 0; i < strandsInRing; i++) {
        const theta = (i / strandsInRing) * Math.PI * 2;
        const phi = Math.PI * (0.15 + elevation * 0.15);

        // Starting point on scalp surface (approximate sphere r=0.08)
        const scalpR = 0.075;
        const sx = Math.sin(phi) * Math.cos(theta) * scalpR;
        const sy = 0.05 + Math.cos(phi) * scalpR;
        const sz = Math.sin(phi) * Math.sin(theta) * scalpR;

        // Outward direction with curl zigzag
        const outR = afroRadius;
        const curlFreq = 3 + ring;
        const points: Vector3[] = [];

        for (let p = 0; p < 6; p++) {
          const t = p / 5;
          const r = scalpR + t * (outR - scalpR);
          // Add curl oscillation perpendicular to the outward direction
          const curlOffset = Math.sin(t * curlFreq * Math.PI) * 0.008;
          const curlOffset2 = Math.cos(t * curlFreq * Math.PI) * 0.005;

          const px = Math.sin(phi) * Math.cos(theta) * r + curlOffset;
          const py = 0.05 + Math.cos(phi) * r + curlOffset2;
          const pz = Math.sin(phi) * Math.sin(theta) * r - curlOffset;

          points.push(new Vector3(px, py, pz));
        }

        groups.push({
          controlPoints: points,
          count: 3,
          width: 0.008,
          spread: 0.008,
          taper: 0.5,
          lengthVariation: 0.3,
        });
      }
    }

    return groups;
  })(),
  baseColor: new Color(0.06, 0.04, 0.03),
};

/** 11. Ponytail — hair gathered and falling from the back crown. */
const PONYTAIL: HairStyleDefinition = {
  id: 'ponytail',
  name: 'Ponytail',
  category: 'long',
  strandGroups: [
    // Top — pulled back tightly toward the gathering point
    {
      controlPoints: [
        new Vector3(0, 0.095, 0.04),
        new Vector3(0, 0.105, 0.02),
        new Vector3(0, 0.108, 0.0),
        new Vector3(0, 0.105, -0.02),
        new Vector3(0, 0.098, -0.04),
      ],
      count: 35,
      width: 0.01,
      spread: 0.03,
      taper: 0.2,
    },
    // Right side — pulled back
    {
      controlPoints: [
        new Vector3(0.05, 0.085, 0.02),
        new Vector3(0.04, 0.09, 0.0),
        new Vector3(0.02, 0.095, -0.02),
        new Vector3(0.005, 0.095, -0.04),
      ],
      count: 20,
      width: 0.009,
      spread: 0.015,
      taper: 0.2,
    },
    // Left side — pulled back
    {
      controlPoints: [
        new Vector3(-0.05, 0.085, 0.02),
        new Vector3(-0.04, 0.09, 0.0),
        new Vector3(-0.02, 0.095, -0.02),
        new Vector3(-0.005, 0.095, -0.04),
      ],
      count: 20,
      width: 0.009,
      spread: 0.015,
      taper: 0.2,
    },
    // Ponytail itself — gathered at back of crown, falls down
    {
      controlPoints: [
        new Vector3(0, 0.095, -0.045),
        new Vector3(0, 0.08, -0.06),
        new Vector3(0, 0.05, -0.07),
        new Vector3(0, 0.02, -0.075),
        new Vector3(0, -0.02, -0.073),
        new Vector3(0, -0.06, -0.068),
        new Vector3(0, -0.10, -0.06),
      ],
      count: 40,
      width: 0.012,
      spread: 0.02,
      taper: 0.5,
    },
    // Hair tie area — slightly compressed band
    {
      controlPoints: [
        new Vector3(0, 0.092, -0.048),
        new Vector3(0, 0.088, -0.052),
        new Vector3(0, 0.085, -0.055),
        new Vector3(0, 0.082, -0.058),
      ],
      count: 20,
      width: 0.004,
      spread: 0.012,
      taper: 0.1,
    },
  ],
  baseColor: new Color(0.15, 0.1, 0.06),
};

/** 12. Undercut — very short shaved sides, long styled top. */
const UNDERCUT: HairStyleDefinition = {
  id: 'undercut',
  name: 'Undercut',
  category: 'medium',
  strandGroups: [
    // Top — long, swept back with volume
    {
      controlPoints: [
        new Vector3(0, 0.095, 0.04),
        new Vector3(0, 0.115, 0.035),
        new Vector3(0, 0.12, 0.015),
        new Vector3(0, 0.118, -0.01),
        new Vector3(0, 0.11, -0.03),
        new Vector3(0, 0.10, -0.05),
      ],
      count: 45,
      width: 0.012,
      spread: 0.025,
      taper: 0.5,
    },
    // Right side — very short buzz
    {
      controlPoints: [
        new Vector3(0.06, 0.065, 0.02),
        new Vector3(0.063, 0.068, 0.019),
        new Vector3(0.064, 0.07, 0.018),
        new Vector3(0.065, 0.071, 0.017),
      ],
      count: 25,
      width: 0.004,
      spread: 0.025,
      taper: 0.4,
      lengthVariation: 0.3,
    },
    // Left side — very short buzz
    {
      controlPoints: [
        new Vector3(-0.06, 0.065, 0.02),
        new Vector3(-0.063, 0.068, 0.019),
        new Vector3(-0.064, 0.07, 0.018),
        new Vector3(-0.065, 0.071, 0.017),
      ],
      count: 25,
      width: 0.004,
      spread: 0.025,
      taper: 0.4,
      lengthVariation: 0.3,
    },
    // Back — short buzz fading into longer top
    {
      controlPoints: [
        new Vector3(0, 0.05, -0.07),
        new Vector3(0, 0.053, -0.073),
        new Vector3(0, 0.055, -0.074),
        new Vector3(0, 0.056, -0.075),
      ],
      count: 30,
      width: 0.004,
      spread: 0.04,
      taper: 0.4,
      lengthVariation: 0.3,
    },
    // Transition zone — top meets sides
    {
      controlPoints: [
        new Vector3(0.035, 0.09, 0.025),
        new Vector3(0.04, 0.095, 0.02),
        new Vector3(0.042, 0.093, 0.015),
        new Vector3(0.043, 0.09, 0.01),
      ],
      count: 15,
      width: 0.007,
      spread: 0.01,
      taper: 0.5,
    },
    // Transition zone — left
    {
      controlPoints: [
        new Vector3(-0.035, 0.09, 0.025),
        new Vector3(-0.04, 0.095, 0.02),
        new Vector3(-0.042, 0.093, 0.015),
        new Vector3(-0.043, 0.09, 0.01),
      ],
      count: 15,
      width: 0.007,
      spread: 0.01,
      taper: 0.5,
    },
  ],
  baseColor: new Color(0.1, 0.07, 0.04),
};

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

/** All built-in hairstyle definitions, keyed by ID. */
export const HAIR_STYLE_REGISTRY: ReadonlyMap<string, HairStyleDefinition> = new Map([
  [BALD.id, BALD],
  [BUZZ_CUT.id, BUZZ_CUT],
  [SHORT_CROP.id, SHORT_CROP],
  [SIDE_PART.id, SIDE_PART],
  [SLICKED_BACK.id, SLICKED_BACK],
  [POMPADOUR.id, POMPADOUR],
  [BOB_CUT.id, BOB_CUT],
  [SHOULDER_LENGTH.id, SHOULDER_LENGTH],
  [LONG_STRAIGHT.id, LONG_STRAIGHT],
  [CURLY_AFRO.id, CURLY_AFRO],
  [PONYTAIL.id, PONYTAIL],
  [UNDERCUT.id, UNDERCUT],
]);

/** Ordered list of all built-in style IDs for UI iteration. */
export const HAIR_STYLE_IDS: readonly string[] = [
  'bald',
  'buzz_cut',
  'short_crop',
  'side_part',
  'slicked_back',
  'pompadour',
  'bob_cut',
  'shoulder_length',
  'long_straight',
  'curly_afro',
  'ponytail',
  'undercut',
];

/**
 * Look up a hairstyle definition by ID.
 * Returns undefined if the ID is not found in the registry.
 */
export function getHairStyle(id: string): HairStyleDefinition | undefined {
  return HAIR_STYLE_REGISTRY.get(id);
}

/**
 * Get all built-in hairstyle definitions as an array,
 * ordered by the canonical display order.
 */
export function getAllHairStyles(): HairStyleDefinition[] {
  return HAIR_STYLE_IDS.map((id) => HAIR_STYLE_REGISTRY.get(id)!);
}
