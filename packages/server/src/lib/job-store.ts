/**
 * Job Store — Persistent job storage backed by Supabase/Prisma.
 *
 * Replaces all in-memory `new Map<string, Job>()` stores across the codebase.
 * Jobs survive server restarts. Auto-expires stale jobs after 24h.
 *
 * Risk addressed: R01 — In-memory job store = total data loss on restart.
 *
 * Usage:
 *   import { jobStore } from '../lib/job-store.js';
 *   const jobId = await jobStore.create({ type: 'reconstruct', orgId, ... });
 *   const job = await jobStore.get(jobId);
 *   await jobStore.update(jobId, { status: 'COMPLETED', progress: 100 });
 */

import crypto from "crypto";

/**
 * Generic job record stored in the database.
 * All job types (reconstruct, conform, generate, deep-stack, embeddings)
 * share this schema. Type-specific data goes in the `data` JSON field.
 */
export interface JobRecord {
  id: string;
  type: "reconstruct" | "conform" | "generate" | "deep_stack" | "embeddings" | "chat";
  status: "PENDING" | "PROCESSING" | "VALIDATING" | "COMPLETED" | "FAILED" | "CANCELLED";
  progress: number; // 0-100
  orgId: string;
  userId?: string;
  projectId?: string;
  /** Type-specific data (FLAME params, file URLs, config, etc.) */
  data: Record<string, unknown>;
  /** Error message if failed */
  error?: string;
  /** Pipeline steps with individual status */
  steps?: Array<{ name: string; status: string; durationMs?: number }>;
  createdAt: string;
  updatedAt: string;
  /** Auto-expire: jobs older than this are cleaned up */
  expiresAt: string;
}

/**
 * In-memory fallback store for when Prisma is unavailable.
 * Matches the Map-based pattern from the original code but with
 * identical interface to the Prisma-backed store.
 *
 * IMPORTANT: This is the FALLBACK, not the primary store.
 * The primary store uses Prisma (Supabase Postgres).
 * If Prisma fails, we degrade gracefully to in-memory.
 */
const memoryFallback = new Map<string, JobRecord>();
let usingFallback = false;

/** Tracks the most recent Prisma persistence failure for health checks. */
let lastPrismaError: { message: string; timestamp: string } | null = null;

/**
 * Try to use Prisma for job persistence.
 * Falls back to in-memory if Prisma client is not available.
 */
async function getPrisma(): Promise<any | null> {
  try {
    // Dynamic import — only loads if @prisma/client is available
    const { PrismaClient } = await import("@prisma/client");
    const prisma = new PrismaClient();
    return prisma;
  } catch {
    if (!usingFallback) {
      console.warn(
        "[JOB-STORE] Prisma not available — using in-memory fallback. " +
        "WARNING: Jobs will be lost on server restart (R01 risk)."
      );
      usingFallback = true;
    }
    return null;
  }
}

function generateJobId(type: string): string {
  const prefix = type.slice(0, 4);
  return `${prefix}_${crypto.randomBytes(12).toString("hex")}`;
}

function defaultExpiry(): string {
  const d = new Date();
  d.setHours(d.getHours() + 24);
  return d.toISOString();
}

/** Helper to record a Prisma error for health tracking. */
function recordPrismaError(err: unknown): void {
  const message = err instanceof Error ? err.message : String(err);
  lastPrismaError = { message, timestamp: new Date().toISOString() };
}

