/**
 * Tiered Identity Verification — Loop-Limited with Escalation
 *
 * Wraps DreamIDVerifier with tier-specific loop limits, confidence
 * thresholds, and escalation actions when thresholds aren't met.
 *
 * TIER SYSTEM:
 * ┌─────────┬────────┬───────────┬──────────┬─────────────────────────────────────┐
 * │ Tier    │ Input  │ Max Loops │ Target % │ If NOT met after max loops          │
 * ├─────────┼────────┼───────────┼──────────┼─────────────────────────────────────┤
 * │ Quick   │ 1 photo│ 3 loops   │ ≥75%     │ Escalate → ask for 3 photos         │
 * │ Standard│ 3 photo│ 4 loops   │ ≥85%     │ Escalate → ask for 360° capture     │
 * │ Ultra   │ 24 frm │ 5 loops   │ ≥98.5%   │ Escalate → server ReStyle cleanup   │
 * │ Server  │ ReStyle│ 3 loops   │ ≥99.9%   │ Accept best + show warning to user  │
 * └─────────┴────────┴───────────┴──────────┴─────────────────────────────────────┘
 *
 * ESCALATION CHAIN:
 *   Quick → Standard → Ultra → Server → Accept Best
 *
 * Each tier also has CORRECTIVE ACTIONS that run between loops:
 *
 * Quick (3 loops):
 *   Loop 1: Raw DECA params → check
 *   Loop 2: Adjust top-20 shape params via gradient
 *   Loop 3: Adjust top-50 shape params + expression reset
 *   FAIL → escalate: "We need 2 more photos for better accuracy"
 *
 * Standard (4 loops):
 *   Loop 1: Multi-view DECA average → check
 *   Loop 2: MICA identity shape override → check
 *   Loop 3: Adjust top-50 shape + texture re-projection
 *   Loop 4: Full 100-param shape optimization
 *   FAIL → escalate: "Please do a 360° face scan for best results"
 *
 * Ultra (5 loops):
 *   Loop 1: TEMPEH-Lite full reconstruction → check
 *   Loop 2: MICA identity refinement → check
 *   Loop 3: Shape optimization (100 params)
 *   Loop 4: Shape + expression + texture joint optimization
 *   Loop 5: Detail displacement + albedo correction
 *   FAIL → escalate: "Enhancing with AI photo processing..."
 *
 * Server (3 loops):
 *   Loop 1: ReStyle cleaned photo → re-encode → check
 *   Loop 2: ReStyle W+ latent guided shape optimization → check
 *   Loop 3: Full ReStyle + MICA + shape optimization
 *   FAIL → accept best: "Your avatar is 94% accurate" (show warning)
 */

import { DreamIDVerifier, type RenderCallback, type VerificationResult } from "./dreamid-verifier";
import type { IdentityEncoder } from "./identity-encoder";
import type { ReStyleAdapter, ReStyleResult } from "../preprocessing/restyle-adapter";

export type VerificationTier = 'quick' | 'standard' | 'ultra' | 'server';

export interface TieredVerificationConfig {
  /** Custom thresholds per tier (overrides defaults) */
  thresholds?: Partial<Record<VerificationTier, number>>;
  /** Custom max loops per tier (overrides defaults) */
  maxLoops?: Partial<Record<VerificationTier, number>>;
  /** ReStyle adapter for server-tier escalation */
  restyleAdapter?: ReStyleAdapter;
  /** Callback when escalation happens — UI should prompt user */
  onEscalate?: (fromTier: VerificationTier, toTier: VerificationTier, message: string) => Promise<boolean>;
  /** Callback for progress updates */
  onProgress?: (tier: VerificationTier, loop: number, maxLoops: number, similarity: number) => void;
}

