/**
 * Dual Review Pattern
 * 
 * For critical decisions (pre-conform approval, post-conform likeness):
 * 1. Primary Mistral call generates the decision
 * 2. Secondary review pass checks for policy violations
 * 3. If mismatch → MANUAL_REVIEW
 * 
 * This reduces prompt fragility and catches hallucinated confidence.
 */

import type { MistralDecisionOutput } from './review-bundle.js';

export interface DualReviewResult {
  primaryDecision: MistralDecisionOutput;
  secondaryCheck: PolicyCheckResult;
  finalDecision: MistralDecisionOutput;
  mismatch: boolean;
}

export interface PolicyCheckResult {
  consistent: boolean;
  violations: string[];
}

/**
 * Run dual review: primary decision + policy verification.
 */
export async function dualReview(
  primaryDecision: MistralDecisionOutput,
  metrics: Record<string, number>,
  stage: 'preConform' | 'postConform',
): Promise<DualReviewResult> {
  const policyCheck = checkPolicyConsistency(primaryDecision, metrics, stage);

  if (policyCheck.consistent) {
    return {
      primaryDecision,
      secondaryCheck: policyCheck,
      finalDecision: primaryDecision,
      mismatch: false,
    };
  }

  // Mismatch: override to MANUAL_REVIEW
  const overriddenDecision: MistralDecisionOutput = {
    decision: 'manual_review',
    reasonCodes: ['DUAL_REVIEW_MISMATCH', ...primaryDecision.reasonCodes],
    confidenceBand: 'low',
    recommendedAction: 'Dual review found inconsistency — escalating to human review',
    developerSummary: `Automated review produced an inconsistent result. ${policyCheck.violations.join('. ')}. Escalating to manual review for safety.`,
  };

  return {
    primaryDecision,
    secondaryCheck: policyCheck,
    finalDecision: overriddenDecision,
    mismatch: true,
  };
}

/**
 * Check if Mistral's decision is consistent with hard metric evidence.
 */
function checkPolicyConsistency(
  decision: MistralDecisionOutput,
  metrics: Record<string, number>,
  stage: string,
): PolicyCheckResult {
  const violations: string[] = [];

  // Policy: cannot approve if ArcFace similarity is below hard threshold
  if (decision.decision === 'approve') {
    if (stage === 'preConform' && (metrics.arcfaceSimilarity ?? 1) < 0.75) {
      violations.push('Approved despite ArcFace similarity below 0.75');
    }
    if (stage === 'postConform' && (metrics.postConformSimilarity ?? 1) < 0.70) {
      violations.push('Approved despite post-conform similarity below 0.70');
    }
    if ((metrics.landmarkDriftMm ?? 0) > 6.0) {
      violations.push('Approved despite landmark drift exceeding 6mm');
    }
  }

  // Policy: cannot reject if all metrics are in approve range
  if (decision.decision === 'reject') {
    const allGood = (metrics.arcfaceSimilarity ?? 0) > 0.88
      && (metrics.shapeConsistency ?? 1) < 0.3
      && (metrics.landmarkStability ?? 10) < 1.5;
    if (allGood) {
      violations.push('Rejected despite all metrics being in approve range');
    }
  }

  return {
    consistent: violations.length === 0,
    violations,
  };
}
