"use client";

import { useEffect, useState } from "react";
import Card from "@/components/ui/Card";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import EmptyState from "@/components/ui/EmptyState";
import {
  getPlatformConfig,
  updateConfigEntry,
  type ConfigGroup,
} from "@/lib/api/admin-client";

export default function ConfigPage() {
  const [groups, setGroups] = useState<ConfigGroup[]>([]);
  const [available, setAvailable] = useState(true);
  const [reason, setReason] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getPlatformConfig().then((res) => {
      setAvailable(res.available);
      setReason(res.reason);
      setGroups(res.data ?? []);
      setLoading(false);
    });
  }, []);

  const handleEdit = (groupName: string, key: string, currentValue: string) => {
    setEditingKey(`${groupName}:${key}`);
    setEditValue(currentValue);
  };

  const handleSave = async (groupName: string, key: string) => {
    setSaving(true);
    await updateConfigEntry(groupName, key, editValue);
    // Optimistic update
    setGroups((prev) =>
      prev.map((g) => {
        if (g.name !== groupName) return g;
        return {
          ...g,
          entries: g.entries.map((e) =>
            e.key === key ? { ...e, value: editValue, updatedAt: new Date().toISOString() } : e,
          ),
        };
      }),
    );
    setEditingKey(null);
    setSaving(false);
  };

  if (!available) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <ServiceUnavailable service="Admin API" endpoint="/api/admin/config" description={reason} />
      </div>
    );
  }

  if (loading) return <SkeletonLoader variant="card" count={3} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Platform Configuration</h1>
          <p className="text-sm text-slate-400 mt-0.5">System-wide configuration management</p>
        </div>
        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-red-500/15 text-red-400 border border-red-500/20">
          production
        </span>
      </div>

      {groups.length === 0 ? (
        <EmptyState title="No configuration" description="No platform configuration has been set up yet." />
      ) : (
        groups.map((group) => (
          <Card key={group.name}>
            <div className="mb-4">
              <h2 className="text-sm font-semibold text-white">{group.name}</h2>
              <p className="text-xs text-slate-500 mt-0.5">{group.description}</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Key</th>
                    <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Value</th>
                    <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Type</th>
                    <th scope="col" className="text-left py-2 pr-4 text-xs font-medium text-slate-500 uppercase tracking-wider">Updated</th>
                    <th scope="col" className="text-right py-2 text-xs font-medium text-slate-500 uppercase tracking-wider">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {group.entries.map((entry) => {
                    const compositeKey = `${group.name}:${entry.key}`;
                    const isEditing = editingKey === compositeKey;

                    return (
                      <tr key={entry.key} className="border-t border-white/[0.04]">
                        <td className="py-2.5 pr-4">
                          <code className="text-xs text-white bg-white/[0.06] px-1.5 py-0.5 rounded">{entry.key}</code>
                          {entry.description && (
                            <p className="text-[10px] text-slate-500 mt-0.5">{entry.description}</p>
                          )}
                        </td>
                        <td className="py-2.5 pr-4">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              className="w-full bg-white/[0.06] border border-red-500/30 rounded px-2 py-1 text-xs text-white focus:outline-none focus:ring-1 focus:ring-red-500/40"
                              autoFocus
                            />
                          ) : (
                            <code className="text-xs text-slate-300 font-mono">{entry.value}</code>
                          )}
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-slate-500">{entry.type}</td>
                        <td className="py-2.5 pr-4 text-xs text-slate-500">{entry.updatedAt}</td>
                        <td className="py-2.5 text-right">
                          {isEditing ? (
                            <div className="flex gap-1 justify-end">
                              <button
                                onClick={() => handleSave(group.name, entry.key)}
                                disabled={saving}
                                className="px-2 py-1 rounded text-xs font-medium bg-green-500/10 text-green-400 hover:bg-green-500/20 transition-colors disabled:opacity-50"
                              >
                                Save
                              </button>
                              <button
                                onClick={() => setEditingKey(null)}
                                className="px-2 py-1 rounded text-xs font-medium bg-white/[0.04] text-slate-400 hover:bg-white/[0.08] transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => handleEdit(group.name, entry.key, entry.value)}
                              className="px-2 py-1 rounded text-xs font-medium bg-white/[0.04] text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors"
                            >
                              Edit
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        ))
      )}
    </div>
  );
}
