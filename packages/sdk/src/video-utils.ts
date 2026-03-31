/**
 * Video Utilities — SDK methods for video and chat avatar pipelines.
 *
 * Extends AvatarClient with methods for:
 *   - createAvatarFromVideo(videoFile) → P5
 *   - createAvatarFromChat(message, attachments) → P3/P4/P5/P6
 *   - startLiveCapture(videoElement) → P2
 */

import type { AvatarClient } from "./client";

// ─── Types ───────────────────────────────────────────────────

export interface ChatGenerateOptions {
  /** Text message/description (required) */
  message: string;
  /** For text-only: "instant" (Path A) or "visual" (Path B) */
  textPath?: "instant" | "visual";
  /** Photo attachments (optional) */
  photos?: Blob[];
  /** Video attachment (optional, max 30s, 100MB) */
  video?: Blob;
  /** Processing mode */
  mode?: string;
  /** Link to existing session */
  sessionId?: string;
  /** Progress callback */
  onProgress?: (progress: number, step: string) => void;
  /** Called when Path B returns candidate images for approval */
  onCandidates?: (candidates: CandidateImage[]) => void;
}

export interface CandidateImage {
  index: number;
  previewUrl: string;
  prompt: string;
}

export interface ChatGenerateResponse {
  jobId: string;
  status: string;
  pipeline: string;
  streamUrl: string;
  estimatedDurationMs: number;
}

export interface LiveCaptureSession {
  streamId: string;
  wsUrl: string;
  status: "connecting" | "tracking" | "converged" | "processing" | "complete";
}

// ─── Video Upload ────────────────────────────────────────────

/**
 * Create an avatar from a video file attachment.
 * Convenience wrapper around createAvatarFromChat with video-only input.
 *
 * @param client AvatarClient instance
 * @param videoFile Video Blob (.mp4, .webm)
 * @param options Additional options
 */
export async function createAvatarFromVideo(
  client: AvatarClient,
  videoFile: Blob,
  options: {
    message?: string;
    mode?: string;
    onProgress?: (progress: number, step: string) => void;
  } = {}
): Promise<ChatGenerateResponse> {
  return createAvatarFromChat(client, {
    message: options.message ?? "Generate avatar from video",
    video: videoFile,
    mode: options.mode,
    onProgress: options.onProgress,
  });
}

// ─── Unified Chat Generate ──────────────────────────────────

/**
 * Create an avatar from chat input (text + optional photos + optional video).
 *
 * Routes to the correct pipeline:
 *   - Text only → P3 (Mistral → FLAME or image gen → photo pipeline)
 *   - Text + photos → P4
 *   - Text + video → P5
 *   - Text + photos + video → P6
 *
 * @param client AvatarClient instance
 * @param options Chat generation options
 */
export async function createAvatarFromChat(
  client: AvatarClient,
  options: ChatGenerateOptions
): Promise<ChatGenerateResponse> {
  const formData = new FormData();
  formData.append("message", options.message);

  if (options.textPath) {
    formData.append("textPath", options.textPath);
  }
  if (options.mode) {
    formData.append("mode", options.mode);
  }
  if (options.sessionId) {
    formData.append("sessionId", options.sessionId);
  }

  // Attach photos
  if (options.photos) {
    for (const photo of options.photos) {
      formData.append("photos", photo);
    }
  }

  // Attach video
  if (options.video) {
    formData.append("video", options.video);
  }

  // POST multipart to /v1/chat/generate
  const response = await (client as any).request("POST", "/chat/generate", formData);

  const result = response as ChatGenerateResponse;

  // If progress callback provided, start SSE streaming
  if (options.onProgress && result.streamUrl) {
    // Fire and forget — stream progress events
    streamChatProgress(client, result.jobId, options.onProgress).catch(() => {});
  }

  return result;
}

/**
 * Select candidate images for Path B (visual text→avatar).
 *
 * @param client AvatarClient instance
 * @param jobId Job ID from createAvatarFromChat
 * @param selectedIndices Indices of selected candidates (0-3)
 */
export async function selectCandidates(
  client: AvatarClient,
  jobId: string,
  selectedIndices: number[]
): Promise<ChatGenerateResponse> {
  return (client as any).request("POST", `/chat/generate/${jobId}/select`, { selectedIndices });
}

// ─── Live Camera Capture ─────────────────────────────────────

/**
 * Start a live camera capture session for real-time avatar generation (P2).
 *
 * Uses SPARK adapter (client-side SMIRK encoding at 30fps) with server-side
 * frame accumulation and convergence detection.
 *
 * @param client AvatarClient instance
 * @returns Live capture session with WebSocket URL
 */
export async function startLiveCapture(
  client: AvatarClient
): Promise<LiveCaptureSession> {
  const response = await (client as any).request("POST", "/stream/start", { mode: "live_camera" });

  return {
    streamId: response.streamId,
    wsUrl: response.wsUrl,
    status: "connecting",
  };
}

// ─── SSE Progress ────────────────────────────────────────────

async function streamChatProgress(
  client: AvatarClient,
  jobId: string,
  onProgress: (progress: number, step: string) => void
): Promise<void> {
  // Reuse existing streamJob infrastructure from client.ts
  try {
    await (client as any).streamJob(jobId, {
      onProgress: (progress: number, step: string) => {
        onProgress(progress, step);
      },
    });
  } catch {
    // Non-fatal — progress streaming is best-effort
  }
}
