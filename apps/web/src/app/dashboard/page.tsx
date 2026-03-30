"use client";

import { useState, useEffect, useCallback } from "react";

/**
 * Developer Dashboard — Premium Morphaze Console
 *
 * Manage avatar platform projects, API keys, and usage quotas.
 * Designed to feel like a premium developer console (Vercel/Linear quality).
 */

interface Project {
  projectId: string;
  name: string;
  apiKey: string;
  quotaUsed: number;
  quotaLimit: number;
  createdAt: string;
  avatarCount: number;
  lastActive: string;
}

function StatCard({ label, value, subtext, accentColor = "indigo" }: { label: string; value: string | number; subtext?: string; accentColor?: string }) {
  const colorMap: Record<string, string> = {
    indigo: "from-indigo-500/20 to-indigo-500/5 border-indigo-500/20 text-indigo-400",
    cyan: "from-cyan-500/20 to-cyan-500/5 border-cyan-500/20 text-cyan-400",
    emerald: "from-emerald-500/20 to-emerald-500/5 border-emerald-500/20 text-emerald-400",
    amber: "from-amber-500/20 to-amber-500/5 border-amber-500/20 text-amber-400",
  };
  return (
    <div className={`bg-gradient-to-br ${colorMap[accentColor]} border rounded-xl p-5 backdrop-blur-sm`}>
      <p className="text-xs font-medium uppercase tracking-wider text-slate-400 mb-2">{label}</p>
      <p className="text-2xl font-bold text-white">{value}</p>
      {subtext && <p className="text-xs text-slate-500 mt-1">{subtext}</p>}
    </div>
  );
}

