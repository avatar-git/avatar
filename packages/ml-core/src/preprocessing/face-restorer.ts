/**
 * Face Restoration Adapter — GFPGAN / Real-ESRGAN
 *
 * Based on REAL source code from:
 *   vendor/GFPGAN/gfpgan/utils.py — GFPGANer class
 *   vendor/Real-ESRGAN/scripts/pytorch2onnx.py — RRDBNet ONNX export
 *
 * From vendor/GFPGAN/gfpgan/utils.py lines 16-99 (GFPGANer.__init__):
 *   - arch variants: 'clean' (GFPGANv1Clean), 'bilinear', 'original', 'RestoreFormer'
 *   - All use out_size=512, num_style_feat=512, num_mlp=8
 *   - face_helper = FaceRestoreHelper(upscale, face_size=512, crop_ratio=(1,1),
 *       det_model='retinaface_resnet50', use_parse=True)
 *
 * From vendor/GFPGAN/gfpgan/utils.py lines 101-148 (GFPGANer.enhance):
 *   - Crop face to 512×512 aligned
 *   - Normalize: (cropped/255 - 0.5) / 0.5 → range [-1, 1]
 *   - output = self.gfpgan(cropped_face_t, return_rgb=False, weight=0.5)[0]
 *   - De-normalize: tensor2img(output, min_max=(-1, 1))
 *   - paste_faces_to_input_image(upsample_img=bg_img)
 *
 * From vendor/Real-ESRGAN/scripts/pytorch2onnx.py lines 7-9:
 *   model = RRDBNet(num_in_ch=3, num_out_ch=3, num_feat=64, num_block=23, num_grow_ch=32, scale=4)
 *   x = torch.rand(1, 3, 64, 64)  # any resolution input
 *   torch.onnx._export(model, x, args.output, opset_version=11)
 *
 * For browser: Use pre-exported ONNX models via ONNX Runtime Web.
 * GFPGAN restores face quality; Real-ESRGAN upscales the full image.
 */

import type { ONNXSessionManager } from "../runtime/onnx-loader";

export interface FaceRestorationConfig {
  /** GFPGAN ONNX model URL */
  gfpganModelUrl?: string;
  /** Real-ESRGAN ONNX model URL */
  esrganModelUrl?: string;
  /** Blend weight for face restoration (from GFPGANer.enhance weight param) */
  weight?: number;
}

export class FaceRestorer {
  private sessionManager: ONNXSessionManager;
  private config: FaceRestorationConfig;
  private gfpganLoaded = false;
  private esrganLoaded = false;

  /**
   * Face restoration input/output sizes from GFPGAN source:
   *   face_size=512 (from utils.py line 79)
   *   crop_ratio=(1, 1) (square crop)
   */
  readonly faceSize = 512;

  constructor(sessionManager: ONNXSessionManager, config: FaceRestorationConfig) {
    this.sessionManager = sessionManager;
    this.config = { weight: 0.5, ...config };
  }

  async loadGFPGAN(): Promise<void> {
    if (!this.config.gfpganModelUrl) throw new Error("GFPGAN model URL not set");
    await this.sessionManager.loadModel({
      modelUrl: this.config.gfpganModelUrl,
      preferredEP: "webgpu",
      cacheName: "gfpgan-v1",
    });
    this.gfpganLoaded = true;
  }

  async loadESRGAN(): Promise<void> {
    if (!this.config.esrganModelUrl) throw new Error("Real-ESRGAN model URL not set");
    await this.sessionManager.loadModel({
      modelUrl: this.config.esrganModelUrl,
      preferredEP: "webgpu",
      cacheName: "esrgan-v1",
    });
    this.esrganLoaded = true;
  }

