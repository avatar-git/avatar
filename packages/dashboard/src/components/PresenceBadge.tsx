/**
 * Presence Badge — Dashboard component showing Pulse link status.
 *
 * States:
 *   - "Pulse Linked"   (green)  — Active bio-source connected
 *   - "Pulse Expired"  (amber)  — Token expired, needs re-link
 *   - "Not Linked"     (gray)   — No pulse source configured
 *
 * NOTE: Badge says "Pulse Linked", NOT "Verified Human".
 * This is a bio-reactive presence indicator, not an identity claim.
 */

import { useState, useEffect } from 'react';

type PulseStatus = 'linked' | 'expired' | 'not_linked' | 'loading' | 'error';

interface PresenceBadgeProps {
  /** Server base URL for status check */
  baseUrl: string;
  /** API key for auth */
  apiKey: string;
  /** Poll interval in ms. Default 30000 (30s) */
  pollInterval?: number;
  /** Optional class name */
  className?: string;
}

const STATUS_CONFIG: Record<PulseStatus, { label: string; color: string; bg: string; dot: string }> = {
  linked:     { label: 'Pulse Linked',  color: '#10b981', bg: '#ecfdf5', dot: '#10b981' },
  expired:    { label: 'Pulse Expired', color: '#f59e0b', bg: '#fffbeb', dot: '#f59e0b' },
  not_linked: { label: 'Not Linked',    color: '#6b7280', bg: '#f3f4f6', dot: '#9ca3af' },
  loading:    { label: 'Checking...',   color: '#6b7280', bg: '#f3f4f6', dot: '#9ca3af' },
  error:      { label: 'Unavailable',   color: '#ef4444', bg: '#fef2f2', dot: '#ef4444' },
};

export function PresenceBadge({ baseUrl, apiKey, pollInterval = 30000, className }: PresenceBadgeProps) {
  const [status, setStatus] = useState<PulseStatus>('loading');
  const [sourceType, setSourceType] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function fetchStatus() {
      try {
        const res = await fetch(`${baseUrl}/v1/presence/status`, {
          headers: { 'Authorization': `Bearer ${apiKey}` },
        });
        if (!res.ok) {
          if (mounted) setStatus('error');
          return;
        }
        const data = await res.json();
        if (!mounted) return;
        setStatus(data.status ?? 'not_linked');
        setSourceType(data.sourceType ?? null);
        setExpiresAt(data.expiresAt ?? null);
      } catch {
        if (mounted) setStatus('error');
      }
    }

    fetchStatus();
    const interval = setInterval(fetchStatus, pollInterval);
    return () => { mounted = false; clearInterval(interval); };
  }, [baseUrl, apiKey, pollInterval]);

  const cfg = STATUS_CONFIG[status];

  return (
    <div
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        padding: '6px 14px',
        borderRadius: 20,
        backgroundColor: cfg.bg,
        fontSize: 13,
        fontWeight: 500,
        color: cfg.color,
        border: `1px solid ${cfg.color}22`,
        transition: 'all 0.3s ease',
      }}
    >
      {/* Animated dot for linked state */}
      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          backgroundColor: cfg.dot,
          animation: status === 'linked' ? 'pulse-dot 2s ease-in-out infinite' : 'none',
        }}
      />
      <span>{cfg.label}</span>
      {sourceType && status === 'linked' && (
        <span style={{ fontSize: 11, opacity: 0.7, textTransform: 'capitalize' }}>
          ({sourceType.replace('-', ' ')})
        </span>
      )}
      {expiresAt && status === 'linked' && (
        <span style={{ fontSize: 11, opacity: 0.5 }}>
          expires {new Date(expiresAt).toLocaleDateString()}
        </span>
      )}

      {/* Keyframe animation injected via style tag */}
      <style>{`
        @keyframes pulse-dot {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.5; transform: scale(1.3); }
        }
      `}</style>
    </div>
  );
}
