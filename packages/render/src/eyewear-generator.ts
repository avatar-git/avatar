/**
 * Procedural Eyewear Generator — Glasses geometry for FLAME avatars.
 *
 * Generates eyewear (glasses, sunglasses) as Three.js groups composed of:
 * - Two lens shapes (torus rings or shaped outlines)
 * - A bridge connecting the lenses across the nose
 * - Temple arms extending to the ears
 * - Lens fills (transparent/tinted flat discs)
 *
 * All geometry is positioned relative to FLAME head eye region
 * (approximately x=+/-0.03, y=0.06, z=0.04 in FLAME space).
 *
 * Styles: round, rectangular, aviator, cat-eye, wayfarer, rimless
 *
 * Covers items: #345 (eyewear generator), #346 (eyewear styles)
 */

import {
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Shape,
  TorusGeometry,
  Vector2,
} from 'three';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type EyewearStyle = 'round' | 'rectangular' | 'aviator' | 'cat-eye' | 'wayfarer' | 'rimless';

export interface EyewearConfig {
  style: EyewearStyle;
  /** Frame color (default: black) */
  frameColor?: Color;
  /** Lens color (default: transparent) */
  lensColor?: Color;
  /** Lens opacity 0-1 (default: 0.1 for glasses, 0.7 for sunglasses) */
  lensOpacity?: number;
  /** Frame thickness scale (default: 1.0) */
  frameThickness?: number;
  /** Overall scale (default: 1.0) */
  scale?: number;
}

// ---------------------------------------------------------------------------
// Constants — FLAME Head Positioning
// ---------------------------------------------------------------------------

/** Eye socket centers in FLAME space (approximately) */
const EYE_LEFT_X = 0.032;
const EYE_RIGHT_X = -0.032;
const EYE_Y = 0.063;
const EYE_Z = 0.042;

/** Bridge of nose position */
const BRIDGE_Y = 0.058;
const BRIDGE_Z = 0.048;

/** Temple arm endpoint (near ear) */
const TEMPLE_END_X_OFFSET = 0.075; // From eye center outward
const TEMPLE_END_Z = -0.06;

/** Default lens radius for round style */
const DEFAULT_LENS_RADIUS = 0.018;

/** Frame tube radius */
const BASE_FRAME_TUBE_RADIUS = 0.0015;

/** Geometry detail */
const TUBE_SEGMENTS = 8;
const RADIAL_SEGMENTS = 32;

// ---------------------------------------------------------------------------
// Lens Shape Generators
// ---------------------------------------------------------------------------

/**
 * Create a round lens outline (torus ring).
 */
function createRoundLensRing(
  radius: number,
  tubeRadius: number,
): BufferGeometry {
  return new TorusGeometry(radius, tubeRadius, TUBE_SEGMENTS, RADIAL_SEGMENTS);
}

/**
 * Create a rectangular lens outline using extruded shape.
 */
