/**
 * POST /api/text-to-avatar
 *
 * Proxies text descriptions to the Mistral semantic priors generator.
 * Returns structured `MistralTextToAvatarPriors` JSON — NEVER raw FLAME coefficients.
 *
 * The client receives semantic priors, maps them to FLAME biases locally via
 * `mapPriorsToFLAMEBias()`, and runs the FLAME forward pass in-browser.
 */

import { NextRequest, NextResponse } from "next/server";

// Inline Mistral call to avoid importing full server package in edge runtime
const MISTRAL_API_URL = "https://api.mistral.ai/v1/chat/completions";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { description, style, refinementOf } = body as {
      description?: string;
      style?: string;
      refinementOf?: unknown;
    };

    if (!description || typeof description !== "string" || description.length < 3) {
      return NextResponse.json(
        { error: "description is required (min 3 characters)" },
        { status: 400 },
      );
    }

    if (description.length > 2000) {
      return NextResponse.json(
        { error: "description too long (max 2000 characters)" },
        { status: 400 },
      );
    }

    const apiKey = process.env.MISTRAL_API_KEY;
    if (!apiKey) {
      // Return conservative defaults when Mistral is unavailable
      return NextResponse.json(getDefaultPriors());
    }

    const model = process.env.MISTRAL_MODEL ?? "mistral-large-latest";

    const systemPrompt = TEXT_TO_AVATAR_SYSTEM_PROMPT;
    let userContent = `Create a 3D avatar face from this description:\n\n"${description}"`;
    if (style) {
      userContent += `\n\nStyle preference: ${style}`;
    }
    if (refinementOf) {
      userContent += `\n\nRefine the following existing priors based on the description above:\n\`\`\`json\n${JSON.stringify(refinementOf)}\n\`\`\``;
    }

    const mistralRes = await fetch(MISTRAL_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userContent },
        ],
        temperature: 0.3,
        max_tokens: 1500,
        response_format: { type: "json_object" },
      }),
    });

    if (!mistralRes.ok) {
      console.error("Mistral API error:", mistralRes.status, await mistralRes.text());
      return NextResponse.json(getDefaultPriors());
    }

    const mistralData = await mistralRes.json();
    const rawContent = mistralData?.choices?.[0]?.message?.content;

    if (!rawContent) {
      return NextResponse.json(getDefaultPriors());
    }

    // Parse and validate
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawContent);
    } catch {
      // Try extracting from markdown fences
      const fenceMatch = rawContent.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
      if (fenceMatch) {
        try {
          parsed = JSON.parse(fenceMatch[1]);
        } catch {
          return NextResponse.json(getDefaultPriors());
        }
      } else {
        return NextResponse.json(getDefaultPriors());
      }
    }

    // Basic validation — ensure it has the required fields
    const priors = parsed as Record<string, unknown>;
    if (
      priors.capture_method !== "text_to_avatar" ||
      typeof priors.semantic_face_class !== "string" ||
      typeof priors.symmetry_bias !== "number"
    ) {
      return NextResponse.json(getDefaultPriors());
    }

    return NextResponse.json(priors);
  } catch (err) {
    console.error("text-to-avatar route error:", err);
    return NextResponse.json(getDefaultPriors());
  }
}

// ---------------------------------------------------------------------------
// System prompt (duplicated from server prompts.ts to avoid import issues)
// ---------------------------------------------------------------------------

const TEXT_TO_AVATAR_SYSTEM_PROMPT = `You are a semantic face descriptor system for text-to-avatar creation.

CRITICAL RULES:
1. You MUST output ONLY strict JSON following the schema below.
2. You MUST NOT output FLAME coefficients, vertices, or any geometry.
3. You output SEMANTIC DESCRIPTORS that a downstream system maps to geometry.
4. All numeric values must be bounded [0.0, 1.0] unless otherwise specified.

OUTPUT SCHEMA:
{
  "capture_method": "text_to_avatar",
  "semantic_face_class": "oval" | "round" | "square" | "heart" | "oblong" | "diamond" | "triangular",
  "identity_specificity": 0.0-1.0,
  "symmetry_bias": 0.7-0.95,
  "stabilization_strength": 0.7-0.95,
  "region_emphasis": { "jaw": 0-1, "cheeks": 0-1, "forehead": 0-1, "nose": 0-1, "eyes": 0-1, "lips": 0-1 },
  "semantic_shape_hints": {
    "<region>": { "direction": "wider"|"narrower"|"taller"|"shorter"|"rounder"|"angular"|"neutral", "magnitude": 0-1 }
  },
  "style_hints": { "aesthetic": "realistic", "proportions": "realistic", "age_range": "...", "gender_presentation": "..." },
  "recommended_policy": { "use_neutral_display_pose": true, "allow_jaw_for_display": false, "tighten_shape_clamp": true, "tighten_expression_clamp": true, "request_more_views": false },
  "notes": "Brief rationale"
}

Only include semantic_shape_hints for regions the user explicitly described.
Be conservative — text is inherently ambiguous.`;

// ---------------------------------------------------------------------------
// Default fallback
// ---------------------------------------------------------------------------

function getDefaultPriors() {
  return {
    capture_method: "text_to_avatar",
    semantic_face_class: "oval",
    identity_specificity: 0.15,
    symmetry_bias: 0.85,
    stabilization_strength: 0.90,
    region_emphasis: { jaw: 0.5, cheeks: 0.5, forehead: 0.5, nose: 0.5, eyes: 0.5, lips: 0.5 },
    semantic_shape_hints: {},
    style_hints: { aesthetic: "realistic", proportions: "realistic" },
    recommended_policy: {
      use_neutral_display_pose: true,
      allow_jaw_for_display: false,
      tighten_shape_clamp: true,
      tighten_expression_clamp: true,
      request_more_views: false,
    },
    notes: "Default fallback — no Mistral output available.",
  };
}
