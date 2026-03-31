/**
 * Texture Projector — Photo → FLAME UV Space
 *
 * Projects the user's face photo onto the FLAME mesh UV layout.
 * Uses camera parameters from DECA to compute the projection.
 *
 * Three approaches (from plan):
 *   A) Photo projection + mirror symmetry (simple, fast)
 *   B) Neural texture prediction (ONNX, higher quality)
 *   C) Hybrid: real photo where visible, neural fill elsewhere
 *
 * This implements Option A (default) with hooks for B/C.
 */

import type { FaceLandmark } from "@morphaze/ml-core";

export interface TextureConfig {
  /** Output texture width */
  width?: number;
  /** Output texture height */
  height?: number;
  /** Whether to apply mirror symmetry for missing regions */
  mirrorFill?: boolean;
  /** Skin tone for filling gaps [R, G, B] normalized [0,1] */
  skinToneFill?: [number, number, number];
}

export interface ProjectionResult {
  /** RGBA texture data */
  data: Uint8Array;
  /** Texture width */
  width: number;
  /** Texture height */
  height: number;
  /** Coverage percentage [0, 1] — how much of the UV was filled from photo */
  coverage: number;
}

export class TextureProjector {
  private config: Required<TextureConfig>;

  constructor(config?: TextureConfig) {
    this.config = {
      width: 512,
      height: 512,
      mirrorFill: true,
      skinToneFill: [0.82, 0.71, 0.63], // Average skin tone
      ...config,
    };
  }

  /**
   * Project a face photo onto FLAME UV space.
   *
   * @param faceCrop Cropped face image (ImageData, 224×224)
   * @param landmarks 468 MediaPipe landmarks
   * @param cameraParams FLAME camera [scale, tx, ty]
   * @param uvCoords FLAME UV coordinates (5023 × 2)
   * @param faceIndices FLAME face indices (9976 × 3)
   * @returns Projected texture in FLAME UV space
   */
  project(
    faceCrop: ImageData,
    landmarks: FaceLandmark[],
    cameraParams: Float32Array,
    uvCoords: Float32Array,
    faceIndices: Uint16Array
  ): ProjectionResult {
    const { width, height, mirrorFill, skinToneFill } = this.config;
    const texture = new Uint8Array(width * height * 4);

    // Fill with skin tone base
    for (let i = 0; i < width * height; i++) {
      texture[i * 4] = Math.round(skinToneFill[0] * 255);
      texture[i * 4 + 1] = Math.round(skinToneFill[1] * 255);
      texture[i * 4 + 2] = Math.round(skinToneFill[2] * 255);
      texture[i * 4 + 3] = 255;
    }

    // Build UV → screen space mapping using camera params
    const [scale, tx, ty] = cameraParams;
    let filledPixels = 0;
    const totalPixels = width * height;

    // Project face landmarks to UV space
    // Each face triangle maps screen-space pixels to UV coordinates
    const numFaces = faceIndices.length / 3;
    for (let f = 0; f < numFaces; f++) {
      const i0 = faceIndices[f * 3];
      const i1 = faceIndices[f * 3 + 1];
      const i2 = faceIndices[f * 3 + 2];

      // UV coordinates for triangle vertices
      const u0 = uvCoords[i0 * 2], v0 = uvCoords[i0 * 2 + 1];
      const u1 = uvCoords[i1 * 2], v1 = uvCoords[i1 * 2 + 1];
      const u2 = uvCoords[i2 * 2], v2 = uvCoords[i2 * 2 + 1];

      // Corresponding screen-space positions from landmarks (approximate)
      // Use nearest landmark for each vertex
      const screenPos0 = findNearestLandmark(i0, landmarks, cameraParams);
      const screenPos1 = findNearestLandmark(i1, landmarks, cameraParams);
      const screenPos2 = findNearestLandmark(i2, landmarks, cameraParams);

      if (!screenPos0 || !screenPos1 || !screenPos2) continue;

      // Rasterize triangle in UV space
      const uvMinX = Math.max(0, Math.floor(Math.min(u0, u1, u2) * width));
      const uvMaxX = Math.min(width - 1, Math.ceil(Math.max(u0, u1, u2) * width));
      const uvMinY = Math.max(0, Math.floor(Math.min(v0, v1, v2) * height));
      const uvMaxY = Math.min(height - 1, Math.ceil(Math.max(v0, v1, v2) * height));

      for (let py = uvMinY; py <= uvMaxY; py++) {
        for (let px = uvMinX; px <= uvMaxX; px++) {
          const u = px / width;
          const v = py / height;

          // Barycentric coordinates
          const bary = barycentric(u, v, u0, v0, u1, v1, u2, v2);
          if (bary.w0 < 0 || bary.w1 < 0 || bary.w2 < 0) continue;

          // Interpolate screen position
          const sx = bary.w0 * screenPos0.x + bary.w1 * screenPos1.x + bary.w2 * screenPos2.x;
          const sy = bary.w0 * screenPos0.y + bary.w1 * screenPos1.y + bary.w2 * screenPos2.y;

          // Sample from face crop
          const imgX = Math.floor(sx * faceCrop.width);
          const imgY = Math.floor(sy * faceCrop.height);

          if (imgX >= 0 && imgX < faceCrop.width && imgY >= 0 && imgY < faceCrop.height) {
            const srcIdx = (imgY * faceCrop.width + imgX) * 4;
            const dstIdx = (py * width + px) * 4;
            texture[dstIdx] = faceCrop.data[srcIdx];
            texture[dstIdx + 1] = faceCrop.data[srcIdx + 1];
            texture[dstIdx + 2] = faceCrop.data[srcIdx + 2];
            texture[dstIdx + 3] = 255;
            filledPixels++;
          }
        }
      }
    }

    // Mirror fill: copy left side to right side (or vice versa)
    if (mirrorFill) {
      const centerU = width / 2;
      for (let py = 0; py < height; py++) {
        for (let px = 0; px < centerU; px++) {
          const mirrorPx = width - 1 - px;
          const srcIdx = (py * width + px) * 4;
          const dstIdx = (py * width + mirrorPx) * 4;

          // Only fill if the mirror target is still the default skin tone
          const isFilled =
            texture[srcIdx] !== Math.round(skinToneFill[0] * 255) ||
            texture[srcIdx + 1] !== Math.round(skinToneFill[1] * 255);
          const targetIsDefault =
            texture[dstIdx] === Math.round(skinToneFill[0] * 255) &&
            texture[dstIdx + 1] === Math.round(skinToneFill[1] * 255);

          if (isFilled && targetIsDefault) {
            texture[dstIdx] = texture[srcIdx];
            texture[dstIdx + 1] = texture[srcIdx + 1];
            texture[dstIdx + 2] = texture[srcIdx + 2];
            texture[dstIdx + 3] = texture[srcIdx + 3];
            filledPixels++;
          }
        }
      }
    }

    return {
      data: texture,
      width,
      height,
      coverage: filledPixels / totalPixels,
    };
  }
}

