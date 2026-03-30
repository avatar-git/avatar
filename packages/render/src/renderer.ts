/**
 * Avatar Renderer — Three.js WebGPU with Auto-Fallback
 *
 * Creates a Three.js scene optimized for avatar rendering:
 * - WebGPURenderer (auto-fallback to WebGL 2.0 via three/webgpu)
 * - HDR environment lighting (photo studio IBL)
 * - 3-point light setup
 * - Orbit camera controls
 * - Custom TSL materials for skin/hair/eyes
 * - Single-pass composite post-processing
 */

import {
  Scene,
  PerspectiveCamera,
  HemisphereLight,
  DirectionalLight,
  BufferGeometry,
  Float32BufferAttribute,
  Uint16BufferAttribute,
  Uint32BufferAttribute,
  Mesh,
  CanvasTexture,
  SRGBColorSpace,
  LinearSRGBColorSpace,
  Color,
  Clock,
  AnimationMixer,
  type WebGLRenderer,
  type AnimationClip,
  MeshPhysicalMaterial,
  type SkinnedMesh,
} from "three";

export interface AvatarRenderConfig {
  /** Canvas element to render to */
  canvas: HTMLCanvasElement;
  /** Canvas width */
  width?: number;
  /** Canvas height */
  height?: number;
  /** Background color */
  backgroundColor?: string;
  /** Enable anti-aliasing */
  antialias?: boolean;
  /** Device pixel ratio (defaults to window.devicePixelRatio) */
  pixelRatio?: number;
  /** Path to Draco WASM decoder files (default: CDN) */
  dracoDecoderPath?: string;
  /** Path to KTX2 transcoder files (default: CDN) */
  ktx2TranscoderPath?: string;
  /** Enable orbit camera controls (default: true) */
  enableOrbitControls?: boolean;
  /** Enable post-processing pipeline — bloom, film grain, vignette, tone mapping (default: true) */
  enablePostProcessing?: boolean;
}

export interface AvatarMeshData {
  vertices: Float32Array;
  faces: Uint16Array | Uint32Array;
  uvs: Float32Array;
  normals?: Float32Array;
  texture?: {
    data: Uint8Array;
    width: number;
    height: number;
  };
}

export class AvatarRenderer {
  private scene: Scene;
  private camera: PerspectiveCamera;
  private renderer: WebGLRenderer | null = null;
  private avatarMesh: Mesh | null = null;
  private animationFrameId: number | null = null;
  private clock: Clock = new Clock();
  private mixer: AnimationMixer | null = null;
  private orbitControls: any = null; // OrbitControls (dynamically imported)
  private postProcessing: import('./post-processing.js').PostProcessingPipeline | null = null;
  private dracoLoader: any = null;
  private ktx2Loader: any = null;
  private gltfLoader: any = null;

  constructor(private config: AvatarRenderConfig) {
    this.scene = new Scene();
    this.scene.background = new Color(config.backgroundColor ?? "#111111");

    const aspect = (config.width ?? 400) / (config.height ?? 500);
    this.camera = new PerspectiveCamera(45, aspect, 0.01, 100);
    this.camera.position.set(0, 0.1, 0.6);
    this.camera.lookAt(0, 0.05, 0);
  }

