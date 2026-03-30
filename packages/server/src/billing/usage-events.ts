/**
 * Append-Only Usage Event System
 *
 * PRIMARY BILLABLE UNIT: avatars created per month.
 *
 * Only one event type counts toward the customer's quota: avatar.created
 * (reconstruction reaches READY status). All other events are tracked
 * operationally for observability, abuse prevention, and analytics —
 * but are NOT separately billed to the customer.
 *
 * SDKs and API access are plan-gated entitlements, not usage-priced.
 * Sessions, renders, API calls, and webhook deliveries are NOT billed.
 *
 * IMPORTANT: Plans, plan names, prices, quotas, and entitlements are
 * admin-configurable — NOT hardcoded. The constants below are DEFAULTS
 * that can be overridden by loading from database, config file, or
 * environment. In production, call loadPlansFromAdmin() at startup.
 *
 * Events are append-only — never modified or deleted.
 * Reconciliation runs periodically against avatar and job tables.
 */

// ============================================================
// Event Types
// ============================================================

// ============================================================
// Database Adapter (injected at startup, decouples from Prisma)
// ============================================================

export interface BillingDbAdapter {
  queryPlans(): Promise<Record<string, unknown>[]>;
  upsertPlan(plan: PlanConfig): Promise<void>;
  deactivatePlan(planId: string): Promise<void>;
  insertEvent(event: UsageEvent): Promise<void>;
  countBillableEvents(orgId: string, projectId: string, sinceDate: string): Promise<number>;
}

let _dbAdapter: BillingDbAdapter | null = null;

/**
 * Inject the database adapter at server startup.
 * In Next.js: pass a Prisma-backed adapter.
 * In tests: pass a mock adapter.
 */
export function setBillingDbAdapter(adapter: BillingDbAdapter): void {
  _dbAdapter = adapter;
  console.log('[BILLING] Database adapter injected');
}

function rowToPlanConfig(row: Record<string, unknown>): PlanConfig {
  return {
    id: row.id as string,
    displayName: row.displayName as string,
    monthlyPriceCents: row.monthlyPriceCents as number,
    monthlyAvatars: row.monthlyAvatars as number,
    overagePerAvatar: (row.overagePerAvatarCents as number) / 100,
    overageAllowed: row.overageAllowed as boolean,
    concurrentJobs: row.concurrentJobs as number,
    assetRetentionDays: row.assetRetentionDays as number,
    maxConcurrentSessions: row.maxConcurrentSessions as number,
    entitlements: (row.entitlements as Record<string, boolean>) ?? {},
  };
}

function getBillingPeriodStart(): string {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
}

// ============================================================
// Event Types
// ============================================================

/** Billable event (counts toward monthly avatar quota) */
export type BillableEventType = 'avatar.created';

/** Operational events (tracked, NOT billed to customer) */
export type OperationalEventType =
  | 'capture_session_created'
  | 'upload_completed'
  | 'reconstruction_started'
  | 'reconstruction_completed'
  | 'reconstruction_failed'
  | 'metahuman_conform_completed'
  | 'validation_render_generated'
  | 'asset_stored'
  | 'asset_downloaded'
  | 'animation_job_completed'
  | 'webhook_delivered'
  | 'mistral_review_completed'
  | 'sdk_initialized'
  | 'api_request';

export type UsageEventType = BillableEventType | OperationalEventType;

export interface UsageEvent {
  /** Unique event ID (UUID v4) */
  eventId: string;
  /** Event type for billing categorization */
  type: UsageEventType;
  /** Tenant organization ID */
  orgId: string;
  /** Project ID within the tenant */
  projectId: string;
  /** App ID within the tenant */
  appId: string;
  /** End-user ID (developer's user) */
  userId?: string;
  /** Session ID if applicable */
  sessionId?: string;
  /** Job ID if applicable */
  jobId?: string;
  /** Output tier */
  tier?: string;
  /** Event timestamp (ISO 8601) */
  timestamp: string;
  /** Additional metadata for reconciliation */
  metadata: {
    inputImages?: number;
    inputFrames?: number;
    inputSource?: string;
    outputSizeMB?: number;
    durationMs?: number;
    modelUsed?: string;
    mistralTokens?: number;
    videoQuality?: string;
  };
}

export interface QuotaCheck {
  allowed: boolean;
  currentUsage: number;
  limit: number;
  resetAt: string;
  overageAvailable: boolean;
  planId: string;
}

// ============================================================
// Plan Definition (admin-configurable, not hardcoded)
// ============================================================

/** Shape of a single plan's configuration */
export interface PlanConfig {
  /** Unique plan identifier (admin-defined, e.g. "free", "pro", "enterprise") */
  id: string;
  /** Display name shown to developers */
  displayName: string;
  /** Monthly price in cents (0 = free). Admin-configurable. */
  monthlyPriceCents: number;

