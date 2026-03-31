/**
 * Evidence-Driven Review Bundle
 * 
 * Mistral consumes ONLY typed, structured evidence bundles.
 * It does NOT see raw images, log dumps, or unstructured data.
 * 
 * Two-stage decision model:
 *   Stage A: Deterministic rule gate (hard rules, no AI)
 *   Stage B: Mistral explanation + soft recommendation (only if Stage A passes)
 */

// === STAGE A: HARD RULE GATES (deterministic, no Mistral) ===

export interface HardRuleResult {
  passed: boolean;
  failures: HardRuleFailure[];
}

export interface HardRuleFailure {
  rule: string;
  threshold: number;
  actual: number;
  severity: 'block' | 'warn';
}

export const HARD_RULES = {
  capture: {
    MIN_VIEW_COUNT: { threshold: 3, description: 'Minimum usable photos' },
    MIN_FRONTAL_VIEWS: { threshold: 1, description: 'At least one near-frontal (|yaw| < 15°)' },
    MIN_ARCFACE_CONSISTENCY: { threshold: 0.7, description: 'Same-person check across views' },
    MAX_LANDMARK_VARIANCE: { threshold: 5.0, description: 'Landmark stability (px)' },
    MIN_IMAGE_QUALITY: { threshold: 0.4, description: 'Average sharpness score' },
  },
  reconstruction: {
    MIN_SHAPE_CONSISTENCY: { threshold: 0.6, description: 'MICA shape σ across views' },
    MIN_ARCFACE_SIMILARITY: { threshold: 0.75, description: 'Reconstruction vs input identity' },
    MAX_EXPRESSION_MAGNITUDE: { threshold: 0.5, description: 'Expression neutrality' },
    MIN_TEXTURE_COVERAGE: { threshold: 0.6, description: 'Face texture coverage percentage' },
    MESH_INTEGRITY: { threshold: 1.0, description: 'No degenerate faces (binary)' },
    PACKAGE_COMPLETENESS: { threshold: 1.0, description: 'All required fields present (binary)' },
  },
  postConform: {
    MIN_CONFORM_SIMILARITY: { threshold: 0.70, description: 'Post-conform ArcFace similarity' },
    MAX_LANDMARK_DRIFT: { threshold: 6.0, description: 'Mean landmark drift (mm)' },
    MAX_EYE_DRIFT: { threshold: 3.5, description: 'Eye region drift (mm)' },
    MAX_JAW_DRIFT: { threshold: 7.0, description: 'Jawline drift (mm)' },
  },
} as const;

/**
 * Run deterministic hard rules. If any 'block' rule fails,
 * Mistral is NOT consulted — only asked to explain the failure.
 */
export function runHardRules(
  stage: 'capture' | 'reconstruction' | 'postConform',
  metrics: Record<string, number>,
): HardRuleResult {
  const rules = HARD_RULES[stage];
  const failures: HardRuleFailure[] = [];

  for (const [key, rule] of Object.entries(rules)) {
    const metricKey = key.toLowerCase();
    const actual = metrics[metricKey];
    if (actual === undefined) continue;

    const isMin = key.startsWith('MIN_');
    const passed = isMin ? actual >= rule.threshold : actual <= rule.threshold;

    if (!passed) {
      failures.push({
        rule: key,
        threshold: rule.threshold,
        actual,
        severity: 'block',
      });
    }
  }

  return { passed: failures.length === 0, failures };
}

// === STAGE B: MISTRAL REVIEW BUNDLE (structured evidence) ===

export interface CaptureReviewBundle {
  sessionId: string;
  tier: 'QUICK' | 'STANDARD' | 'ULTRA' | 'SERVER';
  /** Method-aware capture classification for trust scalar selection. */
  captureMethod?: import('../types').CaptureMethod;
  viewCount: number;
  frontalCount: number;
  avgQuality: number;
  avgSharpness: number;
  coverageMap: Record<string, boolean>;
  arcfaceSimilarityMean: number;
  hardRuleResult: HardRuleResult;
  packageSchemaVersion: string;
  /** Expression recording summary (when expression was captured alongside photos). */
  expressionRecording?: {
    frameCount: number;
    meanConfidence: number;
    expressionVariance: number;
    dominantExpression: string;
  };
}

export interface ReconstructionReviewBundle {
  jobId: string;
  tier: string;
  /** Method-aware capture classification. */
  captureMethod?: import('../types').CaptureMethod;
  shapeConsistency: number;
  arcfaceSimilarity: number;
  landmarkStability: number;
  expressionNeutrality: number;
  textureCoverage: number;
  viewCount: number;
  perRegionConfidence: Record<string, number>;
  /** Per-region reliability for method-aware Mistral QA output. */
  regionReliability?: {
    jaw: number;
    cheeks: number;
    forehead: number;
    nose: number;
    eyes: number;
    lips: number;
    hairline: number;
  };
  /** Shape confidence from multi-view or ML [0, 1]. */
  shapeConfidence?: number;
  /** Expression confidence from recording analysis [0, 1]. */
  expressionConfidence?: number;
  hardRuleResult: HardRuleResult;
  packageSchemaVersion: string;
}

export interface PostConformReviewBundle {
  jobId: string;
  conformJobId: string;
  preConformEmbedding: number[];
  postConformSimilarity: number;
  landmarkDriftMm: number;
  perRegionDrift: Record<string, number>;
  conformDiagnostics: Record<string, unknown>;
  hardRuleResult: HardRuleResult;
}

/** Strict response schema Mistral must produce */
export interface MistralDecisionOutput {
  decision: 'approve' | 'retry' | 'reject' | 'manual_review';
  reasonCodes: string[];
  confidenceBand: 'high' | 'medium' | 'low';
  recommendedAction: string;
  developerSummary: string;
  retryConfig?: Record<string, unknown>;
}