  /**
   * Initialize the renderer. Attempts WebGPU first, falls back to WebGL.
   */
  async initialize(): Promise<void> {
    // Try WebGPU renderer first
    let renderer: WebGLRenderer;

    try {
      // Dynamic import of WebGPU renderer (tree-shakeable)
      const { WebGPURenderer } = await import("three/webgpu");
      renderer = new WebGPURenderer({
        canvas: this.config.canvas,
        antialias: this.config.antialias ?? true,
      }) as unknown as WebGLRenderer;
      await (renderer as unknown as { init: () => Promise<void> }).init();
      console.log("[AvatarRenderer] Using WebGPU backend");
    } catch (webgpuError) {
      console.warn("[AvatarRenderer] WebGPU not available, falling back to WebGL:", webgpuError);
      // Emit event so UI can show notification to user
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("morphaze:renderer-fallback", {
          detail: { from: "webgpu", to: "webgl", reason: String(webgpuError) },
        }));
      }
      // Fallback to WebGL
      const { WebGLRenderer: WebGLR } = await import("three");
      renderer = new WebGLR({
        canvas: this.config.canvas,
        antialias: this.config.antialias ?? true,
        alpha: true,
      });
      console.log("[AvatarRenderer] Using WebGL backend (fallback)");
    }

    const w = this.config.width ?? 400;
    const h = this.config.height ?? 500;
    renderer.setSize(w, h);
    renderer.setPixelRatio(this.config.pixelRatio ?? (typeof window !== "undefined" ? window.devicePixelRatio : 1));
    renderer.outputColorSpace = SRGBColorSpace;

    this.renderer = renderer;
    this.setupLighting();
    await this.setupLoaders();
    if (this.config.enableOrbitControls !== false) {
      await this.setupOrbitControls();
    }
    if (this.config.enablePostProcessing !== false) {
      await this.initPostProcessing();
    }
  }

  /**
   * Initialize the post-processing pipeline (bloom, film grain, vignette, tone mapping).
   * Dynamically imports PostProcessingPipeline to keep the module tree-shakeable.
   */
  private async initPostProcessing(): Promise<void> {
    try {
      const { PostProcessingPipeline } = await import('./post-processing.js');
      this.postProcessing = new PostProcessingPipeline(
        this.renderer!,
        this.scene,
        this.camera,
        {
          bloom: { enabled: true, strength: 0.15, radius: 0.4, threshold: 0.85 },
          dof: { enabled: false }, // Disabled by default — user can enable for portrait shots
          filmGrain: { enabled: true, intensity: 0.03 },
          vignette: { enabled: true, intensity: 0.3 },
        },
      );
      await this.postProcessing.initialize();
      console.log('[AvatarRenderer] Post-processing pipeline active');
    } catch (err) {
      console.warn('[AvatarRenderer] Post-processing init failed (non-fatal):', err);
      this.postProcessing = null;
    }
  }

  /**
   * Setup Draco, KTX2, and GLTF loaders for compressed asset delivery.
   */
  private async setupLoaders(): Promise<void> {
    try {
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      const { DRACOLoader } = await import('three/addons/loaders/DRACOLoader.js');
      const { KTX2Loader } = await import('three/addons/loaders/KTX2Loader.js');

      this.dracoLoader = new DRACOLoader();
      this.dracoLoader.setDecoderPath(
        this.config.dracoDecoderPath ?? 'https://www.gstatic.com/draco/versioned/decoders/1.5.6/'
      );
      this.dracoLoader.setDecoderConfig({ type: 'wasm' }); // Use WASM for Web Worker decompression

      this.ktx2Loader = new KTX2Loader();
      this.ktx2Loader.setTranscoderPath(
        this.config.ktx2TranscoderPath ?? 'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/libs/basis/'
      );
      if (this.renderer) {
        this.ktx2Loader.detectSupport(this.renderer);
      }

      this.gltfLoader = new GLTFLoader();
      this.gltfLoader.setDRACOLoader(this.dracoLoader);
      this.gltfLoader.setKTX2Loader(this.ktx2Loader);

      console.log('[AvatarRenderer] Loaders ready: GLTF + Draco (WASM) + KTX2 (BasisU)');
    } catch (err) {
      console.warn('[AvatarRenderer] Loader setup failed (non-fatal):', err);
    }
  }

  /**
   * Setup OrbitControls for camera interaction (orbit, zoom, pan).
   */
  private async setupOrbitControls(): Promise<void> {
    try {
      const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
      this.orbitControls = new OrbitControls(this.camera, this.config.canvas);
      this.orbitControls.enableDamping = true;
      this.orbitControls.dampingFactor = 0.05;
      this.orbitControls.target.set(0, 0.05, 0);
      this.orbitControls.minDistance = 0.2;
      this.orbitControls.maxDistance = 3.0;
      this.orbitControls.enablePan = true;
      this.orbitControls.update();
      console.log('[AvatarRenderer] OrbitControls enabled (orbit, zoom, pan)');
    } catch (err) {
      console.warn('[AvatarRenderer] OrbitControls not available:', err);
    }
  }

  /**
   * Load a GLB file (supports Draco + KTX2 compressed assets).
   * Returns the loaded scene with AnimationMixer ready.
   */
  async loadGLB(url: string): Promise<{ scene: any; clips: AnimationClip[] }> {
    if (!this.gltfLoader) {
      throw new Error('GLTF loader not initialized. Call initialize() first.');
    }

    return new Promise((resolve, reject) => {
      this.gltfLoader.load(
        url,
        (gltf: any) => {
          // Remove old avatar
          if (this.avatarMesh) {
            this.scene.remove(this.avatarMesh);
            if (Array.isArray(this.avatarMesh.material)) {
              this.avatarMesh.material.forEach((m: any) => { m.map?.dispose(); m.dispose(); });
            } else {
              (this.avatarMesh.material as any).map?.dispose();
              (this.avatarMesh.material as any).dispose();
            }
            this.avatarMesh.geometry.dispose();
          }

          const root = gltf.scene;
          this.scene.add(root);
          this.avatarMesh = root;

          // Enable shadows + apply premium TSL shaders based on mesh part names
          root.traverse((child: any) => {
            if (child.isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;

              // Apply premium shaders if WebGPU is active
              const name = (child.name ?? '').toLowerCase();
              try {
                if (name.includes('head') || name.includes('face') || name.includes('skin') || name.includes('body')) {
                  // Import lazily to avoid breaking WebGL fallback
                  import('./shaders/skin.js').then(({ createSkinMaterial }) => {
                    const premiumMat = createSkinMaterial(child.material);
                    if (premiumMat) child.material = premiumMat;
                  }).catch(() => {}); // Keep original on failure
                } else if (name.includes('eye') || name.includes('cornea') || name.includes('sclera')) {
                  import('./shaders/eyes.js').then(({ createEyeMaterial }) => {
                    const premiumMat = createEyeMaterial(child.material);
                    if (premiumMat) child.material = premiumMat;
                  }).catch(() => {});
                } else if (name.includes('hair') || name.includes('scalp')) {
                  import('./shaders/hair.js').then(({ createHairMaterial }) => {
                    const premiumMat = createHairMaterial(child.material);
                    if (premiumMat) child.material = premiumMat;
                  }).catch(() => {});
                }
              } catch {
                // Graceful fallback: keep GLB's original material
              }

              // Set linear color space for ORM/normal maps
              if (child.material) {
                if (child.material.normalMap) child.material.normalMap.colorSpace = LinearSRGBColorSpace;
                if (child.material.roughnessMap) child.material.roughnessMap.colorSpace = LinearSRGBColorSpace;
                if (child.material.metalnessMap) child.material.metalnessMap.colorSpace = LinearSRGBColorSpace;
                if (child.material.aoMap) child.material.aoMap.colorSpace = LinearSRGBColorSpace;
              }
            }
          });

          // Setup AnimationMixer for body + face animations
          if (gltf.animations.length > 0) {
            this.mixer = new AnimationMixer(root);
          }

          console.log(`[AvatarRenderer] GLB loaded: ${gltf.animations.length} clips, Draco+KTX2 auto-decoded`);
          resolve({ scene: root, clips: gltf.animations });
        },
        undefined,
        (err: Error) => reject(err),
      );
    });
  }

  /**
   * Set up 3-point lighting + hemisphere ambient.
   * Matches Avaturn's photo studio lighting approach.
   */
  private setupLighting(): void {
    // Hemisphere ambient (sky + ground)
    const hemi = new HemisphereLight(0xffeedd, 0x223344, 0.6);
    this.scene.add(hemi);

    // Key light (main directional)
    const key = new DirectionalLight(0xffffff, 1.2);
    key.position.set(2, 3, 4);
    this.scene.add(key);

    // Fill light (softer, opposite side)
    const fill = new DirectionalLight(0xddeeff, 0.5);
    fill.position.set(-2, 1, 2);
    this.scene.add(fill);

    // Rim/back light
    const rim = new DirectionalLight(0xffffff, 0.4);
    rim.position.set(0, 2, -3);
    this.scene.add(rim);
  }

  /**
   * Load an avatar mesh into the scene (raw vertex data path).
   */
  loadAvatar(data: AvatarMeshData): void {
    // Remove existing avatar with full material + texture disposal
    if (this.avatarMesh) {
      this.scene.remove(this.avatarMesh);
      if (Array.isArray(this.avatarMesh.material)) {
        this.avatarMesh.material.forEach((m: any) => { m.map?.dispose(); m.dispose(); });
      } else {
        (this.avatarMesh.material as any).map?.dispose();
        (this.avatarMesh.material as any).dispose();
      }
      this.avatarMesh.geometry.dispose();
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(data.vertices, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(data.uvs, 2));

    if (data.normals) {
      geometry.setAttribute("normal", new Float32BufferAttribute(data.normals, 3));
    } else {
      geometry.computeVertexNormals();
    }

    // Set face indices
    if (data.faces instanceof Uint16Array) {
      geometry.setIndex(new Uint16BufferAttribute(data.faces, 1));
    } else {
      geometry.setIndex(new Uint32BufferAttribute(data.faces, 1));
    }

    // Create material (start with basic PBR, upgrade to TSL in Phase 2 integration)
    const material = new MeshPhysicalMaterial({
      color: 0xddbbaa,
      roughness: 0.6,
      metalness: 0.0,
      clearcoat: 0.1,
    });

    // Apply texture if provided
    if (data.texture) {
      const canvas = document.createElement("canvas");
      canvas.width = data.texture.width;
      canvas.height = data.texture.height;
      const ctx = canvas.getContext("2d")!;
      const imageData = ctx.createImageData(data.texture.width, data.texture.height);
      imageData.data.set(data.texture.data);
      ctx.putImageData(imageData, 0, 0);

      const tex = new CanvasTexture(canvas);
      tex.colorSpace = SRGBColorSpace;
      material.map = tex;
      material.needsUpdate = true;
    }

    this.avatarMesh = new Mesh(geometry, material);
    this.scene.add(this.avatarMesh);
  }

  /**
   * Start the render loop.
   */
  start(): void {
    if (this.animationFrameId !== null) return;

    const render = () => {
      this.animationFrameId = requestAnimationFrame(render);
      const delta = this.clock.getDelta();

      // Update animation mixer (body + face animations)
      this.mixer?.update(delta);

      // Update orbit controls (damping)
      this.orbitControls?.update();

      if (this.postProcessing) {
        this.postProcessing.render();
      } else {
        this.renderer?.render(this.scene, this.camera);
      }
    };
    render();
  }

  /** Get the animation mixer (for AvatarAnimationController). */
  getMixer(): AnimationMixer | null {
    return this.mixer;
  }

  /** Get the scene (for external manipulation). */
  getScene(): Scene {
    return this.scene;
  }

  /** Get the underlying WebGL renderer (for screenshot / video capture). */
  getRenderer(): WebGLRenderer | null {
    return this.renderer;
  }

  /** Get the active camera (for screenshot capture). */
  getCamera(): PerspectiveCamera {
    return this.camera;
  }

  /**
   * Stop the render loop.
   */
  stop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  /**
   * Update avatar morph targets (blendshapes).
   */
  updateMorphTargets(weights: Map<string, number>): void {
    if (!this.avatarMesh) return;
    const geo = this.avatarMesh.geometry;
    const morphDict = geo.morphAttributes;
    if (!morphDict.position) return;

    for (const [name, weight] of weights) {
      const idx = geo.userData.morphTargetNames?.indexOf(name);
      if (idx !== undefined && idx >= 0 && this.avatarMesh.morphTargetInfluences) {
        this.avatarMesh.morphTargetInfluences[idx] = weight;
      }
    }
  }

  /**
   * Resize the renderer.
   */
  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer?.setSize(width, height);
    this.postProcessing?.resize(width, height);
  }

  /**
   * Dispose all resources.
   */
  dispose(): void {
    this.stop();
    if (this.avatarMesh) {
      this.avatarMesh.geometry.dispose();
      if (Array.isArray(this.avatarMesh.material)) {
        this.avatarMesh.material.forEach((m: any) => { m.map?.dispose(); m.dispose(); });
      } else {
        (this.avatarMesh.material as any).map?.dispose();
        (this.avatarMesh.material as any).dispose();
      }
    }
    this.postProcessing?.dispose();
    this.postProcessing = null;
    this.dracoLoader?.dispose();
    this.ktx2Loader?.dispose();
    this.orbitControls?.dispose();
    this.mixer = null;
    this.renderer?.dispose();
  }
}
