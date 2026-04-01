/**
 * GET /api/developer/billing — Billing info for the authenticated org
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireDeveloperAuth } from "../_lib/auth";

export async function GET() {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  const { orgId } = auth.ctx.membership;

  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    include: {
      plan: true,
      monthlyQuotas: {
        orderBy: { periodStart: "desc" },
        take: 1,
      },
    },
  });

  if (!org) {
    return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  }

  const currentQuota = org.monthlyQuotas[0];
  const plan = org.plan;

  // Gather billing events flagged as billable for the current period
  const periodStart = currentQuota?.periodStart ?? new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const periodEnd = currentQuota?.periodEnd ?? new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0);

  // Invoices are not in the Prisma schema — return billing events as a proxy
  const billingEvents = await prisma.billingEvent.findMany({
    where: {
      orgId,
      billable: true,
      createdAt: { gte: periodStart },
    },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  return NextResponse.json({
    plan: org.planId,
    planDisplayName: plan?.displayName ?? org.planId,
    usageThisPeriod: currentQuota?.avatarsCreated ?? 0,
    quota: plan?.monthlyAvatars ?? 50,
    periodEnd: periodEnd.toISOString(),
    invoices: billingEvents.map((be) => ({
      id: be.id,
      amount: 0, // No dollar amount on billing events — Stripe handles invoicing
      currency: "usd",
      status: "paid" as const,
      date: be.createdAt.toISOString(),
    })),
  });
}
