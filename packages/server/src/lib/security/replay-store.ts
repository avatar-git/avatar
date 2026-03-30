/**
 * Replay Protection Store
 *
 * Prevents token replay attacks by tracking consumed JTI values.
 * In-memory with TTL cleanup. Production: use Redis or DB-backed store.
 */

export interface ReplayEntry {
  jti: string;
  tenantId: string;
  jobId: string;
  toolName?: string;
  consumedAt: number; // Unix ms
  expiresAt: number;  // Unix ms
}

export class ReplayStore {
  private store = new Map<string, ReplayEntry>();
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;

  constructor(cleanupIntervalMs: number = 60_000) {
    // Periodic cleanup of expired entries
    this.cleanupInterval = setInterval(() => this.cleanup(), cleanupIntervalMs);
  }

  /**
   * Attempt to consume a JTI. Returns true if fresh (not replayed).
   * Returns false if already consumed (replay attack).
   */
  consumeOrReject(jti: string, tenantId: string, jobId: string, tokenExpiry: number, toolName?: string): { consumed: boolean; replayDetected: boolean } {
    if (this.store.has(jti)) {
      return { consumed: false, replayDetected: true };
    }

    this.store.set(jti, {
      jti,
      tenantId,
      jobId,
      toolName,
      consumedAt: Date.now(),
      expiresAt: tokenExpiry * 1000, // Convert seconds to ms
    });

    return { consumed: true, replayDetected: false };
  }

  /**
   * Check if a JTI exists (without consuming).
   */
  exists(jti: string): boolean {
    return this.store.has(jti);
  }

  /**
   * Get current store size (for monitoring).
   */
  get size(): number {
    return this.store.size;
  }

  /**
   * Remove expired entries.
   */
  private cleanup(): void {
    const now = Date.now();
    let removed = 0;
    for (const [jti, entry] of this.store) {
      if (entry.expiresAt <= now) {
        this.store.delete(jti);
        removed++;
      }
    }
    if (removed > 0) {
      console.log(`[REPLAY] Cleaned up ${removed} expired entries. Store size: ${this.store.size}`);
    }
  }

  /**
   * Shutdown cleanup timer.
   */
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }
}

// Singleton instance
let _instance: ReplayStore | null = null;

export function getReplayStore(): ReplayStore {
  if (!_instance) {
    _instance = new ReplayStore();
  }
  return _instance;
}
