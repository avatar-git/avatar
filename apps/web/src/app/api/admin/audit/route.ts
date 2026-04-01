/**
 * GET /api/admin/audit
 *
 * Audit log. The schema has MistralAuditEntry (AI pipeline decisions)
 * but no general-purpose admin audit log table.
 * Returns MistralAuditEntry data as the closest available audit trail.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "../_lib/auth";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth instanceof NextResponse) return auth;

  try {
    const url = new URL(req.url);
    const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10));
    const pageSize = 20;
    const skip = (page - 1) * pageSize;

    const [entries, total] = await Promise.all([
      prisma.mistralAuditEntry.findMany({
        skip,
        take: pageSize,
        orderBy: { createdAt: "desc" },
      }),
      prisma.mistralAuditEntry.count(),
    ]);

    const items = entries.map((e) => ({
      id: e.id,
      timestamp: e.createdAt.toISOString(),
      actor: e.mistralModel ?? "system",
      action: `${e.decision} (${e.previousState} -> ${e.newState})`,
      resource: `ReconstructionJob:${e.jobId}`,
      details: e.summary ?? e.reasonCodes.join(", "),
    }));

    return NextResponse.json({
      items,
      total,
      page,
      pageSize,
      hasMore: skip + pageSize < total,
      _note: "Audit log is sourced from MistralAuditEntry (AI pipeline decisions). A general-purpose AuditLog table does not exist in the schema.",
    });
  } catch (err) {
    console.error("[admin/audit] Error:", err);
    return NextResponse.json(
      { available: false, reason: "Failed to fetch audit log" },
      { status: 500 }
    );
  }
}