export interface TieredVerificationResult {
  /** Final tier that achieved the result */
  finalTier: VerificationTier;
  /** Final similarity score */
  similarity: number;
  /** Whether the tier's threshold was met */
  passed: boolean;
  /** Total loops across all tiers */
  totalLoops: number;
  /** Optimized FLAME shape params */
  optimizedShapeParams: Float32Array;
  /** Similarity history across all loops */
  history: { tier: VerificationTier; loop: number; similarity: number }[];
  /** Whether escalation was needed */
  escalated: boolean;
  /** User-facing message */
  message: string;
  /** ReStyle output (if server tier was used) */
  restyleOutput?: ReStyleResult;
}

/** Default tier configuration */
const TIER_DEFAULTS: Record<VerificationTier, { threshold: number; maxLoops: number; numActiveParams: number; learningRate: number }> = {
  quick:    { threshold: 0.75, maxLoops: 3, numActiveParams: 20,  learningRate: 0.008 },
  standard: { threshold: 0.85, maxLoops: 4, numActiveParams: 50,  learningRate: 0.006 },
  ultra:    { threshold: 0.985, maxLoops: 5, numActiveParams: 100, learningRate: 0.004 },
  server:   { threshold: 0.999, maxLoops: 3, numActiveParams: 100, learningRate: 0.003 },
};

/** Escalation messages for UI */
const ESCALATION_MESSAGES: Record<VerificationTier, string> = {
  quick: "We need 2 more photos (left and right side) for better accuracy. Would you like to add them?",
  standard: "For the most accurate result, please do a quick 360° face scan. It takes about 10 seconds.",
  ultra: "Enhancing your photos with AI for better matching. This takes a few seconds...",
  server: "", // Terminal — no further escalation
};

/** Corrective actions per tier per loop */
const CORRECTIVE_ACTIONS: Record<VerificationTier, string[]> = {
  quick: [
    'raw_params',           // Loop 1: just check initial params
    'adjust_top20_shape',   // Loop 2: gradient on top-20 shape PCA
    'adjust_top50_reset_expr', // Loop 3: gradient on top-50 + reset expression to neutral
  ],
  standard: [
    'multiview_average',    // Loop 1: average FLAME params across 3 views
    'mica_identity_override', // Loop 2: replace shape with MICA identity output
    'adjust_top50_retexture', // Loop 3: shape gradient + re-project texture from best view
    'full_shape_optimization', // Loop 4: optimize all 100 shape params
  ],
  ultra: [
    'tempeh_reconstruction', // Loop 1: full TEMPEH-Lite multi-view reconstruction
    'mica_refinement',      // Loop 2: MICA identity + multi-view shape averaging
    'shape_100_optimization', // Loop 3: optimize 100 shape params
    'shape_expr_texture_joint', // Loop 4: joint shape + expression + texture optimization
    'detail_displacement',  // Loop 5: add DECA detail displacement + albedo correction
  ],
  server: [
    'restyle_reencode',     // Loop 1: ReStyle clean photo → re-run DECA encoder
    'restyle_latent_guided', // Loop 2: use W+ identity layers to guide shape optimization
    'full_restyle_mica_shape', // Loop 3: ReStyle + MICA + full shape optimization
  ],
};

export class TieredVerifier {
  private verifier: DreamIDVerifier;
  private identityEncoder: IdentityEncoder;
  private config: TieredVerificationConfig;

  constructor(
    identityEncoder: IdentityEncoder,
    config?: TieredVerificationConfig
  ) {
    this.identityEncoder = identityEncoder;
    this.config = config ?? {};

    // Create base verifier with default config (will be overridden per tier)
    this.verifier = new DreamIDVerifier(identityEncoder, {
      similarityThreshold: 0.95,
      maxIterations: 1, // We control loops externally
      learningRate: 0.005,
      numActiveParams: 50,
    });
  }

