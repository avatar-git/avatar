/**
 * TSL Eye Shader — HD Photorealistic Eye Rendering
 *
 * Implements anatomically accurate eye rendering with:
 *
 * EYEBALL MATERIAL (createEyeMaterial):
 * - Iris: Parallax-offset UVs with radial fiber pattern, collarette, and crypts
 * - Pupil: Sharp dark edge with dynamic dilation
 * - Sclera: Texture-sampled or procedural with vein patterns
 * - Limbal ring: Dark ring at iris/sclera boundary
 * - Eye socket AO: Darkening at eyeball edges where it meets eyelids
 *
 * CORNEA MATERIAL (createEyeCorneaMaterial):
 * - Transmission 0.95 with IOR 1.336 (human cornea)
 * - Mirror-like clearcoat for wet cornea highlight
 * - Tear film iridescence at grazing angles
 * - Environment map reflection on cornea surface
 *
 * TSL compiles to WGSL (WebGPU) or GLSL (WebGL) automatically.
 */

import {
  float,
  vec2,
  vec3,
  vec4,
  uniform,
  uv,
  texture,
  positionViewDirection,
  mix,
  clamp,
  dot,
  max,
  abs,
  sub,
  mul,
  add,
  smoothstep,
  Fn,
  sin,
  fract,
  floor,
  atan2,
} from "three/tsl";
import { MeshPhysicalNodeMaterial } from "three/webgpu";
import { Color, Texture } from "three";

export interface EyeShaderConfig {
  /** Iris texture (color pattern) */
  irisTexture?: Texture;
  /** Sclera (white of eye) texture */
  scleraTexture?: Texture;
  /** Iris color */
  irisColor?: Color;
  /** Pupil dilation [0, 1] — 0 = fully contracted, 1 = fully dilated */
  pupilDilation?: number;
  /** Limbal ring darkness [0, 1] */
  limbalRingDarkness?: number;
  /** Iris radius in UV space [0, 1] — default 0.35 */
  irisRadius?: number;
  /** Pupil base radius in UV space [0, 1] — default 0.12 */
  pupilRadius?: number;
  /** Enable procedural iris detail (fibers, crypts, collarette) */
  proceduralIris?: boolean;
  /** Sclera vein intensity [0, 1] — default 0.1 */
  scleraVeinIntensity?: number;
  /** Eye socket AO intensity [0, 1] — default 0.3 */
  socketAOIntensity?: number;
  /** Cornea environment map for reflections */
  envMap?: Texture;
  /** Tear film iridescence intensity [0, 1] — default 0.08 */
  tearFilmIntensity?: number;
}

// ---------------------------------------------------------------------------
// Procedural Noise Utilities
// ---------------------------------------------------------------------------

/**
 * Simple hash function for pseudo-random values.
 * Maps a vec2 to a float in [0, 1].
 */
const hash21 = /*#__PURE__*/ Fn(([p_immutable]: [any]) => {
  const p = vec2(p_immutable).toVar();
  const n = dot(p, vec2(127.1, 311.7));
  return fract(sin(n).mul(43758.5453123));
});

/**
 * 2D value noise — smooth interpolation between random lattice values.
 * Used for sclera veins and iris color variation.
 */
const valueNoise2D = /*#__PURE__*/ Fn(([p_immutable]: [any]) => {
  const p = vec2(p_immutable).toVar();
  const i = floor(p);
  const f = fract(p);

  // Four corners of the cell
  const a = hash21(i);
  const b = hash21(add(i, vec2(1.0, 0.0)));
  const c = hash21(add(i, vec2(0.0, 1.0)));
  const d = hash21(add(i, vec2(1.0, 1.0)));

  // Smooth interpolation (Hermite curve)
  const u = mul(f, mul(f, sub(float(3.0), mul(float(2.0), f))));

  // Bilinear interpolation
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
});

/**
 * Fractal Brownian Motion — layered noise for natural patterns.
 * Octaves control detail; each octave doubles frequency, halves amplitude.
 */
const fbm2D = /*#__PURE__*/ Fn(([p_immutable, octaves_immutable]: [any, any]) => {
  const p = vec2(p_immutable).toVar();
  const octaves = float(octaves_immutable);
  const value = float(0.0).toVar();
  const amplitude = float(0.5).toVar();
  const frequency = float(1.0).toVar();

  // Unrolled loop: 3 octaves (TSL does not support dynamic loops easily)
  // Octave 1
  value.addAssign(mul(amplitude, valueNoise2D(mul(p, frequency))));
  frequency.mulAssign(2.0);
  amplitude.mulAssign(0.5);

  // Octave 2
  value.addAssign(mul(amplitude, valueNoise2D(mul(p, frequency))));
  frequency.mulAssign(2.0);
  amplitude.mulAssign(0.5);

  // Octave 3
  value.addAssign(mul(amplitude, valueNoise2D(mul(p, frequency))));

  return value;
});

