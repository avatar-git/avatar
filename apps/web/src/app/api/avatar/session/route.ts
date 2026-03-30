/**
 * API Route: SDK Session Management
 *
 * POST /api/avatar/session — Create a new avatar editing session (for SDK consumers)
 * GET  /api/avatar/session?token={token} — Validate session token
 *
 * Matches Avaturn's session pattern:
 *   POST /api/v1/sessions/new → { url, id, token }
 *   Session types: create, edit_existing, create_or_edit
 *
 * SDK consumers call this to get a session URL that they embed in an iframe.
 * The session URL includes a short-lived token for authentication.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

// REM-SEC-005: Zod validation schema for session creation
const createSessionSchema = z.object({
  apiKey: z.string().min(1, "Missing API key"),
  userId: z.string().min(1, "Missing userId"),
  type: z.enum(["create", "edit_existing", "create_or_edit"]).optional(),
  avatarId: z.string().optional(),
  config: z.record(z.unknown()).optional(),
});

// POST: Create new session
export async function POST(request: NextRequest) {
  const body = await request.json();

  const parsed = createSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const { apiKey, userId, type, avatarId, config } = parsed.data;

  const developer = await prisma.user.findUnique({
    where: { apiKey },
    select: { id: true, isDeveloper: true, plan: true },
  });

  if (!developer || !developer.isDeveloper) {
    return NextResponse.json({ error: "Invalid API key" }, { status: 401 });
  }

  // Check plan allows API access
  if (developer.plan === "FREE") {
    return NextResponse.json(
      { error: "API access requires Pro plan or higher" },
      { status: 403 }
    );
  }

  // Find or create the end-user in our system
  const endUserExternalId = `${developer.id}:${userId}`;
  let endUser = await prisma.user.findFirst({
    where: { supabaseId: endUserExternalId },
  });
  if (!endUser) {
    endUser = await prisma.user.create({
      data: { supabaseId: endUserExternalId },
    });
  }

  // Validate edit_existing has avatarId
  const sessionType = type ?? "create_or_edit";
  if (sessionType === "edit_existing" && !avatarId) {
    return NextResponse.json(
      { error: "edit_existing requires avatarId" },
      { status: 400 }
    );
  }

  // Create session with 1-hour expiry
  const session = await prisma.avatarSession.create({
    data: {
      userId: endUser.id,
      type: sessionType === "create" ? "CREATE"
        : sessionType === "edit_existing" ? "EDIT_EXISTING"
        : "CREATE_OR_EDIT",
      avatarId: avatarId ?? null,
      config: config ? JSON.parse(JSON.stringify(config)) : undefined,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
    } as any,
  });

  // Build session URL
  // M-7 FIX: VERCEL_URL does not include protocol — prepend https://
  const vercelUrl = process.env.VERCEL_URL;
  const baseUrl = vercelUrl ? `https://${vercelUrl}` : "https://avatar.vercel.app";
  const sessionUrl = `${baseUrl}/embed/avatar-editor?token=${session.token}`;

  return NextResponse.json({
    url: sessionUrl,
    id: session.id,
    token: session.token,
    expiresAt: session.expiresAt,
  }, { status: 201 });
}

// GET: Validate session token
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");

  if (!token) {
    return NextResponse.json({ error: "Missing token" }, { status: 400 });
  }

  const session = await prisma.avatarSession.findUnique({
    where: { token },
    include: { user: { select: { id: true } } },
  });

  if (!session) {
    return NextResponse.json({ error: "Invalid session" }, { status: 404 });
  }

  if (session.expiresAt < new Date()) {
    return NextResponse.json({ error: "Session expired" }, { status: 410 });
  }

  return NextResponse.json({
    id: session.id,
    type: session.type,
    avatarId: session.avatarId,
    config: session.config,
    userId: session.userId,
    expiresAt: session.expiresAt,
  });
}
