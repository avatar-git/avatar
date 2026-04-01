/**
 * GET   /api/admin/config — Platform configuration
 * PATCH /api/admin/config — Update a config entry
 *
 * NOT AVAILABLE — no PlatformConfig table in schema.
 */

import { NextResponse } from "next/server";
import { requireAdmin, tableNotAvailable } from "../_lib/auth";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  return tableNotAvailable("PlatformConfig");
}

export async function PATCH() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  return tableNotAvailable("PlatformConfig");
}