// ---------------------------------------------------------------------------
// Cornea Material
// ---------------------------------------------------------------------------

/**
 * Create the cornea material (outer transparent layer over the eyeball).
 *
 * The cornea is the clear dome covering the iris and pupil. It has:
 * - IOR 1.336 matching real human cornea
 * - Near-full transmission (0.95) for transparency
 * - Mirror-like clearcoat simulating the wet tear film
 * - Fresnel-based iridescence to approximate thin-film interference
 *   from the ~5 micron tear layer
 */
export function createEyeCorneaMaterial(config?: EyeShaderConfig): MeshPhysicalNodeMaterial {
  const material = new MeshPhysicalNodeMaterial();

  // ---- Cornea optical properties ----
  material.transmission = 0.95;    // Nearly fully transparent
  material.ior = 1.336;            // Human cornea IOR
  material.thickness = 0.5;        // Refraction depth
  material.roughness = 0.0;        // Perfectly smooth cornea surface
  material.metalness = 0.0;
  material.transparent = true;

  // ---- Wet cornea highlight ----
  // Clearcoat = 1.0 simulates the wet tear film over the cornea.
  // Very low roughness creates the sharp specular "catchlight" dot
  // that makes eyes look alive.
  material.clearcoat = 1.0;
  material.clearcoatRoughness = 0.02; // Near-mirror for crisp highlight
  material.specularIntensity = 1.0;
  material.specularColor = new Color(1, 1, 1);

  // ---- Tear film iridescence ----
  // The tear film is a thin aqueous layer (~5 microns) that produces
  // subtle rainbow iridescence at steep viewing angles (thin-film
  // interference). Three.js iridescence maps this physically.
  const tearIntensity = config?.tearFilmIntensity ?? 0.08;
  if (tearIntensity > 0) {
    material.iridescence = tearIntensity;
    material.iridescenceIOR = 1.33;             // Water-like tear film
    material.iridescenceThicknessRange = [100, 400]; // nm range for subtle rainbow
  }

  // ---- Environment reflection ----
  // A subtle environment reflection on the cornea makes the eye feel
  // "present" in the scene. Without it, eyes look flat and dead.
  if (config?.envMap) {
    material.envMap = config.envMap as any;
    material.envMapIntensity = 0.4; // Subtle, not overpowering
  }

  return material;
}

// ---------------------------------------------------------------------------
// Eyeball Material
// ---------------------------------------------------------------------------

/**
 * Create the eyeball material (iris + sclera + pupil + limbal ring).
 *
 * Eye anatomy simulated:
 *
 *   [socket AO] [sclera + veins] [limbal ring] [iris fibers/crypts] [pupil]
 *   outer edge ←————————————————————————————————————————————————→ center
 *
 * The iris uses parallax UV offset driven by view direction to simulate
 * depth behind the cornea. Procedural patterns add iris fibers, crypts,
 * and collarette for realism.
 */
