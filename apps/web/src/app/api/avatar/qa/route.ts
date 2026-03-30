/**
 * Avatar Quality Assessment API Route
 *
 * POST /api/avatar/qa
 *
 * Accepts FLAME reconstruction metrics and runs quality evaluation:
 *   1. Hard rules from configs/qa/hard_rule_thresholds.json (always)
 *   2. Mistral AI review (only if MISTRAL_API_KEY is configured)
 *
 * This is an OPTIONAL enhancement — the browser-side quality check
 * (apps/web/src/lib/quality-check.ts) runs the same hard rules locally.
 * This server route adds Mistral AI soft review for deeper analysis.
 *
 * Request body:
 * {
 *   "shapeConsistency": number,     // L2 norm of shape params (0-1)
 *   "expressionNeutrality": number, // L2 norm of expression params (0-1)
 *   "textureCoverage": number,      // fraction of UV with photo data (0-1)
 *   "arcfaceSimilarity"?: number,   // optional: ArcFace identity score
 *   "landmarkStability"?: number,   // optional: landmark stability score
 *   "viewCount"?: number,           // optional: number of input photos
 * }
 *
 * Response:
 * {
 *   "hardRules": { "passed": boolean, "failures": [...] },
 *   "mistral"?: { "decision": "approve"|"retry"|"reject"|"manual_review", ... },
 *   "overall": "pass" | "warn" | "fail"
 * }
 */

import { NextRequest, NextResponse } from "next/server";

// ---------------------------------------------------------------------------
// Hard rule thresholds (mirrored from configs/qa/hard_rule_thresholds.json)
// ---------------------------------------------------------------------------

const THRESHOLDS = {
  shapeConsistencyMax: 0.6,
  arcfaceSimilarityMin: 0.75,
  landmarkStabilityPxMax: 5.0,
  expressionNeutralityMax: 0.5,
  textureCoverageMin: 0.6,
  usableViewsMin: 3,
  meshIntegrity: 1.0,
  packageCompleteness: 1.0,
} as const;

interface HardRuleFailure {
  rule: string;
  threshold: number;
  actual: number;
  severity: "block" | "warn";
}

interface HardRuleResult {
  passed: boolean;
  failures: HardRuleFailure[];
}

function runHardRules(metrics: Record<string, number>): HardRuleResult {
  const failures: HardRuleFailure[] = [];

  // Shape consistency (max — lower is better)
  if (
    metrics.shapeConsistency !== undefined &&
    metrics.shapeConsistency > THRESHOLDS.shapeConsistencyMax
  ) {
    failures.push({
      rule: "SHAPE_CONSISTENCY_HIGH",
      threshold: THRESHOLDS.shapeConsistencyMax,
      actual: metrics.shapeConsistency,
      severity: "block",
    });
  }

  // Expression neutrality (max — lower is better)
  if (
    metrics.expressionNeutrality !== undefined &&
    metrics.expressionNeutrality > THRESHOLDS.expressionNeutralityMax
  ) {
    failures.push({
      rule: "EXPRESSION_NOT_NEUTRAL",
      threshold: THRESHOLDS.expressionNeutralityMax,
      actual: metrics.expressionNeutrality,
      severity: "warn",
    });
  }

  // Texture coverage (min — higher is better)
  if (
    metrics.textureCoverage !== undefined &&
    metrics.textureCoverage < THRESHOLDS.textureCoverageMin
  ) {
    failures.push({
      rule: "TEXTURE_COVERAGE_LOW",
      threshold: THRESHOLDS.textureCoverageMin,
      actual: metrics.textureCoverage,
      severity: "block",
    });
  }

  // ArcFace similarity (optional, min — higher is better)
  if (
    metrics.arcfaceSimilarity !== undefined &&
    metrics.arcfaceSimilarity < THRESHOLDS.arcfaceSimilarityMin
  ) {
    failures.push({
      rule: "ARCFACE_SIMILARITY_LOW",
      threshold: THRESHOLDS.arcfaceSimilarityMin,
      actual: metrics.arcfaceSimilarity,
      severity: "block",
    });
  }

  // Landmark stability (optional, max — lower is better)
  if (
    metrics.landmarkStability !== undefined &&
    metrics.landmarkStability > THRESHOLDS.landmarkStabilityPxMax
  ) {
    failures.push({
      rule: "LANDMARK_INSTABILITY",
      threshold: THRESHOLDS.landmarkStabilityPxMax,
      actual: metrics.landmarkStability,
      severity: "warn",
    });
  }

  return {
    passed: failures.filter((f) => f.severity === "block").length === 0,
    failures,
  };
}

