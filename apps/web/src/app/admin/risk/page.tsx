"use client";

import { useEffect, useState } from "react";
import Card from "@/components/ui/Card";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import EmptyState from "@/components/ui/EmptyState";
import { listRiskAccounts, type RiskAccount } from "@/lib/api/admin-client";
import type { PaginatedResult } from "@/lib/api/contracts";

const RISK_STYLES: Record<string, string> = {
  low: "bg-green-500/15 text-green-400 border-green-500/20",
  medium: "bg-amber-500/15 text-amber-400 border-amber-500/20",
  high: "bg-red-500/15 text-red-400 border-red-500/20",
  critical: "bg-red-600/20 text-red-300 border-red-600/30",
};

export default function RiskPage() {
  const [result, setResult] = useState<PaginatedResult<RiskAccount> | null>(null);
  const [available, setAvailable] = useState(true);
  const [reason, setReason] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);

  useEffect(() => {
    listRiskAccounts(page).then((res) => {
      setAvailable(res.available);
      setReason(res.reason);
      setResult(res.data);
      setLoading(false);
    });
  }, [page]);

  if (!available) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <ServiceUnavailable service="Admin API" endpoint="/api/admin/risk" description={reason} />
      </div>
    );
  }

  if (loading) return <SkeletonLoader variant="table-row" count={6} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Risk &amp; Fraud</h1>
        <p className="text-sm text-slate-400 mt-0.5">Flagged accounts and abuse patterns</p>
      </div>

      {!result || result.items.length === 0 ? (
        <EmptyState title="No flagged accounts" description="No accounts are currently flagged for risk." />
      ) : (
        <>
          <Card padding="sm">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Tenant</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Risk Score</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Level</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Flags</th>
                    <th scope="col" className="text-center px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Excess API</th>
                    <th scope="col" className="text-center px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Suspicious</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Last Reviewed</th>
                  </tr>
                </thead>
                <tbody>
                  {result.items.map((acct) => (
                    <tr key={acct.tenantId} className="border-t border-white/[0.04] hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <a href={`/admin/tenants/${acct.tenantId}`} className="text-white font-medium hover:text-red-400 transition-colors">
                          {acct.tenantName}
                        </a>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${acct.riskScore > 70 ? "bg-red-500" : acct.riskScore > 40 ? "bg-amber-500" : "bg-green-500"}`}
                              style={{ width: `${Math.min(acct.riskScore, 100)}%` }}
                            />
                          </div>
                          <span className="text-xs text-slate-400 font-mono">{acct.riskScore}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${RISK_STYLES[acct.riskLevel]}`}>
                          {acct.riskLevel}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {acct.flags.map((f) => (
                            <span key={f} className="px-1.5 py-0.5 rounded text-[10px] bg-white/[0.06] text-slate-400">{f}</span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {acct.excessiveApiCalls ? (
                          <span className="text-red-400 text-xs font-medium">Yes</span>
                        ) : (
                          <span className="text-slate-500 text-xs">No</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {acct.suspiciousContent ? (
                          <span className="text-red-400 text-xs font-medium">Yes</span>
                        ) : (
                          <span className="text-slate-500 text-xs">No</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-500 text-xs">
                        {acct.lastReviewedAt ?? "Never"}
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
