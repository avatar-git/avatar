/**
 * POST /api/developer/api-keys/:id/revoke — Revoke an API key
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireDeveloperAuth } from "../../../_lib/auth";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const { orgId } = auth.ctx.membership;

  const key = await prisma.apiKey.findFirst({
    where: { id, orgId },
  });

  if (!key) {
    return NextResponse.json({ error: "API key not found" }, { status: 404 });
  }

  if (key.revokedAt) {
    return NextResponse.json({ error: "API key already revoked" }, { status: 400 });
  }

  await prisma.apiKey.update({
    where: { id },
    data: { revokedAt: new Date() },
  });

  return NextResponse.json({ success: true });
}
