/**
 * Semantic Face Regions — ISP-PRM Phase 4
 *
 * Defines face regions for region-aware mesh refinement,
 * material routing, and diagnostic stability checks.
 *
 * The semantic term in the ISP-PRM energy is:
 *   E_sem = sum_r alpha_r * ||Pi_r(M) - Pi_r(I)||_2^2
 *
 * Where Pi_r measures region projection consistency.
 *
 * This module does NOT run BiSeNet inference directly — it provides
 * the data structures, region definitions, and approximate vertex
 * classification utilities.
 */

export type SemanticRegion =
  | "skin"
  | "left_eye"
  | "right_eye"
  | "left_brow"
  | "right_brow"
  | "nose"
  | "upper_lip"
  | "lower_lip"
  | "jawline"
  | "forehead"
  | "left_cheek"
  | "right_cheek"
  | "hairline";

export interface RegionDefinition {
  id: SemanticRegion;
  /** Region weight for regularization (higher = more constrained) */
  symmetryWeight: number;
  /** Whether residual refinement is allowed in this region */
  allowRefinement: boolean;
  /** Maximum allowed vertex displacement magnitude (meters) */
  maxDisplacement: number;
  /** BiSeNet class label (if available) */
  bisenetLabel?: number;
}

/**
 * Face region definitions with symmetry weights and displacement limits.
 *
 * Symmetry weights:
 *   - High (0.9-1.0): forehead, cheeks — strongly symmetric regions
 *   - Medium (0.5-0.7): eyes, brows — mostly symmetric but with expression variance
 *   - Low (0.2-0.4): nose, lips — asymmetry is common and natural
 *   - Minimal (0.1): jawline, hairline — highly variable between individuals
 *
 * BiSeNet labels follow the CelebAMask-HQ convention:
 *   0=background, 1=skin, 2=l_brow, 3=r_brow, 4=l_eye, 5=r_eye,
 *   6=eye_g, 7=l_ear, 8=r_ear, 9=ear_r, 10=nose, 11=mouth,
 *   12=u_lip, 13=l_lip, 14=neck, 15=necklace, 16=cloth, 17=hair, 18=hat
 */
export const FACE_REGIONS: Record<SemanticRegion, RegionDefinition> = {
  skin: {
    id: "skin",
    symmetryWeight: 0.8,
    allowRefinement: true,
    maxDisplacement: 0.005,
    bisenetLabel: 1,
  },
  left_eye: {
    id: "left_eye",
    symmetryWeight: 0.6,
    allowRefinement: true,
    maxDisplacement: 0.002,
    bisenetLabel: 4,
  },
  right_eye: {
    id: "right_eye",
    symmetryWeight: 0.6,
    allowRefinement: true,
    maxDisplacement: 0.002,
    bisenetLabel: 5,
  },
  left_brow: {
    id: "left_brow",
    symmetryWeight: 0.5,
    allowRefinement: true,
    maxDisplacement: 0.003,
    bisenetLabel: 2,
  },
  right_brow: {
    id: "right_brow",
    symmetryWeight: 0.5,
    allowRefinement: true,
    maxDisplacement: 0.003,
    bisenetLabel: 3,
  },
  nose: {
    id: "nose",
    symmetryWeight: 0.3,
    allowRefinement: true,
    maxDisplacement: 0.004,
    bisenetLabel: 10,
  },
  upper_lip: {
    id: "upper_lip",
    symmetryWeight: 0.4,
    allowRefinement: true,
    maxDisplacement: 0.002,
    bisenetLabel: 12,
  },
  lower_lip: {
    id: "lower_lip",
    symmetryWeight: 0.4,
    allowRefinement: true,
    maxDisplacement: 0.002,
    bisenetLabel: 13,
  },
  jawline: {
    id: "jawline",
    symmetryWeight: 0.1,
    allowRefinement: true,
    maxDisplacement: 0.006,
  },
  forehead: {
    id: "forehead",
    symmetryWeight: 0.95,
    allowRefinement: true,
    maxDisplacement: 0.004,
  },
  left_cheek: {
    id: "left_cheek",
    symmetryWeight: 0.9,
    allowRefinement: true,
    maxDisplacement: 0.005,
  },
  right_cheek: {
    id: "right_cheek",
    symmetryWeight: 0.9,
    allowRefinement: true,
    maxDisplacement: 0.005,
  },
  hairline: {
    id: "hairline",
    symmetryWeight: 0.1,
    allowRefinement: false,
    maxDisplacement: 0.002,
    bisenetLabel: 17,
  },
};

