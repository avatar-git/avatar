/**
 * GET /api/developer/webhooks/:id/deliveries — List deliveries for a webhook
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireDeveloperAuth } from "../../../_lib/auth";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const { orgId } = auth.ctx.membership;

  // Verify the webhook belongs to the org
  const endpoint = await prisma.webhookEndpoint.findFirst({
    where: { id, orgId },
  });

  if (!endpoint) {
    return NextResponse.json({ error: "Webhook not found" }, { status: 404 });
  }

  const deliveries = await prisma.webhookDelivery.findMany({
    where: { endpointId: id },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      endpointId: true,
      eventType: true,
      lastHttpStatus: true,
      status: true,
      createdAt: true,
    },
  });

  const result = deliveries.map((d) => ({
    id: d.id,
    webhookId: d.endpointId,
    event: d.eventType,
    statusCode: d.lastHttpStatus ?? 0,
    success: d.status === "DELIVERED",
    timestamp: d.createdAt.toISOString(),
  }));

  return NextResponse.json(result);
}
