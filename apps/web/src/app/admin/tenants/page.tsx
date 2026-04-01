"use client";

import { useEffect, useState, useCallback } from "react";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import EmptyState from "@/components/ui/EmptyState";
import { listTenants } from "@/lib/api/admin-client";
import type { Tenant, PaginatedResult } from "@/lib/api/contracts";

const STATUS_BADGE: Record<string, string> = {
  active: "bg-green-500/15 text-green-400 border-green-500/20",
  trial: "bg-blue-500/15 text-blue-400 border-blue-500/20",
  suspended: "bg-amber-500/15 text-amber-400 border-amber-500/20",
  churned: "bg-slate-500/15 text-slate-400 border-slate-500/20",
};

const RISK_DOT: Record<string, string> = {
  low: "bg-green-500",
  medium: "bg-amber-500",
  high: "bg-red-500",
};

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
  }).format(value);
}

export default function TenantsPage() {
  const [result, setResult] = useState<PaginatedResult<Tenant> | null>(null);
  const [available, setAvailable] = useState(true);
  const [reason, setReason] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [sortCol, setSortCol] = useState<keyof Tenant>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const fetchTenants = useCallback(async () => {
    setLoading(true);
    const res = await listTenants(page, search || undefined);
    setAvailable(res.available);
    setReason(res.reason);
    setResult(res.data);
    setLoading(false);
  }, [page, search]);

  useEffect(() => {
    fetchTenants();
  }, [fetchTenants]);

  const handleSort = (col: keyof Tenant) => {
    if (sortCol === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(col);
      setSortDir("asc");
    }
  };

  const sorted = result?.items
    ? [...result.items].sort((a, b) => {
        const av = a[sortCol];
        const bv = b[sortCol];
        if (typeof av === "string" && typeof bv === "string") {
          return sortDir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
        }
        if (typeof av === "number" && typeof bv === "number") {
          return sortDir === "asc" ? av - bv : bv - av;
        }
        return 0;
      })
    : [];

  if (!available) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <ServiceUnavailable service="Admin API" endpoint="/api/admin/tenants" description={reason} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Tenants</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            {result ? `${result.total} total tenants` : "Loading..."}
          </p>
        </div>
      </div>

      {/* Search bar */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="search"
            placeholder="Search tenants..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.08] text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-red-500/40"
          />
        </div>
      </div>

      {loading ? (
        <SkeletonLoader variant="table-row" count={6} />
      ) : sorted.length === 0 ? (
        <EmptyState
          title="No tenants found"
          description={search ? `No tenants match "${search}"` : "No tenants have been created yet."}
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-white/[0.06]">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-white/[0.02]">
                  {(
                    [
                      ["name", "Name"],
                      ["plan", "Plan"],
                      ["status", "Status"],
                      ["mrr", "MRR"],
                      ["avatarCount", "Avatars"],
                      ["teamSize", "Team Size"],
                      ["riskLevel", "Risk"],
                    ] as [keyof Tenant, string][]
                  ).map(([key, label]) => (
                    <th
                      key={key}
                      scope="col"
                      className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider cursor-pointer hover:text-slate-300 transition-colors select-none"
                      onClick={() => handleSort(key)}
                    >
                      <span className="flex items-center gap-1">
                        {label}
                        {sortCol === key && (
                          <span className="text-red-400">{sortDir === "asc" ? "\u2191" : "\u2193"}</span>
                        )}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.map((tenant) => (
                  <tr
                    key={tenant.id}
                    className="border-t border-white/[0.04] hover:bg-white/[0.03] transition-colors cursor-pointer"
                    onClick={() => (window.location.href = `/admin/tenants/${tenant.id}`)}
                  >
                    <td className="px-4 py-3 text-white font-medium">{tenant.name}</td>
                    <td className="px-4 py-3 text-slate-400 capitalize">{tenant.plan}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${STATUS_BADGE[tenant.status]}`}
                      >
                        {tenant.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-300 font-mono text-xs">{formatCurrency(tenant.mrr)}</td>
                    <td className="px-4 py-3 text-slate-400">{tenant.avatarCount}</td>
                    <td className="px-4 py-3 text-slate-400">{tenant.teamSize}</td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full ${RISK_DOT[tenant.riskLevel]}`}
                          aria-hidden="true"
                        />
                        <span className="text-slate-400 capitalize">{tenant.riskLevel}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {result && result.total > result.pageSize && (
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-500">
                Page {result.page} of {Math.ceil(result.total / result.pageSize)}
              </p>
              <div className="flex gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] text-slate-300 border border-white/[0.08] hover:bg-white/[0.08] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <button
                  disabled={!result.hasMore}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] text-slate-300 border border-white/[0.08] hover:bg-white/[0.08] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
