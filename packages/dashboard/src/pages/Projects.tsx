/**
 * Projects Page — Create, manage, and configure SDK projects.
 *
 * Each project has:
 *   - API access token
 *   - Domain binding (for embed widget origin validation)
 *   - Output tier configuration
 *   - Branding settings (logo, colors)
 *   - Webhook endpoints
 */

import { useState } from 'react';

interface Project {
  id: string;
  name: string;
  description: string;
  domain: string;
  tier: string;
  apiKeyPrefix: string;
  avatarsCreated: number;
  apiCalls: number;
  lastActive: string;
  createdAt: string;
}

const MOCK_PROJECTS: Project[] = [
  {
    id: '1',
    name: 'Production App',
    description: 'Main production avatar generation pipeline',
    domain: 'app.example.com',
    tier: 'Pro',
    apiKeyPrefix: 'ak_live_f8a2',
    avatarsCreated: 847,
    apiCalls: 12450,
    lastActive: '2 hours ago',
    createdAt: '2026-01-15',
  },
  {
    id: '2',
    name: 'Staging Environment',
    description: 'Pre-production testing and QA',
    domain: 'staging.example.com',
    tier: 'Pro',
    apiKeyPrefix: 'ak_test_9b3c',
    avatarsCreated: 124,
    apiCalls: 3200,
    lastActive: '1 day ago',
    createdAt: '2026-02-01',
  },
  {
    id: '3',
    name: 'Unity Game Demo',
    description: 'Avatar integration for Unity game prototype',
    domain: '',
    tier: 'Free',
    apiKeyPrefix: 'ak_test_4e1d',
    avatarsCreated: 38,
    apiCalls: 560,
    lastActive: '5 days ago',
    createdAt: '2026-03-10',
  },
];

function IconPlus() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function IconGlobe() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}

function IconUsers() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function IconActivity() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
    </svg>
  );
}

function IconClock() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function IconSettings() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function IconKey() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
    </svg>
  );
}

function IconTrash() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  );
}

function IconBox() {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" className="text-white/20">
      <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
      <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
      <line x1="12" y1="22.08" x2="12" y2="12" />
    </svg>
  );
}

export function ProjectsPage() {
  const [projects] = useState<Project[]>(MOCK_PROJECTS);
  const [showEmpty] = useState(false);

  const displayProjects = showEmpty ? [] : projects;

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Projects</h1>
          <p className="text-sm text-white/40 mt-1">Manage your avatar generation projects</p>
        </div>
        <button type="button" className="btn-primary">
          <IconPlus />
          New Project
        </button>
      </div>

      {/* Project grid */}
      {displayProjects.length === 0 ? (
        /* Empty state */
        <div className="glass-panel rounded-2xl p-16 text-center">
          <div className="flex justify-center mb-5">
            <IconBox />
          </div>
          <h3 className="text-lg font-semibold text-white/80 mb-2">No projects yet</h3>
          <p className="text-sm text-white/30 mb-6 max-w-md mx-auto">
            Create your first project to start generating avatars with the Morphaze SDK.
          </p>
          <button type="button" className="btn-primary">
            <IconPlus />
            Create your first project
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {displayProjects.map((project) => (
            <div
              key={project.id}
              className="glass-panel-hover rounded-xl p-5 group cursor-pointer"
            >
              {/* Project header */}
              <div className="flex items-start justify-between mb-3">
                <div className="flex-1 min-w-0">
                  <h3 className="text-[15px] font-semibold text-white group-hover:text-indigo-300 transition-colors truncate">
                    {project.name}
                  </h3>
                  <p className="text-xs text-white/35 mt-0.5 truncate">{project.description}</p>
                </div>
                <span className={`badge ml-3 ${project.tier === 'Pro' ? 'badge-blue' : 'badge-cyan'}`}>
                  {project.tier}
                </span>
              </div>

              {/* Domain */}
              {project.domain && (
                <div className="flex items-center gap-1.5 mb-4 text-white/40">
                  <IconGlobe />
                  <span className="text-xs">{project.domain}</span>
                </div>
              )}

              {/* Stats row */}
              <div className="flex items-center gap-4 mb-4 py-3 border-t border-b border-white/[0.06]">
                <div className="flex items-center gap-1.5 text-white/50">
                  <IconUsers />
                  <span className="text-xs font-medium">{project.avatarsCreated.toLocaleString()}</span>
                  <span className="text-[10px] text-white/30">avatars</span>
                </div>
                <div className="flex items-center gap-1.5 text-white/50">
                  <IconActivity />
                  <span className="text-xs font-medium">{project.apiCalls.toLocaleString()}</span>
                  <span className="text-[10px] text-white/30">calls</span>
                </div>
                <div className="flex items-center gap-1.5 text-white/50 ml-auto">
                  <IconClock />
                  <span className="text-[11px]">{project.lastActive}</span>
                </div>
              </div>

              {/* API key preview */}
              <div className="flex items-center gap-2 mb-4">
                <code className="flex-1 text-[11px] text-white/30 bg-white/[0.03] px-2.5 py-1.5 rounded-md font-mono">
                  {project.apiKeyPrefix}...****
                </code>
                <button
                  type="button"
                  className="p-1.5 rounded-md hover:bg-white/[0.06] text-white/30 hover:text-white/60 transition-all"
                  title="Copy key prefix"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                </button>
              </div>

              {/* Quick actions */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium text-white/40 hover:text-white/70 hover:bg-white/[0.06] transition-all"
                >
                  <IconSettings />
                  Settings
                </button>
                <button
                  type="button"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium text-white/40 hover:text-white/70 hover:bg-white/[0.06] transition-all"
                >
                  <IconKey />
                  View Keys
                </button>
                <button
                  type="button"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium text-red-400/60 hover:text-red-400 hover:bg-red-400/10 transition-all ml-auto"
                >
                  <IconTrash />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
