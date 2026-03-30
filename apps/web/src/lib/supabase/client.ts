/**
 * Supabase Client — Browser + Server
 *
 * Two clients:
 *   1. Browser client (uses anon key, respects RLS)
 *   2. Server client (uses service role key, bypasses RLS)
 *
 * Auth flow: Supabase Auth → JWT → Prisma queries via API routes
 */

import { createBrowserClient } from "@supabase/ssr";

/**
 * Browser-side Supabase client.
 * Uses the public anon key — safe to expose in client bundles.
 * All queries respect Row-Level Security (RLS) policies.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
