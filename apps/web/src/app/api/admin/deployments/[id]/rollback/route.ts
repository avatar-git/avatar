/**
 * POST /api/admin/deployments/[id]/rollback
 *
 * NOT AVAILABLE — no Deployment table in schema.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, tableNotAvailable } from "../../../_lib/auth";

export async function POST(
  _req: NextRequest,
  { params: _params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  return tableNotAvailable("Deployment");
}
