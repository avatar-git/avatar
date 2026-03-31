/**
 * FLAME Model Data Loader
 *
 * Fetches FLAME 2023 Open model data from Cloudflare R2 as typed ArrayBuffers.
 * Caches via Cache API for offline use after first download.
 *
 * Binary files exported by scripts/export_flame_data.py from real FLAME2023_Open.pkl:
 * - v_template.bin         (5023 × 3) float32 = 59 KB
 * - shapedirs.bin          (5023 × 3 × 100) float32 = 5.7 MB
 * - exprdirs.bin           (5023 × 3 × 50) float32 = 2.9 MB
 * - posedirs.bin           (36 × 15069) float32 = 2.1 MB  ← TRANSPOSED from pkl
 * - J_regressor.bin        (5 × 5023) float32 = 98 KB
 * - lbs_weights.bin        (5023 × 5) float32 = 98 KB
 * - faces.bin              (9976 × 3) uint16 = 58 KB
 * - parents.bin            (5,) int32 = 20 bytes
 *
 * MediaPipe → FLAME landmark embedding (105 landmarks):
 * - mp_lmk_face_idx.bin    (105,) uint32
 * - mp_lmk_bary_coords.bin (105 × 3) float32
 * - mp_landmark_indices.bin (105,) int32
 *
 * Vertex masks (14 face regions):
 * - mask_face.bin, mask_lips.bin, mask_nose.bin, mask_neck.bin, etc.
 *
 * Total core mesh: ~11 MB (first load, 0 after — cached by Service Worker)
 */

import type { FLAMEModelData } from "./flame-model";

const NUM_VERTICES = 5023;
const NUM_FACES = 9976;
const NUM_JOINTS = 5;

export interface FLAMELoaderConfig {
  /** Base URL for FLAME model files (e.g., Cloudflare R2 bucket URL) */
  baseUrl: string;
  /** Number of shape PCA components to load (default: 100 of 300) */
  numShapeParams?: number;
  /** Number of expression PCA components to load (default: 50 of 100) */
  numExprParams?: number;
}

export class FLAMELoader {
  private config: Required<FLAMELoaderConfig>;
  private cache: Map<string, ArrayBuffer> = new Map();

  constructor(config: FLAMELoaderConfig) {
    this.config = {
      numShapeParams: 100,
      numExprParams: 50,
      ...config,
    };
  }

  /**
   * Load all FLAME model data. Uses Cache API if available.
   * First load: ~15MB download. Subsequent: 0 (cached).
   */
  async load(): Promise<FLAMEModelData> {
    // Load all FLAME binary files in parallel
    // File names match exact output from scripts/export_flame_data.py
    const [
      v_template,
      shapedirs,
      exprdirs,
      posedirs,
      J_regressor,
      lbs_weights,
      faces,
      parents,
    ] = await Promise.all([
      this.fetchBinary("v_template.bin"),     // (5023, 3) float32
      this.fetchBinary("shapedirs.bin"),      // (5023, 3, n_shape) float32
      this.fetchBinary("exprdirs.bin"),       // (5023, 3, n_exp) float32
      this.fetchBinary("posedirs.bin"),       // (36, 15069) float32 TRANSPOSED
      this.fetchBinary("J_regressor.bin"),    // (5, 5023) float32
      this.fetchBinary("lbs_weights.bin"),    // (5023, 5) float32
      this.fetchBinary("faces.bin"),          // (9976, 3) uint16
      this.fetchBinary("parents.bin"),        // (5,) int32
    ]);

    // UV coordinates — try loading, fall back to empty if not exported
    let uvs: ArrayBuffer;
    try {
      uvs = await this.fetchBinary("tex_vt.bin"); // (5118, 2) float32 from texture space
    } catch {
      // Generate placeholder UVs if texture space not available
      uvs = new Float32Array(NUM_VERTICES * 2).buffer;
    }

    return {
      v_template: new Float32Array(v_template),
      shapedirs: new Float32Array(shapedirs),
      exprdirs: new Float32Array(exprdirs),
      posedirs: new Float32Array(posedirs),
      J_regressor: new Float32Array(J_regressor),
      lbs_weights: new Float32Array(lbs_weights),
      faces: new Uint16Array(faces),
      uvs: new Float32Array(uvs),
      kintree_parents: new Int32Array(parents),
      numShapeParams: this.config.numShapeParams,
      numExprParams: this.config.numExprParams,
    };
  }

  /**
   * Load MediaPipe → FLAME landmark embedding (105 landmarks).
   * Used to map browser MediaPipe face detection to FLAME surface.
   *
   * From mediapipe_landmark_embedding.npz:
   *   lmk_face_idx: (105,) uint32 — FLAME triangle per landmark
   *   lmk_b_coords: (105, 3) float32 — barycentric weights
   *   landmark_indices: (105,) int32 — MediaPipe vertex indices
   */
  async loadMediaPipeEmbedding(): Promise<{
    lmkFaceIdx: Uint32Array;
    lmkBaryCoords: Float32Array;
    landmarkIndices: Int32Array;
  }> {
    const [faceIdx, baryCoords, indices] = await Promise.all([
      this.fetchBinary("mp_lmk_face_idx.bin"),
      this.fetchBinary("mp_lmk_bary_coords.bin"),
      this.fetchBinary("mp_landmark_indices.bin"),
    ]);
    return {
      lmkFaceIdx: new Uint32Array(faceIdx),
      lmkBaryCoords: new Float32Array(baryCoords),
      landmarkIndices: new Int32Array(indices),
    };
  }

  /**
   * Load FLAME vertex region masks (14 semantic regions).
   * Used for region-aware texture projection and head-body stitching.
   */
  async loadMasks(): Promise<Record<string, Int32Array>> {
    const maskNames = [
      'face', 'lips', 'nose', 'neck', 'scalp', 'forehead', 'boundary',
      'eye_region', 'left_eye_region', 'right_eye_region',
      'left_eyeball', 'right_eyeball', 'left_ear', 'right_ear',
    ];
    const masks: Record<string, Int32Array> = {};
    const results = await Promise.all(
      maskNames.map(name =>
        this.fetchBinary(`mask_${name}.bin`).catch(() => null)
      )
    );
    for (let i = 0; i < maskNames.length; i++) {
      if (results[i]) {
        masks[maskNames[i]] = new Int32Array(results[i]!);
      }
    }
    return masks;
  }

  private async fetchBinary(filename: string): Promise<ArrayBuffer> {
    const url = `${this.config.baseUrl}/${filename}`;

    // Check in-memory cache
    if (this.cache.has(url)) {
      return this.cache.get(url)!;
    }

    // Check Cache API (Service Worker cache)
    if (typeof caches !== "undefined") {
      const cache = await caches.open("flame-model-v1");
      const cached = await cache.match(url);
      if (cached) {
        const buffer = await cached.arrayBuffer();
        this.cache.set(url, buffer);
        return buffer;
      }
    }

    // Fetch from network
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to load FLAME data: ${filename} (${response.status})`);
    }
    const buffer = await response.arrayBuffer();

    // Store in Cache API for offline use
    if (typeof caches !== "undefined") {
      const cache = await caches.open("flame-model-v1");
      await cache.put(url, new Response(buffer.slice(0)));
    }

    this.cache.set(url, buffer);
    return buffer;
  }
}
