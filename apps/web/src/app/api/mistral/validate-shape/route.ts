/**
 * Mistral Shape Validation & Correction API
 *
 * POST /api/mistral/validate-shape
 *
 * Accepts FLAME shape coefficients (100 PCA dims) and optionally expression
 * coefficients, then calls Mistral AI to analyze anatomical plausibility.
 *
 * Returns:
 * - normalcyScore (0-1): overall anatomical plausibility
 * - issues: per-dimension flags for extreme or contradictory values
 * - correctedShape100: optional corrected shape vector
 * - confidence: Mistral's self-reported confidence
 *
 * Auth: Supabase JWT required.
 * Fallback: gracefully returns a local heuristic result if Mistral API is unavailable.
 */

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

// ---------------------------------------------------------------------------
// Rate limiting (simple in-memory, per IP)
// ---------------------------------------------------------------------------

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 10; // stricter than general QA — this calls external AI
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  let entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    entry = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateLimitMap.set(ip, entry);
  }
  entry.count++;
  return entry.count <= RATE_LIMIT_MAX;
}

// ---------------------------------------------------------------------------
// Input validation
// ---------------------------------------------------------------------------

const requestSchema = z.object({
  shape100: z.array(z.number()).length(100),
  expression50: z.array(z.number()).length(50).optional(),
  demographics: z
    .object({
      age: z.string().optional(),
      gender: z.string().optional(),
    })
    .optional(),
});

// ---------------------------------------------------------------------------
// Mistral system prompt for shape validation
// ---------------------------------------------------------------------------

const SHAPE_VALIDATION_SYSTEM_PROMPT = `You are a facial anatomy expert analyzing FLAME 3D morphable model parameters.

The shape vector has 100 PCA coefficients. Each coefficient represents a principal component of facial shape variation learned from thousands of 3D face scans. Values near 0 represent the population average.

Semantic regions of the shape vector:
- Dims 0-9: Overall face shape (width, height, depth)
- Dims 10-19: Jaw/chin variations (jaw width, chin projection, jaw angle)
- Dims 20-29: Cheekbone/midface (cheekbone prominence, cheek fullness)
- Dims 30-39: Forehead shape (height, slope, temple width)
- Dims 40-49: Nose variations (bridge width, tip, nostril flare)
- Dims 50-99: Higher-order shape components (subtle variations)

Statistical interpretation:
- Values within +/-1.0: Common, well within normal range
- Values +/-1.0 to +/-2.0: Unusual but anatomically plausible
- Values +/-2.0 to +/-2.5: Rare, at the boundary of plausibility
- Values beyond +/-3.0: Almost certainly erroneous or extreme artifact

Analyze the provided coefficients for:
1. Anatomical plausibility: Are values within reasonable bounds?
2. Internal consistency: Do combinations make anatomical sense?
   - Example contradiction: very wide jaw (dim ~10 >> 2) + very narrow face (dim 0 << -2)
   - Example contradiction: extremely tall forehead + extremely short overall face height
3. Artifact detection: Patterns that suggest fitting failure (many high dims, oscillating values)

For corrections:
- Preserve identity-defining features (dims 0-20 carry the most identity signal)
- Only correct values that are anatomically implausible or contradictory
- Prefer gentle corrections (move toward 0 by 30-50%, not to 0)
- Higher-order dims (50+) should rarely exceed +/-1.5

Return ONLY valid JSON with this exact schema:
{
  "normalcyScore": <float 0-1, 1=perfectly normal>,
  "issues": [
    {"dim": <int>, "value": <float>, "reason": "<string>", "suggestedValue": <float>}
  ],
  "correctedShape100": [<100 floats — the corrected shape vector>],
  "confidence": <float 0-1>
}

If the shape is anatomically plausible with no issues, return normalcyScore close to 1.0, empty issues array, and the original shape as correctedShape100.`;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ShapeIssue {
  dim: number;
  value: number;
  reason: string;
  suggestedValue: number;
}

interface ShapeValidationResult {
  normalcyScore: number;
  issues: ShapeIssue[];
  correctedShape100?: number[];
  confidence: number;
}

interface MistralAPIResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
    finish_reason?: string;
  }>;
  usage?: { prompt_tokens: number; completion_tokens: number };
}

// ---------------------------------------------------------------------------
// Local heuristic fallback (no Mistral needed)
// ---------------------------------------------------------------------------

function localShapeValidation(shape100: number[]): ShapeValidationResult {
  const issues: ShapeIssue[] = [];
  const corrected = [...shape100];
  let extremeCount = 0;

  for (let i = 0; i < 100; i++) {
    const v = shape100[i];
    const absV = Math.abs(v);

    // Threshold depends on dimension importance
    const threshold = i < 50 ? 3.0 : 2.5;

    if (absV > threshold) {
      extremeCount++;
      const clamped = Math.sign(v) * (threshold * 0.8);
      issues.push({
        dim: i,
        value: v,
        reason: `Value ${v.toFixed(3)} exceeds +/-${threshold} (anatomically extreme for dim ${i})`,
        suggestedValue: clamped,
      });
      corrected[i] = clamped;
    } else if (absV > 2.5 && i < 50) {
      // Flag but don't correct — unusual but possibly valid
      issues.push({
        dim: i,
        value: v,
        reason: `Value ${v.toFixed(3)} is unusual (>+/-2.5 std dev) for primary shape dimension`,
        suggestedValue: v, // no correction
      });
    }
  }

  // Check for contradiction patterns
  const faceWidth = shape100[0];
  const jawWidth = shape100[10] ?? 0;
  if (Math.abs(faceWidth - jawWidth) > 4.0) {
    issues.push({
      dim: 10,
      value: jawWidth,
      reason: `Jaw width (${jawWidth.toFixed(2)}) contradicts face width (${faceWidth.toFixed(2)}) — difference exceeds 4 std devs`,
      suggestedValue: jawWidth * 0.7 + faceWidth * 0.3,
    });
  }

  // Normalcy score: fraction of dims within +/-2
  const normalCount = shape100.filter((v) => Math.abs(v) <= 2.0).length;
  const normalcyScore = Math.max(0, Math.min(1, normalCount / 100));

  return {
    normalcyScore,
    issues,
    correctedShape100: extremeCount > 0 ? corrected : undefined,
    confidence: 0.5, // local heuristic — medium confidence
  };
}

