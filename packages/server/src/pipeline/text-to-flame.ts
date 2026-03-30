/**
 * Text → FLAME Parameters — Path A (Instant)
 *
 * Uses Mistral AI describe_to_flame_params tool to convert a text description
 * into FLAME parametric model coefficients for direct mesh generation.
 *
 * Pipeline: Text → Mistral → FLAME shape(100) + expression(50) + texture hints → FLAME forward → mesh
 */

export interface TextToFlameResult {
  /** FLAME shape PCA coefficients (100-dim identity) */
  shapeParams: Float32Array;
  /** FLAME expression PCA coefficients (50-dim) */
  expressionParams: Float32Array;
  /** Pose parameters (6-dim: global_rot(3) + jaw(3)) */
  poseParams: Float32Array;
  /** Texture hints from Mistral (skin tone, hair color, eye color) */
  textureHints: {
    skinTone: string;
    hairColor: string;
    eyeColor: string;
    age: number;
    gender: string;
  };
  /** Mistral's confidence in the generation (0-1) */
  confidence: number;
  /** Mistral's reasoning for the parameter choices */
  reasoning: string;
}

/**
 * Convert a text description into FLAME parameters via Mistral AI.
 *
 * Uses the `describe_to_flame_params` Mistral tool which maps natural language
 * face descriptions to the 236-dim FLAME parameter space.
 *
 * @param description - Natural language face description
 * @param style - Optional style modifier (realistic, cartoon, stylized)
 * @param mistralApiKey - Mistral API key from env
 * @returns FLAME parameters for mesh generation
 */
export async function textToFlameParams(
  description: string,
  style: string = "realistic",
  mistralApiKey: string
): Promise<TextToFlameResult> {
  if (!mistralApiKey) {
    throw new Error("MISTRAL_API_KEY not configured — text-to-avatar requires Mistral AI");
  }

  const systemPrompt = `You are a FLAME parametric face model expert. Given a text description of a face, output FLAME parameters.

FLAME parameter space:
- shape: 100 PCA coefficients controlling identity geometry (face width, jaw angle, nose bridge, etc.)
  - Typical range: [-3, 3] (standard deviations from mean face)
  - dim 0-9: most impactful (overall face shape, width, height)
  - dim 10-30: mid-level features (nose, jaw, cheekbones)
  - dim 30-99: fine details (orbital rim, philtrum)
- expression: 50 PCA coefficients for facial expression
  - dim 0-10: mouth (smile, frown, open)
  - dim 10-20: eyes (blink, squint, widen)
  - dim 20-50: secondary (brow, cheek, nose wrinkle)
- pose: 6 values [global_rot_x, global_rot_y, global_rot_z, jaw_rot_x, jaw_rot_y, jaw_rot_z]
  - Neutral: all zeros

For neutral identity, set expression to zeros and pose to zeros.
Focus shape parameters on the described identity features.

Respond with JSON:
{
  "shape": [100 floats],
  "expression": [50 floats],
  "pose": [6 floats],
  "texture_hints": { "skinTone": "...", "hairColor": "...", "eyeColor": "...", "age": N, "gender": "..." },
  "confidence": 0.0-1.0,
  "reasoning": "..."
}`;

  const response = await fetch("https://api.mistral.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${mistralApiKey}`,
    },
    body: JSON.stringify({
      model: "mistral-large-latest",
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: `Generate FLAME parameters for: "${description}". Style: ${style}. Return only valid JSON.`,
        },
      ],
      temperature: 0.3, // Low temperature for more deterministic params
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Mistral API error (${response.status}): ${err.slice(0, 200)}`);
  }

  const data: any = await response.json();
  const content = data.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("Mistral returned empty response");
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error(`Mistral returned invalid JSON: ${content.slice(0, 200)}`);
  }

  // Validate and extract parameters
  const shape = parsed.shape as number[];
  const expression = parsed.expression as number[];
  const pose = parsed.pose as number[];
  const textureHints = parsed.texture_hints as Record<string, unknown>;

  if (!shape || shape.length !== 100) {
    throw new Error(`Invalid shape params: expected 100-dim, got ${shape?.length ?? 0}`);
  }
  if (!expression || expression.length !== 50) {
    throw new Error(`Invalid expression params: expected 50-dim, got ${expression?.length ?? 0}`);
  }
  if (!pose || pose.length !== 6) {
    throw new Error(`Invalid pose params: expected 6-dim, got ${pose?.length ?? 0}`);
  }

  return {
    shapeParams: new Float32Array(shape),
    expressionParams: new Float32Array(expression),
    poseParams: new Float32Array(pose),
    textureHints: {
      skinTone: String(textureHints?.skinTone ?? "medium"),
      hairColor: String(textureHints?.hairColor ?? "brown"),
      eyeColor: String(textureHints?.eyeColor ?? "brown"),
      age: Number(textureHints?.age ?? 30),
      gender: String(textureHints?.gender ?? "neutral"),
    },
    confidence: Number(parsed.confidence ?? 0.5),
    reasoning: String(parsed.reasoning ?? ""),
  };
}
