/**
 * GET /api/admin/risk
 *
 * NOT AVAILABLE — no RiskAccount / risk scoring table in schema.
 */

import { NextResponse } from "next/server";
import { requireAdmin, tableNotAvailable } from "../_lib/auth";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  return tableNotAvailable("RiskAccount");
}
