/**
 * GET /api/developer/overview — Aggregate overview for developer dashboard
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireDeveloperAuth } from "../_lib/auth";

export async function GET() {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  const { orgId } = auth.ctx.membership;
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [projectCount, apiCalls, avgLatency, successCount, recentProjects] =
    await Promise.all([
      prisma.project.count({ where: { orgId } }),
      prisma.apiUsageEvent.count({
        where: { orgId, timestamp: { gte: thirtyDaysAgo } },
      }),
      prisma.apiUsageEvent.aggregate({
        where: { orgId, timestamp: { gte: thirtyDaysAgo } },
        _avg: { durationMs: true },
      }),
      prisma.apiUsageEvent.count({
        where: {
          orgId,
          timestamp: { gte: thirtyDaysAgo },
          statusCode: { lt: 400 },
        },
      }),
      prisma.project.findMany({
        where: { orgId },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
    ]);

  const successRate = apiCalls > 0 ? successCount / apiCalls : 1;

  return NextResponse.json({
    projectCount,
    apiCalls30d: apiCalls,
    avgLatencyMs: Math.round(avgLatency._avg.durationMs ?? 0),
    successRate: Math.round(successRate * 10000) / 10000,
    recentProjects: recentProjects.map((p) => ({
      id: p.id,
      name: p.name,
      apiKeyPrefix: p.accessToken.slice(0, 8) + "...",
      avatarCount: 0,
      status: "active" as const,
      createdAt: p.createdAt.toISOString(),
    })),
  });
}
