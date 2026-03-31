"use client";

import { useEffect, useState } from "react";
import Card from "@/components/ui/Card";
import MetricTile from "@/components/ui/MetricTile";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import { getAdminOverview, type AdminOverview } from "@/lib/api/admin-client";

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`;
}

const PRIORITY_STYLES: Record<string, string> = {
  urgent: "bg-red-500/15 text-red-400 border-red-500/20",
  high: "bg-amber-500/15 text-amber-400 border-amber-500/20",
  normal: "bg-blue-500/15 text-blue-400 border-blue-500/20",
  low: "bg-slate-500/15 text-slate-400 border-slate-500/20",
};

const HEALTH_DOT: Record<string, string> = {
  healthy: "bg-green-500",
  degraded: "bg-amber-500",
  down: "bg-red-500",
};

function Sparkline({ data }: { data: { month: string; mrr: number }[] }) {
  if (!data.length) return null;
  const max = Math.max(...data.map((d) => d.mrr));
  const min = Math.min(...data.map((d) => d.mrr));
  const range = max - min || 1;
  const w = 280;
  const h = 60;
  const points = data
    .map((d, i) => {
      const x = (i / (data.length - 1)) * w;
      const y = h - ((d.mrr - min) / range) * (h - 8) - 4;
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="w-full h-16" aria-label="Revenue trend sparkline">
      <polyline
        fill="none"
        stroke="#ef4444"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export default function AdminOverviewPage() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [available, setAvailable] = useState(true);
  const [reason, setReason] = useState<string>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getAdminOverview().then((res) => {
      setAvailable(res.available);
      setReason(res.reason);
      setOverview(res.data);
      setLoading(false);
    });
  }, []);

  if (!available) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <ServiceUnavailable
          service="Admin API"
          endpoint="/api/admin/overview"
          description={reason}
        />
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
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Admin Overview</h1>
          <p className="text-sm text-slate-400 mt-0.5">Platform health and key metrics</p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/admin/tenants"
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors"
          >
            Create Tenant
          </a>
          <a
            href="/admin/audit"
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] text-slate-300 border border-white/[0.08] hover:bg-white/[0.08] transition-colors"
          >
            View Audit
          </a>
        </div>
      </div>

      {/* Hero metric tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile
          title="Active Tenants"
          value={overview ? String(overview.activeTenants) : "--"}
          status="healthy"
        />
        <MetricTile
          title="MRR"
          value={overview ? formatCurrency(overview.mrr) : "--"}
          status="healthy"
        />
        <MetricTile
          title="Churn Rate"
          value={overview ? formatPercent(overview.churnRate) : "--"}
          status={overview && overview.churnRate > 5 ? "critical" : "healthy"}
        />
        <MetricTile
          title="At-Risk Accounts"
          value={overview ? String(overview.atRiskAccounts) : "--"}
          status={overview && overview.atRiskAccounts > 3 ? "warning" : "healthy"}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revenue trend */}
        <Card>
          <h2 className="text-sm font-semibold text-white mb-4">Revenue Trend (12 months)</h2>
          {overview && overview.revenueTrend.length > 0 ? (
            <Sparkline data={overview.revenueTrend} />
          ) : (
            <p className="text-sm text-slate-500">No revenue data available</p>
          )}
        </Card>

        {/* System health */}
        <Card>
          <h2 className="text-sm font-semibold text-white mb-4">System Health</h2>
          {overview && overview.systemHealth.length > 0 ? (
            <div className="space-y-2">
              {overview.systemHealth.map((svc) => (
                <div key={svc.name} className="flex items-center justify-between py-1.5">
                  <span className="text-sm text-slate-300">{svc.name}</span>
                  <span className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${HEALTH_DOT[svc.status]}`}
                      aria-hidden="true"
                    />
                    <span className="text-xs text-slate-400 capitalize">{svc.status}</span>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No health data available</p>
          )}
        </Card>
      </div>

      {/* Recent support tickets */}
      <Card>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-white">Recent Support Tickets</h2>
          <a
            href="/admin/support"
            className="text-xs text-red-400 hover:text-red-300 transition-colors"
          >
            View all
          </a>
        </div>
        {overview && overview.recentTickets.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.06]">
                  <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Subject</th>
                  <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Tenant</th>
                  <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Priority</th>
                  <th scope="col" className="text-left py-2 text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody>
                {overview.recentTickets.slice(0, 5).map((ticket) => (
                  <tr key={ticket.id} className="border-b border-white/[0.04]">
                    <td className="py-2.5 pr-4 text-slate-300">{ticket.subject}</td>
                    <td className="py-2.5 pr-4 text-slate-400">{ticket.tenantName}</td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${PRIORITY_STYLES[ticket.priority] ?? PRIORITY_STYLES.normal}`}
                      >
                        {ticket.priority}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-400 capitalize">{ticket.status.replace("_", " ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-slate-500">No support tickets</p>
        )}
      </Card>
    </div>
  );
}
