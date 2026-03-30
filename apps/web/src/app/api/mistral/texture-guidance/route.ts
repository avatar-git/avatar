/**
 * Texture Coverage Intelligence API
 *
 * POST /api/mistral/texture-guidance
 *
 * Analyzes texture projection results using Mistral AI and suggests
 * improvements for UV coverage, camera adjustments, and inpainting strategy.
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

const regionCoverageSchema = z.object({
  frontal: z.number().min(0).max(1),
  leftProfile: z.number().min(0).max(1),
  rightProfile: z.number().min(0).max(1),
  eyeRegion: z.number().min(0).max(1),
  mouthRegion: z.number().min(0).max(1),
  forehead: z.number().min(0).max(1),
  chin: z.number().min(0).max(1),
});

const requestSchema = z.object({
  coveragePercent: z.number().min(0).max(100),
  regionCoverage: regionCoverageSchema,
  cameraParams: z.object({
    scale: z.number(),
    tx: z.number(),
    ty: z.number(),
  }),
  headPose: z.object({
    yaw: z.number(),
    pitch: z.number(),
    roll: z.number(),
  }),
  inputPhotoCount: z.number().int().min(1),
});

// ---------------------------------------------------------------------------
// Response types
// ---------------------------------------------------------------------------

type Adequacy = "excellent" | "good" | "marginal" | "poor";
type Priority = "critical" | "high" | "medium" | "low";
type InpaintingStrategy = "mirror_symmetry" | "neighbor_blend" | "skin_tone_fill";

interface Recommendation {
  region: string;
  issue: string;
  strategy: string;
  priority: Priority;
}

interface TextureGuidanceResponse {
  adequacy: Adequacy;
  recommendations: Recommendation[];
  cameraAdjustments?: { scale: number; tx: number; ty: number };
  inpaintingStrategy: InpaintingStrategy;
  confidence: number;
}

// ---------------------------------------------------------------------------
// Deterministic fallback analysis (no Mistral needed)
// ---------------------------------------------------------------------------

function analyzeLocally(input: z.infer<typeof requestSchema>): TextureGuidanceResponse {
  const { coveragePercent, regionCoverage, cameraParams, headPose } = input;

  // Determine adequacy from overall coverage
  let adequacy: Adequacy;
  if (coveragePercent >= 85) adequacy = "excellent";
  else if (coveragePercent >= 70) adequacy = "good";
  else if (coveragePercent >= 50) adequacy = "marginal";
  else adequacy = "poor";

  const recommendations: Recommendation[] = [];

  // Eye region is CRITICAL
  if (regionCoverage.eyeRegion < 0.7) {
    recommendations.push({
      region: "eyeRegion",
      issue: `Eye region coverage is ${(regionCoverage.eyeRegion * 100).toFixed(0)}% — eyes are the most expressive facial feature`,
      strategy: "Ensure the photo captures both eyes clearly with frontal or near-frontal angle",
      priority: "critical",
    });
  }

  // Mouth region important for speech animation
  if (regionCoverage.mouthRegion < 0.6) {
    recommendations.push({
      region: "mouthRegion",
      issue: `Mouth region coverage is ${(regionCoverage.mouthRegion * 100).toFixed(0)}% — needed for speech animation`,
      strategy: "Use a frontal photo with closed or slightly open mouth",
      priority: "high",
    });
  }

  // Frontal coverage
  if (regionCoverage.frontal < 0.6) {
    recommendations.push({
      region: "frontal",
      issue: `Frontal face coverage is ${(regionCoverage.frontal * 100).toFixed(0)}%`,
      strategy: "Take a straight-on photo with even lighting",
      priority: "high",
    });
  }

  // Profile asymmetry — suggest mirror symmetry
  const profileDiff = Math.abs(regionCoverage.leftProfile - regionCoverage.rightProfile);
  if (profileDiff > 0.3) {
    const weakSide = regionCoverage.leftProfile < regionCoverage.rightProfile ? "left" : "right";
    recommendations.push({
      region: `${weakSide}Profile`,
      issue: `${weakSide} profile coverage is significantly lower than the other side`,
      strategy: "Mirror the stronger side to fill gaps, or provide an additional photo from the weak side",
      priority: "medium",
    });
  }

  // Forehead and chin are less critical
  if (regionCoverage.forehead < 0.4) {
    recommendations.push({
      region: "forehead",
      issue: `Forehead coverage is ${(regionCoverage.forehead * 100).toFixed(0)}%`,
      strategy: "Ensure hair does not occlude the forehead; tilt chin down slightly",
      priority: "low",
    });
  }
  if (regionCoverage.chin < 0.4) {
    recommendations.push({
      region: "chin",
      issue: `Chin coverage is ${(regionCoverage.chin * 100).toFixed(0)}%`,
      strategy: "Slightly tilt head up or use a lower camera angle",
      priority: "low",
    });
  }

  // Camera adjustments if head pose is extreme
  let cameraAdjustments: TextureGuidanceResponse["cameraAdjustments"];
  if (Math.abs(headPose.yaw) > 25 || Math.abs(headPose.pitch) > 20) {
    cameraAdjustments = {
      scale: cameraParams.scale * 1.05,
      tx: cameraParams.tx - headPose.yaw * 0.002,
      ty: cameraParams.ty - headPose.pitch * 0.002,
    };
  }

  // Inpainting strategy based on coverage pattern
  let inpaintingStrategy: InpaintingStrategy;
  if (profileDiff > 0.3 && regionCoverage.frontal >= 0.5) {
    inpaintingStrategy = "mirror_symmetry";
  } else if (coveragePercent >= 50) {
    inpaintingStrategy = "neighbor_blend";
  } else {
    inpaintingStrategy = "skin_tone_fill";
  }

  // Sort recommendations by priority
  const priorityOrder: Record<Priority, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  recommendations.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

  return {
    adequacy,
    recommendations,
    cameraAdjustments,
    inpaintingStrategy,
    confidence: 0.7, // Lower confidence for deterministic fallback
  };
}

// ---------------------------------------------------------------------------
// Mistral AI analysis
// ---------------------------------------------------------------------------

async function callMistralTextureGuidance(
  input: z.infer<typeof requestSchema>,
): Promise<TextureGuidanceResponse | null> {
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
            content: `You are a UV texture projection expert for 3D face models.
Analyze coverage statistics and suggest improvements.

Key principles:
- Eye region coverage is CRITICAL (most expressive area)
- Mouth region needs good coverage for speech animation
- Side profiles can use mirror symmetry as fallback
- Forehead/chin are less critical than central face

If camera params seem wrong, suggest adjustments.
If overall coverage is low, recommend inpainting strategy.

Return ONLY valid JSON matching this schema:
{
  "adequacy": "excellent" | "good" | "marginal" | "poor",
  "recommendations": [
    {
      "region": string,
      "issue": string,
      "strategy": string,
      "priority": "critical" | "high" | "medium" | "low"
    }
  ],
  "cameraAdjustments": { "scale": number, "tx": number, "ty": number } | null,
  "inpaintingStrategy": "mirror_symmetry" | "neighbor_blend" | "skin_tone_fill",
  "confidence": number (0-1)
}`,
          },
          {
            role: "user",
            content: `Analyze this texture projection result and suggest improvements:

Overall coverage: ${input.coveragePercent.toFixed(1)}%

Region coverage:
- Frontal face: ${(input.regionCoverage.frontal * 100).toFixed(1)}%
- Left profile: ${(input.regionCoverage.leftProfile * 100).toFixed(1)}%
- Right profile: ${(input.regionCoverage.rightProfile * 100).toFixed(1)}%
- Eye region: ${(input.regionCoverage.eyeRegion * 100).toFixed(1)}%
- Mouth region: ${(input.regionCoverage.mouthRegion * 100).toFixed(1)}%
- Forehead: ${(input.regionCoverage.forehead * 100).toFixed(1)}%
- Chin: ${(input.regionCoverage.chin * 100).toFixed(1)}%

Camera params: scale=${input.cameraParams.scale}, tx=${input.cameraParams.tx}, ty=${input.cameraParams.ty}
Head pose: yaw=${input.headPose.yaw.toFixed(1)}deg, pitch=${input.headPose.pitch.toFixed(1)}deg, roll=${input.headPose.roll.toFixed(1)}deg
Input photos: ${input.inputPhotoCount}`,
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

    const parsed = JSON.parse(content) as TextureGuidanceResponse;

    // Validate the response has required fields
    if (!parsed.adequacy || !Array.isArray(parsed.recommendations) || !parsed.inpaintingStrategy) {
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
    const mistralResult = await callMistralTextureGuidance(parsed.data);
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
