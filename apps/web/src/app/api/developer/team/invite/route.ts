/**
 * POST /api/developer/team/invite — Invite a team member by email
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireDeveloperAuth } from "../../_lib/auth";
import { z } from "zod";

const inviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(["owner", "admin", "developer", "viewer"]).default("developer"),
});

export async function POST(request: NextRequest) {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  // Only owners and admins can invite
  if (!["owner", "admin"].includes(auth.ctx.membership.role)) {
    return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = inviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const { orgId } = auth.ctx.membership;
  const { email, role } = parsed.data;

  // Find or create the user by email
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.user.create({ data: { email } });
  }

  // Check if already a member
  const existing = await prisma.membership.findUnique({
    where: { userId_orgId: { userId: user.id, orgId } },
  });
  if (existing) {
    return NextResponse.json({ error: "User is already a member" }, { status: 409 });
  }

  await prisma.membership.create({
    data: { userId: user.id, orgId, role },
  });

  return NextResponse.json(
    {
      id: user.id,
      name: user.name ?? email,
      email,
      role,
      avatarUrl: user.avatarUrl ?? undefined,
    },
    { status: 201 },
  );
}
