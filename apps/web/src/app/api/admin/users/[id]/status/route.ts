/**
 * PATCH /api/admin/users/[id]/status
 *
 * Toggle user status — NOT AVAILABLE.
 * User model has no 'status' or 'disabled' field in schema.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "../../../_lib/auth";

export async function PATCH(
  _req: NextRequest,
  { params: _params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  return NextResponse.json({
    data: null,
    available: false,
    reason: "User model has no 'status' field. Add a status enum (active/disabled) to the User model to enable user suspension.",
  }, { status: 501 });
}
