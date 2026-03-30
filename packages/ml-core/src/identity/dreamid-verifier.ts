/**
 * DreamID Identity Verification Loop — Avatar Likeness Guarantor
 *
 * Based on REAL source code from:
 *   vendor/DreamID-Omni/README.md (architecture overview, lines 1-161)
 *   vendor/DreamID-Omni/dreamid_omni/utils/processing_utils.py (preprocessing, lines 15-91)
 *   vendor/insightface/python-package/insightface/model_zoo/arcface_onnx.py (identity)
 *
 * DreamID-Omni overview (from README.md):
 *   "Unified Framework for Controllable Human-Centric Audio-Video Generation"
 *   - Uses identity embeddings to ensure generated content preserves subject identity
 *   - Subject identity tags: <sub1>, <sub2> for multi-person generation
 *   - Input: cropped face image (similar to test_case/oneip/imgs/9/9.png)
 *   - Identity preservation is the core contribution
 *
 * Preprocessing (from processing_utils.py lines 15-91):
 *   - preprocess_image_tensor():
 *     image = cv2.imread → cv2.cvtColor(BGR2RGB)
 *     image = image.transpose(2,0,1).astype(float32) / 255.0
 *     image_tensor = torch.from_numpy(image).unsqueeze(0)
 *     image_tensor = image_tensor * 2.0 - 1.0  → normalized to [-1, 1]
 *     Resize to target area (default 720×720) with h_w_multiple_of=32
 *
 * Identity verification approach:
 *   This module implements a MANDATORY identity verification loop that ensures
 *   the generated avatar maintains ≥0.95 cosine similarity with the source selfie.
 *   If similarity drops below threshold, FLAME shape params are iteratively adjusted.
 *
 * Pipeline:
 *   1. Extract ArcFace identity embedding from source selfie (512-dim)
 *   2. Generate avatar render (via FLAME forward + renderer)
 *   3. Extract ArcFace identity embedding from rendered avatar face
 *   4. Compute cosine similarity between embeddings
 *   5. If similarity < 0.95: compute gradient of similarity w.r.t. shape params,
 *      adjust params via gradient ascent, goto step 2
 *   6. Repeat until similarity ≥ 0.95 or max iterations reached
 *
 * The identity encoder uses:
 *   vendor/insightface ArcFace (IResNet-100): 112×112 → 512-dim embedding
 *   (same as identity-encoder.ts in this package)
 */

import { IdentityEncoder } from "./identity-encoder";
import type { FLAMEParams, FLAMEMesh } from "@morphaze/flame";

export interface VerificationConfig {
  /** Target cosine similarity threshold (default 0.95) */
  similarityThreshold?: number;
  /** Maximum optimization iterations (default 20) */
  maxIterations?: number;
  /** Learning rate for shape parameter adjustment (default 0.005) */
  learningRate?: number;
  /** Finite difference step for numerical gradient (default 0.01) */
  finiteDiffStep?: number;
  /** Number of top shape params to optimize (default 50) */
  numActiveParams?: number;
  /** Momentum coefficient for gradient updates (default 0.9) */
  momentum?: number;
}

export interface VerificationResult {
  /** Final cosine similarity between selfie and avatar render */
  similarity: number;
  /** Number of optimization iterations performed */
  iterations: number;
  /** Optimized FLAME shape parameters */
  optimizedShapeParams: Float32Array;
  /** Whether the threshold was achieved */
  passed: boolean;
  /** Similarity history per iteration */
  history: number[];
}

/**
 * Callback to render the avatar and return a face crop for identity comparison.
 * The verifier does not own the renderer — it calls back into the pipeline.
 *
 * @param shapeParams Current FLAME shape parameters
 * @returns ImageData of the rendered avatar face (cropped, aligned for ArcFace)
 */
export type RenderCallback = (shapeParams: Float32Array) => Promise<ImageData>;

export class DreamIDVerifier {
  private identityEncoder: IdentityEncoder;
  private config: Required<VerificationConfig>;

  /**
   * ArcFace embedding dimension — from arcface_onnx.py:
   *   self.output_shape = outputs[0].shape  # (B, 512)
   */
  static readonly EMBED_DIM = 512;

  /**
   * FLAME shape parameter dimension — from MICA generator.py:
   *   Generator(512, 300, n_shape=300, ...)
   */
  static readonly SHAPE_DIM = 300;

  constructor(identityEncoder: IdentityEncoder, config?: VerificationConfig) {
    this.identityEncoder = identityEncoder;
    this.config = {
      similarityThreshold: config?.similarityThreshold ?? 0.95,
      maxIterations: config?.maxIterations ?? 20,
      learningRate: config?.learningRate ?? 0.005,
      finiteDiffStep: config?.finiteDiffStep ?? 0.01,
      numActiveParams: config?.numActiveParams ?? 50,
      momentum: config?.momentum ?? 0.9,
    };
  }

