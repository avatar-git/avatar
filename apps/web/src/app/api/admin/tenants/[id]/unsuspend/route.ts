/**
 * POST /api/admin/tenants/[id]/unsuspend
 *
 * Unsuspend a tenant — NOT AVAILABLE (same reason as suspend).
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "../../../_lib/auth";

export async function POST(
  _req: NextRequest,
  { params: _params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  return NextResponse.json({
    data: null,
    available: false,
    reason: "Organization model has no 'status' field. Add a status enum to enable unsuspension.",
  }, { status: 501 });
}
