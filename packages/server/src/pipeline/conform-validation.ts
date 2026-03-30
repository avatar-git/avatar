/**
 * Post-Conform Validation Pipeline
 * 
 * After MetaHuman conform, this module produces the canonical
 * validation pack that Mistral reviews for likeness preservation.
 * 
 * Validation renders are MANDATORY worker output, not optional debug artifacts.
 */

export interface ConformValidationRequest {
  conformJobId: string;
  jobId: string;
  /** Pre-conform identity package reference */
  preConformPackageUrl: string;
  /** ArcFace embedding from reconstruction */
  preConformEmbedding: number[];
  /** Pre-conform FLAME 68 landmarks */
  preConformLandmarks68: number[][];
}

export interface CanonicalRenderPack {
  /** Deterministic render angles with frozen camera + lighting */
  renders: {
    frontalNeutral: string;  // URL
    left45: string;
    right45: string;
    closeupEyes: string;
    closeupMouth: string;
    albedoOnly: string;     // No shading, pure albedo
  };
  /** Render recipe version for reproducibility */
  renderRecipeVersion: string;
  /** Hash of render settings for reproducibility */
  renderSettingsHash: string;
}

export interface ConformValidationResult {
  conformJobId: string;
  renders: CanonicalRenderPack;
  /** Post-conform landmarks extracted from renders */
  postConformLandmarks68: number[][];
  /** Per-region drift in mm */
  regionDrift: {
    eyes: number;
    nose: number;
    mouth: number;
    jaw: number;
    brow: number;
    overall: number;
  };
  /** ArcFace similarity: input photos vs conformed renders */
  identitySimilarity: {
    frontal: number;
    left45: number;
    right45: number;
    mean: number;
  };
  /** Likeness heatmap: per-region visual difference map */
  likenessHeatmap: {
    description: string;
    regionsAboveThreshold: string[];
    maxDriftRegion: string;
    maxDriftMm: number;
  };
  /** Mesh fit diagnostics from Unreal */
  meshFitDiagnostics: {
    vertexCount: number;
    degenerateFaces: number;
    uvCoverage: number;
    materialAssignmentSuccess: boolean;
  };
}

/**
 * Camera presets for canonical validation renders.
 * These are FROZEN — same positions and lighting for every conform.
 */
export const CANONICAL_RENDER_PRESETS = {
  version: '1.0.0',
  camera: {
    frontalNeutral: { position: [0, 0, 60], target: [0, 0, 0], fov: 30 },
    left45: { position: [-42, 0, 42], target: [0, 0, 0], fov: 30 },
    right45: { position: [42, 0, 42], target: [0, 0, 0], fov: 30 },
    closeupEyes: { position: [0, 8, 35], target: [0, 8, 0], fov: 20 },
    closeupMouth: { position: [0, -5, 35], target: [0, -5, 0], fov: 20 },
  },
  lighting: {
    type: 'three_point',
    key: { intensity: 1.0, position: [-30, 30, 50] },
    fill: { intensity: 0.4, position: [30, 10, 50] },
    rim: { intensity: 0.3, position: [0, -20, -40] },
  },
  resolution: { width: 1024, height: 1024 },
} as const;

/**
 * Compute per-region landmark drift between pre and post conform.
 */
export function computeRegionDrift(
  preLandmarks: number[][],
  postLandmarks: number[][],
): ConformValidationResult['regionDrift'] {
  // FLAME 68 landmark regions:
  // Jaw: 0-16, Brow: 17-26, Nose: 27-35, Eyes: 36-47, Mouth: 48-67
  const drift = (indices: number[]) => {
    let total = 0;
    for (const i of indices) {
      if (preLandmarks[i] && postLandmarks[i]) {
        const dx = preLandmarks[i][0] - postLandmarks[i][0];
        const dy = preLandmarks[i][1] - postLandmarks[i][1];
        const dz = preLandmarks[i][2] - postLandmarks[i][2];
        total += Math.sqrt(dx * dx + dy * dy + dz * dz);
      }
    }
    return total / Math.max(indices.length, 1);
  };

  const jaw = drift(Array.from({ length: 17 }, (_, i) => i));
  const brow = drift(Array.from({ length: 10 }, (_, i) => i + 17));
  const nose = drift(Array.from({ length: 9 }, (_, i) => i + 27));
  const eyes = drift(Array.from({ length: 12 }, (_, i) => i + 36));
  const mouth = drift(Array.from({ length: 20 }, (_, i) => i + 48));
  const overall = (jaw + brow + nose + eyes + mouth) / 5;

  return { eyes, nose, mouth, jaw, brow, overall };
}