  /**
   * Run the MANDATORY identity verification and optimization loop.
   *
   * Algorithm:
   *   1. Encode selfie → reference embedding e_ref (512-dim, L2-normalized)
   *   2. Render avatar with current shape params
   *   3. Encode render → avatar embedding e_avatar
   *   4. sim = cosine_similarity(e_ref, e_avatar)
   *   5. If sim ≥ threshold → return (PASS)
   *   6. For each of the top-K shape params:
   *        Perturb param by +epsilon
   *        Render perturbed avatar, encode → e_perturbed
   *        grad_i = (cos_sim(e_ref, e_perturbed) - sim) / epsilon
   *      Update: shape_params += lr * grad (with momentum)
   *   7. Goto step 2
   *
   * This is a zeroth-order optimization (finite differences) because we
   * cannot backpropagate through the ONNX render pipeline.
   *
   * @param selfie Source selfie image (will be ArcFace-aligned externally)
   * @param initialShapeParams Starting FLAME shape params (e.g., from MICA)
   * @param renderFn Callback to render avatar and return face crop
   * @returns Verification result with optimized shape params
   */
  async verify(
    selfie: ImageData,
    initialShapeParams: Float32Array,
    renderFn: RenderCallback
  ): Promise<VerificationResult> {
    const {
      similarityThreshold,
      maxIterations,
      learningRate,
      finiteDiffStep,
      numActiveParams,
      momentum,
    } = this.config;

    // Step 1: Extract reference identity embedding from selfie
    // From arcface_onnx.py: blob → session.run → L2-normalized 512-dim
    const referenceEmbedding = await this.identityEncoder.encode(selfie);

    // Working copy of shape params
    const shapeParams = new Float32Array(initialShapeParams);
    const numParams = Math.min(numActiveParams, shapeParams.length);

    // Momentum buffer
    const velocities = new Float32Array(numParams);

    const history: number[] = [];

    for (let iter = 0; iter < maxIterations; iter++) {
      // Step 2: Render avatar with current shape params
      const avatarRender = await renderFn(shapeParams);

      // Step 3: Extract avatar identity embedding
      const avatarEmbedding = await this.identityEncoder.encode(avatarRender);

      // Step 4: Compute cosine similarity
      // From arcface_onnx.py compute_sim:
      //   sim = np.dot(feat1, feat2) / (norm(feat1) * norm(feat2))
      const sim = IdentityEncoder.computeSimilarity(referenceEmbedding, avatarEmbedding);
      history.push(sim);

      // Step 5: Check threshold
      if (sim >= similarityThreshold) {
        return {
          similarity: sim,
          iterations: iter + 1,
          optimizedShapeParams: new Float32Array(shapeParams),
          passed: true,
          history,
        };
      }

      // Step 6: Compute numerical gradient via finite differences
      // For each active shape param i:
      //   grad_i = (sim(params + e_i * eps) - sim(params)) / eps
      //
      // We only optimize the top-K most impactful shape params
      // (PCA components are ordered by variance, so first K capture most identity)
      const gradients = new Float32Array(numParams);

      for (let i = 0; i < numParams; i++) {
        const originalVal = shapeParams[i];

        // Perturb param i by +epsilon
        shapeParams[i] = originalVal + finiteDiffStep;

        // Render perturbed avatar
        const perturbedRender = await renderFn(shapeParams);
        const perturbedEmbedding = await this.identityEncoder.encode(perturbedRender);
        const perturbedSim = IdentityEncoder.computeSimilarity(
          referenceEmbedding,
          perturbedEmbedding
        );

        // Finite difference gradient
        gradients[i] = (perturbedSim - sim) / finiteDiffStep;

        // Restore original value
        shapeParams[i] = originalVal;
      }

      // Step 7: Update shape params with momentum SGD
      // v_t = momentum * v_{t-1} + lr * grad
      // params += v_t
      for (let i = 0; i < numParams; i++) {
        velocities[i] = momentum * velocities[i] + learningRate * gradients[i];
        shapeParams[i] += velocities[i];
      }

      // Clamp shape params to reasonable range (typically [-3, 3] standard deviations)
      for (let i = 0; i < shapeParams.length; i++) {
        shapeParams[i] = Math.max(-3.0, Math.min(3.0, shapeParams[i]));
      }
    }

    // Max iterations reached without achieving threshold
    const finalRender = await renderFn(shapeParams);
    const finalEmbedding = await this.identityEncoder.encode(finalRender);
    const finalSim = IdentityEncoder.computeSimilarity(referenceEmbedding, finalEmbedding);
    history.push(finalSim);

    return {
      similarity: finalSim,
      iterations: maxIterations,
      optimizedShapeParams: new Float32Array(shapeParams),
      passed: finalSim >= similarityThreshold,
      history,
    };
  }

  /**
   * Quick similarity check without optimization.
   * Useful for validation after the full pipeline completes.
   *
   * @param selfie Source selfie (ArcFace-aligned)
   * @param avatarRender Rendered avatar face (ArcFace-aligned)
   * @returns Cosine similarity in [0, 1]
   */
  async checkSimilarity(selfie: ImageData, avatarRender: ImageData): Promise<number> {
    const [selfieEmbed, avatarEmbed] = await Promise.all([
      this.identityEncoder.encode(selfie),
      this.identityEncoder.encode(avatarRender),
    ]);
    return IdentityEncoder.computeSimilarity(selfieEmbed, avatarEmbed);
  }

  /**
   * Batch verification for multi-view consistency.
   * Ensures the avatar looks like the same person from multiple angles.
   *
   * @param selfie Source selfie
   * @param multiViewRenders Array of avatar renders from different angles
   * @returns Per-view similarity scores and overall pass/fail
   */
  async verifyMultiView(
    selfie: ImageData,
    multiViewRenders: ImageData[]
  ): Promise<{ perViewSimilarity: number[]; minSimilarity: number; passed: boolean }> {
    const referenceEmbedding = await this.identityEncoder.encode(selfie);

    const similarities = await Promise.all(
      multiViewRenders.map(async (render) => {
        const renderEmbedding = await this.identityEncoder.encode(render);
        return IdentityEncoder.computeSimilarity(referenceEmbedding, renderEmbedding);
      })
    );

    const minSimilarity = Math.min(...similarities);

    return {
      perViewSimilarity: similarities,
      minSimilarity,
      passed: minSimilarity >= this.config.similarityThreshold,
    };
  }
}
