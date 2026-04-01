"use client";

import { useEffect, useState } from "react";
import Card from "@/components/ui/Card";
import MetricTile from "@/components/ui/MetricTile";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import {
  getDeploymentStatus,
  rollbackDeployment,
  type DeploymentStatus,
} from "@/lib/api/admin-client";

const DEPLOY_STATUS_STYLES: Record<string, string> = {
  active: "bg-green-500/15 text-green-400 border-green-500/20",
  rolled_back: "bg-amber-500/15 text-amber-400 border-amber-500/20",
  failed: "bg-red-500/15 text-red-400 border-red-500/20",
};

const HEALTH_DOT: Record<string, string> = {
  pass: "bg-green-500",
  warn: "bg-amber-500",
  fail: "bg-red-500",
};

export default function DeploymentsPage() {
  const [status, setStatus] = useState<DeploymentStatus | null>(null);
  const [available, setAvailable] = useState(true);
  const [reason, setReason] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [rollbackTarget, setRollbackTarget] = useState<string | null>(null);
  const [rollbackConfirm, setRollbackConfirm] = useState(false);
  const [rolling, setRolling] = useState(false);

  useEffect(() => {
    getDeploymentStatus().then((res) => {
      setAvailable(res.available);
      setReason(res.reason);
      setStatus(res.data);
      setLoading(false);
    });
  }, []);

  const handleRollback = async () => {
    if (!rollbackTarget) return;
    setRolling(true);
    await rollbackDeployment(rollbackTarget);
    // Refresh
    const res = await getDeploymentStatus();
    if (res.data) setStatus(res.data);
    setRolling(false);
    setRollbackConfirm(false);
    setRollbackTarget(null);
  };

  if (!available) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <ServiceUnavailable service="Admin API" endpoint="/api/admin/deployments" description={reason} />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonLoader variant="card" count={1} />
        <SkeletonLoader variant="table-row" count={5} />
      </div>
    );
  }

  if (!status) {
    return (
      <Card><p className="text-sm text-slate-500">No deployment data available</p></Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Deployment Status</h1>
        <p className="text-sm text-slate-400 mt-0.5">Current deployment and rollback management</p>
      </div>

      {/* Current deployment */}
      <Card>
        <h2 className="text-sm font-semibold text-white mb-4">Current Deployment</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <MetricTile title="Version" value={status.current.version} />
          <MetricTile title="Commit" value={status.current.commitSha.slice(0, 7)} subtitle={status.current.timestamp} />
          <MetricTile title="Deployer" value={status.current.deployer} />
        </div>
      </Card>

      {/* Health checks */}
      <Card>
        <h2 className="text-sm font-semibold text-white mb-4">Health Checks</h2>
        {status.healthChecks.length > 0 ? (
          <div className="space-y-2">
            {status.healthChecks.map((check) => (
              <div key={check.name} className="flex items-center justify-between py-1.5">
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${HEALTH_DOT[check.status]}`} aria-hidden="true" />
                  <span className="text-sm text-slate-300">{check.name}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500 font-mono">{check.latencyMs}ms</span>
                  <span className={`text-xs font-medium capitalize ${check.status === "pass" ? "text-green-400" : check.status === "warn" ? "text-amber-400" : "text-red-400"}`}>
                    {check.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">No health check data available</p>
        )}
      </Card>

      {/* Deployment history */}
      <Card>
        <h2 className="text-sm font-semibold text-white mb-4">Deployment History</h2>
        {status.history.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.06]">
                  <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Version</th>
                  <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Commit</th>
                  <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Timestamp</th>
                  <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
                  <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Deployer</th>
                  <th scope="col" className="text-right py-2 text-xs font-medium text-slate-500 uppercase tracking-wider">Action</th>
                </tr>
              </thead>
              <tbody>
                {status.history.map((dep) => (
                  <tr key={dep.id} className="border-t border-white/[0.04]">
                    <td className="py-2.5 pr-4 text-white font-mono text-xs">{dep.version}</td>
                    <td className="py-2.5 pr-4 text-slate-400 font-mono text-xs">{dep.commitSha.slice(0, 7)}</td>
                    <td className="py-2.5 pr-4 text-slate-500 text-xs">{dep.timestamp}</td>
                    <td className="py-2.5 pr-4">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${DEPLOY_STATUS_STYLES[dep.status]}`}>
                        {dep.status.replace("_", " ")}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-400 text-xs">{dep.deployer}</td>
                    <td className="py-2.5 text-right">
                      {dep.status !== "active" && (
                        <button
                          onClick={() => { setRollbackTarget(dep.id); setRollbackConfirm(true); }}
                          className="px-2 py-1 rounded text-xs font-medium bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors"
                        >
                          Rollback
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-slate-500">No deployment history</p>
        )}
      </Card>

      {/* Rollback confirmation modal */}
      {rollbackConfirm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <Card className="max-w-sm w-full mx-4">
            <h3 className="text-sm font-semibold text-white mb-2">Confirm Rollback</h3>
            <p className="text-sm text-slate-400 mb-4">
              Are you sure you want to rollback to this deployment? This action will affect all users.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => { setRollbackConfirm(false); setRollbackTarget(null); }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] text-slate-300 border border-white/[0.08] hover:bg-white/[0.08] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleRollback}
                disabled={rolling}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20 transition-colors disabled:opacity-50"
              >
                {rolling ? "Rolling back..." : "Confirm Rollback"}
              </button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
