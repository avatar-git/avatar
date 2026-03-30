/**
 * Video Recording — REM-EXPORT-002
 *
 * Records a Three.js canvas to WebM/MP4 using the MediaRecorder API.
 * Captures the canvas stream at a configurable frame rate and bitrate,
 * then produces a single Blob when stopped.
 */

export interface VideoRecordConfig {
  /** Target frame rate (default: 30) */
  fps?: number;
  /** MIME type for recording (default: best available WebM codec) */
  mimeType?: string;
  /** Video bitrate in bits/sec (default: 8 Mbps) */
  videoBitsPerSecond?: number;
}

/**
 * Records video from an HTMLCanvasElement using the MediaRecorder API.
 *
 * Usage:
 * ```ts
 * const recorder = new VideoRecorder(canvas);
 * recorder.start({ fps: 30 });
 * // ... some time later
 * const blob = await recorder.stop();
 * downloadBlob(blob, 'avatar-recording.webm');
 * ```
 */
export class VideoRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private _isRecording = false;

  constructor(private canvas: HTMLCanvasElement) {}

  /**
   * Begin recording. If already recording this is a no-op.
   */
  start(config?: VideoRecordConfig): void {
    if (this._isRecording) return;

    const stream = this.canvas.captureStream(config?.fps ?? 30);

    const mimeType =
      config?.mimeType ??
      (MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm');

    this.mediaRecorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: config?.videoBitsPerSecond ?? 8_000_000,
    });

    this.chunks = [];

    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };

    // Collect data every 100ms for smoother chunk handling
    this.mediaRecorder.start(100);
    this._isRecording = true;
  }

  /**
   * Stop recording and return the video as a single Blob.
   * Resolves with an empty Blob if not currently recording.
   */
  stop(): Promise<Blob> {
    return new Promise((resolve) => {
      if (!this.mediaRecorder || !this._isRecording) {
        resolve(new Blob());
        return;
      }

      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.chunks, {
          type: this.mediaRecorder!.mimeType,
        });
        this._isRecording = false;
        resolve(blob);
      };

      this.mediaRecorder.stop();
    });
  }

  /** Whether a recording session is currently active. */
  get isRecording(): boolean {
    return this._isRecording;
  }
}
