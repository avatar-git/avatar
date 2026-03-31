/**
 * MetaHuman Template Selector
 *
 * Auto-selects the best MetaHuman template for a user's face.
 * Uses nearest-neighbor search in FLAME shape-space.
 *
 * Each template has a shape-space centroid (Float32[100]) representing
 * the "average" FLAME shape for that identity archetype.
 * We find the template whose centroid is closest to the user's predicted
 * FLAME shape params → this gives the best starting point for deformation.
 *
 * Template diversity: 5-10 templates covering:
 *   - Male: young, middle-age, older × diverse ethnicities
 *   - Female: young, middle-age, older × diverse ethnicities
 *   - Neutral options
 */

export interface TemplateCandidate {
  id: string;
  name: string;
  gender: string;
  ageRange: string;
  shapeCentroid: Float32Array;
  distance?: number;
}

/**
 * Select the best-matching MetaHuman template for user's FLAME shape params.
 *
 * Algorithm: Euclidean distance in first-N PCA dimensions.
 *   - First 10 FLAME shape components capture ~80% of identity variation
 *   - We weight these more heavily than components 10-100
 *   - Gender filtering applied first (if known)
 *
 * @param userShapeParams User's predicted FLAME shape params (100 floats)
 * @param templates Available MetaHuman templates with centroids
 * @param preferredGender Optional gender filter
 * @returns Templates sorted by distance (best match first)
 */
export function selectBestTemplate(
  userShapeParams: Float32Array,
  templates: TemplateCandidate[],
  preferredGender?: "MALE" | "FEMALE" | "NEUTRAL"
): TemplateCandidate[] {
  // Filter by gender if specified
  let candidates = preferredGender
    ? templates.filter(t => t.gender === preferredGender || t.gender === "NEUTRAL")
    : templates;

  // If no gender match, use all templates
  if (candidates.length === 0) candidates = templates;

  // Compute weighted Euclidean distance for each template
  const scored = candidates.map(template => {
    const dist = weightedShapeDistance(userShapeParams, template.shapeCentroid);
    return { ...template, distance: dist };
  });

  // Sort by distance (ascending — closest first)
  scored.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));

  return scored;
}

/**
 * Weighted Euclidean distance in FLAME shape space.
 *
 * First 10 components weighted 3× (capture most identity variation).
 * Components 10-30 weighted 2× (secondary features).
 * Components 30-100 weighted 1× (fine details).
 */
function weightedShapeDistance(a: Float32Array, b: Float32Array): number {
  const N = Math.min(a.length, b.length, 100);
  let sum = 0;

  for (let i = 0; i < N; i++) {
    const diff = a[i] - b[i];
    const weight = i < 10 ? 3.0 : i < 30 ? 2.0 : 1.0;
    sum += weight * diff * diff;
  }

  return Math.sqrt(sum);
}
