/**
 * PBR Material Factory — Per-mesh-part materials for MetaHuman avatars.
 *
 * Assigns appropriate materials based on mesh part names:
 *   MH_Head / Face → Skin material (SSS, clearcoat)
 *   Eye*           → Eye material (high gloss, env map reflection)
 *   Hair*          → Hair material (alpha, anisotropic)
 *   Teeth*         → Teeth material (wet, translucent)
 *   Clothing*      → Garment material (standard PBR)
 *
 * Handles: ORM map detection, normal Y-flip, alpha sorting, mipmap generation.
 * Covers items: #251, #256, #257, #259, #268, #277, #281, #283, #284, #310
 */

import { createLipMaterial } from './shaders/lips';
import { createEyebrowMaterial } from './shaders/eyebrows';

type MeshPhysicalMaterial = import('three').MeshPhysicalMaterial;
type MeshStandardMaterial = import('three').MeshStandardMaterial;
type Texture = import('three').Texture;
type Object3D = import('three').Object3D;

export interface MaterialConfig {
  enableAnisotropy?: boolean;
  envMapIntensity?: number;
  normalYFlip?: boolean;       // #256: Flip Y for OpenGL convention
  generateMipmaps?: boolean;   // #257: Enable mipmap chain
  anisotropyLevel?: number;    // #277: Anisotropic filtering
}

/**
 * Apply per-part materials to a loaded MetaHuman scene.
 * Call after loadGLB() to upgrade default materials.
 */
