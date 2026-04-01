/**
 * GET  /api/admin/feature-flags — List feature flags
 * POST /api/admin/feature-flags — (not implemented: no FeatureFlag table in schema)
 *
 * Since there is no FeatureFlag table in the Prisma schema, we derive flags
 * from BillingPlan.entitlements (the JSON field that gates features per plan).
 * This gives admins visibility into what features exist across plans.
 *
 * For a proper feature flag system, a dedicated FeatureFlag model would need
 * to be added to the schema.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "../_lib/auth";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  try {
    // Pull all plans and their entitlements to derive feature flags
    const plans = await prisma.billingPlan.findMany({
      where: { isActive: true },
      orderBy: { monthlyPriceCents: "asc" },
    });

    // Collect all unique entitlement keys across plans
    const allKeys = new Set<string>();
    for (const plan of plans) {
      const entitlements = (plan.entitlements as Record<string, boolean>) ?? {};
      for (const key of Object.keys(entitlements)) {
        allKeys.add(key);
      }
    }

    // Build feature flag list from entitlements
    const flags = Array.from(allKeys).map((key) => {
      // A flag is "enabled" if ANY active plan has it enabled
      const enabledInAny = plans.some((plan) => {
        const ent = (plan.entitlements as Record<string, boolean>) ?? {};
        return ent[key] === true;
      });

      return {
        id: key,
        name: key
          .replace(/_/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase()),
        description: `Derived from BillingPlan.entitlements['${key}']`,
        enabled: enabledInAny,
        rolloutPercentage: enabledInAny ? 100 : 0,
        source: "billing_plan_entitlements" as const,
      };
    });

    if (flags.length === 0) {
      return NextResponse.json({
        data: [],
        available: true,
        note: "No entitlement keys found in any BillingPlan. Feature flags are derived from BillingPlan.entitlements JSON field.",
      });
    }

    return NextResponse.json(flags);
  } catch (err) {
    console.error("[admin/feature-flags] Error:", err);
    return NextResponse.json(
      { available: false, reason: "Failed to fetch feature flags" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  // No dedicated FeatureFlag table — toggling would require updating
  // BillingPlan.entitlements across all plans, which is a destructive operation.
  return NextResponse.json(
    {
      available: false,
      reason:
        "Table 'FeatureFlag' not in schema. Feature flags are derived from BillingPlan.entitlements. Use the /api/admin/plans endpoint to update plan entitlements.",
    },
    { status: 501 }
  );
}
