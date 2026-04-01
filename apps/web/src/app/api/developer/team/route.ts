/**
 * GET /api/developer/team — List team members in the org
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireDeveloperAuth } from "../_lib/auth";

export async function GET() {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  const { orgId } = auth.ctx.membership;

  const memberships = await prisma.membership.findMany({
    where: { orgId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          avatarUrl: true,
          updatedAt: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const result = memberships.map((m) => ({
    id: m.user.id,
    name: m.user.name ?? m.user.email ?? "Unknown",
    email: m.user.email ?? "",
    role: m.role as "owner" | "admin" | "developer" | "viewer",
    lastActiveAt: m.user.updatedAt.toISOString(),
    avatarUrl: m.user.avatarUrl ?? undefined,
  }));

  return NextResponse.json(result);
}
