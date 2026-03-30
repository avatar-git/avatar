/**
 * ReStyle pSp Adapter — Server-Side HuggingFace Space Endpoint
 *
 * Based on REAL source code from:
 *   vendor/restyle-encoder/models/psp.py (pSp class, lines 14-141)
 *   vendor/restyle-encoder/utils/inference_utils.py (run_on_batch, lines 16-50)
 *
 * ReStyle Architecture (from psp.py):
 *
 *   class pSp(nn.Module):
 *     - n_styles = int(math.log(output_size, 2)) * 2 - 2
 *       For output_size=1024: n_styles = int(log2(1024))*2 - 2 = 20 - 2 = 18
 *     - Encoder: BackboneEncoder or GradualStyleEncoder
 *       (psp.py line 33: BackboneEncoder(50, 'ir_se', self.n_styles, opts))
 *       Input: 6 channels (current_image + previous_output) or 3 channels (first iter)
 *       Output: (B, 18, 512) W+ latent codes
 *     - Decoder: StyleGAN2 Generator(1024, 512, 8, channel_multiplier=2)
 *       (psp.py line 22)
 *       Input: W+ codes (18 × 512)
 *       Output: (B, 3, 1024, 1024) synthesized face image
 *     - face_pool: AdaptiveAvgPool2d((256, 256)) — resize output for next iteration
 *       (psp.py line 23)
 *
 *   Forward pass (psp.py lines 55-95):
 *     1. codes = self.encoder(x)  → (B, 18, 512) residual codes
 *     2. if first iteration: codes = codes + self.latent_avg.repeat(B, 1, 1)
 *        else: codes = codes + latent (previous iteration's codes)
 *     3. images, result_latent = self.decoder([codes], input_is_latent=True)
 *     4. if resize: images = self.face_pool(images)  → (B, 3, 256, 256)
 *
 * ReStyle Iterative Refinement (from inference_utils.py lines 16-50):
 *
 *   def run_on_batch(inputs, net, opts, avg_image):
 *     for iter in range(opts.n_iters_per_batch):  # typically 5 iterations
 *       if iter == 0:
 *         avg_image_for_batch = avg_image.repeat(B, 1, 1, 1)
 *         x_input = torch.cat([inputs, avg_image_for_batch], dim=1)  # 6 channels
 *       else:
 *         x_input = torch.cat([inputs, y_hat], dim=1)  # 6 channels
 *
 *       y_hat, latent = net.forward(x_input, latent=latent,
 *                                    randomize_noise=False, return_latents=True,
 *                                    resize=opts.resize_outputs)
 *
 *       y_hat = net.face_pool(y_hat)  # resize for next iteration input
 *
 *   Key: Each iteration sees [original_input(3ch) | previous_output(3ch)] = 6 channels
 *   The encoder predicts RESIDUAL codes that refine the previous W+ estimate
 *
 * Latent space:
 *   - W+ space: 18 × 512 = 9,216 dims (for 1024×1024 output)
 *   - latent_avg: mean W code computed from StyleGAN2 mapping network
 *     (psp.py line 100-106: loaded from checkpoint or computed)
 *   - First iteration codes are offsets from latent_avg
 *   - Subsequent iterations are offsets from previous latent estimate
 *
 * This adapter calls a HuggingFace Spaces endpoint because:
 *   - StyleGAN2 decoder is too large for browser ONNX (~500MB)
 *   - Server-side GPU inference is ~100ms per iteration
 *   - 5 iterations × 100ms = 500ms total for high-quality face restoration
 *
 * Input:  256×256 face image (RGB, aligned)
 * Output: Cleaned face image (256×256) + W+ latent codes (18 × 512)
 */

export interface ReStyleConfig {
  /** HuggingFace Space API endpoint URL */
  endpointUrl: string;
  /** Number of ReStyle iterations (from inference_utils.py: n_iters_per_batch, default 5) */
  numIterations?: number;
  /** API token for HuggingFace Spaces (if private) */
  apiToken?: string;
  /** Request timeout in milliseconds (default 30000) */
  timeoutMs?: number;
  /** Whether to resize outputs to 256×256 (matching psp.py face_pool) */
  resizeOutputs?: boolean;
}

export interface ReStyleResult {
  /**
   * Cleaned/restored face image as PNG blob.
   * From psp.py line 89: images = self.face_pool(images) → 256×256
   */
  cleanedImage: Blob;
  /**
   * W+ latent codes: 18 × 512 = 9216 floats.
   * From psp.py line 84: result_latent from decoder
   * Layout: [style_0(512), style_1(512), ..., style_17(512)]
   * where n_styles = 18 for 1024×1024 StyleGAN2
   */
  wPlusLatent: Float32Array;
  /**
   * Intermediate results from each ReStyle iteration.
   * From inference_utils.py line 41: results_batch[idx].append(y_hat[idx])
   */
  iterationImages?: Blob[];
  /** Processing time in milliseconds */
  processingTimeMs: number;
}

