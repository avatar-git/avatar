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

// POST: Create new session
export async function POST(request: NextRequest) {
  const body = await request.json();
  const { apiKey, userId, type, avatarId, config } = body as {
    apiKey: string;          // Developer's API key
    userId: string;          // End-user ID in developer's system
    type?: "create" | "edit_existing" | "create_or_edit";
    avatarId?: string;       // Required for edit_existing
    config?: Record<string, unknown>; // { disableUi, defaultAssets, theme }
  };

  // Validate API key
  if (!apiKey) {
    return NextResponse.json({ error: "Missing API key" }, { status: 401 });
  }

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
    },
  });

  // Build session URL
  const baseUrl = process.env.VERCEL_URL ?? "https://avatar.vercel.app";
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
