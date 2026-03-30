export { AvatarRenderer, type AvatarRenderConfig } from "./renderer";
export { IdleAnimator, type IdleConfig } from "./idle-animation";
export { AvatarAnimationController, type AnimationOptions } from "./animation-controller";
export { PostProcessingPipeline, type BloomConfig, type DoFConfig, type FilmGrainConfig, type VignetteConfig, type PostProcessingConfig } from "./post-processing";
export { createSkinMaterial, type SkinShaderConfig } from "./shaders/skin";
export { createHairMaterial } from "./shaders/hair";
export { createEyeMaterial, createEyeCorneaMaterial, type EyeShaderConfig } from "./shaders/eyes";
export { createLipMaterial, type LipShaderConfig } from "./shaders/lips";
export { createEyebrowMaterial, type EyebrowConfig, type EyebrowGrowthDirection } from "./shaders/eyebrows";
export { createCompositePass } from "./shaders/composite";
export {
  createToothMaterial,
  createGumMaterial,
  createTongueMaterial,
  createMouthInteriorMaterial,
} from "./shaders/teeth-material";
export {
  generateTeethGeometry,
  applyJawOpen,
  applyTonguePosition,
  type TeethConfig,
  type TeethResult,
} from "./teeth-generator";

// Export — BVH animation export
export { exportBVH, type BVHExportOptions } from "./bvh-exporter";

// Morphaze Pulse — Bio-reactive presence
export { PulseEffects, type PulseEffectsConfig } from "./pulse-effects";
export { PulseMapper, type PulseMapperConfig } from "./pulse-mapper";
export { PulseIdleDriver, type PulseIdleConfig } from "./pulse-idle";
export { PulseGlowEffect, type PulseGlowConfig } from "./shaders/pulse-glow";
export { createPulseSource, type PulseSource } from "./pulse-sources";
export { MockPulseSource } from "./pulse-sources/mock";
export { WebBluetoothPulseSource } from "./pulse-sources/web-bluetooth";
export {
  DEFAULT_PULSE_STATE,
  PULSE_PRESETS,
  type PulseState,
  type PulseSourceType,
  type PulsePreset,
  type PulseConsentPayload,
} from "./pulse-state";

// Export — Screenshot & Video Recording
export { captureScreenshot, downloadBlob, type ScreenshotConfig } from "./screenshot";
export { VideoRecorder, type VideoRecordConfig } from "./video-recorder";
