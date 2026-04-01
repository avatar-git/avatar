/**
 * GET /api/admin/compliance
 *
 * NOT AVAILABLE — no ComplianceRequest table in schema.
 * AnalyticsConsent exists but is not the same as GDPR data export/deletion requests.
 */

import { NextResponse } from "next/server";
import { requireAdmin, tableNotAvailable } from "../_lib/auth";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  return tableNotAvailable("ComplianceRequest");
}
