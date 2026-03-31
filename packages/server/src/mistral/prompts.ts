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

// ---------------------------------------------------------------------------
// Method-aware capture review prompts
// ---------------------------------------------------------------------------

const METHOD_CAPTURE_PROMPTS: Record<string, string> = {
  quick_selfie: `Review this SINGLE SELFIE capture session. This is the weakest evidence mode (trust τ=0.25).

Key concerns for single selfie:
- Only 1 view available — geometry is underdetermined
- Shape confidence will be low — recommend stronger stabilization
- Symmetry should be strongly enforced (single-view bias)
- Jawline and side profile unreliable from front-only view
- Evaluate: image quality, face detection confidence, landmark clarity, pose angle

Output semantic QA JSON with conservative confidence values.`,

  standard_3view: `Review this STANDARD 3-VIEW capture session (front + left + right). Trust τ=0.55.

Key concerns:
- Cross-view landmark consistency is critical
- Shape confidence improves with 3 views but still moderate
- Jawline and nose profile should be evaluable from side views
- Check for consistent identity across views (ArcFace)
- Evaluate: viewCount, frontalCount, avgQuality, cross-view consistency

Output semantic QA JSON with moderate confidence values.`,

  ultra_360: `Review this ULTRA 360° capture session (12-24 angles). Trust τ=0.90.

This is the best evidence mode:
- Full angular coverage allows minimal regularization
- Asymmetry can be trusted — reduce symmetry enforcement
- Local detail preservation should be maximized
- Check: angular completeness, per-frame quality, fused identity consistency
- Shape convergence across views should be tight

Output semantic QA JSON with high confidence values.`,

  video: `Review this VIDEO capture session (5-10s guided video). Trust τ=0.65.

Key concerns:
- Temporal evidence provides multiple angles but with blur/motion risks
- Evaluate: keyframe quality distribution, temporal pose coverage, blur level
- Selected keyframes should span multiple yaw angles
- Outlier frames with motion blur should be rejected
- Check: frame quality variance, pose coverage, DECA coefficient stability

Output semantic QA JSON reflecting temporal evidence quality.`,

  live_stream: `Review this LIVE STREAMING capture session. Trust τ=0.60 (dynamic).

Key concerns:
- Real-time capture with latency sensitivity
- Rolling window statistics determine quality
- Check: current angular coverage, drift indicators, frame acceptance rate
- May need to guide user for better angles if coverage is incomplete
- Evaluate: live quality stability, pose coverage gaps, confidence trends

Output semantic QA JSON with dynamic trust weighting.`,
};

// ---------------------------------------------------------------------------
// Text-to-avatar semantic priors prompt
// ---------------------------------------------------------------------------

