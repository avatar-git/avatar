/**
 * Canonical Identity Store — Ensures same person always looks identical.
 *
 * Stores a canonical FLAME shape vector per userId. On each new
 * reconstruction, the canonical is used as a Bayesian prior:
 *
 *   final_shape = blend_weight * new_shape + (1 - blend_weight) * canonical_shape
 *
 * The canonical is updated after each successful reconstruction,
 * converging to the user's true identity over multiple sessions.
 *
 * This solves the #1 avatar platform complaint: inconsistency.
 * Same person, different photos → nearly identical avatar every time.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CanonicalIdentity {
  userId: string;
  /** Canonical 300-dim MICA shape vector (the user's "true" face shape). */
  shape300: Float32Array;
  /** Canonical 512-dim ArcFace embedding (for identity verification). */
  embedding512: Float32Array;
  /** Number of reconstructions that contributed to this canonical. */
  reconstructionCount: number;
  /** Last updated timestamp. */
  updatedAt: Date;
}

export interface ConsistencyResult {
  /** Whether a canonical identity was found for this user. */
  hasCanonical: boolean;
  /** The identity-stabilized shape (blended with canonical). */
  stabilizedShape: Float32Array;
  /** Cosine similarity between new and canonical embedding. */
  identitySimilarity: number;
  /** How much the canonical influenced the result (0-1). */
  canonicalWeight: number;
}

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

/** How much to weight the canonical vs. new reconstruction. */
const CANONICAL_BLEND_WEIGHT = 0.3; // 30% canonical, 70% new

/** Min cosine similarity to accept as same person. */
const IDENTITY_THRESHOLD = 0.85;

/** How fast the canonical adapts (EMA alpha for update). */
const CANONICAL_UPDATE_RATE = 0.2; // Slow convergence for stability

// ---------------------------------------------------------------------------
// Store (in-memory — production: Prisma → Postgres)
// ---------------------------------------------------------------------------

const store = new Map<string, CanonicalIdentity>();

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

/**
 * Get canonical identity for a user, or null if first reconstruction.
 */
export function getCanonical(userId: string): CanonicalIdentity | null {
  return store.get(userId) ?? null;
}

/**
 * Apply canonical prior to a new reconstruction result.
 *
 * If the user has a canonical identity:
 *   1. Verify identity match (ArcFace cosine similarity > threshold)
 *   2. Blend new shape with canonical (70% new + 30% canonical)
 *   3. Return stabilized shape
 *
 * If no canonical exists (first reconstruction):
 *   Return the new shape unchanged and save it as the initial canonical.
 */
export function applyCanonicalPrior(
  userId: string,
  newShape300: Float32Array,
  newEmbedding512: Float32Array,
): ConsistencyResult {
  const canonical = getCanonical(userId);

  if (!canonical) {
    // First reconstruction — no canonical to blend with
    return {
      hasCanonical: false,
      stabilizedShape: new Float32Array(newShape300),
      identitySimilarity: 1.0,
      canonicalWeight: 0,
    };
  }

  // Verify this is the same person
  const similarity = cosineSimilarity(newEmbedding512, canonical.embedding512);

  if (similarity < IDENTITY_THRESHOLD) {
    // Different person — don't blend, return new shape as-is
    // This prevents cross-user contamination
    return {
      hasCanonical: true,
      stabilizedShape: new Float32Array(newShape300),
      identitySimilarity: similarity,
      canonicalWeight: 0,
    };
  }

  // Same person — blend with canonical
  const stabilized = new Float32Array(300);
  const weight = CANONICAL_BLEND_WEIGHT * Math.min(canonical.reconstructionCount / 5, 1.0);
  // Weight increases with reconstruction count (more confident canonical)

  for (let i = 0; i < 300; i++) {
    stabilized[i] = (1 - weight) * newShape300[i] + weight * canonical.shape300[i];
  }

  return {
    hasCanonical: true,
    stabilizedShape: stabilized,
    identitySimilarity: similarity,
    canonicalWeight: weight,
  };
}

/**
 * Update the canonical identity after a successful reconstruction.
 * Uses EMA to slowly converge the canonical to the user's true shape.
 */
export function updateCanonical(
  userId: string,
  shape300: Float32Array,
  embedding512: Float32Array,
): void {
  const existing = store.get(userId);

  if (!existing) {
    // Create new canonical
    store.set(userId, {
      userId,
      shape300: new Float32Array(shape300),
      embedding512: new Float32Array(embedding512),
      reconstructionCount: 1,
      updatedAt: new Date(),
    });
    return;
  }

  // EMA update
  const alpha = CANONICAL_UPDATE_RATE;
  for (let i = 0; i < 300; i++) {
    existing.shape300[i] = alpha * shape300[i] + (1 - alpha) * existing.shape300[i];
  }
  for (let i = 0; i < 512; i++) {
    existing.embedding512[i] = alpha * embedding512[i] + (1 - alpha) * existing.embedding512[i];
  }

  // Renormalize embedding (L2 norm)
  const norm = Math.sqrt(
    Array.from(existing.embedding512).reduce((sum, v) => sum + v * v, 0),
  );
  if (norm > 0) {
    for (let i = 0; i < 512; i++) {
      existing.embedding512[i] /= norm;
    }
  }

  existing.reconstructionCount++;
  existing.updatedAt = new Date();
}

/**
 * Delete canonical identity (GDPR right to erasure).
 */
export function deleteCanonical(userId: string): boolean {
  return store.delete(userId);
}

// ---------------------------------------------------------------------------
// Math Helpers
// ---------------------------------------------------------------------------

function cosineSimilarity(a: Float32Array, b: Float32Array): number {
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
