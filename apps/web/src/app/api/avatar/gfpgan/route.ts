/**
 * API Route: GFPGAN Face Restoration Proxy
 *
 * POST /api/avatar/gfpgan — Proxy face image to HuggingFace Space for GFPGAN restoration
 *
 * GFPGAN (322MB) runs server-side on the HF Space. This route accepts a base64 face image,
 * forwards it to the Space, and returns the restored face image.
 *
 * Used by the texture pipeline to enhance face quality AFTER initial texture projection.
 * Non-blocking in the pipeline — if this fails, the raw projected texture is used.
 */

import { NextRequest, NextResponse } from "next/server";

const GFPGAN_ENDPOINT =
  process.env.GFPGAN_ENDPOINT_URL ||
  process.env.RESTYLE_ENDPOINT_URL ||
  process.env.HF_RESTYLE_SPACE_URL;

const TIMEOUT_MS = 30_000;
const MAX_RETRIES = 1;
const RETRY_DELAY_MS = 2_000;

export async function POST(request: NextRequest) {
  if (!GFPGAN_ENDPOINT) {
    return NextResponse.json(
      { error: "GFPGAN endpoint not configured. Set GFPGAN_ENDPOINT_URL in .env.local" },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const { image, model } = body as { image?: string; model?: string };

    if (!image || typeof image !== "string") {
      return NextResponse.json({ error: "Missing base64 image" }, { status: 400 });
    }

    // Validate base64 size (~10MB decoded max)
    if (image.length > 14_000_000) {
      return NextResponse.json({ error: "Image too large (max ~10MB)" }, { status: 413 });
    }

    const modelName = model === "esrgan" ? "esrgan" : "gfpgan";

    // Call HF Space with retry logic
    let lastError = "";
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

      try {
        const response = await fetch(GFPGAN_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            data: [image, modelName],
          }),
          signal: controller.signal,
        });

        clearTimeout(timeout);

        if (response.status === 503 && attempt < MAX_RETRIES) {
          lastError = "HF Space queue full";
          await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
          continue;
        }

        if (!response.ok) {
          const text = await response.text();
          return NextResponse.json(
            { error: `GFPGAN processing failed: ${response.status} — ${text.slice(0, 200)}` },
            { status: 502 }
          );
        }

        const data = await response.json();
        // Gradio wraps response in { data: [...] }
        const result = (data?.data as unknown[])?.[0] ?? data;
        const parsed = typeof result === "string" ? JSON.parse(result) : result;

        return NextResponse.json({
          image: (parsed as Record<string, unknown>).image ?? null,
          processing_time: (parsed as Record<string, unknown>).processing_time ?? null,
        });
      } catch (err: unknown) {
        clearTimeout(timeout);
        const error = err instanceof Error ? err : new Error(String(err));
        if (error.name === "AbortError") {
          lastError = `Timeout after ${TIMEOUT_MS}ms`;
          if (attempt < MAX_RETRIES) continue;
        } else {
          lastError = error.message?.slice(0, 200) ?? "Unknown error";
          if (attempt < MAX_RETRIES) {
            await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
            continue;
          }
        }
      }
    }

    return NextResponse.json(
      { error: `GFPGAN failed after retries: ${lastError}` },
      { status: 502 }
    );
  } catch (error) {
    console.error("[GFPGAN] Route error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
