/**
 * Browser-Side Photo Statistics Computation
 *
 * Computes statistical features from a photo's pixel data entirely in the
 * browser. The resulting lightweight JSON payload (~200 bytes) is sent to
 * the Mistral API routes for AI-powered material optimization.
 *
 * No server calls, no image uploads -- pure pixel math on ImageData.
 *
 * Usage:
 *   const stats = computePhotoStats(imageData);
 *   // Then POST stats to /api/mistral/suggest-pbr
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PhotoStats {
  /** Mean luminance across all pixels, normalized 0-1 */
  meanBrightness: number;
  /** Brightness values of the top 3 specular highlight peaks (0-1) */
  specularPeaks: number[];
  /** Ratio of shadow pixels to highlight pixels (0-1) */
  shadowRatio: number;
  /** Dominant skin color as [R, G, B] in 0-255 range */
  skinColorRGB: [number, number, number];
  /** Texture variance -- higher means more visible pores/detail */
  textureVariance: number;
}

export interface RegionDetail {
  avgColor: [number, number, number];
  variance: number;
}

export interface TextureRegionStats {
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

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Convert RGB to perceived luminance (BT.709 coefficients). */
function luminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Estimate the dominant skin color by sampling the center region of the image
 * (assumed to contain the face) and computing the median-ish color via
 * trimmed mean (discard top/bottom 15% of luminance to exclude specular
 * highlights and deep shadows).
 */
function estimateSkinColor(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): [number, number, number] {
  // Sample center 40% of the image (face region approximation)
  const x0 = Math.floor(width * 0.3);
  const x1 = Math.floor(width * 0.7);
  const y0 = Math.floor(height * 0.25);
  const y1 = Math.floor(height * 0.75);

  const pixels: { r: number; g: number; b: number; lum: number }[] = [];

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      pixels.push({ r, g, b, lum: luminance(r, g, b) });
    }
  }

  if (pixels.length === 0) return [200, 170, 150];

  // Sort by luminance and take trimmed mean (15%-85%)
  pixels.sort((a, b) => a.lum - b.lum);
  const lo = Math.floor(pixels.length * 0.15);
  const hi = Math.floor(pixels.length * 0.85);
  const trimmed = pixels.slice(lo, hi);

  if (trimmed.length === 0) return [200, 170, 150];

  let sumR = 0, sumG = 0, sumB = 0;
  for (const p of trimmed) {
    sumR += p.r;
    sumG += p.g;
    sumB += p.b;
  }

  return [
    Math.round(sumR / trimmed.length),
    Math.round(sumG / trimmed.length),
    Math.round(sumB / trimmed.length),
  ];
}

// ---------------------------------------------------------------------------
// Main: Photo Stats Computation
// ---------------------------------------------------------------------------

/**
 * Compute photo statistics from an ImageData object (from canvas).
 *
 * @param imageData - Standard ImageData from canvas.getImageData()
 * @returns PhotoStats suitable for sending to /api/mistral/suggest-pbr
 */