  /**
   * Restore a face crop using GFPGAN.
   *
   * Preprocessing from vendor/GFPGAN/gfpgan/utils.py lines 118-121:
   *   cropped_face_t = img2tensor(cropped_face / 255., bgr2rgb=True, float32=True)
   *   normalize(cropped_face_t, (0.5, 0.5, 0.5), (0.5, 0.5, 0.5), inplace=True)
   *
   * Postprocessing from line 127:
   *   restored_face = tensor2img(output.squeeze(0), rgb2bgr=True, min_max=(-1, 1))
   *
   * @param faceCrop Aligned face image (512×512 RGBA)
   * @returns Restored face image (512×512 RGBA)
   */
  async restoreFace(faceCrop: ImageData): Promise<ImageData> {
    if (!this.gfpganLoaded) throw new Error("GFPGAN not loaded");

    const { Tensor } = await import("onnxruntime-web");
    const S = this.faceSize;

    // Preprocess: RGBA → RGB CHW, normalize to [-1, 1]
    // From utils.py: normalize(t, (0.5, 0.5, 0.5), (0.5, 0.5, 0.5))
    // This maps [0,1] → [-1,1]: (pixel/255 - 0.5) / 0.5 = pixel/127.5 - 1
    const input = new Float32Array(3 * S * S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const srcIdx = (y * faceCrop.width + x) * 4;
        const dstIdx = y * S + x;
        input[0 * S * S + dstIdx] = faceCrop.data[srcIdx] / 127.5 - 1;     // R
        input[1 * S * S + dstIdx] = faceCrop.data[srcIdx + 1] / 127.5 - 1; // G
        input[2 * S * S + dstIdx] = faceCrop.data[srcIdx + 2] / 127.5 - 1; // B
      }
    }

    const inputTensor = new Tensor("float32", input, [1, 3, S, S]);
    const results = await this.sessionManager.run(this.config.gfpganModelUrl!, { input: inputTensor });

    const outputKey = Object.keys(results)[0];
    const output = results[outputKey].data as Float32Array; // (1, 3, 512, 512) in [-1, 1]

    // De-normalize: [-1, 1] → [0, 255] (from tensor2img min_max=(-1, 1))
    const restored = new ImageData(S, S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const srcIdx = y * S + x;
        const dstIdx = (y * S + x) * 4;
        restored.data[dstIdx] = Math.min(255, Math.max(0, (output[0 * S * S + srcIdx] + 1) * 127.5));
        restored.data[dstIdx + 1] = Math.min(255, Math.max(0, (output[1 * S * S + srcIdx] + 1) * 127.5));
        restored.data[dstIdx + 2] = Math.min(255, Math.max(0, (output[2 * S * S + srcIdx] + 1) * 127.5));
        restored.data[dstIdx + 3] = 255;
      }
    }

    return restored;
  }

  /**
   * Super-resolve an image using Real-ESRGAN (4x upscale).
   *
   * From vendor/Real-ESRGAN/scripts/pytorch2onnx.py line 9:
   *   model = RRDBNet(num_in_ch=3, num_out_ch=3, num_feat=64, num_block=23, scale=4)
   *   x = torch.rand(1, 3, 64, 64)
   *
   * Input: any resolution (typical: 64×64 to 256×256)
   * Output: 4× upscaled
   */
  async superResolve(imageData: ImageData): Promise<ImageData> {
    if (!this.esrganLoaded) throw new Error("Real-ESRGAN not loaded");

    const { Tensor } = await import("onnxruntime-web");
    const W = imageData.width, H = imageData.height;

    // Preprocess: RGBA → RGB CHW [0, 1]
    const input = new Float32Array(3 * H * W);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const srcIdx = (y * W + x) * 4;
        const dstIdx = y * W + x;
        input[0 * H * W + dstIdx] = imageData.data[srcIdx] / 255;
        input[1 * H * W + dstIdx] = imageData.data[srcIdx + 1] / 255;
        input[2 * H * W + dstIdx] = imageData.data[srcIdx + 2] / 255;
      }
    }

    const inputTensor = new Tensor("float32", input, [1, 3, H, W]);
    const results = await this.sessionManager.run(this.config.esrganModelUrl!, { input: inputTensor });

    const outputKey = Object.keys(results)[0];
    const output = results[outputKey].data as Float32Array; // (1, 3, H*4, W*4)
    const outW = W * 4, outH = H * 4;

    const result = new ImageData(outW, outH);
    for (let y = 0; y < outH; y++) {
      for (let x = 0; x < outW; x++) {
        const srcIdx = y * outW + x;
        const dstIdx = (y * outW + x) * 4;
        result.data[dstIdx] = Math.min(255, Math.max(0, output[0 * outH * outW + srcIdx] * 255));
        result.data[dstIdx + 1] = Math.min(255, Math.max(0, output[1 * outH * outW + srcIdx] * 255));
        result.data[dstIdx + 2] = Math.min(255, Math.max(0, output[2 * outH * outW + srcIdx] * 255));
        result.data[dstIdx + 3] = 255;
      }
    }

    return result;
  }
}
