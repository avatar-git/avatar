/**
 * GET /api/developer/usage/latency?range=7d|30d|90d — Latency percentiles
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
  const since = rangeToDate(range);

  const rows = await prisma.$queryRawUnsafe<
    { p50: number; p95: number; p99: number }[]
  >(
    `SELECT
       COALESCE(PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY "durationMs"), 0) AS p50,
       COALESCE(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY "durationMs"), 0) AS p95,
       COALESCE(PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY "durationMs"), 0) AS p99
     FROM "ApiUsageEvent"
     WHERE "orgId" = $1
       AND "timestamp" >= $2`,
    orgId,
    since,
  );

  const result = rows[0] ?? { p50: 0, p95: 0, p99: 0 };

  return NextResponse.json({
    p50: Math.round(Number(result.p50)),
    p95: Math.round(Number(result.p95)),
    p99: Math.round(Number(result.p99)),
  });
}
