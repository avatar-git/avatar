/**
 * Cloudflare R2 Asset Loader — Fetch & Cache Static Assets
 *
 * Loads ONNX models, FLAME data, MetaHuman GLB templates,
 * garments, textures, and animations from Cloudflare R2.
 *
 * R2 Free Tier: 10GB storage, zero egress fees.
 * All assets cached via Cache API after first download.
 *
 * Asset budget (~81MB total, from plan):
 *   ONNX models (encoder + segmentation): ~25MB
 *   FLAME model data (ArrayBuffers):      ~15MB
 *   Body template GLBs (M/F/N):           ~6MB
 *   Default garments (20):                ~20MB
 *   Hair/shoes/accessories (25):          ~12MB
 *   Animations, HDR, LUT, textures:       ~3MB
 *
 * After first visit: 0 bytes downloaded (Service Worker cache).
 */

export interface R2LoaderConfig {
  /** R2 bucket public URL (e.g., https://assets.avatar.vercel.app) */
  baseUrl: string;
  /** Cache name for Cache API */
  cacheName?: string;
  /** Max cache size in bytes (default: 200MB) */
  maxCacheSize?: number;
}

export class R2AssetLoader {
  private config: Required<R2LoaderConfig>;
  private memoryCache = new Map<string, ArrayBuffer>();
  private loadingPromises = new Map<string, Promise<ArrayBuffer>>();

  constructor(config: R2LoaderConfig) {
    this.config = {
      cacheName: "avatar-assets-v1",
      maxCacheSize: 200 * 1024 * 1024, // 200MB
      ...config,
    };
  }

  /**
   * Load a binary asset (ONNX model, FLAME data, etc.)
   * @param path Asset path relative to baseUrl
   * @param expectedSHA256 Optional SHA-256 hex digest for integrity verification
   */
  async loadBinary(path: string, expectedSHA256?: string): Promise<ArrayBuffer> {
    const url = `${this.config.baseUrl}/${path}`;
    return this.fetchCached(url, expectedSHA256);
  }

  /** Load a GLB model */
  async loadGLB(path: string): Promise<ArrayBuffer> {
    return this.loadBinary(path);
  }

  /** Load a texture image as ImageBitmap */
  async loadImage(path: string): Promise<ImageBitmap> {
    const buffer = await this.loadBinary(path);
    const blob = new Blob([buffer]);
    return createImageBitmap(blob);
  }

  /** Load JSON metadata */
  async loadJSON<T = unknown>(path: string): Promise<T> {
    const buffer = await this.loadBinary(path);
    const text = new TextDecoder().decode(buffer);
    return JSON.parse(text);
  }

  /** Preload multiple assets in parallel */
  async preload(paths: string[]): Promise<void> {
    await Promise.all(paths.map(p => this.loadBinary(p)));
  }

  /** Check if an asset is already cached */
  async isCached(path: string): Promise<boolean> {
    const url = `${this.config.baseUrl}/${path}`;
    if (this.memoryCache.has(url)) return true;
    if (typeof caches === "undefined") return false;
    const cache = await caches.open(this.config.cacheName);
    const match = await cache.match(url);
    return match !== undefined;
  }

  /** Clear all cached assets */
  async clearCache(): Promise<void> {
    this.memoryCache.clear();
    if (typeof caches !== "undefined") {
      await caches.delete(this.config.cacheName);
    }
  }

  private async fetchCached(url: string, expectedSHA256?: string): Promise<ArrayBuffer> {
    // 1. In-memory cache (fastest — already verified at download time)
    if (this.memoryCache.has(url)) {
      return this.memoryCache.get(url)!;
    }

    // 2. Deduplicate concurrent requests for same URL
    if (this.loadingPromises.has(url)) {
      return this.loadingPromises.get(url)!;
    }

    const promise = this.doFetch(url, expectedSHA256);
    this.loadingPromises.set(url, promise);

    try {
      const buffer = await promise;
      this.memoryCache.set(url, buffer);
      return buffer;
    } finally {
      this.loadingPromises.delete(url);
    }
  }

  private async doFetch(url: string, expectedSHA256?: string): Promise<ArrayBuffer> {
    // 3. Cache API (persists across sessions — already verified at download time)
    if (typeof caches !== "undefined") {
      const cache = await caches.open(this.config.cacheName);
      const cached = await cache.match(url);
      if (cached) {
        return cached.arrayBuffer();
      }
    }

    // 4. Network fetch (first time only)
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to load asset: ${url} (${response.status})`);
    }
    const buffer = await response.arrayBuffer();

    // 5. Verify integrity before caching (only for network-fetched data)
    if (expectedSHA256 && typeof crypto !== "undefined" && crypto.subtle) {
      const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
      const hashArray = new Uint8Array(hashBuffer);
      const actual = Array.from(hashArray)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      if (actual !== expectedSHA256) {
        throw new Error(
          `Asset integrity check failed for ${url}: ` +
          `expected SHA-256 ${expectedSHA256.slice(0, 16)}…, ` +
          `got ${actual.slice(0, 16)}…`
        );
      }
    }

    // 6. Store in Cache API for offline (only after integrity passes)
    if (typeof caches !== "undefined") {
      const cache = await caches.open(this.config.cacheName);
      await cache.put(url, new Response(buffer.slice(0)));
    }

    return buffer;
  }
}

/**
 * Default asset paths on R2.
 * These match the export scripts output structure.
 */
export const R2_ASSET_PATHS = {
  // ONNX models
  decaCoarse: "models/deca_coarse_fp16.onnx",
  decaDetail: "models/deca_detail_fp16.onnx",
  faceSeg: "models/face_seg_fp16.onnx",
  audio2face: "models/audio2face.onnx",

  // FLAME model data
  flameVTemplate: "models/flame/v_template.bin",
  flameShapedirs: "models/flame/shapedirs.bin",
  flameExprdirs: "models/flame/exprdirs.bin",
  flamePosedirs: "models/flame/posedirs.bin",
  flameJRegressor: "models/flame/J_regressor.bin",
  flameLbsWeights: "models/flame/lbs_weights.bin",
  flameFaces: "models/flame/faces.bin",
  flameParents: "models/flame/parents.bin",
  flameMetadata: "models/flame/metadata.json",

  // Body templates
  bodyMale: "templates/body_male.glb",
  bodyFemale: "templates/body_female.glb",
  bodyNeutral: "templates/body_neutral.glb",

  // MetaHuman templates (created once with UE 5.7.4)
  metahumanMaleYoung: "metahuman-templates/template_male_young_01.glb",
  metahumanFemaleYoung: "metahuman-templates/template_female_young_01.glb",

  // FLAME→MetaHuman mapping
  flameToMetahumanMapping: "models/mapping.json",

  // Rendering assets
  hdrEnvironment: "textures/studio_hdr.hdr",
  lutTexture: "textures/lut_warm.png",
  haircapStripes: "textures/haircap_stripes.webp",

  // Default animation
  idleBreath: "animations/idle_breath.glb",
} as const;
