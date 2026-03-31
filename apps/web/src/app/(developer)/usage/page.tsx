"use client";

import { useEffect, useState, useCallback } from "react";
import { getUsage, getUsageTimeseries, getLatencyPercentiles } from "@/lib/api/developer-client";
import type { UsageMetrics } from "@/lib/api/contracts";
import type { DailyUsagePoint, LatencyPercentiles, UsageQuery } from "@/lib/api/developer-client";
import MetricTile from "@/components/ui/MetricTile";
import Card from "@/components/ui/Card";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";

const RANGES: UsageQuery["range"][] = ["7d", "30d", "90d"];

function BarChart({ data, valueKey, label }: { data: DailyUsagePoint[]; valueKey: keyof DailyUsagePoint; label: string }) {
  const max = Math.max(...data.map((d) => Number(d[valueKey])), 1);
  return (
    <Card>
      <p className="text-sm font-medium text-white mb-4">{label}</p>
      <div className="flex items-end gap-1 h-32">
        {data.map((point) => {
          const val = Number(point[valueKey]);
          const height = (val / max) * 100;
          return (
            <div
              key={point.date}
              className="flex-1 flex flex-col items-center gap-1 group"
            >
              <span className="text-[10px] text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity">
                {val}
              </span>
              <div
                className="w-full rounded-t bg-accent-primary/60 hover:bg-accent-primary transition-colors min-h-[2px]"
                style={{ height: `${height}%` }}
                title={`${point.date}: ${val}`}
                role="img"
                aria-label={`${point.date}: ${val}`}
              />
            </div>
          );
        })}
      </div>
      <div className="flex justify-between mt-2">
        <span className="text-[10px] text-slate-500">{data[0]?.date ?? ""}</span>
        <span className="text-[10px] text-slate-500">{data[data.length - 1]?.date ?? ""}</span>
      </div>
    </Card>
  );
}

function ModeDistribution({ byMode }: { byMode: Record<string, number> }) {
  const entries = Object.entries(byMode);
  const total = entries.reduce((sum, [, v]) => sum + v, 0) || 1;
  const colors = [
    "bg-indigo-500", "bg-cyan-500", "bg-amber-500", "bg-emerald-500", "bg-rose-500", "bg-violet-500",
  ];

  return (
    <Card>
      <p className="text-sm font-medium text-white mb-4">Mode Distribution</p>
      {/* Stacked bar */}
      <div className="flex rounded-full overflow-hidden h-3 mb-4">
        {entries.map(([mode, count], i) => (
          <div
            key={mode}
            className={`${colors[i % colors.length]} transition-all`}
            style={{ width: `${(count / total) * 100}%` }}
            title={`${mode}: ${count}`}
            role="img"
            aria-label={`${mode}: ${count}`}
          />
        ))}
      </div>
      {/* Legend */}
      <div className="grid grid-cols-2 gap-2">
        {entries.map(([mode, count], i) => (
          <div key={mode} className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${colors[i % colors.length]}`} aria-hidden="true" />
            <span className="text-xs text-slate-400">{mode}</span>
            <span className="text-xs text-white font-medium ml-auto">{count}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function UsagePage() {
  const [range, setRange] = useState<UsageQuery["range"]>("30d");
  const [usage, setUsage] = useState<UsageMetrics | null>(null);
  const [timeseries, setTimeseries] = useState<DailyUsagePoint[] | null>(null);
  const [latency, setLatency] = useState<LatencyPercentiles | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback((r: UsageQuery["range"]) => {
    setLoading(true);
    const query: UsageQuery = { range: r };
    Promise.all([
      getUsage(query),
      getUsageTimeseries(query),
      getLatencyPercentiles(query),
    ]).then(([usageRes, tsRes, latRes]) => {
      if (usageRes.available && usageRes.data) {
        setUsage(usageRes.data);
        setUnavailable(null);
      } else {
        setUnavailable(usageRes.reason ?? "Unknown error");
      }
      if (tsRes.available && tsRes.data) setTimeseries(tsRes.data);
      if (latRes.available && latRes.data) setLatency(latRes.data);
      setLoading(false);
    });
  }, []);

  useEffect(() => { load(range); }, [range, load]);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Usage Analytics</h1>
          <p className="text-slate-400 text-sm mt-1">Monitor API usage, avatar creation, and latency.</p>
        </div>
        <div className="flex items-center gap-1 bg-white/[0.04] rounded-lg p-1">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-accent-primary/40 ${
                range === r
                  ? "bg-accent-primary text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {loading && <SkeletonLoader variant="metric" count={4} />}

      {!loading && unavailable && (
        <ServiceUnavailable
          service="Usage API"
          endpoint="/api/developer/usage"
          description={unavailable}
        />
      )}

      {!loading && usage && (
        <>
          {/* Summary tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricTile title="Avatars Created" value={String(usage.avatarsCreated)} status="healthy" />
            <MetricTile title="API Calls" value={usage.apiCalls.toLocaleString()} status="healthy" />
            <MetricTile
              title="Avg Latency"
              value={`${usage.avgLatencyMs}ms`}
              status={usage.avgLatencyMs > 2000 ? "warning" : "healthy"}
            />
            <MetricTile
              title="Success Rate"
              value={`${usage.successRate.toFixed(1)}%`}
              status={usage.successRate < 95 ? "warning" : "healthy"}
            />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {timeseries && timeseries.length > 0 && (
              <>
                <BarChart data={timeseries} valueKey="avatarsCreated" label="Avatars Created" />
                <BarChart data={timeseries} valueKey="apiCalls" label="API Call Volume" />
              </>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Mode distribution */}
            {usage.byMode && Object.keys(usage.byMode).length > 0 && (
              <ModeDistribution byMode={usage.byMode} />
            )}

            {/* Latency percentiles */}
            {latency && (
              <Card>
                <p className="text-sm font-medium text-white mb-4">Latency Percentiles</p>
                <div className="space-y-4">
                  {(["p50", "p95", "p99"] as const).map((pKey) => {
                    const val = latency[pKey];
                    const maxMs = 5000;
                    const pct = Math.min((val / maxMs) * 100, 100);
                    return (
                      <div key={pKey}>
                        <div className="flex justify-between mb-1">
                          <span className="text-xs text-slate-400 uppercase">{pKey}</span>
                          <span className="text-xs text-white font-medium">{val}ms</span>
                        </div>
                        <div className="h-2 bg-white/[0.06] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              val > 3000 ? "bg-red-500" : val > 1500 ? "bg-amber-500" : "bg-green-500"
                            }`}
                            style={{ width: `${pct}%` }}
                            role="progressbar"
                            aria-valuenow={val}
                            aria-valuemin={0}
                            aria-valuemax={maxMs}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}
          </div>
        </>
      )}
    </div>
  );
}
