"use client";

import { useEffect, useState, useCallback } from "react";
import { listLogs, type ApiLogEntry, type LogsQuery } from "@/lib/api/developer-client";
import Card from "@/components/ui/Card";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";

const STATUS_FILTERS: { label: string; value: LogsQuery["status"] }[] = [
  { label: "All", value: "all" },
  { label: "2xx", value: "2xx" },
  { label: "4xx", value: "4xx" },
  { label: "5xx", value: "5xx" },
];

function statusColor(code: number): string {
  if (code >= 200 && code < 300) return "bg-green-500/20 text-green-400";
  if (code >= 400 && code < 500) return "bg-amber-500/20 text-amber-400";
  if (code >= 500) return "bg-red-500/20 text-red-400";
  return "bg-slate-500/20 text-slate-400";
}

function methodColor(method: string): string {
  switch (method.toUpperCase()) {
    case "GET": return "text-cyan-400";
    case "POST": return "text-green-400";
    case "PUT": case "PATCH": return "text-amber-400";
    case "DELETE": return "text-red-400";
    default: return "text-slate-400";
  }
}

export default function LogsPage() {
  const [entries, setEntries] = useState<ApiLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<LogsQuery["status"]>("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ApiLogEntry | null>(null);
  const pageSize = 25;

  const load = useCallback(() => {
    setLoading(true);
    listLogs({ page, pageSize, status: statusFilter }).then((res) => {
      if (res.available && res.data) {
        setEntries(res.data.items);
        setTotal(res.data.total);
        setUnavailable(null);
      } else {
        setUnavailable(res.reason ?? "Unknown error");
      }
      setLoading(false);
    });
  }, [page, statusFilter]);

  useEffect(() => { load(); }, [load]);

  const totalPages = Math.ceil(total / pageSize) || 1;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">API Request Logs</h1>
        <p className="text-slate-400 text-sm mt-1">Inspect individual API requests with status and latency.</p>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1 bg-white/[0.04] rounded-lg p-1">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => { setStatusFilter(f.value); setPage(1); }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-accent-primary/40 ${
                statusFilter === f.value
                  ? "bg-accent-primary text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500">{total} total requests</span>
      </div>

      {loading && <SkeletonLoader variant="table-row" count={8} />}

      {!loading && unavailable && (
        <ServiceUnavailable
          service="Logs API"
          endpoint="/api/developer/logs"
          description={unavailable}
        />
      )}

      {!loading && !unavailable && entries.length === 0 && (
        <Card>
          <p className="text-slate-400 text-sm text-center py-8">No log entries found for the selected filter.</p>
        </Card>
      )}

      {!loading && entries.length > 0 && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-white/[0.06]">
                  <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Timestamp</th>
                  <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Method</th>
                  <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Path</th>
                  <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Status</th>
                  <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {entries.map((entry) => (
                  <tr
                    key={entry.id}
                    onClick={() => setSelected(selected?.id === entry.id ? null : entry)}
                    className="hover:bg-white/[0.02] transition-colors cursor-pointer"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelected(selected?.id === entry.id ? null : entry);
                      }
                    }}
                    role="button"
                    aria-expanded={selected?.id === entry.id}
                  >
                    <td className="py-3 px-4 text-xs text-slate-400 font-mono">
                      {new Date(entry.timestamp).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`text-xs font-mono font-bold ${methodColor(entry.method)}`}>
                        {entry.method}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-300 font-mono truncate max-w-xs">{entry.path}</td>
                    <td className="py-3 px-4">
                      <span className={`text-xs font-mono font-medium px-2 py-0.5 rounded ${statusColor(entry.statusCode)}`}>
                        {entry.statusCode}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-400">{entry.latencyMs}ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page <= 1}
              className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] transition-colors disabled:opacity-30 focus:outline-none"
            >
              Previous
            </button>
            <span className="text-xs text-slate-500">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage(Math.min(totalPages, page + 1))}
              disabled={page >= totalPages}
              className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] transition-colors disabled:opacity-30 focus:outline-none"
            >
              Next
            </button>
          </div>
        </>
      )}

      {/* Detail drawer */}
      {selected && (
        <div className="fixed inset-y-0 right-0 w-full max-w-md bg-[#0a0e1a] border-l border-white/[0.06] shadow-2xl z-50 overflow-y-auto">
          <div className="p-6 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">Request Detail</h2>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.04] transition-colors focus:outline-none"
                aria-label="Close detail"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <p className="text-xs text-slate-500 mb-1">Method &amp; Path</p>
                <p className="text-sm text-white font-mono">
                  <span className={methodColor(selected.method)}>{selected.method}</span>{" "}
                  {selected.path}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-500 mb-1">Status</p>
                  <span className={`text-sm font-mono font-medium px-2 py-0.5 rounded ${statusColor(selected.statusCode)}`}>
                    {selected.statusCode}
                  </span>
                </div>
                <div>
                  <p className="text-xs text-slate-500 mb-1">Latency</p>
                  <p className="text-sm text-white">{selected.latencyMs}ms</p>
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">Timestamp</p>
                <p className="text-sm text-slate-300 font-mono">{new Date(selected.timestamp).toISOString()}</p>
              </div>
              {selected.projectId && (
                <div>
                  <p className="text-xs text-slate-500 mb-1">Project</p>
                  <p className="text-sm text-slate-300">{selected.projectId}</p>
                </div>
              )}
              {selected.requestBody && (
                <div>
                  <p className="text-xs text-slate-500 mb-1">Request Body</p>
                  <pre className="text-xs text-slate-400 bg-black/40 rounded-lg p-3 overflow-x-auto font-mono">
                    {selected.requestBody}
                  </pre>
                </div>
              )}
              {selected.responseBody && (
                <div>
                  <p className="text-xs text-slate-500 mb-1">Response Body</p>
                  <pre className="text-xs text-slate-400 bg-black/40 rounded-lg p-3 overflow-x-auto font-mono">
                    {selected.responseBody}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
