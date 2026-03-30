/**
 * Procedural Facial Hair Texture Generator — Alpha-masked UV overlay for FLAME
 *
 * Generates a facial hair texture as a canvas-based alpha mask in FLAME UV space.
 * The texture is designed to be composited onto the face mesh as a non-destructive
 * overlay layer (same pipeline as TextureLayers scars/tattoos/makeup).
 *
 * Technique:
 *   1. Define UV-space regions for each facial hair zone (chin, cheeks, etc.)
 *   2. For each pixel, evaluate the region coverage mask
 *   3. Generate noise-based hair strand patterns with directional flow
 *   4. Write RGB = hair color, A = strand alpha * coverage * density
 *
 * The FLAME UV layout places:
 *   - Chin area:      roughly U [0.38, 0.62], V [0.55, 0.70]
 *   - Upper lip:      roughly U [0.40, 0.60], V [0.48, 0.55]
 *   - Cheeks:         roughly U [0.15, 0.38] and [0.62, 0.85], V [0.40, 0.65]
 *   - Jawline:        roughly U [0.15, 0.85], V [0.65, 0.75]
 *   - Sideburns:      roughly U [0.08, 0.18] and [0.82, 0.92], V [0.25, 0.55]
 *   - Neckline:       roughly U [0.25, 0.75], V [0.75, 0.90]
 *   - Soul patch:     roughly U [0.46, 0.54], V [0.56, 0.62]
 *
 * These are approximate regions that work with the standard FLAME UV unwrap.
 */

import { CanvasTexture, Color, RepeatWrapping, LinearFilter } from "three";

// Re-export types from the editor package for standalone usage
export interface FacialHairCoverage {
  chin: number;
  cheeks: number;
  upperLip: number;
  jawline: number;
  sideburns: number;
  neckline: number;
  soulPatch: number;
}

export interface FacialHairPreset {
  id: string;
  name: string;
  category: 'clean-shaven' | 'stubble' | 'mustache' | 'goatee' | 'full-beard' | 'sideburns';
  density: number;
  length: number;
  coverage: FacialHairCoverage;
  defaultColor: string;
}

// ---------------------------------------------------------------------------
// UV-space Region Definitions
// ---------------------------------------------------------------------------

/**
 * A UV-space region defined by center, radii (elliptical), and optional
 * rotation. The soft-edge falloff creates natural blending at boundaries.
 */
interface UVRegion {
  /** Center U coordinate [0, 1] */
  cx: number;
  /** Center V coordinate [0, 1] */
  cy: number;
  /** Horizontal radius in UV space */
  rx: number;
  /** Vertical radius in UV space */
  ry: number;
  /** Falloff exponent (higher = sharper edge, default 2) */
  falloff: number;
}

/**
 * FLAME UV region masks for each facial hair zone.
 * Each zone may have multiple sub-regions (e.g., left + right cheek).
 */
const REGION_MASKS: Record<keyof FacialHairCoverage, UVRegion[]> = {
  chin: [
    { cx: 0.50, cy: 0.62, rx: 0.12, ry: 0.08, falloff: 2.0 },
  ],
  cheeks: [
    { cx: 0.26, cy: 0.52, rx: 0.11, ry: 0.12, falloff: 2.5 },
    { cx: 0.74, cy: 0.52, rx: 0.11, ry: 0.12, falloff: 2.5 },
  ],
  upperLip: [
    { cx: 0.50, cy: 0.51, rx: 0.10, ry: 0.035, falloff: 2.0 },
  ],
  jawline: [
    { cx: 0.50, cy: 0.70, rx: 0.35, ry: 0.05, falloff: 1.8 },
  ],
  sideburns: [
    { cx: 0.13, cy: 0.40, rx: 0.055, ry: 0.14, falloff: 2.0 },
    { cx: 0.87, cy: 0.40, rx: 0.055, ry: 0.14, falloff: 2.0 },
  ],
  neckline: [
    { cx: 0.50, cy: 0.82, rx: 0.24, ry: 0.07, falloff: 2.5 },
  ],
  soulPatch: [
    { cx: 0.50, cy: 0.58, rx: 0.04, ry: 0.03, falloff: 1.5 },
  ],
};

