/**
 * POST /api/admin/tenants/[id]/suspend
 *
 * Suspend a tenant. Since Organization has no "suspended" field in the schema,
 * this is NOT AVAILABLE. To implement, add a `status` enum to Organization.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, tableNotAvailable } from "../../../_lib/auth";

export async function POST(
  _req: NextRequest,
  { params: _params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  return NextResponse.json({
    data: null,
    available: false,
    reason: "Organization model has no 'status' field. Add a status enum (active/suspended/churned) to the Organization model to enable suspension.",
  }, { status: 501 });
}
