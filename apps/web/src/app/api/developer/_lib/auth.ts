/**
 * Shared auth helper for Developer Portal API routes.
 *
 * Authenticates the Supabase session, resolves the Prisma User,
 * and finds the user's primary organization + membership.
 */

import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

export interface AuthContext {
  supabaseUserId: string;
  user: { id: string; email: string | null };
  membership: { orgId: string; role: string };
}

export type AuthResult =
  | { ok: true; ctx: AuthContext }
  | { ok: false; response: NextResponse };

/**
 * Authenticate the request and resolve org membership.
 * Returns 401 if no session, 403 if user has no org membership.
 */
export async function requireDeveloperAuth(): Promise<AuthResult> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user: sbUser },
  } = await supabase.auth.getUser();

  if (!sbUser) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const user = await prisma.user.findUnique({
    where: { supabaseId: sbUser.id },
    select: { id: true, email: true },
  });

  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "User not found in database" },
        { status: 401 },
      ),
    };
  }

  // Find the user's primary org membership (first one)
  const membership = await prisma.membership.findFirst({
    where: { userId: user.id },
    select: { orgId: true, role: true },
    orderBy: { createdAt: "asc" },
  });

  if (!membership) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "No organization membership found" },
        { status: 403 },
      ),
    };
  }

  return {
    ok: true,
    ctx: {
      supabaseUserId: sbUser.id,
      user: { id: user.id, email: user.email },
      membership: { orgId: membership.orgId, role: membership.role },
    },
  };
}