/**
 * Hair growth direction vectors in UV space per region.
 * These guide the orientation of procedural strand noise.
 * [du, dv] — positive V is downward in texture space.
 */
const GROWTH_DIRECTIONS: Record<keyof FacialHairCoverage, [number, number]> = {
  chin:      [0.0, 1.0],      // Downward
  cheeks:    [0.0, 0.9],      // Slightly outward + downward (mirrored per side)
  upperLip:  [0.0, 1.0],      // Downward
  jawline:   [0.0, 0.7],      // Downward along jaw
  sideburns: [0.0, 1.0],      // Downward
  neckline:  [0.0, 1.0],      // Downward
  soulPatch: [0.0, 1.0],      // Downward
};

// ---------------------------------------------------------------------------
// Noise Functions
// ---------------------------------------------------------------------------

/**
 * Simple 2D hash for deterministic pseudo-random values.
 * Returns a value in [0, 1].
 */
function hash2d(x: number, y: number): number {
  let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  h = h - Math.floor(h);
  return h;
}

/**
 * 2D value noise with smooth interpolation.
 * Returns a value in [0, 1].
 */
function valueNoise2d(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;

  // Smoothstep interpolation
  const sx = fx * fx * (3.0 - 2.0 * fx);
  const sy = fy * fy * (3.0 - 2.0 * fy);

  const n00 = hash2d(ix, iy);
  const n10 = hash2d(ix + 1, iy);
  const n01 = hash2d(ix, iy + 1);
  const n11 = hash2d(ix + 1, iy + 1);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;

  return nx0 + (nx1 - nx0) * sy;
}

/**
 * Fractal Brownian Motion — layer multiple octaves of noise for natural detail.
 */
function fbm(x: number, y: number, octaves: number, lacunarity: number, gain: number): number {
  let value = 0;
  let amplitude = 1.0;
  let frequency = 1.0;
  let maxValue = 0;

  for (let i = 0; i < octaves; i++) {
    value += amplitude * valueNoise2d(x * frequency, y * frequency);
    maxValue += amplitude;
    amplitude *= gain;
    frequency *= lacunarity;
  }

  return value / maxValue;
}

/**
 * Directional strand noise — creates thin parallel lines oriented along
 * a growth direction vector, simulating individual hair strands.
 *
 * The trick: project the UV coordinate onto the perpendicular axis of the
 * growth direction, then apply high-frequency noise along that axis.
 * Low-frequency noise along the growth direction adds natural variation.
 *
 * @param u          UV x coordinate
 * @param v          UV y coordinate
 * @param dirU       Growth direction U component
 * @param dirV       Growth direction V component
 * @param frequency  Strand spacing frequency (higher = more strands per unit)
 * @param length     Hair length factor [0, 1] — affects noise character
 * @returns          Strand intensity [0, 1]
 */
function strandNoise(
  u: number,
  v: number,
  dirU: number,
  dirV: number,
  frequency: number,
  length: number,
): number {
  // Normalize direction
  const mag = Math.sqrt(dirU * dirU + dirV * dirV) || 1;
  const ndx = dirU / mag;
  const ndy = dirV / mag;

  // Perpendicular direction
  const px = -ndy;
  const py = ndx;

  // Project UV onto perpendicular axis (across strands)
  const crossCoord = u * px + v * py;
  // Project UV onto parallel axis (along strands)
  const alongCoord = u * ndx + v * ndy;

  // High-frequency sinusoidal pattern across strands
  const strandBase = Math.sin(crossCoord * frequency * Math.PI * 2.0);

  // Add noise variation to prevent perfectly uniform strands
  const wobble = valueNoise2d(crossCoord * frequency * 3.0, alongCoord * frequency * 0.8) * 0.4;
  const strandValue = strandBase + wobble;

  // Threshold to create discrete strands (higher threshold = thinner strands)
  const threshold = 0.3 + (1.0 - length) * 0.4; // Shorter hair = thinner strands
  const strand = Math.max(0, (strandValue - threshold) / (1.0 - threshold));

  // Along-strand variation (breaks up uniform strands into finite lengths)
  const lengthBreak = fbm(
    alongCoord * frequency * 2.0 + 47.3,
    crossCoord * frequency * 1.5 + 13.7,
    3,
    2.0,
    0.5,
  );
  const lengthMask = smoothstep(0.25, 0.55, lengthBreak);

  // Fine detail noise for individual hair variation
  const detail = fbm(u * 200.0, v * 200.0, 2, 2.0, 0.5);
  const detailMask = smoothstep(0.3 - length * 0.15, 0.5, detail);

  return strand * lengthMask * detailMask;
}