export function computePhotoStats(imageData: ImageData): PhotoStats {
  const { data, width, height } = imageData;
  const totalPixels = width * height;

  // --- Mean brightness ---
  let brightnessSum = 0;
  const luminances = new Float32Array(totalPixels);

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const lum = luminance(data[idx], data[idx + 1], data[idx + 2]) / 255;
    luminances[i] = lum;
    brightnessSum += lum;
  }
  const meanBrightness = brightnessSum / totalPixels;

  // --- Specular peaks (top 3 brightest 8x8 blocks) ---
  const blockSize = 8;
  const blocksX = Math.floor(width / blockSize);
  const blocksY = Math.floor(height / blockSize);
  const blockBrightness: number[] = [];

  for (let by = 0; by < blocksY; by++) {
    for (let bx = 0; bx < blocksX; bx++) {
      let blockSum = 0;
      let count = 0;
      for (let dy = 0; dy < blockSize; dy++) {
        for (let dx = 0; dx < blockSize; dx++) {
          const px = bx * blockSize + dx;
          const py = by * blockSize + dy;
          blockSum += luminances[py * width + px];
          count++;
        }
      }
      blockBrightness.push(blockSum / count);
    }
  }

  // Sort descending and take top 3
  blockBrightness.sort((a, b) => b - a);
  const specularPeaks = blockBrightness.slice(0, 3).map((v) => Math.min(1, v));

  // --- Shadow ratio ---
  // Shadow = luminance < 0.3 * mean, Highlight = luminance > 1.7 * mean
  const shadowThreshold = meanBrightness * 0.6;
  const highlightThreshold = meanBrightness * 1.5;
  let shadowCount = 0;
  let highlightCount = 0;

  for (let i = 0; i < totalPixels; i++) {
    if (luminances[i] < shadowThreshold) shadowCount++;
    if (luminances[i] > highlightThreshold) highlightCount++;
  }

  const shadowRatio = highlightCount > 0
    ? Math.min(1, shadowCount / (shadowCount + highlightCount))
    : 0.5;

  // --- Skin color ---
  const skinColorRGB = estimateSkinColor(data, width, height);

  // --- Texture variance (local contrast / high-frequency detail) ---
  // Compute variance of luminance in a local 5x5 neighborhood, averaged
  // over the center face region. High variance = visible pores/texture.
  let varianceSum = 0;
  let varianceCount = 0;
  const cx0 = Math.floor(width * 0.3);
  const cx1 = Math.floor(width * 0.7);
  const cy0 = Math.floor(height * 0.25);
  const cy1 = Math.floor(height * 0.75);
  const kernelRadius = 2;

  // Sample every 3rd pixel for performance (sufficient for statistics)
  for (let y = cy0 + kernelRadius; y < cy1 - kernelRadius; y += 3) {
    for (let x = cx0 + kernelRadius; x < cx1 - kernelRadius; x += 3) {
      let localSum = 0;
      let localSumSq = 0;
      let count = 0;

      for (let dy = -kernelRadius; dy <= kernelRadius; dy++) {
        for (let dx = -kernelRadius; dx <= kernelRadius; dx++) {
          const lum = luminances[(y + dy) * width + (x + dx)];
          localSum += lum;
          localSumSq += lum * lum;
          count++;
        }
      }

      const localMean = localSum / count;
      const localVar = localSumSq / count - localMean * localMean;
      varianceSum += localVar;
      varianceCount++;
    }
  }

  const textureVariance = varianceCount > 0 ? varianceSum / varianceCount : 0;

  return {
    meanBrightness: Math.max(0, Math.min(1, meanBrightness)),
    specularPeaks,
    shadowRatio,
    skinColorRGB,
    textureVariance,
  };
}

// ---------------------------------------------------------------------------
// Texture Region Stats (for detect-features API)
// ---------------------------------------------------------------------------

/**
 * Compute per-region texture statistics from a UV texture map.
 *
 * Assumes standard FLAME UV layout where:
 * - Forehead: top 25% of the face area (V > 0.7)
 * - Cheeks: middle sides (V 0.3-0.7, U < 0.3 or U > 0.7)
 * - Nose: center (V 0.4-0.65, U 0.4-0.6)
 * - Chin: bottom center (V < 0.25, U 0.3-0.7)
 *
 * @param texture - RGBA Uint8Array texture map
 * @param width - Texture width
 * @param height - Texture height
 * @returns TextureRegionStats suitable for sending to /api/mistral/detect-features
 */
