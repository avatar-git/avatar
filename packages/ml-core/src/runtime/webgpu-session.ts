/**
 * WebGPU Session Helper
 *
 * Manages WebGPU device/adapter lifecycle for ONNX Runtime and Three.js.
 * Both can share the same GPU device.
 */

export class WebGPUSession {
  private adapter: GPUAdapter | null = null;
  private device: GPUDevice | null = null;
  private _isAvailable: boolean | null = null;

  /**
   * Check if WebGPU is available on this device.
   */
  async isAvailable(): Promise<boolean> {
    if (this._isAvailable !== null) return this._isAvailable;

    if (typeof navigator === "undefined" || !("gpu" in navigator)) {
      this._isAvailable = false;
      return false;
    }

    try {
      this.adapter = await navigator.gpu.requestAdapter();
      this._isAvailable = this.adapter !== null;
    } catch {
      this._isAvailable = false;
    }

    return this._isAvailable;
  }

  /**
   * Get GPU device info for capability detection.
   */
  async getDeviceInfo(): Promise<{
    vendor: string;
    architecture: string;
    maxBufferSize: number;
    maxComputeWorkgroupsPerDimension: number;
  } | null> {
    if (!this.adapter) {
      await this.isAvailable();
    }
    if (!this.adapter) return null;

    const info = this.adapter.info;
    const limits = this.adapter.limits;

    return {
      vendor: info.vendor ?? "unknown",
      architecture: info.architecture ?? "unknown",
      maxBufferSize: limits.maxBufferSize,
      maxComputeWorkgroupsPerDimension: limits.maxComputeWorkgroupsPerDimension,
    };
  }

  /**
   * Request a GPU device for compute operations.
   */
  async getDevice(): Promise<GPUDevice | null> {
    if (this.device) return this.device;
    if (!this.adapter) {
      await this.isAvailable();
    }
    if (!this.adapter) return null;

    this.device = await this.adapter.requestDevice();
    return this.device;
  }

  /**
   * Release GPU resources.
   */
  destroy(): void {
    this.device?.destroy();
    this.device = null;
    this.adapter = null;
  }
}
