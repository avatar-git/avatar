/**
 * GET  /api/developer/webhooks — List webhook endpoints
 * POST /api/developer/webhooks — Create a webhook endpoint
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireDeveloperAuth } from "../_lib/auth";
import { z } from "zod";
import { randomBytes } from "crypto";

// GET: List webhooks
export async function GET() {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  const { orgId } = auth.ctx.membership;

  const endpoints = await prisma.webhookEndpoint.findMany({
    where: { orgId },
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { deliveries: true } },
      deliveries: {
        where: { status: "DELIVERED" },
        select: { id: true },
      },
    },
  });

  const result = endpoints.map((ep) => {
    const totalDeliveries = ep._count.deliveries;
    const successDeliveries = ep.deliveries.length;
    return {
      id: ep.id,
      url: ep.url,
      events: ep.events,
      status: ep.isActive ? ("active" as const) : ("disabled" as const),
      deliverySuccessRate:
        totalDeliveries > 0 ? successDeliveries / totalDeliveries : 1,
    };
  });

  return NextResponse.json(result);
}

// POST: Create webhook
const createSchema = z.object({
  url: z.string().url(),
  events: z.array(z.string()).min(1),
});

export async function POST(request: NextRequest) {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const { orgId } = auth.ctx.membership;
  const secret = `whsec_${randomBytes(24).toString("hex")}`;

  const endpoint = await prisma.webhookEndpoint.create({
    data: {
      orgId,
      url: parsed.data.url,
      events: parsed.data.events,
      secret,
    },
  });

  return NextResponse.json(
    {
      id: endpoint.id,
      url: endpoint.url,
      events: endpoint.events,
      status: "active",
      deliverySuccessRate: 1,
      secret, // Only returned on creation
    },
    { status: 201 },
  );
}
