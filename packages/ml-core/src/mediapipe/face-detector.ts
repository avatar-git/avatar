/**
 * MediaPipe Face Landmark Detector — Browser WASM
 *
 * Detects 468 3D face landmarks in real-time from images.
 * Runs via WASM — works on both desktop and mobile.
 *
 * Used as Step 1 of the avatar pipeline:
 *   Photo → MediaPipe (468 landmarks) → FLAME param prediction → mesh
 */

export interface FaceLandmark {
  x: number;
  y: number;
  z: number;
}

export interface FaceDetectionResult {
  /** 468 face landmarks with x,y,z coordinates normalized [0,1] */
  landmarks: FaceLandmark[];
  /** Face bounding box [x, y, width, height] normalized */
  boundingBox: { x: number; y: number; width: number; height: number };
  /** Head rotation estimate [pitch, yaw, roll] in radians */
  headRotation: { pitch: number; yaw: number; roll: number };
  /** Confidence score [0, 1] */
  confidence: number;
}

export class FaceLandmarkDetector {
  private landmarker: unknown = null;
  private initialized = false;

  /**
   * Initialize MediaPipe FaceLandmarker.
   * Downloads the WASM runtime + model file (~5MB first time, cached after).
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;

    const vision = await import("@mediapipe/tasks-vision");
    const { FaceLandmarker, FilesetResolver } = vision;

    const wasmFileset = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
    );

    this.landmarker = await FaceLandmarker.createFromOptions(wasmFileset, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
        delegate: "GPU",
      },
      runningMode: "IMAGE",
      numFaces: 1,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
    });

    this.initialized = true;
  }

  /**
   * Detect face landmarks from an image.
   *
   * @param image HTMLImageElement, HTMLCanvasElement, or ImageData
   * @returns Face detection result with 468 landmarks, or null if no face found
   */
  async detect(
    image: HTMLImageElement | HTMLCanvasElement | OffscreenCanvas | ImageBitmap
  ): Promise<FaceDetectionResult | null> {
    if (!this.initialized || !this.landmarker) {
      throw new Error("FaceLandmarkDetector not initialized. Call initialize() first.");
    }

    const landmarker = this.landmarker as {
      detect: (image: unknown) => {
        faceLandmarks: Array<Array<{ x: number; y: number; z: number }>>;
        faceBlendshapes: Array<{ categories: Array<{ categoryName: string; score: number }> }>;
        facialTransformationMatrixes: Array<{ data: Float32Array }>;
      };
    };

    const result = landmarker.detect(image);

    if (!result.faceLandmarks || result.faceLandmarks.length === 0) {
      return null;
    }

    const landmarks = result.faceLandmarks[0];

    // Compute bounding box from landmarks
    let minX = 1, minY = 1, maxX = 0, maxY = 0;
    for (const lm of landmarks) {
      minX = Math.min(minX, lm.x);
      minY = Math.min(minY, lm.y);
      maxX = Math.max(maxX, lm.x);
      maxY = Math.max(maxY, lm.y);
    }

    // Estimate head rotation from transformation matrix
    let headRotation = { pitch: 0, yaw: 0, roll: 0 };
    if (result.facialTransformationMatrixes?.[0]) {
      const m = result.facialTransformationMatrixes[0].data;
      headRotation = extractEulerAngles(m);
    }

    // Derive confidence from blendshape detection quality.
    // MediaPipe FaceLandmarker doesn't expose a single detection score,
    // but blendshape categories each have a score [0,1]. The mean score
    // of the top blendshapes is a reliable proxy for detection confidence.
    // Falls back to landmark coverage ratio if blendshapes unavailable.
    let confidence = 0;
    const blendshapes = result.faceBlendshapes?.[0]?.categories;
    if (blendshapes && blendshapes.length > 0) {
      const scores = blendshapes.map((c) => c.score);
      const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
      // Scale: mean blendshape ~0.1-0.3 for good detection → map to 0.7-1.0 range
      confidence = Math.min(1.0, 0.5 + mean * 2.0);
    } else {
      // No blendshapes available — derive confidence from landmark coverage ratio
      confidence = result.faceLandmarks?.[0]
        ? Math.min(1.0, result.faceLandmarks[0].length / 468)
        : 0;
    }

    return {
      landmarks: landmarks.map((lm) => ({ x: lm.x, y: lm.y, z: lm.z })),
      boundingBox: {
        x: minX,
        y: minY,
        width: maxX - minX,
        height: maxY - minY,
      },
      headRotation,
      confidence,
    };
  }

