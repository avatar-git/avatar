/**
 * 4K Screenshot Capture — REM-EXPORT-001
 *
 * Captures a high-resolution screenshot from a Three.js renderer by temporarily
 * resizing to the target resolution, rendering a single frame, and converting
 * the canvas to a Blob. Original renderer state is fully restored afterward.
 */

import type { WebGLRenderer, Scene, PerspectiveCamera } from 'three';
import { Vector2 } from 'three';

export interface ScreenshotConfig {
  /** Output width in pixels (default: 3840 for 4K) */
  width?: number;
  /** Output height in pixels (default: 2160 for 4K) */
  height?: number;
  /** Transparent background (default: true) */
  alpha?: boolean;
  /** Image format (default: 'png') */
  format?: 'png' | 'jpeg' | 'webp';
  /** Quality 0-1 for jpeg/webp (default: 1.0) */
  quality?: number;
}

/**
 * Capture a high-resolution screenshot from a Three.js scene.
 *
 * Temporarily resizes the renderer to the requested resolution, renders one
 * frame, calls `toBlob()` on the canvas, then restores the original state.
 */
export async function captureScreenshot(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  config?: ScreenshotConfig,
): Promise<Blob> {
  const width = config?.width ?? 3840;
  const height = config?.height ?? 2160;
  const alpha = config?.alpha ?? true;
  const format = config?.format ?? 'png';
  const quality = config?.quality ?? 1.0;

  // Save original state
  const origSize = renderer.getSize(new Vector2());
  const origPixelRatio = renderer.getPixelRatio();
  const origBackground = scene.background;

  // Configure for capture
  renderer.setSize(width, height);
  renderer.setPixelRatio(1);
  if (alpha) scene.background = null;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);

  // Extract blob
  const blob = await new Promise<Blob>((resolve, reject) => {
    renderer.domElement.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas toBlob returned null'))),
      `image/${format}`,
      quality,
    );
  });

  // Restore original state
  renderer.setSize(origSize.x, origSize.y);
  renderer.setPixelRatio(origPixelRatio);
  scene.background = origBackground;
  camera.aspect = origSize.x / origSize.y;
  camera.updateProjectionMatrix();

  return blob;
}

/**
 * Trigger a browser download for a Blob.
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
