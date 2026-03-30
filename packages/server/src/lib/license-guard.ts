/**
 * License Guard — Runtime enforcement of model license compliance.
 *
 * Risk addressed: R02 — Non-commercial models enabled by default in production.
 *
 * When MORPHAZE_LICENSE_MODE=production, models classified as "research_only"
 * in configs/system/license_gates.json are BLOCKED from loading.
 *
 * Usage:
 *   import { assertModelLicensed } from '../lib/license-guard.js';
 *   assertModelLicensed('mica_mapping'); // throws in production mode
 */

import { readFileSync } from "fs";
import { resolve } from "path";

interface LicenseConfig {
  commercial: { models: string[] };
  research_only: { models: string[] };
  requires_review: { models: string[] };
  requires_attribution: { models: string[] };
}

let _config: LicenseConfig | null = null;

function loadConfig(): LicenseConfig {
  if (_config) return _config;
  try {
    const configPath = resolve(
      process.cwd(),
      "configs/system/license_gates.json"
    );
    _config = JSON.parse(readFileSync(configPath, "utf-8"));
    return _config!;
  } catch {
    // If config not found, allow everything (dev mode)
    console.warn("[LICENSE] license_gates.json not found — all models allowed");
    return {
      commercial: { models: [] },
      research_only: { models: [] },
      requires_review: { models: [] },
      requires_attribution: { models: [] },
    };
  }
}

/**
 * Check if a model is licensed for the current deployment mode.
 *
 * @param modelName - Registry model name (e.g., "mica_mapping")
 * @throws Error if model is non-commercial and MORPHAZE_LICENSE_MODE=production
 */
export function assertModelLicensed(modelName: string): void {
  const mode = process.env.MORPHAZE_LICENSE_MODE ?? "development";

  // Development mode allows everything
  if (mode !== "production") return;

  const config = loadConfig();

  // Check if model is in research_only list
  if (config.research_only.models.includes(modelName)) {
    throw new Error(
      `[LICENSE] Model '${modelName}' is classified as research-only (non-commercial). ` +
      `Cannot load in MORPHAZE_LICENSE_MODE=production. ` +
      `Either switch to development mode or obtain a commercial license.`
    );
  }

  // Check if model requires review
  if (config.requires_review.models.includes(modelName)) {
    console.warn(
      `[LICENSE] Model '${modelName}' requires license review before production use. ` +
      `Proceeding, but verify weight provenance.`
    );
  }

  // Log attribution requirement
  if (config.requires_attribution.models.includes(modelName)) {
    console.info(
      `[LICENSE] Model '${modelName}' requires attribution (CC-BY-4.0). ` +
      `Ensure FLAME attribution is displayed per NEXT_PUBLIC_FLAME_ATTRIBUTION.`
    );
  }
}

/**
 * Get license classification for a model.
 */
export function getModelLicenseClass(
  modelName: string
): "commercial" | "research_only" | "requires_review" | "unknown" {
  const config = loadConfig();
  if (config.commercial.models.includes(modelName)) return "commercial";
  if (config.research_only.models.includes(modelName)) return "research_only";
  if (config.requires_review.models.includes(modelName)) return "requires_review";
  return "unknown";
}

/**
 * List all models allowed in current deployment mode.
 */
export function getAllowedModels(): string[] {
  const mode = process.env.MORPHAZE_LICENSE_MODE ?? "development";
  const config = loadConfig();

  if (mode !== "production") {
    // Dev mode: all models allowed
    return [
      ...config.commercial.models,
      ...config.research_only.models,
      ...config.requires_review.models,
    ];
  }

  // Production: only commercial + reviewed
  return [...config.commercial.models, ...config.requires_review.models];
}
