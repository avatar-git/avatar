/**
 * GET /api/admin/support
 *
 * Support tickets — NOT AVAILABLE.
 * There is no SupportTicket table in the Prisma schema.
 */

import { NextResponse } from "next/server";
import { requireAdmin, tableNotAvailable } from "../_lib/auth";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  return tableNotAvailable("SupportTicket");
}
