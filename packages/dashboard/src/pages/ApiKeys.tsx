/**
 * API Keys Page — Interface for API key management.
 *
 * NOTE: This UI requires a backend API to function.  Key creation,
 * revocation, and listing all depend on server-side endpoints that
 * are not yet implemented.  Until a backend is connected, the page
 * displays an honest placeholder explaining what is needed.
 */

import { useState, useCallback } from 'react';

interface ApiKeyDisplay {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  permissions: string[];
  revoked: boolean;
}

function IconPlus() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function IconCopy() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function IconCheck() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function IconShield() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  );
}

function IconAlertTriangle() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

function IconX() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

const PERMISSION_OPTIONS = [
  { id: 'reconstruct', label: 'Reconstruct', desc: 'Create avatar reconstructions' },
  { id: 'conform', label: 'Conform', desc: 'Run conforming pipelines' },
  { id: 'export', label: 'Export', desc: 'Export GLB/VRM assets' },
  { id: 'read', label: 'Read', desc: 'Read-only access to assets' },
];

/**
 * Whether a backend API URL is configured.
 * Set VITE_API_URL (or equivalent) in your environment to connect to
 * the key management backend.  Until configured, the UI will show an
 * honest "backend required" banner.
 */
const BACKEND_API_URL: string | undefined = (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_URL) || undefined;
const isBackendConnected = Boolean(BACKEND_API_URL);

