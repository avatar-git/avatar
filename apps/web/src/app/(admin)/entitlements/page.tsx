"use client";

import { useEffect, useState } from "react";
import Card from "@/components/ui/Card";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import EmptyState from "@/components/ui/EmptyState";
import {
  listEntitlements,
  updateEntitlement,
  type Entitlement,
} from "@/lib/api/admin-client";

export default function EntitlementsPage() {
  const [entitlements, setEntitlements] = useState<Entitlement[]>([]);
  const [available, setAvailable] = useState(true);
  const [reason, setReason] = useState<string>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    listEntitlements().then((res) => {
      setAvailable(res.available);
      setReason(res.reason);
      setEntitlements(res.data ?? []);
      setLoading(false);
    });
  }, []);

  const handleToggle = async (featureId: string, planId: string, current: boolean) => {
    await updateEntitlement(featureId, planId, !current);
    // Optimistic update
    setEntitlements((prev) =>
      prev.map((e) => {
        if (e.featureId !== featureId) return e;
        return { ...e, plans: { ...e.plans, [planId]: !current } };
      }),
    );
  };

  if (!available) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <ServiceUnavailable service="Admin API" endpoint="/api/admin/entitlements" description={reason} />
      </div>
    );
  }

  if (loading) return <SkeletonLoader variant="table-row" count={8} />;

  // Derive plan columns from entitlement data
  const planIds = entitlements.length > 0 ? Object.keys(entitlements[0].plans) : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Feature Gates</h1>
        <p className="text-sm text-slate-400 mt-0.5">Control feature access per plan and per tenant</p>
      </div>

      {entitlements.length === 0 ? (
        <EmptyState title="No entitlements configured" description="Feature gates have not been set up yet." />
      ) : (
        <Card padding="sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.06]">
                  <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Feature</th>
                  <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider max-w-[200px]">Description</th>
                  {planIds.map((pid) => (
                    <th key={pid} scope="col" className="text-center px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider capitalize">{pid}</th>
                  ))}
                  <th scope="col" className="text-center px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Overrides</th>
                </tr>
              </thead>
              <tbody>
                {entitlements.map((ent) => (
                  <tr key={ent.featureId} className="border-t border-white/[0.04] hover:bg-white/[0.02]">
                    <td className="px-4 py-3 text-white font-medium">{ent.featureName}</td>
                    <td className="px-4 py-3 text-slate-400 text-xs max-w-[200px] truncate">{ent.description}</td>
                    {planIds.map((pid) => (
                      <td key={pid} className="px-4 py-3 text-center">
                        <button
                          onClick={() => handleToggle(ent.featureId, pid, ent.plans[pid])}
                          className={`w-8 h-4 rounded-full relative transition-colors ${
                            ent.plans[pid] ? "bg-green-500/40" : "bg-white/[0.08]"
                          }`}
                          aria-label={`${ent.featureName} ${pid}: ${ent.plans[pid] ? "enabled" : "disabled"}`}
                        >
                          <span
                            className={`absolute top-0.5 w-3 h-3 rounded-full transition-transform ${
                              ent.plans[pid] ? "bg-green-400 translate-x-4" : "bg-slate-500 translate-x-0.5"
                            }`}
                          />
                        </button>
                      </td>
                    ))}
                    <td className="px-4 py-3 text-center">
                      {ent.overrides.length > 0 ? (
                        <span className="text-xs text-amber-400">{ent.overrides.length} override{ent.overrides.length !== 1 ? "s" : ""}</span>
                      ) : (
                        <span className="text-xs text-slate-500">--</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
