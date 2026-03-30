/**
 * Mistral Blendshape Anatomical Validation API
 *
 * POST /api/mistral/validate-blendshapes
 *
 * Accepts ARKit 52 blendshape weights and checks for anatomical
 * contradictions using Mistral AI. Returns consistency score,
 * detected contradictions, and corrected weights.
 *
 * Auth: Supabase JWT required.
 * Fallback: local rule-based validation if Mistral API is unavailable.
 */

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

// ---------------------------------------------------------------------------
// ARKit 52 blendshape names (canonical order)
// ---------------------------------------------------------------------------

const ARKIT_BLENDSHAPES = [
  "eyeBlinkLeft", "eyeLookDownLeft", "eyeLookInLeft", "eyeLookOutLeft", "eyeLookUpLeft",
  "eyeSquintLeft", "eyeWideLeft", "eyeBlinkRight", "eyeLookDownRight", "eyeLookInRight",
  "eyeLookOutRight", "eyeLookUpRight", "eyeSquintRight", "eyeWideRight",
  "jawForward", "jawLeft", "jawRight", "jawOpen",
  "mouthClose", "mouthFunnel", "mouthPucker", "mouthLeft", "mouthRight",
  "mouthSmileLeft", "mouthSmileRight", "mouthFrownLeft", "mouthFrownRight",
  "mouthDimpleLeft", "mouthDimpleRight", "mouthStretchLeft", "mouthStretchRight",
  "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper",
  "mouthPressLeft", "mouthPressRight", "mouthLowerDownLeft", "mouthLowerDownRight",
  "mouthUpperUpLeft", "mouthUpperUpRight",
  "browDownLeft", "browDownRight", "browInnerUp", "browOuterUpLeft", "browOuterUpRight",
  "cheekPuff", "cheekSquintLeft", "cheekSquintRight",
  "noseSneerLeft", "noseSneerRight",
  "tongueOut",
] as const;

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 10;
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

const blendshapeWeightSchema = z.record(z.string(), z.number().min(0).max(1));

const requestSchema = z.object({
  weights: blendshapeWeightSchema,
});

// ---------------------------------------------------------------------------
// Mistral system prompt for blendshape validation
// ---------------------------------------------------------------------------

const BLENDSHAPE_VALIDATION_SYSTEM_PROMPT = `You are a facial anatomy expert analyzing ARKit 52 blendshape weights for anatomical consistency.

ARKit 52 blendshapes control facial expression on Apple-compatible face models. Each weight ranges from 0.0 (inactive) to 1.0 (fully activated).

Known anatomical constraints and contradictions:

EYES:
- eyeBlinkLeft/Right (0-1) and eyeWideLeft/Right (0-1) are mutually exclusive: you cannot blink and open eyes wide simultaneously. Sum should be <= 1.0.
- eyeBlinkLeft/Right and eyeLookUpLeft/Right conflict: blinking closes the eyelid, looking up requires open eyes. Combined > 1.0 is contradictory.
- eyeSquintLeft/Right partially conflicts with eyeWideLeft/Right: squinting narrows, wide opens.

BROWS:
- browDownLeft/Right and browOuterUpLeft/Right are antagonistic: one pulls brows down, the other lifts outer brows. Both at high values (>0.7 each) is contradictory.
- browDownLeft/Right and browInnerUp can coexist (furrowed + inner raised = concerned expression) but both at max is unusual.

JAW/MOUTH:
- jawOpen and mouthClose are mutually exclusive: jaw opens the mouth, mouthClose seals the lips. Both > 0.5 is contradictory.
- jawLeft and jawRight are mutually exclusive: jaw cannot go both directions. Both > 0.3 is contradictory.
- mouthLeft and mouthRight are mutually exclusive: mouth cannot shift both ways simultaneously.
- mouthSmileLeft/Right and mouthFrownLeft/Right are antagonistic on the same side: you cannot smile and frown simultaneously on the same side of the face.

MOUTH DETAIL:
- mouthPucker and mouthSmileLeft/Right conflict: puckering narrows the lips, smiling widens them.
- mouthFunnel and mouthSmileLeft/Right partially conflict for similar reasons.
- mouthRollLower and mouthShrugLower partially conflict: rolling tucks the lip in, shrugging pushes it out.
- mouthRollUpper and mouthShrugUpper similarly conflict.

CHEEKS:
- cheekPuff and cheekSquintLeft/Right partially conflict: puffing expands cheeks, squinting compresses them.

GENERAL:
- More than 15 blendshapes at >0.5 simultaneously is anatomically unusual (over-activation).
- Asymmetry between left/right pairs is normal (humans are asymmetric) but extreme asymmetry (>0.5 difference) on eye blinks or smiles should be flagged.

Analyze the provided weights and return ONLY valid JSON:
{
  "consistency": <float 0-1, 1=perfectly consistent>,
  "contradictions": [
    {
      "shapes": ["<shape1>", "<shape2>"],
      "severity": "high" | "medium" | "low",
      "reason": "<explanation>",
      "correction": {"<shape>": <corrected_value>, ...}
    }
  ],
  "correctedWeights": {<all 52 shapes with corrected values>},
  "overActivationCount": <int, number of shapes > 0.5>,
  "confidence": <float 0-1>
}

If weights are consistent, return consistency close to 1.0 and empty contradictions array.`;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Contradiction {
  shapes: string[];
  severity: "high" | "medium" | "low";
  reason: string;
  correction: Record<string, number>;
}

