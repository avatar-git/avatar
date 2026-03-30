/**
 * Deployment Mode Configuration
 *
 * Loads active deployment mode from configs/system/deployment_modes.json
 * and gates features based on the mode.
 *
 * Set via DEPLOYMENT_MODE env var. Defaults to 'dev_local'.
 */

import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

export interface DeploymentMode {
  label: string;
  description: string;
  browser_inference: boolean;
  server_gpu: boolean;
  server_reconstruction: boolean;
  unreal_worker: boolean;
  hf_space_fallback: boolean;
  max_tier: string;
  mistral_enabled: boolean;
  developer_sandbox: boolean;
  webhook_delivery_enabled: boolean;
  notes: string;
}

interface DeploymentConfig {
  modes: Record<string, DeploymentMode>;
  tier_requirements?: Record<string, unknown>;
}

// Cached config
let _config: DeploymentConfig | null = null;
let _activeMode: DeploymentMode | null = null;
let _activeModeName: string = 'dev_local';

/**
 * Load deployment modes from config file.
 * Call once at server startup.
 */
export function loadDeploymentConfig(configPath?: string): void {
  const path = configPath ?? findConfigPath();

  if (!path || !existsSync(path)) {
    console.warn('[DEPLOY] Config not found, using dev_local defaults');
    _activeMode = getDefaultMode();
    return;
  }

  try {
    const raw = readFileSync(path, 'utf-8');
    _config = JSON.parse(raw) as DeploymentConfig;
    _activeModeName = process.env.DEPLOYMENT_MODE ?? 'dev_local';

    if (_config.modes[_activeModeName]) {
      _activeMode = _config.modes[_activeModeName];
      console.log(`[DEPLOY] Loaded mode: ${_activeModeName} (${_activeMode.label})`);
    } else {
      console.warn(`[DEPLOY] Mode '${_activeModeName}' not found, using dev_local`);
      _activeMode = _config.modes['dev_local'] ?? getDefaultMode();
    }
  } catch (err) {
    console.error('[DEPLOY] Failed to load config:', err);
    _activeMode = getDefaultMode();
  }
}

/**
 * Get the active deployment mode.
 */
export function getActiveMode(): DeploymentMode {
  if (!_activeMode) loadDeploymentConfig();
  return _activeMode!;
}

/**
 * Get the active mode name.
 */
export function getActiveModeName(): string {
  return _activeModeName;
}

/**
 * Feature gate checks.
 */
export function isMistralEnabled(): boolean {
  return getActiveMode().mistral_enabled;
}

export function isServerGpuEnabled(): boolean {
  return getActiveMode().server_gpu;
}

export function isUnrealWorkerEnabled(): boolean {
  return getActiveMode().unreal_worker;
}

export function isWebhookDeliveryEnabled(): boolean {
  return getActiveMode().webhook_delivery_enabled;
}

export function isDeveloperSandbox(): boolean {
  return getActiveMode().developer_sandbox;
}

export function getMaxTier(): string {
  return getActiveMode().max_tier;
}

// --- Internal ---

function findConfigPath(): string | null {
  const candidates = [
    resolve(process.cwd(), 'configs/system/deployment_modes.json'),
    resolve(process.cwd(), '../../configs/system/deployment_modes.json'),
    resolve(process.cwd(), '../../../configs/system/deployment_modes.json'),
  ];
  return candidates.find(existsSync) ?? null;
}

function getDefaultMode(): DeploymentMode {
  return {
    label: 'Local Development (default)',
    description: 'Default fallback mode',
    browser_inference: true,
    server_gpu: true,
    server_reconstruction: true,
    unreal_worker: false,
    hf_space_fallback: false,
    max_tier: 'SERVER',
    mistral_enabled: true,
    developer_sandbox: true,
    webhook_delivery_enabled: true,
    notes: 'Default mode — loaded when config is missing',
  };
}
