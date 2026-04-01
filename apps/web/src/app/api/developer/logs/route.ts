/**
 * GET /api/developer/logs?page=1&pageSize=25&status=all&method=POST — API request logs
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireDeveloperAuth } from "../_lib/auth";

export async function GET(request: NextRequest) {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  const { orgId } = auth.ctx.membership;
  const sp = request.nextUrl.searchParams;

  const page = Math.max(1, parseInt(sp.get("page") ?? "1", 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(sp.get("pageSize") ?? "25", 10)));
  const status = sp.get("status") ?? "all";
  const method = sp.get("method");

  // Build where clause
  const where: Record<string, unknown> = { orgId };

  if (status === "2xx") {
    where.statusCode = { gte: 200, lt: 300 };
  } else if (status === "4xx") {
    where.statusCode = { gte: 400, lt: 500 };
  } else if (status === "5xx") {
    where.statusCode = { gte: 500 };
  }

  if (method) {
    where.method = method.toUpperCase();
  }

  const [items, total] = await Promise.all([
    prisma.apiUsageEvent.findMany({
      where,
      orderBy: { timestamp: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        timestamp: true,
        method: true,
        endpoint: true,
        statusCode: true,
        durationMs: true,
        projectId: true,
      },
    }),
    prisma.apiUsageEvent.count({ where }),
  ]);

  return NextResponse.json({
    items: items.map((i) => ({
      id: i.id,
      timestamp: i.timestamp.toISOString(),
      method: i.method,
      path: i.endpoint,
      statusCode: i.statusCode,
      latencyMs: i.durationMs,
      projectId: i.projectId,
    })),
    total,
  });
}
