"use client";

import { useEffect, useState, useCallback } from "react";
import { listApiKeys, createApiKey, revokeApiKey } from "@/lib/api/developer-client";
import type { ApiKey } from "@/lib/api/contracts";
import Card from "@/components/ui/Card";
import StatusBadge from "@/components/ui/StatusBadge";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import EmptyState from "@/components/ui/EmptyState";
import SkeletonLoader from "@/components/ui/SkeletonLoader";

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<ApiKey[] | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [creating, setCreating] = useState(false);
  const [newKeyFull, setNewKeyFull] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    listApiKeys().then((res) => {
      if (res.available && res.data) {
        setKeys(res.data);
        setUnavailable(null);
      } else {
        setUnavailable(res.reason ?? "Unknown error");
      }
      setLoading(false);
    });
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async () => {
    if (!newKeyName.trim()) return;
    setCreating(true);
    const res = await createApiKey(newKeyName.trim());
    setCreating(false);
    if (res.available && res.data) {
      // The server should return the full key only on creation
      setNewKeyFull(res.data.id);
      setNewKeyName("");
      setShowCreate(false);
      load();
    }
  };

  const handleRevoke = async (id: string) => {
    setRevoking(id);
    await revokeApiKey(id);
    setRevoking(null);
    setConfirmRevoke(null);
    load();
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">API Keys</h1>
          <p className="text-slate-400 text-sm mt-1">Create and manage API keys for authentication.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-accent-primary hover:bg-accent-primary/80 transition-colors focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
        >
          Create Key
        </button>
      </div>

      {/* Newly created key banner */}
      {newKeyFull && (
        <Card className="border-green-500/20">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-green-400 text-sm font-medium">Key created successfully</p>
              <p className="text-slate-400 text-xs mt-1">Copy this key now. It will not be shown again.</p>
            </div>
            <button
              type="button"
              onClick={() => { copyToClipboard(newKeyFull); setNewKeyFull(null); }}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-green-600 hover:bg-green-500 transition-colors focus:outline-none focus:ring-2 focus:ring-green-500/40"
            >
              Copy &amp; Dismiss
            </button>
          </div>
        </Card>
      )}

      {/* Create form */}
      {showCreate && (
        <Card>
          <p className="text-white text-sm font-medium mb-3">New API Key</p>
          <div className="flex gap-3">
            <input
              type="text"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="Key name (e.g. production-backend)"
              className="flex-1 bg-white/[0.04] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
              autoFocus
            />
            <button
              type="button"
              onClick={handleCreate}
              disabled={creating || !newKeyName.trim()}
              className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-accent-primary hover:bg-accent-primary/80 transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
            >
              {creating ? "Creating..." : "Create"}
            </button>
            <button
              type="button"
              onClick={() => { setShowCreate(false); setNewKeyName(""); }}
              className="px-4 py-2 rounded-lg text-sm text-slate-400 hover:text-white hover:bg-white/[0.04] transition-colors focus:outline-none"
            >
              Cancel
            </button>
          </div>
        </Card>
      )}

      {loading && <SkeletonLoader variant="table-row" count={4} />}

      {!loading && unavailable && (
        <ServiceUnavailable
          service="API Keys API"
          endpoint="/api/developer/api-keys"
          description={unavailable}
        />
      )}

      {!loading && keys && keys.length === 0 && (
        <EmptyState
          title="No API keys"
          description="Create an API key to authenticate requests to the Morphaze API."
          action={{ label: "Create Key", onClick: () => setShowCreate(true) }}
        />
      )}

      {!loading && keys && keys.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-white/[0.06]">
                <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Name</th>
                <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Key Prefix</th>
                <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Status</th>
                <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Created</th>
                <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Last Used</th>
                <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {keys.map((key) => (
                <tr key={key.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-3 px-4 text-sm text-white">{key.name}</td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => copyToClipboard(key.prefix)}
                      className="text-xs bg-white/[0.04] px-2 py-0.5 rounded text-slate-300 hover:bg-white/[0.08] transition-colors cursor-pointer"
                      title="Copy prefix"
                    >
                      {key.prefix}...
                    </button>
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
                  <td className="py-3 px-4">
                    {key.status === "active" && (
                      <>
                        {confirmRevoke === key.id ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleRevoke(key.id)}
                              disabled={revoking === key.id}
                              className="text-xs text-red-400 hover:text-red-300 font-medium focus:outline-none"
                            >
                              {revoking === key.id ? "Revoking..." : "Confirm"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRevoke(null)}
                              className="text-xs text-slate-500 hover:text-slate-300 focus:outline-none"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRevoke(key.id)}
                            className="text-xs text-red-400 hover:text-red-300 transition-colors focus:outline-none"
                          >
                            Revoke
                          </button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
