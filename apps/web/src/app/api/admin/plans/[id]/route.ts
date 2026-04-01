/**
 * PATCH /api/admin/plans/[id]
 *
 * Update a billing plan by ID.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "../../_lib/auth";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;

  try {
    const updates = await req.json();

    const prismaUpdates: Record<string, unknown> = {};
    if (updates.name !== undefined) prismaUpdates.displayName = updates.name;
    if (updates.price !== undefined) prismaUpdates.monthlyPriceCents = Math.round(updates.price * 100);
    if (updates.limits?.avatarsPerMonth !== undefined) prismaUpdates.monthlyAvatars = updates.limits.avatarsPerMonth;
    if (updates.features !== undefined) {
      const entitlements: Record<string, boolean> = {};
      for (const f of updates.features) {
        entitlements[f] = true;
      }
      prismaUpdates.entitlements = entitlements;
    }

    const updated = await prisma.billingPlan.update({
      where: { id },
      data: prismaUpdates,
      include: {
        _count: { select: { organizations: true } },
      },
    });

    const ent = (updated.entitlements as Record<string, boolean>) ?? {};
    return NextResponse.json({
      id: updated.id,
      name: updated.displayName,
      price: updated.monthlyPriceCents / 100,
      currency: "USD",
      interval: "monthly",
      limits: {
        avatarsPerMonth: updated.monthlyAvatars,
        apiCallsPerMonth: -1,
        storageGb: -1,
        teamMembers: -1,
      },
      features: Object.entries(ent)
        .filter(([, v]) => v)
        .map(([k]) => k),
      activeTenants: updated._count.organizations,
    });
  } catch (err) {
    console.error("[admin/plans/[id]] PATCH Error:", err);
    return NextResponse.json(
      { available: false, reason: "Failed to update plan" },
      { status: 500 }
    );
  }
}
