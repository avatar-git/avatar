"use client";

import { useEffect, useState, useCallback } from "react";
import { listProjects, createProject } from "@/lib/api/developer-client";
import type { Project } from "@/lib/api/contracts";
import Card from "@/components/ui/Card";
import StatusBadge from "@/components/ui/StatusBadge";
import ServiceUnavailable from "@/components/ui/ServiceUnavailable";
import EmptyState from "@/components/ui/EmptyState";
import SkeletonLoader from "@/components/ui/SkeletonLoader";

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    listProjects().then((res) => {
      if (res.available && res.data) {
        setProjects(res.data);
        setUnavailable(null);
      } else {
        setUnavailable(res.reason ?? "Unknown error");
      }
      setLoading(false);
    });
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setCreating(true);
    const res = await createProject(newName.trim());
    setCreating(false);
    if (res.available) {
      setNewName("");
      setShowCreate(false);
      load();
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Projects</h1>
          <p className="text-slate-400 text-sm mt-1">Manage your Morphaze projects and their API keys.</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-accent-primary hover:bg-accent-primary/80 transition-colors focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
        >
          Create Project
        </button>
      </div>

      {/* Create modal */}
      {showCreate && (
        <Card>
          <p className="text-white text-sm font-medium mb-3">New Project</p>
          <div className="flex gap-3">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Project name"
              className="flex-1 bg-white/[0.04] border border-white/[0.1] rounded-lg px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
              autoFocus
            />
            <button
              type="button"
              onClick={handleCreate}
              disabled={creating || !newName.trim()}
              className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-accent-primary hover:bg-accent-primary/80 transition-colors disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-accent-primary/40"
            >
              {creating ? "Creating..." : "Create"}
            </button>
            <button
              type="button"
              onClick={() => { setShowCreate(false); setNewName(""); }}
              className="px-4 py-2 rounded-lg text-sm text-slate-400 hover:text-white hover:bg-white/[0.04] transition-colors focus:outline-none"
            >
              Cancel
            </button>
          </div>
        </Card>
      )}

      {loading && <SkeletonLoader variant="table-row" count={5} />}

      {!loading && unavailable && (
        <ServiceUnavailable
          service="Projects API"
          endpoint="/api/developer/projects"
          description={unavailable}
        />
      )}

      {!loading && projects && projects.length === 0 && (
        <EmptyState
          title="No projects yet"
          description="Create your first project to get an API key and start building."
          action={{ label: "Create Project", onClick: () => setShowCreate(true) }}
        />
      )}

      {!loading && projects && projects.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-white/[0.06]">
                <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Name</th>
                <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">API Key</th>
                <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Avatars</th>
                <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Status</th>
                <th className="text-xs font-medium text-slate-400 uppercase tracking-wider py-3 px-4">Last Active</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {projects.map((project) => (
                <tr key={project.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-3 px-4">
                    <a
                      href={`/developer/projects/${project.id}`}
                      className="text-sm font-medium text-white hover:text-accent-primary transition-colors"
                    >
                      {project.name}
                    </a>
                  </td>
                  <td className="py-3 px-4">
                    <code className="text-xs bg-white/[0.04] px-2 py-0.5 rounded text-slate-300">
                      {project.apiKeyPrefix}...
                    </code>
                  </td>
                  <td className="py-3 px-4 text-sm text-slate-300">{project.avatarCount}</td>
                  <td className="py-3 px-4">
                    <StatusBadge
                      status={project.status === "active" ? "active" : "inactive"}
                      label={project.status}
                      size="sm"
                    />
                  </td>
                  <td className="py-3 px-4 text-sm text-slate-400">
                    {new Date(project.createdAt).toLocaleDateString()}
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
