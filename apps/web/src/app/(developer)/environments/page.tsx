"use client";

import { useEffect, useState } from "react";
import { listEnvironments, type Environment } from "@/lib/api/developer-client";
import Card from "@/components/ui/Card";
import StatusBadge from "@/components/ui/StatusBadge";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";

function envColor(name: Environment["name"]): string {
  switch (name) {
    case "production": return "border-l-green-500";
    case "staging": return "border-l-amber-500";
    case "development": return "border-l-cyan-500";
  }
}

function envBadgeStatus(name: Environment["name"]): "active" | "pending" | "inactive" {
  switch (name) {
    case "production": return "active";
    case "staging": return "pending";
    case "development": return "inactive";
  }
}

export default function EnvironmentsPage() {
  const [environments, setEnvironments] = useState<Environment[] | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    listEnvironments().then((res) => {
      if (res.available && res.data) {
        setEnvironments(res.data);
      } else {
        setUnavailable(res.reason ?? "Unknown error");
      }
      setLoading(false);
    });
  }, []);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Environments</h1>
        <p className="text-slate-400 text-sm mt-1">
          Manage per-environment configuration for API endpoints, webhooks, and model versions.
        </p>
      </div>

      {loading && <SkeletonLoader variant="card" count={3} />}

      {!loading && unavailable && (
        <ServiceUnavailable
          service="Environments API"
          endpoint="/api/developer/environments"
          description={unavailable}
        />
      )}

      {!loading && environments && environments.length === 0 && (
        <Card>
          <p className="text-slate-400 text-sm text-center py-8">No environments configured.</p>
        </Card>
      )}

      {!loading && environments && environments.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {environments.map((env) => (
            <Card key={env.id} className={`border-l-2 ${envColor(env.name)}`}>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-white font-semibold text-sm capitalize">{env.name}</h3>
                <StatusBadge status={envBadgeStatus(env.name)} label={env.name} size="sm" />
              </div>

              <div className="space-y-3">
                <div>
                  <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">API Base URL</p>
                  <code className="text-xs text-slate-300 bg-white/[0.04] px-2 py-1 rounded block break-all">
                    {env.apiBaseUrl}
                  </code>
                </div>

                <div>
                  <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Webhook URL</p>
                  <code className="text-xs text-slate-300 bg-white/[0.04] px-2 py-1 rounded block break-all">
                    {env.webhookUrl}
                  </code>
                </div>

                <div>
                  <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Model Version</p>
                  <span className="text-xs text-white font-medium">{env.modelVersion}</span>
                </div>

                {env.apiKeyPrefix && (
                  <div>
                    <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">API Key</p>
                    <code className="text-xs text-slate-300 bg-white/[0.04] px-2 py-1 rounded">
                      {env.apiKeyPrefix}...
                    </code>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