function createRectangularLensRing(
  width: number,
  height: number,
  tubeRadius: number,
  cornerRadius: number,
): BufferGeometry {
  const shape = new Shape();
  const hw = width / 2;
  const hh = height / 2;
  const cr = cornerRadius;

  shape.moveTo(-hw + cr, -hh);
  shape.lineTo(hw - cr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  shape.lineTo(hw, hh - cr);
  shape.quadraticCurveTo(hw, hh, hw - cr, hh);
  shape.lineTo(-hw + cr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  shape.lineTo(-hw, -hh + cr);
  shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);

  const extrudeSettings = {
    steps: 1,
    depth: tubeRadius * 2,
    bevelEnabled: true,
    bevelThickness: tubeRadius,
    bevelSize: tubeRadius,
    bevelSegments: 3,
  };

  return new ExtrudeGeometry(shape, extrudeSettings);
}

/**
 * Create an aviator lens outline (teardrop shape).
 */
function createAviatorLensRing(
  radius: number,
  tubeRadius: number,
): BufferGeometry {
  const shape = new Shape();
  const r = radius;

  // Aviator: wider top, narrower bottom with slight teardrop
  shape.moveTo(0, -r * 1.1);
  shape.quadraticCurveTo(r * 0.8, -r * 1.0, r * 1.1, -r * 0.1);
  shape.quadraticCurveTo(r * 1.1, r * 0.6, r * 0.5, r * 0.85);
  shape.lineTo(-r * 0.5, r * 0.85);
  shape.quadraticCurveTo(-r * 1.1, r * 0.6, -r * 1.1, -r * 0.1);
  shape.quadraticCurveTo(-r * 0.8, -r * 1.0, 0, -r * 1.1);

  const extrudeSettings = {
    steps: 1,
    depth: tubeRadius * 2,
    bevelEnabled: true,
    bevelThickness: tubeRadius * 0.8,
    bevelSize: tubeRadius * 0.8,
    bevelSegments: 2,
  };

  return new ExtrudeGeometry(shape, extrudeSettings);
}

/**
 * Create a cat-eye lens outline (upswept corners).
 */
function createCatEyeLensRing(
  radius: number,
  tubeRadius: number,
): BufferGeometry {
  const shape = new Shape();
  const r = radius;

  shape.moveTo(-r * 0.9, -r * 0.7);
  shape.quadraticCurveTo(0, -r * 0.9, r * 0.9, -r * 0.7);
  shape.quadraticCurveTo(r * 1.3, -r * 0.2, r * 1.2, r * 0.5);
  shape.quadraticCurveTo(r * 1.1, r * 1.0, r * 0.6, r * 0.7);
  shape.lineTo(-r * 0.6, r * 0.7);
  shape.quadraticCurveTo(-r * 1.1, r * 1.0, -r * 1.2, r * 0.5);
  shape.quadraticCurveTo(-r * 1.3, -r * 0.2, -r * 0.9, -r * 0.7);

  const extrudeSettings = {
    steps: 1,
    depth: tubeRadius * 2,
    bevelEnabled: true,
    bevelThickness: tubeRadius * 0.8,
    bevelSize: tubeRadius * 0.8,
    bevelSegments: 2,
  };

  return new ExtrudeGeometry(shape, extrudeSettings);
}

/**
 * Create a wayfarer lens outline (slightly trapezoidal, wider at top).
 */
function createWayfarerLensRing(
  radius: number,
  tubeRadius: number,
): BufferGeometry {
  const shape = new Shape();
  const r = radius;

  const topW = r * 1.15;
  const botW = r * 0.95;
  const h = r * 0.85;
  const cr = r * 0.12;

  shape.moveTo(-botW + cr, -h);
  shape.lineTo(botW - cr, -h);
  shape.quadraticCurveTo(botW, -h, botW, -h + cr);
  shape.lineTo(topW, h - cr);
  shape.quadraticCurveTo(topW, h, topW - cr, h);
  shape.lineTo(-topW + cr, h);
  shape.quadraticCurveTo(-topW, h, -topW, h - cr);
  shape.lineTo(-botW, -h + cr);
  shape.quadraticCurveTo(-botW, -h, -botW + cr, -h);

  const extrudeSettings = {
    steps: 1,
    depth: tubeRadius * 2,
    bevelEnabled: true,
    bevelThickness: tubeRadius,
    bevelSize: tubeRadius,
    bevelSegments: 2,
  };

  return new ExtrudeGeometry(shape, extrudeSettings);
}

// ---------------------------------------------------------------------------
// Lens Fill (transparent disc)
// ---------------------------------------------------------------------------

/**
 * Create a flat disc to fill the lens aperture.
 */
function createLensFill(
  style: EyewearStyle,
  radius: number,
): BufferGeometry {
  switch (style) {
    case 'round':
    case 'rimless':
      return new CircleGeometry(radius * 0.95, RADIAL_SEGMENTS);

    case 'rectangular': {
      const shape = new Shape();
      const w = radius * 1.1;
      const h = radius * 0.75;
      shape.moveTo(-w, -h);
      shape.lineTo(w, -h);
      shape.lineTo(w, h);
      shape.lineTo(-w, h);
      shape.closePath();
      return new ExtrudeGeometry(shape, { depth: 0.0005, bevelEnabled: false });
    }

    case 'aviator':
    case 'cat-eye':
    case 'wayfarer':
      // For complex shapes, approximate with a slightly smaller circle
      return new CircleGeometry(radius * 0.88, RADIAL_SEGMENTS);
  }
}

// ---------------------------------------------------------------------------
// Temple Arms & Bridge
// ---------------------------------------------------------------------------

/**
 * Create a bridge connecting two lens rings across the nose.
 */
function createBridge(
  leftX: number,
  rightX: number,
  y: number,
  z: number,
  tubeRadius: number,
): Mesh {
  const length = leftX - rightX;
  const geom = new CylinderGeometry(tubeRadius, tubeRadius, length, TUBE_SEGMENTS);
  geom.rotateZ(Math.PI / 2);

  const mesh = new Mesh(geom);
  mesh.position.set((leftX + rightX) / 2, y, z);
  return mesh;
}

/**
 * Create a temple arm from the lens edge to the ear area.
 */
function createTempleArm(
  startX: number,
  startY: number,
  startZ: number,
  endX: number,
  endZ: number,
  tubeRadius: number,
): Mesh {
  const dx = endX - startX;
  const dz = endZ - startZ;
  const length = Math.sqrt(dx * dx + dz * dz);

  const geom = new CylinderGeometry(
    tubeRadius * 0.8, tubeRadius * 0.6, length, TUBE_SEGMENTS,
  );

  // Orient along the X-Z plane
  const angle = Math.atan2(dz, dx);
  geom.rotateZ(Math.PI / 2);
  geom.rotateX(-angle + Math.PI / 2);

  // Slight downward slope toward the ear
  geom.rotateZ(0.05);

  const mesh = new Mesh(geom);
  mesh.position.set(
    (startX + endX) / 2,
    startY - 0.002,
    (startZ + endZ) / 2,
  );
  return mesh;
}

// ---------------------------------------------------------------------------
// Main Generator
// ---------------------------------------------------------------------------

/**
 * Generate procedural eyewear geometry positioned for a FLAME head.
 *
 * Each glasses style is built from:
 * - Two lens shapes (torus rings or extruded outlines)
 * - A bridge connecting the lenses across the nose
 * - Temple arms extending toward the ears
 * - Transparent/tinted lens fills
 *
 * Usage:
 * ```typescript
 * const glasses = generateEyewear('round', new Color(0x333333));
 * flameHeadBone.add(glasses);
 * ```
 *
 * @param style       Eyewear style
 * @param color       Frame color (default: dark gray)
 * @param lensColor   Lens tint color (default: near-white)
 * @param lensOpacity Lens opacity 0-1 (default: 0.1)
 * @returns           Three.js Group containing all eyewear geometry
 */
export function generateEyewear(
  style: EyewearStyle,
  color?: Color,
  lensColor?: Color,
  lensOpacity?: number,
): Group {
  return generateEyewearFromConfig({
    style,
    frameColor: color,
    lensColor,
    lensOpacity,
  });
}

/**
 * Generate eyewear from a full config object.
 */
export function generateEyewearFromConfig(config: EyewearConfig): Group {
  const style = config.style;
  const frameColor = config.frameColor ?? new Color(0.15, 0.15, 0.15);
  const lensColorVal = config.lensColor ?? new Color(0.95, 0.95, 0.98);
  const defaultOpacity = style === 'round' || style === 'rimless' ? 0.1 : 0.6;
  const lensOpacity = config.lensOpacity ?? defaultOpacity;
  const thicknessScale = config.frameThickness ?? 1.0;
  const overallScale = config.scale ?? 1.0;

  const tubeRadius = BASE_FRAME_TUBE_RADIUS * thicknessScale;
  const lensRadius = DEFAULT_LENS_RADIUS;

  const group = new Group();
  group.name = `Eyewear_${style}`;

  // ── Frame material ──

  const frameMat = new MeshStandardMaterial({
    color: frameColor,
    roughness: 0.3,
    metalness: 0.6,
  });

  // ── Lens material ──

  const lensMat = new MeshPhysicalMaterial({
    color: lensColorVal,
    transparent: true,
    opacity: lensOpacity,
    roughness: 0.05,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    side: DoubleSide,
    depthWrite: false,
  });

  // ── Create lens rings ──

  let leftLensGeom: BufferGeometry;
  let rightLensGeom: BufferGeometry;

  switch (style) {
    case 'round':
      leftLensGeom = createRoundLensRing(lensRadius, tubeRadius);
      rightLensGeom = createRoundLensRing(lensRadius, tubeRadius);
      break;

    case 'rectangular':
      leftLensGeom = createRectangularLensRing(
        lensRadius * 2.2, lensRadius * 1.5, tubeRadius, lensRadius * 0.15,
      );
      rightLensGeom = createRectangularLensRing(
        lensRadius * 2.2, lensRadius * 1.5, tubeRadius, lensRadius * 0.15,
      );
      break;

    case 'aviator':
      leftLensGeom = createAviatorLensRing(lensRadius, tubeRadius);
      rightLensGeom = createAviatorLensRing(lensRadius, tubeRadius);
      break;

    case 'cat-eye':
      leftLensGeom = createCatEyeLensRing(lensRadius, tubeRadius);
      rightLensGeom = createCatEyeLensRing(lensRadius, tubeRadius);
      break;

    case 'wayfarer':
      leftLensGeom = createWayfarerLensRing(lensRadius, tubeRadius);
      rightLensGeom = createWayfarerLensRing(lensRadius, tubeRadius);
      break;

    case 'rimless':
      // Rimless: no frame ring, just lens fills
      leftLensGeom = new BufferGeometry(); // Empty — no frame
      rightLensGeom = new BufferGeometry();
      break;
  }

  // Position lens rings at eye locations
  if (style !== 'rimless') {
    const leftRing = new Mesh(leftLensGeom, frameMat);
    leftRing.name = 'LeftLensFrame';
    leftRing.position.set(EYE_LEFT_X, EYE_Y, EYE_Z);
    group.add(leftRing);

    const rightRing = new Mesh(rightLensGeom, frameMat);
    rightRing.name = 'RightLensFrame';
    rightRing.position.set(EYE_RIGHT_X, EYE_Y, EYE_Z);
    // Mirror the right lens for non-symmetric styles
    if (style === 'cat-eye') {
      rightRing.scale.x = -1;
    }
    group.add(rightRing);
  }

  // ── Create lens fills ──

  const leftFillGeom = createLensFill(style, lensRadius);
  const leftFill = new Mesh(leftFillGeom, lensMat);
  leftFill.name = 'LeftLens';
  leftFill.position.set(EYE_LEFT_X, EYE_Y, EYE_Z);
  group.add(leftFill);

  const rightFillGeom = createLensFill(style, lensRadius);
  const rightFill = new Mesh(rightFillGeom, lensMat);
  rightFill.name = 'RightLens';
  rightFill.position.set(EYE_RIGHT_X, EYE_Y, EYE_Z);
  group.add(rightFill);

  // ── Bridge ──

  const bridgeInnerLeft = EYE_LEFT_X - lensRadius * 0.85;
  const bridgeInnerRight = EYE_RIGHT_X + lensRadius * 0.85;
  const bridge = createBridge(bridgeInnerLeft, bridgeInnerRight, BRIDGE_Y, BRIDGE_Z, tubeRadius);
  bridge.name = 'Bridge';
  bridge.material = frameMat;
  group.add(bridge);

  // ── Nose pads (small cylinders) ──

  for (const side of [1, -1]) {
    const padGeom = new CylinderGeometry(tubeRadius * 1.5, tubeRadius * 1.5, tubeRadius * 2, 6);
    padGeom.rotateX(Math.PI / 2);
    const pad = new Mesh(padGeom, frameMat);
    pad.name = side > 0 ? 'LeftNosePad' : 'RightNosePad';
    pad.position.set(
      side * 0.008,
      BRIDGE_Y - 0.006,
      BRIDGE_Z + 0.002,
    );
    group.add(pad);
  }

  // ── Temple arms ──

  const leftTemple = createTempleArm(
    EYE_LEFT_X + lensRadius * 0.9, EYE_Y, EYE_Z,
    EYE_LEFT_X + TEMPLE_END_X_OFFSET, TEMPLE_END_Z,
    tubeRadius,
  );
  leftTemple.name = 'LeftTemple';
  leftTemple.material = frameMat;
  group.add(leftTemple);

  const rightTemple = createTempleArm(
    EYE_RIGHT_X - lensRadius * 0.9, EYE_Y, EYE_Z,
    EYE_RIGHT_X - TEMPLE_END_X_OFFSET, TEMPLE_END_Z,
    tubeRadius,
  );
  rightTemple.name = 'RightTemple';
  rightTemple.material = frameMat;
  group.add(rightTemple);

  // ── Apply overall scale ──

  if (overallScale !== 1.0) {
    group.scale.setScalar(overallScale);
  }

  // ── Attach dispose metadata ──

  group.userData.dispose = (): void => {
    frameMat.dispose();
    lensMat.dispose();
    group.traverse((child) => {
      if (child instanceof Mesh) {
        child.geometry.dispose();
      }
    });
  };

  return group;
}

/**
 * Dispose all geometry and materials in an eyewear group.
 */
export function disposeEyewear(group: Group): void {
  if (typeof group.userData.dispose === 'function') {
    group.userData.dispose();
  }
}

// ---------------------------------------------------------------------------
// Preset Mappings — Connects to EyewearSelector asset IDs
// ---------------------------------------------------------------------------

/** Map from EyewearSelector asset IDs to eyewear generator configs */
export const EYEWEAR_PRESET_CONFIGS: Record<string, EyewearConfig> = {
  round_glasses: {
    style: 'round',
    frameColor: new Color(0.25, 0.22, 0.18),
    lensColor: new Color(0.97, 0.97, 1.0),
    lensOpacity: 0.08,
  },
  square_glasses: {
    style: 'rectangular',
    frameColor: new Color(0.1, 0.1, 0.12),
    lensColor: new Color(0.97, 0.97, 1.0),
    lensOpacity: 0.08,
  },
  aviator: {
    style: 'aviator',
    frameColor: new Color(0.7, 0.65, 0.5),
    lensColor: new Color(0.3, 0.25, 0.15),
    lensOpacity: 0.7,
    frameThickness: 0.8,
  },
  wayfarers: {
    style: 'wayfarer',
    frameColor: new Color(0.08, 0.08, 0.1),
    lensColor: new Color(0.1, 0.1, 0.1),
    lensOpacity: 0.75,
    frameThickness: 1.3,
  },
};

/**
 * Generate eyewear from an EyewearSelector asset ID.
 * Returns null if the ID is not recognized or is 'none'.
 */
export function generateEyewearFromPreset(assetId: string): Group | null {
  if (assetId === 'none' || !EYEWEAR_PRESET_CONFIGS[assetId]) {
    return null;
  }
  return generateEyewearFromConfig(EYEWEAR_PRESET_CONFIGS[assetId]);
}
