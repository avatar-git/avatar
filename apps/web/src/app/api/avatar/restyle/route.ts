/**
 * API Route: ReStyle Proxy — MANDATORY Photo Preprocessing
 *
 * POST /api/avatar/restyle — Proxy selfie to HuggingFace Space for ReStyle GAN inversion
 *
 * ReStyle (MIT license) runs server-side because the StyleGAN2 model is ~1GB.
 * The HuggingFace Space runs on free ZeroGPU.
 *
 * Flow:
 *   1. Client uploads selfie as FormData
 *   2. This route proxies to HF Space endpoint
 *   3. HF Space runs: align face → ReStyle 5 iterations → return cleaned face + W+ latent
 *   4. Route returns cleaned face + latent to client
 *   5. Client uses cleaned face for DECA/SMIRK encoding (much better params)
 *
 * The W+ latent (18×512 = 9216 dims) is also stored for:
 *   - DreamID identity verification (compare ReStyle latent identity layers)
 *   - Future face editing (expression/age/pose manipulation via latent interpolation)
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const RESTYLE_ENDPOINT = process.env.RESTYLE_ENDPOINT_URL;

export async function POST(request: NextRequest) {
  // Auth check
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!RESTYLE_ENDPOINT) {
    return NextResponse.json(
      { error: "ReStyle endpoint not configured. Set RESTYLE_ENDPOINT_URL in .env.local" },
      { status: 503 }
    );
  }

  try {
    // Forward the FormData directly to HuggingFace Space
    const formData = await request.formData();
    const imageFile = formData.get("image");

    if (!imageFile || !(imageFile instanceof Blob)) {
      return NextResponse.json({ error: "Missing image file" }, { status: 400 });
    }

    // Validate file size (max 10MB)
    if (imageFile.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "Image too large (max 10MB)" }, { status: 413 });
    }

    // Proxy to HuggingFace Space
    const hfFormData = new FormData();
    hfFormData.append("image", imageFile);
    hfFormData.append("num_steps", "5"); // ReStyle iterative refinement steps
    hfFormData.append("return_latents", "true");

    const hfResponse = await fetch(RESTYLE_ENDPOINT, {
      method: "POST",
      body: hfFormData,
      signal: AbortSignal.timeout(60000), // 60s timeout for ZeroGPU queue
    });

    if (!hfResponse.ok) {
      const errorText = await hfResponse.text();
      console.error("ReStyle HF Space error:", hfResponse.status, errorText);
      return NextResponse.json(
        { error: `ReStyle processing failed: ${hfResponse.status}` },
        { status: 502 }
      );
    }

    const result = await hfResponse.json();

    return NextResponse.json({
      image: result.image,       // Base64 cleaned face (256×256 RGB)
      latent: result.latent,     // Float32[9216] W+ latent code
      steps: result.steps,       // Optional: intermediate step images
      processingTime: result.processing_time,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return NextResponse.json(
        { error: "ReStyle processing timed out. The GPU queue may be full. Try again in a moment." },
        { status: 504 }
      );
    }
    console.error("ReStyle proxy error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
