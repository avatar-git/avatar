/**
 * Pulse Glow Shader — Optional emissive pulse material.
 *
 * Applies a subtle cyan/teal glow that pulses with heart rate.
 * OPT-IN ONLY — developer must explicitly enable via PulseEffects config.
 *
 * Uses Three.js MeshStandardMaterial with animated emissive properties.
 * No custom GLSL — stays within standard material system for compatibility.
 */

import {
  MeshStandardMaterial,
  Color,
  type Mesh,
  type Material,
} from 'three';

export interface PulseGlowConfig {
  /** Glow color. Default: cyan (#00e5ff) */
  color: string;
  /** Base emissive intensity (always-on minimum). Default 0.0 */
  baseIntensity: number;
  /** Max emissive intensity at full pulse. Default 0.4 */
  maxIntensity: number;
  /** Pulse wave speed multiplier. Default 1.0 */
  pulseSpeed: number;
}

const DEFAULT_CONFIG: PulseGlowConfig = {
  color: '#00e5ff',
  baseIntensity: 0.0,
  maxIntensity: 0.4,
  pulseSpeed: 1.0,
};

export class PulseGlowEffect {
  private config: PulseGlowConfig;
  private glowColor: Color;
  private targetMaterials: MeshStandardMaterial[] = [];
  private originalEmissives: Map<MeshStandardMaterial, { color: Color; intensity: number }> = new Map();

  constructor(config?: Partial<PulseGlowConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.glowColor = new Color(this.config.color);
  }

  /**
   * Attach glow effect to mesh(es). Stores original emissive values for cleanup.
   * Only works with MeshStandardMaterial / MeshPhysicalMaterial.
   */
  attach(meshes: Mesh | Mesh[]): void {
    const list = Array.isArray(meshes) ? meshes : [meshes];
    for (const mesh of list) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (mat instanceof MeshStandardMaterial) {
          this.originalEmissives.set(mat, {
            color: mat.emissive.clone(),
            intensity: mat.emissiveIntensity,
          });
          this.targetMaterials.push(mat);
        }
      }
    }
  }

  /**
   * Update glow in render loop.
   * @param glowIntensity — 0..1 from PulseState (mapped from BPM)
   * @param elapsedTime — clock time for wave animation
   */
  update(glowIntensity: number, elapsedTime: number): void {
    const { baseIntensity, maxIntensity, pulseSpeed } = this.config;

    // Double-sine wave for organic pulsing (heartbeat-like: strong beat + weaker echo)
    const t = elapsedTime * pulseSpeed;
    const wave = Math.sin(t * Math.PI * 2) * 0.7 + Math.sin(t * Math.PI * 4) * 0.3;
    const normalizedWave = (wave + 1) / 2; // 0..1

    const intensity = baseIntensity + normalizedWave * glowIntensity * (maxIntensity - baseIntensity);

    for (const mat of this.targetMaterials) {
      mat.emissive.copy(this.glowColor);
      mat.emissiveIntensity = intensity;
    }
  }

  /** Remove glow, restore original emissive values. */
  detach(): void {
    for (const mat of this.targetMaterials) {
      const orig = this.originalEmissives.get(mat);
      if (orig) {
        mat.emissive.copy(orig.color);
        mat.emissiveIntensity = orig.intensity;
      }
    }
    this.targetMaterials = [];
    this.originalEmissives.clear();
  }

  /** Update glow color at runtime */
  setColor(hex: string): void {
    this.glowColor.set(hex);
    this.config.color = hex;
  }
}
