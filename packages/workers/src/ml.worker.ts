/**
 * ML Pipeline Worker
 *
 * Runs in a dedicated Web Worker thread:
 * - MediaPipe Face Mesh (468 landmarks, WASM)
 * - ONNX Runtime Web (DECA encoder, face segmentation)
 * - Texture projection
 *
 * Keeps the main thread free for rendering at 60fps.
 */

import {
  ONNXSessionManager,
  type EPSelectionEvent,
  FaceLandmarkDetector,
  type FaceDetectionResult,
  type FaceLandmark,
} from "@morphaze/ml-core";
import { TextureProjector, type ProjectionResult } from "@morphaze/avatar";

// Worker state
let sessionManager: ONNXSessionManager | null = null;
let faceDetector: FaceLandmarkDetector | null = null;
let textureProjector: TextureProjector | null = null;
let initialized = false;

// Model URLs (set during init)
let coarseModelUrl = "";

// Cached detection result for use across message handlers
let lastDetection: FaceDetectionResult | null = null;

/**
 * Handle messages from the main thread.
 */
self.onmessage = async (event: MessageEvent) => {
  const { type, ...data } = event.data;

  try {
    switch (type) {
      case "init":
        await handleInit(data.config);
        break;
      case "process-photo":
        await handleProcessPhoto(data.photo);
        break;
      case "generate-texture":
        await handleGenerateTexture(data.photo, data.flameParams, data.meshData);
        break;
      default:
        self.postMessage({ success: false, error: `Unknown message type: ${type}` });
    }
  } catch (error) {
    self.postMessage({
      success: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};

async function handleInit(config: {
  modelsBaseUrl: string;
  tier: number;
  modelHashes?: Record<string, string>;
}) {
  sessionManager = new ONNXSessionManager();

  // Wire execution provider telemetry — post EP selection events to main thread
  // so the pipeline can track which EP was actually used (WebGPU, WebGL, or WASM)
  sessionManager.onEPSelected = (event: EPSelectionEvent) => {
    self.postMessage({
      type: 'ep-selected',
      modelUrl: event.modelUrl,
      preferred: event.preferred,
      actual: event.actual,
      fallback: event.fallback,
      origin: event.origin,
    });
  };

  const coarseFilename = 'deca_coarse_fp16.onnx';
  coarseModelUrl = `${config.modelsBaseUrl}/${coarseFilename}`;

  // Load the coarse encoder model with optional integrity verification
  const expectedSHA256 = config.modelHashes?.[coarseFilename];
  await sessionManager.loadModel({
    modelUrl: coarseModelUrl,
    preferredEP: config.tier === 1 ? "webgpu" : "wasm",
    enableFP16: true,
    expectedSHA256,
  });

  // Initialize MediaPipe face detector for real face detection
  faceDetector = new FaceLandmarkDetector();
  try {
    await faceDetector.initialize();
  } catch (err) {
    // MediaPipe may fail in some worker environments (e.g., no GPU delegate).
    // Log warning and continue — we'll fall back to center-crop in handleProcessPhoto.
    console.warn(
      "[ml.worker] MediaPipe FaceLandmarkDetector initialization failed, " +
      "will fall back to center-crop:",
      err instanceof Error ? err.message : err
    );
    faceDetector = null;
  }

  // Initialize texture projector (reusable across calls)
  textureProjector = new TextureProjector({ width: 512, height: 512 });

  initialized = true;
  self.postMessage({ success: true, type: "init-complete" });
}

/**
 * Create an OffscreenCanvas from raw RGBA pixel data.
 * Used to convert the ArrayBuffer photo into a drawable surface
 * that MediaPipe and cropFaceAligned can work with.
 */
function pixelsToOffscreenCanvas(
  data: ArrayBuffer,
  width: number,
  height: number
): OffscreenCanvas {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Cannot get 2d context from OffscreenCanvas");
  const imageData = new ImageData(new Uint8ClampedArray(data), width, height);
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/**
 * Center-crop fallback: takes the center square of the image and resizes to targetSize.
 * This is the existing behavior when face detection is unavailable.
 */
function centerCropFallback(
  pixels: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  targetSize: number
): ImageData {
  const canvas = new OffscreenCanvas(targetSize, targetSize);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Cannot get 2d context for center-crop fallback");

  // Create source canvas — ensure the buffer is a plain ArrayBuffer for ImageData compat
  const srcCanvas = new OffscreenCanvas(srcWidth, srcHeight);
  const srcCtx = srcCanvas.getContext("2d");
  if (!srcCtx) throw new Error("Cannot get 2d context for source canvas");
  const srcData = new Uint8ClampedArray(new ArrayBuffer(pixels.byteLength));
  srcData.set(pixels);
  srcCtx.putImageData(new ImageData(srcData, srcWidth, srcHeight), 0, 0);

  // Center square crop
  const minDim = Math.min(srcWidth, srcHeight);
  const sx = Math.floor((srcWidth - minDim) / 2);
  const sy = Math.floor((srcHeight - minDim) / 2);

  ctx.drawImage(srcCanvas, sx, sy, minDim, minDim, 0, 0, targetSize, targetSize);
  return ctx.getImageData(0, 0, targetSize, targetSize);
}

async function handleProcessPhoto(photo: {
  data: ArrayBuffer;
  width: number;
  height: number;
}) {
  if (!initialized || !sessionManager) {
    throw new Error("Worker not initialized");
  }

  const size = 224;
  const pixels = new Uint8ClampedArray(photo.data);

  // --- Stub #1: Real face detection via MediaPipe ---
  let detection: FaceDetectionResult | null = null;
  let alignedCrop: ImageData | null = null;
  let faceRegionCrop: ImageData | null = null;

  if (faceDetector) {
    try {
      // Create an OffscreenCanvas from the raw pixel data for MediaPipe
      const sourceCanvas = pixelsToOffscreenCanvas(photo.data, photo.width, photo.height);

      // Create an ImageBitmap for MediaPipe detection (it accepts ImageBitmap)
      const bitmap = sourceCanvas.transferToImageBitmap();
      detection = await faceDetector.detect(bitmap);

      if (detection && detection.landmarks.length > 0) {
        // Get aligned crop for DECA (224x224, landmark-guided affine transform)
        // Re-create the source canvas since transferToImageBitmap consumed it
        const cropCanvas = pixelsToOffscreenCanvas(photo.data, photo.width, photo.height);
        alignedCrop = FaceLandmarkDetector.cropFaceAligned(
          cropCanvas,
          detection.landmarks,
          size,
          0.3
        );

        // Also extract the face region (unaligned, larger) for texture projection.
        // Uses the bounding box with generous padding so the full face is captured.
        const regionCanvas = pixelsToOffscreenCanvas(photo.data, photo.width, photo.height);
        faceRegionCrop = FaceLandmarkDetector.cropFace(
          regionCanvas,
          detection.boundingBox,
          512,  // Larger crop for texture projection
          0.4   // More padding for texture coverage
        );

        // Cache detection for potential use in generate-texture
        lastDetection = detection;
      } else {
        console.warn("[ml.worker] No face detected by MediaPipe, falling back to center-crop");
      }
    } catch (err) {
      console.warn(
        "[ml.worker] Face detection failed, falling back to center-crop:",
        err instanceof Error ? err.message : err
      );
    }
  }

  // Fallback: if no aligned crop was produced, use center-crop of the full photo
  if (!alignedCrop) {
    alignedCrop = centerCropFallback(pixels, photo.width, photo.height, size);
    lastDetection = null;
  }

  // If no face region crop was produced, use center-crop at 512px
  if (!faceRegionCrop) {
    faceRegionCrop = centerCropFallback(pixels, photo.width, photo.height, 512);
  }

  // Preprocess aligned crop: RGBA HWC -> RGB CHW normalized [0,1]
  const inputData = new Float32Array(3 * size * size);
  const cropData = alignedCrop.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const srcIdx = (y * size + x) * 4;
      inputData[0 * size * size + y * size + x] = cropData[srcIdx] / 255;
      inputData[1 * size * size + y * size + x] = cropData[srcIdx + 1] / 255;
      inputData[2 * size * size + y * size + x] = cropData[srcIdx + 2] / 255;
    }
  }

  // Run DECA coarse encoder
  const { Tensor } = await import("onnxruntime-web");
  const inputTensor = new Tensor("float32", inputData, [1, 3, size, size]);
  const results = await sessionManager.run(coarseModelUrl, { input: inputTensor });

  // Decompose output (236 dims for FLAME)
  const outputKey = Object.keys(results)[0];
  const params = results[outputKey].data as Float32Array;

  // FLAME param layout: shape(100) + tex(50) + exp(50) + pose(6) + cam(3) + light(27)
  const shape = params.slice(0, 100);
  const texture = params.slice(100, 150);
  const expression = params.slice(150, 200);
  const pose = params.slice(200, 206);
  const camera = params.slice(206, 209);
  const light = params.slice(209, 236);

  // --- Stub #2: Return real face region crop instead of full photo ---
  // Serialize face region crop as transferable ArrayBuffer
  const faceRegionBuffer = faceRegionCrop.data.buffer.slice(0);

  // Serialize landmarks if available (for texture projection)
  const landmarksArray = detection
    ? new Float32Array(detection.landmarks.flatMap(lm => [lm.x, lm.y, lm.z]))
    : null;

  const transferList: ArrayBuffer[] = [
    shape.buffer,
    texture.buffer,
    expression.buffer,
    pose.buffer,
    camera.buffer,
    light.buffer,
    faceRegionBuffer,
  ];
  if (landmarksArray) {
    transferList.push(landmarksArray.buffer);
  }

  self.postMessage({
    success: true,
    type: "photo-processed",
    shape: shape.buffer,
    texture: texture.buffer,
    expression: expression.buffer,
    pose: pose.buffer,
    camera: camera.buffer,
    light: light.buffer,
    faceRegionData: faceRegionBuffer,
    faceRegionWidth: faceRegionCrop.width,
    faceRegionHeight: faceRegionCrop.height,
    // New: landmarks for texture projection (null if detection failed)
    landmarks: landmarksArray ? landmarksArray.buffer : null,
    landmarkCount: detection ? detection.landmarks.length : 0,
    // New: detection metadata
    faceDetected: detection !== null,
    faceConfidence: detection?.confidence ?? 0,
    headRotation: detection?.headRotation ?? null,
  }, {
    transfer: transferList,
  });
}

async function handleGenerateTexture(
  photo: { data: ArrayBuffer; width: number; height: number },
  flameParams: { camera: ArrayBuffer },
  meshData?: {
    uvs: ArrayBuffer;
    faces: ArrayBuffer;
    landmarks?: ArrayBuffer | null;
    landmarkCount?: number;
  }
) {
  // --- Stub #3: Real texture projection ---
  const textureSize = 512;
  const cameraParams = new Float32Array(flameParams.camera);

  // If we have mesh data and landmarks, use real TextureProjector
  if (textureProjector && meshData?.uvs && meshData?.faces && meshData?.landmarks && meshData.landmarkCount) {
    try {
      const uvCoords = new Float32Array(meshData.uvs);
      const faceIndices = new Uint16Array(meshData.faces);

      // Reconstruct landmarks from flat Float32Array
      const landmarkBuffer = new Float32Array(meshData.landmarks);
      const landmarks: FaceLandmark[] = [];
      for (let i = 0; i < meshData.landmarkCount; i++) {
        landmarks.push({
          x: landmarkBuffer[i * 3],
          y: landmarkBuffer[i * 3 + 1],
          z: landmarkBuffer[i * 3 + 2],
        });
      }

      // Create ImageData from the face region photo
      const photoPixels = new Uint8ClampedArray(photo.data);
      const faceCropImageData = new ImageData(photoPixels, photo.width, photo.height);

      // Run real projection
      const result: ProjectionResult = textureProjector.project(
        faceCropImageData,
        landmarks,
        cameraParams,
        uvCoords,
        faceIndices
      );

      self.postMessage({
        success: true,
        type: "texture-generated",
        texture: result.data.buffer,
        width: result.width,
        height: result.height,
        coverage: result.coverage,
        projectionUsed: "real",
      }, { transfer: [result.data.buffer] });
      return;
    } catch (err) {
      console.warn(
        "[ml.worker] Texture projection failed, falling back to diagnostic texture:",
        err instanceof Error ? err.message : err
      );
      // Fall through to diagnostic fallback
    }
  }

  // Fallback: Generate a diagnostic texture with the face photo centered.
  // This is more useful than a flat skin-tone slab — you can at least see
  // the face photo and diagnose what went wrong.
  const texture = new Uint8Array(textureSize * textureSize * 4);

  // Fill background with neutral skin tone
  for (let i = 0; i < textureSize * textureSize; i++) {
    texture[i * 4] = 210;     // R
    texture[i * 4 + 1] = 180; // G
    texture[i * 4 + 2] = 160; // B
    texture[i * 4 + 3] = 255; // A
  }

  // Blit the face photo into the center of the texture (better than nothing)
  const photoPixels = new Uint8ClampedArray(photo.data);
  const srcW = photo.width;
  const srcH = photo.height;
  const scale = Math.min(textureSize / srcW, textureSize / srcH) * 0.7;
  const dstW = Math.floor(srcW * scale);
  const dstH = Math.floor(srcH * scale);
  const offsetX = Math.floor((textureSize - dstW) / 2);
  const offsetY = Math.floor((textureSize - dstH) / 2);

  for (let dy = 0; dy < dstH; dy++) {
    for (let dx = 0; dx < dstW; dx++) {
      const sx = Math.floor((dx / dstW) * srcW);
      const sy = Math.floor((dy / dstH) * srcH);
      const srcIdx = (sy * srcW + sx) * 4;
      const dstIdx = ((offsetY + dy) * textureSize + (offsetX + dx)) * 4;

      texture[dstIdx] = photoPixels[srcIdx];
      texture[dstIdx + 1] = photoPixels[srcIdx + 1];
      texture[dstIdx + 2] = photoPixels[srcIdx + 2];
      texture[dstIdx + 3] = 255;
    }
  }

  // Log why we fell back
  const reason = !textureProjector
    ? "TextureProjector not initialized"
    : !meshData?.uvs || !meshData?.faces
      ? "Missing mesh data (uvs/faces) — caller must pass meshData to generate-texture"
      : !meshData?.landmarks
        ? "No face landmarks available (face detection may have failed)"
        : "Unknown reason";
  console.warn(`[ml.worker] Using diagnostic fallback texture: ${reason}`);

  self.postMessage({
    success: true,
    type: "texture-generated",
    texture: texture.buffer,
    width: textureSize,
    height: textureSize,
    coverage: 0,
    projectionUsed: "diagnostic-fallback",
    fallbackReason: reason,
  }, { transfer: [texture.buffer] });
}
