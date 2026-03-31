"use client";

import { useEffect, useState } from "react";
import { getBilling, type BillingInfo } from "@/lib/api/developer-client";
import Card from "@/components/ui/Card";
import MetricTile from "@/components/ui/MetricTile";
import StatusBadge from "@/components/ui/StatusBadge";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";

export default function BillingPage() {
  const [billing, setBilling] = useState<BillingInfo | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getBilling().then((res) => {
      if (res.available && res.data) {
        setBilling(res.data);
      } else {
        setUnavailable(res.reason ?? "Unknown error");
      }
      setLoading(false);
    });
  }, []);

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-white">Billing &amp; Plan</h1>
        <p className="text-slate-400 text-sm mt-1">Manage your subscription, usage quota, and invoices.</p>
      </div>

      {loading && <SkeletonLoader variant="card" count={3} />}

      {!loading && unavailable && (
        <ServiceUnavailable
          service="Billing API"
          endpoint="/api/developer/billing"
          description={unavailable}
        />
      )}

      {!loading && billing && (
        <>
          {/* Current plan */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs text-slate-400 uppercase tracking-wider">Current Plan</p>
                  <p className="text-2xl font-bold text-white mt-1">{billing.planDisplayName}</p>
                  <p className="text-sm text-slate-400 mt-2">
                    Period ends {new Date(billing.periodEnd).toLocaleDateString()}
                  </p>
                </div>
                <button
                  type="button"
                  className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-accent-primary hover:bg-accent-primary/80 transition-colors focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
                >
                  Upgrade Plan
                </button>
              </div>
            </Card>
            <MetricTile
              title="Plan ID"
              value={billing.plan}
              status="healthy"
            />
          </div>

          {/* Usage quota */}
          <section>
            <h2 className="text-lg font-semibold text-white mb-4">Usage This Period</h2>
            <Card>
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm text-slate-400">
                  {billing.usageThisPeriod.toLocaleString()} / {billing.quota.toLocaleString()} avatars
                </span>
                <span className="text-sm text-white font-medium">
                  {billing.quota > 0
                    ? `${((billing.usageThisPeriod / billing.quota) * 100).toFixed(1)}%`
                    : "0%"}
                </span>
              </div>
              <div className="h-3 bg-white/[0.06] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    billing.quota > 0 && billing.usageThisPeriod / billing.quota > 0.9
                      ? "bg-red-500"
                      : billing.quota > 0 && billing.usageThisPeriod / billing.quota > 0.7
                      ? "bg-amber-500"
                      : "bg-green-500"
                  }`}
                  style={{
                    width: `${billing.quota > 0 ? Math.min((billing.usageThisPeriod / billing.quota) * 100, 100) : 0}%`,
                  }}
                  role="progressbar"
                  aria-valuenow={billing.usageThisPeriod}
                  aria-valuemin={0}
                  aria-valuemax={billing.quota}
                />
              </div>
              {billing.quota > 0 && billing.usageThisPeriod / billing.quota > 0.9 && (
                <p className="text-xs text-amber-400 mt-2">
                  You are approaching your usage limit. Consider upgrading your plan.
                </p>
              )}
            </Card>
          </section>

          {/* Invoice history */}
          <section>
            <h2 className="text-lg font-semibold text-white mb-4">Invoice History</h2>
            {billing.invoices.length === 0 ? (
              <Card>
                <p className="text-slate-400 text-sm text-center py-4">No invoices yet.</p>
              </Card>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-white/[0.06]">
                      <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Date</th>
                      <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Amount</th>
                      <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Status</th>
                      <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Invoice ID</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {billing.invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-3 px-4 text-sm text-slate-300">
                          {new Date(inv.date).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-sm text-white font-medium">
                          {new Intl.NumberFormat("en-US", {
                            style: "currency",
                            currency: inv.currency,
                          }).format(inv.amount)}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge
                            status={inv.status === "paid" ? "active" : inv.status === "pending" ? "pending" : "error"}
                            label={inv.status}
                            size="sm"
                          />
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500 font-mono">{inv.id}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
