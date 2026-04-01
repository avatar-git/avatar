/**
 * GET   /api/admin/plans — List all billing plans
 * PATCH /api/admin/plans — Update a plan (via body { id, ...updates })
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "../_lib/auth";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  try {
    const plans = await prisma.billingPlan.findMany({
      orderBy: { monthlyPriceCents: "asc" },
      include: {
        _count: {
          select: { organizations: true },
        },
      },
    });

    const items = plans.map((p) => {
      const entitlements = (p.entitlements as Record<string, boolean>) ?? {};
      return {
        id: p.id,
        name: p.displayName,
        price: p.monthlyPriceCents / 100,
        currency: "USD",
        interval: "monthly" as const,
        limits: {
          avatarsPerMonth: p.monthlyAvatars,
          apiCallsPerMonth: -1, // Not tracked at plan level
          storageGb: -1, // Not tracked at plan level
          teamMembers: -1, // Not tracked at plan level
        },
        features: Object.entries(entitlements)
          .filter(([, v]) => v)
          .map(([k]) => k),
        activeTenants: p._count.organizations,
      };
    });

    return NextResponse.json(items);
  } catch (err) {
    console.error("[admin/plans] Error:", err);
    return NextResponse.json(
      { available: false, reason: "Failed to fetch plans" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  try {
    const body = await req.json();
    const { id, ...updates } = body;

    if (!id) {
      return NextResponse.json(
        { available: false, reason: "Plan id is required" },
        { status: 400 }
      );
    }

    // Map from API shape back to Prisma fields
    const prismaUpdates: Record<string, unknown> = {};
    if (updates.name !== undefined) prismaUpdates.displayName = updates.name;
    if (updates.price !== undefined) prismaUpdates.monthlyPriceCents = Math.round(updates.price * 100);
    if (updates.limits?.avatarsPerMonth !== undefined) prismaUpdates.monthlyAvatars = updates.limits.avatarsPerMonth;
    if (updates.features !== undefined) {
      // Convert features array to entitlements object
      const entitlements: Record<string, boolean> = {};
      for (const f of updates.features) {
        entitlements[f] = true;
      }
      prismaUpdates.entitlements = entitlements;
    }

    const updated = await prisma.billingPlan.update({
      where: { id },
      data: prismaUpdates,
    });

    return NextResponse.json({
      id: updated.id,
      name: updated.displayName,
      price: updated.monthlyPriceCents / 100,
      currency: "USD",
      interval: "monthly",
    });
  } catch (err) {
    console.error("[admin/plans] PATCH Error:", err);
    return NextResponse.json(
      { available: false, reason: "Failed to update plan" },
      { status: 500 }
    );
  }
}