export function computeTextureRegionStats(
  texture: Uint8Array,
  width: number,
  height: number,
): TextureRegionStats {
  // Default skin color for coverage detection
  const DEFAULT_R = 200, DEFAULT_G = 170, DEFAULT_B = 140;
  const TOLERANCE = 15;

  // Region bounds as UV fractions [uMin, uMax, vMin, vMax]
  const regions: Record<string, [number, number, number, number]> = {
    forehead: [0.25, 0.75, 0.70, 0.95],
    cheeks:   [0.10, 0.90, 0.35, 0.65],
    nose:     [0.38, 0.62, 0.40, 0.65],
    chin:     [0.30, 0.70, 0.05, 0.28],
  };

  function computeRegion(uMin: number, uMax: number, vMin: number, vMax: number): RegionDetail {
    const x0 = Math.floor(uMin * width);
    const x1 = Math.floor(uMax * width);
    const y0 = Math.floor((1 - vMax) * height); // UV V is flipped vs pixel Y
    const y1 = Math.floor((1 - vMin) * height);

    let sumR = 0, sumG = 0, sumB = 0;
    let sumLumSq = 0, sumLum = 0;
    let count = 0;

    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const idx = (y * width + x) * 4;
        const r = texture[idx];
        const g = texture[idx + 1];
        const b = texture[idx + 2];
        sumR += r;
        sumG += g;
        sumB += b;
        const lum = luminance(r, g, b) / 255;
        sumLum += lum;
        sumLumSq += lum * lum;
        count++;
      }
    }

    if (count === 0) {
      return { avgColor: [200, 170, 150], variance: 0 };
    }

    const avgR = Math.round(sumR / count);
    const avgG = Math.round(sumG / count);
    const avgB = Math.round(sumB / count);
    const meanLum = sumLum / count;
    const variance = sumLumSq / count - meanLum * meanLum;

    return {
      avgColor: [avgR, avgG, avgB],
      variance: Math.max(0, variance),
    };
  }

  // Compute coverage (same logic as quality-check.ts)
  const totalPixels = width * height;
  let photoPixels = 0;
  for (let i = 0; i < totalPixels; i++) {
    const r = texture[i * 4];
    const g = texture[i * 4 + 1];
    const b = texture[i * 4 + 2];
    if (
      Math.abs(r - DEFAULT_R) > TOLERANCE ||
      Math.abs(g - DEFAULT_G) > TOLERANCE ||
      Math.abs(b - DEFAULT_B) > TOLERANCE
    ) {
      photoPixels++;
    }
  }
  const coverage = totalPixels > 0 ? photoPixels / totalPixels : 0;

  // Compute per-region stats
  const regionDetails = {
    forehead: computeRegion(...regions.forehead),
    cheeks: computeRegion(...regions.cheeks),
    nose: computeRegion(...regions.nose),
    chin: computeRegion(...regions.chin),
  };

  // Detect high-contrast regions using a simple block-based approach
  const highContrastRegions: [number, number, number, number][] = [];
  const hcBlockSize = 16;
  const hcBlocksX = Math.floor(width / hcBlockSize);
  const hcBlocksY = Math.floor(height / hcBlockSize);
  const contrastThreshold = 0.02; // variance threshold for "high contrast"

  for (let by = 0; by < hcBlocksY; by++) {
    for (let bx = 0; bx < hcBlocksX; bx++) {
      let localSum = 0, localSumSq = 0, count = 0;
      for (let dy = 0; dy < hcBlockSize; dy++) {
        for (let dx = 0; dx < hcBlockSize; dx++) {
          const px = bx * hcBlockSize + dx;
          const py = by * hcBlockSize + dy;
          const idx = (py * width + px) * 4;
          const lum = luminance(texture[idx], texture[idx + 1], texture[idx + 2]) / 255;
          localSum += lum;
          localSumSq += lum * lum;
          count++;
        }
      }
      const mean = localSum / count;
      const variance = localSumSq / count - mean * mean;
      if (variance > contrastThreshold) {
        highContrastRegions.push([
          bx * hcBlockSize,
          by * hcBlockSize,
          hcBlockSize,
          hcBlockSize,
        ]);
      }
    }
  }

  // Limit to top 20 highest-contrast regions
  highContrastRegions.sort((a, b) => b[2] * b[3] - a[2] * a[3]);
  const topRegions = highContrastRegions.slice(0, 20);

  return {
    coverage,
    regionDetails,
    contrastMap: { highContrastRegions: topRegions },
  };
}
