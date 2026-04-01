/**
 * GET /api/admin/revenue/trend
 *
 * Revenue trend over time. Since there's no historical MRR snapshot table,
 * we derive what we can from MonthlyQuota periods.
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "../../_lib/auth";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  try {
    // Get monthly quotas grouped by period to build a rough trend
    const quotas = await prisma.monthlyQuota.findMany({
      orderBy: { periodStart: "asc" },
    });

    // Group by month
    const monthMap = new Map<string, number>();
    for (const q of quotas) {
      const month = q.periodStart.toISOString().slice(0, 7); // "2026-01"
      monthMap.set(month, (monthMap.get(month) ?? 0) + q.totalCostCents);
    }

    // Also add current MRR from plan subscriptions for the current month
    const orgs = await prisma.organization.findMany({
      include: { plan: true },
    });
    let currentMrr = 0;
    for (const org of orgs) {
      if (org.plan && org.plan.monthlyPriceCents > 0) {
        currentMrr += org.plan.monthlyPriceCents / 100;
      }
    }

    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    // Combine quota overage with plan MRR for current month
    const currentOverage = (monthMap.get(currentMonth) ?? 0) / 100;
    monthMap.set(currentMonth, (currentMrr + currentOverage) * 100);

    const trend = Array.from(monthMap.entries()).map(([month, cents]) => ({
      month,
      mrr: cents / 100,
    }));

    if (trend.length === 0) {
      return NextResponse.json({
        data: [],
        available: true,
        note: "No MonthlyQuota records found. Revenue trend requires billing history.",
      });
    }

    return NextResponse.json(trend);
  } catch (err) {
    console.error("[admin/revenue/trend] Error:", err);
    return NextResponse.json(
      { available: false, reason: "Failed to fetch revenue trend" },
      { status: 500 }
    );
  }
}
