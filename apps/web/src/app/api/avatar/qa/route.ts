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
import { z } from "zod";

// M-4 FIX: Simple in-memory rate limiter (per IP, 20 requests per minute)
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 20;
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  let entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    entry = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateLimitMap.set(ip, entry);
  }
  entry.count++;
  const remaining = Math.max(0, RATE_LIMIT_MAX - entry.count);
  return { allowed: entry.count <= RATE_LIMIT_MAX, remaining, resetAt: entry.resetAt };
}

// REM-SEC-005: Zod validation schema for QA metrics
const qaMetricsSchema = z.object({
  shapeConsistency: z.number().min(0).max(1),
  expressionNeutrality: z.number().min(0).max(1),
  textureCoverage: z.number().min(0).max(1),
  arcfaceSimilarity: z.number().min(0).max(1).optional(),
  landmarkStability: z.number().min(0).optional(),
  viewCount: z.number().int().min(0).optional(),
});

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
    // M-4 FIX: Rate limit check (before auth to protect against brute-force)
    const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const rateLimit = checkRateLimit(clientIp);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many requests" },
        {
          status: 429,
          headers: {
            "X-RateLimit-Remaining": "0",
            "Retry-After": String(Math.ceil((rateLimit.resetAt - Date.now()) / 1000)),
          },
        },
      );
    }

    // C-2 FIX: Authenticate the request — prevent unauthenticated QA abuse
    const { createServerSupabaseClient } = await import("@/lib/supabase/server");
    const supabase = await createServerSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();

    // REM-SEC-005: Validate request body with Zod
    const parsed = qaMetricsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    // Extract validated metrics
    const metrics: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed.data)) {
      if (typeof value === "number") {
        metrics[key] = value;
      }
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
    }, {
      headers: { "X-RateLimit-Remaining": String(rateLimit.remaining) },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal error" },
      { status: 500 },
    );
  }
}
