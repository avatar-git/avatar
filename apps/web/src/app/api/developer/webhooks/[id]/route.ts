/**
 * DELETE /api/developer/webhooks/:id — Delete a webhook endpoint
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

  const { id } = await params;
  const { orgId } = auth.ctx.membership;

  const endpoint = await prisma.webhookEndpoint.findFirst({
    where: { id, orgId },
  });

  if (!endpoint) {
    return NextResponse.json({ error: "Webhook not found" }, { status: 404 });
  }

  await prisma.webhookEndpoint.delete({ where: { id } });

  return NextResponse.json({ success: true });
}