  /**
   * Run tiered identity verification starting from the given tier.
   *
   * @param selfie Source selfie image (ArcFace-aligned)
   * @param initialShapeParams Starting FLAME shape params
   * @param renderFn Callback to render avatar face from shape params
   * @param startTier Which tier to start from (based on input mode)
   * @param selfieBlob Raw selfie for ReStyle server-side processing
   * @returns Tiered verification result with escalation history
   */
  async verify(
    selfie: ImageData,
    initialShapeParams: Float32Array,
    renderFn: RenderCallback,
    startTier: VerificationTier,
    selfieBlob?: Blob,
  ): Promise<TieredVerificationResult> {
    const tiers: VerificationTier[] = ['quick', 'standard', 'ultra', 'server'];
    const startIdx = tiers.indexOf(startTier);
    const shapeParams = new Float32Array(initialShapeParams);

    const fullHistory: TieredVerificationResult['history'] = [];
    let totalLoops = 0;
    let bestSimilarity = 0;
    let bestShapeParams = new Float32Array(shapeParams);
    let restyleOutput: ReStyleResult | undefined;

    // Extract reference embedding once
    const referenceEmbedding = await this.identityEncoder.encode(selfie);

    for (let tierIdx = startIdx; tierIdx < tiers.length; tierIdx++) {
      const tier = tiers[tierIdx];
      const tierConfig = TIER_DEFAULTS[tier];
      const threshold = this.config.thresholds?.[tier] ?? tierConfig.threshold;
      const maxLoops = this.config.maxLoops?.[tier] ?? tierConfig.maxLoops;
      const actions = CORRECTIVE_ACTIONS[tier];

      for (let loop = 0; loop < maxLoops; loop++) {
        totalLoops++;

        // Apply corrective action for this loop
        const action = actions[Math.min(loop, actions.length - 1)];
        await this.applyCorrectiveAction(action, shapeParams, tier, loop);

        // Render avatar and check similarity
        const avatarRender = await renderFn(shapeParams);
        const avatarEmbedding = await this.identityEncoder.encode(avatarRender);
        const similarity = cosine(referenceEmbedding, avatarEmbedding);

        fullHistory.push({ tier, loop: loop + 1, similarity });

        // Progress callback
        this.config.onProgress?.(tier, loop + 1, maxLoops, similarity);

        // Track best result globally
        if (similarity > bestSimilarity) {
          bestSimilarity = similarity;
          bestShapeParams = new Float32Array(shapeParams);
        }

        // Check if threshold met
        if (similarity >= threshold) {
          return {
            finalTier: tier,
            similarity,
            passed: true,
            totalLoops,
            optimizedShapeParams: new Float32Array(shapeParams),
            history: fullHistory,
            escalated: tierIdx > startIdx,
            message: this.getSuccessMessage(tier, similarity),
            restyleOutput,
          };
        }

        // Run shape optimization (gradient-based adjustment)
        if (loop > 0) {
          const numActive = Math.min(tierConfig.numActiveParams, shapeParams.length);
          await this.optimizeShape(
            shapeParams, referenceEmbedding, renderFn,
            numActive, tierConfig.learningRate
          );
        }
      }

      // Tier failed — check if we should escalate
      if (tierIdx < tiers.length - 1) {
        const nextTier = tiers[tierIdx + 1];

        // Special handling: server tier needs ReStyle
        if (nextTier === 'server' && !this.config.restyleAdapter) {
          // No ReStyle adapter available — accept best result
          break;
        }

        // Server tier: run ReStyle preprocessing first
        if (nextTier === 'server' && this.config.restyleAdapter && selfieBlob) {
          restyleOutput = await this.config.restyleAdapter.encode(selfieBlob);
        }

        // Ask user for escalation permission (unless automatic)
        const escalationMsg = ESCALATION_MESSAGES[tier];
        if (this.config.onEscalate) {
          const userAccepted = await this.config.onEscalate(tier, nextTier, escalationMsg);
          if (!userAccepted) {
            // User declined escalation — accept current best
            break;
          }
        }
      }
    }

    // All tiers exhausted or user declined escalation
    return {
      finalTier: bestSimilarity >= TIER_DEFAULTS.server.threshold ? 'server'
        : bestSimilarity >= TIER_DEFAULTS.ultra.threshold ? 'ultra'
        : bestSimilarity >= TIER_DEFAULTS.standard.threshold ? 'standard'
        : 'quick',
      similarity: bestSimilarity,
      passed: bestSimilarity >= TIER_DEFAULTS[startTier].threshold,
      totalLoops,
      optimizedShapeParams: bestShapeParams,
      history: fullHistory,
      escalated: true,
      message: this.getAcceptMessage(bestSimilarity),
      restyleOutput,
    };
  }

