"use client";

import { useEffect, useState, useCallback } from "react";
import Card from "@/components/ui/Card";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import EmptyState from "@/components/ui/EmptyState";
import { listModerationQueue, moderateItem, type ModerationItem } from "@/lib/api/admin-client";
import type { PaginatedResult } from "@/lib/api/contracts";

const FLAG_STYLES: Record<string, string> = {
  nsfw: "bg-red-500/15 text-red-400",
  copyright: "bg-amber-500/15 text-amber-400",
  quality: "bg-blue-500/15 text-blue-400",
  identity: "bg-purple-500/15 text-purple-400",
};

export default function ReviewsPage() {
  const [result, setResult] = useState<PaginatedResult<ModerationItem> | null>(null);
  const [available, setAvailable] = useState(true);
  const [reason, setReason] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [flagFilter, setFlagFilter] = useState("");
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);

  const fetchQueue = useCallback(async () => {
    setLoading(true);
    const res = await listModerationQueue(page, flagFilter || undefined);
    setAvailable(res.available);
    setReason(res.reason);
    setResult(res.data);
    setLoading(false);
  }, [page, flagFilter]);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const handleAction = async (id: string, action: "approve" | "reject" | "escalate") => {
    setActionInProgress(id);
    await moderateItem(id, action);
    await fetchQueue();
    setActionInProgress(null);
  };

  if (!available) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <ServiceUnavailable service="Admin API" endpoint="/api/admin/reviews" description={reason} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Moderation Queue</h1>
        <p className="text-sm text-slate-400 mt-0.5">Review flagged content submissions</p>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-2">
        {["", "nsfw", "copyright", "quality", "identity"].map((f) => (
          <button
            key={f}
            onClick={() => { setFlagFilter(f); setPage(1); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors capitalize ${
              flagFilter === f ? "bg-red-500/10 text-red-400 border-red-500/20" : "bg-white/[0.04] text-slate-400 border-white/[0.08] hover:bg-white/[0.08]"
            }`}
          >
            {f || "All"}
          </button>
        ))}
      </div>

      {loading ? (
        <SkeletonLoader variant="card" count={4} />
      ) : !result || result.items.length === 0 ? (
        <EmptyState title="Queue is clear" description="No items pending review." />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {result.items.map((item) => (
              <Card key={item.id} padding="sm">
                {/* Thumbnail placeholder */}
                <div className="w-full h-40 rounded-lg bg-white/[0.04] border border-white/[0.06] mb-3 flex items-center justify-center">
                  {item.avatarThumbnailUrl ? (
                    <img
                      src={item.avatarThumbnailUrl}
                      alt="Avatar submission"
                      className="w-full h-full object-cover rounded-lg"
                    />
                  ) : (
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" className="text-slate-600" aria-hidden="true">
                      <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                  )}
                </div>

                <div className="mb-2">
                  <p className="text-sm text-white font-medium">{item.tenantName}</p>
                  <p className="text-xs text-slate-500">{item.submittedAt}</p>
                </div>

                {/* Flags */}
                <div className="flex flex-wrap gap-1 mb-3">
                  {item.flags.map((flag) => (
                    <span
                      key={flag}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${FLAG_STYLES[flag] ?? "bg-slate-500/15 text-slate-400"}`}
                    >
                      {flag}
                    </span>
                  ))}
                </div>

                {/* Actions */}
                {item.status === "pending" && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleAction(item.id, "approve")}
                      disabled={actionInProgress === item.id}
                      className="flex-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-green-500/10 text-green-400 border border-green-500/20 hover:bg-green-500/20 transition-colors disabled:opacity-50"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => handleAction(item.id, "reject")}
                      disabled={actionInProgress === item.id}
                      className="flex-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors disabled:opacity-50"
                    >
                      Reject
                    </button>
                    <button
                      onClick={() => handleAction(item.id, "escalate")}
                      disabled={actionInProgress === item.id}
                      className="flex-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20 hover:bg-amber-500/20 transition-colors disabled:opacity-50"
                    >
                      Escalate
                    </button>
                  </div>
                )}
                {item.status !== "pending" && (
                  <p className={`text-xs font-medium capitalize ${
                    item.status === "approved" ? "text-green-400" : item.status === "rejected" ? "text-red-400" : "text-amber-400"
                  }`}>
                    {item.status}
                  </p>
                )}
              </Card>
            ))}
          </div>

          {result.total > result.pageSize && (
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-500">Page {result.page} of {Math.ceil(result.total / result.pageSize)}</p>
              <div className="flex gap-2">
                <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] text-slate-300 border border-white/[0.08] hover:bg-white/[0.08] transition-colors disabled:opacity-40 disabled:cursor-not-allowed">Previous</button>
                <button disabled={!result.hasMore} onClick={() => setPage((p) => p + 1)} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] text-slate-300 border border-white/[0.08] hover:bg-white/[0.08] transition-colors disabled:opacity-40 disabled:cursor-not-allowed">Next</button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
