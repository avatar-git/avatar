/**
 * GET /api/admin/revenue/top-accounts
 *
 * Top accounts by MRR (plan price). Sorted descending.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "../../_lib/auth";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  try {
    const url = new URL(req.url);
    const limit = Math.min(50, parseInt(url.searchParams.get("limit") ?? "10", 10));

    const orgs = await prisma.organization.findMany({
      include: { plan: true },
      orderBy: { createdAt: "asc" },
    });

    // Sort by plan price descending
    const sorted = orgs
      .map((org) => ({
        tenantId: org.id,
        name: org.name,
        plan: org.plan?.displayName ?? org.planId,
        mrr: org.plan ? org.plan.monthlyPriceCents / 100 : 0,
      }))
      .sort((a, b) => b.mrr - a.mrr)
      .slice(0, limit);

    return NextResponse.json(sorted);
  } catch (err) {
    console.error("[admin/revenue/top-accounts] Error:", err);
    return NextResponse.json(
      { available: false, reason: "Failed to fetch top accounts" },
      { status: 500 }
    );
  }
}
