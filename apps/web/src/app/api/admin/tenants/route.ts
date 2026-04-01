/**
 * GET /api/admin/tenants
 *
 * Lists all organizations (tenants) with real data from Prisma.
 * Includes avatar count, team size, plan info, and MRR from billing.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "../_lib/auth";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  try {
    const url = new URL(req.url);
    const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10));
    const filter = url.searchParams.get("filter") ?? undefined;
    const pageSize = 20;
    const skip = (page - 1) * pageSize;

    const where = filter
      ? {
          OR: [
            { name: { contains: filter, mode: "insensitive" as const } },
            { slug: { contains: filter, mode: "insensitive" as const } },
          ],
        }
      : {};

    const [orgs, total] = await Promise.all([
      prisma.organization.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: "desc" },
        include: {
          plan: true,
          _count: {
            select: {
              avatars: true,
              memberships: true,
            },
          },
        },
      }),
      prisma.organization.count({ where }),
    ]);

    const items = orgs.map((org) => {
      // Calculate MRR from the plan's monthly price
      const mrr = org.plan?.monthlyPriceCents
        ? org.plan.monthlyPriceCents / 100
        : 0;

      // Determine status based on available data
      let status: "active" | "trial" | "suspended" | "churned" = "active";
      if (org.planId === "free") {
        status = "trial";
      }

      // Risk level placeholder — would need real usage analytics
      const riskLevel: "low" | "medium" | "high" = "low";

      return {
        id: org.id,
        name: org.name,
        plan: org.plan?.displayName ?? org.planId,
        status,
        mrr,
        avatarCount: org._count.avatars,
        teamSize: org._count.memberships,
        riskLevel,
      };
    });

    return NextResponse.json({
      items,
      total,
      page,
      pageSize,
      hasMore: skip + pageSize < total,
    });
  } catch (err) {
    console.error("[admin/tenants] Error:", err);
    return NextResponse.json(
      { available: false, reason: "Failed to fetch tenants" },
      { status: 500 }
    );
  }
}
