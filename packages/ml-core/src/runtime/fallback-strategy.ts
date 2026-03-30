/**
 * Device Capability Detection + Fallback Strategy
 *
 * Detects what the client device supports and selects the appropriate
 * quality tier and execution provider.
 *
 * Tiers:
 *   Tier 1: WebGPU — full ONNX inference + WebGPU rendering + compute shaders
 *   Tier 2: WebGL 2.0 — ONNX WASM fallback + WebGL rendering (10-20x slower inference)
 *   Tier 3: Basic — no ML inference, parametric editor only
 */

export interface DeviceCapability {
  /** Whether WebGPU is available */
  hasWebGPU: boolean;
  /** Whether WebGL 2.0 is available */
  hasWebGL2: boolean;
  /** Estimated GPU memory in MB (0 if unknown) */
  estimatedGPUMemoryMB: number;
  /** Number of logical CPU cores */
  cpuCores: number;
  /** Estimated device RAM in GB */
  deviceMemoryGB: number;
  /** Whether the device is mobile */
  isMobile: boolean;
  /** Selected quality tier */
  tier: 1 | 2 | 3;
  /** ONNX execution provider to use */
  onnxEP: "webgpu" | "webgl" | "wasm";
  /** Whether ML inference is available */
  canRunML: boolean;
  /** Reason for quality degradation, if any */
  degradationReason?: string | null;
}

/**
 * JSON-serializable subset of DeviceCapability for telemetry transmission.
 * Safe to send to server or include in SDK events (no GPU handles, no DOM refs).
 */
export interface DeviceCapabilitySummary {
  tier: 1 | 2 | 3;
  onnxEP: "webgpu" | "webgl" | "wasm";
  hasWebGPU: boolean;
  hasWebGL2: boolean;
  canRunML: boolean;
  deviceMemoryGB: number;
  cpuCores: number;
  estimatedGPUMemoryMB: number;
  isMobile: boolean;
}

/** Extract a JSON-serializable summary from DeviceCapability. */
export function toCapabilitySummary(cap: DeviceCapability): DeviceCapabilitySummary {
  return {
    tier: cap.tier,
    onnxEP: cap.onnxEP,
    hasWebGPU: cap.hasWebGPU,
    hasWebGL2: cap.hasWebGL2,
    canRunML: cap.canRunML,
    deviceMemoryGB: cap.deviceMemoryGB,
    cpuCores: cap.cpuCores,
    estimatedGPUMemoryMB: cap.estimatedGPUMemoryMB,
    isMobile: cap.isMobile,
  };
}

export class FallbackStrategy {
  /**
   * Detect device capabilities and select the best tier.
   */
  static async detect(): Promise<DeviceCapability> {
    const isMobile = /Android|iPhone|iPad|iPod/i.test(
      typeof navigator !== "undefined" ? navigator.userAgent : ""
    );

    const cpuCores = typeof navigator !== "undefined"
      ? navigator.hardwareConcurrency ?? 4
      : 4;

    const deviceMemoryGB = typeof navigator !== "undefined"
      ? (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4
      : 4;

    // Check WebGPU
    let hasWebGPU = false;
    let estimatedGPUMemoryMB = 0;
    if (typeof navigator !== "undefined" && "gpu" in navigator) {
      try {
        const adapter = await navigator.gpu.requestAdapter();
        if (adapter) {
          hasWebGPU = true;
          estimatedGPUMemoryMB = adapter.limits.maxBufferSize / (1024 * 1024);
        }
      } catch (err) {
        console.warn("[ML] WebGPU detection failed:", err instanceof Error ? err.message : err);
      }
    }

    // Check WebGL 2.0
    let hasWebGL2 = false;
    if (typeof document !== "undefined") {
      const canvas = document.createElement("canvas");
      hasWebGL2 = !!canvas.getContext("webgl2");
    }

    // Select tier
    let tier: 1 | 2 | 3;
    let onnxEP: "webgpu" | "webgl" | "wasm";
    let canRunML: boolean;

    if (hasWebGPU && deviceMemoryGB >= 4) {
      tier = 1;
      onnxEP = "webgpu";
      canRunML = true;
    } else if (hasWebGL2 && cpuCores >= 4) {
      tier = 2;
      onnxEP = "wasm"; // WebGL EP for ONNX is less mature than WASM
      canRunML = true;
    } else {
      tier = 3;
      onnxEP = "wasm";
      canRunML = false; // Too weak for ML — parametric editor only
    }

    // Emit fallback notification so UI can inform the user
    const degradationReason = tier === 1
      ? null
      : tier === 2
        ? `WebGPU unavailable (hasWebGPU=${hasWebGPU}, deviceMemory=${deviceMemoryGB}GB). Using WASM CPU fallback (10-20x slower).`
        : `Device too limited for ML inference (cpuCores=${cpuCores}, memory=${deviceMemoryGB}GB).`;

    if (typeof window !== "undefined" && degradationReason) {
      window.dispatchEvent(
        new CustomEvent("morphaze:ep-fallback", {
          detail: {
            selectedEP: onnxEP,
            preferredEP: "webgpu",
            tier,
            reason: degradationReason,
          },
        })
      );
    }

    return {
      hasWebGPU,
      hasWebGL2,
      estimatedGPUMemoryMB,
      cpuCores,
      deviceMemoryGB,
      isMobile,
      tier,
      onnxEP,
      canRunML,
      degradationReason,
    };
  }
}