export function ApiKeysPage() {
  const [keys, setKeys] = useState<ApiKeyDisplay[]>([]);
  const [newKeyVisible, setNewKeyVisible] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyPerms, setNewKeyPerms] = useState<string[]>(['reconstruct']);
  const [copied, setCopied] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const handleCreate = useCallback(async () => {
    setCreateError(null);

    if (!isBackendConnected) {
      setCreateError('Cannot create API keys: no backend API is configured. Set VITE_API_URL to connect.');
      setShowCreateModal(false);
      return;
    }

    try {
      const res = await fetch(`${BACKEND_API_URL}/api/keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newKeyName || 'Untitled Key', permissions: newKeyPerms }),
      });

      if (!res.ok) {
        throw new Error(`Server responded with ${res.status}`);
      }

      const { key, display } = await res.json();
      setNewKeyVisible(key); // The raw key, shown only once
      setKeys((prev) => [
        {
          id: display.id,
          name: display.name,
          prefix: display.prefix,
          createdAt: display.createdAt,
          lastUsedAt: null,
          permissions: display.permissions,
          revoked: false,
        },
        ...prev,
      ]);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create API key');
    }

    setShowCreateModal(false);
    setNewKeyName('');
    setNewKeyPerms(['reconstruct']);
  }, [newKeyName, newKeyPerms]);

  const handleRevoke = useCallback(async (id: string) => {
    if (!isBackendConnected) {
      setCreateError('Cannot revoke keys: no backend API is configured.');
      return;
    }

    try {
      const res = await fetch(`${BACKEND_API_URL}/api/keys/${id}/revoke`, { method: 'POST' });
      if (!res.ok) throw new Error(`Server responded with ${res.status}`);
      setKeys((prev) => prev.map((k) => (k.id === id ? { ...k, revoked: true } : k)));
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to revoke key');
    }
  }, []);

  const handleCopy = useCallback((text: string) => {
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, []);

  const togglePerm = (perm: string) => {
    setNewKeyPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const activeKeys = keys.filter((k) => !k.revoked);
  const revokedKeys = keys.filter((k) => k.revoked);

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">API Keys</h1>
          <p className="text-sm text-white/40 mt-1">Manage authentication keys for your projects</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => setShowCreateModal(true)}>
          <IconPlus />
          Create Key
        </button>
      </div>

      {/* Backend not configured banner */}
      {!isBackendConnected && (
        <div className="mb-6 rounded-xl border border-blue-500/30 bg-blue-500/[0.06] p-5">
          <div className="flex items-start gap-3">
            <span className="text-blue-400 mt-0.5">
              <IconShield />
            </span>
            <div>
              <p className="text-sm font-semibold text-blue-300">Backend API not configured</p>
              <p className="text-xs text-blue-400/60 mt-1">
                API key management requires a server-side backend for secure key generation,
                storage, and revocation. Set the <code className="text-blue-300 bg-blue-500/10 px-1.5 py-0.5 rounded text-[11px]">VITE_API_URL</code> environment
                variable to connect this dashboard to your key management service.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Error banner */}
      {createError && (
        <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/[0.06] p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-red-500"><IconAlertTriangle /></span>
              <p className="text-sm text-red-400">{createError}</p>
            </div>
            <button type="button" onClick={() => setCreateError(null)} className="text-red-500/40 hover:text-red-500/70 transition-colors">
              <IconX />
            </button>
          </div>
        </div>
      )}

      {/* New key warning banner */}
      {newKeyVisible && (
        <div className="mb-6 rounded-xl border border-yellow-500/30 bg-yellow-500/[0.06] p-5">
          <div className="flex items-start gap-3 mb-3">
            <span className="text-yellow-500 mt-0.5">
              <IconAlertTriangle />
            </span>
            <div>
              <p className="text-sm font-semibold text-yellow-400">Save your API key now</p>
              <p className="text-xs text-yellow-500/60 mt-0.5">This key will not be shown again. Store it securely.</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <code className="flex-1 text-sm text-emerald-400 bg-black/30 px-4 py-2.5 rounded-lg font-mono tracking-wide">
              {newKeyVisible}
            </code>
            <button
              type="button"
              onClick={() => handleCopy(newKeyVisible)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                copied
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'bg-white/[0.06] text-white/70 hover:text-white hover:bg-white/[0.1] border border-white/10'
              }`}
            >
              {copied ? <IconCheck /> : <IconCopy />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => setNewKeyVisible(null)}
              className="px-4 py-2.5 rounded-lg text-sm font-medium text-white/40 hover:text-white/70 hover:bg-white/[0.06] border border-white/10 transition-all"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Active keys */}
      <div className="glass-panel rounded-xl overflow-hidden mb-6">
        {/* Table header */}
        <div className="flex items-center px-5 py-3 border-b border-white/[0.06] text-[11px] font-semibold text-white/30 uppercase tracking-wider">
          <span className="w-[160px]">Name</span>
          <span className="w-[150px]">Key</span>
          <span className="w-[100px]">Created</span>
          <span className="w-[100px]">Last Used</span>
          <span className="flex-1">Permissions</span>
          <span className="w-[120px] text-right">Actions</span>
        </div>

        {/* Active rows */}
        {activeKeys.length === 0 ? (
          <div className="px-5 py-10 text-center text-white/30 text-sm">
            No active keys. Create one to get started.
          </div>
        ) : (
          activeKeys.map((key) => (
            <div
              key={key.id}
              className="flex items-center px-5 py-3.5 border-b border-white/[0.04] hover:bg-white/[0.02] transition-colors group"
            >
              <span className="w-[160px]">
                <span className="text-[13px] font-medium text-white/90">{key.name}</span>
                <span className="badge badge-green ml-2 text-[10px]">Active</span>
              </span>
              <code className="w-[150px] text-[12px] text-white/35 font-mono">{key.prefix}...****</code>
              <span className="w-[100px] text-[12px] text-white/35">{key.createdAt}</span>
              <span className="w-[100px] text-[12px] text-white/35">{key.lastUsedAt ?? 'Never'}</span>
              <span className="flex-1 flex flex-wrap gap-1.5">
                {key.permissions.map((p) => (
                  <span key={p} className="badge badge-blue text-[10px]">{p}</span>
                ))}
              </span>
              <span className="w-[120px] flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={() => handleCopy(key.prefix + '...****')}
                  className="p-1.5 rounded-md hover:bg-white/[0.08] text-white/40 hover:text-white/70 transition-all"
                  title="Copy key prefix"
                >
                  <IconCopy />
                </button>
                <button
                  type="button"
                  onClick={() => handleRevoke(key.id)}
                  className="btn-danger-outline"
                >
                  Revoke
                </button>
              </span>
            </div>
          ))
        )}

        {/* Revoked keys */}
        {revokedKeys.length > 0 && (
          <>
            <div className="px-5 py-2.5 bg-white/[0.02] border-b border-white/[0.06]">
              <span className="text-[11px] font-semibold text-white/20 uppercase tracking-wider">Revoked</span>
            </div>
            {revokedKeys.map((key) => (
              <div
                key={key.id}
                className="flex items-center px-5 py-3.5 border-b border-white/[0.04] opacity-40"
              >
                <span className="w-[160px]">
                  <span className="text-[13px] font-medium text-white/60 line-through">{key.name}</span>
                  <span className="badge badge-red ml-2 text-[10px]">Revoked</span>
                </span>
                <code className="w-[150px] text-[12px] text-white/25 font-mono">{key.prefix}...****</code>
                <span className="w-[100px] text-[12px] text-white/25">{key.createdAt}</span>
                <span className="w-[100px] text-[12px] text-white/25">{key.lastUsedAt ?? 'Never'}</span>
                <span className="flex-1 flex flex-wrap gap-1.5">
                  {key.permissions.map((p) => (
                    <span key={p} className="text-[10px] text-white/20 bg-white/[0.03] px-2 py-0.5 rounded-full">{p}</span>
                  ))}
                </span>
                <span className="w-[120px]" />
              </div>
            ))}
          </>
        )}
      </div>

      {/* Security note */}
      <div className="flex items-center gap-2 text-white/25 text-xs">
        <IconShield />
        <span>
          {isBackendConnected
            ? 'The raw key is shown only once on creation. Revoked keys are immediately invalid.'
            : 'API key management requires a connected backend. Configure VITE_API_URL to enable.'}
        </span>
      </div>

      {/* Create key modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="glass-panel rounded-2xl p-6 w-full max-w-md mx-4 shadow-2xl border border-white/[0.12]">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-display text-lg font-bold text-white">Create API Key</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg hover:bg-white/[0.08] text-white/40 hover:text-white/70 transition-all"
                title="Close dialog"
                aria-label="Close dialog"
              >
                <IconX />
              </button>
            </div>

            {/* Key name */}
            <div className="mb-5">
              <label className="block text-xs font-medium text-white/50 mb-2">Key Name</label>
              <input
                type="text"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="e.g. Production, CI/CD, Staging"
                className="w-full px-3.5 py-2.5 rounded-lg bg-white/[0.04] border border-white/[0.08] text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/20 transition-all"
              />
            </div>

            {/* Permissions */}
            <div className="mb-6">
              <label className="block text-xs font-medium text-white/50 mb-3">Permissions</label>
              <div className="space-y-2">
                {PERMISSION_OPTIONS.map((perm) => (
                  <label
                    key={perm.id}
                    className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                      newKeyPerms.includes(perm.id)
                        ? 'border-indigo-500/40 bg-indigo-500/[0.08]'
                        : 'border-white/[0.06] hover:border-white/[0.12] bg-white/[0.02]'
                    }`}
                  >
                    <div className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-all ${
                      newKeyPerms.includes(perm.id)
                        ? 'border-indigo-400 bg-indigo-500'
                        : 'border-white/20'
                    }`}>
                      {newKeyPerms.includes(perm.id) && (
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      )}
                    </div>
                    <div>
                      <div className="text-sm font-medium text-white/80">{perm.label}</div>
                      <div className="text-[11px] text-white/30">{perm.desc}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium text-white/50 hover:text-white/70 border border-white/[0.08] hover:border-white/[0.15] transition-all"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreate}
                className="flex-1 btn-primary justify-center"
              >
                Generate Key
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
