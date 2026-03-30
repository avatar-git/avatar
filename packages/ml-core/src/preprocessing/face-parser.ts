/**
 * Face Parsing Adapter — Semantic Face Region Segmentation
 *
 * Based on REAL source code from:
 *   vendor/face-parsing.PyTorch/model.py — BiSeNet (19-class segmentation)
 *   vendor/face-parsing.PyTorch/test.py — evaluate() function
 *
 * From test.py lines 56-75:
 *   n_classes = 19
 *   net = BiSeNet(n_classes=19)
 *   net.load_state_dict(torch.load(save_pth))
 *   to_tensor = transforms.Compose([
 *     transforms.ToTensor(),
 *     transforms.Normalize((0.485, 0.456, 0.406), (0.229, 0.224, 0.225)),
 *   ])
 *   image = img.resize((512, 512), Image.BILINEAR)
 *   out = net(img)[0]
 *   parsing = out.squeeze(0).cpu().numpy().argmax(0)
 *
 * 19 semantic classes (from test.py vis_parsing_maps):
 *   0=background, 1=skin, 2=l_brow, 3=r_brow, 4=l_eye, 5=r_eye,
 *   6=eye_g(lasses), 7=l_ear, 8=r_ear, 9=ear_r(ing), 10=nose,
 *   11=mouth, 12=u_lip, 13=l_lip, 14=neck, 15=necklace,
 *   16=cloth, 17=hair, 18=hat
 */

import type { ONNXSessionManager } from "../runtime/onnx-loader";

/** The 19 face parsing classes from BiSeNet */
export const FACE_PARSE_CLASSES = [
  "background", "skin", "l_brow", "r_brow", "l_eye", "r_eye",
  "eye_glasses", "l_ear", "r_ear", "ear_ring", "nose",
  "mouth", "u_lip", "l_lip", "neck", "necklace",
  "cloth", "hair", "hat",
] as const;

export type FaceParseClass = typeof FACE_PARSE_CLASSES[number];

/** Regions useful for texture projection */
export const SKIN_CLASSES = new Set([1, 10, 14]); // skin, nose, neck
export const FACE_FEATURE_CLASSES = new Set([2, 3, 4, 5, 10, 11, 12, 13]); // brows, eyes, nose, mouth, lips
export const HAIR_CLASSES = new Set([17, 18]); // hair, hat
export const OCCLUSION_CLASSES = new Set([6, 15, 16]); // glasses, necklace, cloth

export interface FaceParseResult {
  /** Per-pixel class index (512×512) */
  segmentationMap: Uint8Array;
  /** Width of segmentation map */
  width: number;
  /** Height of segmentation map */
  height: number;
  /** Per-class binary masks */
  masks: Map<FaceParseClass, Uint8Array>;
}

export class FaceParser {
  private sessionManager: ONNXSessionManager;
  private modelUrl: string;
  private loaded = false;

  /**
   * Input size: 512×512 (from test.py line 70: image = img.resize((512, 512)))
   * Normalization: ImageNet stats (from test.py line 63-65):
   *   mean=(0.485, 0.456, 0.406), std=(0.229, 0.224, 0.225)
   */
  readonly inputSize = 512;
  readonly mean = [0.485, 0.456, 0.406] as const;
  readonly std = [0.229, 0.224, 0.225] as const;

  constructor(sessionManager: ONNXSessionManager, modelUrl: string) {
    this.sessionManager = sessionManager;
    this.modelUrl = modelUrl;
  }

  async load(): Promise<void> {
    await this.sessionManager.loadModel({
      modelUrl: this.modelUrl,
      preferredEP: "webgpu",
      cacheName: "face-parse-v1",
    });
    this.loaded = true;
  }

  /**
   * Parse face regions from an image.
   *
   * Follows test.py evaluate() pattern:
   *   1. Resize to 512×512
   *   2. Normalize with ImageNet stats
   *   3. Run BiSeNet → (1, 19, 512, 512)
   *   4. argmax(dim=0) → per-pixel class index
   */
  async parse(imageData: ImageData): Promise<FaceParseResult> {
    if (!this.loaded) throw new Error("Face parser not loaded");

    const { Tensor } = await import("onnxruntime-web");
    const S = this.inputSize;

    // Preprocess: resize + normalize (matching test.py transforms)
    const input = new Float32Array(3 * S * S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const srcX = Math.floor((x / S) * imageData.width);
        const srcY = Math.floor((y / S) * imageData.height);
        const srcIdx = (srcY * imageData.width + srcX) * 4;
        const dstIdx = y * S + x;

        // RGB normalize with ImageNet mean/std (from test.py line 63-65)
        input[0 * S * S + dstIdx] = (imageData.data[srcIdx] / 255 - this.mean[0]) / this.std[0];
        input[1 * S * S + dstIdx] = (imageData.data[srcIdx + 1] / 255 - this.mean[1]) / this.std[1];
        input[2 * S * S + dstIdx] = (imageData.data[srcIdx + 2] / 255 - this.mean[2]) / this.std[2];
      }
    }

    const inputTensor = new Tensor("float32", input, [1, 3, S, S]);
    const results = await this.sessionManager.run(this.modelUrl, { image: inputTensor });

    const outputKey = Object.keys(results)[0];
    const logits = results[outputKey].data as Float32Array; // (1, 19, 512, 512)

    // argmax across 19 classes (matching test.py line 75: parsing = out.squeeze(0).argmax(0))
    const segMap = new Uint8Array(S * S);
    for (let i = 0; i < S * S; i++) {
      let maxVal = -Infinity;
      let maxIdx = 0;
      for (let c = 0; c < 19; c++) {
        const val = logits[c * S * S + i];
        if (val > maxVal) {
          maxVal = val;
          maxIdx = c;
        }
      }
      segMap[i] = maxIdx;
    }

    // Generate per-class binary masks
    const masks = new Map<FaceParseClass, Uint8Array>();
    for (let c = 0; c < 19; c++) {
      const mask = new Uint8Array(S * S);
      for (let i = 0; i < S * S; i++) {
        mask[i] = segMap[i] === c ? 255 : 0;
      }
      masks.set(FACE_PARSE_CLASSES[c], mask);
    }

    return { segmentationMap: segMap, width: S, height: S, masks };
  }

  /**
   * Get a combined skin+face mask (excludes hair, glasses, clothing).
   * Useful for texture projection — only project onto visible skin/face.
   */
  getSkinMask(result: FaceParseResult): Uint8Array {
    const mask = new Uint8Array(result.width * result.height);
    for (let i = 0; i < mask.length; i++) {
      const cls = result.segmentationMap[i];
      mask[i] = (SKIN_CLASSES.has(cls) || FACE_FEATURE_CLASSES.has(cls)) ? 255 : 0;
    }
    return mask;
  }
}
