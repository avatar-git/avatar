/**
 * Contextual Retry Guidance API
 *
 * POST /api/mistral/retry-guidance
 *
 * When avatar quality check fails, this route analyzes WHY and suggests
 * specific retry adjustments using Mistral AI. Provides human-readable
 * guidance and parameter corrections.
 *
 * This is a SERVER-SIDE route. The browser pipeline works without it.
 * Requires authentication. Graceful fallback if Mistral API is unavailable.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

// ---------------------------------------------------------------------------
// Rate limiting (per IP, 20 req/min)
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Request validation
// ---------------------------------------------------------------------------

const qualityCheckSchema = z.object({
  name: z.string(),
  status: z.enum(["pass", "warn", "fail"]),
  score: z.number(),
  threshold: z.number(),
  message: z.string(),
});

const requestSchema = z.object({
  qualityResult: z.object({
    overall: z.enum(["pass", "warn", "fail"]),
    checks: z.array(qualityCheckSchema),
  }),
  shapeParams: z.array(z.number()),
  expressionParams: z.array(z.number()),
  cameraParams: z.object({
    scale: z.number(),
    tx: z.number(),
    ty: z.number(),
  }),
  headPose: z.object({
    yaw: z.number(),
    pitch: z.number(),
    roll: z.number(),
  }).optional(),
  textureCoverage: z.number().min(0).max(1),
  retryCount: z.number().int().min(0),
  captureMode: z.string(),
});

// ---------------------------------------------------------------------------
// Response types
// ---------------------------------------------------------------------------

type SuggestedAction = "retry_with_adjustments" | "request_new_photo" | "accept_with_warning" | "escalate";

interface RetryGuidanceResponse {
  diagnosis: string;
  suggestedAction: SuggestedAction;
  adjustments: {
    captureGuidance?: string;
    paramCorrections?: {
      shapeClampMax?: number;
      expressionDamping?: number;
      cameraScaleAdjust?: number;
    };
    textureStrategy?: string;
  };
  userMessage: string;
  confidence: number;
}

// ---------------------------------------------------------------------------
// Thresholds (mirrored from configs/qa/hard_rule_thresholds.json)
// ---------------------------------------------------------------------------

const THRESHOLDS = {
  shapeConsistencyMax: 0.6,
  expressionNeutralityMax: 0.5,
  textureCoverageMin: 0.6,
} as const;

// ---------------------------------------------------------------------------
// Deterministic fallback analysis (no Mistral needed)
// ---------------------------------------------------------------------------

function analyzeLocally(input: z.infer<typeof requestSchema>): RetryGuidanceResponse {
  const { qualityResult, textureCoverage, retryCount } = input;

  const failedChecks = qualityResult.checks.filter((c) => c.status === "fail");
  const warnChecks = qualityResult.checks.filter((c) => c.status === "warn");
  const issues: string[] = [];
  const adjustments: RetryGuidanceResponse["adjustments"] = {};

  // Analyze each failed/warned check
  const shapeCheck = qualityResult.checks.find((c) => c.name === "shapeConsistency");
  const exprCheck = qualityResult.checks.find((c) => c.name === "expressionNeutrality");
  const texCheck = qualityResult.checks.find((c) => c.name === "textureCoverage");

  if (shapeCheck && shapeCheck.status !== "pass") {
    issues.push("Shape parameters are extreme, indicating a poor geometric fit");
    adjustments.paramCorrections = {
      ...adjustments.paramCorrections,
      shapeClampMax: Math.max(0.3, THRESHOLDS.shapeConsistencyMax - 0.1),
    };
  }

  if (exprCheck && exprCheck.status !== "pass") {
    issues.push("Expression is too strong for identity reconstruction");
    adjustments.paramCorrections = {
      ...adjustments.paramCorrections,
      expressionDamping: 0.5,
    };
    adjustments.captureGuidance = "Try a photo with a neutral expression (no smile, mouth closed).";
  }

  if (texCheck && texCheck.status !== "pass") {
    issues.push("Texture coverage is insufficient");
    adjustments.textureStrategy = textureCoverage < 0.3
      ? "skin_tone_fill"
      : "neighbor_blend";
    if (!adjustments.captureGuidance) {
      adjustments.captureGuidance = "Try a straight-on selfie with even lighting, making sure your whole face is visible.";
    }
  }

  // Determine action based on severity and retry count
  let suggestedAction: SuggestedAction;
  let userMessage: string;

  if (retryCount >= 3) {
    suggestedAction = "escalate";
    userMessage = "We were unable to get a good reconstruction after several attempts. Please try with a different photo taken in good lighting from a straight-on angle.";
  } else if (failedChecks.length >= 2) {
    suggestedAction = "request_new_photo";
    userMessage = adjustments.captureGuidance
      ?? "The current photo does not provide enough information for a good reconstruction. Please try a new photo with even lighting from a frontal angle.";
  } else if (failedChecks.length === 1) {
    suggestedAction = "retry_with_adjustments";
    userMessage = `We noticed an issue with the reconstruction: ${issues[0]?.toLowerCase() ?? "quality below threshold"}. We will retry with adjusted settings.`;
  } else if (warnChecks.length > 0) {
    suggestedAction = "accept_with_warning";
    userMessage = "Your avatar was created, but some areas may not perfectly match your photo. For the best result, try a frontal photo with neutral expression and even lighting.";
  } else {
    suggestedAction = "accept_with_warning";
    userMessage = "Your avatar was created. For a better result, you can try again with a well-lit frontal photo.";
  }

  const diagnosis = issues.length > 0
    ? `Quality check ${qualityResult.overall}: ${issues.join("; ")}.`
    : `Quality check ${qualityResult.overall} with minor warnings.`;

  return {
    diagnosis,
    suggestedAction,
    adjustments,
    userMessage,
    confidence: 0.7,
  };
}

// ---------------------------------------------------------------------------
// Mistral AI analysis
// ---------------------------------------------------------------------------

async function callMistralRetryGuidance(
  input: z.infer<typeof requestSchema>,
): Promise<RetryGuidanceResponse | null> {
  const apiKey = process.env.MISTRAL_API_KEY;
  if (!apiKey) return null;

  const model = process.env.MISTRAL_MODEL ?? "mistral-large-latest";

  // Build a summary of quality checks
  const checksSummary = input.qualityResult.checks
    .map((c) => `- ${c.name}: ${c.status} (score=${c.score.toFixed(3)}, threshold=${c.threshold}) — ${c.message}`)
    .join("\n");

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
            content: `You are a 3D face reconstruction quality engineer.
A user's avatar reconstruction failed quality checks.
Analyze the failure metrics and suggest the most effective correction.

Consider:
- If shape is extreme (high L2 norm) -> suggest param clamping
- If expression is too strong -> suggest neutral photo
- If texture coverage is low -> suggest frontal angle
- If multiple issues -> suggest new photo with specific guidance

The user message should be friendly, specific, and actionable.
Example: "Your photo seems slightly angled. Try a straight-on selfie with even lighting."

Return ONLY valid JSON matching this schema:
{
  "diagnosis": string,
  "suggestedAction": "retry_with_adjustments" | "request_new_photo" | "accept_with_warning" | "escalate",
  "adjustments": {
    "captureGuidance": string | null,
    "paramCorrections": {
      "shapeClampMax": number | null,
      "expressionDamping": number | null,
      "cameraScaleAdjust": number | null
    } | null,
    "textureStrategy": string | null
  },
  "userMessage": string,
  "confidence": number (0-1)
}`,
          },
          {
            role: "user",
            content: `Quality check result: ${input.qualityResult.overall}

Checks:
${checksSummary}

Pipeline parameters:
- Shape params count: ${input.shapeParams.length}, L2 norm: ${Math.sqrt(input.shapeParams.reduce((s, v) => s + v * v, 0)).toFixed(3)}
- Expression params count: ${input.expressionParams.length}, L2 norm: ${Math.sqrt(input.expressionParams.reduce((s, v) => s + v * v, 0)).toFixed(3)}
- Camera: scale=${input.cameraParams.scale}, tx=${input.cameraParams.tx}, ty=${input.cameraParams.ty}
${input.headPose ? `- Head pose: yaw=${input.headPose.yaw.toFixed(1)}, pitch=${input.headPose.pitch.toFixed(1)}, roll=${input.headPose.roll.toFixed(1)}` : "- Head pose: unknown"}
- Texture coverage: ${(input.textureCoverage * 100).toFixed(1)}%
- Retry count: ${input.retryCount}
- Capture mode: ${input.captureMode}`,
          },
        ],
        temperature: 0.15,
        max_tokens: 800,
      }),
    });

    if (!response.ok) return null;

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return null;

    const parsed = JSON.parse(content) as RetryGuidanceResponse;

    // Validate required fields
    if (!parsed.diagnosis || !parsed.suggestedAction || !parsed.userMessage) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Route handler
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest) {
  try {
    // Rate limit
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

    // Auth
    const { createServerSupabaseClient } = await import("@/lib/supabase/server");
    const supabase = await createServerSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Parse and validate body
    const body = await request.json();
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    // Try Mistral first, fall back to deterministic analysis
    const mistralResult = await callMistralRetryGuidance(parsed.data);
    const result = mistralResult ?? analyzeLocally(parsed.data);

    return NextResponse.json(result, {
      headers: { "X-RateLimit-Remaining": String(rateLimit.remaining) },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Internal error" },
      { status: 500 },
    );
  }
}
