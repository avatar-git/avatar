/**
 * Texture Processing Worker
 *
 * Handles texture-related operations off the main thread:
 *   - UV texture projection from face crop
 *   - Symmetry-aware inpainting (Tier 0)
 *   - Face segmentation mask application
 *   - Texture compositing (face + body + hair regions)
 *   - AlbedoMM PCA texture generation
 *   - Gaussian blur for seam blending
 *
 * Runs in a dedicated Web Worker to avoid blocking the UI thread
 * and the ML Worker (which handles ONNX inference).
 */

import { symmetryInpaint, type UVTextureMap } from "@morphaze/avatar";

export type TextureWorkerMessage =
  | { type: "inpaint"; texture: UVTextureMap }
  | { type: "composite"; layers: { data: Uint8Array; mask: Uint8Array; width: number; height: number }[] }
  | { type: "blur"; data: Uint8Array; width: number; height: number; radius: number };

self.addEventListener("message", async (event: MessageEvent<TextureWorkerMessage>) => {
  const msg = event.data;

  switch (msg.type) {
    case "inpaint": {
      const result = symmetryInpaint(msg.texture);
      self.postMessage({ type: "inpaint-result", texture: result }, { transfer: [result.data.buffer] });
      break;
    }

    case "composite": {
      const { layers } = msg;
      if (layers.length === 0) break;
      const { width, height } = layers[0];
      const result = new Uint8Array(width * height * 4);

      // Bottom-up compositing with alpha blending
      for (const layer of layers) {
        for (let i = 0; i < width * height; i++) {
          const srcIdx = i * 4;
          const alpha = layer.mask[i] / 255;
          if (alpha < 0.01) continue;

          result[srcIdx] = Math.round(result[srcIdx] * (1 - alpha) + layer.data[srcIdx] * alpha);
          result[srcIdx + 1] = Math.round(result[srcIdx + 1] * (1 - alpha) + layer.data[srcIdx + 1] * alpha);
          result[srcIdx + 2] = Math.round(result[srcIdx + 2] * (1 - alpha) + layer.data[srcIdx + 2] * alpha);
          result[srcIdx + 3] = Math.min(255, result[srcIdx + 3] + Math.round(alpha * 255));
        }
      }

      self.postMessage({ type: "composite-result", data: result, width, height }, { transfer: [result.buffer] });
      break;
    }

    case "blur": {
      const { data, width, height, radius } = msg;
      const result = gaussianBlur(data, width, height, radius);
      self.postMessage({ type: "blur-result", data: result, width, height }, { transfer: [result.buffer] });
      break;
    }
  }
});

/** Simple box blur (approximation of Gaussian) */
function gaussianBlur(data: Uint8Array, width: number, height: number, radius: number): Uint8Array {
  const result = new Uint8Array(data);
  const size = radius * 2 + 1;
  const area = size * size;

  for (let y = radius; y < height - radius; y++) {
    for (let x = radius; x < width - radius; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const idx = ((y + dy) * width + (x + dx)) * 4;
          r += data[idx]; g += data[idx + 1]; b += data[idx + 2];
        }
      }
      const idx = (y * width + x) * 4;
      result[idx] = Math.round(r / area);
      result[idx + 1] = Math.round(g / area);
      result[idx + 2] = Math.round(b / area);
    }
  }

  return result;
}
