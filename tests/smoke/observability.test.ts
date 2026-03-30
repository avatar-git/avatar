/**
 * Smoke tests for observability primitives:
 *   - packages/server/src/lib/logger.ts  (structured logger)
 *   - apps/web/src/lib/sentry.ts         (Sentry wrapper)
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ---------------------------------------------------------------------------
// Logger tests
// ---------------------------------------------------------------------------
describe('Structured Logger (packages/server)', () => {
  let createLogger: typeof import('../../packages/server/src/lib/logger')['createLogger'];

  beforeEach(async () => {
    const mod = await import('../../packages/server/src/lib/logger');
    createLogger = mod.createLogger;
  });

  it('exports info, warn, error, debug via createLogger', () => {
    const logger = createLogger({ service: 'test' });
    expect(typeof logger.info).toBe('function');
    expect(typeof logger.warn).toBe('function');
    expect(typeof logger.error).toBe('function');
    expect(typeof logger.debug).toBe('function');
  });

  it('emits JSON with "timestamp" and "level" fields', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const logger = createLogger({ service: 'smoke' });
      logger.info('hello');

      expect(spy).toHaveBeenCalledTimes(1);
      const output = spy.mock.calls[0][0] as string;
      const parsed = JSON.parse(output);

      expect(parsed).toHaveProperty('timestamp');
      expect(parsed).toHaveProperty('level', 'info');
      expect(parsed).toHaveProperty('service', 'smoke');
      expect(parsed).toHaveProperty('message', 'hello');
    } finally {
      spy.mockRestore();
    }
  });

  it('includes correlationId when provided', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const logger = createLogger({ service: 'test', correlationId: 'cor_123' });
      logger.info('traced');

      const parsed = JSON.parse(spy.mock.calls[0][0] as string);
      expect(parsed.correlationId).toBe('cor_123');
    } finally {
      spy.mockRestore();
    }
  });

  it('routes error level to console.error', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const logger = createLogger({ service: 'test' });
      logger.error('boom');

      expect(spy).toHaveBeenCalledTimes(1);
      const parsed = JSON.parse(spy.mock.calls[0][0] as string);
      expect(parsed.level).toBe('error');
    } finally {
      spy.mockRestore();
    }
  });

  it('routes warn level to console.warn', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const logger = createLogger({ service: 'test' });
      logger.warn('careful');

      expect(spy).toHaveBeenCalledTimes(1);
      const parsed = JSON.parse(spy.mock.calls[0][0] as string);
      expect(parsed.level).toBe('warn');
    } finally {
      spy.mockRestore();
    }
  });

  it('accepts context data as second parameter', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const logger = createLogger({ service: 'test' });
      logger.info('job done', { jobId: 'j_42', duration: 120 });

      const parsed = JSON.parse(spy.mock.calls[0][0] as string);
      expect(parsed.jobId).toBe('j_42');
      expect(parsed.duration).toBe(120);
    } finally {
      spy.mockRestore();
    }
  });
});

// ---------------------------------------------------------------------------
// Sentry wrapper tests
// ---------------------------------------------------------------------------
describe('Sentry Wrapper (apps/web)', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    // Ensure DSN is unset by default so Sentry stays dormant
    delete process.env.NEXT_PUBLIC_SENTRY_DSN;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('exports init and captureException functions', async () => {
    const mod = await import('../../apps/web/src/lib/sentry');
    expect(typeof mod.init).toBe('function');
    expect(typeof mod.captureException).toBe('function');
  });

  it('init() is a no-op when NEXT_PUBLIC_SENTRY_DSN is not set', async () => {
    const mod = await import('../../apps/web/src/lib/sentry');
    // Should not throw even without the DSN or @sentry/nextjs installed
    await expect(mod.init()).resolves.toBeUndefined();
  });

  it('captureException() is a no-op when Sentry is not initialized', async () => {
    const mod = await import('../../apps/web/src/lib/sentry');
    // Should silently do nothing
    expect(() => mod.captureException(new Error('test'))).not.toThrow();
  });

  it('exports captureMessage function', async () => {
    const mod = await import('../../apps/web/src/lib/sentry');
    expect(typeof mod.captureMessage).toBe('function');
  });
});