// ---------------------------------------------------------------------------
// Supabase auth helper
// ---------------------------------------------------------------------------

function getSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey);
}

async function authenticateRequest(req: NextRequest): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    // No Supabase configured — allow in development
    if (process.env.NODE_ENV === "development") return { ok: true };
    return { ok: false, error: "Auth not configured" };
  }

  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return { ok: false, error: "Missing authorization header" };
  }

  const token = authHeader.slice(7);
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return { ok: false, error: "Invalid or expired token" };
  }

  return { ok: true };
}

// ---------------------------------------------------------------------------
// Route handler
// ---------------------------------------------------------------------------

const MISTRAL_API_URL = "https://api.mistral.ai/v1/chat/completions";
const MISTRAL_MODEL = process.env.MISTRAL_MODEL ?? "mistral-large-latest";

export async function POST(req: NextRequest) {
  // Rate limit
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!checkRateLimit(ip)) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  // Auth
  const auth = await authenticateRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  // Parse and validate input
  let body: z.infer<typeof requestSchema>;
  try {
    const raw = await req.json();
    body = requestSchema.parse(raw);
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid request body", details: err instanceof z.ZodError ? err.issues : String(err) },
      { status: 400 },
    );
  }

  // Check if Mistral API key is available
  const apiKey = process.env.MISTRAL_API_KEY;
  if (!apiKey) {
    // Fallback to local heuristic
    const result = localShapeValidation(body.shape100);
    return NextResponse.json({
      ...result,
      source: "local-heuristic",
      message: "Mistral API key not configured — using local validation only",
    });
  }

  // Build Mistral request
  const userContent = [
    `Analyze these FLAME shape coefficients for anatomical plausibility:`,
    ``,
    `Shape (100 dims): [${body.shape100.map((v) => v.toFixed(4)).join(", ")}]`,
    body.expression50
      ? `Expression (50 dims): [${body.expression50.map((v) => v.toFixed(4)).join(", ")}]`
      : "",
    body.demographics
      ? `Demographics: age=${body.demographics.age ?? "unknown"}, gender=${body.demographics.gender ?? "unknown"}`
      : "",
    ``,
    `Return your analysis as JSON matching the schema described in your instructions.`,
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const response = await fetch(MISTRAL_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MISTRAL_MODEL,
        messages: [
          { role: "system", content: SHAPE_VALIDATION_SYSTEM_PROMPT },
          { role: "user", content: userContent },
        ],
        temperature: 0.1,
        max_tokens: 4000,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(15_000), // 15s timeout
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "unknown error");
      console.error(`[validate-shape] Mistral API error ${response.status}: ${errText}`);
      // Fallback to local
      const result = localShapeValidation(body.shape100);
      return NextResponse.json({
        ...result,
        source: "local-heuristic-fallback",
        message: `Mistral API returned ${response.status} — using local validation`,
      });
    }

    const data = (await response.json()) as MistralAPIResponse;
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      const result = localShapeValidation(body.shape100);
      return NextResponse.json({
        ...result,
        source: "local-heuristic-fallback",
        message: "Mistral returned empty response — using local validation",
      });
    }

    // Parse Mistral's JSON response
    let mistralResult: ShapeValidationResult;
    try {
      const parsed = JSON.parse(content);
      mistralResult = {
        normalcyScore: typeof parsed.normalcyScore === "number" ? Math.max(0, Math.min(1, parsed.normalcyScore)) : 0.5,
        issues: Array.isArray(parsed.issues) ? parsed.issues : [],
        correctedShape100:
          Array.isArray(parsed.correctedShape100) && parsed.correctedShape100.length === 100
            ? parsed.correctedShape100
            : undefined,
        confidence: typeof parsed.confidence === "number" ? Math.max(0, Math.min(1, parsed.confidence)) : 0.5,
      };
    } catch {
      console.error("[validate-shape] Failed to parse Mistral response as JSON");
      const result = localShapeValidation(body.shape100);
      return NextResponse.json({
        ...result,
        source: "local-heuristic-fallback",
        message: "Mistral returned invalid JSON — using local validation",
      });
    }

    return NextResponse.json({
      ...mistralResult,
      source: "mistral",
      tokenUsage: data.usage,
    });
  } catch (err) {
    console.error("[validate-shape] Mistral API call failed:", err);
    const result = localShapeValidation(body.shape100);
    return NextResponse.json({
      ...result,
      source: "local-heuristic-fallback",
      message: "Mistral API unavailable — using local validation",
    });
  }
}
