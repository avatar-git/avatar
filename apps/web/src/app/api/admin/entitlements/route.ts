/**
 * GET   /api/admin/entitlements — List entitlements derived from BillingPlan.entitlements
 * PATCH /api/admin/entitlements — Update a plan's entitlement
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "../_lib/auth";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  try {
    const plans = await prisma.billingPlan.findMany({
      where: { isActive: true },
      orderBy: { monthlyPriceCents: "asc" },
    });

    // Collect all unique feature keys
    const allKeys = new Set<string>();
    for (const plan of plans) {
      const ent = (plan.entitlements as Record<string, boolean>) ?? {};
      for (const key of Object.keys(ent)) {
        allKeys.add(key);
      }
    }

    // Build entitlement matrix
    const entitlements = Array.from(allKeys).map((featureId) => {
      const plansMap: Record<string, boolean> = {};
      for (const plan of plans) {
        const ent = (plan.entitlements as Record<string, boolean>) ?? {};
        plansMap[plan.id] = ent[featureId] ?? false;
      }

      return {
        featureId,
        featureName: featureId
          .replace(/_/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase()),
        description: `Feature gate: ${featureId}`,
        plans: plansMap,
        overrides: [], // Per-tenant overrides not tracked in current schema
      };
    });

    if (entitlements.length === 0) {
      return NextResponse.json({
        data: [],
        available: true,
        note: "No entitlements defined in any BillingPlan. Add entries to BillingPlan.entitlements JSON field.",
      });
    }

    return NextResponse.json(entitlements);
  } catch (err) {
    console.error("[admin/entitlements] Error:", err);
    return NextResponse.json(
      { available: false, reason: "Failed to fetch entitlements" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  try {
    const { featureId, planId, enabled } = await req.json();

    if (!featureId || !planId || typeof enabled !== "boolean") {
      return NextResponse.json(
        { available: false, reason: "featureId, planId, and enabled (boolean) are required" },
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
    console.error("[admin/entitlements] PATCH Error:", err);
    return NextResponse.json(
      { available: false, reason: "Failed to update entitlement" },
      { status: 500 }
    );
  }
}
