/**
 * XOR Decryption Web Worker — Runs off main thread to prevent UI stutter.
 *
 * Uses zero-copy ArrayBuffer transfer for maximum efficiency.
 * Handles MetaHuman GLB files up to 50MB without blocking the renderer.
 *
 * #411: Web Worker for decompression/decryption off main thread.
 */

self.onmessage = (e: MessageEvent) => {
  const { buffer, key } = e.data as { buffer: ArrayBuffer; key: number };
  const view = new Uint8Array(buffer);

  // XOR bit-flip (in-place on the transferred buffer)
  for (let i = 0; i < view.length; i++) {
    view[i] ^= key;
  }

  // Transfer buffer back (zero-copy — buffer ownership moves to main thread)
  (self as any).postMessage(view.buffer, [view.buffer]);
};