/**
 * Build an approximate region map from FLAME neutral template vertex positions.
 *
 * FLAME coordinate system (right-handed, Y-up):
 *   X: left/right (positive = subject's left)
 *   Y: up/down (positive = up)
 *   Z: forward/back (positive = toward camera)
 *
 * Vertex positions are in meters. The FLAME head mesh is roughly:
 *   - Total height ~0.25m (chin to top of head)
 *   - Width ~0.15m (ear to ear)
 *   - Depth ~0.15m (nose tip to back of head)
 *
 * Classification heuristics (approximate, based on neutral FLAME topology):
 *   - Nose: Y in [-0.02, 0.04], |X| < 0.02, Z > 0.06
 *   - Eyes: Y in [0.02, 0.055], |X| in [0.02, 0.045], Z > 0.04
 *   - Brows: Y in [0.05, 0.07], |X| in [0.015, 0.045], Z > 0.04
 *   - Lips: Y in [-0.04, -0.01], |X| < 0.025, Z > 0.05
 *   - Forehead: Y > 0.065, |X| < 0.055, Z > 0.02
 *   - Jawline: Y < -0.04, Z > 0.0
 *   - Cheeks: Y in [-0.02, 0.04], |X| in [0.035, 0.07], Z > 0.01
 *   - Hairline: Y > 0.08
 *   - Skin: fallback for remaining frontal vertices
 *
 * For production, should be replaced with UV-projected BiSeNet masks.
 *
 * @param vertices - Flat Float32Array of vertex positions [x0,y0,z0, x1,y1,z1, ...]
 * @param numVerts - Number of vertices (vertices.length / 3)
 * @returns Map from vertex index to its primary semantic region
 */
export function buildApproximateRegionMap(
  vertices: Float32Array,
  numVerts: number
): Map<number, SemanticRegion> {
  if (vertices.length < numVerts * 3) {
    throw new Error(
      `Vertex buffer too small: expected at least ${numVerts * 3} floats, ` +
        `got ${vertices.length}`
    );
  }

  const regionMap = new Map<number, SemanticRegion>();

  for (let i = 0; i < numVerts; i++) {
    const x = vertices[i * 3];
    const y = vertices[i * 3 + 1];
    const z = vertices[i * 3 + 2];
    const absX = Math.abs(x);

    const region = classifyVertex(x, y, z, absX);
    if (region !== null) {
      regionMap.set(i, region);
    }
  }

  return regionMap;
}

/**
 * Classify a single vertex into a semantic region based on position.
 * Returns null for vertices that don't map to any frontal region
 * (e.g., back of head, ears, neck).
 */
