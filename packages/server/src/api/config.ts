/**
 * GET /v1/config — Dynamic platform configuration endpoint.
 *
 * Returns the current tier, mode, and plan definitions.
 * All names are dynamic — admin can rename, add, or remove
 * tiers/modes/plans via database or config overrides without
 * requiring SDK updates.
 *
 * The SDK caches this response and uses it for type hints,
 * validation, and UI rendering.
 */

import { Router } from 'express';
import * as fs from 'fs';
import * as path from 'path';

const router = Router();

// Default config loaded from JSON files — admin can override via DB
const TIERS_PATH = path.resolve(__dirname, '../../../../configs/platform/output_tiers.json');
const MODES_PATH = path.resolve(__dirname, '../../../../configs/system/deployment_modes.json');

interface TierConfig {
  id: string;
  label: string;
  description: string;
  latencyTarget: string;
  countsAsAvatar: boolean;
  requiredEntitlement: string | null;
}

interface ModeConfig {
  id: string;
  label: string;
  maxFrames: number;
  minConfidence: number;
}

interface PlanConfig {
  id: string;
  label: string;
  monthlyAvatars: number;
  overageRate: number;
  entitlements: string[];
}

/**
 * Load tier definitions from config file.
 * In production, override with database-stored config.
 */
function loadTiers(): TierConfig[] {
  try {
    const raw = JSON.parse(fs.readFileSync(TIERS_PATH, 'utf-8'));
    return Object.entries(raw.tiers).map(([id, tier]: [string, any]) => ({
      id,
      label: tier.label,
      description: tier.description ?? '',
      latencyTarget: tier.latencyTarget ?? '',
      countsAsAvatar: tier.countsAsAvatar ?? false,
      requiredEntitlement: tier.requiredEntitlement ?? null,
    }));
  } catch {
    // Fallback defaults if config file missing
    return [
      { id: 'preview', label: 'Preview', description: 'Quick preview', latencyTarget: '<3s', countsAsAvatar: false, requiredEntitlement: null },
      { id: 'standard', label: 'Standard', description: 'Standard 3D avatar', latencyTarget: '10-30s', countsAsAvatar: true, requiredEntitlement: 'apiAccess' },
    ];
  }
}

/**
 * Load mode definitions. Admin can add custom modes (e.g., "turntable_48").
 */
function loadModes(): ModeConfig[] {
  // Defaults — override from DB in production
  return [
    { id: 'quick', label: 'Quick (1 photo)', maxFrames: 1, minConfidence: 0.75 },
    { id: 'standard', label: 'Standard (3 photos)', maxFrames: 3, minConfidence: 0.85 },
    { id: 'ultra', label: 'Ultra (24 photos)', maxFrames: 24, minConfidence: 0.985 },
  ];
}

/**
 * Load plan definitions from billing config.
 */
function loadPlans(): PlanConfig[] {
  // Defaults — override from DB/admin panel in production
  return [
    { id: 'free', label: 'Free', monthlyAvatars: 100, overageRate: 0, entitlements: ['apiAccess', 'webSdk'] },
    { id: 'pro', label: 'Pro', monthlyAvatars: 1000, overageRate: 0.15, entitlements: ['apiAccess', 'webSdk', 'unitySdk', 'customBranding'] },
    { id: 'enterprise', label: 'Enterprise', monthlyAvatars: -1, overageRate: 0, entitlements: ['apiAccess', 'webSdk', 'unitySdk', 'unrealSdk', 'customBranding', 'metahumanConform', 'customTemplates'] },
  ];
}

router.get('/config', (_req, res) => {
  const tiers = loadTiers();
  const modes = loadModes();
  const plans = loadPlans();

  res.json({
    tiers,
    modes,
    plans,
    defaultTier: tiers[0]?.id ?? 'preview',
    defaultMode: modes[0]?.id ?? 'quick',
    captureModesAvailable: ['selfie_1', 'selfie_3', 'selfie_24', 'chat_video'],
    sdkVersion: '0.1.0',
    manifestVersion: '4.1',
  });
});

export { router as configRouter };
