/**
 * GET /api/admin/reviews
 *
 * Content moderation queue — NOT AVAILABLE.
 * No ModerationQueue / ContentReview table in schema.
 */

import { NextResponse } from "next/server";
import { requireAdmin, tableNotAvailable } from "../_lib/auth";

export async function GET() {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;
  return tableNotAvailable("ModerationQueue");
}
