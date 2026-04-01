/**
 * POST /api/developer/webhooks/:id/test — Send a test webhook delivery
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

  const endpoint = await prisma.webhookEndpoint.findFirst({
    where: { id, orgId },
  });

  if (!endpoint) {
    return NextResponse.json({ error: "Webhook not found" }, { status: 404 });
  }

  // Fire a test ping to the endpoint URL
  let statusCode = 0;
  let delivered = false;
  try {
    const res = await fetch(endpoint.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Morphaze-Event": "test.ping",
      },
      body: JSON.stringify({
        event: "test.ping",
        timestamp: new Date().toISOString(),
        data: { message: "Test webhook from Morphaze Developer Portal" },
      }),
      signal: AbortSignal.timeout(10000),
    });
    statusCode = res.status;
    delivered = res.ok;
  } catch {
    statusCode = 0;
    delivered = false;
  }

  // Record the delivery attempt
  await prisma.webhookDelivery.create({
    data: {
      endpointId: id,
      eventType: "test.ping",
      eventId: `test_${Date.now()}`,
      payload: { event: "test.ping" },
      status: delivered ? "DELIVERED" : "FAILED",
      attemptCount: 1,
      lastAttemptAt: new Date(),
      lastHttpStatus: statusCode || null,
      deliveredAt: delivered ? new Date() : null,
    },
  });

  return NextResponse.json({ delivered, statusCode });
}
