/**
 * API Route: Mistral Skin Feature Detection
 *
 * POST /api/mistral/detect-features
 *
 * Analyzes facial texture region statistics (computed browser-side) and uses
 * Mistral AI to identify skin features (wrinkles, pores, scars, moles, etc.)
 * that should be represented in normal/displacement maps.
 *
 * This is an OPTIONAL enhancement. The avatar pipeline works without it;
 * a uniform normal map intensity is applied as fallback.
 *
 * Browser sends per-region texture stats (tiny JSON). All AI inference
 * happens server-side via Mistral API.
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface RegionDetail {
  avgColor: [number, number, number];
  variance: number;
}

interface TextureStats {
  coverage: number;
  regionDetails: {
    forehead: RegionDetail;
    cheeks: RegionDetail;
    nose: RegionDetail;
    chin: RegionDetail;
  };
  contrastMap: {
    highContrastRegions: [number, number, number, number][];
  };
}

interface DetectFeaturesRequest {
  textureStats: TextureStats;
  demographics: {
    ageEstimate?: number;
  };
}

type FeatureType = "wrinkle" | "pore_region" | "scar" | "mole" | "freckle_cluster" | "nasolabial_fold";
type FaceRegion = "forehead" | "cheek_left" | "cheek_right" | "nose" | "chin" | "periorbital";
type Frequency = "fine" | "medium" | "coarse";
type SkinType = "smooth" | "textured" | "weathered" | "youthful";

interface SkinFeature {
  type: FeatureType;
  region: FaceRegion;
  intensity: number;
  normalMapSuggestion: {
    bumpScale: number;
    frequency: Frequency;
  };
}

interface DetectFeaturesResponse {
  features: SkinFeature[];
  overallSkinAge: number;
  skinType: SkinType;
  normalMapGlobalIntensity: number;
  fallback: boolean;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const MISTRAL_API_URL = "https://api.mistral.ai/v1/chat/completions";
const MISTRAL_MODEL = process.env.MISTRAL_MODEL ?? "mistral-large-latest";

const VALID_FEATURE_TYPES: FeatureType[] = [
  "wrinkle", "pore_region", "scar", "mole", "freckle_cluster", "nasolabial_fold",
];
const VALID_REGIONS: FaceRegion[] = [
  "forehead", "cheek_left", "cheek_right", "nose", "chin", "periorbital",
];
const VALID_FREQUENCIES: Frequency[] = ["fine", "medium", "coarse"];
const VALID_SKIN_TYPES: SkinType[] = ["smooth", "textured", "weathered", "youthful"];

// Default response when Mistral is unavailable
const DEFAULT_RESPONSE: DetectFeaturesResponse = {
  features: [
    {
      type: "pore_region",
      region: "cheek_left",
      intensity: 0.5,
      normalMapSuggestion: { bumpScale: 0.2, frequency: "fine" },
    },
    {
      type: "pore_region",
      region: "cheek_right",
      intensity: 0.5,
      normalMapSuggestion: { bumpScale: 0.2, frequency: "fine" },
    },
    {
      type: "pore_region",
      region: "forehead",
      intensity: 0.4,
      normalMapSuggestion: { bumpScale: 0.15, frequency: "fine" },
    },
    {
      type: "pore_region",
      region: "nose",
      intensity: 0.6,
      normalMapSuggestion: { bumpScale: 0.25, frequency: "fine" },
    },
  ],
  overallSkinAge: 30,
  skinType: "textured",
  normalMapGlobalIntensity: 1.0,
  fallback: true,
};

// ---------------------------------------------------------------------------
// Prompt
// ---------------------------------------------------------------------------

const SYSTEM_PROMPT = `You are a dermatologist and digital human artist analyzing facial skin texture statistics to guide normal map generation for photorealistic 3D avatar rendering.

Based on color variance, contrast patterns, regional differences, and optional age estimates, identify likely skin features and suggest normal map parameters for each.

Feature detection guidelines:
- High variance in forehead -> wrinkles (especially age > 35) or acne texture
- High variance in cheeks -> visible pores, possible scarring, or freckles
- Very high variance in nose -> prominent pores, blackheads, or texture
- High contrast regions -> scars, moles, birthmarks, or deep wrinkles
- Low overall variance -> smooth, youthful skin
- Age > 40 -> nasolabial folds likely, periorbital wrinkles likely
- Age > 55 -> forehead wrinkles likely, chin texture, weathered skin

Normal map parameter guidelines:
- High-frequency fine detail (pores): bumpScale 0.1-0.3, frequency "fine"
- Medium-frequency detail (wrinkles, fine lines): bumpScale 0.3-0.6, frequency "medium"
- Coarse detail (scars, deep folds, nasolabial): bumpScale 0.5-1.0, frequency "coarse"

Skin type classification:
- "youthful": low variance across all regions, age < 25, few features
- "smooth": moderate uniformity, well-maintained skin
- "textured": visible pores, some features, typical adult skin
- "weathered": high variance, multiple wrinkle types, age > 50

Return ONLY valid JSON with this exact schema (no markdown, no explanation outside the JSON):
{
  "features": [
    {
      "type": "wrinkle" | "pore_region" | "scar" | "mole" | "freckle_cluster" | "nasolabial_fold",
      "region": "forehead" | "cheek_left" | "cheek_right" | "nose" | "chin" | "periorbital",
      "intensity": <number 0-1>,
      "normalMapSuggestion": {
        "bumpScale": <number 0.1-1.0>,
        "frequency": "fine" | "medium" | "coarse"
      }
    }
  ],
  "overallSkinAge": <number>,
  "skinType": "smooth" | "textured" | "weathered" | "youthful",
  "normalMapGlobalIntensity": <number 0.5-2.0>
}`;

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function validateRegionDetail(r: unknown): r is RegionDetail {
  if (!r || typeof r !== "object") return false;
  const rd = r as Record<string, unknown>;
  if (!Array.isArray(rd.avgColor) || rd.avgColor.length !== 3) return false;
  if (typeof rd.variance !== "number") return false;
  return true;
}

function validateTextureStats(stats: unknown): stats is TextureStats {
  if (!stats || typeof stats !== "object") return false;
  const s = stats as Record<string, unknown>;
  if (typeof s.coverage !== "number") return false;
  if (!s.regionDetails || typeof s.regionDetails !== "object") return false;
  const rd = s.regionDetails as Record<string, unknown>;
  for (const region of ["forehead", "cheeks", "nose", "chin"]) {
    if (!validateRegionDetail(rd[region])) return false;
  }
  if (!s.contrastMap || typeof s.contrastMap !== "object") return false;
  const cm = s.contrastMap as Record<string, unknown>;
  if (!Array.isArray(cm.highContrastRegions)) return false;
  return true;
}

function validateFeature(f: unknown): f is SkinFeature {
  if (!f || typeof f !== "object") return false;
  const feat = f as Record<string, unknown>;
  if (!VALID_FEATURE_TYPES.includes(feat.type as FeatureType)) return false;
  if (!VALID_REGIONS.includes(feat.region as FaceRegion)) return false;
  if (typeof feat.intensity !== "number") return false;
  if (!feat.normalMapSuggestion || typeof feat.normalMapSuggestion !== "object") return false;
  const nms = feat.normalMapSuggestion as Record<string, unknown>;
  if (typeof nms.bumpScale !== "number") return false;
  if (!VALID_FREQUENCIES.includes(nms.frequency as Frequency)) return false;
  return true;
}

function validateDetectResponse(data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  if (!Array.isArray(d.features)) return false;
  for (const f of d.features) {
    if (!validateFeature(f)) return false;
  }
  if (typeof d.overallSkinAge !== "number") return false;
  if (!VALID_SKIN_TYPES.includes(d.skinType as SkinType)) return false;
  if (typeof d.normalMapGlobalIntensity !== "number") return false;
  return true;
}

function clampFeature(f: SkinFeature): SkinFeature {
  return {
    type: f.type,
    region: f.region,
    intensity: Math.max(0, Math.min(1, f.intensity)),
    normalMapSuggestion: {
      bumpScale: Math.max(0.1, Math.min(1.0, f.normalMapSuggestion.bumpScale)),
      frequency: f.normalMapSuggestion.frequency,
    },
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
  let body: DetectFeaturesRequest;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!validateTextureStats(body.textureStats)) {
    return NextResponse.json(
      { error: "Invalid textureStats. Required: coverage (number), regionDetails ({forehead, cheeks, nose, chin} each with avgColor and variance), contrastMap ({highContrastRegions})" },
      { status: 400 },
    );
  }

  // Check Mistral API key — graceful fallback
  const apiKey = process.env.MISTRAL_API_KEY;
  if (!apiKey) {
    console.warn("[detect-features] MISTRAL_API_KEY not configured — returning defaults");
    return NextResponse.json(DEFAULT_RESPONSE);
  }

  // Build user prompt with texture stats
  const rd = body.textureStats.regionDetails;
  const userPrompt = `Analyze these facial texture statistics and identify skin features:

Texture Coverage: ${(body.textureStats.coverage * 100).toFixed(1)}%

Region Details:
- Forehead: avgColor=[${rd.forehead.avgColor.join(",")}], variance=${rd.forehead.variance.toFixed(4)}
- Cheeks: avgColor=[${rd.cheeks.avgColor.join(",")}], variance=${rd.cheeks.variance.toFixed(4)}
- Nose: avgColor=[${rd.nose.avgColor.join(",")}], variance=${rd.nose.variance.toFixed(4)}
- Chin: avgColor=[${rd.chin.avgColor.join(",")}], variance=${rd.chin.variance.toFixed(4)}

High-contrast regions: ${body.textureStats.contrastMap.highContrastRegions.length} detected
${body.textureStats.contrastMap.highContrastRegions.slice(0, 5).map(
  (r, i) => `  Region ${i + 1}: x=${r[0]}, y=${r[1]}, w=${r[2]}, h=${r[3]}`
).join("\n")}

${body.demographics.ageEstimate != null ? `Estimated age: ${body.demographics.ageEstimate}` : "Age: unknown"}

Return the skin feature analysis JSON.`;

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
        max_tokens: 1000,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error(`[detect-features] Mistral API error ${response.status}: ${errText}`);
      return NextResponse.json(DEFAULT_RESPONSE);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      console.warn("[detect-features] Empty Mistral response — returning defaults");
      return NextResponse.json(DEFAULT_RESPONSE);
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      console.warn("[detect-features] Failed to parse Mistral JSON — returning defaults");
      return NextResponse.json(DEFAULT_RESPONSE);
    }

    if (!validateDetectResponse(parsed)) {
      console.warn("[detect-features] Mistral response failed schema validation — returning defaults");
      return NextResponse.json(DEFAULT_RESPONSE);
    }

    const result = parsed as {
      features: SkinFeature[];
      overallSkinAge: number;
      skinType: SkinType;
      normalMapGlobalIntensity: number;
    };

    const clamped: DetectFeaturesResponse = {
      features: result.features.map(clampFeature),
      overallSkinAge: Math.max(1, Math.min(120, result.overallSkinAge)),
      skinType: result.skinType,
      normalMapGlobalIntensity: Math.max(0.5, Math.min(2.0, result.normalMapGlobalIntensity)),
      fallback: false,
    };

    return NextResponse.json(clamped);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      console.warn("[detect-features] Mistral API timed out — returning defaults");
      return NextResponse.json(DEFAULT_RESPONSE);
    }
    console.error("[detect-features] Unexpected error:", error);
    return NextResponse.json(DEFAULT_RESPONSE);
  }
}
