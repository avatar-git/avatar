/**
 * Browser-Safe ML Models
 *
 * ONLY models that run in-browser via ONNX Runtime Web (WebGPU/WASM).
 * Total budget: <250MB ONNX.
 *
 * Allowed models:
 * - InsightFace det_10g (16MB) — face detection
 * - InsightFace w600k_r50 (167MB) — identity matching
 * - 3DDFA_V2 (3MB) — fast alignment
 * - DECA MobileNetV2 (10MB) — quick preview
 * - BiSeNet (5MB) — optional face segmentation
 * - MediaPipe Face Mesh (<5MB) — 468 landmarks
 *
 * FORBIDDEN models (server-only):
 * - MICA, DECA ResNet50, DECA Detail, GFPGAN, ESRGAN, ReStyle
 * - SMIRK, EMOCA, SPECTRE, VOCA, Audio2Face, FaceFormer
 *
 * See: docs/architecture/RUNTIME_BOUNDARY_HARDENING.md
 */

export type { BrowserTier, BrowserCapabilities } from '@morphaze/ml-shared-types';

// === Browser Tier Detection ===

export type { BrowserTier } from '@morphaze/ml-shared-types';

/**
 * Detect browser capability tier.
 *
 * Tier A (Full): Desktop + flagship mobile → load all browser models (~250MB)
 * Tier B (Light): Mid-range mobile → InsightFace det + 3DDFA + MediaPipe (~25MB)
 * Tier C (Capture Only): Low-end → no local inference, just camera + upload
 *
 * Detection uses: navigator.deviceMemory, GPU capability probe, thermal state.
 */
export async function detectBrowserTier(): Promise<import('@morphaze/ml-shared-types').BrowserCapabilities> {
  const deviceMemoryGB = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
  const hasWebGPU = 'gpu' in navigator;

  // Tier A: 8GB+ RAM and WebGPU
  if (deviceMemoryGB >= 8 && hasWebGPU) {
    return {
      tier: 'A',
      hasWebGPU: true,
      deviceMemoryGB,
      availableModels: ['insightface_det', 'insightface_arcface', '3ddfa_v2', 'deca_mbv2', 'bisenet', 'mediapipe'],
      totalModelSizeMB: 206,
    };
  }

  // Tier B: 4GB+ RAM
  if (deviceMemoryGB >= 4) {
    return {
      tier: 'B',
      hasWebGPU,
      deviceMemoryGB,
      availableModels: ['insightface_det', '3ddfa_v2', 'mediapipe'],
      totalModelSizeMB: 24,
    };
  }

  // Tier C: Low-end
  return {
    tier: 'C',
    hasWebGPU: false,
    deviceMemoryGB,
    availableModels: ['mediapipe'],
    totalModelSizeMB: 5,
  };
}

// === Progressive Model Loader ===

export interface ModelLoadState {
  phase: 'cold' | 'mediapipe' | 'detection' | 'alignment' | 'preview' | 'full';
  loadedModels: string[];
  totalLoadedMB: number;
}

/**
 * Progressive model loading strategy.
 *
 * Phase 1 (cold):      Nothing loaded (page load)
 * Phase 2 (mediapipe): MediaPipe WASM (<5MB) — on camera permission
 * Phase 3 (detection): + InsightFace det (16MB) — after MediaPipe ready
 * Phase 4 (alignment): + 3DDFA (3MB) — after first face detected
 * Phase 5 (preview):   + DECA MBV2 (10MB) — after alignment stable
 * Phase 6 (full):      + ArcFace (167MB) + BiSeNet (5MB) — only Tier A
 */
