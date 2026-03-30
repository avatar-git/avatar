/**
 * Secure Avatar Loader — Decrypt → Decompress → Skeleton-First Render
 *
 * Implements the full Deep Stack client-side pipeline:
 * 1. Fetch encrypted GLB from CDN
 * 2. XOR decrypt in Web Worker (off main thread) — #411
 * 3. Show skeleton wireframe instantly — #404
 * 4. Parse GLB with Draco + KTX2 decompression
 * 5. Apply per-part materials (skin/eye/hair)
 * 6. Reveal full textured model with fade-in — #410, #442
 *
 * Usage:
 *   const loader = new SecureAvatarLoader(renderer);
 *   const { scene, clips } = await loader.load(deliveryPayload);
 */

type Scene = import('three').Scene;
type Group = import('three').Group;
type AnimationClip = import('three').AnimationClip;

export interface DeliveryPayload {
  glbUrl: string;
  encryption: {
    method: string;
    xorKey: number;
    iv?: string;
  };
  metadata: {
    polyCount: number;
    drawCalls: number;
    morphTargets: number;
    fileSizeMB: number;
    animations: string[];
  };
}

export interface LoadResult {
  scene: Group;
  clips: AnimationClip[];
  loadTimeMs: number;
}

export class SecureAvatarLoader {
  private renderer: any; // AvatarRenderer
  private onProgress?: (stage: string, percent: number) => void;

  constructor(renderer: any, onProgress?: (stage: string, percent: number) => void) {
    this.renderer = renderer;
    this.onProgress = onProgress;
  }

  /**
   * Load a locally-generated GLB buffer (browser-native path).
   *
   * Skips fetch and decryption — the buffer is already a valid,
   * decrypted GLB. Applies the same GLB parsing, skeleton preview,
   * material processing, and progressive reveal as the remote path.
   *
   * Usage:
   *   const blob = await exporter.generateGLB();
   *   const buffer = await blob.arrayBuffer();
   *   const { scene, clips } = await loader.loadLocal(buffer);
   */
  async loadLocal(glbBuffer: ArrayBuffer): Promise<LoadResult> {
    const startTime = performance.now();

    // Verify glTF magic header (0x676C5446 = "glTF")
    this.onProgress?.('validating', 0.1);
    const magic = new Uint8Array(glbBuffer, 0, 4);
    if (magic[0] !== 0x67 || magic[1] !== 0x6C || magic[2] !== 0x54 || magic[3] !== 0x46) {
      throw new Error('Invalid GLB: missing glTF magic header');
    }

    // Parse GLB (Draco + KTX2 auto-decoded by registered loaders)
    this.onProgress?.('parsing', 0.4);
    const { scene, clips } = await this.parseGLB(glbBuffer);

    // Show skeleton wireframe immediately (#404)
    this.onProgress?.('skeleton', 0.7);
    this.showSkeletonFirst(scene);

    // Apply per-part materials + reveal
    this.onProgress?.('materials', 0.9);
    await this.applyMaterialsAndReveal(scene);

    this.onProgress?.('complete', 1.0);

    return {
      scene,
      clips,
      loadTimeMs: Math.round(performance.now() - startTime),
    };
  }

  async load(delivery: DeliveryPayload): Promise<LoadResult> {
    const startTime = performance.now();

    // Stage 1: Fetch encrypted binary from CDN
    this.onProgress?.('fetching', 0.1);
    const response = await fetch(delivery.glbUrl);
    if (!response.ok) throw new Error(`CDN fetch failed: ${response.status}`);
    const encryptedBuffer = await response.arrayBuffer();

    // Stage 2: XOR decrypt in Web Worker (off main thread)
    this.onProgress?.('decrypting', 0.3);
    const decryptedBuffer = await this.decryptInWorker(
      encryptedBuffer,
      delivery.encryption.xorKey,
    );

    // Verify glTF magic header (0x676C5446 = "glTF")
    const magic = new Uint8Array(decryptedBuffer, 0, 4);
    if (magic[0] !== 0x67 || magic[1] !== 0x6C || magic[2] !== 0x54 || magic[3] !== 0x46) {
      throw new Error('Decryption failed: invalid glTF magic header');
    }

    // Stage 3: Parse GLB (Draco + KTX2 auto-decoded by registered loaders)
    this.onProgress?.('parsing', 0.5);
    const { scene, clips } = await this.parseGLB(decryptedBuffer);

    // Stage 4: Show skeleton wireframe immediately (#404)
    this.onProgress?.('skeleton', 0.7);
    this.showSkeletonFirst(scene);

    // Stage 5: Apply per-part materials + reveal
    this.onProgress?.('materials', 0.9);
    await this.applyMaterialsAndReveal(scene);

    this.onProgress?.('complete', 1.0);

    return {
      scene,
      clips,
      loadTimeMs: Math.round(performance.now() - startTime),
    };
  }

