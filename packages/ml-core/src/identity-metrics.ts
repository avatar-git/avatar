/**
 * Identity Preservation Metrics — ISP-PRM Phase 3
 *
 * Uses ArcFace embeddings to measure identity fidelity between
 * source photo and reconstructed mesh render.
 *
 * The identity term in the ISP-PRM energy is:
 *   E_id = ||f_arc(R(M)) - f_arc(I)||_2^2
 *
 * Where:
 *   I = source face image
 *   M = current mesh
 *   R(M) = differentiable render of mesh
 *   f_arc = ArcFace embedding (512-dim, L2-normalized)
 *
 * This module does NOT directly modify geometry. It provides diagnostic
 * metrics that measure identity drift between a source photo and a
 * rendered/reconstructed mesh.
 */

/** Expected ArcFace embedding dimension */
const EMBEDDING_DIM = 512;

export interface IdentityMetrics {
  /** Cosine similarity between source and reconstruction embeddings (0-1) */
  cosineSimilarity: number;
  /** L2 distance in embedding space */
  l2Distance: number;
  /** Whether identity is considered preserved (cosine > threshold) */
  identityPreserved: boolean;
  /** Warning message if identity drift is detected */
  warning?: string;
}

export interface IdentityMetricsConfig {
  /** Cosine similarity threshold for identity preservation (default 0.6) */
  preservationThreshold: number;
  /** Warning threshold — below this triggers warning (default 0.4) */
  warningThreshold: number;
}

export const DEFAULT_IDENTITY_CONFIG: IdentityMetricsConfig = {
  preservationThreshold: 0.6,
  warningThreshold: 0.4,
};

/**
 * Compute cosine similarity between two L2-normalized vectors.
 *
 * For L2-normalized vectors a and b:
 *   cos(a, b) = a · b / (||a|| * ||b||)
 *
 * Since both are L2-normalized, this simplifies to just the dot product,
 * but we still compute the full formula for robustness against
 * un-normalized inputs.
 */
export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) {
    throw new Error(
      `Embedding dimension mismatch: ${a.length} vs ${b.length}`
    );
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

/**
 * Compute L2 distance between two embedding vectors.
 *
 * For L2-normalized vectors, the relationship to cosine similarity is:
 *   ||a - b||^2 = 2 - 2 * cos(a, b)
 *
 * We compute this directly for numerical stability.
 */
function l2Distance(a: Float32Array, b: Float32Array): number {
  let sumSq = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sumSq += diff * diff;
  }
  return Math.sqrt(sumSq);
}

/**
 * Compute identity metrics between two ArcFace embeddings.
 * Both embeddings should be 512-dim L2-normalized Float32Arrays.
 *
 * Returns diagnostic metrics including:
 * - Cosine similarity (0-1, higher = more similar)
 * - L2 distance (lower = more similar)
 * - Whether identity is considered preserved
 * - Warning if drift is detected
 *
 * @param sourceEmbedding - ArcFace embedding from the source photo
 * @param reconstructionEmbedding - ArcFace embedding from the rendered mesh
 * @param config - Optional partial config overriding defaults
 */
export function computeIdentityMetrics(
  sourceEmbedding: Float32Array,
  reconstructionEmbedding: Float32Array,
  config?: Partial<IdentityMetricsConfig>
): IdentityMetrics {
  // Validate embedding dimensions
  if (sourceEmbedding.length !== EMBEDDING_DIM) {
    throw new Error(
      `Source embedding has ${sourceEmbedding.length} dims, expected ${EMBEDDING_DIM}`
    );
  }
  if (reconstructionEmbedding.length !== EMBEDDING_DIM) {
    throw new Error(
      `Reconstruction embedding has ${reconstructionEmbedding.length} dims, expected ${EMBEDDING_DIM}`
    );
  }

  const mergedConfig: IdentityMetricsConfig = {
    ...DEFAULT_IDENTITY_CONFIG,
    ...config,
  };

  const cosine = cosineSimilarity(sourceEmbedding, reconstructionEmbedding);
  const l2 = l2Distance(sourceEmbedding, reconstructionEmbedding);
  const preserved = cosine >= mergedConfig.preservationThreshold;

  let warning: string | undefined;

  if (cosine < mergedConfig.warningThreshold) {
    warning =
      `Identity drift critical: cosine similarity ${cosine.toFixed(3)} ` +
      `is below warning threshold ${mergedConfig.warningThreshold}. ` +
      `The reconstruction may not resemble the source subject.`;
  } else if (!preserved) {
    warning =
      `Identity drift detected: cosine similarity ${cosine.toFixed(3)} ` +
      `is below preservation threshold ${mergedConfig.preservationThreshold}. ` +
      `Consider adjusting mesh parameters.`;
  }

  return {
    cosineSimilarity: cosine,
    l2Distance: l2,
    identityPreserved: preserved,
    ...(warning !== undefined ? { warning } : {}),
  };
}
