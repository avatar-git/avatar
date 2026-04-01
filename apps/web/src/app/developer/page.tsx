"use client";

import { useEffect, useState } from "react";
import { getOverview, type OverviewMetrics } from "@/lib/api/developer-client";
import MetricTile from "@/components/ui/MetricTile";
import Card from "@/components/ui/Card";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";

const QUICK_START = `import { MorphazeClient } from '@morphaze/avatar-sdk';

const client = new MorphazeClient({
  apiKey: process.env.MORPHAZE_API_KEY,
});

const avatar = await client.createAvatar({
  photo: file,
  mode: 'standard_3view',
});

console.log(avatar.glbUrl);`;

export default function DeveloperOverview() {
  const [metrics, setMetrics] = useState<OverviewMetrics | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getOverview().then((res) => {
      if (res.available && res.data) {
        setMetrics(res.data);
      } else {
        setUnavailable(res.reason ?? "Unknown error");
      }
      setLoading(false);
    });
  }, []);

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-[#1D1D1F]">Developer Portal</h1>
        <p className="text-[#6E6E73] text-sm mt-1">
          Build with the Morphaze Avatar API. Monitor usage, manage keys, and ship.
        </p>
      </div>

      {/* Metrics */}
      {loading && <SkeletonLoader variant="metric" count={4} />}

      {!loading && unavailable && (
        <ServiceUnavailable
          service="Developer Overview API"
          endpoint="/api/developer/overview"
          description={unavailable}
        />
      )}

      {!loading && metrics && (
        <>
          {/* Metrics — mixed card materials: WHITE, CHARCOAL, DIAMOND, WHITE */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricTile
              title="Projects"
              value={String(metrics.projectCount)}
              status="healthy"
              variant="white"
            />
            <MetricTile
              title="API Calls (30d)"
              value={metrics.apiCalls30d.toLocaleString()}
              status="healthy"
              variant="charcoal"
            />
            <MetricTile
              title="Avg Latency"
              value={`${metrics.avgLatencyMs}ms`}
              status={metrics.avgLatencyMs > 2000 ? "warning" : "healthy"}
              variant="diamond"
            />
            <MetricTile
              title="Success Rate"
              value={`${metrics.successRate.toFixed(1)}%`}
              status={metrics.successRate < 95 ? "warning" : "healthy"}
              variant="white"
            />
          </div>

          {/* Recent Projects — WHITE cards */}
          {metrics.recentProjects.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold text-[#1D1D1F] mb-4">Recent Projects</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {metrics.recentProjects.map((project) => (
                  <a key={project.id} href={`/developer/projects/${project.id}`}>
                    <Card variant="white" hover>
                      <p className="text-[#1D1D1F] font-medium text-sm">{project.name}</p>
                      <p className="text-[#6E6E73] text-xs mt-1">
                        {project.avatarCount} avatars &middot; Key: {project.apiKeyPrefix}...
                      </p>
                      <p className="text-[#6E6E73] text-xs mt-2">
                        Created {new Date(project.createdAt).toLocaleDateString()}
                      </p>
                    </Card>
                  </a>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Quick Start — CHARCOAL card */}
      <section>
        <h2 className="text-lg font-semibold text-[#1D1D1F] mb-4">Quick Start</h2>
        <Card variant="charcoal">
          <p className="text-white/60 text-sm mb-3">
            Install the SDK and create your first avatar in minutes.
          </p>
          <div className="bg-black/40 rounded-lg p-4 overflow-x-auto">
            <pre className="text-sm text-white/80 font-mono whitespace-pre">{QUICK_START}</pre>
          </div>
        </Card>
      </section>
    </div>
  );
}