interface BlendshapeValidationResult {
  consistency: number;
  contradictions: Contradiction[];
  correctedWeights: Record<string, number>;
  overActivationCount?: number;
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
// Local rule-based fallback
// ---------------------------------------------------------------------------

interface LocalContradiction {
  shapes: string[];
  severity: "high" | "medium" | "low";
  reason: string;
  correction: Record<string, number>;
}

function localBlendshapeValidation(weights: Record<string, number>): BlendshapeValidationResult {
  const contradictions: LocalContradiction[] = [];
  const corrected = { ...weights };

  const get = (name: string) => weights[name] ?? 0;

  // Helper: check mutually exclusive pair
  function checkMutuallyExclusive(
    a: string,
    b: string,
    threshold: number,
    severity: "high" | "medium" | "low",
    reason: string,
  ) {
    if (get(a) > threshold && get(b) > threshold) {
      const correction: Record<string, number> = {};
      // Keep the stronger one, reduce the weaker
      if (get(a) >= get(b)) {
        correction[b] = Math.max(0, 1.0 - get(a));
        corrected[b] = correction[b];
      } else {
        correction[a] = Math.max(0, 1.0 - get(b));
        corrected[a] = correction[a];
      }
      contradictions.push({ shapes: [a, b], severity, reason, correction });
    }
  }

  // --- Eye contradictions ---
  checkMutuallyExclusive("eyeBlinkLeft", "eyeWideLeft", 0.5, "high",
    "Cannot blink and open eyes wide simultaneously (left eye)");
  checkMutuallyExclusive("eyeBlinkRight", "eyeWideRight", 0.5, "high",
    "Cannot blink and open eyes wide simultaneously (right eye)");
  checkMutuallyExclusive("eyeBlinkLeft", "eyeLookUpLeft", 0.7, "medium",
    "Blinking conflicts with looking up (left eye)");
  checkMutuallyExclusive("eyeBlinkRight", "eyeLookUpRight", 0.7, "medium",
    "Blinking conflicts with looking up (right eye)");
  checkMutuallyExclusive("eyeSquintLeft", "eyeWideLeft", 0.6, "medium",
    "Squinting conflicts with eyes wide (left)");
  checkMutuallyExclusive("eyeSquintRight", "eyeWideRight", 0.6, "medium",
    "Squinting conflicts with eyes wide (right)");

  // --- Brow contradictions ---
  checkMutuallyExclusive("browDownLeft", "browOuterUpLeft", 0.7, "medium",
    "Brow down and brow outer up are antagonistic (left)");
  checkMutuallyExclusive("browDownRight", "browOuterUpRight", 0.7, "medium",
    "Brow down and brow outer up are antagonistic (right)");

  // --- Jaw contradictions ---
  checkMutuallyExclusive("jawOpen", "mouthClose", 0.5, "high",
    "Jaw open and mouth close are mutually exclusive");
  checkMutuallyExclusive("jawLeft", "jawRight", 0.3, "high",
    "Jaw cannot move both left and right simultaneously");

  // --- Mouth contradictions ---
  checkMutuallyExclusive("mouthLeft", "mouthRight", 0.3, "high",
    "Mouth cannot shift both left and right simultaneously");
  checkMutuallyExclusive("mouthSmileLeft", "mouthFrownLeft", 0.5, "high",
    "Cannot smile and frown on the same side (left)");
  checkMutuallyExclusive("mouthSmileRight", "mouthFrownRight", 0.5, "high",
    "Cannot smile and frown on the same side (right)");
  checkMutuallyExclusive("mouthPucker", "mouthSmileLeft", 0.6, "medium",
    "Puckering conflicts with smiling (left)");
  checkMutuallyExclusive("mouthPucker", "mouthSmileRight", 0.6, "medium",
    "Puckering conflicts with smiling (right)");
  checkMutuallyExclusive("mouthRollLower", "mouthShrugLower", 0.6, "low",
    "Rolling lower lip in conflicts with shrugging it out");
  checkMutuallyExclusive("mouthRollUpper", "mouthShrugUpper", 0.6, "low",
    "Rolling upper lip in conflicts with shrugging it out");

  // --- Cheek contradictions ---
  checkMutuallyExclusive("cheekPuff", "cheekSquintLeft", 0.6, "low",
    "Cheek puff conflicts with cheek squint (left)");
  checkMutuallyExclusive("cheekPuff", "cheekSquintRight", 0.6, "low",
    "Cheek puff conflicts with cheek squint (right)");

  // Over-activation check
  const overActivationCount = Object.values(weights).filter((v) => v > 0.5).length;
  if (overActivationCount > 15) {
    contradictions.push({
      shapes: ["(multiple)"],
      severity: "medium",
      reason: `${overActivationCount} blendshapes activated above 0.5 — anatomically unusual (over-activation)`,
      correction: {},
    });
  }

  // Consistency score
  const highCount = contradictions.filter((c) => c.severity === "high").length;
  const medCount = contradictions.filter((c) => c.severity === "medium").length;
  const lowCount = contradictions.filter((c) => c.severity === "low").length;
  const penalty = highCount * 0.2 + medCount * 0.1 + lowCount * 0.05;
  const consistency = Math.max(0, Math.min(1, 1.0 - penalty));

  return {
    consistency,
    contradictions,
    correctedWeights: corrected,
    overActivationCount,
    confidence: 0.6, // local rules — moderate confidence
  };
}

// ---------------------------------------------------------------------------
// Supabase auth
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

