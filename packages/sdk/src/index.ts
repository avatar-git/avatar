export { AvatarEditor, type AvatarEditorConfig } from "./AvatarEditor";
export { AvatarClient, AvatarAPIError, AvatarTimeoutError } from "./client";
export { MockAvatarClient } from "./mock-client";
export { AvatarBatchClient } from "./batch-client";
export { registerAvatarServiceWorker, generateServiceWorkerScript } from "./sw-loader";
export {
  ModelStore,
  selectVariant,
  detectCapabilities,
  computeSHA256,
  verifyModelIntegrity,
  validateManifest,
  ModelIntegrityError,
  ManifestVersionError,
  SUPPORTED_MANIFEST_MAJOR,
} from "./model-store";
export type {
  StoredModel,
  ManifestVersion,
  ManifestArtifact,
  ReleaseManifest,
  ModelPrecision,
  BrowserCapabilities as ModelBrowserCapabilities,
} from "./model-store";
export type {
  AvatarClientConfig,
  CreateSessionOptions,
  SessionResponse,
  JobResponse,
  AssetResponse,
  SDKEvent,
  ConformResponse,
  DeleteUserDataResponse,
  WebhookPayload,
  JobStep,
  JobQA,
  JobError,
  AssetQuality,
  OutputTierValue,
  ReasonCodeValue,
  SessionModeValue,
  UploadBatchOptions,
  UploadBatchResult,
  StreamCallbacks,
  WebhookConfig,
  AsyncJobResult,
  EmbeddingFrame,
  EmbeddingsReconstructOptions,
  BatchItem,
  BatchSubmitResult,
  BatchStatus,
  CacheCheckResult,
  PlatformConfig,
  TierConfig,
  ModeConfig,
  PlanConfig,
} from "./types";
export { OutputTier, ReasonCode, SessionMode } from "./types";
export type {
  AvatarSDKMessage,
  AvatarExportEvent,
  AvatarErrorEvent,
} from "./protocol";
