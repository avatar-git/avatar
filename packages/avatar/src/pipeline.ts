/**
 * Avatar Pipeline — Main Orchestrator
 *
 * Coordinates the full photo-to-avatar flow:
 *   Photo → Face Detection → FLAME params → Mesh → Texture → Assembly → Render
 *
 * All heavy compute runs in Web Workers. Main thread only coordinates.
 * Total processing time: <1 second on WebGPU, <5 seconds on WebGL fallback.
 */

import type { FLAMEParams, FLAMEMesh } from "@morphaze/flame";
import type { ExecutionOrigin, EPSelectionEvent } from "@morphaze/ml-core";
import { loadManifest, getArtifactSHA256, getManifestRunId, getBrowserArtifacts } from "./manifest-loader";
import { MODEL_HASHES } from "./model-hashes";

export interface PipelineConfig {
  /** Base URL for ONNX models (Cloudflare R2) */
  modelsBaseUrl: string;
  /** Base URL for FLAME data (Cloudflare R2) */
  flameBaseUrl: string;
  /** Base URL for MetaHuman templates (Cloudflare R2) */
  templatesBaseUrl?: string;
  /** Quality tier (1=WebGPU full, 2=WebGL fallback, 3=basic) */
  tier?: 1 | 2 | 3;
}

export interface AvatarResult {
  /** FLAME parameters (for saving/replaying) */
  flameParams: FLAMEParams;
  /** Mesh vertices (5023 × 3) */
  vertices: Float32Array;
  /** Face indices (9976 × 3) */
  faces: Uint16Array;
  /** UV coordinates (5023 × 2) */
  uvs: Float32Array;
  /** Generated texture (RGBA, width × height × 4) */
  texture: Uint8Array;
  /** Texture dimensions */
  textureWidth: number;
  textureHeight: number;
  /** ARKit 52 blendshape weights */
  blendshapes: Map<string, number>;
  /** Processing time in ms */
  processingTimeMs: number;
  /** Execution provider origin for telemetry (e.g. "browser_webgpu", "browser_wasm") */
  executionOrigin?: ExecutionOrigin;
}

export class AvatarPipeline {
  private config: Required<PipelineConfig>;
  private mlWorker: Worker | null = null;
  private meshWorker: Worker | null = null;
  private initialized = false;

  /**
   * Last EP selection event received from the ML worker.
   * Populated asynchronously when the ONNX session selects an execution provider.
   * Consumers (telemetry, analytics) can read this after initialization.
   */
  executionOrigin: ExecutionOrigin | null = null;

  /**
   * Full EP selection details from the ML worker.
   * Includes preferred vs actual EP, whether a fallback occurred, and the model URL.
   */
  lastEPSelection: EPSelectionEvent | null = null;

  /** Optional callback invoked when the ML worker reports an EP selection. */
  onEPSelected: ((event: EPSelectionEvent) => void) | null = null;

  constructor(config: PipelineConfig) {
    this.config = {
      templatesBaseUrl: "",
      tier: 1,
      ...config,
    };
  }

