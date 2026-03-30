/**
 * Vitest global setup — runs before all test files.
 *
 * Sets environment variables required by server modules that validate
 * their presence at import time (e.g., token-service.ts).
 */

// Provide a deterministic test secret so token-service.ts doesn't throw on import.
process.env.TOOL_TOKEN_SECRET ??= 'test-secret-for-vitest-do-not-use-in-production';