/**
 * GLSL-style smoothstep.
 */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------------------
// Region Evaluation
// ---------------------------------------------------------------------------

/**
 * Evaluate how strongly a UV point falls within a given elliptical region.
 * Returns 0 outside the region, 1 at the center, smooth falloff in between.
 */
function evaluateRegion(u: number, v: number, region: UVRegion): number {
  const dx = (u - region.cx) / region.rx;
  const dy = (v - region.cy) / region.ry;
  const dist = Math.sqrt(dx * dx + dy * dy);

  if (dist >= 1.0) return 0.0;

  // Smooth falloff from center (1.0) to edge (0.0)
  return Math.pow(1.0 - dist, region.falloff);
}

/**
 * Evaluate the combined mask value for a facial hair zone at a UV point.
 * Takes the maximum across all sub-regions for the zone.
 */
function evaluateZoneMask(
  u: number,
  v: number,
  zone: keyof FacialHairCoverage,
  coverageWeight: number,
): number {
  if (coverageWeight <= 0) return 0;

  const regions = REGION_MASKS[zone];
  let maxMask = 0;
  for (const region of regions) {
    maxMask = Math.max(maxMask, evaluateRegion(u, v, region));
  }

  return maxMask * coverageWeight;
}

// ---------------------------------------------------------------------------
// Main Generator
// ---------------------------------------------------------------------------

/**
 * Generate a facial hair alpha-mask texture in FLAME UV space.
 *
 * The output is a CanvasTexture where:
 *   - RGB channels = hair color
 *   - Alpha channel = hair coverage (strand pattern * region mask * density)
 *
 * This texture can be applied as a non-destructive overlay on the face mesh,
 * composited using the TextureLayers pipeline.
 *
 * Usage:
 * ```typescript
 * import { generateFacialHairTexture, type FacialHairPreset } from '@morphaze/render';
 *
 * const preset: FacialHairPreset = FACIAL_HAIR_PRESETS[7]; // Full Beard
 * const color = new THREE.Color('#3d2b1f');
 * const texture = generateFacialHairTexture(preset, color, 512);
 *
 * // Apply as overlay material or pass to TextureLayers compositor
 * faceMaterial.alphaMap = texture;
 * ```
 *
 * @param preset      Facial hair preset defining coverage, density, and length
 * @param color       Hair color as THREE.Color
 * @param resolution  Texture resolution in pixels (default 512, power of 2 recommended)
 * @returns           CanvasTexture with RGBA facial hair data
 */
