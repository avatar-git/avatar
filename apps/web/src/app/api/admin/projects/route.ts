/**
 * GET /api/admin/projects
 *
 * List all projects across all orgs with avatar counts and health.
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
            { domain: { contains: filter, mode: "insensitive" as const } },
          ],
        }
      : {};

    const [projects, total] = await Promise.all([
      prisma.project.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: "desc" },
        include: {
          org: {
            include: { plan: true },
          },
        },
      }),
      prisma.project.count({ where }),
    ]);

    // Get avatar counts per org (projects don't directly own avatars,
    // but avatars have a projectId field)
    const orgIds = [...new Set(projects.map((p) => p.orgId))];
    const avatarCounts = await prisma.avatar.groupBy({
      by: ["orgId"],
      where: { orgId: { in: orgIds } },
      _count: { id: true },
    });
    const avatarCountMap = new Map(
      avatarCounts.map((a) => [a.orgId, a._count.id])
    );

    const items = projects.map((p) => ({
      id: p.id,
      name: p.name,
      tenantName: p.org.name,
      tenantId: p.orgId,
      plan: p.org.plan?.displayName ?? p.org.planId,
      avatarCount: avatarCountMap.get(p.orgId) ?? 0,
      status: "active" as const, // No suspension field on Project model
      health: "healthy" as const, // No health tracking in schema
      createdAt: p.createdAt.toISOString(),
    }));

    return NextResponse.json({
      items,
      total,
      page,
      pageSize,
      hasMore: skip + pageSize < total,
    });
  } catch (err) {
    console.error("[admin/projects] Error:", err);
    return NextResponse.json(
      { available: false, reason: "Failed to fetch projects" },
      { status: 500 }
    );
  }
}
