/**
 * GET  /api/developer/api-keys — List API keys for user's org
 * POST /api/developer/api-keys — Generate a new API key
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireDeveloperAuth } from "../_lib/auth";
import { z } from "zod";
import { createHash, randomBytes } from "crypto";

// GET: List API keys
export async function GET() {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  const { orgId } = auth.ctx.membership;

  const keys = await prisma.apiKey.findMany({
    where: { orgId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      keyPrefix: true,
      name: true,
      revokedAt: true,
      createdAt: true,
      lastUsedAt: true,
      projectId: true,
    },
  });

  const result = keys.map((k) => ({
    id: k.id,
    prefix: k.keyPrefix,
    name: k.name,
    status: k.revokedAt ? ("revoked" as const) : ("active" as const),
    createdAt: k.createdAt.toISOString(),
    lastUsedAt: k.lastUsedAt?.toISOString() ?? undefined,
    projectId: k.projectId,
  }));

  return NextResponse.json(result);
}

// POST: Generate a new API key
const createSchema = z.object({
  name: z.string().min(1).max(100),
  projectId: z.string().optional(),
});

export async function POST(request: NextRequest) {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  const body = await request.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const { orgId } = auth.ctx.membership;

  // Resolve project — if provided, verify it belongs to the org
  let projectId = parsed.data.projectId;
  if (projectId) {
    const project = await prisma.project.findFirst({
      where: { id: projectId, orgId },
    });
    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
  } else {
    // Default to first project in the org
    const firstProject = await prisma.project.findFirst({
      where: { orgId },
      orderBy: { createdAt: "asc" },
    });
    if (!firstProject) {
      return NextResponse.json(
        { error: "No projects found — create a project first" },
        { status: 400 },
      );
    }
    projectId = firstProject.id;
  }

  // Generate a raw key with prefix
  const rawKey = `ak_live_${randomBytes(24).toString("hex")}`;
  const keyHash = createHash("sha256").update(rawKey).digest("hex");
  const keyPrefix = rawKey.slice(0, 12);

  const apiKey = await prisma.apiKey.create({
    data: {
      orgId,
      projectId,
      keyHash,
      keyPrefix,
      name: parsed.data.name,
      permissions: ["reconstruct", "conform", "generate"],
    },
  });

  // Return the raw key ONCE — it will never be retrievable again
  return NextResponse.json(
    {
      id: apiKey.id,
      prefix: apiKey.keyPrefix,
      name: apiKey.name,
      status: "active",
      createdAt: apiKey.createdAt.toISOString(),
      rawKey, // Only returned on creation
    },
    { status: 201 },
  );
}
