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
import { z } from "zod";

// REM-SEC-005: Zod validation schemas for avatar state routes
const createAvatarSchema = z.object({
  name: z.string().max(100).optional(),
  tier: z.enum(["QUICK", "STANDARD", "ULTRA"]).optional(),
  inputMode: z.enum(["SINGLE_PHOTO", "MULTI_PHOTO", "VIDEO"]).optional(),
});

const updateAvatarSchema = z.object({
  id: z.string().min(1, "Missing avatar ID"),
  name: z.string().max(100).optional(),
  description: z.string().max(500).optional(),
  isPublic: z.boolean().optional(),
  thumbnailUrl: z.string().url().optional(),
  customization: z.record(z.unknown()).optional(),
  flameShapeParams: z.array(z.number()).optional(),
  flameExprParams: z.array(z.number()).optional(),
  flamePoseParams: z.array(z.number()).optional(),
});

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

  // REM-SEC-005: Validate request body
  const parsed = createAvatarSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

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
      name: parsed.data.name ?? "My Avatar",
      creationTier: parsed.data.tier ?? "QUICK",
      inputMode: parsed.data.inputMode ?? "SINGLE_PHOTO",
      status: "CREATING",
    } as any,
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

  // REM-SEC-005: Validate request body
  const parsed = updateAvatarSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const { id } = parsed.data;

  // Verify ownership
  const avatar = await prisma.avatar.findFirst({
    where: { id, user: { supabaseId: user.id } },
  });
  if (!avatar) {
    return NextResponse.json({ error: "Avatar not found" }, { status: 404 });
  }

  // REM-SEC-008: Whitelist allowed update fields — prevent mass assignment.
  // Only these fields can be updated by the user. All others are silently dropped.
  const ALLOWED_UPDATE_FIELDS = [
    'name', 'customization', 'flameShapeParams', 'flameExprParams', 'flamePoseParams',
    'description', 'isPublic', 'thumbnailUrl',
  ] as const;
  const safeData: Record<string, unknown> = {};
  for (const key of ALLOWED_UPDATE_FIELDS) {
    if (key in parsed.data && parsed.data[key as keyof typeof parsed.data] !== undefined) {
      safeData[key] = parsed.data[key as keyof typeof parsed.data];
    }
  }

  const updated = await prisma.avatar.update({
    where: { id },
    data: {
      ...safeData,
      version: { increment: 1 },
      updatedAt: new Date(),
    },
  });

  return NextResponse.json(updated);
}
