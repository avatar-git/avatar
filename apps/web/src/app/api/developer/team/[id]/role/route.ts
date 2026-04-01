/**
 * PATCH /api/developer/team/:id/role — Update a member's role
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireDeveloperAuth } from "../../../_lib/auth";
import { z } from "zod";

const updateSchema = z.object({
  role: z.enum(["owner", "admin", "developer", "viewer"]),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  if (!["owner", "admin"].includes(auth.ctx.membership.role)) {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const { id } = await params;
  const { orgId } = auth.ctx.membership;

  const body = await request.json();
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const membership = await prisma.membership.findFirst({
    where: { userId: id, orgId },
    include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } },
  });

  if (!membership) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  await prisma.membership.update({
    where: { id: membership.id },
    data: { role: parsed.data.role },
  });

  return NextResponse.json({
    id: membership.user.id,
    name: membership.user.name ?? membership.user.email ?? "Unknown",
    email: membership.user.email ?? "",
    role: parsed.data.role,
    avatarUrl: membership.user.avatarUrl ?? undefined,
  });
}
