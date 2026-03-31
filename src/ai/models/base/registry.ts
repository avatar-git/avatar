/**
 * Model Registry — Central registry for all AI models in the pipeline.
 *
 * Loads from configs/models/model_registry.json and provides:
 * - Model lookup by ID
 * - Status filtering (production vs research)
 * - Weight availability checking
 * - Feature flag gating
 */

import type { ModelManifestEntry, ModelStatus, FeatureFlags } from './types';

export class ModelRegistry {
  private models: Map<string, ModelManifestEntry> = new Map();

  constructor(manifest: ModelManifestEntry[]) {
    for (const entry of manifest) {
      this.models.set(entry.id, entry);
    }
  }

  /** Get a model by ID */
  get(id: string): ModelManifestEntry | undefined {
    return this.models.get(id);
  }

  /** Get all models */
  getAll(): ModelManifestEntry[] {
    return Array.from(this.models.values());
  }

  /** Get models filtered by status */
  getByStatus(status: ModelStatus): ModelManifestEntry[] {
    return this.getAll().filter((m) => m.status === status);
  }

  /** Get production-approved models only */
  getProductionModels(): ModelManifestEntry[] {
    return this.getByStatus('APPROVED_FOR_PRODUCTION');
  }

  /** Get research-only models */
  getResearchModels(): ModelManifestEntry[] {
    return this.getByStatus('APPROVED_FOR_RESEARCH_ONLY');
  }

  /** Get blocked models with reasons */
  getBlockedModels(): ModelManifestEntry[] {
    return this.getAll().filter((m) =>
      m.status.startsWith('BLOCKED_')
    );
  }

  /** Check if a model is enabled by feature flags */
  isEnabled(id: string, flags: FeatureFlags): boolean {
    const model = this.get(id);
    if (!model) return false;
    const flagKey = model.featureFlag as keyof FeatureFlags;
    return flags[flagKey] ?? false;
  }

  /** Get models enabled by current feature flags */
  getEnabledModels(flags: FeatureFlags): ModelManifestEntry[] {
    return this.getAll().filter((m) => this.isEnabled(m.id, flags));
  }

  /** Validate that no research-only models are enabled in production */
  validateProductionConfig(flags: FeatureFlags): {
    valid: boolean;
    violations: string[];
  } {
    const violations: string[] = [];

    for (const model of this.getAll()) {
      const flagKey = model.featureFlag as keyof FeatureFlags;
      const isEnabled = flags[flagKey] ?? false;

      if (isEnabled && model.status !== 'APPROVED_FOR_PRODUCTION') {
        violations.push(
          `${model.id} is enabled but status is ${model.status}: ${model.statusReason}`
        );
      }
    }

    return {
      valid: violations.length === 0,
      violations,
    };
  }

  /** Check weight availability for all enabled models */
  checkWeights(flags: FeatureFlags): {
    available: string[];
    missing: string[];
    needsManualDownload: string[];
  } {
    const available: string[] = [];
    const missing: string[] = [];
    const needsManualDownload: string[] = [];

    for (const model of this.getEnabledModels(flags)) {
      for (const weight of model.weights) {
        if (weight.presentLocally) {
          available.push(`${model.id}/${weight.filename}`);
        } else if (weight.requiresManualAcceptance) {
          needsManualDownload.push(
            `${model.id}/${weight.filename}: ${weight.manualInstructions}`
          );
        } else {
          missing.push(`${model.id}/${weight.filename}`);
        }
      }
    }

    return { available, missing, needsManualDownload };
  }

  /** Generate production readiness report */
  generateReport(flags: FeatureFlags): object {
    const config = this.validateProductionConfig(flags);
    const weights = this.checkWeights(flags);

    return {
      timestamp: new Date().toISOString(),
      totalModels: this.getAll().length,
      productionApproved: this.getProductionModels().length,
      researchOnly: this.getResearchModels().length,
      blocked: this.getBlockedModels().length,
      enabled: this.getEnabledModels(flags).length,
      configValid: config.valid,
      configViolations: config.violations,
      weightsAvailable: weights.available.length,
      weightsMissing: weights.missing.length,
      weightsNeedManualDownload: weights.needsManualDownload.length,
      details: {
        production: this.getProductionModels().map((m) => m.id),
        research: this.getResearchModels().map((m) => m.id),
        blocked: this.getBlockedModels().map((m) => ({
          id: m.id,
          status: m.status,
          reason: m.statusReason,
        })),
        missingWeights: weights.missing,
        manualDownloads: weights.needsManualDownload,
      },
    };
  }
}