// ---------------------------------------------------------------------------
// Mistral AI soft review (optional — only if API key configured)
// ---------------------------------------------------------------------------

interface MistralDecision {
  decision: "approve" | "retry" | "reject" | "manual_review";
  reasonCodes: string[];
  confidenceBand: "high" | "medium" | "low";
  summary: string;
}

async function callMistralReview(
  metrics: Record<string, number>,
): Promise<MistralDecision | null> {
  const apiKey = process.env.MISTRAL_API_KEY;
  if (!apiKey) return null;

  const model = process.env.MISTRAL_MODEL ?? "mistral-large-latest";

  try {
    const response = await fetch("https://api.mistral.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content: `You are a QA agent for avatar reconstruction. Evaluate the provided metrics and return a JSON decision.
Output ONLY valid JSON: {"decision":"approve|retry|reject|manual_review","reasonCodes":["..."],"confidenceBand":"high|medium|low","summary":"..."}`,
          },
          {
            role: "user",
            content: `Evaluate these reconstruction metrics:\n${JSON.stringify(metrics, null, 2)}

Thresholds: shapeConsistency max ${THRESHOLDS.shapeConsistencyMax}, expressionNeutrality max ${THRESHOLDS.expressionNeutralityMax}, textureCoverage min ${THRESHOLDS.textureCoverageMin}, arcfaceSimilarity min ${THRESHOLDS.arcfaceSimilarityMin}.`,
          },
        ],
        temperature: 0.1,
        max_tokens: 500,
      }),
    });

    if (!response.ok) return null;

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return null;

    return JSON.parse(content) as MistralDecision;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Route handler
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;

    // Extract numeric metrics
    const metrics: Record<string, number> = {};
    const numericFields = [
      "shapeConsistency",
      "expressionNeutrality",
      "textureCoverage",
      "arcfaceSimilarity",
      "landmarkStability",
      "viewCount",
    ];
    for (const field of numericFields) {
      if (typeof body[field] === "number") {
        metrics[field] = body[field] as number;
      }
    }

    // Require at least the core three metrics
    if (
      metrics.shapeConsistency === undefined ||
      metrics.expressionNeutrality === undefined ||
      metrics.textureCoverage === undefined
    ) {
      return NextResponse.json(
        {
          error:
            "Missing required metrics: shapeConsistency, expressionNeutrality, textureCoverage",
        },
        { status: 400 },
      );
    }

    // Stage 1: Hard rules (always run)
    const hardRules = runHardRules(metrics);

    // Stage 2: Mistral review (optional, only if key configured and hard rules pass)
    let mistral: MistralDecision | null = null;
    if (hardRules.passed) {
      mistral = await callMistralReview(metrics);
    }

    // Determine overall status
    let overall: "pass" | "warn" | "fail";
    if (!hardRules.passed) {
      overall = "fail";
    } else if (
      hardRules.failures.length > 0 ||
      mistral?.decision === "retry" ||
      mistral?.decision === "manual_review"
    ) {
      overall = "warn";
    } else {
      overall = "pass";
    }

    return NextResponse.json({
      hardRules,
      mistral,
      overall,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal error" },
      { status: 500 },
    );
  }
}
