export {
  ONNXSessionManager,
  type ONNXSessionConfig,
  type EPSelectionEvent,
  type EPSelectionCallback,
  type ExecutionOrigin,
} from "./runtime/onnx-loader";
export {
  MLError,
  GPUAdapterError,
  GPUOutOfMemoryError,
  ModelLoadError,
  ModelCorruptionError,
  InferenceError,
  ProviderFallbackError,
  SessionInitError,
} from "./errors";
export { WebGPUSession } from "./runtime/webgpu-session";
export {
  FallbackStrategy,
  type DeviceCapability,
  type DeviceCapabilitySummary,
  toCapabilitySummary,
} from "./runtime/fallback-strategy";
export { DECACoarseEncoder, type DECACoarseOutput } from "./deca/coarse-encoder";
export { DECADetailDecoder } from "./deca/detail-decoder";
export { decomposeParams, composeParams, type FLAMEParamsRaw } from "./deca/param-decomposer";
export { FaceLandmarkDetector, type FaceDetectionResult, type FaceLandmark } from "./mediapipe/face-detector";
export { IdentityEncoder } from "./identity/identity-encoder";
export {
  TieredVerifier,
  type TieredVerificationConfig,
  type TieredVerificationResult,
  type VerificationTier,
} from "./identity/tiered-verification";
export {
  SPARKAdapter,
  SMIRK_MODEL_PATHS,
  type SPARKConfig,
  type SPARKTrackingFrame,
  type TrackingCallback,
} from "./tracking/spark-adapter";
export {
  computeIdentityMetrics,
  cosineSimilarity,
  DEFAULT_IDENTITY_CONFIG,
  type IdentityMetrics,
  type IdentityMetricsConfig,
} from "./identity-metrics";
export {
  FACE_REGIONS,
  buildApproximateRegionMap,
  buildRegionMapFromBiSeNet,
  getRegionRefinementWeights,
  getRegionSymmetryWeights,
  type SemanticRegion,
  type RegionDefinition,
  type BiSeNetRegionResult,
} from "./semantic-regions";
export {
  FaceParser,
  FACE_PARSE_CLASSES,
  SKIN_CLASSES,
  FACE_FEATURE_CLASSES,
  HAIR_CLASSES,
  OCCLUSION_CLASSES,
  type FaceParseClass,
  type FaceParseResult,
} from "./preprocessing/face-parser";