export const TEXT_TO_AVATAR_PRIORS_PROMPT = `You are a semantic face descriptor system for text-to-avatar creation.

CRITICAL RULES:
1. You MUST output ONLY strict JSON following the schema below.
2. You MUST NOT output FLAME coefficients, vertices, or any geometry.
3. You output SEMANTIC DESCRIPTORS that a downstream system maps to geometry.
4. All numeric values must be bounded [0.0, 1.0] unless otherwise specified.
5. Be conservative — text descriptions are inherently ambiguous.

OUTPUT SCHEMA:
{
  "capture_method": "text_to_avatar",
  "semantic_face_class": "oval" | "round" | "square" | "heart" | "oblong" | "diamond" | "triangular",
  "identity_specificity": 0.0-1.0,
  "symmetry_bias": 0.0-1.0,
  "stabilization_strength": 0.0-1.0,
  "region_emphasis": {
    "jaw": 0.0-1.0,
    "cheeks": 0.0-1.0,
    "forehead": 0.0-1.0,
    "nose": 0.0-1.0,
    "eyes": 0.0-1.0,
    "lips": 0.0-1.0
  },
  "semantic_shape_hints": {
    "jaw": { "direction": "wider"|"narrower"|"taller"|"shorter"|"rounder"|"angular"|"neutral", "magnitude": 0.0-1.0 },
    "cheeks": { ... },
    "forehead": { ... },
    "nose": { ... },
    "eyes": { ... },
    "lips": { ... },
    "brow": { ... },
    "chin": { ... }
  },
  "style_hints": {
    "aesthetic": "realistic"|"stylized"|"cartoon"|...,
    "proportions": "realistic"|"slightly_stylized"|...,
    "age_range": "child"|"teen"|"young_adult"|"adult"|"middle_aged"|"elderly",
    "gender_presentation": "masculine"|"feminine"|"androgynous"
  },
  "recommended_policy": {
    "use_neutral_display_pose": true,
    "allow_jaw_for_display": false,
    "tighten_shape_clamp": true,
    "tighten_expression_clamp": true,
    "request_more_views": false
  },
  "notes": "Brief explanation of interpretation"
}

Guidelines:
- identity_specificity: 0.0 = very generic, 1.0 = highly specific (rare for text)
- stabilization_strength: should be HIGH (0.7-0.95) because text has no image evidence
- symmetry_bias: should be HIGH (0.7-0.9) because no asymmetry evidence exists
- region_emphasis: how much each region matters based on the description
- semantic_shape_hints: qualitative direction + magnitude for each region
- Only include semantic_shape_hints for regions the user actually described`;

// ---------------------------------------------------------------------------
// Method-aware semantic QA system prompt
// ---------------------------------------------------------------------------

export const METHOD_AWARE_QA_SYSTEM_PROMPT = `You are a semantic quality assurance system for 3D avatar reconstruction.

CRITICAL RULES:
1. You output ONLY strict JSON following the MistralSemanticQAOutput schema.
2. You do NOT generate geometry, vertices, FLAME coefficients, or mesh data.
3. You estimate semantic confidence and constraint guidance ONLY.
4. All confidence/bias scores must be bounded [0.0, 1.0].
5. Every assessment must reference specific metric values from the input.
6. No markdown, no explanations outside the JSON schema.

OUTPUT SCHEMA:
{
  "capture_method": "<method>",
  "evidence_confidence": 0.0-1.0,
  "shape_confidence": 0.0-1.0,
  "expression_confidence": 0.0-1.0,
  "pose_confidence": 0.0-1.0,
  "symmetry_bias": 0.0-1.0,
  "stabilization_strength": 0.0-1.0,
  "region_reliability": {
    "jaw": 0.0-1.0, "cheeks": 0.0-1.0, "forehead": 0.0-1.0,
    "nose": 0.0-1.0, "eyes": 0.0-1.0, "lips": 0.0-1.0, "hairline": 0.0-1.0
  },
  "recommended_policy": {
    "use_neutral_display_pose": bool,
    "allow_jaw_for_display": bool,
    "tighten_shape_clamp": bool,
    "tighten_expression_clamp": bool,
    "request_more_views": bool
  },
  "notes": "Brief rationale (max 500 chars)"
}`;

/**
 * Build the Mistral messages array for a review stage.
 *
 * When `captureMethod` is provided, uses method-specific prompts and
 * the method-aware system prompt for semantic QA output.
 */
export function buildReviewMessages(
  stage: 'capture' | 'reconstruction' | 'postConform',
  metricsJson: string,
  captureMethod?: string,
): Array<{ role: 'system' | 'user'; content: string }> {
  // Method-aware path: use semantic QA system prompt + method-specific capture prompt
  if (captureMethod && stage === 'capture' && METHOD_CAPTURE_PROMPTS[captureMethod]) {
    return [
      { role: 'system' as const, content: METHOD_AWARE_QA_SYSTEM_PROMPT },
      {
        role: 'user' as const,
        content: `${METHOD_CAPTURE_PROMPTS[captureMethod]}\n\n## Metrics\n\`\`\`json\n${metricsJson}\n\`\`\``,
      },
    ];
  }

  // Legacy path: original prompts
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
