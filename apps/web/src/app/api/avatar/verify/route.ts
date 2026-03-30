/**
 * Avatar Identity Verification SSE Stream
 *
 * GET /api/avatar/verify?avatarId={id} — Stream verification progress
 *
 * Sends Server-Sent Events as the identity verification loop runs:
 * - { event: "progress", data: { loop: 1, score: 0.72, tier: "quick" } }
 * - { event: "escalate", data: { from: "quick", to: "standard" } }
 * - { event: "complete", data: { score: 0.96, tier: "ultra", loops: 7 } }
 * - { event: "error", data: { message: "..." } }
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';

function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function GET(request: NextRequest) {
  // REM-SEC-007: Require authentication — prevent IDOR on verify endpoint
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const avatarId = searchParams.get('avatarId');

  if (!avatarId) {
    return new Response('Missing avatarId', { status: 400 });
  }

  // H-5 FIX: Verify the requesting user owns the avatar before subscribing
  const avatar = await prisma.avatar.findFirst({
    where: { id: avatarId, user: { supabaseId: user.id } },
    select: { id: true },
  });
  if (!avatar) {
    return NextResponse.json({ error: 'Avatar not found' }, { status: 404 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      function send(event: string, data: Record<string, unknown>) {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      }

      // Subscribe to real-time changes on this avatar
      const sb = getSupabase();
      const channel = sb
        .channel(`verify-${avatarId}`)
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'Avatar',
            filter: `id=eq.${avatarId}`,
          },
          (payload) => {
            const { status, verificationScore, verificationLoops, verificationTier } = payload.new;

            if (status === 'VERIFYING') {
              send('progress', {
                loop: verificationLoops || 0,
                score: verificationScore || 0,
                tier: verificationTier || 'quick',
              });
            } else if (status === 'READY') {
              send('complete', {
                score: verificationScore,
                tier: verificationTier,
                loops: verificationLoops,
              });
              // Clean up after completion
              setTimeout(() => {
                sb.removeChannel(channel);
                controller.close();
              }, 1000);
            } else if (status === 'FAILED') {
              send('error', { message: 'Verification failed' });
              sb.removeChannel(channel);
              controller.close();
            }
          }
        )
        .subscribe();

      // Send initial state
      send('connected', { avatarId });

      // Heartbeat every 15s to keep connection alive
      const heartbeat = setInterval(() => {
        try {
          send('heartbeat', { ts: Date.now() });
        } catch {
          clearInterval(heartbeat);
        }
      }, 15000);

      // Clean up on client disconnect
      request.signal.addEventListener('abort', () => {
        clearInterval(heartbeat);
        sb.removeChannel(channel);
        controller.close();
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