function classifyVertex(
  x: number,
  y: number,
  z: number,
  absX: number
): SemanticRegion | null {
  // Hairline — top of head
  if (y > 0.08) {
    return "hairline";
  }

  // Forehead — upper face, broad area
  if (y > 0.065 && absX < 0.055 && z > 0.02) {
    return "forehead";
  }

  // Eyebrows — above eyes
  if (y >= 0.05 && y <= 0.07 && absX >= 0.015 && absX <= 0.045 && z > 0.04) {
    return x > 0 ? "left_brow" : "right_brow";
  }

  // Eyes — mid-upper face, lateral
  if (y >= 0.02 && y < 0.055 && absX >= 0.02 && absX <= 0.045 && z > 0.04) {
    return x > 0 ? "left_eye" : "right_eye";
  }

  // Nose — central, protruding forward
  if (y >= -0.02 && y <= 0.04 && absX < 0.02 && z > 0.06) {
    return "nose";
  }

  // Upper lip
  if (y >= -0.03 && y < -0.01 && absX < 0.025 && z > 0.05) {
    return "upper_lip";
  }

  // Lower lip
  if (y >= -0.04 && y < -0.03 && absX < 0.025 && z > 0.05) {
    return "lower_lip";
  }

  // Jawline — lower face
  if (y < -0.04 && z > 0.0) {
    return "jawline";
  }

  // Cheeks — lateral mid-face
  if (y >= -0.02 && y <= 0.04 && absX >= 0.035 && absX <= 0.07 && z > 0.01) {
    return x > 0 ? "left_cheek" : "right_cheek";
  }

  // Skin — fallback for remaining frontal vertices
  if (z > 0.0 && absX < 0.08) {
    return "skin";
  }

  // Not a frontal face vertex (back of head, neck, etc.)
  return null;
}

/**
 * Get refinement weights per vertex based on region definitions.
 *
 * Returns a Float32Array where each value is the maximum allowed
 * displacement for that vertex, based on its region. Vertices not
 * assigned to any region receive a default conservative displacement limit.
 *
 * @param regionMap - Map from vertex index to semantic region
 * @param numVerts - Total number of vertices
 * @returns Float32Array of per-vertex displacement limits (meters)
 */
export function getRegionRefinementWeights(
  regionMap: Map<number, SemanticRegion>,
  numVerts: number
): Float32Array {
  /** Default displacement for vertices not in any classified region */
  const DEFAULT_MAX_DISPLACEMENT = 0.001;

  const weights = new Float32Array(numVerts);
  weights.fill(DEFAULT_MAX_DISPLACEMENT);

  for (const [vertIdx, region] of regionMap) {
    if (vertIdx < numVerts) {
      const def = FACE_REGIONS[region];
      weights[vertIdx] = def.allowRefinement ? def.maxDisplacement : 0;
    }
  }

  return weights;
}

/**
 * Get symmetry weights per vertex based on region.
 *
 * Strong symmetry enforcement on forehead/cranium/cheeks (0.8-0.95),
 * weaker on nose/mouth/eyes (0.3-0.6), minimal on jawline/hairline (0.1).
 *
 * These weights are used in the bilateral symmetry regularizer:
 *   E_sym = sum_i w_i * ||v_i - reflect(v_{mirror(i)})||^2
 *
 * @param regionMap - Map from vertex index to semantic region
 * @param numVerts - Total number of vertices
 * @returns Float32Array of per-vertex symmetry weights (0-1)
 */
export function getRegionSymmetryWeights(
  regionMap: Map<number, SemanticRegion>,
  numVerts: number
): Float32Array {
  /** Default symmetry weight for unclassified vertices */
  const DEFAULT_SYMMETRY_WEIGHT = 0.5;

  const weights = new Float32Array(numVerts);
  weights.fill(DEFAULT_SYMMETRY_WEIGHT);

  for (const [vertIdx, region] of regionMap) {
    if (vertIdx < numVerts) {
      weights[vertIdx] = FACE_REGIONS[region].symmetryWeight;
    }
  }

  return weights;
}

// ---------------------------------------------------------------------------
// BiSeNet → ISP-PRM region mapping (replaces approximate position heuristics)
// ---------------------------------------------------------------------------

/**
 * BiSeNet class index → Morphaze SemanticRegion mapping.
 *
 * CelebAMask-HQ 19 classes mapped to the 13 ISP-PRM regions:
 *   0  background   → (skip)
 *   1  skin         → skin
 *   2  l_brow       → left_brow
 *   3  r_brow       → right_brow
 *   4  l_eye        → left_eye
 *   5  r_eye        → right_eye
 *   6  eye_glasses  → (skip — occlusion)
 *   7  l_ear        → (skip — not a face region)
 *   8  r_ear        → (skip)
 *   9  ear_ring     → (skip)
 *   10 nose         → nose
 *   11 mouth        → lower_lip (mouth interior)
 *   12 u_lip        → upper_lip
 *   13 l_lip        → lower_lip
 *   14 neck         → jawline (closest region)
 *   15 necklace     → (skip)
 *   16 cloth        → (skip)
 *   17 hair         → hairline
 *   18 hat          → (skip)
 */
