"use client";

import { useEffect, useState } from "react";
import Card from "@/components/ui/Card";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import EmptyState from "@/components/ui/EmptyState";
import {
  listFeatureFlags,
  toggleFeatureFlag,
  updateFlagRollout,
} from "@/lib/api/admin-client";
import type { FeatureFlag } from "@/lib/api/contracts";

export default function FeatureFlagsPage() {
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [available, setAvailable] = useState(true);
  const [reason, setReason] = useState<string>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    listFeatureFlags().then((res) => {
      setAvailable(res.available);
      setReason(res.reason);
      setFlags(res.data ?? []);
      setLoading(false);
    });
  }, []);

  const handleToggle = async (flag: FeatureFlag) => {
    const res = await toggleFeatureFlag(flag.id, !flag.enabled);
    if (res.data) {
      setFlags((prev) => prev.map((f) => (f.id === flag.id ? res.data! : f)));
    } else {
      // Optimistic fallback
      setFlags((prev) =>
        prev.map((f) => (f.id === flag.id ? { ...f, enabled: !f.enabled } : f)),
      );
    }
  };

  const handleRollout = async (flag: FeatureFlag, pct: number) => {
    const res = await updateFlagRollout(flag.id, pct);
    if (res.data) {
      setFlags((prev) => prev.map((f) => (f.id === flag.id ? res.data! : f)));
    } else {
      setFlags((prev) =>
        prev.map((f) => (f.id === flag.id ? { ...f, rolloutPercentage: pct } : f)),
      );
    }
  };

  if (!available) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <ServiceUnavailable service="Admin API" endpoint="/api/admin/feature-flags" description={reason} />
      </div>
    );
  }

  if (loading) return <SkeletonLoader variant="table-row" count={6} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Feature Flags</h1>
        <p className="text-sm text-slate-400 mt-0.5">Toggle features and control rollout percentages</p>
      </div>

      {flags.length === 0 ? (
        <EmptyState title="No feature flags" description="No feature flags have been configured yet." />
      ) : (
        <Card padding="sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.06]">
                  <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Flag</th>
                  <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Description</th>
                  <th scope="col" className="text-center px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
                  <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Rollout %</th>
                </tr>
              </thead>
              <tbody>
                {flags.map((flag) => (
                  <tr key={flag.id} className="border-t border-white/[0.04] hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <code className="text-xs text-white bg-white/[0.06] px-1.5 py-0.5 rounded font-medium">{flag.name}</code>
                    </td>
                    <td className="px-4 py-3 text-slate-400 text-xs max-w-[250px]">{flag.description}</td>
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => handleToggle(flag)}
                        className={`w-10 h-5 rounded-full relative transition-colors ${
                          flag.enabled ? "bg-green-500/40" : "bg-white/[0.08]"
                        }`}
                        aria-label={`${flag.name}: ${flag.enabled ? "enabled" : "disabled"}`}
                      >
                        <span
                          className={`absolute top-0.5 w-4 h-4 rounded-full transition-transform ${
                            flag.enabled ? "bg-green-400 translate-x-5" : "bg-slate-500 translate-x-0.5"
                          }`}
                        />
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={flag.rolloutPercentage}
                          onChange={(e) => handleRollout(flag, Number(e.target.value))}
                          className="w-24 h-1 accent-red-500 bg-white/[0.08] rounded-full"
                          aria-label={`${flag.name} rollout percentage`}
                        />
                        <span className="text-xs text-slate-400 font-mono w-8">{flag.rolloutPercentage}%</span>
                      </div>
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
