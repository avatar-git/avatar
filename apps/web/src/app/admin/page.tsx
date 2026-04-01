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
  urgent: "bg-red-50 text-red-600 border-red-200",
  high: "bg-amber-50 text-amber-600 border-amber-200",
  normal: "bg-blue-50 text-blue-600 border-blue-200",
  low: "bg-gray-100 text-[#6E6E73] border-gray-200",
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
        stroke="#FFFFFF"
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
          <h1 className="text-xl font-bold text-[#1D1D1F]">Admin Overview</h1>
          <p className="text-sm text-[#6E6E73] mt-0.5">Platform health and key metrics</p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/admin/tenants"
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 transition-colors"
          >
            Create Tenant
          </a>
          <a
            href="/admin/audit"
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white text-[#6E6E73] border border-black/[0.08] hover:bg-[#F5F5F7] transition-colors"
          >
            View Audit
          </a>
        </div>
      </div>

      {/* Hero metric tiles — alternate WHITE, CHARCOAL, DIAMOND, WHITE */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile
          title="Active Tenants"
          value={overview ? String(overview.activeTenants) : "--"}
          status="healthy"
          variant="white"
        />
        <MetricTile
          title="MRR"
          value={overview ? formatCurrency(overview.mrr) : "--"}
          status="healthy"
          variant="charcoal"
        />
        <MetricTile
          title="Churn Rate"
          value={overview ? formatPercent(overview.churnRate) : "--"}
          status={overview && overview.churnRate > 5 ? "critical" : "healthy"}
          variant="diamond"
        />
        <MetricTile
          title="At-Risk Accounts"
          value={overview ? String(overview.atRiskAccounts) : "--"}
          status={overview && overview.atRiskAccounts > 3 ? "warning" : "healthy"}
          variant="white"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revenue trend — CHARCOAL card */}
        <Card variant="charcoal">
          <h2 className="text-sm font-semibold text-white mb-4">Revenue Trend (12 months)</h2>
          {overview && overview.revenueTrend.length > 0 ? (
            <Sparkline data={overview.revenueTrend} />
          ) : (
            <p className="text-sm text-white/50">No revenue data available</p>
          )}
        </Card>

        {/* System health — WHITE card */}
        <Card variant="white">
          <h2 className="text-sm font-semibold text-[#1D1D1F] mb-4">System Health</h2>
          {overview && overview.systemHealth.length > 0 ? (
            <div className="space-y-2">
              {overview.systemHealth.map((svc) => (
                <div key={svc.name} className="flex items-center justify-between py-1.5">
                  <span className="text-sm text-[#1D1D1F]">{svc.name}</span>
                  <span className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${HEALTH_DOT[svc.status]}`}
                      aria-hidden="true"
                    />
                    <span className="text-xs text-[#6E6E73] capitalize">{svc.status}</span>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[#6E6E73]">No health data available</p>
          )}
        </Card>
      </div>

      {/* Recent support tickets — DIAMOND GLASS card */}
      <Card variant="diamond">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[#1D1D1F]">Recent Support Tickets</h2>
          <a
            href="/admin/support"
            className="text-xs text-red-600 hover:text-red-500 transition-colors"
          >
            View all
          </a>
        </div>
        {overview && overview.recentTickets.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-black/[0.08]">
                  <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-[#6E6E73] uppercase tracking-wider">Subject</th>
                  <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-[#6E6E73] uppercase tracking-wider">Tenant</th>
                  <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-[#6E6E73] uppercase tracking-wider">Priority</th>
                  <th scope="col" className="text-left py-2 text-xs font-medium text-[#6E6E73] uppercase tracking-wider">Status</th>
                </tr>
              </thead>
              <tbody>
                {overview.recentTickets.slice(0, 5).map((ticket) => (
                  <tr key={ticket.id} className="border-b border-black/[0.04]">
                    <td className="py-2.5 pr-4 text-[#1D1D1F]">{ticket.subject}</td>
                    <td className="py-2.5 pr-4 text-[#6E6E73]">{ticket.tenantName}</td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${PRIORITY_STYLES[ticket.priority] ?? PRIORITY_STYLES.normal}`}
                      >
                        {ticket.priority}
                      </span>
                    </td>
                    <td className="py-2.5 text-[#6E6E73] capitalize">{ticket.status.replace("_", " ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-[#6E6E73]">No support tickets</p>
        )}
      </Card>
    </div>
  );
}
