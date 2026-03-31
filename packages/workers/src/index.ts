// Workers are loaded via `new Worker(new URL(...))` syntax.
// This file exports types only — workers run in separate threads.

export type MLWorkerMessage =
  | { type: "init"; config: { modelsBaseUrl: string; tier: number; modelHashes?: Record<string, string> } }
  | { type: "process-photo"; photo: { data: ArrayBuffer; width: number; height: number } }
  | {
      type: "generate-texture";
      photo: { data: ArrayBuffer; width: number; height: number };
      flameParams: { camera: ArrayBuffer };
      meshData?: {
        uvs: ArrayBuffer;
        faces: ArrayBuffer;
        landmarks?: ArrayBuffer | null;
        landmarkCount?: number;
      };
    };

export type MLWorkerResult =
  | { success: true; type: "init-complete" }
  | {
      success: true;
      type: "photo-processed";
      shape: ArrayBuffer;
      texture: ArrayBuffer;
      expression: ArrayBuffer;
      pose: ArrayBuffer;
      camera: ArrayBuffer;
      light: ArrayBuffer;
      faceRegionData: ArrayBuffer;
      faceRegionWidth: number;
      faceRegionHeight: number;
      landmarks: ArrayBuffer | null;
      landmarkCount: number;
      faceDetected: boolean;
      faceConfidence: number;
      headRotation: { pitch: number; yaw: number; roll: number } | null;
    }
  | {
      success: true;
      type: "texture-generated";
      texture: ArrayBuffer;
      width: number;
      height: number;
      coverage: number;
      projectionUsed: "real" | "diagnostic-fallback";
      fallbackReason?: string;
    }
  | { success: false; error: string };

export type MeshWorkerMessage =
  | { type: "init"; config: { flameBaseUrl: string } }
  | { type: "build-mesh"; params: { shape: ArrayBuffer; expression: ArrayBuffer; pose: ArrayBuffer } };