  /**
   * Extract a face crop from the image using detected bounding box.
   * Returns ImageData of the cropped face region, padded to square.
   */
  static cropFace(
    canvas: HTMLCanvasElement | OffscreenCanvas,
    boundingBox: FaceDetectionResult["boundingBox"],
    targetSize: number = 224,
    padding: number = 0.3
  ): ImageData {
    const ctx = canvas.getContext("2d") as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D;
    if (!ctx) throw new Error("Cannot get 2d context from canvas");

    const w = canvas.width;
    const h = canvas.height;

    // Add padding around the face
    const cx = (boundingBox.x + boundingBox.width / 2) * w;
    const cy = (boundingBox.y + boundingBox.height / 2) * h;
    const faceSize = Math.max(boundingBox.width * w, boundingBox.height * h);
    const cropSize = faceSize * (1 + padding * 2);
    const halfCrop = cropSize / 2;

    // Clamp to image bounds
    const sx = Math.max(0, Math.floor(cx - halfCrop));
    const sy = Math.max(0, Math.floor(cy - halfCrop));
    const sw = Math.min(Math.floor(cropSize), w - sx);
    const sh = Math.min(Math.floor(cropSize), h - sy);

    // Draw cropped region to a temp canvas at target size
    const tempCanvas =
      typeof OffscreenCanvas !== "undefined"
        ? new OffscreenCanvas(targetSize, targetSize)
        : document.createElement("canvas");
    if ("width" in tempCanvas) {
      tempCanvas.width = targetSize;
      tempCanvas.height = targetSize;
    }
    const tempCtx = tempCanvas.getContext("2d") as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D;
    if (!tempCtx) throw new Error("Cannot get temp 2d context");

    tempCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, targetSize, targetSize);
    return tempCtx.getImageData(0, 0, targetSize, targetSize);
  }

  /**
   * Extract an aligned face crop using landmark-guided affine transformation.
   *
   * DECA was trained on aligned face crops — unaligned input produces wrong
   * shape/expression params. This method:
   * 1. Computes eye-to-eye angle from landmarks
   * 2. Centers the face on the midpoint between the eyes
   * 3. Rotates to make the eye line horizontal
   * 4. Scales so the face (with padding) fills the target size
   *
   * Uses Canvas 2D transform for sub-pixel accuracy and bilinear interpolation.
   *
   * @param canvas Source image as a canvas element
   * @param landmarks 468 MediaPipe face landmarks (normalized [0,1])
   * @param targetSize Output crop size (default 224 for DECA)
   * @param padding Fraction of face size to add as margin (default 0.3)
   * @returns Aligned face crop as ImageData at targetSize x targetSize
   */
  static cropFaceAligned(
    canvas: HTMLCanvasElement | OffscreenCanvas,
    landmarks: FaceLandmark[],
    targetSize: number = 224,
    padding: number = 0.3
  ): ImageData {
    const w = canvas.width;
    const h = canvas.height;

    // --- Step 1: Extract key landmarks in pixel coordinates ---
    // Left eye center (landmark 33), right eye center (landmark 263)
    const leftEye = { x: landmarks[33].x * w, y: landmarks[33].y * h };
    const rightEye = { x: landmarks[263].x * w, y: landmarks[263].y * h };

    // Nose tip (landmark 1) — used to determine face vertical extent
    const noseTip = { x: landmarks[1].x * w, y: landmarks[1].y * h };

    // --- Step 2: Compute alignment geometry ---
    // Angle between eyes (should be ~0 for frontal faces, non-zero for tilted)
    const dx = rightEye.x - leftEye.x;
    const dy = rightEye.y - leftEye.y;
    const angle = Math.atan2(dy, dx);

    // Inter-ocular distance — primary scale reference
    const eyeDist = Math.sqrt(dx * dx + dy * dy);

    // H-6 FIX: Guard against zero/tiny eye distance (degenerate landmarks)
    if (eyeDist < 1e-4) {
      return null as unknown as ImageData; // Caller's try/catch falls back to unaligned crop
    }

    // Face center: midpoint between eyes, shifted down toward nose
    const eyeCenter = {
      x: (leftEye.x + rightEye.x) / 2,
      y: (leftEye.y + rightEye.y) / 2,
    };
    // Shift center slightly toward nose tip for better vertical centering
    const faceCenterX = eyeCenter.x * 0.7 + noseTip.x * 0.3;
    const faceCenterY = eyeCenter.y * 0.7 + noseTip.y * 0.3;

    // Scale: the inter-ocular distance is ~30% of face width in DECA training data.
    // So face width ≈ eyeDist / 0.3, and we want targetSize to cover face + padding.
    const faceSize = eyeDist / 0.3;
    const cropSize = faceSize * (1 + padding * 2);
    const scale = targetSize / cropSize;

    // --- Step 3: Draw with affine transform ---
    const outCanvas =
      typeof OffscreenCanvas !== "undefined"
        ? new OffscreenCanvas(targetSize, targetSize)
        : document.createElement("canvas");
    outCanvas.width = targetSize;
    outCanvas.height = targetSize;

    const ctx = outCanvas.getContext("2d") as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D;
    if (!ctx) throw new Error("Cannot get 2d context for aligned crop");

    // Enable high-quality interpolation (bilinear/bicubic)
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    // Fill background with neutral gray (for out-of-bounds regions)
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, targetSize, targetSize);

    // Apply affine transform:
    // 1. Translate so face center is at origin
    // 2. Scale
    // 3. Rotate to make eyes horizontal
    // 4. Translate to canvas center
    const cos = Math.cos(-angle) * scale;
    const sin = Math.sin(-angle) * scale;

    // Canvas 2D transform: setTransform(a, b, c, d, e, f)
    // Maps (srcX, srcY) → (a*srcX + c*srcY + e, b*srcX + d*srcY + f)
    ctx.setTransform(
      cos,                    // a: horizontal scaling + rotation
      sin,                    // b: vertical skewing + rotation
      -sin,                   // c: horizontal skewing + rotation
      cos,                    // d: vertical scaling + rotation
      -faceCenterX * cos + faceCenterY * sin + targetSize / 2,  // e: x translation
      -faceCenterX * sin - faceCenterY * cos + targetSize / 2   // f: y translation
    );

    ctx.drawImage(canvas, 0, 0);

    // Reset transform before reading pixels
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    return ctx.getImageData(0, 0, targetSize, targetSize);
  }

  dispose(): void {
    if (this.landmarker && typeof (this.landmarker as { close?: () => void }).close === "function") {
      (this.landmarker as { close: () => void }).close();
    }
    this.landmarker = null;
    this.initialized = false;
  }
}

/** Extract pitch/yaw/roll from a 4x4 transformation matrix */
function extractEulerAngles(m: Float32Array): {
  pitch: number;
  yaw: number;
  roll: number;
} {
  // Rotation matrix elements (row-major 4x4)
  const r00 = m[0], r01 = m[1], r02 = m[2];
  const r10 = m[4], r11 = m[5], r12 = m[6];
  const r20 = m[8], r21 = m[9], r22 = m[10];

  const pitch = Math.asin(-r12);
  const yaw = Math.atan2(r02, r22);
  const roll = Math.atan2(r10, r11);

  return { pitch, yaw, roll };
}
