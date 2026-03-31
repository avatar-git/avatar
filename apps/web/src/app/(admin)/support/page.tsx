"use client";

import { useEffect, useState, useCallback } from "react";
import Card from "@/components/ui/Card";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import EmptyState from "@/components/ui/EmptyState";
import { listSupportTickets, updateTicketStatus } from "@/lib/api/admin-client";
import type { SupportTicket, PaginatedResult } from "@/lib/api/contracts";

const PRIORITY_STYLES: Record<string, string> = {
  urgent: "bg-red-500/15 text-red-400 border-red-500/20",
  high: "bg-amber-500/15 text-amber-400 border-amber-500/20",
  normal: "bg-blue-500/15 text-blue-400 border-blue-500/20",
  low: "bg-slate-500/15 text-slate-400 border-slate-500/20",
};

const STATUS_STYLES: Record<string, string> = {
  open: "bg-blue-500/15 text-blue-400 border-blue-500/20",
  in_progress: "bg-amber-500/15 text-amber-400 border-amber-500/20",
  resolved: "bg-green-500/15 text-green-400 border-green-500/20",
  closed: "bg-slate-500/15 text-slate-400 border-slate-500/20",
};

const STATUSES: SupportTicket["status"][] = ["open", "in_progress", "resolved", "closed"];

type TicketWithTenant = SupportTicket & { tenantName: string };

export default function SupportPage() {
  const [result, setResult] = useState<PaginatedResult<TicketWithTenant> | null>(null);
  const [available, setAvailable] = useState(true);
  const [reason, setReason] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [page, setPage] = useState(1);

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    const res = await listSupportTickets(statusFilter || undefined, page);
    setAvailable(res.available);
    setReason(res.reason);
    setResult(res.data);
    setLoading(false);
  }, [statusFilter, page]);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  const handleStatusChange = async (ticketId: string, newStatus: SupportTicket["status"]) => {
    await updateTicketStatus(ticketId, newStatus);
    fetchTickets();
  };

  if (!available) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <ServiceUnavailable service="Admin API" endpoint="/api/admin/support" description={reason} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Support Queue</h1>
        <p className="text-sm text-slate-400 mt-0.5">
          {result ? `${result.total} total tickets` : "Loading..."}
        </p>
      </div>

      {/* Status filter */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => { setStatusFilter(""); setPage(1); }}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
            !statusFilter ? "bg-red-500/10 text-red-400 border-red-500/20" : "bg-white/[0.04] text-slate-400 border-white/[0.08] hover:bg-white/[0.08]"
          }`}
        >
          All
        </button>
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => { setStatusFilter(s); setPage(1); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors capitalize ${
              statusFilter === s ? "bg-red-500/10 text-red-400 border-red-500/20" : "bg-white/[0.04] text-slate-400 border-white/[0.08] hover:bg-white/[0.08]"
            }`}
          >
            {s.replace("_", " ")}
          </button>
        ))}
      </div>

      {loading ? (
        <SkeletonLoader variant="table-row" count={6} />
      ) : !result || result.items.length === 0 ? (
        <EmptyState title="No tickets" description={statusFilter ? `No ${statusFilter.replace("_", " ")} tickets found.` : "No support tickets have been submitted."} />
      ) : (
        <>
          <Card padding="sm">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">ID</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Subject</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Tenant</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Priority</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Created</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {result.items.map((ticket) => (
                    <tr key={ticket.id} className="border-t border-white/[0.04] hover:bg-white/[0.02]">
                      <td className="px-4 py-3 text-slate-400 font-mono text-xs">{ticket.id.slice(0, 8)}</td>
                      <td className="px-4 py-3 text-white">{ticket.subject}</td>
                      <td className="px-4 py-3 text-slate-400">{ticket.tenantName}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${PRIORITY_STYLES[ticket.priority]}`}>
                          {ticket.priority}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border capitalize ${STATUS_STYLES[ticket.status]}`}>
                          {ticket.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500 text-xs">{ticket.createdAt}</td>
                      <td className="px-4 py-3">
                        <select
                          value={ticket.status}
                          onChange={(e) => handleStatusChange(ticket.id, e.target.value as SupportTicket["status"])}
                          className="bg-white/[0.04] border border-white/[0.08] rounded text-xs text-slate-300 px-2 py-1 focus:outline-none focus:ring-1 focus:ring-red-500/40"
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>{s.replace("_", " ")}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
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
