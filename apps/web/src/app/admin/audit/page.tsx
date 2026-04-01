"use client";

import { useEffect, useState, useCallback } from "react";
import Card from "@/components/ui/Card";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import EmptyState from "@/components/ui/EmptyState";
import { getAuditLog, type AuditEntry } from "@/lib/api/admin-client";
import type { PaginatedResult } from "@/lib/api/contracts";

export default function AuditPage() {
  const [result, setResult] = useState<PaginatedResult<AuditEntry> | null>(null);
  const [available, setAvailable] = useState(true);
  const [reason, setReason] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchLog = useCallback(async () => {
    setLoading(true);
    const res = await getAuditLog(page, filter || undefined);
    setAvailable(res.available);
    setReason(res.reason);
    setResult(res.data);
    setLoading(false);
  }, [page, filter]);

  useEffect(() => {
    fetchLog();
  }, [fetchLog]);

  if (!available) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <ServiceUnavailable service="Admin API" endpoint="/api/admin/audit" description={reason} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Audit Log</h1>
        <p className="text-sm text-slate-400 mt-0.5">Track all admin and system actions</p>
      </div>

      <div className="relative max-w-sm">
        <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          type="search"
          placeholder="Filter by actor, action, or resource..."
          value={filter}
          onChange={(e) => { setFilter(e.target.value); setPage(1); }}
          className="w-full pl-9 pr-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.08] text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-red-500/40"
        />
      </div>

      {loading ? (
        <SkeletonLoader variant="table-row" count={10} />
      ) : !result || result.items.length === 0 ? (
        <EmptyState title="No audit entries" description={filter ? `No entries match "${filter}"` : "No audit log entries recorded yet."} />
      ) : (
        <>
          <Card padding="sm">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Timestamp</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Actor</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Action</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Resource</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {result.items.map((entry) => (
                    <>
                      <tr
                        key={entry.id}
                        className="border-t border-white/[0.04] hover:bg-white/[0.02] cursor-pointer"
                        onClick={() => setExpandedId(expandedId === entry.id ? null : entry.id)}
                      >
                        <td className="px-4 py-3 text-slate-500 text-xs font-mono whitespace-nowrap">{entry.timestamp}</td>
                        <td className="px-4 py-3 text-white">{entry.actor}</td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-white/[0.06] text-slate-300">
                            {entry.action}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-400 font-mono text-xs">{entry.resource}</td>
                        <td className="px-4 py-3 text-slate-400 text-xs truncate max-w-[200px]">{entry.details}</td>
                      </tr>
                      {expandedId === entry.id && (
                        <tr key={`${entry.id}-detail`} className="bg-white/[0.02]">
                          <td colSpan={5} className="px-4 py-3">
                            <div className="text-xs text-slate-400 whitespace-pre-wrap bg-white/[0.03] rounded-lg p-3 border border-white/[0.06]">
                              {entry.details || "No additional details"}
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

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
