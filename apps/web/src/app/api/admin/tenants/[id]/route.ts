/**
 * GET /api/admin/tenants/[id]
 *
 * Detailed tenant view with projects, memberships, usage, and billing.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "../../_lib/auth";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;

  try {
    const org = await prisma.organization.findUnique({
      where: { id },
      include: {
        plan: true,
        projects: true,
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
        memberships: {
          include: { user: { select: { id: true, name: true, email: true } } },
        },
        _count: {
          select: { avatars: true },
        },
      },
    });

    if (!org) {
      return NextResponse.json(
        { available: false, reason: `Tenant '${id}' not found` },
        { status: 404 }
      );
    }

    const mrr = org.plan ? org.plan.monthlyPriceCents / 100 : 0;

    // Get avatar count by status
    const avatarsByStatus = await prisma.avatar.groupBy({
      by: ["status"],
      where: { orgId: id },
      _count: { id: true },
    });

    // Get recent billing events
    const recentBillingEvents = await prisma.billingEvent.findMany({
      where: { orgId: id },
      orderBy: { createdAt: "desc" },
      take: 10,
    });

    // Build response matching TenantDetail contract
    const detail = {
      id: org.id,
      name: org.name,
      plan: org.plan?.displayName ?? org.planId,
      status: org.planId === "free" ? ("trial" as const) : ("active" as const),
      mrr,
      avatarCount: org._count.avatars,
      teamSize: org.memberships.length,
      riskLevel: "low" as const,

      // Extended detail fields
      apiKeys: org.apiKeys.map((k) => ({
        id: k.id,
        prefix: k.keyPrefix,
        name: k.name,
        status: k.revokedAt ? ("revoked" as const) : ("active" as const),
        createdAt: k.createdAt.toISOString(),
        lastUsedAt: k.lastUsedAt?.toISOString(),
      })),

      projects: org.projects.map((p) => ({
        id: p.id,
        name: p.name,
        apiKeyPrefix: p.accessToken.slice(0, 8),
        avatarCount: 0, // Would need per-project avatar count
        status: "active" as const,
        createdAt: p.createdAt.toISOString(),
      })),

      usage: {
        period: new Date().toISOString().slice(0, 7),
        avatarsCreated: avatarsByStatus.reduce((sum, a) => sum + a._count.id, 0),
        apiCalls: 0, // Would need ApiUsageEvent aggregation
        avgLatencyMs: 0,
        successRate: 1,
        byMode: Object.fromEntries(
          avatarsByStatus.map((a) => [a.status, a._count.id])
        ),
      },

      billingHistory: recentBillingEvents.map((e) => ({
        id: e.id,
        amount: 0, // BillingEvent doesn't have an amount field
        currency: "USD",
        status: "paid" as const,
        date: e.createdAt.toISOString(),
      })),

      supportTickets: [], // No SupportTicket table in schema

      featureAccess: (org.plan?.entitlements as Record<string, boolean>) ?? {},
    };

    return NextResponse.json(detail);
  } catch (err) {
    console.error("[admin/tenants/[id]] Error:", err);
    return NextResponse.json(
      { available: false, reason: "Failed to fetch tenant detail" },
      { status: 500 }
    );
  }
}