export const jobStore = {
  /**
   * Returns false if a Prisma write/read error occurred in the last 5 minutes.
   * Useful for health-check endpoints and alerting.
   */
  isPrismaHealthy(): boolean {
    if (!lastPrismaError) return true;
    const errorAge = Date.now() - new Date(lastPrismaError.timestamp).getTime();
    return errorAge > 5 * 60 * 1000; // Healthy if last error was >5 min ago
  },

  /** Returns details of the most recent Prisma error, or null if none. */
  getLastPrismaError(): { message: string; timestamp: string } | null {
    return lastPrismaError;
  },

  /**
   * Create a new job record.
   * @returns The generated job ID
   */
  async create(
    params: Omit<JobRecord, "id" | "createdAt" | "updatedAt" | "expiresAt" | "progress" | "status">
  ): Promise<string> {
    const id = generateJobId(params.type);
    const now = new Date().toISOString();
    const record: JobRecord = {
      id,
      status: "PENDING",
      progress: 0,
      createdAt: now,
      updatedAt: now,
      expiresAt: defaultExpiry(),
      ...params,
    };

    const prisma = await getPrisma();
    if (prisma) {
      try {
        // Use the AvatarExportJob model as a generic job table
        // (it already has status, progress, and JSON data fields)
        await prisma.avatarExportJob.create({
          data: {
            id: record.id,
            status: record.status,
            progress: record.progress,
            targetPlatform: record.type.toUpperCase(),
            format: "GLB",
            outputUrl: "",
            metadata: record.data as any,
            // Note: orgId/userId come from the data field
          },
        });
        await prisma.$disconnect();
      } catch (err) {
        console.error('[JOB-STORE] Prisma create failed:', err instanceof Error ? err.message : err);
        recordPrismaError(err);
        // Ensure in-memory fallback is populated so the job is still accessible
        memoryFallback.set(id, record);
      }
    } else {
      memoryFallback.set(id, record);
    }

    return id;
  },

  /**
   * Get a job by ID.
   */
  async get(id: string): Promise<JobRecord | null> {
    const prisma = await getPrisma();
    if (prisma) {
      try {
        const row = await prisma.avatarExportJob.findUnique({ where: { id } });
        await prisma.$disconnect();
        if (!row) return memoryFallback.get(id) ?? null;
        return {
          id: row.id,
          type: (row.targetPlatform?.toLowerCase() ?? "reconstruct") as JobRecord["type"],
          status: row.status as JobRecord["status"],
          progress: row.progress ?? 0,
          orgId: (row.metadata as any)?.orgId ?? "",
          data: (row.metadata as any) ?? {},
          createdAt: row.createdAt?.toISOString() ?? "",
          updatedAt: row.updatedAt?.toISOString() ?? "",
          expiresAt: defaultExpiry(),
        };
      } catch (err) {
        console.error('[JOB-STORE] Prisma read failed:', err instanceof Error ? err.message : err);
        recordPrismaError(err);
        return memoryFallback.get(id) ?? null;
      }
    }
    return memoryFallback.get(id) ?? null;
  },

  /**
   * Update a job's status, progress, and/or data.
   */
  async update(
    id: string,
    updates: Partial<Pick<JobRecord, "status" | "progress" | "data" | "error" | "steps">>
  ): Promise<void> {
    // Always update in-memory fallback (for fast reads)
    const mem = memoryFallback.get(id);
    if (mem) {
      Object.assign(mem, updates, { updatedAt: new Date().toISOString() });
    }

    const prisma = await getPrisma();
    if (prisma) {
      try {
        await prisma.avatarExportJob.update({
          where: { id },
          data: {
            status: updates.status,
            progress: updates.progress,
            metadata: updates.data as any,
            errorMessage: updates.error,
          },
        });
        await prisma.$disconnect();
      } catch (err) {
        console.error('[JOB-STORE] Prisma update failed:', err instanceof Error ? err.message : err);
        recordPrismaError(err);
      }
    }
  },

  /**
   * List active (non-terminal) jobs for an org.
   */
  async listActive(orgId: string): Promise<JobRecord[]> {
    const terminalStatuses = ["COMPLETED", "FAILED", "CANCELLED"];

    // Always collect from memory fallback
    const memoryResults = Array.from(memoryFallback.values()).filter(
      (j) => j.orgId === orgId && !terminalStatuses.includes(j.status)
    );

    // Try Prisma for persisted jobs not in memory (e.g. after restart)
    const prisma = await getPrisma();
    if (prisma) {
      try {
        const rows = await prisma.avatarExportJob.findMany({
          where: {
            status: { notIn: terminalStatuses },
            metadata: { path: ["orgId"], equals: orgId },
          },
          orderBy: { createdAt: "desc" },
          take: 100,
        });
        await prisma.$disconnect();

        // Merge: add DB rows not already in memory results
        const memoryIds = new Set(memoryResults.map((j) => j.id));
        for (const row of rows) {
          if (!memoryIds.has(row.id)) {
            memoryResults.push({
              id: row.id,
              type: (row.targetPlatform?.toLowerCase() ?? "reconstruct") as JobRecord["type"],
              status: row.status as JobRecord["status"],
              progress: row.progress ?? 0,
              orgId: (row.metadata as any)?.orgId ?? "",
              data: (row.metadata as any) ?? {},
              createdAt: row.createdAt?.toISOString() ?? "",
              updatedAt: row.updatedAt?.toISOString() ?? "",
              expiresAt: defaultExpiry(),
            });
          }
        }
      } catch (err) {
        console.error('[JOB-STORE] Prisma listActive failed:', err instanceof Error ? err.message : err);
        recordPrismaError(err);
        // Fall through — memory results are still returned
      }
    }

    return memoryResults;
  },

  /**
   * Delete expired jobs (called by retention cron).
   */
  async cleanupExpired(): Promise<number> {
    const now = new Date().toISOString();
    let cleaned = 0;

    // Clean memory fallback
    for (const [id, job] of memoryFallback) {
      if (job.expiresAt < now) {
        memoryFallback.delete(id);
        cleaned++;
      }
    }

    // Clean Prisma
    const prisma = await getPrisma();
    if (prisma) {
      try {
        const result = await prisma.avatarExportJob.deleteMany({
          where: {
            status: { in: ["FAILED", "CANCELLED"] },
            createdAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
          },
        });
        cleaned += result.count;
        await prisma.$disconnect();
      } catch (err) {
        console.error('[JOB-STORE] Prisma cleanup failed:', err instanceof Error ? err.message : err);
        recordPrismaError(err);
      }
    }

    if (cleaned > 0) {
      console.log(`[JOB-STORE] Cleaned ${cleaned} expired jobs`);
    }
    return cleaned;
  },
};
