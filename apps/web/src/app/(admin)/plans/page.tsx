"use client";

import { useEffect, useState } from "react";
import Card from "@/components/ui/Card";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import EmptyState from "@/components/ui/EmptyState";
import { listPlans, type PlanDefinition } from "@/lib/api/admin-client";

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 }).format(value);
}

const PLAN_ACCENT: Record<string, string> = {
  free: "border-t-slate-500",
  pro: "border-t-indigo-500",
  enterprise: "border-t-amber-500",
};

export default function PlansPage() {
  const [plans, setPlans] = useState<PlanDefinition[]>([]);
  const [available, setAvailable] = useState(true);
  const [reason, setReason] = useState<string>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    listPlans().then((res) => {
      setAvailable(res.available);
      setReason(res.reason);
      setPlans(res.data ?? []);
      setLoading(false);
    });
  }, []);

  if (!available) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <ServiceUnavailable service="Admin API" endpoint="/api/admin/plans" description={reason} />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonLoader variant="card" count={3} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Plan Management</h1>
        <p className="text-sm text-slate-400 mt-0.5">Configure pricing tiers and feature limits</p>
      </div>

      {plans.length === 0 ? (
        <EmptyState title="No plans configured" description="No pricing plans have been set up yet." />
      ) : (
        <>
          {/* Plan cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {plans.map((plan) => (
              <Card key={plan.id} className={`border-t-2 ${PLAN_ACCENT[plan.name.toLowerCase()] ?? "border-t-slate-500"}`}>
                <div className="mb-4">
                  <h2 className="text-lg font-bold text-white capitalize">{plan.name}</h2>
                  <p className="text-2xl font-bold text-white mt-1">
                    {plan.price === 0 ? "Free" : `${formatCurrency(plan.price)}/${plan.interval === "yearly" ? "yr" : "mo"}`}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">{plan.activeTenants} active tenants</p>
                </div>

                <div className="space-y-2 mb-4">
                  <h3 className="text-xs font-medium text-slate-500 uppercase tracking-wider">Limits</h3>
                  <div className="space-y-1.5 text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Avatars / month</span>
                      <span className="text-slate-300 font-mono">{plan.limits.avatarsPerMonth === -1 ? "Unlimited" : plan.limits.avatarsPerMonth}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">API calls / month</span>
                      <span className="text-slate-300 font-mono">{plan.limits.apiCallsPerMonth === -1 ? "Unlimited" : plan.limits.apiCallsPerMonth.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Storage</span>
                      <span className="text-slate-300 font-mono">{plan.limits.storageGb} GB</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Team members</span>
                      <span className="text-slate-300 font-mono">{plan.limits.teamMembers === -1 ? "Unlimited" : plan.limits.teamMembers}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-medium text-slate-500 uppercase tracking-wider">Features</h3>
                  <ul className="space-y-1">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-center gap-2 text-sm text-slate-300">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-green-400 shrink-0" aria-hidden="true">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              </Card>
            ))}
          </div>

          {/* Comparison table */}
          <Card>
            <h2 className="text-sm font-semibold text-white mb-4">Plan Comparison</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Feature</th>
                    {plans.map((p) => (
                      <th key={p.id} scope="col" className="text-center py-2 px-4 text-xs font-medium text-slate-500 uppercase tracking-wider capitalize">{p.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-white/[0.04]">
                    <td className="py-2 pr-4 text-slate-400">Price</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-2 px-4 text-center text-slate-300 font-mono text-xs">
                        {p.price === 0 ? "Free" : formatCurrency(p.price)}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-t border-white/[0.04]">
                    <td className="py-2 pr-4 text-slate-400">Avatars / month</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-2 px-4 text-center text-slate-300 font-mono text-xs">
                        {p.limits.avatarsPerMonth === -1 ? "Unlimited" : p.limits.avatarsPerMonth}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-t border-white/[0.04]">
                    <td className="py-2 pr-4 text-slate-400">API calls / month</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-2 px-4 text-center text-slate-300 font-mono text-xs">
                        {p.limits.apiCallsPerMonth === -1 ? "Unlimited" : p.limits.apiCallsPerMonth.toLocaleString()}
                      </td>
                    ))}
                  </tr>
                  <tr className="border-t border-white/[0.04]">
                    <td className="py-2 pr-4 text-slate-400">Storage</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-2 px-4 text-center text-slate-300 font-mono text-xs">{p.limits.storageGb} GB</td>
                    ))}
                  </tr>
                  <tr className="border-t border-white/[0.04]">
                    <td className="py-2 pr-4 text-slate-400">Team members</td>
                    {plans.map((p) => (
                      <td key={p.id} className="py-2 px-4 text-center text-slate-300 font-mono text-xs">
                        {p.limits.teamMembers === -1 ? "Unlimited" : p.limits.teamMembers}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
