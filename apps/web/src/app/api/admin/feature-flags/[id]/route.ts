/**
 * PATCH /api/admin/feature-flags/[id]
 *
 * Toggle or update a feature flag. Since flags are derived from
 * BillingPlan.entitlements, this would need to update ALL plans.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "../../_lib/auth";

export async function PATCH(
  _req: NextRequest,
  { params: _params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  return NextResponse.json({
    data: null,
    available: false,
    reason: "Table 'FeatureFlag' not in schema. Feature flags are derived from BillingPlan.entitlements. Use PATCH /api/admin/entitlements to update individual plan entitlements.",
  }, { status: 501 });
}
