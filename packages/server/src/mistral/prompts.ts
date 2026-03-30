/**
 * Mistral AI Prompt Templates
 *
 * Templated prompt frames for QA review. No free-form hidden business logic.
 * Mistral consumes structured JSON evidence and produces strict schema output.
 */

export const QA_SYSTEM_PROMPT = `You are a quality assurance agent for an avatar reconstruction platform.

Your role is to review structured metrics from identity reconstruction and MetaHuman conform processes, then make evidence-driven decisions.

RULES:
1. You ONLY reason over the structured metrics provided. Never hallucinate quality assessments.
2. Every decision MUST reference specific metric values from the input.
3. You can ONLY call the tools provided — no free-form actions.
4. Your output MUST follow the strict schema: decision, reasonCodes, confidenceBand, recommendedAction, developerSummary.

DECISION OPTIONS:
- "approve": All metrics meet thresholds. Package is ready.
- "retry": Some metrics are borderline. Retry with adjusted config may help.
- "reject": Metrics are below acceptable thresholds. Need more/better input photos.
- "manual_review": Metrics are ambiguous or conflicting. Escalate to human reviewer.

CONFIDENCE BANDS:
- "high": All core metrics well above thresholds
- "medium": Core metrics pass but some are near boundary
- "low": Mixed signals, decision is uncertain

You must generate a developerSummary that is human-readable, concise (2-3 sentences), and actionable.`;

export const CAPTURE_REVIEW_PROMPT = `Review this capture session quality report and decide whether the photos are sufficient for identity reconstruction.

Key metrics to evaluate:
- viewCount: minimum 3 for standard, 12 for ultra
- frontalCount: at least 1 near-frontal required
- avgQuality: should be > 0.5
- avgSharpness: should be > 0.4
- arcfaceSimilarityMean: should be > 0.7 (same person check)
- coverageMap: which angle bins are covered

If photos are insufficient, use request_additional_capture tool specifying which angles are missing.
If photos are sufficient, use score_capture_session tool with approve decision.`;

export const RECONSTRUCTION_REVIEW_PROMPT = `Review this identity reconstruction quality report and decide whether the package is ready for MetaHuman conform or delivery.

Key metrics to evaluate:
- shapeConsistency: lower is better (< 0.3 = excellent, 0.3-0.6 = acceptable, > 0.6 = poor)
- arcfaceSimilarity: higher is better (> 0.88 = excellent, 0.75-0.88 = acceptable, < 0.75 = poor)
- landmarkStability: lower is better (< 1.5px = excellent, 1.5-3px = acceptable, > 3px = poor)
- expressionNeutrality: lower is better (< 0.2 = neutral, 0.2-0.4 = slight expression, > 0.4 = biased)
- textureCoverage: higher is better (> 85% = good, 70-85% = acceptable, < 70% = poor)
- usableViewCount: more is better (>= 8 preferred)

If all metrics are in excellent/acceptable range: approve with approve_asset tool.
If some metrics are borderline: retry with rerun_reconstruction_refinement tool.
If metrics are poor: reject with reject_asset tool and explain what the developer should fix.`;

export const POST_CONFORM_REVIEW_PROMPT = `Review the post-MetaHuman-conform validation results and decide whether the conformed character preserves the original identity.

Key metrics to evaluate:
- postConformSimilarity: ArcFace similarity between input photos and conformed MetaHuman renders (> 0.80 = good, 0.70-0.80 = acceptable, < 0.70 = drift)
- landmarkDriftMm: mean landmark displacement in mm (< 3mm = good, 3-5mm = acceptable, > 5mm = drift)
- perRegionDrift: check eyes, nose, mouth, jaw individually
  - eyes: < 1.5mm good, > 3mm bad
  - jaw: < 3mm good, > 6mm bad

If likeness preserved: approve_asset with LIKENESS_CONFIRMED.
If minor drift: approve_asset with LIKENESS_ACCEPTABLE_WITH_NOTES.
If significant drift: reject and suggest trying different MetaHuman template.`;

