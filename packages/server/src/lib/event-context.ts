/**
 * Universal Event Context — carried by every API call, SDK event, webhook,
 * inference, and R2 operation across the platform.
 *
 * This is the single source of truth for who did what, when, where,
 * on which tier, in which capture mode, from which SDK.
 */

import { randomBytes } from 'crypto';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface GeoInfo {
  country: string;          // ISO 3166-1 alpha-2
  region?: string;          // State/province
  city?: string;            // City (consent required for EU)
  timezone?: string;
  company?: string;         // Reverse DNS company detection
  isEU: boolean;
}

/**
 * Where inference execution actually happened. Used to distinguish
 * browser-local, server-GPU, and fallback paths in metrics and analytics.
 */
export type ExecutionOrigin =
  | 'browser_webgpu'    // ONNX Runtime Web + WebGPU EP
  | 'browser_wasm'      // ONNX Runtime Web + WASM EP (CPU fallback)
  | 'browser_webgl'     // ONNX Runtime Web + WebGL EP
  | 'server_gpu'        // Server-side ONNX Runtime + CUDA
  | 'server_cpu'        // Server-side ONNX Runtime + CPU
  | 'hf_space';         // HuggingFace Spaces demo fallback

export interface EventContext {
  // Identity
  orgId: string;
  projectId: string;
  userId?: string;
  apiKeyId: string;

  // Session
  sessionId?: string;
  jobId?: string;
  correlationId: string;

  // Platform
  tier: string;
  mode: string;
  captureMode?: string;
  sdkType: string;
  sdkVersion: string;

  // Execution origin (browser-first telemetry)
  /** Where inference ran — browser_webgpu, browser_wasm, server_gpu, etc. */
  executionOrigin?: ExecutionOrigin;
  /** Browser device tier (1=WebGPU, 2=WebGL, 3=Basic) reported by client */
  browserDeviceTier?: 1 | 2 | 3;

  // Geo (consent-gated)
  geo?: GeoInfo;

  // Timing
  timestamp: string;
  requestDurationMs?: number;

  // Consent
  analyticsConsent?: boolean;

  // Metering
  tokensUsed?: number;
  quotaRemaining?: number;
  isBillable: boolean;
}

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

/** Generate a unique correlation ID for request tracing across services. */
export function generateCorrelationId(): string {
  return `cor_${randomBytes(12).toString('hex')}`;
}

/** EU country codes (EEA + UK) for GDPR consent gating. */
const EU_COUNTRIES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR',
  'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL',
  'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  'IS', 'LI', 'NO', // EEA
  'GB', // UK GDPR
]);

/** Check if a country code requires GDPR consent. */
export function isEUCountry(countryCode: string): boolean {
  return EU_COUNTRIES.has(countryCode.toUpperCase());
}

/** Create a minimal context for internal/background operations. */
export function internalContext(orgId: string, description: string): EventContext {
  return {
    orgId,
    projectId: 'internal',
    apiKeyId: 'system',
    correlationId: generateCorrelationId(),
    tier: 'standard',
    mode: 'standard',
    sdkType: 'system',
    sdkVersion: '0.0.0',
    timestamp: new Date().toISOString(),
    isBillable: false,
  };
}
