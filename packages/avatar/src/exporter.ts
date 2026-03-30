/**
 * Avatar GLB Exporter — Client-Side Export
 *
 * Exports the assembled avatar as a standard GLB file.
 * Uses Three.js GLTFExporter for the actual encoding.
 *
 * The exported GLB includes:
 * - Head + body mesh (stitched)
 * - Mixamo-compatible skeleton (53 bones)
 * - ARKit 52 blendshapes as morph targets
 * - PBR materials (diffuse, normal, roughness, AO)
 * - Texture maps embedded in GLB
 *
 * Compatible with: Unity (GLTFast), Unreal (5.1+), Blender, VRM apps
 */

export interface ExportConfig {
  /** Output format */
  format: "glb" | "gltf";
  /** Include morph targets (blendshapes) */
  includeMorphTargets?: boolean;
  /** Include skeleton */
  includeSkeleton?: boolean;
  /** Max texture resolution (downsample if larger) */
  maxTextureSize?: number;
  /** Include idle animation */
  includeAnimation?: boolean;
}

export interface ExportResult {
  /** GLB binary data */
  data: ArrayBuffer;
  /** File size in bytes */
  sizeBytes: number;
  /** MIME type */
  mimeType: string;
  /** Filename suggestion */
  filename: string;
}

export class AvatarExporter {
  /**
   * Export the current avatar scene as GLB.
   *
   * @param scene Three.js scene containing the avatar
   * @param config Export configuration
   * @returns GLB binary data + metadata
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async exportGLB(
    scene: any, // THREE.Scene — typed as any to avoid hard Three.js coupling
    config?: Partial<ExportConfig>,
    provenance?: {
      flameParams?: { shape: number[]; expression: number[]; pose: number[] };
      captureMode?: string;
      shapeParamsAreReal?: boolean;
    }
  ): Promise<ExportResult> {
    const opts: ExportConfig = {
      format: "glb",
      includeMorphTargets: true,
      includeSkeleton: true,
      maxTextureSize: 2048,
      includeAnimation: false,
      ...config,
    };

    // Inject provenance metadata into the scene's userData (GLB extras)
    // so downstream consumers can trace the export origin.
    if (!scene.userData) scene.userData = {};
    scene.userData.morphazeProvenance = {
      pipelineVersion: "0.1.0",
      meshTopology: "FLAME_5023",
      exportedAt: new Date().toISOString(),
      ...(provenance?.captureMode && { captureMode: provenance.captureMode }),
      ...(provenance?.flameParams && {
        flameParams: {
          shape: provenance.flameParams.shape,
          expression: provenance.flameParams.expression,
          pose: provenance.flameParams.pose,
        },
      }),
      ...(provenance?.shapeParamsAreReal !== undefined && {
        shapeParamsAreReal: provenance.shapeParamsAreReal,
      }),
    };

    // Dynamic import to avoid bundling Three.js GLTFExporter when not needed
    const { GLTFExporter } = await import("three/addons/exporters/GLTFExporter.js");
    const exporter = new GLTFExporter();

    return new Promise((resolve, reject) => {
      exporter.parse(
        scene,
        (result: ArrayBuffer | Record<string, unknown>) => {
          const buf = result as ArrayBuffer;
          resolve({
            data: buf,
            sizeBytes: buf.byteLength,
            mimeType: "model/gltf-binary",
            filename: `avatar_${Date.now()}.glb`,
          });
        },
        (error: unknown) => {
          reject(error instanceof Error ? error : new Error(String(error)));
        },
        {
          binary: opts.format === "glb",
          maxTextureSize: opts.maxTextureSize,
          includeCustomExtensions: true,
        }
      );
    });
  }

  /**
   * Trigger a file download in the browser.
   */
  static downloadBlob(data: ArrayBuffer, filename: string, mimeType: string): void {
    const blob = new Blob([data], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
}
