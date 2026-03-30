/**
 * Texture Projection
 *
 * Projects face photo onto FLAME UV space to create an albedo texture.
 * Uses camera parameters and FLAME mesh to map 2D image pixels to UV coordinates.
 *
 * Algorithm:
 * 1. For each FLAME face triangle (9976 faces)
 * 2. Project 3D vertices to 2D using orthographic camera (DECA convention)
 * 3. Check triangle visibility (front-facing via normal z-component)
 * 4. For each pixel in the UV-space triangle:
 *    a. Compute barycentric coordinates
 *    b. Interpolate to find 2D image position
 *    c. Sample pixel color from face crop
 *    d. Write to UV texture
 * 5. Apply frontal weight: w = cos²(yaw) * cos²(pitch)
 * 6. Fill missing regions with default skin color
 */

export interface TextureProjectionInput {
  /** Face crop image as RGBA pixels (width * height * 4) */
  faceImageRGBA: Uint8Array;
  faceImageWidth: number;
  faceImageHeight: number;
  /** FLAME mesh vertices (5023 * 3) from forward pass */
  vertices: Float32Array;
  /** FLAME face indices (9976 * 3) */
  faces: Uint16Array;
  /** FLAME UV coordinates (N * 2) */
  uvs: Float32Array;
  /** Camera parameters from DECA (scale, tx, ty) */
  cameraParams: { scale: number; tx: number; ty: number };
  /** Head pose for weighting */
  headPose: { yaw: number; pitch: number; roll: number };
}

export interface TextureProjectionResult {
  /** 1024x1024 RGBA albedo texture */
  albedoRGBA: Uint8Array;
  /** Coverage percentage (0-1) */
  coverage: number;
  /** Processing time ms */
  durationMs: number;
}

const TEX_SIZE = 1024;
const DEFAULT_SKIN = [200, 170, 140, 255]; // Default skin RGBA

/**
 * Project face photo onto FLAME UV space.
 */
