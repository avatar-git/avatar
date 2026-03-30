/**
 * Circuit Breaker — Prevents cascading failures on external service calls.
 *
 * #466: Wraps calls to Mistral, Stripe, HuggingFace Spaces.
 * States: CLOSED (normal) → OPEN (failing, reject fast) → HALF_OPEN (probe)
 *
 * Usage:
 *   const breaker = new CircuitBreaker('mistral', { timeout: 3000, threshold: 3 });
 *   const result = await breaker.call(() => fetch(mistralUrl));
 */

export interface CircuitBreakerConfig {
  timeout: number;           // Max wait time per call (ms)
  threshold: number;         // Failures before opening
  resetTimeout: number;      // Time in OPEN state before probing (ms)
  fallback?: () => any;      // Optional fallback response
}

type BreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export class CircuitBreaker {
  private state: BreakerState = 'CLOSED';
  private failureCount = 0;
  private lastFailureTime = 0;
  private readonly name: string;
  private readonly config: Required<CircuitBreakerConfig>;

  constructor(name: string, config: Partial<CircuitBreakerConfig> = {}) {
    this.name = name;
    this.config = {
      timeout: config.timeout ?? 5000,
      threshold: config.threshold ?? 3,
      resetTimeout: config.resetTimeout ?? 30000,
      fallback: config.fallback ?? (() => null),
    };
  }

  async call<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === 'OPEN') {
      if (Date.now() - this.lastFailureTime > this.config.resetTimeout) {
        this.state = 'HALF_OPEN';
      } else {
        console.warn(`[CircuitBreaker] ${this.name}: OPEN — returning fallback`);
        return this.config.fallback() as T;
      }
    }

    try {
      const result = await Promise.race([
        fn(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Circuit breaker timeout')), this.config.timeout),
        ),
      ]);

      // Success — reset
      if (this.state === 'HALF_OPEN') {
        console.log(`[CircuitBreaker] ${this.name}: recovered → CLOSED`);
      }
      this.state = 'CLOSED';
      this.failureCount = 0;
      return result;
    } catch (err) {
      this.failureCount++;
      this.lastFailureTime = Date.now();

      if (this.failureCount >= this.config.threshold) {
        this.state = 'OPEN';
        console.error(`[CircuitBreaker] ${this.name}: threshold reached → OPEN (${this.failureCount} failures)`);
      }

      if (this.config.fallback) {
        return this.config.fallback() as T;
      }
      throw err;
    }
  }

  getState(): BreakerState {
    return this.state;
  }
}
