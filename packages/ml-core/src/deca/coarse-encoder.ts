/**
 * DECA Coarse Encoder — ONNX Inference Wrapper
 *
 * Runs the DECA coarse encoder (MobileNetV2 or ResNet50) via ONNX Runtime Web.
 * Input: face crop image (224×224)
 * Output: FLAME parameters (shape, expression, pose, camera, lighting)
 *
 * Based on ibug.face_reconstruction architecture (MIT license).
 * Encoder model converted from PyTorch → ONNX offline.
 */

import * as ort from "onnxruntime-web";
import { ONNXSessionManager } from "../runtime/onnx-loader";
import { decomposeParams, type FLAMEParamsRaw } from "./param-decomposer";

export interface DECACoarseOutput {
  /** FLAME shape PCA coefficients (100 dims) */
  shape: Float32Array;
  /** FLAME expression PCA coefficients (50 dims) */
  expression: Float32Array;
  /** Pose: [global_rot(3), jaw_rot(3)] axis-angle (6 dims) */
  pose: Float32Array;
  /** Camera: [scale, tx, ty] (3 dims) */
  camera: Float32Array;
  /** SH lighting (27 dims = 9 bands × 3 RGB) */
  light: Float32Array;
  /** Texture PCA coefficients (50 dims) */
  texture: Float32Array;
}

export class DECACoarseEncoder {
  private sessionManager: ONNXSessionManager;
  private modelUrl: string;
  private loaded = false;

  /** Input image size (fixed by the model) */
  readonly inputSize = 224;

  constructor(sessionManager: ONNXSessionManager, modelUrl: string) {
    this.sessionManager = sessionManager;
    this.modelUrl = modelUrl;
  }

  /**
   * Load the ONNX model. Must be called before encode().
   */
  async load(): Promise<void> {
    await this.sessionManager.loadModel({
      modelUrl: this.modelUrl,
      preferredEP: "webgpu",
      enableFP16: true,
      cacheName: "deca-models-v1",
    });
    this.loaded = true;
  }

  /**
   * Encode a face image to FLAME parameters.
   *
   * @param imageData Preprocessed image data: Float32Array of shape (1, 3, 224, 224)
   *                  Values in [0, 1], RGB channel order, CHW layout
   * @returns FLAME parameters decomposed into named fields
   */
  async encode(imageData: Float32Array): Promise<DECACoarseOutput> {
    if (!this.loaded) {
      throw new Error("Model not loaded. Call load() first.");
    }

    // Create ONNX tensor
    const inputTensor = new ort.Tensor("float32", imageData, [1, 3, this.inputSize, this.inputSize]);

    // Run inference
    const results = await this.sessionManager.run(this.modelUrl, {
      input: inputTensor,
    });

    // Get output tensor (flat vector of 236 dims for FLAME model)
    const outputKey = Object.keys(results)[0];
    const outputData = results[outputKey].data as Float32Array;

    // Decompose flat parameter vector into named fields
    const raw = decomposeParams(outputData);

    return {
      shape: raw.shape,
      expression: raw.expression,
      pose: raw.pose,
      camera: raw.camera,
      light: raw.light,
      texture: raw.texture,
    };
  }

  /**
   * Preprocess an image for the encoder (nearest-neighbor resize).
   * Converts ImageData (RGBA, HWC) → Float32Array (RGB, CHW, normalized).
   *
   * @deprecated Use preprocessImageBilinear() for higher quality — nearest-neighbor
   * causes aliasing artifacts that degrade DECA inference accuracy.
   */
  static preprocessImage(imageData: ImageData, targetSize: number = 224): Float32Array {
    const { width, height, data } = imageData;
    const result = new Float32Array(3 * targetSize * targetSize);

    // Simple nearest-neighbor resize + RGBA→RGB + HWC→CHW + normalize to [0,1]
    for (let y = 0; y < targetSize; y++) {
      for (let x = 0; x < targetSize; x++) {
        const srcX = Math.floor((x / targetSize) * width);
        const srcY = Math.floor((y / targetSize) * height);
        const srcIdx = (srcY * width + srcX) * 4;

        const r = data[srcIdx] / 255;
        const g = data[srcIdx + 1] / 255;
        const b = data[srcIdx + 2] / 255;

        // CHW layout: channel × height × width
        result[0 * targetSize * targetSize + y * targetSize + x] = r;
        result[1 * targetSize * targetSize + y * targetSize + x] = g;
        result[2 * targetSize * targetSize + y * targetSize + x] = b;
      }
    }

    return result;
  }

