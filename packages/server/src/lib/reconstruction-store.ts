/**
 * Reconstruction Job Store — Durable persistence for identity reconstruction jobs.
 *
 * Primary: Prisma ReconstructionJob table (Supabase Postgres).
 * Fallback: In-memory Map (dev/test without DATABASE_URL).
 *
 * Resolves R01: In-memory job store = total data loss on restart.
 *
 * Design decisions:
 * - Uses the EXISTING ReconstructionJob Prisma model (already defined in schema.prisma)
 * - In-memory cache kept for fast reads (write-through pattern)
 * - Prisma failures fall back silently to in-memory (dev ergonomics)
 * - SSE/EventEmitter events are NOT affected — they remain independent
 * - Browser-first baseline is NOT affected — this is server-only code
 */

import { getPrisma } from './prisma.js';

// --------------------------------------------------------------------------
// Types — matches the existing ReconstructionJobRecord interface exactly
// --------------------------------------------------------------------------

export interface ReconstructionJobRecord {
  id: string;
  sessionId: string;
  orgId: string;
  projectId: string | null;
  outputTier: string;
  /** Correlation ID from the originating request — propagated to async pipeline */
  correlationId?: string;
  status: string;
  progress: number;
  steps: Array<{ name: string; status: string; durationMs?: number }>;
  result?: any; // FusionResult — in-memory only, not persisted to DB (too large)
  packageUrl?: string;
  qaPreConformStatus?: string;
  qaPreConformReasonCode?: string;
  qaPreConformSummary?: string;
  confidence?: number;
  errorCode?: string;
  errorMessage?: string;
  retryCount: number;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
}

// --------------------------------------------------------------------------
// In-memory cache (fast reads, always populated)
// --------------------------------------------------------------------------

const cache = new Map<string, ReconstructionJobRecord>();

/** Tracks the most recent Prisma persistence failure for health checks. */
let lastPrismaError: { message: string; timestamp: string } | null = null;

// --------------------------------------------------------------------------
// Persistence helpers
// --------------------------------------------------------------------------

/**
 * Attempt to write a job to Prisma. Returns true if persisted, false if fell
 * back to cache-only.
 */
async function persistCreate(job: ReconstructionJobRecord): Promise<boolean> {
  const prisma = getPrisma();
  if (!prisma) return false;

  try {
    await (prisma as any).reconstructionJob.create({
      data: {
        id: job.id,
        avatarId: job.sessionId, // sessionId maps to avatarId in schema
        orgId: job.orgId,
        projectId: job.projectId,
        outputTier: job.outputTier,
        status: job.status,
        progress: job.progress,
        steps: job.steps as any,
        packageUrl: job.packageUrl,
        qaPreConformStatus: job.qaPreConformStatus,
        qaPreConformReasonCode: job.qaPreConformReasonCode,
        qaPreConformSummary: job.qaPreConformSummary,
        confidence: job.confidence,
        errorCode: job.errorCode,
        errorMessage: job.errorMessage,
        retryCount: job.retryCount,
        startedAt: job.startedAt ? new Date(job.startedAt) : undefined,
        completedAt: job.completedAt ? new Date(job.completedAt) : undefined,
      },
    });
    return true;
  } catch (err) {
    console.warn(`[RECON-STORE] Prisma create failed for ${job.id}, using cache only: ${err}`);
    return false;
  }
}

/**
 * Attempt to update a job in Prisma. Silently falls back to cache-only.
 */
async function persistUpdate(
  id: string,
  updates: Partial<ReconstructionJobRecord>,
): Promise<boolean> {
  const prisma = getPrisma();
  if (!prisma) return false;

  try {
    const data: Record<string, unknown> = {};
    if (updates.status !== undefined) data.status = updates.status;
    if (updates.progress !== undefined) data.progress = updates.progress;
    if (updates.steps !== undefined) data.steps = updates.steps as any;
    if (updates.packageUrl !== undefined) data.packageUrl = updates.packageUrl;
    if (updates.qaPreConformStatus !== undefined) data.qaPreConformStatus = updates.qaPreConformStatus;
    if (updates.qaPreConformReasonCode !== undefined) data.qaPreConformReasonCode = updates.qaPreConformReasonCode;
    if (updates.qaPreConformSummary !== undefined) data.qaPreConformSummary = updates.qaPreConformSummary;
    if (updates.confidence !== undefined) data.confidence = updates.confidence;
    if (updates.errorCode !== undefined) data.errorCode = updates.errorCode;
    if (updates.errorMessage !== undefined) data.errorMessage = updates.errorMessage;
    if (updates.retryCount !== undefined) data.retryCount = updates.retryCount;
    if (updates.startedAt !== undefined) data.startedAt = new Date(updates.startedAt);
    if (updates.completedAt !== undefined) data.completedAt = new Date(updates.completedAt);

    await (prisma as any).reconstructionJob.update({
      where: { id },
      data,
    });
    return true;
  } catch (err) {
    console.warn(`[RECON-STORE] Prisma update failed for ${id}, cache-only: ${err}`);
    return false;
  }
}