const BISENET_TO_REGION: (SemanticRegion | null)[] = [
  null,           // 0  background
  "skin",         // 1  skin
  "left_brow",    // 2  l_brow
  "right_brow",   // 3  r_brow
  "left_eye",     // 4  l_eye
  "right_eye",    // 5  r_eye
  null,           // 6  eye_glasses (occlusion)
  null,           // 7  l_ear
  null,           // 8  r_ear
  null,           // 9  ear_ring
  "nose",         // 10 nose
  "lower_lip",    // 11 mouth
  "upper_lip",    // 12 u_lip
  "lower_lip",    // 13 l_lip
  "jawline",      // 14 neck
  null,           // 15 necklace
  null,           // 16 cloth
  "hairline",     // 17 hair
  null,           // 18 hat
];

export interface BiSeNetRegionResult {
  /** Per-vertex region map derived from real BiSeNet masks */
  regionMap: Map<number, SemanticRegion>;
  /** Per-region pixel coverage in the segmentation map (0-1) */
  regionCoverage: Map<SemanticRegion, number>;
  /** Source indicator */
  source: "bisenet";
}

/**
 * Build a per-vertex semantic region map from real BiSeNet segmentation masks
 * projected through the FLAME UV coordinates.
 *
 * For each FLAME vertex, look up its UV coordinate in the BiSeNet segmentation
 * map to determine which semantic class it belongs to, then map that class to
 * the ISP-PRM SemanticRegion.
 *
 * This replaces `buildApproximateRegionMap()` when BiSeNet inference succeeds.
 *
 * @param segmentationMap - BiSeNet output: Uint8Array of (width*height) class indices
 * @param segWidth - Segmentation map width (typically 512)
 * @param segHeight - Segmentation map height (typically 512)
 * @param uvs - FLAME UV coordinates: Float32Array of (numVerts*2), values in [0,1]
 * @param numVerts - Number of FLAME vertices (5023)
 * @returns BiSeNetRegionResult with per-vertex region map and coverage stats
 */
export function buildRegionMapFromBiSeNet(
  segmentationMap: Uint8Array,
  segWidth: number,
  segHeight: number,
  uvs: Float32Array,
  numVerts: number
): BiSeNetRegionResult {
  const regionMap = new Map<number, SemanticRegion>();

  for (let vi = 0; vi < numVerts; vi++) {
    const u = uvs[vi * 2];
    const v = uvs[vi * 2 + 1];

    // UV to pixel coordinate in segmentation map
    const px = Math.min(segWidth - 1, Math.max(0, Math.floor(u * segWidth)));
    const py = Math.min(segHeight - 1, Math.max(0, Math.floor(v * segHeight)));
    const segIdx = py * segWidth + px;
    const classLabel = segmentationMap[segIdx];

    if (classLabel < BISENET_TO_REGION.length) {
      const region = BISENET_TO_REGION[classLabel];
      if (region !== null) {
        regionMap.set(vi, region);
      }
    }
  }

  // Compute per-region coverage (fraction of segmentation map pixels)
  const regionCoverage = new Map<SemanticRegion, number>();
  const totalPixels = segWidth * segHeight;
  const classCounts = new Uint32Array(19);
  for (let i = 0; i < totalPixels; i++) {
    const cls = segmentationMap[i];
    if (cls < 19) classCounts[cls]++;
  }
  for (let c = 0; c < 19; c++) {
    const region = BISENET_TO_REGION[c];
    if (region !== null && classCounts[c] > 0) {
      const existing = regionCoverage.get(region) ?? 0;
      regionCoverage.set(region, existing + classCounts[c] / totalPixels);
    }
  }

  return { regionMap, regionCoverage, source: "bisenet" };
}
