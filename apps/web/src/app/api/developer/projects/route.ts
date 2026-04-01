/**
 * GET  /api/developer/projects — List projects for the authenticated user's org
 * POST /api/developer/projects — Create a new project
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireDeveloperAuth } from "../_lib/auth";
import { z } from "zod";

// GET: List projects
export async function GET() {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  const { orgId } = auth.ctx.membership;

  const projects = await prisma.project.findMany({
    where: { orgId },
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { apiKeys: true } },
    },
  });

  const result = projects.map((p) => ({
    id: p.id,
    name: p.name,
    apiKeyPrefix: p.accessToken.slice(0, 8) + "...",
    avatarCount: 0, // Would need avatar count per project — not tracked directly
    status: "active" as const,
    createdAt: p.createdAt.toISOString(),
    domain: p.domain,
    keyCount: p._count.apiKeys,
  }));

  return NextResponse.json(result);
}

// POST: Create project
const createSchema = z.object({
  name: z.string().min(1).max(100),
  domain: z.string().max(200).optional(),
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

  const project = await prisma.project.create({
    data: {
      orgId,
      name: parsed.data.name,
      domain: parsed.data.domain ?? null,
    },
  });

  return NextResponse.json(
    {
      id: project.id,
      name: project.name,
      apiKeyPrefix: project.accessToken.slice(0, 8) + "...",
      avatarCount: 0,
      status: "active",
      createdAt: project.createdAt.toISOString(),
    },
    { status: 201 },
  );
}