  /**
   * Initialize the pipeline. Loads ONNX models and FLAME data.
   * Must be called once before createFromPhoto().
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;

    // Load model manifest for integrity verification (non-blocking if unavailable)
    await loadManifest(this.config.modelsBaseUrl).catch(() => null);
    const manifestRunId = getManifestRunId();
    if (manifestRunId) {
      console.log(`[PIPELINE] Model manifest loaded: ${manifestRunId}`);
    }

    // C-4 FIX: Build complete model hash map for ALL browser-tier models.
    // Merges pinned compile-time hashes with runtime manifest hashes.
    // Pinned hashes take precedence (supply chain defense-in-depth).
    const modelHashes: Record<string, string> = { ...MODEL_HASHES };
    const browserArtifacts = getBrowserArtifacts();
    for (const artifact of browserArtifacts) {
      // Only add manifest hashes for models not already pinned
      if (!modelHashes[artifact.filename] && artifact.sha256) {
        modelHashes[artifact.filename] = artifact.sha256;
      }
    }

    // Create Web Workers
    this.mlWorker = new Worker(
      new URL("@morphaze/workers/ml.worker", import.meta.url),
      { type: "module" }
    );
    this.meshWorker = new Worker(
      new URL("@morphaze/workers/mesh.worker", import.meta.url),
      { type: "module" }
    );

    // Listen for EP selection events from the ML worker.
    // This is a persistent listener (not removed after first message) because
    // the worker posts 'ep-selected' asynchronously during model loading.
    // The postToWorker one-shot handler would miss these messages.
    this.mlWorker.addEventListener("message", (event: MessageEvent) => {
      if (event.data?.type === "ep-selected") {
        const epEvent: EPSelectionEvent = {
          modelUrl: event.data.modelUrl,
          preferred: event.data.preferred,
          actual: event.data.actual,
          fallback: event.data.fallback,
          origin: event.data.origin,
        };
        this.executionOrigin = epEvent.origin;
        this.lastEPSelection = epEvent;
        this.onEPSelected?.(epEvent);
      }
    });

    // Initialize ML Worker (loads ONNX models with integrity verification)
    await this.postToWorker(this.mlWorker, {
      type: "init",
      config: {
        modelsBaseUrl: this.config.modelsBaseUrl,
        tier: this.config.tier,
        // C-4 FIX: Pass ALL pinned SHA256 hashes for model integrity verification.
        // Workers MUST verify every model download against these hashes.
        modelHashes,
      },
    });

    // Initialize Mesh Worker (loads FLAME data)
    await this.postToWorker(this.meshWorker, {
      type: "init",
      config: {
        flameBaseUrl: this.config.flameBaseUrl,
      },
    });

    this.initialized = true;
  }

  /**
   * Create an avatar from a photo.
   *
   * Full pipeline:
   * 1. Face detection (MediaPipe, ML Worker) — <50ms
   * 2. FLAME parameter prediction (ONNX, ML Worker) — ~100-200ms
   * 3. FLAME mesh construction (Math, Mesh Worker) — ~20-50ms
   * 4. Texture generation (ML Worker) — ~300-500ms
   * 5. Head-body assembly (Mesh Worker) — ~30ms
   *
   * @param photo Photo as ImageData (from canvas or file)
   * @returns Complete avatar result ready for Three.js rendering
   */
  async createFromPhoto(photo: ImageData): Promise<AvatarResult> {
    if (!this.initialized) {
      throw new Error("Pipeline not initialized. Call initialize() first.");
    }

    const startTime = performance.now();

    // Step 1: Face detection + FLAME param prediction (ML Worker)
    const mlResult = await this.postToWorker(this.mlWorker!, {
      type: "process-photo",
      photo: {
        data: photo.data.buffer,
        width: photo.width,
        height: photo.height,
      },
    }, [photo.data.buffer]);

    if (!mlResult.success) {
      throw new Error(`Face detection failed: ${mlResult.error}`);
    }

    const flameParams: FLAMEParams = {
      shape: new Float32Array(mlResult.shape as ArrayBuffer),
      expression: new Float32Array(mlResult.expression as ArrayBuffer),
      pose: new Float32Array(mlResult.pose as ArrayBuffer),
      camera: new Float32Array(mlResult.camera as ArrayBuffer),
      light: new Float32Array(mlResult.light as ArrayBuffer),
    };

    // Step 2: FLAME mesh construction + assembly (Mesh Worker)
    const meshResult = await this.postToWorker(this.meshWorker!, {
      type: "build-mesh",
      params: {
        shape: mlResult.shape,
        expression: mlResult.expression,
        pose: mlResult.pose,
      },
    });

    // Step 3: Texture generation (ML Worker)
    // Pass mesh UVs, faces, and face landmarks so the worker can run
    // real UV-space texture projection instead of a flat skin-tone stub.
    const textureResult = await this.postToWorker(this.mlWorker!, {
      type: "generate-texture",
      photo: {
        data: mlResult.faceRegionData,
        width: mlResult.faceRegionWidth,
        height: mlResult.faceRegionHeight,
      },
      flameParams: {
        camera: mlResult.camera,
      },
      meshData: {
        uvs: meshResult.uvs,
        faces: meshResult.faces,
        landmarks: mlResult.landmarks ?? null,
        landmarkCount: mlResult.landmarkCount ?? 0,
      },
    });

    const processingTimeMs = performance.now() - startTime;

    return {
      flameParams,
      vertices: new Float32Array(meshResult.vertices as ArrayBuffer),
      faces: new Uint16Array(meshResult.faces as ArrayBuffer),
      uvs: new Float32Array(meshResult.uvs as ArrayBuffer),
      texture: new Uint8Array(textureResult.texture as ArrayBuffer),
      textureWidth: textureResult.width as number,
      textureHeight: textureResult.height as number,
      blendshapes: new Map(Object.entries(meshResult.blendshapes as Record<string, number>)),
      processingTimeMs,
      executionOrigin: this.executionOrigin ?? undefined,
    };
  }

  /**
   * Dispose all resources (workers, GPU sessions, cached data).
   */
  dispose(): void {
    this.mlWorker?.terminate();
    this.meshWorker?.terminate();
    this.mlWorker = null;
    this.meshWorker = null;
    this.initialized = false;
  }

  /**
   * Send a message to a worker and wait for response.
   * Uses transferable objects for zero-copy buffer transfer.
   */
  private postToWorker(
    worker: Worker,
    message: Record<string, unknown>,
    transfer?: Transferable[]
  ): Promise<Record<string, unknown>> {
    return new Promise((resolve, reject) => {
      const handler = (event: MessageEvent) => {
        // Skip 'ep-selected' messages — they are handled by the persistent
        // listener installed in initialize(). Without this guard the one-shot
        // handler could resolve with the EP event instead of the actual response.
        if (event.data?.type === "ep-selected") return;

        worker.removeEventListener("message", handler);
        worker.removeEventListener("error", errorHandler);
        resolve(event.data);
      };
      const errorHandler = (event: ErrorEvent) => {
        worker.removeEventListener("message", handler);
        worker.removeEventListener("error", errorHandler);
        reject(new Error(event.message));
      };
      worker.addEventListener("message", handler);
      worker.addEventListener("error", errorHandler);
      worker.postMessage(message, transfer ?? []);
    });
  }
}
