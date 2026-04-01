"use client";

import { useEffect, useState } from "react";
import Card from "@/components/ui/Card";
import DataPanel from "@/components/ui/DataPanel";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import {
  getRevenue,
  getRevenueTrend,
  getTopAccounts,
  type RevenueTrend,
  type TopAccount,
} from "@/lib/api/admin-client";
import type { RevenueMetrics } from "@/lib/api/contracts";

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 }).format(value);
}

function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

function TrendChart({ data }: { data: RevenueTrend[] }) {
  if (!data.length) return <p className="text-sm text-slate-500">No trend data available</p>;
  const max = Math.max(...data.map((d) => d.mrr));
  const barMax = max || 1;

  return (
    <div className="space-y-1.5">
      {data.map((d) => (
        <div key={d.month} className="flex items-center gap-3">
          <span className="text-xs text-slate-500 w-16 shrink-0">{d.month}</span>
          <div className="flex-1 bg-white/[0.04] rounded-full h-4 overflow-hidden">
            <div
              className="h-full bg-red-500/40 rounded-full transition-all"
              style={{ width: `${(d.mrr / barMax) * 100}%` }}
            />
          </div>
          <span className="text-xs text-slate-400 font-mono w-16 text-right">{formatCurrency(d.mrr)}</span>
        </div>
      ))}
    </div>
  );
}

export default function RevenuePage() {
  const [metrics, setMetrics] = useState<RevenueMetrics | null>(null);
  const [trend, setTrend] = useState<RevenueTrend[]>([]);
  const [topAccounts, setTopAccounts] = useState<TopAccount[]>([]);
  const [available, setAvailable] = useState(true);
  const [reason, setReason] = useState<string>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([getRevenue(), getRevenueTrend(12), getTopAccounts(10)]).then(
      ([revRes, trendRes, topRes]) => {
        if (!revRes.available) {
          setAvailable(false);
          setReason(revRes.reason);
        } else {
          setMetrics(revRes.data);
          setTrend(trendRes.data ?? []);
          setTopAccounts(topRes.data ?? []);
        }
        setLoading(false);
      },
    );
  }, []);

  if (!available) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <ServiceUnavailable service="Admin API" endpoint="/api/admin/revenue" description={reason} />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-4 gap-4">
          <SkeletonLoader variant="metric" count={4} />
        </div>
        <SkeletonLoader variant="card" count={2} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Revenue</h1>
        <p className="text-sm text-slate-400 mt-0.5">Financial overview and growth metrics</p>
      </div>

      {/* Key metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <DataPanel
          label="MRR"
          value={metrics ? formatCurrency(metrics.mrr) : "--"}
          trend={metrics ? { direction: metrics.growth > 0 ? "up" : metrics.growth < 0 ? "down" : "flat", percentage: Math.abs(metrics.growth) } : undefined}
        />
        <DataPanel
          label="ARR"
          value={metrics ? formatCurrency(metrics.arr) : "--"}
        />
        <DataPanel
          label="Expansion Revenue"
          value={metrics ? formatCurrency(metrics.expansionRevenue) : "--"}
          trend={metrics && metrics.expansionRevenue > 0 ? { direction: "up", percentage: 0 } : undefined}
        />
        <DataPanel
          label="Churn Rate"
          value={metrics ? formatPercent(metrics.churnRate) : "--"}
          trend={metrics ? { direction: metrics.churnRate > 5 ? "up" : "flat", percentage: metrics.churnRate } : undefined}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* MRR trend */}
        <Card>
          <h2 className="text-sm font-semibold text-white mb-4">MRR Trend (12 months)</h2>
          <TrendChart data={trend} />
        </Card>

        {/* Top accounts */}
        <Card>
          <h2 className="text-sm font-semibold text-white mb-4">Top 10 Accounts by MRR</h2>
          {topAccounts.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Name</th>
                    <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Plan</th>
                    <th scope="col" className="text-right py-2 text-xs font-medium text-slate-500 uppercase tracking-wider">MRR</th>
                  </tr>
                </thead>
                <tbody>
                  {topAccounts.map((acct, i) => (
                    <tr key={acct.tenantId} className="border-t border-white/[0.04]">
                      <td className="py-2 pr-4 text-slate-300">
                        <span className="text-xs text-slate-500 mr-2">{i + 1}.</span>
                        {acct.name}
                      </td>
                      <td className="py-2 pr-4 text-slate-400 capitalize">{acct.plan}</td>
                      <td className="py-2 text-right text-slate-300 font-mono text-xs">{formatCurrency(acct.mrr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No account data available</p>
          )}
        </Card>
      </div>

      {/* At-risk */}
      {metrics && metrics.atRiskAccounts > 0 && (
        <Card>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-white">At-Risk Accounts</h2>
          </div>
          <p className="text-sm text-slate-400">
            {metrics.atRiskAccounts} account{metrics.atRiskAccounts !== 1 ? "s" : ""} flagged as at-risk.{" "}
            <a href="/admin/risk" className="text-red-400 hover:text-red-300 transition-colors">
              View risk dashboard
            </a>
          </p>
        </Card>
      )}
    </div>
  );
}
