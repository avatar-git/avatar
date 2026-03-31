/**
 * Template Selector — Auto-Select Best MetaHuman Template
 *
 * Given a user's FLAME shape parameters (from DECA/SMIRK/MICA),
 * selects the MetaHuman template whose shape-space centroid is
 * nearest in Euclidean distance.
 *
 * This ensures the template most closely matches the user's face
 * structure BEFORE deformation, minimizing the amount of vertex
 * displacement needed (and thus preserving blendshape quality).
 */

import type { MetaHumanTemplateInfo } from './metahuman-template-loader';

export interface TemplateSelectionResult {
  /** Selected template */
  template: MetaHumanTemplateInfo;
  /** Euclidean distance in shape-space (lower = better match) */
  distance: number;
  /** All templates ranked by distance */
  rankings: { templateId: string; distance: number }[];
}

/**
 * Select the best MetaHuman template for a given FLAME shape.
 *
 * @param flameShape User's FLAME shape parameters (100 or 300 dims)
 * @param templates Available MetaHuman templates (with shapeCentroid)
 * @param filters Optional: filter by gender/age before selection
 * @returns Best matching template + rankings
 */
export function selectTemplate(
  flameShape: Float32Array | number[],
  templates: MetaHumanTemplateInfo[],
  filters?: {
    gender?: 'male' | 'female' | 'neutral';
    ageRange?: string;
  }
): TemplateSelectionResult {
  // Filter templates
  let candidates = templates.filter(t => t.shapeCentroid && t.shapeCentroid.length > 0);

  if (filters?.gender) {
    candidates = candidates.filter(t => t.gender === filters.gender || t.gender === 'neutral');
  }
  if (filters?.ageRange) {
    candidates = candidates.filter(t => t.ageRange === filters.ageRange);
  }

  if (candidates.length === 0) {
    // Fallback: use all templates regardless of filters
    candidates = templates.filter(t => t.shapeCentroid && t.shapeCentroid.length > 0);
  }

  if (candidates.length === 0) {
    // No templates have shape centroids — just return first template
    return {
      template: templates[0],
      distance: Infinity,
      rankings: templates.map(t => ({ templateId: t.id, distance: Infinity })),
    };
  }

  // Compute Euclidean distance between user's shape and each template centroid
  const rankings = candidates.map(template => {
    const centroid = template.shapeCentroid!;
    const dims = Math.min(flameShape.length, centroid.length);

    let sumSq = 0;
    for (let i = 0; i < dims; i++) {
      const diff = (flameShape[i] || 0) - (centroid[i] || 0);
      sumSq += diff * diff;
    }

    return {
      templateId: template.id,
      distance: Math.sqrt(sumSq),
      template,
    };
  });

  // Sort by distance (ascending = best match first)
  rankings.sort((a, b) => a.distance - b.distance);

  const best = rankings[0];

  return {
    template: best.template,
    distance: best.distance,
    rankings: rankings.map(r => ({ templateId: r.templateId, distance: r.distance })),
  };
}

/**
 * Compute the shape-space centroid for a collection of FLAME shapes.
 * Used when creating MetaHuman templates — average the FLAME shape
 * params of representative faces that "belong" to this template.
 *
 * @param shapes Array of FLAME shape parameter vectors
 * @returns Centroid (average) shape
 */
export function computeShapeCentroid(
  shapes: (Float32Array | number[])[]
): number[] {
  if (shapes.length === 0) return [];

  const dims = shapes[0].length;
  const centroid = new Array(dims).fill(0);

  for (const shape of shapes) {
    for (let i = 0; i < dims; i++) {
      centroid[i] += (shape[i] || 0) / shapes.length;
    }
  }

  return centroid;
}
