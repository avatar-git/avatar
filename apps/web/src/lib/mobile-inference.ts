/**
 * Mobile GPU Inference — On-device DECA + MediaPipe for Tier A phones.
 *
 * Orchestrates the ML worker on mobile devices during QR capture flow.
 * On Tier A (WebGPU + >= 4GB RAM), runs DECA coarse inference on the phone
 * GPU and ships FLAME params alongside raw frames to the desktop.
 * On Tier B/C, skips inference and sends raw frames only.
 *
 * This is the mobile counterpart to useAvatarPipeline — but lighter:
 * only the DECA coarse encoder runs, no texture projection or mesh assembly.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type MobileInferenceTier = "full" | "lightweight" | "none";

export interface MobileInferenceResult {
  /** DECA coarse shape params (100 dims) — null if inference skipped. */
  shape: number[] | null;
  /** DECA coarse expression params (50 dims) — null if inference skipped. */
  expression: number[] | null;
  /** DECA coarse pose params (6 dims) — null if inference skipped. */
  pose: number[] | null;
  /** Whether on-device inference was used. */
  inferredOnDevice: boolean;
  /** Execution provider used (webgpu/wasm/none). */
  executionProvider: string;
  /** Inference time in ms (0 if skipped). */
  inferenceTimeMs: number;
}

export interface MobileDeviceProfile {
  tier: MobileInferenceTier;
  hasWebGPU: boolean;
  deviceMemoryGB: number;
  isMobile: boolean;
  userAgent: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Device Detection
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Detect the mobile device's GPU capabilities and decide inference tier.
 *
 * Tier A ("full"):        WebGPU + >= 4GB RAM → run DECA on-device
 * Tier B ("lightweight"): WebGL2 + >= 2GB RAM → run MediaPipe only (blendshapes)
 * Tier C ("none"):        Weak device → capture only, no ML
 */
export async function detectMobileProfile(): Promise<MobileDeviceProfile> {
  const ua = navigator.userAgent;
  const isMobile = /iPhone|iPad|iPod|Android|webOS|Mobile/i.test(ua);
  const deviceMemoryGB = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;

  // Check WebGPU
  let hasWebGPU = false;
  try {
    if ("gpu" in navigator) {
      const adapter = await (navigator as unknown as { gpu: { requestAdapter(): Promise<unknown | null> } }).gpu.requestAdapter();
      hasWebGPU = adapter != null;
    }
  } catch {
    hasWebGPU = false;
  }

  let tier: MobileInferenceTier;
  if (hasWebGPU && deviceMemoryGB >= 4) {
    tier = "full";
  } else if (deviceMemoryGB >= 2) {
    tier = "lightweight";
  } else {
    tier = "none";
  }

  return { tier, hasWebGPU, deviceMemoryGB, isMobile, userAgent: ua };
}

// ─────────────────────────────────────────────────────────────────────────────
// ML Worker Bridge (for mobile)
// ─────────────────────────────────────────────────────────────────────────────

let mlWorker: Worker | null = null;
let workerReady = false;
let workerInitPromise: Promise<void> | null = null;

/**
 * Initialize the ML worker for mobile inference.
 * Uses the same ml.worker.ts as the desktop pipeline.
 */
export async function initMobileInference(
  modelsBaseUrl: string,
  profile: MobileDeviceProfile,
): Promise<boolean> {
  if (profile.tier === "none") return false;

  try {
    // Create the ML worker
    mlWorker = new Worker(
      new URL("@morphaze/workers/ml.worker", import.meta.url),
      { type: "module" },
    );

    workerInitPromise = new Promise<void>((resolve, reject) => {
      if (!mlWorker) return reject(new Error("Worker not created"));

      const timeout = setTimeout(() => reject(new Error("Worker init timeout")), 30000);

      mlWorker.onmessage = (event: MessageEvent) => {
        if (event.data.type === "init-complete" && event.data.success) {
          clearTimeout(timeout);
          workerReady = true;
          resolve();
        } else if (!event.data.success && !workerReady) {
          clearTimeout(timeout);
          reject(new Error(event.data.error ?? "Worker init failed"));
        }
      };

      mlWorker.onerror = (err) => {
        clearTimeout(timeout);
        reject(err);
      };
    });

    // Send init message — tier 1 = WebGPU preferred
    mlWorker.postMessage({
      type: "init",
      config: {
        modelsBaseUrl,
        tier: profile.hasWebGPU ? 1 : 2,
      },
    });

    await workerInitPromise;
    return true;
  } catch (err) {
    console.warn("[mobile-inference] Init failed, falling back to capture-only:", err);
    terminateMobileInference();
    return false;
  }
}

/**
 * Run DECA coarse inference on a captured frame.
 * Returns FLAME params if inference succeeds, null fields if skipped/failed.
 */
export async function inferFromFrame(
  frameData: ArrayBuffer,
  width: number,
  height: number,
): Promise<MobileInferenceResult> {
  if (!mlWorker || !workerReady) {
    return {
      shape: null,
      expression: null,
      pose: null,
      inferredOnDevice: false,
      executionProvider: "none",
      inferenceTimeMs: 0,
    };
  }

  const startTime = performance.now();

  return new Promise<MobileInferenceResult>((resolve) => {
    const timeout = setTimeout(() => {
      resolve({
        shape: null,
        expression: null,
        pose: null,
        inferredOnDevice: false,
        executionProvider: "timeout",
        inferenceTimeMs: performance.now() - startTime,
      });
    }, 10000); // 10s timeout for mobile inference

    const handler = (event: MessageEvent) => {
      const msg = event.data;
      if (msg.type === "photo-processed" || msg.success === true) {
        clearTimeout(timeout);
        mlWorker?.removeEventListener("message", handler);

        const inferenceTimeMs = performance.now() - startTime;

        if (msg.success && msg.shape) {
          resolve({
            shape: Array.from(msg.shape as Float32Array),
            expression: Array.from(msg.expression as Float32Array),
            pose: Array.from(msg.pose as Float32Array),
            inferredOnDevice: true,
            executionProvider: msg.executionProvider ?? "unknown",
            inferenceTimeMs,
          });
        } else {
          resolve({
            shape: null,
            expression: null,
            pose: null,
            inferredOnDevice: false,
            executionProvider: "failed",
            inferenceTimeMs,
          });
        }
      }
    };

    mlWorker!.addEventListener("message", handler);

    // Send photo to worker — transfer the buffer for zero-copy
    mlWorker!.postMessage(
      { type: "process-photo", photo: { data: frameData, width, height } },
      [frameData],
    );
  });
}

/**
 * Clean up the ML worker when capture is complete.
 */
export function terminateMobileInference(): void {
  if (mlWorker) {
    mlWorker.terminate();
    mlWorker = null;
  }
  workerReady = false;
  workerInitPromise = null;
}
