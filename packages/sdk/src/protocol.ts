/**
 * Avatar SDK PostMessage Protocol
 *
 * Defines the message types exchanged between:
 * - Parent window (SDK consumer's app)
 * - Iframe (avatar editor embed at avatar.vercel.app/embed/avatar-editor)
 *
 * Protocol mirrors Avaturn's postMessage approach:
 * - source: "morphaze-avatar-sdk" (from iframe → parent)
 * - source: "morphaze-avatar-sdk-parent" (from parent → iframe)
 */

export interface AvatarSDKMessage {
  source: "morphaze-avatar-sdk" | "morphaze-avatar-sdk-parent";
  eventName: string;
  data?: unknown;
}

/** Fired when the avatar is exported (user clicks export or programmatic trigger) */
export interface AvatarExportEvent {
  /** GLB download URL (permanent, hosted on R2) */
  url: string;
  /** Base64-encoded GLB data (alternative to URL) */
  dataUrl?: string;
  /** Avatar ID */
  avatarId: string;
  /** FLAME parameters (for replaying/editing later) */
  flameParams?: {
    shape: number[];
    expression: number[];
    pose: number[];
  };
  /** File size in bytes */
  sizeBytes: number;
  /** Correlation ID — traces this export back to the originating session/request */
  correlationId?: string;
  /** Capture mode that produced this avatar */
  captureMode?: "quick" | "standard" | "ultra";
  /** Output tier */
  tier?: string;
  /** Timestamp of export */
  exportedAt?: string;
}

/** Fired when an error occurs */
export interface AvatarErrorEvent {
  /** Error code */
  code: "auth_error" | "load_error" | "export_error" | "scene_error";
  /** Human-readable error message */
  message: string;
}

/** All outgoing events (iframe → parent) */
export type SDKOutgoingEvent =
  | { eventName: "editor.loaded"; data: undefined }
  | { eventName: "avatar.exported"; data: AvatarExportEvent }
  | { eventName: "avatar.updated"; data: { avatarId: string } }
  | { eventName: "editor.error"; data: AvatarErrorEvent };

/** All outgoing events — ultra-fast pipeline additions */
export type SDKOutgoingEventV2 =
  | SDKOutgoingEvent
  | { eventName: "models.phase.loaded"; data: { phase: number; cached: boolean; durationMs: number } }
  | { eventName: "preview.mesh.ready"; data: { vertices: number; stage: string } }
  | { eventName: "capture.frame.processed"; data: { frameIndex: number; durationMs: number } };

/** All incoming commands (parent → iframe) */
export type SDKIncomingCommand =
  | { type: "trigger-export" }
  | { type: "set-expression"; expression: string; weight: number }
  | { type: "set-camera"; position: [number, number, number]; target: [number, number, number] }
  | { type: "set-hair-color"; color: string }
  | { type: "set-eye-color"; color: string }
  | { type: "set-skin-tone"; correction: number }
  | { type: "preload-models"; phase: number }
  | { type: "set-capture-mode"; mode: "quick" | "standard" | "ultra" };
