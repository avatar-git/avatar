/**
 * API Route: Avatar State Persistence
 *
 * GET  /api/avatar/state?id={avatarId} — Load saved avatar state
 * POST /api/avatar/state — Create new avatar
 * PUT  /api/avatar/state — Update avatar state (FLAME params, customization, etc.)
 *
 * This is the primary data route — saves/loads everything about an avatar:
 *   - FLAME parameters (shape, expression, pose)
 *   - Identity verification results
 *   - Customization (hair, clothes, body proportions)
 *   - MetaHuman template selection
 *   - Status tracking
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createServerSupabaseClient } from "@/lib/supabase/server";

// GET: Load avatar state
export async function GET(request: NextRequest) {
  const avatarId = request.nextUrl.searchParams.get("id");

  if (!avatarId) {
    return NextResponse.json({ error: "Missing avatar ID" }, { status: 400 });
  }

  // Auth check
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const avatar = await prisma.avatar.findFirst({
    where: {
      id: avatarId,
      user: { supabaseId: user.id },
    },
    include: {
      metahumanTemplate: {
        select: { id: true, name: true, gender: true, glbUrl: true, mappingUrl: true },
      },
      frames: {
        orderBy: { frameIndex: "asc" },
        select: { frameIndex: true, headPose: true, faceDetected: true, blurScore: true },
      },
    },
  });

  if (!avatar) {
    return NextResponse.json({ error: "Avatar not found" }, { status: 404 });
  }

  return NextResponse.json(avatar);
}

// POST: Create new avatar
export async function POST(request: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();

  // Find or create user in our DB
  let dbUser = await prisma.user.findUnique({ where: { supabaseId: user.id } });
  if (!dbUser) {
    dbUser = await prisma.user.create({
      data: {
        supabaseId: user.id,
        email: user.email,
        name: user.user_metadata?.full_name,
      },
    });
  }

  const avatar = await prisma.avatar.create({
    data: {
      userId: dbUser.id,
      name: body.name ?? "My Avatar",
      creationTier: body.tier ?? "QUICK",
      inputMode: body.inputMode ?? "SINGLE_PHOTO",
      status: "CREATING",
    },
  });

  return NextResponse.json(avatar, { status: 201 });
}

// PUT: Update avatar state
export async function PUT(request: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { id, ...updateData } = body;

  if (!id) {
    return NextResponse.json({ error: "Missing avatar ID" }, { status: 400 });
  }

  // Verify ownership
  const avatar = await prisma.avatar.findFirst({
    where: { id, user: { supabaseId: user.id } },
  });
  if (!avatar) {
    return NextResponse.json({ error: "Avatar not found" }, { status: 404 });
  }

  const updated = await prisma.avatar.update({
    where: { id },
    data: {
      ...updateData,
      version: { increment: 1 },
      updatedAt: new Date(),
    },
  });

  return NextResponse.json(updated);
}