export default function DashboardPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [newProjectName, setNewProjectName] = useState("");
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"projects" | "keys" | "usage">("projects");

  const fetchProjects = useCallback(async () => {
    try {
      setProjects([
        {
          projectId: "proj_demo_001",
          name: "Demo App",
          apiKey: "ak_live_xxxxxxxxxxxxxxxxxxxx",
          quotaUsed: 142,
          quotaLimit: 1000,
          createdAt: "2025-12-01T00:00:00Z",
          avatarCount: 142,
          lastActive: "2 hours ago",
        },
        {
          projectId: "proj_prod_002",
          name: "Production",
          apiKey: "ak_live_yyyyyyyyyyyyyyyyyyyy",
          quotaUsed: 847,
          quotaLimit: 1000,
          createdAt: "2025-10-15T00:00:00Z",
          avatarCount: 2431,
          lastActive: "5 minutes ago",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const handleCreateProject = useCallback(async () => {
    if (!newProjectName.trim()) return;
    const project: Project = {
      projectId: `proj_${crypto.randomUUID().slice(0, 8)}`,
      name: newProjectName.trim(),
      apiKey: `ak_live_${crypto.randomUUID().replace(/-/g, "").slice(0, 24)}`,
      quotaUsed: 0,
      quotaLimit: 1000,
      createdAt: new Date().toISOString(),
      avatarCount: 0,
      lastActive: "Just now",
    };
    setProjects((prev) => [...prev, project]);
    setNewProjectName("");
    setShowCreateModal(false);
  }, [newProjectName]);

  const copyKey = (key: string) => {
    navigator.clipboard.writeText(key);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0A0E17] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-slate-400">Loading dashboard...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0E17] text-slate-200">
      {/* Sidebar */}
      <aside className="fixed left-0 top-0 bottom-0 w-64 border-r border-white/5 bg-white/[0.02] backdrop-blur-xl flex flex-col z-40">
        {/* Logo */}
        <div className="px-6 py-5 border-b border-white/5">
          <h1 className="text-lg font-bold bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent">
            Morphaze
          </h1>
          <p className="text-[10px] uppercase tracking-widest text-slate-500 mt-0.5">Developer Console</p>
        </div>

        {/* Org Badge */}
        <div className="px-4 py-3 mx-3 mt-3 rounded-lg bg-white/[0.03] border border-white/5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 flex items-center justify-center text-xs font-bold text-indigo-400">M</div>
            <div>
              <p className="text-xs font-medium text-slate-300">Personal</p>
              <p className="text-[10px] text-slate-500">Free Plan</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-0.5">
          {[
            { id: "projects" as const, label: "Projects", icon: "M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" },
            { id: "keys" as const, label: "API Keys", icon: "M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" },
            { id: "usage" as const, label: "Usage", icon: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${
                activeTab === item.id
                  ? "bg-indigo-500/10 text-indigo-400 border-l-2 border-indigo-500"
                  : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.03]"
              }`}
            >
              <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
              </svg>
              {item.label}
            </button>
          ))}
        </nav>

        {/* Bottom Links */}
        <div className="px-3 py-4 border-t border-white/5 space-y-1">
          <a href="/docs" className="flex items-center gap-3 px-3 py-2 text-sm text-slate-500 hover:text-slate-300 transition-colors rounded-lg">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
            Documentation
          </a>
        </div>
      </aside>

      {/* Main Content */}
      <main className="ml-64 p-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-xl font-semibold text-white">
              {activeTab === "projects" && "Projects"}
              {activeTab === "keys" && "API Keys"}
              {activeTab === "usage" && "Usage Analytics"}
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              {activeTab === "projects" && "Manage your avatar platform projects"}
              {activeTab === "keys" && "Manage API keys and access tokens"}
              {activeTab === "usage" && "Monitor usage, quotas, and performance"}
            </p>
          </div>
          {activeTab === "projects" && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-medium transition-all shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40"
            >
              + New Project
            </button>
          )}
        </div>

        {/* Stats Row */}
        {activeTab === "usage" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <StatCard label="Avatars Created" value="—" subtext="Connect API to view" accentColor="indigo" />
            <StatCard label="API Calls" value="—" subtext="Connect API to view" accentColor="cyan" />
            <StatCard label="Avg Latency" value="—" subtext="Connect API to view" accentColor="emerald" />
            <StatCard label="Success Rate" value="—" subtext="Connect API to view" accentColor="amber" />
          </div>
        )}

        {/* Quota Progress */}
        {activeTab === "usage" && (
          <div className="mb-8 p-5 rounded-xl bg-white/[0.03] border border-white/5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-medium text-slate-300">Monthly Quota</span>
              <span className="text-sm text-slate-400">989 / 1,000 avatars</span>
            </div>
            <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-indigo-500 to-cyan-500 rounded-full transition-all duration-500" style={{ width: "98.9%" }} />
            </div>
            <p className="text-xs text-amber-400 mt-2">Approaching limit — consider upgrading to Pro</p>
          </div>
        )}

        {/* Projects Grid */}
        {activeTab === "projects" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {projects.map((project) => (
              <div
                key={project.projectId}
                className="group p-5 rounded-xl bg-white/[0.03] border border-white/5 hover:border-indigo-500/20 hover:bg-white/[0.05] transition-all duration-200"
              >
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="font-semibold text-white group-hover:text-indigo-300 transition-colors">{project.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono">{project.projectId}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">Active</span>
                </div>

                {/* API Key */}
                <div className="flex items-center gap-2 mb-4">
                  <code className="flex-1 text-xs font-mono bg-black/30 px-3 py-1.5 rounded border border-white/5 text-slate-400 truncate">
                    {project.apiKey.slice(0, 12)}...{project.apiKey.slice(-4)}
                  </code>
                  <button
                    onClick={() => copyKey(project.apiKey)}
                    className="px-2.5 py-1.5 rounded text-xs text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 transition-all"
                  >
                    {copiedKey === project.apiKey ? "Copied!" : "Copy"}
                  </button>
                </div>

                {/* Stats Row */}
                <div className="flex items-center gap-6 text-xs text-slate-400">
                  <span>{project.avatarCount} avatars</span>
                  <span>Active {project.lastActive}</span>
                </div>

                {/* Quota Bar */}
                <div className="mt-3">
                  <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1">
                    <span>Quota</span>
                    <span>{project.quotaUsed} / {project.quotaLimit}</span>
                  </div>
                  <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 to-cyan-500 rounded-full transition-all"
                      style={{ width: `${(project.quotaUsed / project.quotaLimit) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}

            {projects.length === 0 && (
              <div className="col-span-full flex flex-col items-center justify-center py-16 text-center">
                <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 flex items-center justify-center mb-4">
                  <svg className="w-8 h-8 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                </div>
                <h3 className="text-lg font-medium text-white mb-1">No projects yet</h3>
                <p className="text-sm text-slate-400 mb-4">Create your first project to get started with the Morphaze SDK</p>
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-medium transition-all"
                >
                  Create Project
                </button>
              </div>
            )}
          </div>
        )}

        {/* API Keys View */}
        {activeTab === "keys" && (
          <div className="rounded-xl border border-white/5 overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="bg-white/[0.02]">
                  <th className="text-left px-5 py-3 text-xs font-medium uppercase tracking-wider text-slate-500">Name</th>
                  <th className="text-left px-5 py-3 text-xs font-medium uppercase tracking-wider text-slate-500">Key</th>
                  <th className="text-left px-5 py-3 text-xs font-medium uppercase tracking-wider text-slate-500">Status</th>
                  <th className="text-left px-5 py-3 text-xs font-medium uppercase tracking-wider text-slate-500">Created</th>
                  <th className="text-right px-5 py-3 text-xs font-medium uppercase tracking-wider text-slate-500">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {projects.map((p) => (
                  <tr key={p.projectId} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-5 py-4">
                      <span className="text-sm font-medium text-white">{p.name}</span>
                    </td>
                    <td className="px-5 py-4">
                      <code className="text-xs font-mono text-slate-400 bg-black/20 px-2 py-1 rounded">
                        {p.apiKey.slice(0, 12)}...{p.apiKey.slice(-4)}
                      </code>
                    </td>
                    <td className="px-5 py-4">
                      <span className="inline-flex items-center gap-1.5 text-xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        <span className="text-emerald-400">Active</span>
                      </span>
                    </td>
                    <td className="px-5 py-4 text-sm text-slate-400">
                      {new Date(p.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => copyKey(p.apiKey)}
                        className="text-xs text-slate-400 hover:text-white transition-colors mr-3"
                      >
                        {copiedKey === p.apiKey ? "Copied!" : "Copy"}
                      </button>
                      <button className="text-xs text-red-400/60 hover:text-red-400 transition-colors">
                        Revoke
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {/* Create Project Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md mx-4 p-6 rounded-2xl bg-[#0F1420] border border-white/10 shadow-2xl">
            <h3 className="text-lg font-semibold text-white mb-1">Create Project</h3>
            <p className="text-sm text-slate-400 mb-6">Projects contain API keys, avatars, and usage quotas.</p>

            <label className="block text-xs font-medium text-slate-400 uppercase tracking-wider mb-2">
              Project Name
            </label>
            <input
              type="text"
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreateProject()}
              placeholder="My Avatar App"
              autoFocus
              className="w-full px-4 py-3 rounded-lg bg-white/5 border border-white/10 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/25 transition-all"
            />

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2.5 rounded-lg text-sm text-slate-400 hover:text-white bg-white/5 hover:bg-white/10 transition-all"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateProject}
                disabled={!newProjectName.trim()}
                className="px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-indigo-500/25 transition-all"
              >
                Create Project
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
