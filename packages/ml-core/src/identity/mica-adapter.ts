/**
 * MICA Identity-to-FLAME Adapter — ONNX Runtime Web
 *
 * Based on REAL source code from:
 *   vendor/MICA/micalib/models/mica.py (MICA class, lines 33-121)
 *   vendor/MICA/models/arcface.py (Arcface class, IResNet, lines 66-199)
 *   vendor/MICA/models/generator.py (Generator, MappingNetwork, lines 31-83)
 *
 * Architecture (from source):
 *
 *   1. ArcFace backbone (arcface.py lines 165-199):
 *      - class Arcface(IResNet) with IBasicBlock, layers=[3, 13, 30, 3]
 *      - This is IResNet-100 (3+13+30+3=49 blocks, each 2 conv layers = 100 layers)
 *      - Input: (B, 3, 112, 112) — standard ArcFace aligned face crop
 *      - conv1(3→64, k3, s1) → BN → PReLU
 *      - layer1: 64→64, 3 blocks, stride=2
 *      - layer2: 64→128, 13 blocks, stride=2
 *      - layer3: 128→256, 30 blocks, stride=2
 *      - layer4: 256→512, 3 blocks, stride=2
 *      - BN2(512) → flatten(7*7*512=25088) → dropout → FC(25088→512) → BN1d(512)
 *      - Output: (B, 512) identity embedding
 *      - Frozen layers 1-3 during MICA training (arcface.py line 171)
 *
 *   2. MappingNetwork (generator.py lines 31-60):
 *      - z_dim=512, map_hidden_dim=300, map_output_dim=300
 *      - From mica.py line 45: Generator(512, 300, n_shape, mapping_layers, ...)
 *      - Default mapping_layers from config is typically 3 (hidden=2 means 2 hidden + 1 input layer)
 *      - Since hidden <= 5, skips=[] (no skip connections for default config)
 *      - Network: Linear(512→300) → [LeakyReLU(0.2) → Linear(300→300)] × 2 → Linear(300→300)
 *      - Output weights scaled by 0.25 (generator.py line 49)
 *      - Output: (B, 300) FLAME shape parameters
 *
 *   3. FLAME decoder (generator.py lines 63-82):
 *      - Generator.forward(arcface_embedding):
 *        shape = self.regressor(arcface)   # MappingNetwork → (B, 300)
 *        prediction, _, _ = self.generator(shape_params=shape)  # FLAME → (B, 5023, 3)
 *      - Returns (pred_vertices, shape_code)
 *
 *   4. MICA.encode() (mica.py lines 73-79):
 *      codedict['arcface'] = F.normalize(self.arcface(arcface_imgs))
 *      → L2-normalized 512-dim identity code
 *
 *   5. MICA.decode() (mica.py lines 81-105):
 *      identity_code = codedict['arcface']
 *      pred_canonical_vertices, pred_shape_code = self.flameModel(identity_code)
 *      → Predicts canonical FLAME shape vertices and 300 shape params
 *
 * ONNX Model: Combined ArcFace + MappingNetwork exported as single graph
 *   Input:  "input" — (1, 3, 112, 112) float32, ArcFace-aligned face crop
 *   Output: "shape_params" — (1, 300) float32, FLAME shape coefficients
 *
 * Tensor shapes through the pipeline:
 *   face_crop:    (1, 3, 112, 112) → normalized (x - 127.5) / 127.5
 *   arcface_out:  (1, 512) → L2-normalized
 *   mapping_out:  (1, 300) → FLAME shape params (feed into FLAMEModel.forward)
 */

import type { ONNXSessionManager } from "../runtime/onnx-loader";

export interface MICAResult {
  /** FLAME shape parameters (300-dim) — identity-specific shape coefficients */
  shapeParams: Float32Array;
  /** Intermediate ArcFace embedding (512-dim, L2-normalized) if requested */
  arcfaceEmbedding?: Float32Array;
}

export interface MICAConfig {
  /** URL to the MICA ONNX model (ArcFace + MappingNetwork combined) */
  modelUrl: string;
  /** Whether to also return the intermediate ArcFace embedding */
  returnEmbedding?: boolean;
  /** Number of FLAME shape params to use (max 300, default 300) */
  numShapeParams?: number;
}

export class MICAAdapter {
  private sessionManager: ONNXSessionManager;
  private config: Required<MICAConfig>;
  private loaded = false;

  /**
   * ArcFace input specification (from arcface.py IResNet):
   *   - Input: (B, 3, 112, 112) — IResNet.fc_scale = 7*7 implies 112/16=7
   *   - Conv1: kernel_size=3, stride=1, padding=1 (preserves spatial dims)
   *   - Four stages with stride=2 each: 112 → 56 → 28 → 14 → 7
   *   - FC input: 512 * 7 * 7 = 25088
   *   - FC output: 512 (num_features default)
   */
  static readonly ARCFACE_INPUT_SIZE = 112;
  static readonly ARCFACE_EMBED_DIM = 512;

  /**
   * MappingNetwork output specification (from generator.py):
   *   - z_dim=512 (ArcFace output)
   *   - map_hidden_dim=300
   *   - map_output_dim=300 (FLAME shape params)
   *   - cfg.model.n_shape typically 300
   */
  static readonly FLAME_SHAPE_DIM = 300;

  constructor(sessionManager: ONNXSessionManager, config: MICAConfig) {
    this.sessionManager = sessionManager;
    this.config = {
      modelUrl: config.modelUrl,
      returnEmbedding: config.returnEmbedding ?? false,
      numShapeParams: config.numShapeParams ?? MICAAdapter.FLAME_SHAPE_DIM,
    };
  }