  /**
   * Preprocess an image with bilinear interpolation (high quality).
   * Converts ImageData (RGBA, HWC) → Float32Array (RGB, CHW, normalized [0,1]).
   *
   * Uses OffscreenCanvas (if available) for hardware-accelerated bilinear/bicubic
   * resize, with a pure-JS bilinear fallback for environments without canvas support.
   *
   * This should ALWAYS be preferred over preprocessImage() — nearest-neighbor
   * causes aliasing that degrades DECA shape/expression prediction accuracy.
   */
  static preprocessImageBilinear(imageData: ImageData, targetSize: number = 224): Float32Array {
    // Strategy: use Canvas drawImage for high-quality resize, then extract pixels.
    // Canvas 2D drawImage uses bilinear (or better) interpolation by default.
    const canvasAvailable = typeof OffscreenCanvas !== "undefined" || typeof document !== "undefined";

    if (canvasAvailable) {
      return DECACoarseEncoder._preprocessViaCanvas(imageData, targetSize);
    }
    // Pure-JS bilinear fallback (e.g., test environments without canvas)
    return DECACoarseEncoder._preprocessBilinearJS(imageData, targetSize);
  }

  /** Canvas-based resize: hardware-accelerated, high quality */
  private static _preprocessViaCanvas(imageData: ImageData, targetSize: number): Float32Array {
    // Create source canvas with the original image
    const srcCanvas = typeof OffscreenCanvas !== "undefined"
      ? new OffscreenCanvas(imageData.width, imageData.height)
      : document.createElement("canvas");
    srcCanvas.width = imageData.width;
    srcCanvas.height = imageData.height;
    const srcCtx = srcCanvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    if (!srcCtx) throw new Error("Cannot get source 2d context for preprocessing");
    srcCtx.putImageData(imageData, 0, 0);

    // Create target canvas at desired size
    const dstCanvas = typeof OffscreenCanvas !== "undefined"
      ? new OffscreenCanvas(targetSize, targetSize)
      : document.createElement("canvas");
    dstCanvas.width = targetSize;
    dstCanvas.height = targetSize;
    const dstCtx = dstCanvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    if (!dstCtx) throw new Error("Cannot get target 2d context for preprocessing");

    // Enable high-quality interpolation
    dstCtx.imageSmoothingEnabled = true;
    dstCtx.imageSmoothingQuality = "high";

    // Draw scaled — browser uses bilinear or bicubic interpolation
    dstCtx.drawImage(srcCanvas, 0, 0, imageData.width, imageData.height, 0, 0, targetSize, targetSize);

    // Extract pixel data
    const resized = dstCtx.getImageData(0, 0, targetSize, targetSize);
    const data = resized.data;
    const result = new Float32Array(3 * targetSize * targetSize);
    const planeSize = targetSize * targetSize;

    for (let i = 0; i < planeSize; i++) {
      const idx = i * 4;
      result[i] = data[idx] / 255;                   // R plane
      result[planeSize + i] = data[idx + 1] / 255;   // G plane
      result[2 * planeSize + i] = data[idx + 2] / 255; // B plane
    }

    return result;
  }

  /** Pure-JS bilinear interpolation fallback */
  private static _preprocessBilinearJS(imageData: ImageData, targetSize: number): Float32Array {
    const { width: srcW, height: srcH, data: src } = imageData;
    const result = new Float32Array(3 * targetSize * targetSize);
    const planeSize = targetSize * targetSize;

    for (let y = 0; y < targetSize; y++) {
      for (let x = 0; x < targetSize; x++) {
        // Map output pixel to source coordinates (center-aligned)
        const srcX = (x + 0.5) * (srcW / targetSize) - 0.5;
        const srcY = (y + 0.5) * (srcH / targetSize) - 0.5;

        const x0 = Math.max(0, Math.floor(srcX));
        const y0 = Math.max(0, Math.floor(srcY));
        const x1 = Math.min(srcW - 1, x0 + 1);
        const y1 = Math.min(srcH - 1, y0 + 1);

        const fx = srcX - x0;
        const fy = srcY - y0;

        // Sample 4 neighbors
        const i00 = (y0 * srcW + x0) * 4;
        const i10 = (y0 * srcW + x1) * 4;
        const i01 = (y1 * srcW + x0) * 4;
        const i11 = (y1 * srcW + x1) * 4;

        const outIdx = y * targetSize + x;

        for (let c = 0; c < 3; c++) {
          const v00 = src[i00 + c];
          const v10 = src[i10 + c];
          const v01 = src[i01 + c];
          const v11 = src[i11 + c];

          // Bilinear interpolation
          const top = v00 + (v10 - v00) * fx;
          const bottom = v01 + (v11 - v01) * fx;
          const value = top + (bottom - top) * fy;

          result[c * planeSize + outIdx] = value / 255;
        }
      }
    }

    return result;
  }
}
