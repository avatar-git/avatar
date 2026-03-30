/**
 * API Route: HuggingFace Spaces Fallback
 *
 * POST /api/avatar/fallback — Proxy ML inference to HF Spaces for weak client GPUs
 *
 * When the client device can't run ONNX models via WebGPU (old GPU, no WebGPU,
 * mobile with limited memory), we fall back to server-side inference via
 * HuggingFace Spaces free ZeroGPU.
 *
 * Supported models:
 *   - deca_coarse: Face → FLAME params (236-dim)
 *   - face_seg: Face → 19-class segmentation
 *   - smirk: Face → emotional FLAME params (361-dim)
 *   - gfpgan: Degraded face → restored face
 *
 * This is QUEUE-BASED: 30-60s wait time on free ZeroGPU.
 * Used only as fallback — client-side WebGPU is always preferred.
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const HF_ENDPOINT = process.env.HF_FALLBACK_ENDPOINT_URL;
const GFPGAN_ENDPOINT = process.env.GFPGAN_ENDPOINT_URL;

export async function POST(request: NextRequest) {
  // Auth check
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!HF_ENDPOINT) {
    return NextResponse.json(
      { error: "HF fallback endpoint not configured" },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const model = formData.get("model") as string;
    const imageFile = formData.get("image");

    if (!model || !imageFile || !(imageFile instanceof Blob)) {
      return NextResponse.json(
        { error: "Missing model name or image" },
        { status: 400 }
      );
    }

    const validModels = ["deca_coarse", "face_seg", "smirk", "gfpgan"];
    if (!validModels.includes(model)) {
      return NextResponse.json(
        { error: `Invalid model. Must be one of: ${validModels.join(", ")}` },
        { status: 400 }
      );
    }

    // Route to appropriate HF Space
    const endpoint = model === "gfpgan" ? GFPGAN_ENDPOINT : HF_ENDPOINT;
    if (!endpoint) {
      return NextResponse.json(
        { error: `Endpoint for ${model} not configured` },
        { status: 503 }
      );
    }

    const hfFormData = new FormData();
    hfFormData.append("model", model);
    hfFormData.append("image", imageFile);

    const response = await fetch(endpoint, {
      method: "POST",
      body: hfFormData,
      signal: AbortSignal.timeout(90000), // 90s for queue wait
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: `HF Space returned ${response.status}` },
        { status: 502 }
      );
    }

    const result = await response.json();
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return NextResponse.json(
        { error: "Inference timed out — GPU queue is full" },
        { status: 504 }
      );
    }
    console.error("HF fallback error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