export function getLoadPlan(tier: import('@morphaze/ml-shared-types').BrowserTier): string[][] {
  const phases: string[][] = [
    [], // Phase 0: cold
    ['mediapipe'], // Phase 1: camera ready
    ['insightface_det'], // Phase 2: face detection
    ['3ddfa_v2'], // Phase 3: alignment
  ];

  if (tier === 'A' || tier === 'B') {
    phases.push(['deca_mbv2']); // Phase 4: preview
  }

  if (tier === 'A') {
    phases.push(['insightface_arcface', 'bisenet']); // Phase 5: full
  }

  return phases;
}

// === Capture Quality Scoring (from MOBILE_SDK_CAPTURE_GUIDELINES) ===

export interface FrameQualityScore {
  overall: number;
  sharpness: number;
  faceSizeRatio: number;
  lightingBalance: number;
  faceVisibility: number;
  poseAccuracy: number;
}

/**
 * Score a capture frame for quality.
 * Formula: 0.3*sharpness + 0.2*faceSizeRatio + 0.2*lightingBalance + 0.15*faceVisibility + 0.15*poseAccuracy
 * Auto-reject frames < 0.3
 */
export function scoreFrame(metrics: Omit<FrameQualityScore, 'overall'>): FrameQualityScore {
  const overall =
    0.3 * metrics.sharpness +
    0.2 * metrics.faceSizeRatio +
    0.2 * metrics.lightingBalance +
    0.15 * metrics.faceVisibility +
    0.15 * metrics.poseAccuracy;

  return { ...metrics, overall };
}

/** Minimum quality threshold — frames below this are auto-rejected */
export const MIN_FRAME_QUALITY = 0.3;

// === Forbidden Model Check ===

const FORBIDDEN_IN_BROWSER = new Set([
  'mica', 'deca_res50', 'deca_detail', 'gfpgan', 'esrgan', 'restyle',
  'smirk', 'emoca', 'spectre', 'voca', 'audio2face', 'faceformer',
]);

/**
 * Runtime check: throws if attempting to load a server-only model in browser.
 */
export function assertBrowserSafe(modelId: string): void {
  if (FORBIDDEN_IN_BROWSER.has(modelId)) {
    throw new Error(
      `Model '${modelId}' is server-only and cannot run in browser. ` +
      `See docs/architecture/RUNTIME_BOUNDARY_HARDENING.md`,
    );
  }
}

// === Non-Commercial License Guard ===

/**
 * Models with non-commercial licenses that MUST NOT be used in production
 * without explicit commercial licensing agreements.
 *
 * - insightface_arcface (w600k_r50): Non-commercial per InsightFace model zoo
 * - mica: MPI Non-Commercial License
 * - smirk, spark, spectre: CC-BY-NC-SA 4.0
 * - emoca, inferno, voca, metrical_tracker: MPI Non-Commercial
 * - gaussian_avatars: Custom non-commercial
 *
 * In NODE_ENV=production, these models are blocked unless
 * MORPHAZE_ALLOW_NC_MODELS=true is explicitly set (for licensed deployments).
 */
const NON_COMMERCIAL_MODELS = new Set([
  'insightface_arcface', 'mica', 'smirk', 'spark', 'spectre',
  'emoca', 'inferno', 'voca', 'metrical_tracker', 'gaussian_avatars',
]);

/**
 * Runtime check: blocks non-commercial models in production unless explicitly allowed.
 * This prevents accidental license violations in deployed SaaS.
 */
export function assertCommercialSafe(modelId: string): void {
  if (!NON_COMMERCIAL_MODELS.has(modelId)) return;

  const isProduction = typeof process !== 'undefined' && process.env?.NODE_ENV === 'production';
  const isAllowed = typeof process !== 'undefined' && process.env?.MORPHAZE_ALLOW_NC_MODELS === 'true';

  if (isProduction && !isAllowed) {
    throw new Error(
      `Model '${modelId}' has a non-commercial license and is blocked in production. ` +
      `Set MORPHAZE_ALLOW_NC_MODELS=true if you have obtained a commercial license. ` +
      `See docs/architecture/morphaze-risk-register.md for details.`,
    );
  }
}
