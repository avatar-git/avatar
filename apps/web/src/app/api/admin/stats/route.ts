/**
 * GET /api/admin/stats
 *
 * Returns aggregate platform stats from real Prisma data.
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "../_lib/auth";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  try {
    const [
      tenantCount,
      userCount,
      avatarCount,
      projectCount,
      exportJobCount,
      reconstructionJobCount,
      planCounts,
    ] = await Promise.all([
      prisma.organization.count(),
      prisma.user.count(),
      prisma.avatar.count(),
      prisma.project.count(),
      prisma.avatarExportJob.count(),
      prisma.reconstructionJob.count(),
      prisma.organization.groupBy({
        by: ["planId"],
        _count: { id: true },
      }),
    ]);

    // Build plan distribution
    const planDistribution: Record<string, number> = {};
    for (const p of planCounts) {
      planDistribution[p.planId] = p._count.id;
    }

    // Get active jobs count
    const activeJobs = await prisma.reconstructionJob.count({
      where: {
        status: {
          in: [
            "QUEUED",
            "PREPROCESSING",
            "RECONSTRUCTING",
            "REFINING",
            "PACKAGING",
          ],
        },
      },
    });

    // Get failed jobs in last 24h
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentFailures = await prisma.reconstructionJob.count({
      where: {
        status: "FAILED",
        createdAt: { gte: oneDayAgo },
      },
    });

    return NextResponse.json({
      available: true,
      data: {
        tenantCount,
        userCount,
        avatarCount,
        projectCount,
        exportJobCount,
        reconstructionJobCount,
        activeJobs,
        recentFailures,
        planDistribution,
      },
    });
  } catch (err) {
    console.error("[admin/stats] Error:", err);
    return NextResponse.json(
      { available: false, reason: "Failed to fetch stats" },
      { status: 500 }
    );
  }
}