  /**
   * Decrypt using Web Worker (zero-copy transfer, off main thread).
   * #411: Prevents UI stutter during 10-50MB decryption.
   */
  private decryptInWorker(buffer: ArrayBuffer, key: number): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
      try {
        const worker = new Worker(
          new URL('./decrypt-worker.ts', import.meta.url),
          { type: 'module' },
        );
        worker.onmessage = (e: MessageEvent) => {
          worker.terminate();
          resolve(e.data);
        };
        worker.onerror = (err) => {
          worker.terminate();
          // Fallback: decrypt on main thread if Worker fails
          resolve(this.decryptMainThread(buffer, key));
        };
        // Transfer buffer to worker (zero-copy)
        worker.postMessage({ buffer, key }, [buffer]);
      } catch {
        // Web Workers unavailable (e.g., SSR)
        resolve(this.decryptMainThread(buffer, key));
      }
    });
  }

  /** Fallback: main-thread XOR decrypt. */
  private decryptMainThread(buffer: ArrayBuffer, key: number): ArrayBuffer {
    const view = new Uint8Array(buffer);
    for (let i = 0; i < view.length; i++) view[i] ^= key;
    return view.buffer;
  }

  /** Parse decrypted GLB binary using the renderer's GLTF loader. */
  private parseGLB(buffer: ArrayBuffer): Promise<{ scene: Group; clips: AnimationClip[] }> {
    const loader = this.renderer.gltfLoader;
    if (!loader) throw new Error('GLTF loader not initialized');

    return new Promise((resolve, reject) => {
      loader.parse(buffer, '', (gltf: any) => {
        resolve({ scene: gltf.scene, clips: gltf.animations });
      }, reject);
    });
  }

  /**
   * #404: Show skeleton wireframe instantly while textures load.
   * Renders a green wireframe skeleton as immediate visual feedback.
   */
  private showSkeletonFirst(scene: Group): void {
    const THREE = require('three');

    // Hide all meshes initially
    scene.traverse((child: any) => {
      if (child.isMesh) child.visible = false;
    });

    // Show skeleton wireframe
    const helper = new THREE.SkeletonHelper(scene);
    helper.material.color.set(0x00ff88);
    helper.material.opacity = 0.6;
    helper.material.transparent = true;
    helper.name = '__skeleton_preview__';
    scene.add(helper);

    this.renderer.getScene().add(scene);
  }

  /**
   * #410 + #442: Apply materials and reveal textured model with fade.
   * Removes skeleton wireframe and shows final mesh.
   */
  private async applyMaterialsAndReveal(scene: Group): Promise<void> {
    // Apply per-part materials
    const { applyMetaHumanMaterials } = await import('./material-factory.js');
    applyMetaHumanMaterials(scene, {
      normalYFlip: true,
      generateMipmaps: true,
      anisotropyLevel: 4,
      envMapIntensity: 1.2,
    });

    // Small delay for texture GPU upload, then reveal
    await new Promise((r) => setTimeout(r, 100));

    // Reveal meshes, hide skeleton
    scene.traverse((child: any) => {
      if (child.isMesh) child.visible = true;
      if (child.name === '__skeleton_preview__') child.visible = false;
    });
  }
}