  // Validate that weights use known blendshape names
  const unknownKeys = Object.keys(body.weights).filter(
    (k) => !(ARKIT_BLENDSHAPES as readonly string[]).includes(k),
  );
  if (unknownKeys.length > 0) {
    return NextResponse.json(
      { error: `Unknown blendshape names: ${unknownKeys.join(", ")}` },
      { status: 400 },
    );
  }

  // Check if Mistral API key is available
  const apiKey = process.env.MISTRAL_API_KEY;
  if (!apiKey) {
    const result = localBlendshapeValidation(body.weights);
    return NextResponse.json({
      ...result,
      source: "local-rules",
      message: "Mistral API key not configured — using local rule-based validation only",
    });
  }

  // Build Mistral request
  const weightsStr = Object.entries(body.weights)
    .filter(([, v]) => v > 0.01) // only send non-trivial weights
    .map(([k, v]) => `  ${k}: ${v.toFixed(4)}`)
    .join("\n");

  const userContent = [
    `Analyze these ARKit 52 blendshape weights for anatomical consistency:`,
    ``,
    `Active weights:`,
    weightsStr || "  (all weights near zero — neutral expression)",
    ``,
    `Total blendshapes provided: ${Object.keys(body.weights).length}`,
    `Non-zero (>0.01): ${Object.values(body.weights).filter((v) => v > 0.01).length}`,
    ``,
    `Return your analysis as JSON matching the schema described in your instructions.`,
  ].join("\n");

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
          { role: "system", content: BLENDSHAPE_VALIDATION_SYSTEM_PROMPT },
          { role: "user", content: userContent },
        ],
        temperature: 0.1,
        max_tokens: 4000,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "unknown error");
      console.error(`[validate-blendshapes] Mistral API error ${response.status}: ${errText}`);
      const result = localBlendshapeValidation(body.weights);
      return NextResponse.json({
        ...result,
        source: "local-rules-fallback",
        message: `Mistral API returned ${response.status} — using local validation`,
      });
    }

    const data = (await response.json()) as MistralAPIResponse;
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      const result = localBlendshapeValidation(body.weights);
      return NextResponse.json({
        ...result,
        source: "local-rules-fallback",
        message: "Mistral returned empty response — using local validation",
      });
    }

    let mistralResult: BlendshapeValidationResult;
    try {
      const parsed = JSON.parse(content);
      mistralResult = {
        consistency: typeof parsed.consistency === "number" ? Math.max(0, Math.min(1, parsed.consistency)) : 0.5,
        contradictions: Array.isArray(parsed.contradictions) ? parsed.contradictions : [],
        correctedWeights:
          parsed.correctedWeights && typeof parsed.correctedWeights === "object"
            ? parsed.correctedWeights
            : body.weights,
        overActivationCount: typeof parsed.overActivationCount === "number" ? parsed.overActivationCount : undefined,
        confidence: typeof parsed.confidence === "number" ? Math.max(0, Math.min(1, parsed.confidence)) : 0.5,
      };
    } catch {
      console.error("[validate-blendshapes] Failed to parse Mistral response as JSON");
      const result = localBlendshapeValidation(body.weights);
      return NextResponse.json({
        ...result,
        source: "local-rules-fallback",
        message: "Mistral returned invalid JSON — using local validation",
      });
    }

    return NextResponse.json({
      ...mistralResult,
      source: "mistral",
      tokenUsage: data.usage,
    });
  } catch (err) {
    console.error("[validate-blendshapes] Mistral API call failed:", err);
    const result = localBlendshapeValidation(body.weights);
    return NextResponse.json({
      ...result,
      source: "local-rules-fallback",
      message: "Mistral API unavailable — using local validation",
    });
  }
}
