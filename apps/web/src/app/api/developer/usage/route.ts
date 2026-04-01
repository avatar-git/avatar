/**
 * GET /api/developer/usage?range=7d|30d|90d&projectId=... — Usage metrics
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireDeveloperAuth } from "../_lib/auth";

function rangeToDate(range: string): Date {
  const now = new Date();
  switch (range) {
    case "7d":
      return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    case "90d":
      return new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    case "30d":
    default:
      return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  }
}

export async function GET(request: NextRequest) {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  const { orgId } = auth.ctx.membership;
  const range = request.nextUrl.searchParams.get("range") ?? "30d";
  const projectId = request.nextUrl.searchParams.get("projectId");
  const since = rangeToDate(range);

  const where: Record<string, unknown> = {
    orgId,
    timestamp: { gte: since },
  };
  if (projectId) where.projectId = projectId;

  // Aggregate usage from ApiUsageEvent
  const [totalEvents, avatarEvents, avgLatency] = await Promise.all([
    prisma.apiUsageEvent.count({ where }),
    prisma.apiUsageEvent.count({
      where: { ...where, eventType: "avatar_created" },
    }),
    prisma.apiUsageEvent.aggregate({
      where,
      _avg: { durationMs: true },
    }),
  ]);

  // Success rate
  const successCount = await prisma.apiUsageEvent.count({
    where: { ...where, statusCode: { lt: 400 } },
  });
  const successRate = totalEvents > 0 ? successCount / totalEvents : 1;

  // By capture mode
  const byModeRaw = await prisma.apiUsageEvent.groupBy({
    by: ["captureMode"],
    where: { ...where, eventType: "avatar_created" },
    _count: true,
  });
  const byMode: Record<string, number> = {};
  for (const row of byModeRaw) {
    byMode[row.captureMode ?? "unknown"] = row._count;
  }

  return NextResponse.json({
    period: range,
    avatarsCreated: avatarEvents,
    apiCalls: totalEvents,
    avgLatencyMs: Math.round(avgLatency._avg.durationMs ?? 0),
    successRate: Math.round(successRate * 10000) / 10000,
    byMode,
  });
}
