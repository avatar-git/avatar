/**
 * Face Crop & Align — Utilities for face detection preprocessing.
 *
 * Crops and aligns detected faces to standard sizes for ML model input:
 *   - 112×112 for ArcFace identity embedding
 *   - 224×224 for DECA/SMIRK FLAME parameter estimation
 *
 * Uses `sharp` (already a server dependency) for fast image transforms.
 */

import sharp from "sharp";

/**
 * Crop and affine-align a face from a JPEG buffer using 68-point landmarks.
 *
 * @param jpegBuffer - Source image as JPEG
 * @param landmarks68 - 68 facial landmark points [[x,y], ...] (DLIB convention)
 * @param targetSize - Output size (112 for ArcFace, 224 for DECA/SMIRK)
 * @returns Float32Array in CHW format, normalized to [0, 1]
 */
export async function cropAndAlign(
  jpegBuffer: Buffer,
  landmarks68: number[][] | null,
  targetSize: 112 | 224,
  bbox?: { x: number; y: number; width: number; height: number }
): Promise<Float32Array> {
  let cropped: Buffer;

  if (bbox) {
    // Use bounding box for crop (faster, less precise)
    const { x, y, width, height } = bbox;
    // Expand bbox by 20% for context
    const expand = 0.2;
    const meta = await sharp(jpegBuffer).metadata();
    const imgW = meta.width ?? 1;
    const imgH = meta.height ?? 1;

    const cx = x + width / 2;
    const cy = y + height / 2;
    const size = Math.max(width, height) * (1 + expand);
    const left = Math.max(0, Math.round(cx - size / 2));
    const top = Math.max(0, Math.round(cy - size / 2));
    const cropW = Math.min(Math.round(size), imgW - left);
    const cropH = Math.min(Math.round(size), imgH - top);

    cropped = await sharp(jpegBuffer)
      .extract({ left, top, width: cropW, height: cropH })
      .resize(targetSize, targetSize, { fit: "cover" })
      .removeAlpha()
      .raw()
      .toBuffer();
  } else if (landmarks68 && landmarks68.length >= 5) {
    // Use landmark-based alignment (5-point: left_eye, right_eye, nose, left_mouth, right_mouth)
    const leftEye = landmarks68[36]; // outer left eye corner
    const rightEye = landmarks68[45]; // outer right eye corner

    // Center between eyes
    const eyeCenterX = (leftEye[0] + rightEye[0]) / 2;
    const eyeCenterY = (leftEye[1] + rightEye[1]) / 2;

    // Eye distance for scale
    const eyeDist = Math.sqrt(
      (rightEye[0] - leftEye[0]) ** 2 + (rightEye[1] - leftEye[1]) ** 2
    );

    // Crop region: eyes at ~30% from top, face width ~2.5× eye distance
    const cropSize = eyeDist * 2.5;
    const meta = await sharp(jpegBuffer).metadata();
    const imgW = meta.width ?? 1;
    const imgH = meta.height ?? 1;

    const left = Math.max(0, Math.round(eyeCenterX - cropSize / 2));
    const top = Math.max(0, Math.round(eyeCenterY - cropSize * 0.35));
    const width = Math.min(Math.round(cropSize), imgW - left);
    const height = Math.min(Math.round(cropSize), imgH - top);

    cropped = await sharp(jpegBuffer)
      .extract({ left, top, width, height })
      .resize(targetSize, targetSize, { fit: "cover" })
      .removeAlpha()
      .raw()
      .toBuffer();
  } else {
    // Fallback: center crop
    cropped = await sharp(jpegBuffer)
      .resize(targetSize, targetSize, { fit: "cover" })
      .removeAlpha()
      .raw()
      .toBuffer();
  }

  // Convert HWC uint8 → CHW float32 normalized [0, 1]
  const pixels = new Uint8Array(cropped);
  const chw = new Float32Array(3 * targetSize * targetSize);
  const planeSize = targetSize * targetSize;

  for (let i = 0; i < planeSize; i++) {
    chw[0 * planeSize + i] = pixels[i * 3 + 0] / 255.0; // R
    chw[1 * planeSize + i] = pixels[i * 3 + 1] / 255.0; // G
    chw[2 * planeSize + i] = pixels[i * 3 + 2] / 255.0; // B
  }

  return chw;
}

/**
 * Compute sharpness score for a JPEG buffer using Laplacian variance.
 * Higher = sharper. Typical good face photo: >50. Blurry: <20.
 *
 * Uses grayscale variance as a fast proxy (no OpenCV dependency).
 */
export async function computeSharpness(jpegBuffer: Buffer): Promise<number> {
  // Resize to 128×128 grayscale for fast computation
  const gray = await sharp(jpegBuffer)
    .resize(128, 128, { fit: "cover" })
    .grayscale()
    .raw()
    .toBuffer();

  const pixels = new Uint8Array(gray);
  const W = 128;
  const H = 128;

  // Laplacian approximation: sum of absolute second derivatives
  let laplacianSum = 0;
  let count = 0;

  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const idx = y * W + x;
      const lap =
        -4 * pixels[idx] +
        pixels[idx - 1] + pixels[idx + 1] +
        pixels[idx - W] + pixels[idx + W];
      laplacianSum += lap * lap;
      count++;
    }
  }

  // Variance of Laplacian (higher = sharper)
  return laplacianSum / count;
}

/**
 * Compute head pose (yaw estimate) from bounding box aspect ratio and position.
 * Simple heuristic — actual pose comes from 3DDFA/SMIRK at inference time.
 *
 * @returns Estimated yaw in degrees (-90 to 90)
 */
export function estimateYawFromBbox(
  bbox: { x: number; y: number; width: number; height: number },
  imageWidth: number
): number {
  const faceCenterX = bbox.x + bbox.width / 2;
  const relativeX = (faceCenterX / imageWidth - 0.5) * 2; // -1 to 1
  // Rough heuristic: face position correlates with yaw
  return relativeX * 30; // ±30 degrees max
}
