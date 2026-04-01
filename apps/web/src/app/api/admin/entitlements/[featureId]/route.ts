/**
 * PATCH /api/admin/entitlements/[featureId]
 *
 * Update a specific entitlement for a plan.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "../../_lib/auth";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ featureId: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { featureId } = await params;

  try {
    const { planId, enabled } = await req.json();

    if (!planId || typeof enabled !== "boolean") {
      return NextResponse.json(
        { available: false, reason: "planId and enabled (boolean) are required" },
        { status: 400 }
      );
    }

    const plan = await prisma.billingPlan.findUnique({ where: { id: planId } });
    if (!plan) {
      return NextResponse.json(
        { available: false, reason: `Plan '${planId}' not found` },
        { status: 404 }
      );
    }

    const entitlements = (plan.entitlements as Record<string, boolean>) ?? {};
    entitlements[featureId] = enabled;

    await prisma.billingPlan.update({
      where: { id: planId },
      data: { entitlements },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[admin/entitlements/[featureId]] PATCH Error:", err);
    return NextResponse.json(
      { available: false, reason: "Failed to update entitlement" },
      { status: 500 }
    );
  }
}