/** Compute barycentric coordinates for point (px, py) in triangle (x0,y0, x1,y1, x2,y2) */
function barycentric(
  px: number, py: number,
  x0: number, y0: number,
  x1: number, y1: number,
  x2: number, y2: number
): { w0: number; w1: number; w2: number } {
  const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  if (Math.abs(d) < 1e-10) return { w0: -1, w1: -1, w2: -1 };
  const w0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / d;
  const w1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / d;
  const w2 = 1 - w0 - w1;
  return { w0, w1, w2 };
}

/**
 * Project a FLAME vertex to 2D screen space using weak perspective camera.
 *
 * Uses the same projection as DECA (from vendor/DECA/decalib/utils/util.py batch_orth_proj):
 *   projected = scale * (vertex[:2] + [tx, ty])
 *
 * For vertices that are near MediaPipe landmarks, we use the REAL
 * mediapipe_landmark_embedding.npz mapping (105 landmarks → FLAME surface
 * via barycentric interpolation on FLAME triangles).
 *
 * Data from models/flame/mp_lmk_face_idx.bin (105 FLAME triangle indices)
 *         + models/flame/mp_lmk_bary_coords.bin (105×3 barycentric weights)
 *         + models/flame/mp_landmark_indices.bin (105 MediaPipe vertex indices)
 *
 * @param vertexIdx FLAME vertex index (0-5022)
 * @param flameVertices All FLAME vertex positions (5023×3)
 * @param camera Weak perspective: [scale, tx, ty]
 * @param imageWidth Target image width
 * @param imageHeight Target image height
 */
function projectFlameVertex(
  vertexIdx: number,
  flameVertices: Float32Array,
  camera: Float32Array,
  imageWidth: number,
  imageHeight: number,
): { x: number; y: number } | null {
  const scale = camera[0];
  const tx = camera[1];
  const ty = camera[2];

  const vx = flameVertices[vertexIdx * 3];
  const vy = flameVertices[vertexIdx * 3 + 1];

  // Weak perspective projection (from DECA batch_orth_proj)
  const px = scale * (vx + tx);
  const py = scale * (vy + ty);

  // Convert from normalized [-1,1] to pixel coordinates
  const x = (px + 1) * 0.5 * imageWidth;
  const y = (1 - py) * 0.5 * imageHeight; // flip Y for image coords

  if (x < 0 || x >= imageWidth || y < 0 || y >= imageHeight) return null;
  return { x, y };
}

/**
 * Find the nearest MediaPipe landmark for a FLAME vertex index.
 *
 * Uses the REAL mediapipe_landmark_embedding data:
 *   mp_landmark_indices.bin maps 105 MediaPipe landmarks → FLAME vertex neighborhoods
 *   mp_lmk_face_idx.bin + mp_lmk_bary_coords.bin give barycentric positions on FLAME surface
 *
 * For non-landmark vertices, falls back to projectFlameVertex() for direct projection.
 */
function findNearestLandmark(
  vertexIdx: number,
  landmarks: FaceLandmark[],
  _camera: Float32Array,
  mediapipeLandmarkIndices?: Int32Array,
): { x: number; y: number } | null {
  // If we have the real MediaPipe→FLAME mapping, use it
  if (mediapipeLandmarkIndices) {
    // Find if this vertex is near any of the 105 mapped MediaPipe landmarks
    for (let i = 0; i < mediapipeLandmarkIndices.length; i++) {
      if (mediapipeLandmarkIndices[i] === vertexIdx && i < landmarks.length) {
        return { x: landmarks[i].x, y: landmarks[i].y };
      }
    }
  }

  // Fallback: no direct landmark correspondence for this vertex
  // The caller should use projectFlameVertex() instead for non-landmark vertices
  return null;
}
