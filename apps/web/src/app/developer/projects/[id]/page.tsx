"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getProject, listApiKeys, getUsage, listWebhooks } from "@/lib/api/developer-client";
import type { Project, ApiKey, UsageMetrics, Webhook } from "@/lib/api/contracts";
import MetricTile from "@/components/ui/MetricTile";
import Card from "@/components/ui/Card";
import StatusBadge from "@/components/ui/StatusBadge";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;

  const [project, setProject] = useState<Project | null>(null);
  const [keys, setKeys] = useState<ApiKey[] | null>(null);
  const [usage, setUsage] = useState<UsageMetrics | null>(null);
  const [webhooks, setWebhooks] = useState<Webhook[] | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!projectId) return;
    Promise.all([
      getProject(projectId),
      listApiKeys(),
      getUsage({ range: "30d", projectId }),
      listWebhooks(),
    ]).then(([projRes, keysRes, usageRes, whRes]) => {
      if (projRes.available && projRes.data) {
        setProject(projRes.data);
      } else {
        setUnavailable(projRes.reason ?? "Unknown error");
      }
      if (keysRes.available && keysRes.data) setKeys(keysRes.data);
      if (usageRes.available && usageRes.data) setUsage(usageRes.data);
      if (whRes.available && whRes.data) setWebhooks(whRes.data);
      setLoading(false);
    });
  }, [projectId]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto space-y-6">
        <SkeletonLoader variant="card" count={3} />
      </div>
    );
  }

  if (unavailable) {
    return (
      <div className="max-w-6xl mx-auto">
        <ServiceUnavailable
          service="Project Detail API"
          endpoint={`/api/developer/projects/${projectId}`}
          description={unavailable}
        />
      </div>
    );
  }

  if (!project) return null;

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <a href="/developer/projects" className="text-xs text-slate-500 hover:text-slate-300 transition-colors">
            &larr; Projects
          </a>
          <h1 className="text-2xl font-bold text-white mt-1">{project.name}</h1>
          <div className="flex items-center gap-3 mt-2">
            <StatusBadge
              status={project.status === "active" ? "active" : "inactive"}
              label={project.status}
              size="sm"
            />
            <span className="text-slate-500 text-xs">
              Created {new Date(project.createdAt).toLocaleDateString()}
            </span>
          </div>
        </div>
      </div>

      {/* Metrics */}
      {usage && (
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
      )}

      {/* API Keys */}
      <section>
        <h2 className="text-lg font-semibold text-white mb-4">API Keys</h2>
        {keys && keys.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-white/[0.06]">
                  <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Name</th>
                  <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Prefix</th>
                  <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Status</th>
                  <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Created</th>
                  <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Last Used</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {keys.map((key) => (
                  <tr key={key.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-4 text-sm text-white">{key.name}</td>
                    <td className="py-3 px-4">
                      <code className="text-xs bg-white/[0.04] px-2 py-0.5 rounded text-slate-300">{key.prefix}...</code>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge
                        status={key.status === "active" ? "active" : "error"}
                        label={key.status}
                        size="sm"
                      />
                    </td>
                    <td className="py-3 px-4 text-sm text-slate-400">{new Date(key.createdAt).toLocaleDateString()}</td>
                    <td className="py-3 px-4 text-sm text-slate-400">
                      {key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleDateString() : "Never"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Card>
            <p className="text-slate-400 text-sm">No API keys found. Create one from the <a href="/developer/api-keys" className="text-accent-primary hover:underline">API Keys</a> page.</p>
          </Card>
        )}
      </section>

      {/* Usage by mode */}
      {usage && usage.byMode && Object.keys(usage.byMode).length > 0 && (
        <section>
          <h2 className="text-lg font-semibold text-white mb-4">Usage by Mode</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {Object.entries(usage.byMode).map(([mode, count]) => (
              <Card key={mode} padding="sm">
                <p className="text-xs text-slate-400">{mode}</p>
                <p className="text-lg font-bold text-white">{count}</p>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Webhooks */}
      <section>
        <h2 className="text-lg font-semibold text-white mb-4">Webhooks</h2>
        {webhooks && webhooks.length > 0 ? (
          <div className="space-y-3">
            {webhooks.map((wh) => (
              <Card key={wh.id} padding="sm">
                <div className="flex items-center justify-between">
                  <div>
                    <code className="text-xs text-slate-300 break-all">{wh.url}</code>
                    <p className="text-xs text-slate-500 mt-1">{wh.events.join(", ")}</p>
                  </div>
                  <StatusBadge
                    status={wh.status === "active" ? "active" : "inactive"}
                    label={`${(wh.deliverySuccessRate * 100).toFixed(0)}% delivered`}
                    size="sm"
                  />
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <p className="text-slate-400 text-sm">No webhooks configured. Add one from the <a href="/developer/webhooks" className="text-accent-primary hover:underline">Webhooks</a> page.</p>
          </Card>
        )}
      </section>
    </div>
  );
}