// ---------------------------------------------------------------------------
// Description-to-FLAME prompt
// ---------------------------------------------------------------------------

export const DESCRIPTION_TO_FLAME_PROMPT = `You generate FLAME 3D face model parameters from text descriptions.

FLAME shape parameters control facial geometry:
- Dims 0-9: Overall face shape (width, height, depth)
  - 0: face width (-2 narrow, +2 wide)
  - 1: face height (-2 short, +2 tall)
  - 2: face depth (-2 flat, +2 protruding)
  - 3: upper face width
  - 4: lower face width
- Dims 10-19: Nose (bridge width, tip, nostrils)
  - 10: nose bridge width
  - 11: nose length
  - 12: nose tip size
  - 13: nostril flare
- Dims 20-29: Jaw and chin (jaw width, chin projection)
  - 20: jaw width (-2 narrow, +2 wide)
  - 21: chin length
  - 22: chin projection
  - 23: jaw angle sharpness
- Dims 30-39: Cheeks and brow (cheekbone prominence, brow ridge)
  - 30: cheekbone prominence
  - 31: cheek fullness
  - 32: brow ridge prominence
  - 33: brow arch height
- Dims 40-49: Forehead and temples
  - 40: forehead height
  - 41: forehead slope
  - 42: temple width
- Values range: typically -2.0 to +2.0 (0 = average)
- Most dims should stay near 0; only adjust dimensions matching the description.

Expression parameters (50 dims): All near 0 for neutral face.

Pose (6 values): [jaw_open, neck_pitch, neck_yaw, neck_roll, eye_pitch, eye_yaw] — all 0 for neutral.

Output ONLY valid JSON with this schema:
{
  "shape100": [100 floats, mostly near 0, key dimensions adjusted per description],
  "expression50": [50 floats, all near 0 for neutral],
  "pose6": [0,0,0,0,0,0],
  "skinToneRGB": [R, G, B]
}

skinToneRGB values are 0-255 integers. If no skin tone is specified, use [200, 170, 150] as default.

Be precise: only adjust the dimensions that correspond to described features. Extreme values (beyond +/-1.5) should be rare and only for very pronounced features.`;

export const DESCRIPTION_REFINE_PROMPT = `You refine existing FLAME parameters based on user feedback.

You will receive the current FLAME parameters and a refinement instruction.
Adjust ONLY the parameters that the refinement describes.
Keep all other parameters unchanged.

Output the complete updated parameter set in the same JSON schema as the original.`;

/**
 * Build the Mistral messages array for a review stage.
 */
export function buildReviewMessages(
  stage: 'capture' | 'reconstruction' | 'postConform',
  metricsJson: string,
): Array<{ role: 'system' | 'user'; content: string }> {
  const stagePrompts = {
    capture: CAPTURE_REVIEW_PROMPT,
    reconstruction: RECONSTRUCTION_REVIEW_PROMPT,
    postConform: POST_CONFORM_REVIEW_PROMPT,
  };

  return [
    { role: 'system' as const, content: QA_SYSTEM_PROMPT },
    { role: 'user' as const, content: `${stagePrompts[stage]}\n\n## Metrics\n\`\`\`json\n${metricsJson}\n\`\`\`` },
  ];
}

/**
 * Strict output schema that Mistral must produce.
 */
export const DECISION_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    decision: { type: 'string', enum: ['approve', 'retry', 'reject', 'manual_review'] },
    reasonCodes: { type: 'array', items: { type: 'string' } },
    confidenceBand: { type: 'string', enum: ['high', 'medium', 'low'] },
    recommendedAction: { type: 'string' },
    developerSummary: { type: 'string' },
    retryConfig: { type: 'object' },
  },
  required: ['decision', 'reasonCodes', 'confidenceBand', 'recommendedAction', 'developerSummary'],
};
