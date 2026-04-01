/**
 * GET /api/developer/usage/timeseries?range=7d|30d|90d&projectId=... — Daily usage breakdown
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireDeveloperAuth } from "../../_lib/auth";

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

  // Build a raw SQL query for daily grouping
  const projectFilter = projectId
    ? `AND "projectId" = '${projectId}'`
    : "";

  const rows = await prisma.$queryRawUnsafe<
    { day: Date; avatar_count: bigint; api_count: bigint }[]
  >(
    `SELECT
       DATE_TRUNC('day', "timestamp") AS day,
       COUNT(*) FILTER (WHERE "eventType" = 'avatar_created') AS avatar_count,
       COUNT(*) AS api_count
     FROM "ApiUsageEvent"
     WHERE "orgId" = $1
       AND "timestamp" >= $2
       ${projectFilter}
     GROUP BY day
     ORDER BY day ASC`,
    orgId,
    since,
  );

  const result = rows.map((r) => ({
    date: r.day.toISOString().slice(0, 10),
    avatarsCreated: Number(r.avatar_count),
    apiCalls: Number(r.api_count),
  }));

  return NextResponse.json(result);
}
