/**
 * GET /api/admin/users
 *
 * List all users with their org memberships.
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
            { email: { contains: filter, mode: "insensitive" as const } },
            { name: { contains: filter, mode: "insensitive" as const } },
          ],
        }
      : {};

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: "desc" },
        include: {
          memberships: {
            include: { org: true },
            take: 1, // Primary org
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    const items = users.map((u) => {
      const primaryMembership = u.memberships[0];
      return {
        id: u.id,
        name: u.name ?? "Unknown",
        email: u.email ?? "",
        tenantName: primaryMembership?.org.name ?? "No organization",
        tenantId: primaryMembership?.orgId ?? "",
        role: (primaryMembership?.role ?? "member") as "owner" | "admin" | "member" | "viewer",
        status: "active" as const, // No disabled/status field on User model
        lastActiveAt: u.updatedAt.toISOString(),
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
    console.error("[admin/users] Error:", err);
    return NextResponse.json(
      { available: false, reason: "Failed to fetch users" },
      { status: 500 }
    );
  }
}
