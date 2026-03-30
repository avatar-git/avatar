/**
 * Billing Reconciliation
 *
 * Periodic check that billing event counts match actual completed jobs.
 * Catches double-charges, missed events, and drift between the event store
 * and the jobs table.
 *
 * Runs on a schedule (e.g., hourly via cron or Cloudflare Workers Cron Trigger).
 * Any non-zero drift triggers a critical alert.
 *
 * Depends on: BillingDbAdapter from usage-events.ts
 */

import { createLogger } from '../lib/logger';

const log = createLogger({ service: 'billing-reconciliation' });

// -------------------------------------------------------------------
// Database adapter (injected at startup, mirrors usage-events pattern)
// -------------------------------------------------------------------

export interface ReconciliationDbAdapter {
  /** Count avatar.created billing events for an org in a period */
  countBillingEvents(orgId: string, periodStart: string, periodEnd: string): Promise<number>;
  /** Count completed reconstruction jobs for an org in a period */
  countCompletedJobs(orgId: string, periodStart: string, periodEnd: string): Promise<number>;
  /** List all org IDs with activity in a period */
  listActiveOrgs(periodStart: string, periodEnd: string): Promise<string[]>;
}

let _adapter: ReconciliationDbAdapter | null = null;

export function setReconciliationDbAdapter(adapter: ReconciliationDbAdapter): void {
  _adapter = adapter;
  log.info('Reconciliation database adapter injected');
}

// -------------------------------------------------------------------
// Types
// -------------------------------------------------------------------

export interface ReconciliationResult {
  period: string;
  orgId: string;
  billingEventCount: number;
  completedJobCount: number;
  match: boolean;
  drift: number;
  issues: string[];
}

// -------------------------------------------------------------------
// Period helpers
// -------------------------------------------------------------------

function periodBounds(period: string): { start: string; end: string } {
  // period format: "YYYY-MM"
  const [year, month] = period.split('-').map(Number);
  const start = new Date(year, month - 1, 1).toISOString();
  const end = new Date(year, month, 1).toISOString();
  return { start, end };
}

function currentPeriod(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

// -------------------------------------------------------------------
// Reconciliation
// -------------------------------------------------------------------

/**
 * Reconcile billing events against completed jobs for a single org and period.
 */
export async function reconcileBillingPeriod(
  orgId: string,
  period: string,
): Promise<ReconciliationResult> {
  if (!_adapter) {
    throw new Error('Reconciliation DB adapter not initialized. Call setReconciliationDbAdapter() at startup.');
  }

  const { start, end } = periodBounds(period);
  const [billingEventCount, completedJobCount] = await Promise.all([
    _adapter.countBillingEvents(orgId, start, end),
    _adapter.countCompletedJobs(orgId, start, end),
  ]);

  const drift = billingEventCount - completedJobCount;
  const issues: string[] = [];

  if (drift > 0) {
    issues.push(`Over-billed: ${drift} extra billing event(s) without matching completed job`);
  } else if (drift < 0) {
    issues.push(`Under-billed: ${Math.abs(drift)} completed job(s) missing billing event`);
  }

  const result: ReconciliationResult = {
    period,
    orgId,
    billingEventCount,
    completedJobCount,
    match: drift === 0,
    drift,
    issues,
  };

  if (!result.match) {
    log.error('Billing drift detected', { ...result });
  } else {
    log.info('Reconciliation passed', { orgId, period, count: billingEventCount });
  }

  return result;
}

/**
 * Run full reconciliation across all active orgs for the current billing period.
 */
export async function runFullReconciliation(): Promise<ReconciliationResult[]> {
  if (!_adapter) {
    throw new Error('Reconciliation DB adapter not initialized.');
  }

  const period = currentPeriod();
  const { start, end } = periodBounds(period);
  const orgs = await _adapter.listActiveOrgs(start, end);

  log.info('Starting full reconciliation', { period, orgCount: orgs.length });

  const results = await Promise.all(orgs.map((orgId) => reconcileBillingPeriod(orgId, period)));

  const driftCount = results.filter((r) => !r.match).length;
  log.info('Full reconciliation complete', { period, total: results.length, withDrift: driftCount });

  return results;
}
