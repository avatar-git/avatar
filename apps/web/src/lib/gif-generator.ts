/**
 * GIF turntable generator for avatar previews.
 *
 * Captures frames from a canvas element while rotating the avatar 360 degrees,
 * then encodes them into an animated GIF using gif.js (Worker-based encoder).
 */

export interface TurntableGIFOptions {
  /** Output width in pixels (default: 480) */
  width?: number;
  /** Output height in pixels (default: 480) */
  height?: number;
  /** Frames per second (default: 24) */
  fps?: number;
  /** Duration of a full rotation in seconds (default: 3) */
  duration?: number;
  /** Quality 1-30 — lower is better quality (default: 10) */
  quality?: number;
}

const DEFAULTS: Required<TurntableGIFOptions> = {
  width: 480,
  height: 480,
  fps: 24,
  duration: 3,
  quality: 10,
};

/**
 * Generates an animated GIF of an avatar rotating 360 degrees.
 *
 * @param canvas  The WebGL / 2D canvas rendering the avatar scene.
 * @param rotateCallback  Called with the current angle (0-360) so the caller
 *                        can update the scene rotation before each frame capture.
 * @param options  Output dimensions, framerate, and duration.
 * @returns A Blob containing the encoded GIF.
 */
export async function generateTurntableGIF(
  canvas: HTMLCanvasElement,
  rotateCallback: (angle: number) => void,
  options?: TurntableGIFOptions,
): Promise<Blob> {
  const opts = { ...DEFAULTS, ...options };
  const totalFrames = Math.round(opts.fps * opts.duration);
  const delay = Math.round(1000 / opts.fps);

  // Dynamic import to avoid SSR issues — gif.js ships its own Worker
  const GIF = (await import('gif.js')).default;

  const gif = new GIF({
    workers: 2,
    quality: opts.quality,
    width: opts.width,
    height: opts.height,
    workerScript: undefined, // gif.js resolves its own worker URL
  });

  // Capture each frame at an evenly spaced rotation angle
  for (let i = 0; i < totalFrames; i++) {
    const angle = (360 / totalFrames) * i;
    rotateCallback(angle);

    // Allow the renderer to paint the updated rotation
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    gif.addFrame(canvas, { copy: true, delay });
  }

  return new Promise<Blob>((resolve, reject) => {
    gif.on('finished', (blob: unknown) => resolve(blob as Blob));
    gif.on('error', (err: unknown) => reject(err));
    gif.render();
  });
}
