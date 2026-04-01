/**
 * GET /api/developer/projects/:id — Get a single project by ID
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireDeveloperAuth } from "../../_lib/auth";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireDeveloperAuth();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const { orgId } = auth.ctx.membership;

  const project = await prisma.project.findFirst({
    where: { id, orgId },
    include: {
      apiKeys: {
        select: {
          id: true,
          keyPrefix: true,
          name: true,
          revokedAt: true,
          createdAt: true,
          lastUsedAt: true,
        },
      },
    },
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  return NextResponse.json({
    id: project.id,
    name: project.name,
    apiKeyPrefix: project.accessToken.slice(0, 8) + "...",
    avatarCount: 0,
    status: "active",
    createdAt: project.createdAt.toISOString(),
    domain: project.domain,
    defaultOutputTier: project.defaultOutputTier,
    enabledFormats: project.enabledFormats,
    apiKeys: project.apiKeys.map((k) => ({
      id: k.id,
      prefix: k.keyPrefix,
      name: k.name,
      status: k.revokedAt ? "revoked" : "active",
      createdAt: k.createdAt.toISOString(),
      lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
    })),
  });
}
