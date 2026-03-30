/**
 * HuggingFace Space Client — Server-side integration with Morphaze HF Spaces.
 *
 * Reads env vars: HF_RESTYLE_SPACE_URL, HF_FALLBACK_SPACE_URL, GFPGAN_ENDPOINT_URL
 * Provides retry logic, timeout, circuit breaker pattern for Space API calls.
 *
 * Used by the server preprocessing pipeline to call Space-hosted models
 * when server-side ONNX is not available (e.g., ReStyle requires PyTorch).
 */

const TIMEOUT_MS = 30_000; // 30s per request
const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 2_000;

export interface SpaceResponse {
  image?: string;      // base64 PNG
  latent?: number[];   // W+ latent (9216 floats for ReStyle)
  processing_time?: number;
  error?: string;
  version?: string;
}

/**
 * Call a HuggingFace Space API endpoint with retry + timeout.
 */
async function callSpaceWithRetry(
  url: string,
  imageBase64: string,
  modelName: string,
  retries: number = MAX_RETRIES
): Promise<SpaceResponse> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data: [imageBase64, modelName],
        }),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (response.status === 503) {
        // Queue full — retry after delay
        console.warn(`[HF-SPACE] 503 Queue full (attempt ${attempt + 1}/${retries + 1})`);
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, RETRY_DELAY_MS * (attempt + 1)));
          continue;
        }
        return { error: "HF Space queue full after retries" };
      }

      if (!response.ok) {
        const text = await response.text();
        return { error: `HF Space error ${response.status}: ${text.slice(0, 200)}` };
      }

      const data = await response.json() as Record<string, unknown>;
      // Gradio wraps response in { data: [...] }
      const result = (data?.data as unknown[])?.[0] ?? data;
      if (typeof result === "string") {
        return JSON.parse(result) as SpaceResponse;
      }
      return result as SpaceResponse;
    } catch (err: any) {
      clearTimeout(timeout);
      if (err.name === "AbortError") {
        console.warn(`[HF-SPACE] Timeout ${TIMEOUT_MS}ms (attempt ${attempt + 1})`);
        if (attempt < retries) continue;
        return { error: `HF Space timeout after ${TIMEOUT_MS}ms` };
      }
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
        continue;
      }
      return { error: `HF Space unreachable: ${err.message?.slice(0, 200)}` };
    }
  }
  return { error: "HF Space failed after all retries" };
}

/**
 * Run ReStyle GAN inversion via the HF Space.
 * Falls back to fallback URL if primary fails.
 *
 * @param imageBase64 - Base64-encoded face image
 * @returns SpaceResponse with image + latent code
 */
export async function restyleViaSpace(imageBase64: string): Promise<SpaceResponse> {
  const primaryUrl = process.env.RESTYLE_ENDPOINT_URL || process.env.HF_RESTYLE_SPACE_URL;
  const fallbackUrl = process.env.HF_FALLBACK_ENDPOINT_URL || process.env.HF_FALLBACK_SPACE_URL;

  if (!primaryUrl) {
    return { error: "HF_RESTYLE_SPACE_URL not configured" };
  }

  console.log(`[HF-SPACE] Calling ReStyle at ${primaryUrl.split("/api")[0]}...`);
  const result = await callSpaceWithRetry(primaryUrl, imageBase64, "restyle");

  if (result.error && fallbackUrl && fallbackUrl !== primaryUrl) {
    console.warn(`[HF-SPACE] Primary failed, trying fallback: ${result.error}`);
    return callSpaceWithRetry(fallbackUrl, imageBase64, "restyle");
  }

  return result;
}

/**
 * Run GFPGAN face restoration via the HF Space.
 *
 * @param imageBase64 - Base64-encoded degraded face image
 * @returns SpaceResponse with restored image
 */
export async function gfpganViaSpace(imageBase64: string): Promise<SpaceResponse> {
  const url = process.env.GFPGAN_ENDPOINT_URL || process.env.HF_RESTYLE_SPACE_URL;

  if (!url) {
    return { error: "GFPGAN_ENDPOINT_URL not configured" };
  }

  console.log(`[HF-SPACE] Calling GFPGAN at ${url.split("/api")[0]}...`);
  return callSpaceWithRetry(url, imageBase64, "gfpgan");
}

/**
 * Check if HF Space is configured and reachable.
 */
export async function checkSpaceHealth(): Promise<{
  available: boolean;
  primaryUrl: string | null;
  fallbackUrl: string | null;
}> {
  const primaryUrl = process.env.RESTYLE_ENDPOINT_URL || process.env.HF_RESTYLE_SPACE_URL || null;
  const fallbackUrl = process.env.HF_FALLBACK_ENDPOINT_URL || null;

  if (!primaryUrl) {
    return { available: false, primaryUrl: null, fallbackUrl };
  }

  try {
    // Gradio Spaces respond to GET on root
    const baseUrl = primaryUrl.replace("/api/predict", "");
    const resp = await fetch(baseUrl, { method: "HEAD", signal: AbortSignal.timeout(5000) });
    return { available: resp.ok || resp.status === 405, primaryUrl, fallbackUrl };
  } catch {
    return { available: false, primaryUrl, fallbackUrl };
  }
}