export function createEyeMaterial(config?: EyeShaderConfig): MeshPhysicalNodeMaterial {
  const material = new MeshPhysicalNodeMaterial();

  // ---- Uniforms ----
  const uPupilDilation = uniform(config?.pupilDilation ?? 0.3);
  const uLimbalDarkness = uniform(config?.limbalRingDarkness ?? 0.7);
  const uIrisRadius = uniform(config?.irisRadius ?? 0.35);
  const uPupilRadius = uniform(config?.pupilRadius ?? 0.12);
  const uVeinIntensity = uniform(config?.scleraVeinIntensity ?? 0.1);
  const uSocketAO = uniform(config?.socketAOIntensity ?? 0.3);

  // Default iris color — warm brown
  const irisColorValue = config?.irisColor ?? new Color(0.35, 0.25, 0.15);
  const uIrisColor = uniform(new Color().copy(irisColorValue));

  // ---- UV setup ----
  // Eye UVs are centered at (0.5, 0.5) with the iris at the center.
  const eyeUV = uv();
  const centered = sub(eyeUV, vec2(0.5, 0.5)); // UV relative to eye center
  const distFromCenter = centered.length();      // Radial distance from center

  // ---- Iris parallax ----
  // Offset UVs based on view direction to simulate iris sitting behind
  // the cornea. The offset magnitude scales with pupil dilation (dilated
  // pupil = deeper apparent iris chamber).
  const parallaxDepth = mul(uPupilDilation, float(0.04));
  const viewDir = positionViewDirection.normalize();
  const parallaxUV = sub(eyeUV, vec2(
    mul(viewDir.x, parallaxDepth),
    mul(viewDir.y, parallaxDepth),
  ));

  // Recompute centered coords from parallax-corrected UVs for iris rendering
  const pCentered = sub(parallaxUV, vec2(0.5, 0.5));
  const pDist = pCentered.length();

  // ---- Pupil ----
  // Dynamic pupil radius: base radius + dilation expansion
  // Real pupils dilate from ~2mm to ~8mm (roughly 4x range)
  const pupilR = add(uPupilRadius, mul(uPupilDilation, float(0.08)));

  // Sharp pupil edge — the pupil is an aperture, not a gradient
  // smoothstep over a tiny range (0.005) for anti-aliased edge
  const pupilMask = sub(float(1.0), smoothstep(sub(pupilR, float(0.005)), pupilR, pDist));

  // ---- Iris region mask ----
  // Smooth transition at iris/sclera boundary
  const irisMask = sub(float(1.0), smoothstep(
    sub(uIrisRadius, float(0.02)),
    add(uIrisRadius, float(0.02)),
    pDist,
  ));

  // ---- Iris base color ----
  // If an iris texture is provided, sample it with parallax UVs.
  // Otherwise use the uniform iris color.
  const irisBaseColor = config?.irisTexture
    ? texture(config.irisTexture, parallaxUV).rgb
    : vec3(uIrisColor);

  // ---- Procedural iris detail ----
  // The iris has rich structure visible at close range:
  // 1. Radial fibers (collagen strands radiating from pupil)
  // 2. Iris collarette (zigzag ring dividing pupil zone from ciliary zone)
  // 3. Iris crypts (dark pits/furrows, especially in light-colored irises)
  const enableProcedural = config?.proceduralIris !== false; // On by default

  let irisDetailColor: any;

  if (enableProcedural) {
    // Polar coordinates for radial patterns
    const angle = atan2(pCentered.y, pCentered.x); // [-PI, PI]

    // Normalized radial position within iris (0 = pupil edge, 1 = iris edge)
    const irisNorm = clamp(
      sub(pDist, pupilR).div(sub(uIrisRadius, pupilR)),
      float(0.0),
      float(1.0),
    );

    // -- Radial fibers --
    // Fine radial lines created by high-frequency sin on the angle
    // Real iris has ~70-80 collagen bundles
    const fiberFreq = float(70.0);
    const fiberPattern = mul(
      float(0.5),
      add(float(1.0), sin(mul(angle, fiberFreq))),
    );
    // Fibers are more visible in the mid-iris, less at pupil edge and rim
    const fiberVisibility = mul(
      smoothstep(float(0.05), float(0.3), irisNorm),
      smoothstep(float(0.95), float(0.7), irisNorm),
    );
    const fiberEffect = mul(fiberPattern, mul(fiberVisibility, float(0.12)));

    // -- Iris collarette --
    // The collarette is a zigzag ridge at ~40% of iris radius.
    // It separates the pupillary zone (inner) from the ciliary zone (outer).
    const collarettePos = float(0.4); // 40% from pupil to iris edge
    const collaretteWobble = mul(sin(mul(angle, float(12.0))), float(0.03));
    const collaretteRing = sub(float(1.0), smoothstep(
      float(0.0),
      float(0.06),
      abs(sub(irisNorm, add(collarettePos, collaretteWobble))),
    ));
    // Collarette is a subtle brightening — the ridge catches light
    const collaretteEffect = mul(collaretteRing, float(0.08));

    // -- Iris crypts --
    // Dark spots/furrows scattered through the iris stroma.
    // More prominent in the ciliary zone (outer half).
    const cryptNoise = fbm2D(mul(pCentered, float(25.0)), float(3.0));
    const cryptMask = smoothstep(float(0.55), float(0.7), cryptNoise);
    // Crypts darken the iris — concentrated in the outer zone
    const cryptVisibility = smoothstep(float(0.35), float(0.7), irisNorm);
    const cryptEffect = mul(mul(cryptMask, cryptVisibility), float(-0.15));

    // -- Color variation --
    // Subtle noise-based color shifts across the iris for organic look
    const colorNoise = fbm2D(mul(pCentered, float(10.0)), float(2.0));
    const colorVariation = mul(sub(colorNoise, float(0.5)), float(0.15));

    // Combine iris detail
    const detailSum = add(add(add(fiberEffect, collaretteEffect), cryptEffect), colorVariation);
    irisDetailColor = add(irisBaseColor, vec3(detailSum, detailSum, detailSum));
  } else {
    irisDetailColor = irisBaseColor;
  }

  // Darken pupil area to pure black
  const irisWithPupil = mix(irisDetailColor, vec3(0.0, 0.0, 0.0), pupilMask);

  // ---- Sclera ----
  // The sclera is the "white" of the eye. In reality it has a slight
  // off-white tint and visible blood vessels (episcleral veins).
  let scleraColor: any;

  if (config?.scleraTexture) {
    // Use provided sclera texture
    scleraColor = texture(config.scleraTexture, eyeUV).rgb;
  } else {
    // Procedural sclera with subtle warm tint and veins
    // Real sclera is not pure white — it has a slight yellowish/pinkish hue
    const scleraBase = vec3(0.95, 0.93, 0.91); // Warm off-white

    // -- Sclera veins --
    // Episcleral blood vessels are visible as thin red-pink lines,
    // concentrated at the edges of the visible sclera (near eyelids).
    // We use fractal noise stretched radially to create branching patterns.

    // Stretch the noise in the radial direction for vein-like elongation
    const veinUV = mul(centered, float(8.0));
    const veinNoise1 = fbm2D(vec2(mul(veinUV.x, float(3.0)), veinUV.y), float(3.0));
    const veinNoise2 = fbm2D(vec2(veinUV.x, mul(veinUV.y, float(3.0))), float(3.0));
    const veinPattern = max(veinNoise1, veinNoise2);

    // Veins are visible as thin high-contrast lines
    const veinLines = smoothstep(float(0.55), float(0.65), veinPattern);

    // Veins are more concentrated at the edges of the sclera
    // (near the eyelids and corners of the eye)
    const veinEdgeFactor = smoothstep(float(0.25), float(0.48), distFromCenter);

    // Vein color: pinkish-red, very subtle
    const veinColor = vec3(0.8, 0.15, 0.1);
    const veinContribution = mul(
      mul(veinLines, veinEdgeFactor),
      uVeinIntensity,
    );

    scleraColor = mix(scleraBase, veinColor, veinContribution);
  }

  // ---- Limbal ring ----
  // The limbal ring is the dark annular border between the iris and sclera.
  // It is formed by a concentration of melanin at the limbus (corneal edge).
  // Young, healthy eyes have a prominent limbal ring; it fades with age.
  const limbalInner = sub(uIrisRadius, float(0.02)); // Just inside iris edge
  const limbalOuter = add(uIrisRadius, float(0.015)); // Just outside iris edge
  // Ring intensity peaks right at the iris boundary
  const limbalRing = mul(
    smoothstep(limbalInner, uIrisRadius, pDist),
    smoothstep(limbalOuter, uIrisRadius, pDist),
  );
  // Apply darkness — darkens the color at the iris/sclera boundary
  const limbalDarken = sub(float(1.0), mul(limbalRing, uLimbalDarkness));

  // ---- Composite: Iris + Sclera ----
  // irisMask = 1 inside iris, 0 in sclera, smooth transition at boundary
  const eyeColor = mix(scleraColor, irisWithPupil, irisMask);

  // Apply limbal ring darkening
  const eyeColorWithLimbal = mul(eyeColor, vec3(limbalDarken, limbalDarken, limbalDarken));

  // ---- Eye socket ambient occlusion ----
  // Eyes sit recessed in the orbital socket. The upper and lower eyelids
  // and brow ridge cast soft shadows onto the eyeball, especially at
  // the edges. This AO term simulates that depth darkening.
  const socketAOStart = float(0.38); // Where AO begins (UV distance from center)
  const socketAOEnd = float(0.5);    // Full AO at edge
  const socketAOFactor = smoothstep(socketAOStart, socketAOEnd, distFromCenter);
  const socketAODarken = sub(float(1.0), mul(socketAOFactor, uSocketAO));

  // Final eye color with all effects
  const finalColor = mul(eyeColorWithLimbal, vec3(socketAODarken, socketAODarken, socketAODarken));

  // ---- Material assignment ----
  material.colorNode = vec4(finalColor, float(1.0));
  material.roughness = 0.8;
  material.metalness = 0.0;

  // Subtle moisture sheen on the eyeball surface
  material.clearcoat = 0.3;
  material.clearcoatRoughness = 0.2;

  // ---- Expose uniforms for runtime animation ----
  material.userData.eyeUniforms = {
    pupilDilation: uPupilDilation,
    limbalDarkness: uLimbalDarkness,
    irisRadius: uIrisRadius,
    pupilRadius: uPupilRadius,
    veinIntensity: uVeinIntensity,
    socketAO: uSocketAO,
    irisColor: uIrisColor,
  };

  return material;
}
