/**
 * API Route: Mistral PBR Material Optimization
 *
 * POST /api/mistral/suggest-pbr
 *
 * Analyzes photo statistics (computed browser-side) and uses Mistral AI
 * to suggest optimal PBR material parameters for photorealistic skin
 * rendering via Three.js MeshPhysicalMaterial.
 *
 * This is an OPTIONAL enhancement. The avatar pipeline works without it;
 * default material values in AvatarViewport.tsx are used as fallback.
 *
 * Browser sends tiny JSON stats (no images cross the wire for this call).
 * All AI inference happens server-side via Mistral API.
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface PhotoStats {
  meanBrightness: number;
  specularPeaks: number[];
  shadowRatio: number;
  skinColorRGB: [number, number, number];
  textureVariance: number;
}

interface SuggestPBRRequest {
  photoStats: PhotoStats;
  captureMode: "quick" | "standard" | "ultra";
}

interface PBRSuggestion {
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheenStrength: number;
  sheenColor: string;
  sssTransmission: number;
  sssThickness: number;
  sssColor: string;
  normalIntensity: number;
  envMapIntensity: number;
  confidence: number;
  reasoning: string;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MISTRAL_API_URL = "https://api.mistral.ai/v1/chat/completions";
const MISTRAL_MODEL = process.env.MISTRAL_MODEL ?? "mistral-large-latest";

// Default PBR values (matches AvatarViewport.tsx defaults) used as fallback
const DEFAULT_PBR: PBRSuggestion = {
  roughness: 0.65,
  clearcoat: 0.15,
  clearcoatRoughness: 0.3,
  sheenStrength: 0.3,
  sheenColor: "#ffccaa",
  sssTransmission: 0.1,
  sssThickness: 0.5,
  sssColor: "#ff9977",
  normalIntensity: 1.0,
  envMapIntensity: 1.2,
  confidence: 0.0,
  reasoning: "Using default PBR values (Mistral API unavailable).",
};

// ---------------------------------------------------------------------------
// Prompt
// ---------------------------------------------------------------------------

const SYSTEM_PROMPT = `You are a digital human rendering expert specializing in photorealistic skin materials for real-time 3D rendering (Three.js MeshPhysicalMaterial).

Given statistical measurements from a photograph of a real human face, you suggest optimal PBR material parameters to reproduce that person's skin appearance as closely as possible.

Consider these relationships:
- High specular peaks -> oily skin -> lower roughness (0.4-0.55), higher clearcoat (0.2-0.4)
- Low specular peaks -> dry/matte skin -> higher roughness (0.65-0.8), lower clearcoat (0.05-0.1)
- Low texture variance -> smooth skin -> lower normal map intensity (0.5-0.8)
- High texture variance -> textured/porous skin -> higher normal map intensity (1.0-1.5)
- Dark skin tones (low RGB) -> higher SSS thickness (0.6-0.9), warmer/deeper attenuation color
- Light skin tones (high RGB) -> lower SSS thickness (0.3-0.5), cooler attenuation color
- High shadow ratio -> dramatic lighting in capture -> higher env map intensity (1.3-1.6)
- Low shadow ratio -> flat lighting -> moderate env map intensity (0.8-1.1)
- Mean brightness affects overall exposure compensation

Return ONLY valid JSON with this exact schema (no markdown, no explanation outside the JSON):
{
  "roughness": <number 0.3-0.9>,
  "clearcoat": <number 0.0-0.5>,
  "clearcoatRoughness": <number 0.1-0.5>,
  "sheenStrength": <number 0.1-0.6>,
  "sheenColor": "<hex color string>",
  "sssTransmission": <number 0.05-0.2>,
  "sssThickness": <number 0.2-1.0>,
  "sssColor": "<hex color string>",
  "normalIntensity": <number 0.3-2.0>,
  "envMapIntensity": <number 0.5-2.0>,
  "confidence": <number 0.0-1.0>,
  "reasoning": "<1-2 sentence explanation>"
}`;

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function validatePhotoStats(stats: unknown): stats is PhotoStats {
  if (!stats || typeof stats !== "object") return false;
  const s = stats as Record<string, unknown>;
  if (typeof s.meanBrightness !== "number" || s.meanBrightness < 0 || s.meanBrightness > 1) return false;
  if (!Array.isArray(s.specularPeaks) || s.specularPeaks.length === 0) return false;
  if (typeof s.shadowRatio !== "number" || s.shadowRatio < 0 || s.shadowRatio > 1) return false;
  if (!Array.isArray(s.skinColorRGB) || s.skinColorRGB.length !== 3) return false;
  if (typeof s.textureVariance !== "number" || s.textureVariance < 0) return false;
  return true;
}

function validatePBRResponse(data: unknown): data is PBRSuggestion {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  const numFields = [
    "roughness", "clearcoat", "clearcoatRoughness", "sheenStrength",
    "sssTransmission", "sssThickness", "normalIntensity", "envMapIntensity", "confidence",
  ];
  for (const field of numFields) {
    if (typeof d[field] !== "number" || !isFinite(d[field] as number)) return false;
  }
  const strFields = ["sheenColor", "sssColor", "reasoning"];
  for (const field of strFields) {
    if (typeof d[field] !== "string") return false;
  }
  return true;
}

function clampPBR(pbr: PBRSuggestion): PBRSuggestion {
  return {
    roughness: Math.max(0.3, Math.min(0.9, pbr.roughness)),
    clearcoat: Math.max(0.0, Math.min(0.5, pbr.clearcoat)),
    clearcoatRoughness: Math.max(0.1, Math.min(0.5, pbr.clearcoatRoughness)),
    sheenStrength: Math.max(0.1, Math.min(0.6, pbr.sheenStrength)),
    sheenColor: pbr.sheenColor,
    sssTransmission: Math.max(0.05, Math.min(0.2, pbr.sssTransmission)),
    sssThickness: Math.max(0.2, Math.min(1.0, pbr.sssThickness)),
    sssColor: pbr.sssColor,
    normalIntensity: Math.max(0.3, Math.min(2.0, pbr.normalIntensity)),
    envMapIntensity: Math.max(0.5, Math.min(2.0, pbr.envMapIntensity)),
    confidence: Math.max(0.0, Math.min(1.0, pbr.confidence)),
    reasoning: pbr.reasoning,
  };
}

// ---------------------------------------------------------------------------
// Route Handler
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest) {
  // Auth check
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Parse and validate input
  let body: SuggestPBRRequest;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!validatePhotoStats(body.photoStats)) {
    return NextResponse.json(
      { error: "Invalid photoStats. Required: meanBrightness (0-1), specularPeaks (number[]), shadowRatio (0-1), skinColorRGB ([r,g,b]), textureVariance (number >= 0)" },
      { status: 400 },
    );
  }

  const validModes = ["quick", "standard", "ultra"];
  if (!validModes.includes(body.captureMode)) {
    return NextResponse.json(
      { error: `Invalid captureMode. Must be one of: ${validModes.join(", ")}` },
      { status: 400 },
    );
  }

  // Check Mistral API key — graceful fallback if unavailable
  const apiKey = process.env.MISTRAL_API_KEY;
  if (!apiKey) {
    console.warn("[suggest-pbr] MISTRAL_API_KEY not configured — returning defaults");
    return NextResponse.json({
      ...DEFAULT_PBR,
      confidence: 0.0,
      reasoning: "Mistral API key not configured. Using default PBR values.",
      fallback: true,
    });
  }

  // Build user prompt with photo stats
  const userPrompt = `Analyze these photo statistics and suggest optimal PBR material parameters:

Photo Statistics:
- Mean brightness: ${body.photoStats.meanBrightness.toFixed(3)}
- Top specular peak values: [${body.photoStats.specularPeaks.map((v) => v.toFixed(3)).join(", ")}]
- Shadow/highlight ratio: ${body.photoStats.shadowRatio.toFixed(3)}
- Dominant skin color RGB: [${body.photoStats.skinColorRGB.join(", ")}]
- Texture variance (pore visibility): ${body.photoStats.textureVariance.toFixed(4)}

Capture mode: ${body.captureMode}
${body.captureMode === "quick" ? "(Quick capture — single photo, prioritize safe defaults)" : ""}
${body.captureMode === "ultra" ? "(Ultra capture — 360 multi-photo, can use aggressive parameters)" : ""}

Return the PBR parameter JSON.`;

  try {
    const response = await fetch(MISTRAL_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MISTRAL_MODEL,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.2,
        max_tokens: 500,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error(`[suggest-pbr] Mistral API error ${response.status}: ${errText}`);
      return NextResponse.json({ ...DEFAULT_PBR, fallback: true });
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      console.warn("[suggest-pbr] Empty Mistral response — returning defaults");
      return NextResponse.json({ ...DEFAULT_PBR, fallback: true });
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      console.warn("[suggest-pbr] Failed to parse Mistral JSON — returning defaults");
      return NextResponse.json({ ...DEFAULT_PBR, fallback: true });
    }

    if (!validatePBRResponse(parsed)) {
      console.warn("[suggest-pbr] Mistral response failed schema validation — returning defaults");
      return NextResponse.json({ ...DEFAULT_PBR, fallback: true });
    }

    // Clamp all values to safe ranges
    const clamped = clampPBR(parsed);

    return NextResponse.json({ ...clamped, fallback: false });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      console.warn("[suggest-pbr] Mistral API timed out — returning defaults");
      return NextResponse.json({ ...DEFAULT_PBR, fallback: true });
    }
    console.error("[suggest-pbr] Unexpected error:", error);
    return NextResponse.json({ ...DEFAULT_PBR, fallback: true });
  }
}
