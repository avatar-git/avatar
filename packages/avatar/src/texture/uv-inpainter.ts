/**
 * UV Texture Inpainting — Fills Missing Regions
 *
 * The core texture completion problem (from our research):
 *   - From 1-3 selfie photos, ~40-60% of head UV texture is visible
 *   - Back of head, ears, under chin are completely missing
 *   - Need to plausibly fill these regions
 *
 * Strategy (tiered, matching our quality tiers):
 *
 * Tier 0 (Instant, CPU): Symmetry-aware mirroring + Gaussian blur
 *   - Mirror visible face regions bilaterally
 *   - Blur the seams
 *   - Fast (~10ms), low quality
 *
 * Tier 1 (Enhanced, WebGPU): ONNX inpainting model
 *   - Use LaMa (Large Mask Inpainting) or similar
 *   - ~10MB ONNX model, runs in browser via WebGPU EP
 *   - Better quality, ~200ms
 *
 * Tier 2 (Premium, Server fallback): Diffusion-based inpainting
 *   - Stable Diffusion inpainting on UV texture
 *   - HuggingFace Spaces free fallback
 *   - Best quality, ~30-60s
 *
 * Research references:
 *   - 3DFaceFill (WACV 2022): symmetry-aware albedo-space inpainting
 *   - MVPaint: multi-view consistent texture synthesis
 *   - Deep Image Prior (Ulyanov): architecture-as-prior for texture completion
 *     (too slow for browser — 2000+ iterations, but principle is sound)
 *
 * Face region masks (from FLAME_masks.pkl, exported to mask_*.bin):
 *   face: 1787 vertices, lips: 254, nose: 379, eyes: 751
 *   neck: 253, scalp: 489, forehead: 133
 *   These define which UV regions need inpainting vs which are visible.
 */

export interface InpaintingConfig {
  /** Inpainting strategy */
  tier: 'symmetry' | 'onnx' | 'diffusion';
  /** ONNX model URL (for tier 'onnx') */
  modelUrl?: string;
  /** Server endpoint (for tier 'diffusion') */
  serverUrl?: string;
}

export interface UVTextureMap {
  /** RGBA pixel data (width × height × 4) */
  data: Uint8Array;
  /** Texture width */
  width: number;
  /** Texture height */
  height: number;
  /** Mask: 1 = has texture, 0 = needs inpainting */
  mask: Uint8Array;
}

/**
 * Tier 0: Symmetry-aware UV texture completion.
 *
 * Based on 3DFaceFill approach (WACV 2022):
 *   1. Faces are approximately bilaterally symmetric
 *   2. If left side visible but right side missing → mirror left to right
 *   3. For fully missing regions (back of head) → extend edge colors
 *   4. Blur seam boundaries for smooth transition
 *
 * Runs on CPU, ~10ms, suitable for real-time preview.
 */
export function symmetryInpaint(texture: UVTextureMap): UVTextureMap {
  const { data, width, height, mask } = texture;
  const result = new Uint8Array(data);
  const resultMask = new Uint8Array(mask);

  // Pass 1: Mirror visible pixels to symmetric positions
  // UV space has approximate left-right symmetry around x=0.5
  const midX = Math.floor(width / 2);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const maskIdx = y * width + x;

      if (resultMask[maskIdx] === 0) {
        // This pixel needs filling — check symmetric position
        const symX = width - 1 - x;
        const symIdx = (y * width + symX) * 4;
        const symMaskIdx = y * width + symX;

        if (mask[symMaskIdx] === 1) {
          // Mirror from symmetric position
          result[idx] = data[symIdx];
          result[idx + 1] = data[symIdx + 1];
          result[idx + 2] = data[symIdx + 2];
          result[idx + 3] = 255;
          resultMask[maskIdx] = 1;
        }
      }
    }
  }

  // Pass 2: Fill remaining holes with nearest-neighbor propagation
  // Simple flood-fill from known pixels
  let changed = true;
  let passes = 0;
  while (changed && passes < 20) {
    changed = false;
    passes++;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const maskIdx = y * width + x;
        if (resultMask[maskIdx] === 1) continue; // already filled

        // Average neighboring filled pixels
        let sumR = 0, sumG = 0, sumB = 0, count = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nIdx = ((y + dy) * width + (x + dx));
            if (resultMask[nIdx] === 1) {
              const pIdx = nIdx * 4;
              sumR += result[pIdx];
              sumG += result[pIdx + 1];
              sumB += result[pIdx + 2];
              count++;
            }
          }
        }

        if (count > 0) {
          const idx = maskIdx * 4;
          result[idx] = Math.round(sumR / count);
          result[idx + 1] = Math.round(sumG / count);
          result[idx + 2] = Math.round(sumB / count);
          result[idx + 3] = 255;
          resultMask[maskIdx] = 1;
          changed = true;
        }
      }
    }
  }

  return { data: result, width, height, mask: resultMask };
}

/**
 * Tier 1: ONNX-based inpainting (LaMa or similar).
 *
 * Runs in browser via ONNX Runtime Web + WebGPU EP.
 * Input: (1, 4, H, W) — RGB image + binary mask
 * Output: (1, 3, H, W) — completed RGB image
 */
export async function onnxInpaint(
  texture: UVTextureMap,
  modelUrl: string,
): Promise<UVTextureMap> {
  const { Tensor, InferenceSession } = await import("onnxruntime-web");

  const session = await InferenceSession.create(modelUrl, {
    executionProviders: ["webgpu", "wasm"],
  });

  const { data, width, height, mask } = texture;

  // Prepare input: (1, 4, H, W) — 3 RGB channels + 1 mask channel
  const inputData = new Float32Array(4 * height * width);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixIdx = y * width + x;
      const rgbaIdx = pixIdx * 4;
      // Channel-first layout (NCHW)
      inputData[0 * height * width + pixIdx] = data[rgbaIdx] / 255;     // R
      inputData[1 * height * width + pixIdx] = data[rgbaIdx + 1] / 255; // G
      inputData[2 * height * width + pixIdx] = data[rgbaIdx + 2] / 255; // B
      inputData[3 * height * width + pixIdx] = mask[pixIdx] === 0 ? 1 : 0; // mask (1=inpaint)
    }
  }

  const inputTensor = new Tensor("float32", inputData, [1, 4, height, width]);
  const results = await session.run({ input: inputTensor });
  const outputKey = Object.keys(results)[0];
  const output = results[outputKey].data as Float32Array;

  // Convert output (1, 3, H, W) → RGBA Uint8Array
  const resultData = new Uint8Array(height * width * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixIdx = y * width + x;
      const rgbaIdx = pixIdx * 4;
      resultData[rgbaIdx] = Math.round(Math.max(0, Math.min(255, output[0 * height * width + pixIdx] * 255)));
      resultData[rgbaIdx + 1] = Math.round(Math.max(0, Math.min(255, output[1 * height * width + pixIdx] * 255)));
      resultData[rgbaIdx + 2] = Math.round(Math.max(0, Math.min(255, output[2 * height * width + pixIdx] * 255)));
      resultData[rgbaIdx + 3] = 255;
    }
  }

  const filledMask = new Uint8Array(height * width);
  filledMask.fill(1);

  return { data: resultData, width, height, mask: filledMask };
}