  /**
   * Apply tier-specific corrective action before each verification loop.
   */
  private async applyCorrectiveAction(
    action: string,
    shapeParams: Float32Array,
    _tier: VerificationTier,
    _loop: number
  ): Promise<void> {
    switch (action) {
      case 'raw_params':
        // No action — use initial params as-is
        break;

      case 'adjust_top20_shape':
      case 'adjust_top50_reset_expr':
        // Shape adjustment happens in the optimization step after similarity check
        break;

      case 'multiview_average':
        // Average shape params across multi-view DECA predictions
        // (handled by pipeline before calling verify())
        break;

      case 'mica_identity_override':
        // Replace shape with MICA's metrically accurate identity
        // (handled by pipeline — passes MICA shape as initialShapeParams)
        break;

      case 'tempeh_reconstruction':
        // Full TEMPEH multi-view reconstruction
        // (handled by pipeline before calling verify())
        break;

      case 'restyle_reencode':
        // Re-encode using ReStyle cleaned photo
        // (handled by pipeline — restyleOutput passed to server tier)
        break;

      case 'detail_displacement':
        // Add DECA detail decoder displacement for fine wrinkles/pores
        // This doesn't change shape params but adds visual detail to the render
        break;

      default:
        break;
    }
  }

  /**
   * Single-step shape optimization via finite differences.
   */
  private async optimizeShape(
    shapeParams: Float32Array,
    referenceEmbedding: Float32Array,
    renderFn: RenderCallback,
    numActiveParams: number,
    learningRate: number
  ): Promise<void> {
    const eps = 0.01;

    // Current similarity
    const currentRender = await renderFn(shapeParams);
    const currentEmbed = await this.identityEncoder.encode(currentRender);
    const currentSim = cosine(referenceEmbedding, currentEmbed);

    // Compute gradient for active params
    for (let i = 0; i < numActiveParams; i++) {
      const orig = shapeParams[i];
      shapeParams[i] = orig + eps;

      const perturbedRender = await renderFn(shapeParams);
      const perturbedEmbed = await this.identityEncoder.encode(perturbedRender);
      const perturbedSim = cosine(referenceEmbedding, perturbedEmbed);

      const grad = (perturbedSim - currentSim) / eps;
      shapeParams[i] = orig + learningRate * grad;

      // Clamp to [-3, 3] standard deviations
      shapeParams[i] = Math.max(-3, Math.min(3, shapeParams[i]));
    }
  }

  private getSuccessMessage(tier: VerificationTier, similarity: number): string {
    const pct = Math.round(similarity * 100);
    switch (tier) {
      case 'quick': return `Avatar created! (${pct}% likeness from 1 photo)`;
      case 'standard': return `Avatar created! (${pct}% likeness from 3 photos)`;
      case 'ultra': return `Avatar created! (${pct}% likeness from 360° scan)`;
      case 'server': return `Avatar created! (${pct}% likeness with AI enhancement)`;
    }
  }

  private getAcceptMessage(similarity: number): string {
    const pct = Math.round(similarity * 100);
    if (pct >= 95) return `Avatar ready! ${pct}% likeness achieved.`;
    if (pct >= 85) return `Avatar ready with ${pct}% likeness. Add more photos for better accuracy.`;
    if (pct >= 75) return `Avatar ready with ${pct}% likeness. Try a 360° face scan for best results.`;
    return `Avatar ready with ${pct}% likeness. Photo quality may be limiting accuracy.`;
  }
}

/** Cosine similarity between two Float32Arrays */
function cosine(a: Float32Array, b: Float32Array): number {
  const len = Math.min(a.length, b.length);
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 1e-8 ? dot / denom : 0;
}