/**
 * Attempt to read a job from Prisma (when not in cache, e.g. after restart).
 */
async function persistGet(id: string): Promise<ReconstructionJobRecord | null> {
  const prisma = getPrisma();
  if (!prisma) return null;

  try {
    const row = await (prisma as any).reconstructionJob.findUnique({ where: { id } });
    if (!row) return null;

    return {
      id: row.id,
      sessionId: row.avatarId,
      orgId: row.orgId,
      projectId: row.projectId,
      outputTier: row.outputTier,
      status: row.status,
      progress: row.progress ?? 0,
      steps: (row.steps as any) ?? [],
      packageUrl: row.packageUrl ?? undefined,
      qaPreConformStatus: row.qaPreConformStatus ?? undefined,
      qaPreConformReasonCode: row.qaPreConformReasonCode ?? undefined,
      qaPreConformSummary: row.qaPreConformSummary ?? undefined,
      confidence: row.confidence ?? undefined,
      errorCode: row.errorCode ?? undefined,
      errorMessage: row.errorMessage ?? undefined,
      retryCount: row.retryCount ?? 0,
      createdAt: row.createdAt?.toISOString() ?? new Date().toISOString(),
      startedAt: row.startedAt?.toISOString(),
      completedAt: row.completedAt?.toISOString(),
    };
  } catch (err) {
    console.warn(`[RECON-STORE] Prisma read failed for ${id}: ${err}`);
    return null;
  }
}

// --------------------------------------------------------------------------
// Public API — write-through cache with async Prisma persistence
// --------------------------------------------------------------------------

/** Helper to record a Prisma error for health tracking. */
function recordPrismaError(err: unknown): void {
  const message = err instanceof Error ? err.message : String(err);
  lastPrismaError = { message, timestamp: new Date().toISOString() };
}

export const reconstructionStore = {
  /**
   * Returns false if a Prisma write/read error occurred in the last 5 minutes.
   */
  isPrismaHealthy(): boolean {
    if (!lastPrismaError) return true;
    const errorAge = Date.now() - new Date(lastPrismaError.timestamp).getTime();
    return errorAge > 5 * 60 * 1000;
  },

  /** Returns details of the most recent Prisma error, or null if none. */
  getLastPrismaError(): { message: string; timestamp: string } | null {
    return lastPrismaError;
  },

  /**
   * Create a new reconstruction job. Persists to Prisma and caches in memory.
   */
  async create(job: ReconstructionJobRecord): Promise<void> {
    cache.set(job.id, job);
    // Async Prisma write — cache is already populated for immediate reads
    persistCreate(job).catch((err) => {
      console.error('[RECON-STORE] Prisma write failed:', err instanceof Error ? err.message : err);
      recordPrismaError(err);
    });
  },

  /**
   * Get a reconstruction job by ID. Reads from cache first, falls back to Prisma
   * (handles post-restart scenario where cache is empty but DB has the record).
   */
  async get(id: string): Promise<ReconstructionJobRecord | null> {
    const cached = cache.get(id);
    if (cached) return cached;

    // Cache miss — try Prisma (e.g. after server restart)
    const fromDb = await persistGet(id);
    if (fromDb) {
      cache.set(id, fromDb);
      return fromDb;
    }

    return null;
  },

  /**
   * Update a reconstruction job. Updates cache immediately, persists to Prisma async.
   */
  async update(id: string, updates: Partial<ReconstructionJobRecord>): Promise<void> {
    const job = cache.get(id);
    if (job) {
      Object.assign(job, updates);
    }
    // Async Prisma write
    persistUpdate(id, updates).catch((err) => {
      console.error('[RECON-STORE] Prisma write failed:', err instanceof Error ? err.message : err);
      recordPrismaError(err);
    });
  },

  /**
   * Get the in-memory cache reference for direct mutation during pipeline execution.
   * This avoids the overhead of update() calls for high-frequency progress updates.
   * The final state is persisted via update() at pipeline completion or failure.
   */
  getCached(id: string): ReconstructionJobRecord | undefined {
    return cache.get(id);
  },

  /**
   * Find an active (non-terminal) job for a given sessionId + orgId.
   * Used for idempotency: if a client retries POST /identity/reconstruct
   * for the same session, return the existing in-flight job instead of
   * creating a duplicate.
   *
   * Returns null if no active job exists (safe to create a new one).
   */
  getActiveBySessionId(sessionId: string, orgId: string): ReconstructionJobRecord | null {
    const terminalStatuses = new Set(['COMPLETED', 'FAILED', 'CANCELLED']);
    for (const job of cache.values()) {
      if (
        job.sessionId === sessionId &&
        job.orgId === orgId &&
        !terminalStatuses.has(job.status)
      ) {
        return job;
      }
    }
    return null;
  },
};
