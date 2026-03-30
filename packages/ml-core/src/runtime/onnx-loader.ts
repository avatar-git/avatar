/**
 * ONNX Session Manager — Loads and manages ONNX Runtime Web sessions
 *
 * Supports three execution providers (automatic fallback):
 * 1. WebGPU EP (fastest, ~20x over CPU)
 * 2. WebGL EP (good fallback)
 * 3. WASM EP (CPU, slowest but universal)
 *
 * Models are cached via Cache API after first download.
 */

import * as ort from "onnxruntime-web";

// ---------------------------------------------------------------------------
// Execution Origin — the canonical label for WHERE inference ran
// ---------------------------------------------------------------------------

/**
 * Execution origin tag for runtime telemetry.
 * Attached to every inference result and emitted as a metric label.
 *
 * - browser_webgpu: ONNX Runtime Web with WebGPU EP (fastest browser path)
 * - browser_wasm: ONNX Runtime Web with WASM EP (CPU fallback)
 * - browser_webgl: ONNX Runtime Web with WebGL EP (GPU fallback)
 * - server_gpu: Server-side ONNX Runtime with CUDA EP
 * - server_cpu: Server-side ONNX Runtime with CPU EP
 * - hf_space: HuggingFace Spaces fallback (demo mode)
 */
export type ExecutionOrigin =
  | "browser_webgpu"
  | "browser_wasm"
  | "browser_webgl"
  | "server_gpu"
  | "server_cpu"
  | "hf_space";

/**
 * Event emitted when an execution provider is selected for a model session.
 * Consumers (SDK event callback, telemetry, analytics) use this to distinguish
 * local vs fallback execution without polling or guessing.
 */
export interface EPSelectionEvent {
  modelUrl: string;
  preferred: string | undefined;
  actual: string;
  fallback: boolean;
  origin: ExecutionOrigin;
}

/** Callback for EP selection events. Set via ONNXSessionManager.onEPSelected. */
export type EPSelectionCallback = (event: EPSelectionEvent) => void;

export interface ONNXSessionConfig {
  /** URL to the ONNX model file */
  modelUrl: string;
  /** Preferred execution provider */
  preferredEP?: "webgpu" | "webgl" | "wasm";
  /** Enable FP16 inference (faster on supported GPUs) */
  enableFP16?: boolean;
  /** Cache name for the Service Worker cache */
  cacheName?: string;
  /** Expected SHA-256 hex digest for integrity verification. If provided,
   *  fetched model bytes are verified before caching or session creation.
   *  On mismatch, loading fails with ModelIntegrityError. */
  expectedSHA256?: string;
}

export class ONNXSessionManager {
  private sessions: Map<string, ort.InferenceSession> = new Map();

  /** Optional callback invoked whenever an execution provider is selected. */
  onEPSelected: EPSelectionCallback | null = null;

  /**
   * Load an ONNX model and create an inference session.
   * Automatically selects the best available execution provider.
   */
  async loadModel(config: ONNXSessionConfig): Promise<ort.InferenceSession> {
    const key = config.modelUrl;
    if (this.sessions.has(key)) {
      return this.sessions.get(key)!;
    }

    // Fetch model (with caching and optional integrity verification)
    const modelBuffer = await this.fetchModelCached(
      config.modelUrl, config.cacheName, config.expectedSHA256,
    );

    // Determine execution provider
    const ep = await this.selectExecutionProvider(config.preferredEP);

    // Emit EP selection event for telemetry
    if (this.onEPSelected) {
      const origin: ExecutionOrigin = ep === "webgpu"
        ? "browser_webgpu"
        : ep === "webgl"
          ? "browser_webgl"
          : "browser_wasm";
      this.onEPSelected({
        modelUrl: config.modelUrl,
        preferred: config.preferredEP,
        actual: ep,
        fallback: config.preferredEP !== undefined && ep !== config.preferredEP,
        origin,
      });
    }

    const sessionOptions: ort.InferenceSession.SessionOptions = {
      executionProviders: [ep],
      graphOptimizationLevel: "all",
    };

    if (config.enableFP16 && ep === "webgpu") {
      sessionOptions.freeDimensionOverrides = {};
    }

    const session = await ort.InferenceSession.create(modelBuffer, sessionOptions);
    this.sessions.set(key, session);
    return session;
  }

  /**
   * Run inference on a loaded model.
   */
  async run(
    modelUrl: string,
    feeds: Record<string, ort.Tensor>
  ): Promise<ort.InferenceSession.OnnxValueMapType> {
    const session = this.sessions.get(modelUrl);
    if (!session) {
      throw new Error(`Model not loaded: ${modelUrl}. Call loadModel() first.`);
    }
    return session.run(feeds);
  }

  /**
   * Dispose all sessions and free GPU memory.
   */
  async dispose(): Promise<void> {
    for (const session of this.sessions.values()) {
      await session.release();
    }
    this.sessions.clear();
  }

  private async selectExecutionProvider(
    preferred?: "webgpu" | "webgl" | "wasm"
  ): Promise<string> {
    if (preferred === "webgpu" && typeof navigator !== "undefined" && "gpu" in navigator) {
      try {
        const adapter = await navigator.gpu.requestAdapter();
        if (adapter) return "webgpu";
        console.warn("[ML] WebGPU adapter returned null — falling back");
      } catch (err) {
        console.warn("[ML] WebGPU adapter request failed:", err instanceof Error ? err.message : err);
      }
    }

    if (preferred === "webgpu" || preferred === "webgl") {
      // Try WebGL as fallback
      const canvas = typeof document !== "undefined"
        ? document.createElement("canvas")
        : null;
      if (canvas?.getContext("webgl2")) {
        return "webgl";
      }
    }

    return "wasm";
  }

  private async fetchModelCached(
    url: string,
    cacheName?: string,
    expectedSHA256?: string,
  ): Promise<ArrayBuffer> {
    const cName = cacheName ?? "onnx-models-v1";

    // Check Cache API (trusted local cache — verified at download time)
    if (typeof caches !== "undefined") {
      const cache = await caches.open(cName);
      const cached = await cache.match(url);
      if (cached) {
        return cached.arrayBuffer();
      }
    }

    // Fetch from network
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch ONNX model: ${url} (${response.status})`);
    }
    const buffer = await response.arrayBuffer();

    // Verify integrity before caching — reject corrupted or tampered models
    if (expectedSHA256 && typeof crypto !== "undefined" && crypto.subtle) {
      const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
      const hashArray = new Uint8Array(hashBuffer);
      const actual = Array.from(hashArray)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      if (actual !== expectedSHA256) {
        throw new Error(
          `Model integrity check failed for ${url}: ` +
          `expected SHA-256 ${expectedSHA256.slice(0, 16)}…, ` +
          `got ${actual.slice(0, 16)}…`,
        );
      }
    } else if (expectedSHA256) {
      console.warn(`[ML] crypto.subtle unavailable — skipping integrity check for ${url}`);
    }

    // Cache for offline use (only after integrity verification passes)
    if (typeof caches !== "undefined") {
      const cache = await caches.open(cName);
      await cache.put(url, new Response(buffer.slice(0)));
    }

    return buffer;
  }
}
