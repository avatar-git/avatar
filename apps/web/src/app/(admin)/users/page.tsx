"use client";

import { useEffect, useState, useCallback } from "react";
import Card from "@/components/ui/Card";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import SkeletonLoader from "@/components/ui/SkeletonLoader";
import EmptyState from "@/components/ui/EmptyState";
import { listUsers, toggleUserStatus, type AdminUser } from "@/lib/api/admin-client";
import type { PaginatedResult } from "@/lib/api/contracts";

const ROLE_BADGE: Record<string, string> = {
  owner: "bg-amber-500/15 text-amber-400 border-amber-500/20",
  admin: "bg-red-500/15 text-red-400 border-red-500/20",
  member: "bg-blue-500/15 text-blue-400 border-blue-500/20",
  viewer: "bg-slate-500/15 text-slate-400 border-slate-500/20",
};

export default function UsersPage() {
  const [result, setResult] = useState<PaginatedResult<AdminUser> | null>(null);
  const [available, setAvailable] = useState(true);
  const [reason, setReason] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [toggling, setToggling] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    const res = await listUsers(page, search || undefined);
    setAvailable(res.available);
    setReason(res.reason);
    setResult(res.data);
    setLoading(false);
  }, [page, search]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleToggle = async (user: AdminUser) => {
    setToggling(user.id);
    const newStatus = user.status === "active" ? "disabled" : "active";
    await toggleUserStatus(user.id, newStatus);
    // Optimistic update
    setResult((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map((u) =>
          u.id === user.id ? { ...u, status: newStatus } : u,
        ),
      };
    });
    setToggling(null);
  };

  if (!available) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <ServiceUnavailable service="Admin API" endpoint="/api/admin/users" description={reason} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">User Management</h1>
        <p className="text-sm text-slate-400 mt-0.5">
          {result ? `${result.total} total users` : "Loading..."}
        </p>
      </div>

      <div className="relative max-w-sm">
        <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          type="search"
          placeholder="Search by name or email..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="w-full pl-9 pr-3 py-2 rounded-lg bg-white/[0.04] border border-white/[0.08] text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-red-500/40"
        />
      </div>

      {loading ? (
        <SkeletonLoader variant="table-row" count={8} />
      ) : !result || result.items.length === 0 ? (
        <EmptyState title="No users found" description={search ? `No users match "${search}"` : "No users exist yet."} />
      ) : (
        <>
          <Card padding="sm">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Name</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Email</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Tenant</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Role</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Last Active</th>
                    <th scope="col" className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
                    <th scope="col" className="text-center px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wider">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {result.items.map((user) => (
                    <tr key={user.id} className="border-t border-white/[0.04] hover:bg-white/[0.02]">
                      <td className="px-4 py-3 text-white font-medium">{user.name}</td>
                      <td className="px-4 py-3 text-slate-400 text-xs">{user.email}</td>
                      <td className="px-4 py-3">
                        <a href={`/admin/tenants/${user.tenantId}`} className="text-slate-400 hover:text-red-400 transition-colors">
                          {user.tenantName}
                        </a>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${ROLE_BADGE[user.role]}`}>
                          {user.role}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500 text-xs">{user.lastActiveAt}</td>
                      <td className="px-4 py-3">
                        <span className={`flex items-center gap-2`}>
                          <span className={`w-2 h-2 rounded-full ${user.status === "active" ? "bg-green-500" : "bg-slate-500"}`} aria-hidden="true" />
                          <span className={`text-xs capitalize ${user.status === "active" ? "text-green-400" : "text-slate-500"}`}>{user.status}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => handleToggle(user)}
                          disabled={toggling === user.id}
                          className={`px-2 py-1 rounded text-xs font-medium transition-colors disabled:opacity-50 ${
                            user.status === "active"
                              ? "bg-red-500/10 text-red-400 hover:bg-red-500/20"
                              : "bg-green-500/10 text-green-400 hover:bg-green-500/20"
                          }`}
                        >
                          {user.status === "active" ? "Disable" : "Enable"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {result.total > result.pageSize && (
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-500">Page {result.page} of {Math.ceil(result.total / result.pageSize)}</p>
              <div className="flex gap-2">
                <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] text-slate-300 border border-white/[0.08] hover:bg-white/[0.08] transition-colors disabled:opacity-40 disabled:cursor-not-allowed">Previous</button>
                <button disabled={!result.hasMore} onClick={() => setPage((p) => p + 1)} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] text-slate-300 border border-white/[0.08] hover:bg-white/[0.08] transition-colors disabled:opacity-40 disabled:cursor-not-allowed">Next</button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