  // --- Quotas (admin-configurable) ---
  /** Avatars per month included. -1 = unlimited. */
  monthlyAvatars: number;
  /** Price per extra avatar in dollars. 0 = no overage allowed. */
  overagePerAvatar: number;
  /** Whether overage billing is enabled */
  overageAllowed: boolean;
  /** Max concurrent reconstruction jobs */
  concurrentJobs: number;
  /** Days to retain assets before auto-delete */
  assetRetentionDays: number;
  /** Max concurrent capture sessions */
  maxConcurrentSessions: number;

  // --- Entitlements (admin-configurable feature gates) ---
  entitlements: Record<string, boolean>;
}

/**
 * Default plan definitions.
 * These are the FALLBACK values used when no admin override is loaded.
 * In production, these are overridden by loadPlansFromAdmin().
 */
const DEFAULT_PLANS: PlanConfig[] = [
  {
    id: 'free',
    displayName: 'Free',
    monthlyPriceCents: 0,
    monthlyAvatars: 50,
    overagePerAvatar: 0,
    overageAllowed: false,
    concurrentJobs: 2,
    assetRetentionDays: 7,
    maxConcurrentSessions: 5,
    entitlements: {
      apiAccess: false,
      webSdkAccess: false,
      unitySdkAccess: true,       // Basic Unity tutorials free
      unrealSdkAccess: false,
      customBranding: false,
      ownUserManagement: false,
      customGarments: false,
      metahumanReadyOutput: false,
      metahumanConformOutput: false,
      animationReadyOutput: false,
    },
  },
  {
    id: 'pro',
    displayName: 'Pro',
    monthlyPriceCents: 80000,     // $800/month default
    monthlyAvatars: 1000,
    overagePerAvatar: 0.15,       // $0.15 per extra avatar default
    overageAllowed: true,
    concurrentJobs: 10,
    assetRetentionDays: 30,
    maxConcurrentSessions: 50,
    entitlements: {
      apiAccess: true,
      webSdkAccess: true,
      unitySdkAccess: true,
      unrealSdkAccess: false,     // By request
      customBranding: true,
      ownUserManagement: true,
      customGarments: true,
      metahumanReadyOutput: true,
      metahumanConformOutput: false,
      animationReadyOutput: false,
    },
  },
  {
    id: 'enterprise',
    displayName: 'Enterprise',
    monthlyPriceCents: 0,         // Custom pricing (negotiated)
    monthlyAvatars: -1,           // Unlimited (negotiated)
    overagePerAvatar: 0,
    overageAllowed: true,
    concurrentJobs: 50,
    assetRetentionDays: 365,
    maxConcurrentSessions: 500,
    entitlements: {
      apiAccess: true,
      webSdkAccess: true,
      unitySdkAccess: true,
      unrealSdkAccess: true,
      customBranding: true,
      ownUserManagement: true,
      customGarments: true,
      metahumanReadyOutput: true,
      metahumanConformOutput: true,
      animationReadyOutput: true,
    },
  },
];

// ============================================================
// Plan Registry (mutable, loaded from admin at runtime)
// ============================================================

/** Active plan registry. Initialized with defaults, overridden by admin. */
let activePlans: Map<string, PlanConfig> = new Map(
  DEFAULT_PLANS.map((p) => [p.id, p]),
);

/**
 * Load plans from admin settings (database, config service, or env).
 * Call this at server startup. Merges admin overrides with defaults.
 */
export async function loadPlansFromAdmin(
  source: 'database' | 'config_file' | 'environment' = 'database',
): Promise<void> {
  let adminPlans: PlanConfig[] | null = null;

  switch (source) {
    case 'database':
      if (_dbAdapter) {
        const rows = await _dbAdapter.queryPlans();
        adminPlans = rows.map(rowToPlanConfig);
      }
      break;
    case 'config_file':
      try {
        const { readFileSync, existsSync } = await import('fs');
        const { resolve } = await import('path');
        const candidates = [
          resolve(process.cwd(), 'configs/platform/plans.json'),
          resolve(process.cwd(), '../../configs/platform/plans.json'),
        ];
        for (const path of candidates) {
          if (existsSync(path)) {
            const raw = readFileSync(path, 'utf-8');
            adminPlans = JSON.parse(raw).plans as PlanConfig[];
            break;
          }
        }
      } catch (err) {
        console.warn('[BILLING] Failed to read plans config file:', err);
      }
      break;
    case 'environment':
      const envJson = process.env.BILLING_PLANS_JSON;
      if (envJson) {
        try { adminPlans = JSON.parse(envJson) as PlanConfig[]; } catch { /* ignore */ }
      }
      break;
  }

  if (adminPlans && adminPlans.length > 0) {
    activePlans = new Map(adminPlans.map((p) => [p.id, p]));
    console.log(`[BILLING] Loaded ${adminPlans.length} plans from ${source}`);
  } else {
    console.log(`[BILLING] Using ${DEFAULT_PLANS.length} default plans (no admin override found)`);
  }
}