export class ReStyleAdapter {
  private config: Required<ReStyleConfig>;

  /**
   * pSp encoder specifications (from psp.py):
   *   - Input size: 256×256 (face_pool output dimension)
   *   - n_styles: 18 (for StyleGAN2 1024×1024)
   *   - Latent dimension: 512 per style
   *   - Total W+ dimensions: 18 × 512 = 9,216
   */
  static readonly INPUT_SIZE = 256;
  static readonly N_STYLES = 18;
  static readonly LATENT_DIM = 512;
  static readonly W_PLUS_SIZE = 18 * 512; // 9216

  /**
   * Number of ReStyle iterations.
   * From inference_utils.py line 20: for iter in range(opts.n_iters_per_batch)
   * Default is 5 in the paper and official config.
   */
  static readonly DEFAULT_ITERATIONS = 5;

  constructor(config: ReStyleConfig) {
    this.config = {
      endpointUrl: config.endpointUrl,
      numIterations: config.numIterations ?? ReStyleAdapter.DEFAULT_ITERATIONS,
      apiToken: config.apiToken ?? "",
      timeoutMs: config.timeoutMs ?? 30000,
      resizeOutputs: config.resizeOutputs ?? true,
    };
  }

  /**
   * Preprocess and encode a face image through the ReStyle pSp pipeline.
   *
   * Server-side pipeline (matching inference_utils.py run_on_batch):
   *
   *   Iteration 0:
   *     x_input = cat([input_face(3ch), avg_image(3ch)], dim=1)  → 6ch
   *     y_hat, latent = psp.forward(x_input, latent=None)
   *     y_hat = face_pool(y_hat)  → 256×256
   *
   *   Iterations 1-4:
   *     x_input = cat([input_face(3ch), y_hat(3ch)], dim=1)  → 6ch
   *     y_hat, latent = psp.forward(x_input, latent=latent)
   *     y_hat = face_pool(y_hat)  → 256×256
   *
   *   Each iteration refines the W+ codes by predicting residuals:
   *     psp.py line 63: codes = codes + latent (accumulate residuals)
   *
   * @param faceCrop Aligned face image (256×256 recommended, will be resized)
   * @returns Cleaned face image + W+ latent codes (18 × 512)
   */
  async encode(faceCrop: ImageData | Blob): Promise<ReStyleResult> {
    const startTime = performance.now();

    // Convert ImageData to Blob if needed
    let imageBlob: Blob;
    if (faceCrop instanceof ImageData) {
      imageBlob = await this.imageDataToBlob(faceCrop);
    } else {
      imageBlob = faceCrop;
    }

    // Call HuggingFace Spaces API
    // Endpoint expects multipart form data with:
    //   - image: the face crop (PNG/JPEG)
    //   - num_iterations: number of ReStyle iterations
    //   - return_intermediates: whether to return per-iteration images
    //   - resize_outputs: whether to apply face_pool (256×256 resize)
    const formData = new FormData();
    formData.append("image", imageBlob, "face.png");
    formData.append("num_iterations", String(this.config.numIterations));
    formData.append("return_intermediates", "true");
    formData.append("resize_outputs", String(this.config.resizeOutputs));

    const headers: Record<string, string> = {};
    if (this.config.apiToken) {
      headers["Authorization"] = `Bearer ${this.config.apiToken}`;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeoutMs);

    let response: Response;
    try {
      response = await fetch(this.config.endpointUrl, {
        method: "POST",
        headers,
        body: formData,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!response.ok) {
      const errorText = await response.text().catch(() => "Unknown error");
      throw new Error(
        `ReStyle API error (${response.status}): ${errorText}`
      );
    }

    // Parse response
    // Expected JSON structure:
    // {
    //   "cleaned_image": "<base64 PNG>",
    //   "w_plus_latent": [float32 array, 9216 values],
    //   "iteration_images": ["<base64 PNG>", ...],  // 5 images
    // }
    const result = await response.json() as {
      cleaned_image: string;
      w_plus_latent: number[];
      iteration_images?: string[];
    };

    // Decode cleaned image from base64
    const cleanedImageBytes = this.base64ToBytes(result.cleaned_image);
    const cleanedImage = new Blob([cleanedImageBytes as BlobPart], { type: "image/png" });

    // Parse W+ latent codes
    // Shape: (18, 512) flattened to 9216 floats
    // From psp.py line 84: result_latent from StyleGAN2 decoder
    const wPlusLatent = new Float32Array(result.w_plus_latent);
    if (wPlusLatent.length !== ReStyleAdapter.W_PLUS_SIZE) {
      throw new Error(
        `Unexpected W+ latent size: ${wPlusLatent.length}, expected ${ReStyleAdapter.W_PLUS_SIZE} (${ReStyleAdapter.N_STYLES} styles × ${ReStyleAdapter.LATENT_DIM} dims)`
      );
    }

    // Decode iteration images if available
    let iterationImages: Blob[] | undefined;
    if (result.iteration_images) {
      iterationImages = result.iteration_images.map((b64) => {
        const bytes = this.base64ToBytes(b64);
        return new Blob([bytes as BlobPart], { type: "image/png" });
      });
    }

    const processingTimeMs = performance.now() - startTime;

    return {
      cleanedImage,
      wPlusLatent,
      iterationImages,
      processingTimeMs,
    };
  }

  /**
   * Extract a single style vector from W+ codes.
   *
   * W+ has 18 style vectors, each 512-dim, controlling different StyleGAN2 layers:
   *   Styles 0-3:   Coarse features (pose, face shape)
   *   Styles 4-7:   Medium features (eyes, nose, mouth shape)
   *   Styles 8-13:  Fine features (skin texture, wrinkles)
   *   Styles 14-17: Finest features (color details, micro-texture)
   *
   * From psp.py line 19: n_styles = int(math.log(output_size, 2)) * 2 - 2
   * For 1024: log2(1024)=10, 10*2-2=18 styles
   *
   * @param wPlus Full W+ latent (18 × 512 = 9216 floats)
   * @param styleIndex Style layer index (0-17)
   * @returns 512-dim style vector for that layer
   */
  static extractStyle(wPlus: Float32Array, styleIndex: number): Float32Array {
    if (styleIndex < 0 || styleIndex >= ReStyleAdapter.N_STYLES) {
      throw new RangeError(`Style index ${styleIndex} out of range [0, ${ReStyleAdapter.N_STYLES})`);
    }
    const offset = styleIndex * ReStyleAdapter.LATENT_DIM;
    return wPlus.slice(offset, offset + ReStyleAdapter.LATENT_DIM);
  }

  /**
   * Interpolate between two W+ latent codes.
   * Useful for blending identity characteristics.
   *
   * @param wPlus1 First W+ latent
   * @param wPlus2 Second W+ latent
   * @param alpha Interpolation weight (0 = wPlus1, 1 = wPlus2)
   * @returns Interpolated W+ latent
   */
  static interpolate(
    wPlus1: Float32Array,
    wPlus2: Float32Array,
    alpha: number
  ): Float32Array {
    const result = new Float32Array(ReStyleAdapter.W_PLUS_SIZE);
    const oneMinusAlpha = 1 - alpha;
    for (let i = 0; i < result.length; i++) {
      result[i] = oneMinusAlpha * wPlus1[i] + alpha * wPlus2[i];
    }
    return result;
  }

  /**
   * Convert ImageData to PNG Blob via OffscreenCanvas.
   *
   * Preprocessing matches processing_utils.py lines 66-70:
   *   image = image.transpose(2, 0, 1).astype(float32) / 255.0
   *   image_tensor = torch.from_numpy(image).unsqueeze(0)
   *   image_tensor = image_tensor * 2.0 - 1.0
   * (The server-side endpoint handles the [-1,1] normalization internally)
   */
  private async imageDataToBlob(imageData: ImageData): Promise<Blob> {
    // Resize to 256×256 if not already (matching psp.py face_pool)
    const S = ReStyleAdapter.INPUT_SIZE;
    const canvas = new OffscreenCanvas(S, S);
    const ctx = canvas.getContext("2d")!;

    // If input is already the right size, draw directly
    if (imageData.width === S && imageData.height === S) {
      ctx.putImageData(imageData, 0, 0);
    } else {
      // Create temporary canvas at source size, then drawImage to resize
      const srcCanvas = new OffscreenCanvas(imageData.width, imageData.height);
      const srcCtx = srcCanvas.getContext("2d")!;
      srcCtx.putImageData(imageData, 0, 0);
      ctx.drawImage(srcCanvas, 0, 0, S, S);
    }

    return canvas.convertToBlob({ type: "image/png" });
  }

  /**
   * Decode base64 string to Uint8Array.
   */
  private base64ToBytes(base64: string): Uint8Array {
    // Strip data URI prefix if present
    const raw = base64.includes(",") ? base64.split(",")[1] : base64;
    const binary = atob(raw);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
}
