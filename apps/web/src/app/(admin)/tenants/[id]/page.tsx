"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Card from "@/components/ui/Card";
import MetricTile from "@/components/ui/MetricTile";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import { getTenant, suspendTenant, unsuspendTenant } from "@/lib/api/admin-client";
import type { TenantDetail } from "@/lib/api/contracts";

const STATUS_BADGE: Record<string, string> = {
  active: "bg-green-500/15 text-green-400 border-green-500/20",
  trial: "bg-blue-500/15 text-blue-400 border-blue-500/20",
  suspended: "bg-amber-500/15 text-amber-400 border-amber-500/20",
  churned: "bg-slate-500/15 text-slate-400 border-slate-500/20",
};

const PLAN_BADGE: Record<string, string> = {
  free: "bg-slate-500/15 text-slate-400 border-slate-500/20",
  pro: "bg-indigo-500/15 text-indigo-400 border-indigo-500/20",
  enterprise: "bg-amber-500/15 text-amber-400 border-amber-500/20",
};

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 }).format(value);
}

type Tab = "overview" | "usage" | "billing" | "support" | "team" | "settings";

export default function TenantDetailPage() {
  const params = useParams();
  const id = params?.id as string;
  const [tenant, setTenant] = useState<TenantDetail | null>(null);
  const [available, setAvailable] = useState(true);
  const [reason, setReason] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (!id) return;
    getTenant(id).then((res) => {
      setAvailable(res.available);
      setReason(res.reason);
      setTenant(res.data);
      setLoading(false);
    });
  }, [id]);

  const handleSuspendToggle = async () => {
    if (!tenant) return;
    setActionLoading(true);
    if (tenant.status === "suspended") {
      await unsuspendTenant(tenant.id);
    } else {
      await suspendTenant(tenant.id);
    }
    const res = await getTenant(id);
    if (res.data) setTenant(res.data);
    setActionLoading(false);
  };

  if (!available) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <ServiceUnavailable service="Admin API" endpoint={`/api/admin/tenants/${id}`} description={reason} />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonLoader variant="card" count={1} />
        <div className="grid grid-cols-4 gap-4">
          <SkeletonLoader variant="metric" count={4} />
        </div>
      </div>
    );
  }

  if (!tenant) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <Card>
          <p className="text-slate-400 text-sm">Tenant not found.</p>
        </Card>
      </div>
    );
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: "overview", label: "Overview" },
    { key: "usage", label: "Usage" },
    { key: "billing", label: "Billing" },
    { key: "support", label: "Support" },
    { key: "team", label: "Team" },
    { key: "settings", label: "Settings" },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <a href="/admin/tenants" className="text-slate-500 hover:text-slate-300 transition-colors text-sm">
              &larr; Tenants
            </a>
          </div>
          <h1 className="text-xl font-bold text-white">{tenant.name}</h1>
          <div className="flex items-center gap-2 mt-2">
            <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${PLAN_BADGE[tenant.plan] ?? PLAN_BADGE.free}`}>
              {tenant.plan}
            </span>
            <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${STATUS_BADGE[tenant.status]}`}>
              {tenant.status}
            </span>
            <span className="text-sm text-slate-400 ml-2">{formatCurrency(tenant.mrr)}/mo</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleSuspendToggle}
            disabled={actionLoading}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors disabled:opacity-50"
          >
            {actionLoading ? "..." : tenant.status === "suspended" ? "Unsuspend" : "Suspend"}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-white/[0.06]">
        <nav className="flex gap-0" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              role="tab"
              aria-selected={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.key
                  ? "border-red-500 text-red-400"
                  : "border-transparent text-slate-400 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab content */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricTile title="MRR" value={formatCurrency(tenant.mrr)} status="healthy" />
            <MetricTile title="Avatars" value={String(tenant.avatarCount)} />
            <MetricTile title="Team Size" value={String(tenant.teamSize)} />
            <MetricTile title="API Keys" value={String(tenant.apiKeys.length)} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <h3 className="text-sm font-semibold text-white mb-3">Feature Access</h3>
              {Object.keys(tenant.featureAccess).length > 0 ? (
                <div className="space-y-2">
                  {Object.entries(tenant.featureAccess).map(([feature, enabled]) => (
                    <div key={feature} className="flex items-center justify-between py-1">
                      <span className="text-sm text-slate-300">{feature}</span>
                      <span className={`text-xs font-medium ${enabled ? "text-green-400" : "text-slate-500"}`}>
                        {enabled ? "Enabled" : "Disabled"}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No feature flags configured</p>
              )}
            </Card>

            <Card>
              <h3 className="text-sm font-semibold text-white mb-3">Projects</h3>
              {tenant.projects.length > 0 ? (
                <div className="space-y-2">
                  {tenant.projects.map((p) => (
                    <div key={p.id} className="flex items-center justify-between py-1">
                      <span className="text-sm text-slate-300">{p.name}</span>
                      <span className="text-xs text-slate-400">{p.avatarCount} avatars</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No projects</p>
              )}
            </Card>
          </div>
        </div>
      )}

      {activeTab === "usage" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricTile title="Avatars Created" value={String(tenant.usage.avatarsCreated)} subtitle={tenant.usage.period} />
            <MetricTile title="API Calls" value={String(tenant.usage.apiCalls)} subtitle={tenant.usage.period} />
            <MetricTile title="Avg Latency" value={`${tenant.usage.avgLatencyMs}ms`} status={tenant.usage.avgLatencyMs > 3000 ? "warning" : "healthy"} />
            <MetricTile title="Success Rate" value={`${tenant.usage.successRate}%`} status={tenant.usage.successRate < 95 ? "critical" : "healthy"} />
          </div>
          {Object.keys(tenant.usage.byMode).length > 0 && (
            <Card>
              <h3 className="text-sm font-semibold text-white mb-3">Usage by Mode</h3>
              <div className="space-y-2">
                {Object.entries(tenant.usage.byMode).map(([mode, count]) => (
                  <div key={mode} className="flex items-center justify-between py-1">
                    <span className="text-sm text-slate-300 capitalize">{mode.replace(/_/g, " ")}</span>
                    <span className="text-sm text-slate-400 font-mono">{count}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {activeTab === "billing" && (
        <div className="space-y-4">
          <Card>
            <h3 className="text-sm font-semibold text-white mb-3">Current Plan</h3>
            <p className="text-slate-300 capitalize">{tenant.plan}</p>
            <p className="text-sm text-slate-400 mt-1">{formatCurrency(tenant.mrr)}/month</p>
          </Card>
          <Card>
            <h3 className="text-sm font-semibold text-white mb-3">Invoice History</h3>
            {tenant.billingHistory.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/[0.06]">
                      <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Date</th>
                      <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Amount</th>
                      <th scope="col" className="text-left py-2 text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tenant.billingHistory.map((inv) => (
                      <tr key={inv.id} className="border-t border-white/[0.04]">
                        <td className="py-2 pr-4 text-slate-300">{inv.date}</td>
                        <td className="py-2 pr-4 text-slate-300 font-mono">{formatCurrency(inv.amount)}</td>
                        <td className="py-2">
                          <span className={`text-xs font-medium capitalize ${inv.status === "paid" ? "text-green-400" : inv.status === "pending" ? "text-amber-400" : "text-red-400"}`}>
                            {inv.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-slate-500">No invoices</p>
            )}
          </Card>
        </div>
      )}

      {activeTab === "support" && (
        <Card>
          <h3 className="text-sm font-semibold text-white mb-3">Support Tickets</h3>
          {tenant.supportTickets.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Subject</th>
                    <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Priority</th>
                    <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
                    <th scope="col" className="text-left py-2 text-xs font-medium text-slate-500 uppercase tracking-wider">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {tenant.supportTickets.map((t) => (
                    <tr key={t.id} className="border-t border-white/[0.04]">
                      <td className="py-2 pr-4 text-slate-300">{t.subject}</td>
                      <td className="py-2 pr-4 text-slate-400 capitalize">{t.priority}</td>
                      <td className="py-2 pr-4 text-slate-400 capitalize">{t.status.replace("_", " ")}</td>
                      <td className="py-2 text-slate-500 text-xs">{t.createdAt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No support tickets</p>
          )}
        </Card>
      )}

      {activeTab === "team" && (
        <Card>
          <h3 className="text-sm font-semibold text-white mb-3">Team Members ({tenant.teamSize})</h3>
          <p className="text-sm text-slate-500">Team member details require the Users API.</p>
        </Card>
      )}

      {activeTab === "settings" && (
        <Card>
          <h3 className="text-sm font-semibold text-white mb-3">Tenant Settings</h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between py-2 border-b border-white/[0.04]">
              <span className="text-sm text-slate-300">Tenant ID</span>
              <code className="text-xs bg-white/[0.06] px-2 py-1 rounded text-slate-400">{tenant.id}</code>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-white/[0.04]">
              <span className="text-sm text-slate-300">Plan</span>
              <span className="text-sm text-slate-400 capitalize">{tenant.plan}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-white/[0.04]">
              <span className="text-sm text-slate-300">Status</span>
              <span className="text-sm text-slate-400 capitalize">{tenant.status}</span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-sm text-slate-300">Risk Level</span>
              <span className="text-sm text-slate-400 capitalize">{tenant.riskLevel}</span>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