export function generateFacialHairTexture(
  preset: FacialHairPreset,
  color: Color,
  resolution: number = 512,
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = resolution;
  canvas.height = resolution;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Failed to create 2D canvas context for facial hair texture");
  }

  // Early exit for clean-shaven — return fully transparent texture
  if (preset.density <= 0) {
    ctx.clearRect(0, 0, resolution, resolution);
    const tex = new CanvasTexture(canvas);
    tex.flipY = false;
    return tex;
  }

  const imageData = ctx.createImageData(resolution, resolution);
  const data = imageData.data;

  // Hair color in 0-255 range
  const r = Math.round(color.r * 255);
  const g = Math.round(color.g * 255);
  const b = Math.round(color.b * 255);

  const { coverage, density, length } = preset;

  // Strand frequency scales with density and length:
  //   - Stubble (short, sparse): very high frequency, thin strands
  //   - Full beard (long, dense): lower frequency, thicker strands
  const baseFrequency = 80 + (1.0 - length) * 120; // 80-200 cycles across UV

  // Zones to evaluate
  const zones: (keyof FacialHairCoverage)[] = [
    'chin', 'cheeks', 'upperLip', 'jawline', 'sideburns', 'neckline', 'soulPatch',
  ];

  for (let py = 0; py < resolution; py++) {
    const v = py / resolution;

    for (let px = 0; px < resolution; px++) {
      const u = px / resolution;
      const idx = (py * resolution + px) * 4;

      // Evaluate combined mask across all facial hair zones
      let totalMask = 0;
      let weightedDirU = 0;
      let weightedDirV = 0;

      for (const zone of zones) {
        const coverageWeight = coverage[zone];
        if (coverageWeight <= 0) continue;

        const mask = evaluateZoneMask(u, v, zone, coverageWeight);
        if (mask <= 0) continue;

        totalMask = Math.max(totalMask, mask);

        // Blend growth directions weighted by mask contribution
        const [du, dv] = GROWTH_DIRECTIONS[zone];

        // For cheeks, mirror the horizontal direction based on which side
        let adjustedDu = du;
        if (zone === 'cheeks') {
          adjustedDu = u < 0.5 ? -0.3 : 0.3; // Outward from center
        }

        weightedDirU += adjustedDu * mask;
        weightedDirV += dv * mask;
      }

      if (totalMask <= 0.001) {
        // No coverage — fully transparent
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 0;
        continue;
      }

      // Normalise blended direction
      const dirMag = Math.sqrt(weightedDirU * weightedDirU + weightedDirV * weightedDirV) || 1;

      // Generate strand pattern
      const strand = strandNoise(
        u,
        v,
        weightedDirU / dirMag,
        weightedDirV / dirMag,
        baseFrequency,
        length,
      );

      // Add micro-variation: per-pixel noise that simulates individual follicles
      const follicleNoise = hash2d(
        Math.floor(u * resolution * 2.0),
        Math.floor(v * resolution * 2.0),
      );
      const follicleThreshold = 1.0 - density;
      const follicleMask = follicleNoise > follicleThreshold ? 1.0 : 0.0;

      // Combine: strand pattern * region mask * follicle mask * global density
      let alpha = strand * totalMask * follicleMask;

      // Apply density as an overall multiplier with soft curve
      alpha *= smoothstep(0.0, 0.5, density) * 1.5;

      // Slight colour variation per strand for realism
      const colorVar = 1.0 - (hash2d(px * 0.1, py * 0.1) * 0.15);

      // Clamp
      alpha = Math.max(0, Math.min(1, alpha));

      data[idx]     = Math.round(r * colorVar);
      data[idx + 1] = Math.round(g * colorVar);
      data[idx + 2] = Math.round(b * colorVar);
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(imageData, 0, 0);

  // ── Post-process: slight Gaussian-like blur for anti-aliasing ──
  // We apply a simple box blur pass on the alpha channel to soften strand edges
  applyAlphaSmooth(ctx, imageData, resolution);

  const texture = new CanvasTexture(canvas);
  texture.flipY = false;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;

  return texture;
}

/**
 * Apply a lightweight 3x3 box blur to the alpha channel only.
 * This softens strand edges and removes single-pixel noise.
 */
function applyAlphaSmooth(
  ctx: CanvasRenderingContext2D,
  srcData: ImageData,
  resolution: number,
): void {
  const src = srcData.data;
  const dst = new Uint8ClampedArray(src.length);
  dst.set(src);

  for (let y = 1; y < resolution - 1; y++) {
    for (let x = 1; x < resolution - 1; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          sum += src[((y + dy) * resolution + (x + dx)) * 4 + 3];
        }
      }
      const idx = (y * resolution + x) * 4;
      // Blend: 60% original + 40% blurred for subtle softening
      dst[idx + 3] = Math.round(src[idx + 3] * 0.6 + (sum / 9) * 0.4);
    }
  }

  // Copy smoothed alpha back and put the result
  for (let i = 3; i < dst.length; i += 4) {
    src[i] = dst[i];
  }
  ctx.putImageData(srcData, 0, 0);
}
