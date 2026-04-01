/**
 * Admin API Auth Helper
 *
 * Verifies the caller is an authenticated admin user.
 * Checks Supabase auth + Membership role in an Organization.
 */

import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

export interface AdminAuthResult {
  userId: string;
  supabaseId: string;
  email: string;
}

/**
 * Verify the request is from an authenticated admin.
 * Returns the user info or a NextResponse error.
 */
export async function requireAdmin(): Promise<AdminAuthResult | NextResponse> {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json(
        { available: false, reason: "Not authenticated" },
        { status: 401 }
      );
    }

    // Look up the internal user record
    const dbUser = await prisma.user.findUnique({
      where: { supabaseId: user.id },
      include: {
        memberships: {
          include: { org: true },
          where: { role: { in: ["owner", "admin"] } },
        },
      },
    });

    if (!dbUser) {
      return NextResponse.json(
        { available: false, reason: "User not found in database" },
        { status: 403 }
      );
    }

    // For now, allow any user with an admin/owner membership in any org,
    // OR the legacy plan=ENTERPRISE users.
    // In production, you'd check a dedicated "platform_admin" flag.
    const isAdmin =
      dbUser.memberships.length > 0 ||
      dbUser.plan === "ENTERPRISE" ||
      user.app_metadata?.role === "admin" ||
      user.app_metadata?.role === "service_role";

    if (!isAdmin) {
      return NextResponse.json(
        { available: false, reason: "Insufficient permissions: admin role required" },
        { status: 403 }
      );
    }

    return {
      userId: dbUser.id,
      supabaseId: user.id,
      email: dbUser.email ?? user.email ?? "",
    };
  } catch (err) {
    console.error("[admin/auth] Error:", err);
    return NextResponse.json(
      { available: false, reason: "Auth check failed" },
      { status: 500 }
    );
  }
}

/**
 * Helper to return a "table not available" response for missing schemas.
 */
export function tableNotAvailable(tableName: string) {
  return NextResponse.json({
    data: null,
    available: false,
    reason: `Table '${tableName}' not in schema`,
  });
}
