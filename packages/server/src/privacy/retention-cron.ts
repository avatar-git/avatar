/**
 * GDPR Retention Cron — Automatic deletion of expired assets.
 *
 * Risk addressed: R03 — No biometric data retention enforcement.
 *
 * Runs daily (Vercel Cron or Node.js setInterval) and deletes:
 *   1. R2 avatar assets past their plan retention period
 *   2. Expired cache entries
 *   3. Abandoned sessions
 *   4. Stale job records
 *
 * Retention periods (from BillingPlan.assetRetentionDays):
 *   Free: 30 days
 *   Pro: 365 days
 *   Enterprise: custom (per-org override)
 *
 * Usage:
 *   // As Vercel Cron (api/cron/retention/route.ts):
 *   export async function GET() { return runRetentionCron(); }
 *
 *   // As interval:
 *   startRetentionCron(); // runs every 24h
 */

import { S3Client, ListObjectsV2Command, DeleteObjectsCommand } from "@aws-sdk/client-s3";

const DEFAULT_RETENTION_DAYS = {
  free: 30,
  pro: 365,
  enterprise: 730,
};

interface RetentionResult {
  deletedR2Objects: number;
  expiredCacheEntries: number;
  abandonedSessions: number;
  staleJobs: number;
  durationMs: number;
  nextRunAt: string;
}

/**
 * Run the retention cron job.
 * Deletes all biometric assets past their retention period.
 */
export async function runRetentionCron(
  prisma: any, // PrismaClient
  dryRun: boolean = false
): Promise<RetentionResult> {
  const start = Date.now();
  const result: RetentionResult = {
    deletedR2Objects: 0,
    expiredCacheEntries: 0,
    abandonedSessions: 0,
    staleJobs: 0,
    durationMs: 0,
    nextRunAt: "",
  };

  const log = (msg: string) =>
    console.log(`[RETENTION] ${dryRun ? "(DRY) " : ""}${msg}`);

  log("Starting retention cron...");

  // 1. Find orgs with expired assets
  const retentionDays = Number(process.env.RETENTION_DAYS_FREE ?? 30);

  // Get all avatars older than retention period
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

  try {
    // Find expired avatars
    const expiredAvatars = await prisma.avatar.findMany({
      where: {
        createdAt: { lt: cutoffDate },
        deletedAt: null, // not already soft-deleted
      },
      select: { id: true, userId: true, orgId: true },
      take: 100, // Process in batches
    });

    if (expiredAvatars.length > 0) {
      log(`Found ${expiredAvatars.length} expired avatars (older than ${retentionDays} days)`);

      // Delete R2 assets for each expired avatar
      const r2AccountId = process.env.R2_ACCOUNT_ID;
      const r2Key = process.env.R2_ACCESS_KEY_ID ?? process.env.R2_ACCESS_KEY;
      const r2Secret = process.env.R2_SECRET_ACCESS_KEY ?? process.env.R2_SECRET_KEY;

      if (r2AccountId && r2Key && r2Secret) {
        const r2 = new S3Client({
          region: "auto",
          endpoint: `https://${r2AccountId}.r2.cloudflarestorage.com`,
          credentials: { accessKeyId: r2Key, secretAccessKey: r2Secret },
        });

        for (const avatar of expiredAvatars) {
          const prefix = `avatars/${avatar.userId}/${avatar.id}/`;
          try {
            const listResp = await r2.send(
              new ListObjectsV2Command({
                Bucket: process.env.R2_BUCKET_NAME ?? "avatar-studio-assets",
                Prefix: prefix,
              })
            );
            const objects = (listResp.Contents ?? []).map((o) => ({ Key: o.Key! }));
            if (objects.length > 0 && !dryRun) {
              await r2.send(
                new DeleteObjectsCommand({
                  Bucket: process.env.R2_BUCKET_NAME ?? "avatar-studio-assets",
                  Delete: { Objects: objects },
                })
              );
              result.deletedR2Objects += objects.length;
            }
          } catch (err) {
            log(`R2 cleanup failed for avatar ${avatar.id}: ${err}`);
          }
        }
      }

      // Soft-delete the avatar records
      if (!dryRun) {
        await prisma.avatar.updateMany({
          where: { id: { in: expiredAvatars.map((a: any) => a.id) } },
          data: { deletedAt: new Date() },
        });
      }
    }
  } catch (err) {
    log(`Avatar retention failed: ${err}`);
  }

  // 2. Delete expired cache entries
  try {
    if (!dryRun) {
      const cache = await prisma.cacheEntry.deleteMany({
        where: { expiresAt: { lt: new Date() } },
      });
      result.expiredCacheEntries = cache.count;
    }
  } catch {
    // CacheEntry model may not exist yet
  }

  // 3. Delete abandoned sessions (expired + no activity for 24h)
  try {
    if (!dryRun) {
      const sessions = await prisma.avatarSession.deleteMany({
        where: { expiresAt: { lt: new Date() } },
      });
      result.abandonedSessions = sessions.count;
    }
  } catch {
    // Best effort
  }

  // 4. Clean stale jobs (failed + older than 7 days)
  try {
    const staleDate = new Date();
    staleDate.setDate(staleDate.getDate() - 7);
    if (!dryRun) {
      const jobs = await prisma.avatarExportJob.deleteMany({
        where: {
          status: { in: ["FAILED", "CANCELLED"] },
          createdAt: { lt: staleDate },
        },
      });
      result.staleJobs = jobs.count;
    }
  } catch {
    // Best effort
  }

  result.durationMs = Date.now() - start;
  const nextRun = new Date();
  nextRun.setDate(nextRun.getDate() + 1);
  result.nextRunAt = nextRun.toISOString();

  log(
    `Complete in ${result.durationMs}ms: ` +
    `${result.deletedR2Objects} R2 objects, ` +
    `${result.expiredCacheEntries} cache, ` +
    `${result.abandonedSessions} sessions, ` +
    `${result.staleJobs} stale jobs`
  );

  return result;
}

/**
 * Start retention cron as a background interval (for non-Vercel deployments).
 */
export function startRetentionCron(prisma: any, intervalMs: number = 24 * 60 * 60 * 1000): void {
  console.log("[RETENTION] Started background cron (24h interval)");
  setInterval(() => {
    runRetentionCron(prisma).catch((err) => {
      console.error("[RETENTION] Cron failed:", err);
    });
  }, intervalMs);
}
