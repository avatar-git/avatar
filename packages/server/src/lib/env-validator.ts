/**
 * Environment Validator — Checks required env vars at server startup.
 *
 * Production mode fails hard on missing vars.
 * Dev mode warns but continues.
 *
 * Called by initializeServer() before accepting requests.
 */

export interface EnvValidationResult {
  valid: boolean;
  missing: string[];
  warnings: string[];
  mode: string;
}

/** Env vars required for each deployment mode */
const MODE_REQUIREMENTS: Record<string, string[]> = {
  production_backend: ['DATABASE_URL', 'R2_ACCOUNT_ID', 'R2_ACCESS_KEY', 'R2_SECRET_KEY'],
  production_with_unreal: ['DATABASE_URL', 'R2_ACCOUNT_ID', 'R2_ACCESS_KEY', 'R2_SECRET_KEY', 'UNREAL_WORKER_URL'],
  server_gpu: ['DATABASE_URL'],
};

/** Env vars that are recommended but not required */
const RECOMMENDED = ['SEGMENT_WRITE_KEY', 'SENTRY_DSN', 'HF_TOKEN'];

export function validateEnvironment(mode?: string): EnvValidationResult {
  const activeMode = mode ?? process.env.DEPLOYMENT_MODE ?? 'dev_local';
  const required = MODE_REQUIREMENTS[activeMode] ?? [];
  const missing = required.filter((key) => !process.env[key]);
  const warnings = RECOMMENDED.filter((key) => !process.env[key])
    .map((key) => `${key} not set (recommended for ${activeMode})`);

  const isProduction = activeMode.startsWith('production');

  if (missing.length > 0) {
    const level = isProduction ? 'ERROR' : 'WARN';
    console.error(
      `[ENV] ${level}: Missing required env vars for mode '${activeMode}': ${missing.join(', ')}`,
    );
    if (isProduction) {
      console.error('[ENV] Production mode requires all vars above. Server will not function correctly.');
    }
  }

  if (warnings.length > 0) {
    for (const w of warnings) {
      console.warn(`[ENV] ${w}`);
    }
  }

  return {
    valid: missing.length === 0,
    missing,
    warnings,
    mode: activeMode,
  };
}
