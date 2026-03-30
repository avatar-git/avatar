declare module "@mediapipe/tasks-vision" {
  export class FaceLandmarker {
    static createFromOptions(
      vision: FilesetResolver,
      options: Record<string, unknown>
    ): Promise<FaceLandmarker>;
    detect(
      image: ImageData | HTMLVideoElement | HTMLCanvasElement
    ): FaceLandmarkerResult;
    detectForVideo(
      video: HTMLVideoElement,
      timestamp: number
    ): FaceLandmarkerResult;
    close(): void;
  }

  export class FilesetResolver {
    static forVisionTasks(wasmPath: string): Promise<FilesetResolver>;
  }

  export interface FaceLandmarkerResult {
    faceLandmarks: Array<
      Array<{ x: number; y: number; z: number; visibility?: number }>
    >;
    faceBlendshapes?: Array<{
      categories: Array<{ categoryName: string; score: number }>;
    }>;
    facialTransformationMatrixes?: Array<{ data: Float32Array }>;
  }
}
