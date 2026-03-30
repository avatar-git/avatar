/**
 * GPU/ML Error Taxonomy — Typed error classes for ML pipeline failures.
 *
 * Replaces generic Error("string") with machine-classifiable errors.
 * Operators can distinguish GPU OOM from model corruption from network timeout.
 *
 * Usage:
 *   throw new ModelLoadError('det_10g', 'Network timeout after 30s');
 *   catch (err) { if (err instanceof GPUOutOfMemoryError) { ... } }
 */

/** Base class for all ML pipeline errors */
export class MLError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'MLError';
    this.code = code;
  }
}

/** WebGPU adapter request failed or returned null */
export class GPUAdapterError extends MLError {
  constructor(message = 'WebGPU adapter unavailable') {
    super('GPU_ADAPTER_UNAVAILABLE', message);
    this.name = 'GPUAdapterError';
  }
}

/** GPU ran out of memory during inference or model load */
export class GPUOutOfMemoryError extends MLError {
  constructor(modelName?: string) {
    super(
      'GPU_OUT_OF_MEMORY',
      modelName
        ? `GPU out of memory loading '${modelName}'`
        : 'GPU out of memory',
    );
    this.name = 'GPUOutOfMemoryError';
  }
}

/** ONNX model file failed to load (network, corruption, or format) */
export class ModelLoadError extends MLError {
  readonly modelName: string;

  constructor(modelName: string, reason: string) {
    super('MODEL_LOAD_FAILED', `Failed to load model '${modelName}': ${reason}`);
    this.name = 'ModelLoadError';
    this.modelName = modelName;
  }
}

/** Model file exists but is corrupted (bad header, truncated, hash mismatch) */
export class ModelCorruptionError extends MLError {
  readonly modelName: string;

  constructor(modelName: string, reason: string) {
    super('MODEL_CORRUPTED', `Model '${modelName}' is corrupted: ${reason}`);
    this.name = 'ModelCorruptionError';
    this.modelName = modelName;
  }
}

/** ONNX inference session.run() failed */
export class InferenceError extends MLError {
  readonly modelName: string;

  constructor(modelName: string, reason: string) {
    super('INFERENCE_FAILED', `Inference failed for '${modelName}': ${reason}`);
    this.name = 'InferenceError';
    this.modelName = modelName;
  }
}

/** Preferred execution provider unavailable; fell back to a lesser provider */
export class ProviderFallbackError extends MLError {
  readonly preferred: string;
  readonly actual: string;

  constructor(preferred: string, actual: string) {
    super(
      'PROVIDER_FALLBACK',
      `Execution provider '${preferred}' unavailable, fell back to '${actual}'`,
    );
    this.name = 'ProviderFallbackError';
    this.preferred = preferred;
    this.actual = actual;
  }
}

/** ONNX session creation failed (bad graph, unsupported ops, etc.) */
export class SessionInitError extends MLError {
  constructor(modelUrl: string, reason: string) {
    super('SESSION_INIT_FAILED', `Session init failed for ${modelUrl}: ${reason}`);
    this.name = 'SessionInitError';
  }
}