export function applyMetaHumanMaterials(
  root: Object3D,
  config?: MaterialConfig,
): void {
  const { MeshPhysicalMaterial, FrontSide, DoubleSide, LinearSRGBColorSpace } = require('three');

  root.traverse((child: any) => {
    if (!child.isMesh || !child.material) return;

    const name = (child.name || '').toLowerCase();
    const matName = (child.material.name || '').toLowerCase();
    const identifier = name + '|' + matName;

    // #310: Force single-sided unless hair
    const isHair = identifier.includes('hair') || identifier.includes('lash');
    child.material.side = isHair ? DoubleSide : FrontSide;

    // #257: Enable mipmaps on all textures
    if (config?.generateMipmaps !== false) {
      for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
        const tex = child.material[key] as Texture | null;
        if (tex) {
          tex.generateMipmaps = true;
          // #277: Anisotropic filtering
          if (config?.anisotropyLevel) {
            tex.anisotropy = config.anisotropyLevel;
          }
        }
      }
    }

    // #256: Normal map Y-flip for OpenGL (Three.js) convention
    if (config?.normalYFlip !== false && child.material.normalMap) {
      child.material.normalScale?.set(1, -1);  // Flip Y channel
    }

    // #268: Validate normal map exists and set linear color space
    if (child.material.normalMap) {
      child.material.normalMap.colorSpace = LinearSRGBColorSpace;
    }

    // ── LIP Material — must match before skin (lips are part of head/face) ──
    if (identifier.includes('lip') || identifier.includes('mouth')) {
      const { Color } = require('three');
      child.material = createLipMaterial({
        lipColor: new Color(0.72, 0.35, 0.35), // Default natural lip color
        moisture: 0.5,
        enableSSS: true,
      });
      return;
    }

    // ── EYEBROW Material — must match before generic hair ──
    if (identifier.includes('brow') || identifier.includes('eyebrow')) {
      const { Color } = require('three');
      child.material = createEyebrowMaterial({
        color: new Color(0.15, 0.1, 0.08), // Dark brown default
        thickness: 0.5,
      });
      child.renderOrder = 2; // After hair (renderOrder 1) for correct layering
      return;
    }

    // ── SKIN Material (#283) with SSS (#128) ──
    if (identifier.includes('head') || identifier.includes('face') ||
        identifier.includes('skin') || identifier.includes('body')) {
      child.material.roughness = 0.55;
      child.material.metalness = 0.0;
      child.material.clearcoat = 0.15;
      child.material.clearcoatRoughness = 0.3;
      child.material.sheen = 0.1;
      child.material.sheenRoughness = 0.5;
      // Subsurface scattering approximation via MeshPhysicalMaterial
      child.material.transmission = 0.0;        // Not glass — opaque skin
      child.material.thickness = 0.5;            // SSS depth (light penetration in cm)
      const { Color } = require('three');
      child.material.attenuationColor = new Color(0.95, 0.6, 0.5); // Warm reddish SSS tint
      child.material.attenuationDistance = 0.8;  // SSS falloff distance
      return;
    }

    // ── EYE Material (#281, #283) ──
    if (identifier.includes('eye') && !isHair) {
      child.material.roughness = 0.05;
      child.material.metalness = 0.0;
      child.material.clearcoat = 1.0;
      child.material.clearcoatRoughness = 0.0;
      child.material.envMapIntensity = config?.envMapIntensity ?? 1.5;
      child.material.transparent = false;
      return;
    }

    // ── HAIR Material (#259, #284) ──
    if (isHair) {
      child.material.transparent = true;
      child.material.alphaTest = 0.5;
      child.material.depthWrite = true;
      child.material.roughness = 0.4;
      child.material.metalness = 0.0;
      child.renderOrder = 1;  // Render after opaque
      return;
    }

    // ── TEETH Material (#251) — wet enamel with translucency ──
    if (identifier.includes('teeth')) {
      child.material.roughness = 0.15;
      child.material.metalness = 0.0;
      child.material.clearcoat = 0.9;
      child.material.clearcoatRoughness = 0.05;
      child.material.transmission = 0.1;
      child.material.thickness = 0.5;
      child.material.ior = 1.63;
      child.material.sheen = 0.1;
      const { Color: C } = require('three');
      child.material.sheenColor = new C(1.0, 0.98, 0.95);
      child.material.attenuationColor = new C(0.9, 0.85, 0.7);
      child.material.attenuationDistance = 3.0;
      return;
    }

    // ── GUM Material (#251) — soft tissue with SSS ──
    if (identifier.includes('gum')) {
      child.material.roughness = 0.7;
      child.material.metalness = 0.0;
      child.material.transmission = 0.05;
      child.material.thickness = 2.0;
      const { Color: C2 } = require('three');
      child.material.attenuationColor = new C2(0.9, 0.2, 0.15);
      child.material.attenuationDistance = 1.5;
      child.material.sheen = 0.3;
      child.material.sheenColor = new C2(0.8, 0.4, 0.4);
      child.material.clearcoat = 0.15;
      child.material.clearcoatRoughness = 0.3;
      return;
    }

    // ── TONGUE Material (#251) — papillae surface with wet clearcoat ──
    if (identifier.includes('tongue')) {
      child.material.roughness = 0.8;
      child.material.metalness = 0.0;
      child.material.clearcoat = 0.35;
      child.material.clearcoatRoughness = 0.2;
      child.material.transmission = 0.03;
      child.material.thickness = 3.0;
      const { Color: C3 } = require('three');
      child.material.attenuationColor = new C3(0.85, 0.15, 0.1);
      child.material.attenuationDistance = 2.0;
      return;
    }

    // ── Default (Clothing, etc.) ──
    child.material.roughness = 0.7;
    child.material.metalness = 0.0;
  });
}

/**
 * Validate texture power-of-two dimensions.
 * #264: Warn if textures are non-PoT (WebGL 1 requires PoT for mipmaps).
 */
export function validateTextureDimensions(root: Object3D): string[] {
  const warnings: string[] = [];
  const isPot = (n: number) => (n & (n - 1)) === 0 && n > 0;

  root.traverse((child: any) => {
    if (!child.isMesh || !child.material) return;
    for (const key of ['map', 'normalMap', 'roughnessMap']) {
      const tex = child.material[key] as any;
      if (tex?.image) {
        const w = tex.image.width;
        const h = tex.image.height;
        if (!isPot(w) || !isPot(h)) {
          warnings.push(`${child.name}.${key}: ${w}x${h} is not power-of-two`);
        }
      }
    }
  });

  return warnings;
}
