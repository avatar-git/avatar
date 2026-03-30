/**
 * Text → Image Generation — Path B (Visual)
 *
 * Uses Mistral AI to craft a structured face description prompt, then sends it
 * to an image generation API (HuggingFace Inference / Stable Diffusion / DALL-E)
 * to produce 4 candidate face images for user approval.
 *
 * Pipeline: Text → Mistral prompt → Image gen → 4 candidates → User picks → Photo pipeline
 */

export interface GeneratedCandidate {
  /** Candidate index (0-3) */
  index: number;
  /** Generated face image as JPEG buffer */
  jpegBuffer: Buffer;
  /** The prompt used to generate this image */
  prompt: string;
  /** Presigned R2 URL for client preview */
  previewUrl?: string;
}

export interface TextToImageResult {
  /** 4 generated candidate images */
  candidates: GeneratedCandidate[];
  /** The structured prompt crafted by Mistral */
  structuredPrompt: string;
  /** Generation metadata */
  metadata: {
    model: string;
    generationTimeMs: number;
  };
}

/**
 * Use Mistral to convert a casual face description into a structured image gen prompt.
 */
async function craftImagePrompt(
  description: string,
  style: string,
  mistralApiKey: string
): Promise<string> {
  const systemPrompt = `You are a prompt engineer for face image generation. Given a casual description of a person, create a detailed, structured prompt optimized for generating photorealistic face portraits.

Requirements:
- Output a single detailed prompt string (no JSON, just the prompt text)
- Include: age, gender, ethnicity, skin tone, face shape, eye color, hair style/color
- Include: lighting (soft studio), expression (neutral), camera angle (frontal, slight 3/4)
- Include quality tags: "photorealistic, high resolution, 8k, studio portrait, even lighting, sharp focus"
- Do NOT include: fantasy elements, unrealistic features, body below shoulders
- Keep under 200 words`;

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
        { role: "user", content: `Create an image generation prompt for: "${description}". Style: ${style}` },
      ],
      temperature: 0.7,
    }),
  });

  if (!response.ok) throw new Error(`Mistral error: ${response.status}`);
  const data: any = await response.json();
  return data.choices?.[0]?.message?.content?.trim() ?? description;
}

/**
 * Generate 4 candidate face images from a text description.
 *
 * @param description - User's text description
 * @param style - Style modifier (realistic, stylized, etc.)
 * @param config - API keys and model config
 * @returns 4 candidate images for user approval
 */
export async function generateFaceCandidates(
  description: string,
  style: string = "realistic",
  config: {
    mistralApiKey: string;
    hfToken: string;
    /** HF model ID for image generation (default: stabilityai/stable-diffusion-xl-base-1.0) */
    imageModel?: string;
  }
): Promise<TextToImageResult> {
  const startTime = Date.now();

  // Step 1: Craft structured prompt via Mistral
  const structuredPrompt = await craftImagePrompt(description, style, config.mistralApiKey);
  console.log(`  [TEXT→IMAGE] Prompt crafted: "${structuredPrompt.slice(0, 100)}..."`);

  // Step 2: Generate 4 variations via HuggingFace Inference API
  const model = config.imageModel ?? "stabilityai/stable-diffusion-xl-base-1.0";
  const hfUrl = `https://api-inference.huggingface.co/models/${model}`;

  // Generate 4 candidates with slight prompt variations
  const variations = [
    structuredPrompt,
    `${structuredPrompt}, frontal view`,
    `${structuredPrompt}, slight left 3/4 angle`,
    `${structuredPrompt}, slight right 3/4 angle`,
  ];

  const candidates: GeneratedCandidate[] = [];

  // Generate in parallel (4 concurrent requests)
  const results = await Promise.allSettled(
    variations.map(async (prompt, idx) => {
      const response = await fetch(hfUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.hfToken}`,
        },
        body: JSON.stringify({
          inputs: prompt,
          parameters: {
            num_inference_steps: 30,
            guidance_scale: 7.5,
            width: 1024,
            height: 1024,
            seed: 42 + idx, // Slight variation per candidate
          },
        }),
      });

      if (!response.ok) {
        const err = await response.text();
        throw new Error(`HF Inference error (${response.status}): ${err.slice(0, 200)}`);
      }

      const imageBuffer = Buffer.from(await response.arrayBuffer());
      return { index: idx, jpegBuffer: imageBuffer, prompt };
    })
  );

  for (const result of results) {
    if (result.status === "fulfilled") {
      candidates.push(result.value);
    } else {
      console.warn(`  [TEXT→IMAGE] Candidate generation failed: ${result.reason}`);
    }
  }

  if (candidates.length === 0) {
    throw new Error("All 4 image generation attempts failed. Check HF_TOKEN and model availability.");
  }

  const generationTimeMs = Date.now() - startTime;
  console.log(
    `  [TEXT→IMAGE] Generated ${candidates.length}/4 candidates in ${generationTimeMs}ms using ${model}`
  );

  return {
    candidates,
    structuredPrompt,
    metadata: { model, generationTimeMs },
  };
}
