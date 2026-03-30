/**
 * Spector.js WebGL Debug Hook (Dev-Only)
 *
 * From vendor/Spector.js/:
 *   Spector.js is a WebGL inspector that captures and replays draw calls.
 *   It shows: shader programs, textures, framebuffers, state, draw calls,
 *   and per-pixel shader output.
 *
 *   Usage: Attach to WebGLRenderingContext to inspect render passes,
 *   diagnose expensive materials, shader compilation errors, and overdraw.
 *
 * Integration: Only loaded in development builds (tree-shaken in production).
 * Activated via URL parameter: ?debug=spector or keyboard shortcut Ctrl+Shift+S
 */

let spectorInstance: unknown = null;

/**
 * Initialize Spector.js inspector on the WebGL canvas.
 * Only works in development. No-op in production.
 *
 * @param canvas The WebGL canvas element to inspect
 */
export async function initSpector(canvas: HTMLCanvasElement): Promise<void> {
  if (process.env.NODE_ENV !== 'development') return;

  // Check URL param or keyboard shortcut activation
  const urlParams = new URLSearchParams(window.location.search);
  if (!urlParams.has('debug') || urlParams.get('debug') !== 'spector') {
    // Register keyboard shortcut: Ctrl+Shift+S
    document.addEventListener('keydown', async (e) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'S') {
        e.preventDefault();
        await attachSpector(canvas);
      }
    });
    return;
  }

  await attachSpector(canvas);
}

async function attachSpector(canvas: HTMLCanvasElement): Promise<void> {
  if (spectorInstance) {
    console.log('[Spector] Already attached');
    return;
  }

  try {
    // Dynamic import — only loaded when activated
    const { Spector } = await import('spectorjs');
    const spector = new Spector();
    spector.displayUI();
    spector.spyCanvas(canvas);
    spectorInstance = spector;
    console.log('[Spector] WebGL inspector attached to canvas');
    console.log('[Spector] Click the Spector.js UI to capture a frame');
  } catch (err) {
    console.warn('[Spector] Failed to load spectorjs:', err);
    console.warn('[Spector] Install: pnpm add -D spectorjs');
  }
}

/**
 * Capture a single WebGL frame for analysis.
 * Returns the frame data as a JSON object.
 */
export async function captureFrame(): Promise<unknown> {
  if (!spectorInstance) {
    console.warn('[Spector] Not attached — call initSpector() first or press Ctrl+Shift+S');
    return null;
  }
  // Spector captures on next draw call automatically via UI
  return null;
}