  /**
   * Load the MICA ONNX model.
   * The ONNX graph combines ArcFace IResNet-100 + MappingNetwork(512→300→300→300).
   */
  async load(): Promise<void> {
    await this.sessionManager.loadModel({
      modelUrl: this.config.modelUrl,
      preferredEP: "webgpu",
      cacheName: "mica-v1",
    });
    this.loaded = true;
  }

  /**
   * Predict FLAME shape parameters from a face crop.
   *
   * Pipeline (from mica.py encode+decode):
   *   1. Preprocess face crop to (1, 3, 112, 112) normalized tensor
   *   2. ArcFace forward: IResNet-100 → 512-dim → L2-normalize
   *   3. MappingNetwork: 512 → Linear(512,300) → LeakyReLU(0.2) →
   *      Linear(300,300) → LeakyReLU(0.2) → Linear(300,300) → LeakyReLU(0.2) →
   *      Linear(300,300) → shape params
   *   4. Return 300 FLAME shape coefficients
   *
   * @param faceCrop ArcFace-aligned 112x112 face image
   *   Alignment: 5-point landmarks → affine transform to 112×112 template
   *   (standard InsightFace norm_crop, see vendor/insightface)
   * @returns FLAME shape parameters (300-dim)
   */
  async predict(faceCrop: ImageData): Promise<MICAResult> {
    if (!this.loaded) throw new Error("MICA model not loaded. Call load() first.");

    const { Tensor } = await import("onnxruntime-web");
    const S = MICAAdapter.ARCFACE_INPUT_SIZE; // 112

    // ================================================================
    // Preprocessing (matching arcface.py forward_arcface + mica.py encode):
    //   - Input normalized to [-1, 1]: (pixel - 127.5) / 127.5
    //   - Channel order: RGB (browser ImageData is RGBA, strip alpha)
    //   - Layout: NCHW — (1, 3, 112, 112)
    // ================================================================
    const inputData = new Float32Array(3 * S * S);
    const { data: pixels, width: srcW, height: srcH } = faceCrop;

    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        // Nearest-neighbor resize from source to 112×112
        const srcX = Math.min(Math.floor((x / S) * srcW), srcW - 1);
        const srcY = Math.min(Math.floor((y / S) * srcH), srcH - 1);
        const srcIdx = (srcY * srcW + srcX) * 4; // RGBA stride
        const dstIdx = y * S + x;

        // NCHW layout: channel planes are contiguous
        // Normalize: (pixel - 127.5) / 127.5 → [-1, 1]
        inputData[0 * S * S + dstIdx] = (pixels[srcIdx] - 127.5) / 127.5;     // R
        inputData[1 * S * S + dstIdx] = (pixels[srcIdx + 1] - 127.5) / 127.5; // G
        inputData[2 * S * S + dstIdx] = (pixels[srcIdx + 2] - 127.5) / 127.5; // B
      }
    }

    const inputTensor = new Tensor("float32", inputData, [1, 3, S, S]);

    // ================================================================
    // Inference: ArcFace(112×112→512) + MappingNetwork(512→300)
    //
    // If model exports both outputs:
    //   "arcface_embedding": (1, 512) — intermediate, L2-normalized
    //   "shape_params": (1, 300) — FLAME shape coefficients
    //
    // If model is combined single output:
    //   "output": (1, 300) — directly the shape params
    // ================================================================
    const results = await this.sessionManager.run(this.config.modelUrl, {
      input: inputTensor,
    });

    // Extract shape params
    const shapeKey = results["shape_params"] ? "shape_params" : Object.keys(results).pop()!;
    const rawShape = new Float32Array(results[shapeKey].data as Float32Array);

    // Truncate to requested number of shape params
    const n = Math.min(this.config.numShapeParams, rawShape.length);
    const shapeParams = new Float32Array(n);
    shapeParams.set(rawShape.subarray(0, n));

    const result: MICAResult = { shapeParams };

    // Optionally extract ArcFace embedding
    if (this.config.returnEmbedding && results["arcface_embedding"]) {
      const rawEmbed = new Float32Array(results["arcface_embedding"].data as Float32Array);
      // L2-normalize (mica.py line 76: F.normalize(self.arcface(arcface_imgs)))
      const norm = Math.sqrt(rawEmbed.reduce((s, v) => s + v * v, 0));
      if (norm > 1e-8) {
        for (let i = 0; i < rawEmbed.length; i++) rawEmbed[i] /= norm;
      }
      result.arcfaceEmbedding = rawEmbed;
    }

    return result;
  }

  /**
   * Predict shape params from multiple face crops and average them.
   *
   * From SPARK/TrackerAdaptation/adapt/face_encoder.py lines 64-65:
   *   "Since we're predicting the shape of the same person,
   *    we average the shape code over the batch"
   *
   * This stabilizes identity prediction across varied lighting/expression.
   *
   * @param faceCrops Array of ArcFace-aligned 112×112 face images
   * @returns Averaged FLAME shape parameters
   */
  async predictMulti(faceCrops: ImageData[]): Promise<MICAResult> {
    if (faceCrops.length === 0) throw new Error("No face crops provided");
    if (faceCrops.length === 1) return this.predict(faceCrops[0]);

    const results = await Promise.all(faceCrops.map((crop) => this.predict(crop)));
    const n = results[0].shapeParams.length;
    const avgShape = new Float32Array(n);

    for (const r of results) {
      for (let i = 0; i < n; i++) {
        avgShape[i] += r.shapeParams[i];
      }
    }
    const count = results.length;
    for (let i = 0; i < n; i++) {
      avgShape[i] /= count;
    }

    return { shapeParams: avgShape };
  }

  /** Check if the model is loaded and ready for inference */
  get isReady(): boolean {
    return this.loaded;
  }
}
