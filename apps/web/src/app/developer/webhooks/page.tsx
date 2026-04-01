"use client";

import { useEffect, useState, useCallback } from "react";
import {
  listWebhooks,
  createWebhook,
  deleteWebhook,
  testWebhook,
  listWebhookDeliveries,
  type WebhookDelivery,
} from "@/lib/api/developer-client";
import type { Webhook } from "@/lib/api/contracts";
import Card from "@/components/ui/Card";
import StatusBadge from "@/components/ui/StatusBadge";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import EmptyState from "@/components/ui/EmptyState";
import SkeletonLoader from "@/components/ui/SkeletonLoader";

const AVAILABLE_EVENTS = [
  "avatar.created",
  "avatar.processing.started",
  "avatar.processing.completed",
  "avatar.processing.failed",
  "avatar.exported",
  "project.created",
  "api_key.created",
  "api_key.revoked",
];

export default function WebhooksPage() {
  const [webhooks, setWebhooks] = useState<Webhook[] | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newUrl, setNewUrl] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ id: string; delivered: boolean; statusCode: number } | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);

  const load = useCallback(() => {
    setLoading(true);
    listWebhooks().then((res) => {
      if (res.available && res.data) {
        setWebhooks(res.data);
        setUnavailable(null);
      } else {
        setUnavailable(res.reason ?? "Unknown error");
      }
      setLoading(false);
    });
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async () => {
    if (!newUrl.trim() || selectedEvents.length === 0) return;
    setCreating(true);
    await createWebhook(newUrl.trim(), selectedEvents);
    setCreating(false);
    setNewUrl("");
    setSelectedEvents([]);
    setShowCreate(false);
    load();
  };

  const handleTest = async (id: string) => {
    setTestingId(id);
    const res = await testWebhook(id);
    setTestingId(null);
    if (res.available && res.data) {
      setTestResult({ id, ...res.data });
    }
  };

  const handleDelete = async (id: string) => {
    await deleteWebhook(id);
    load();
  };

  const toggleExpand = async (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    const res = await listWebhookDeliveries(id);
    if (res.available && res.data) {
      setDeliveries(res.data);
    } else {
      setDeliveries([]);
    }
  };

  const toggleEvent = (event: string) => {
    setSelectedEvents((prev) =>
      prev.includes(event) ? prev.filter((e) => e !== event) : [...prev, event]
    );
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Webhooks</h1>
          <p className="text-slate-400 text-sm mt-1">Receive real-time event notifications via HTTP callbacks.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-accent-primary hover:bg-accent-primary/80 transition-colors focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
        >
          Add Webhook
        </button>
      </div>

      {/* Create form */}
      {showCreate && (
        <Card>
          <p className="text-white text-sm font-medium mb-3">New Webhook</p>
          <div className="space-y-4">
            <input
              type="url"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="https://your-server.com/webhooks/morphaze"
              className="w-full bg-white/[0.04] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
              autoFocus
            />
            <div>
              <p className="text-xs text-slate-400 mb-2">Events</p>
              <div className="flex flex-wrap gap-2">
                {AVAILABLE_EVENTS.map((event) => (
                  <button
                    key={event}
                    type="button"
                    onClick={() => toggleEvent(event)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-accent-primary/40 ${
                      selectedEvents.includes(event)
                        ? "bg-accent-primary text-white"
                        : "bg-white/[0.04] text-slate-400 hover:text-white hover:bg-white/[0.08]"
                    }`}
                  >
                    {event}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleCreate}
                disabled={creating || !newUrl.trim() || selectedEvents.length === 0}
                className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-accent-primary hover:bg-accent-primary/80 transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
              >
                {creating ? "Creating..." : "Create Webhook"}
              </button>
              <button
                type="button"
                onClick={() => { setShowCreate(false); setNewUrl(""); setSelectedEvents([]); }}
                className="px-4 py-2 rounded-lg text-sm text-slate-400 hover:text-white hover:bg-white/[0.04] transition-colors focus:outline-none"
              >
                Cancel
              </button>
            </div>
          </div>
        </Card>
      )}

      {loading && <SkeletonLoader variant="card" count={3} />}

      {!loading && unavailable && (
        <ServiceUnavailable
          service="Webhooks API"
          endpoint="/api/developer/webhooks"
          description={unavailable}
        />
      )}

      {!loading && webhooks && webhooks.length === 0 && (
        <EmptyState
          title="No webhooks configured"
          description="Add a webhook to receive event notifications when avatars are created, processed, or exported."
          action={{ label: "Add Webhook", onClick: () => setShowCreate(true) }}
        />
      )}

      {!loading && webhooks && webhooks.length > 0 && (
        <div className="space-y-4">
          {webhooks.map((wh) => (
            <Card key={wh.id}>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <code className="text-sm text-white break-all">{wh.url}</code>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {wh.events.map((ev) => (
                      <span key={ev} className="px-2 py-0.5 rounded text-[10px] bg-white/[0.04] text-slate-400">
                        {ev}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-4 mt-3">
                    <StatusBadge
                      status={wh.status === "active" ? "active" : "inactive"}
                      label={wh.status}
                      size="sm"
                    />
                    <span className="text-xs text-slate-400">
                      {(wh.deliverySuccessRate * 100).toFixed(0)}% delivery success
                    </span>
                  </div>
                  {/* Test result */}
                  {testResult && testResult.id === wh.id && (
                    <p className={`text-xs mt-2 ${testResult.delivered ? "text-green-400" : "text-red-400"}`}>
                      Test: {testResult.delivered ? "Delivered" : "Failed"} (HTTP {testResult.statusCode})
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleTest(wh.id)}
                    disabled={testingId === wh.id}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 bg-white/[0.04] hover:bg-white/[0.08] transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
                  >
                    {testingId === wh.id ? "Sending..." : "Test"}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleExpand(wh.id)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 bg-white/[0.04] hover:bg-white/[0.08] transition-colors focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
                  >
                    {expandedId === wh.id ? "Hide Log" : "Delivery Log"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(wh.id)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-red-400 bg-white/[0.04] hover:bg-red-500/10 transition-colors focus:outline-none focus:ring-2 focus:ring-red-500/40"
                  >
                    Delete
                  </button>
                </div>
              </div>

              {/* Delivery log */}
              {expandedId === wh.id && (
                <div className="mt-4 pt-4 border-t border-white/[0.06]">
                  {deliveries.length === 0 ? (
                    <p className="text-xs text-slate-500">No deliveries recorded.</p>
                  ) : (
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-white/[0.06]">
                          <th className="text-[10px] font-medium text-slate-500 uppercase py-2 px-2">Event</th>
                          <th className="text-[10px] font-medium text-slate-500 uppercase py-2 px-2">Status</th>
                          <th className="text-[10px] font-medium text-slate-500 uppercase py-2 px-2">HTTP</th>
                          <th className="text-[10px] font-medium text-slate-500 uppercase py-2 px-2">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.04]">
                        {deliveries.map((d) => (
                          <tr key={d.id}>
                            <td className="py-2 px-2 text-xs text-slate-300">{d.event}</td>
                            <td className="py-2 px-2">
                              <span className={`w-1.5 h-1.5 inline-block rounded-full ${d.success ? "bg-green-500" : "bg-red-500"}`} />
                            </td>
                            <td className="py-2 px-2 text-xs text-slate-400">{d.statusCode}</td>
                            <td className="py-2 px-2 text-xs text-slate-500">{new Date(d.timestamp).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
