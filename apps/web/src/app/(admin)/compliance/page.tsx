"use client";

import { useEffect, useState } from "react";
import Card from "@/components/ui/Card";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import EmptyState from "@/components/ui/EmptyState";
import {
  listComplianceRequests,
  processComplianceRequest,
  type ComplianceRequest,
} from "@/lib/api/admin-client";
import type { PaginatedResult } from "@/lib/api/contracts";

const TYPE_LABEL: Record<string, string> = {
  data_export: "Data Export",
  data_deletion: "Data Deletion",
  report: "Compliance Report",
};

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-blue-500/15 text-blue-400 border-blue-500/20",
  processing: "bg-amber-500/15 text-amber-400 border-amber-500/20",
  completed: "bg-green-500/15 text-green-400 border-green-500/20",
  failed: "bg-red-500/15 text-red-400 border-red-500/20",
};

export default function CompliancePage() {
  const [result, setResult] = useState<PaginatedResult<ComplianceRequest> | null>(null);
  const [available, setAvailable] = useState(true);
  const [reason, setReason] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [processing, setProcessing] = useState<string | null>(null);

  useEffect(() => {
    listComplianceRequests(page).then((res) => {
      setAvailable(res.available);
      setReason(res.reason);
      setResult(res.data);
      setLoading(false);
    });
  }, [page]);

  const handleProcess = async (id: string) => {
    setProcessing(id);
    await processComplianceRequest(id);
    // Optimistic update
    setResult((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((r) =>
          r.id === id ? { ...r, status: "processing" as const } : r,
        ),
      };
    });
    setProcessing(null);
  };

  if (!available) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <ServiceUnavailable service="Admin API" endpoint="/api/admin/compliance" description={reason} />
      </div>
    );
  }

  if (loading) return <SkeletonLoader variant="table-row" count={6} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Compliance Tools</h1>
        <p className="text-sm text-slate-400 mt-0.5">GDPR data requests and compliance audit trail</p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Pending Requests</p>
          <p className="text-2xl font-bold text-white">
            {result ? result.items.filter((r) => r.status === "pending").length : "--"}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Processing</p>
          <p className="text-2xl font-bold text-amber-400">
            {result ? result.items.filter((r) => r.status === "processing").length : "--"}
          </p>
        </Card>
        <Card>
          <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Completed</p>
          <p className="text-2xl font-bold text-green-400">
            {result ? result.items.filter((r) => r.status === "completed").length : "--"}
          </p>
        </Card>
      </div>

      {!result || result.items.length === 0 ? (
        <EmptyState title="No compliance requests" description="No GDPR or compliance requests have been submitted." />
      ) : (
        <>
          <Card padding="sm">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">ID</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Type</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Tenant</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Requested</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Completed</th>
                    <th scope="col" className="text-right px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {result.items.map((req) => (
                    <tr key={req.id} className="border-t border-white/[0.04] hover:bg-white/[0.02]">
                      <td className="px-4 py-3 text-slate-400 font-mono text-xs">{req.id.slice(0, 8)}</td>
                      <td className="px-4 py-3 text-white text-xs">{TYPE_LABEL[req.type] ?? req.type}</td>
                      <td className="px-4 py-3">
                        <a href={`/admin/tenants/${req.tenantId}`} className="text-slate-400 hover:text-red-400 transition-colors text-xs">
                          {req.tenantName}
                        </a>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${STATUS_STYLES[req.status]}`}>
                          {req.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500 text-xs">{req.requestedAt}</td>
                      <td className="px-4 py-3 text-slate-500 text-xs">{req.completedAt ?? "--"}</td>
                      <td className="px-4 py-3 text-right">
                        {req.status === "pending" && (
                          <button
                            onClick={() => handleProcess(req.id)}
                            disabled={processing === req.id}
                            className="px-2 py-1 rounded text-xs font-medium bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors disabled:opacity-50"
                          >
                            {processing === req.id ? "..." : "Process"}
                          </button>
                        )}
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
