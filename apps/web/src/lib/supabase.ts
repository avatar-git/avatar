/**
 * Supabase Client — Avatar Studio
 *
 * Server-side and client-side Supabase clients for:
 * - Authentication (anonymous, Google, GitHub)
 * - Database access (via Prisma for mutations, Supabase for real-time)
 * - Storage (R2 is primary, but Supabase Storage for user uploads)
 */

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    '[Avatar Studio] Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY. ' +
    'Auth and real-time features will be disabled.'
  );
}

/**
 * Browser-side Supabase client (singleton).
 * Used for:
 * - Auth (sign in, sign out, session)
 * - Real-time subscriptions (avatar status changes)
 * - Direct storage uploads (user selfies — temporary, not persisted)
 */
export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder',
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
      // Use PKCE flow for better security
      flowType: 'pkce',
    },
    realtime: {
      params: {
        // Subscribe to avatar status changes
        eventsPerSecond: 10,
      },
    },
  }
);

/**
 * Get the current user's session.
 * Returns null if not authenticated.
 */
export async function getSession() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) {
    console.error('[Avatar Studio] Session error:', error.message);
    return null;
  }
  return session;
}

/**
 * Get the current user.
 * Returns null if not authenticated.
 */
export async function getUser() {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) {
    console.error('[Avatar Studio] User error:', error.message);
    return null;
  }
  return user;
}

/**
 * Sign in anonymously (for users who don't want to create an account).
 * Supabase supports anonymous auth since 2024.
 */
export async function signInAnonymously() {
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) throw new Error(`Anonymous sign-in failed: ${error.message}`);
  return data;
}

/**
 * Sign in with Google OAuth.
 */
export async function signInWithGoogle() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
    },
  });
  if (error) throw new Error(`Google sign-in failed: ${error.message}`);
  return data;
}

/**
 * Sign in with GitHub OAuth.
 */
export async function signInWithGitHub() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'github',
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
    },
  });
  if (error) throw new Error(`GitHub sign-in failed: ${error.message}`);
  return data;
}

/**
 * Sign out the current user.
 */
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(`Sign-out failed: ${error.message}`);
}

/**
 * Subscribe to auth state changes.
 * Returns an unsubscribe function.
 */
export function onAuthStateChange(
  callback: (event: string, session: any) => void
) {
  const { data: { subscription } } = supabase.auth.onAuthStateChange(callback);
  return () => subscription.unsubscribe();
}

/**
 * Subscribe to real-time avatar status changes.
 * Used to push CREATING→VERIFYING→READY status updates to the UI.
 *
 * @param avatarId The avatar to watch
 * @param callback Called when status changes
 * @returns Unsubscribe function
 */
export function subscribeToAvatarStatus(
  avatarId: string,
  callback: (payload: { status: string; verificationScore?: number }) => void
) {
  const channel = supabase
    .channel(`avatar-status-${avatarId}`)
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'Avatar',
        filter: `id=eq.${avatarId}`,
      },
      (payload) => {
        callback({
          status: payload.new.status,
          verificationScore: payload.new.verificationScore,
        });
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
