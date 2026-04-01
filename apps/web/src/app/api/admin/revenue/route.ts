/**
 * GET /api/admin/revenue
 *
 * Revenue metrics computed from BillingPlan + Organization + MonthlyQuota.
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "../_lib/auth";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  try {
    // Get all orgs with their plans
    const orgs = await prisma.organization.findMany({
      include: { plan: true },
    });

    // Calculate MRR from plan prices
    let mrr = 0;
    for (const org of orgs) {
      if (org.plan && org.plan.monthlyPriceCents > 0) {
        mrr += org.plan.monthlyPriceCents / 100;
      }
    }

    // Get overage revenue from current month quotas
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const quotas = await prisma.monthlyQuota.findMany({
      where: { periodStart: { gte: monthStart } },
    });

    let overageRevenue = 0;
    for (const q of quotas) {
      overageRevenue += q.totalCostCents / 100;
    }

    const arr = mrr * 12;

    return NextResponse.json({
      mrr,
      arr,
      growth: 0, // No historical MRR snapshots to compare
      churnRate: 0, // No churn tracking table
      expansionRevenue: overageRevenue,
      atRiskAccounts: 0, // No risk scoring table
      _notes: {
        growth: "No historical MRR snapshots table in schema — cannot compute growth",
        churnRate: "No churn tracking table in schema",
        atRiskAccounts: "No risk scoring table in schema",
      },
    });
  } catch (err) {
    console.error("[admin/revenue] Error:", err);
    return NextResponse.json(
      { available: false, reason: "Failed to fetch revenue metrics" },
      { status: 500 }
    );
  }
}