/**
 * Get a plan by ID. Returns null if plan not found.
 */
export function getPlan(planId: string): PlanConfig | null {
  return activePlans.get(planId) ?? null;
}

/**
 * Get all active plans.
 */
export function getAllPlans(): PlanConfig[] {
  return Array.from(activePlans.values());
}

/**
 * Admin: create or update a plan at runtime.
 * In production, this also persists to the admin database.
 */
export async function upsertPlan(plan: PlanConfig): Promise<void> {
  activePlans.set(plan.id, plan);
  if (_dbAdapter) {
    await _dbAdapter.upsertPlan(plan);
  }
  console.log(`[BILLING] Plan '${plan.id}' upserted`);
}

/**
 * Admin: remove a plan. Existing subscribers are not affected until renewal.
 */
export async function removePlan(planId: string): Promise<boolean> {
  const removed = activePlans.delete(planId);
  if (removed && _dbAdapter) {
    await _dbAdapter.deactivatePlan(planId);
  }
  if (removed) console.log(`[BILLING] Plan '${planId}' removed`);
  return removed;
}

// ============================================================
// Quota & Entitlement Checks
// ============================================================

/**
 * Check avatar quota before allowing reconstruction.
 * Only avatar.created events count toward the monthly limit.
 */
export async function checkAvatarQuota(
  orgId: string,
  projectId: string,
  planId: string,
): Promise<QuotaCheck> {
  const plan = getPlan(planId);
  if (!plan) {
    return {
      allowed: false,
      currentUsage: 0,
      limit: 0,
      resetAt: getNextResetDate(),
      overageAvailable: false,
      planId,
    };
  }

  let currentAvatars = 0;
  if (_dbAdapter) {
    currentAvatars = await _dbAdapter.countBillableEvents(orgId, projectId, getBillingPeriodStart());
  }

  const unlimited = plan.monthlyAvatars === -1;
  return {
    allowed: unlimited || currentAvatars < plan.monthlyAvatars || plan.overageAllowed,
    currentUsage: currentAvatars,
    limit: unlimited ? -1 : plan.monthlyAvatars,
    resetAt: getNextResetDate(),
    overageAvailable: plan.overageAllowed,
    planId: plan.id,
  };
}

/**
 * Check entitlement (plan-gated feature, not metered).
 */
export function checkEntitlement(planId: string, feature: string): boolean {
  const plan = getPlan(planId);
  if (!plan) return false;
  return !!plan.entitlements[feature];
}

/**
 * Get concurrent job limit for a plan.
 */
export function getConcurrentJobLimit(planId: string): number {
  const plan = getPlan(planId);
  return plan?.concurrentJobs ?? 0;
}

/**
 * Get asset retention days for a plan.
 */
export function getAssetRetentionDays(planId: string): number {
  const plan = getPlan(planId);
  return plan?.assetRetentionDays ?? 7;
}

// ============================================================
// Event Emission
// ============================================================

/**
 * In-process dedup set — prevents double-emission within the same process lifetime.
 * Bounded to 10k entries; entries expire after 24h to prevent unbounded growth.
 * NOTE: The DB adapter's insertEvent MUST also be idempotent (upsert on eventId /
 * ON CONFLICT DO NOTHING) so that cross-process or post-restart replays are safe.
 */
const _emittedEventIds = new Map<string, number>(); // eventId → expiresAt (ms)
const DEDUP_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const DEDUP_MAX_SIZE = 10_000;

/**
 * Emit a usage event (append-only, idempotent on eventId).
 * In production, this writes to an event store (Postgres, Kafka, etc.)
 */
export async function emitUsageEvent(event: UsageEvent): Promise<void> {
  // Idempotency guard — reject duplicate eventIds within this process
  const now = Date.now();
  const existing = _emittedEventIds.get(event.eventId);
  if (existing !== undefined && now < existing) {
    console.warn('[USAGE] Duplicate event suppressed:', event.eventId);
    return;
  }

  // Evict expired entries if approaching capacity
  if (_emittedEventIds.size >= DEDUP_MAX_SIZE) {
    for (const [id, exp] of _emittedEventIds) {
      if (now >= exp) _emittedEventIds.delete(id);
    }
  }
  _emittedEventIds.set(event.eventId, now + DEDUP_TTL_MS);

  // Always log (structured logging)
  console.log('[USAGE]', JSON.stringify(event));
  // Persist to database if adapter available
  if (_dbAdapter) {
    await _dbAdapter.insertEvent(event);
  }
}

// ============================================================
// Helpers
// ============================================================

function getNextResetDate(): string {
  const now = new Date();
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return nextMonth.toISOString();
}
