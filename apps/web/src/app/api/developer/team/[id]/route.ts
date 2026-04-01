/**
 * DELETE /api/developer/team/:id — Remove a team member
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireDeveloperAuth } from "../../_lib/auth";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  if (!["owner", "admin"].includes(auth.ctx.membership.role)) {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const { id } = await params;
  const { orgId } = auth.ctx.membership;

  // Prevent removing yourself
  if (id === auth.ctx.user.id) {
    return NextResponse.json({ error: "Cannot remove yourself" }, { status: 400 });
  }

  const membership = await prisma.membership.findFirst({
    where: { userId: id, orgId },
  });

  if (!membership) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  await prisma.membership.delete({ where: { id: membership.id } });

  return NextResponse.json({ success: true });
}
