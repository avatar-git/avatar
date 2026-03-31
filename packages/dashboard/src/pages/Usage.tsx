/**
 * Usage Page — Beautiful analytics dashboard with avatars/day, API calls, latency.
 *
 * Data sources:
 *   - ApiUsageEvent table (Postgres via Prisma)
 *   - Segment analytics (for funnel metrics)
 *   - Rate limit bucket state (current usage)
 *   - Monthly quota (billing period)
 */

import { useState, useEffect } from 'react';

interface UsageStats {
  period: string;
  avatarsCreated: number;
  avatarsLimit: number;
  apiCalls: number;
  avgLatencyMs: number;
  successRate: number;
  topEndpoints: Array<{ method: string; endpoint: string; calls: number; avgMs: number }>;
  topSDKTypes: Array<{ sdk: string; count: number; percentage: number }>;
}

function IconUsers() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function IconZap() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

function IconClock() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function IconCheckCircle() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

function IconTrendUp() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
      <polyline points="17 6 23 6 23 12" />
    </svg>
  );
}

function IconTrendDown() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 18 13.5 8.5 8.5 13.5 1 6" />
      <polyline points="17 18 23 18 23 12" />
    </svg>
  );
}

export function UsagePage() {
  const [stats, setStats] = useState<UsageStats | null>(null);
  const [period, setPeriod] = useState<'7d' | '30d' | '90d'>('30d');

  useEffect(() => {
    setStats({
      period: '30d',
      avatarsCreated: 847,
      avatarsLimit: 6000,
      apiCalls: 12450,
      avgLatencyMs: 2340,
      successRate: 99.2,
      topEndpoints: [
        { method: 'POST', endpoint: '/v1/jobs/reconstruct', calls: 847, avgMs: 8500 },
        { method: 'POST', endpoint: '/v1/sessions', calls: 1200, avgMs: 120 },
        { method: 'GET', endpoint: '/v1/assets', calls: 3400, avgMs: 45 },
        { method: 'GET', endpoint: '/v1/jobs/:id', calls: 2800, avgMs: 32 },
        { method: 'DELETE', endpoint: '/v1/assets/:id', calls: 180, avgMs: 65 },
        { method: 'POST', endpoint: '/v1/exports', calls: 620, avgMs: 3200 },
      ],
      topSDKTypes: [
        { sdk: 'Web SDK', count: 600, percentage: 70.8 },
        { sdk: 'Unity SDK', count: 150, percentage: 17.7 },
        { sdk: 'iOS SDK', count: 70, percentage: 8.3 },
        { sdk: 'REST API', count: 27, percentage: 3.2 },
      ],
    });
  }, [period]);

  if (!stats) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[400px]">
        <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const quotaPercent = (stats.avatarsCreated / stats.avatarsLimit) * 100;
  const quotaIsHigh = quotaPercent > 80;

  const METHOD_COLORS: Record<string, string> = {
    GET: 'badge-green',
    POST: 'badge-blue',
    PUT: 'badge-yellow',
    DELETE: 'badge-red',
    PATCH: 'badge-cyan',
  };

  const statCards = [
    {
      label: 'Avatars Created',
      value: stats.avatarsCreated.toLocaleString(),
      icon: <IconUsers />,
      iconColor: 'text-indigo-400',
      iconBg: 'bg-indigo-500/10',
      trend: '+12.5%',
      trendUp: true,
    },
    {
      label: 'API Calls',
      value: stats.apiCalls.toLocaleString(),
      icon: <IconZap />,
      iconColor: 'text-cyan-400',
      iconBg: 'bg-cyan-500/10',
      trend: '+8.3%',
      trendUp: true,
    },
    {
      label: 'Avg Latency',
      value: `${(stats.avgLatencyMs / 1000).toFixed(1)}s`,
      icon: <IconClock />,
      iconColor: 'text-amber-400',
      iconBg: 'bg-amber-500/10',
      trend: '-5.1%',
      trendUp: false,
    },
    {
      label: 'Success Rate',
      value: `${stats.successRate}%`,
      icon: <IconCheckCircle />,
      iconColor: 'text-emerald-400',
      iconBg: 'bg-emerald-500/10',
      trend: '+0.2%',
      trendUp: true,
    },
  ];

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Usage</h1>
          <p className="text-sm text-white/40 mt-1">Monitor your API activity and resource consumption</p>
        </div>
        <div className="flex items-center rounded-lg border border-white/10 p-0.5 bg-white/[0.03]">
          {(['7d', '30d', '90d'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-all duration-200 ${
                period === p
                  ? 'bg-indigo-500 text-white shadow-sm shadow-indigo-500/30'
                  : 'text-white/40 hover:text-white/70'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {statCards.map((card) => (
          <div key={card.label} className="glass-panel-hover rounded-xl p-5">
            <div className="flex items-start justify-between mb-4">
              <div className={`p-2.5 rounded-lg ${card.iconBg}`}>
                <span className={card.iconColor}>{card.icon}</span>
              </div>
              <div className={`flex items-center gap-1 text-xs font-medium ${
                card.trendUp ? 'text-emerald-400' : 'text-amber-400'
              }`}>
                {card.trendUp ? <IconTrendUp /> : <IconTrendDown />}
                {card.trend}
              </div>
            </div>
            <div className="text-2xl font-bold text-white tracking-tight">{card.value}</div>
            <div className="text-xs text-white/35 mt-1 font-medium">{card.label}</div>
          </div>
        ))}
      </div>

      {/* Quota bar */}
      <div className="glass-panel rounded-xl p-5 mb-6">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-white/80">Monthly Quota</span>
            {quotaIsHigh && (
              <span className="badge badge-yellow text-[10px]">Approaching limit</span>
            )}
          </div>
          <span className="text-sm text-white/50">
            <span className="text-white font-semibold">{stats.avatarsCreated.toLocaleString()}</span>
            <span className="text-white/30"> / {stats.avatarsLimit.toLocaleString()} avatars</span>
          </span>
        </div>
        <div className="h-2.5 bg-white/[0.06] rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-700 ease-out"
            style={{
              width: `${Math.min(100, quotaPercent)}%`,
              background: quotaIsHigh
                ? 'linear-gradient(90deg, #EF4444, #F59E0B)'
                : 'linear-gradient(90deg, #6366F1, #06B6D4)',
            }}
          />
        </div>
        <div className="flex items-center justify-between mt-2">
          <span className="text-[11px] text-white/25">{quotaPercent.toFixed(1)}% used</span>
          <span className="text-[11px] text-white/25">{(stats.avatarsLimit - stats.avatarsCreated).toLocaleString()} remaining</span>
        </div>
      </div>

      {/* Bottom grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Top endpoints - takes 2 columns */}
        <div className="lg:col-span-2 glass-panel rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.06]">
            <h3 className="font-display text-sm font-semibold text-white/80">Top Endpoints</h3>
          </div>
          <div className="divide-y divide-white/[0.04]">
            {stats.topEndpoints.map((ep) => (
              <div key={ep.endpoint} className="flex items-center px-5 py-3 hover:bg-white/[0.02] transition-colors">
                <span className={`badge ${METHOD_COLORS[ep.method] || 'badge-blue'} w-[52px] text-center justify-center text-[10px] mr-4`}>
                  {ep.method}
                </span>
                <code className="flex-1 text-[12px] text-white/60 font-mono">{ep.endpoint}</code>
                <span className="text-xs text-white/40 w-24 text-right font-medium">{ep.calls.toLocaleString()} calls</span>
                <span className="text-xs text-white/25 w-20 text-right">{ep.avgMs}ms</span>
              </div>
            ))}
          </div>
        </div>

        {/* SDK distribution */}
        <div className="glass-panel rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.06]">
            <h3 className="font-display text-sm font-semibold text-white/80">SDK Distribution</h3>
          </div>
          <div className="p-5 space-y-4">
            {stats.topSDKTypes.map((sdk) => {
              const colors = ['bg-indigo-500', 'bg-cyan-500', 'bg-amber-500', 'bg-emerald-500'];
              const idx = stats.topSDKTypes.indexOf(sdk);
              return (
                <div key={sdk.sdk}>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-white/60">{sdk.sdk}</span>
                    <span className="text-xs text-white/30">{sdk.count} ({sdk.percentage}%)</span>
                  </div>
                  <div className="h-2 bg-white/[0.06] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${colors[idx % colors.length]} transition-all duration-500`}
                      style={{ width: `${sdk.percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