export function projectTexture(input: TextureProjectionInput): TextureProjectionResult {
  const start = Date.now();
  const { vertices, faces, uvs, faceImageRGBA, faceImageWidth, faceImageHeight, cameraParams } = input;

  const albedo = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const written = new Uint8Array(TEX_SIZE * TEX_SIZE); // 1 if pixel written

  // Fill with default skin color
  for (let i = 0; i < TEX_SIZE * TEX_SIZE; i++) {
    albedo[i * 4 + 0] = DEFAULT_SKIN[0];
    albedo[i * 4 + 1] = DEFAULT_SKIN[1];
    albedo[i * 4 + 2] = DEFAULT_SKIN[2];
    albedo[i * 4 + 3] = DEFAULT_SKIN[3];
  }

  const numFaces = faces.length / 3;
  const { scale, tx, ty } = cameraParams;

  // Frontal weight
  const yawRad = input.headPose.yaw * Math.PI / 180;
  const pitchRad = input.headPose.pitch * Math.PI / 180;
  const frontalWeight = Math.cos(yawRad) ** 2 * Math.cos(pitchRad) ** 2;

  for (let f = 0; f < numFaces; f++) {
    const i0 = faces[f * 3 + 0];
    const i1 = faces[f * 3 + 1];
    const i2 = faces[f * 3 + 2];

    // 3D vertex positions
    const v0 = [vertices[i0 * 3], vertices[i0 * 3 + 1], vertices[i0 * 3 + 2]];
    const v1 = [vertices[i1 * 3], vertices[i1 * 3 + 1], vertices[i1 * 3 + 2]];
    const v2 = [vertices[i2 * 3], vertices[i2 * 3 + 1], vertices[i2 * 3 + 2]];

    // Backface culling (check normal z-component)
    const e1x = v1[0] - v0[0], e1y = v1[1] - v0[1];
    const e2x = v2[0] - v0[0], e2y = v2[1] - v0[1];
    const nz = e1x * e2y - e1y * e2x;
    if (nz < 0) continue; // Back-facing

    // Project to 2D image space (DECA orthographic: x = scale*X + tx, y = scale*Y + ty)
    const p0 = projectVertex(v0, scale, tx, ty, faceImageWidth, faceImageHeight);
    const p1 = projectVertex(v1, scale, tx, ty, faceImageWidth, faceImageHeight);
    const p2 = projectVertex(v2, scale, tx, ty, faceImageWidth, faceImageHeight);

    // UV coordinates (use modulo for safety if UV indices differ from vertex indices)
    const uvIdx0 = Math.min(i0, uvs.length / 2 - 1);
    const uvIdx1 = Math.min(i1, uvs.length / 2 - 1);
    const uvIdx2 = Math.min(i2, uvs.length / 2 - 1);

    const uv0 = [uvs[uvIdx0 * 2], uvs[uvIdx0 * 2 + 1]];
    const uv1 = [uvs[uvIdx1 * 2], uvs[uvIdx1 * 2 + 1]];
    const uv2 = [uvs[uvIdx2 * 2], uvs[uvIdx2 * 2 + 1]];

    // Rasterize triangle in UV space
    const texX0 = Math.floor(uv0[0] * TEX_SIZE);
    const texY0 = Math.floor((1 - uv0[1]) * TEX_SIZE);
    const texX1 = Math.floor(uv1[0] * TEX_SIZE);
    const texY1 = Math.floor((1 - uv1[1]) * TEX_SIZE);
    const texX2 = Math.floor(uv2[0] * TEX_SIZE);
    const texY2 = Math.floor((1 - uv2[1]) * TEX_SIZE);

    // Bounding box in UV texture space
    const minX = Math.max(0, Math.min(texX0, texX1, texX2));
    const maxX = Math.min(TEX_SIZE - 1, Math.max(texX0, texX1, texX2));
    const minY = Math.max(0, Math.min(texY0, texY1, texY2));
    const maxY = Math.min(TEX_SIZE - 1, Math.max(texY0, texY1, texY2));

    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        // Barycentric coordinates in UV-texture space
        const bary = barycentric(px, py, texX0, texY0, texX1, texY1, texX2, texY2);
        if (bary[0] < 0 || bary[1] < 0 || bary[2] < 0) continue;

        // Interpolate to find 2D image position
        const imgX = Math.round(bary[0] * p0[0] + bary[1] * p1[0] + bary[2] * p2[0]);
        const imgY = Math.round(bary[0] * p0[1] + bary[1] * p1[1] + bary[2] * p2[1]);

        // Bounds check
        if (imgX < 0 || imgX >= faceImageWidth || imgY < 0 || imgY >= faceImageHeight) continue;

        // Sample from face image
        const srcIdx = (imgY * faceImageWidth + imgX) * 4;
        const dstIdx = (py * TEX_SIZE + px) * 4;

        albedo[dstIdx + 0] = faceImageRGBA[srcIdx + 0];
        albedo[dstIdx + 1] = faceImageRGBA[srcIdx + 1];
        albedo[dstIdx + 2] = faceImageRGBA[srcIdx + 2];
        albedo[dstIdx + 3] = Math.round(frontalWeight * 255);
        written[py * TEX_SIZE + px] = 1;
      }
    }
  }

  // Count coverage
  let coveredPixels = 0;
  for (let i = 0; i < TEX_SIZE * TEX_SIZE; i++) {
    if (written[i]) coveredPixels++;
  }
  const coverage = coveredPixels / (TEX_SIZE * TEX_SIZE);

  return {
    albedoRGBA: albedo,
    coverage,
    durationMs: Date.now() - start,
  };
}

/**
 * Generate a default skin-colored texture (fallback when no photo available).
 * Used for description-based generation mode.
 */
export function generateDefaultTexture(skinToneRGB?: [number, number, number]): TextureProjectionResult {
  const start = Date.now();
  const albedo = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const r = skinToneRGB?.[0] ?? DEFAULT_SKIN[0];
  const g = skinToneRGB?.[1] ?? DEFAULT_SKIN[1];
  const b = skinToneRGB?.[2] ?? DEFAULT_SKIN[2];

  for (let i = 0; i < TEX_SIZE * TEX_SIZE; i++) {
    albedo[i * 4 + 0] = r;
    albedo[i * 4 + 1] = g;
    albedo[i * 4 + 2] = b;
    albedo[i * 4 + 3] = 255;
  }

  return { albedoRGBA: albedo, coverage: 0.5, durationMs: Date.now() - start };
}

// --- Helpers ---

function projectVertex(
  v: number[], scale: number, tx: number, ty: number,
  imgW: number, imgH: number,
): [number, number] {
  // DECA orthographic projection: x_2d = scale * X + tx, y_2d = scale * Y + ty
  // Map to image pixel coordinates (centered)
  const x = (scale * v[0] + tx + 1) * 0.5 * imgW;
  const y = (1 - (scale * v[1] + ty + 1) * 0.5) * imgH;
  return [x, y];
}

function barycentric(
  px: number, py: number,
  x0: number, y0: number,
  x1: number, y1: number,
  x2: number, y2: number,
): [number, number, number] {
  const det = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  if (Math.abs(det) < 1e-10) return [-1, -1, -1];
  const w0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / det;
  const w1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / det;
  const w2 = 1 - w0 - w1;
  return [w0, w1, w2];
}
