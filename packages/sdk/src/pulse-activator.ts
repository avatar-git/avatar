/**
 * Pulse Activator — Client-side activation + server token verification.
 *
 * Handles the lifecycle of linking a Pulse source to the server:
 * 1. Client connects to pulse source (BLE HR, mock)
 * 2. Activator sends consent payload to server (no raw BPM)
 * 3. Server returns a presence token (24h TTL)
 * 4. Activator auto-refreshes before expiry
 * 5. On disconnect, token naturally expires
 */

import type { PulseConsentPayload } from '@morphaze/render';

export interface PulseActivatorConfig {
  /** Server base URL */
  baseUrl: string;
  /** API key for authentication */
  apiKey: string;
  /** Auto-refresh token before expiry. Default true */
  autoRefresh?: boolean;
  /** Refresh margin in ms before expiry. Default 1 hour */
  refreshMarginMs?: number;
}

export type PulseStatus = 'not_linked' | 'linked' | 'expired' | 'error';

export interface PulsePresenceInfo {
  status: PulseStatus;
  sourceType?: string;
  linkedAt?: string;
  expiresAt?: string;
  token?: string;
}

export class PulseActivator {
  private config: Required<PulseActivatorConfig>;
  private token: string | null = null;
  private expiresAt: number = 0;
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;
  private lastPayload: PulseConsentPayload | null = null;

  constructor(config: PulseActivatorConfig) {
    this.config = {
      autoRefresh: true,
      refreshMarginMs: 60 * 60 * 1000, // 1 hour
      ...config,
    };
  }

  /**
   * Link pulse source to server.
   * Call this after PulseEffects.start() with the consent payload.
   */
  async link(payload: PulseConsentPayload): Promise<PulsePresenceInfo> {
    this.lastPayload = payload;

    const res = await fetch(`${this.config.baseUrl}/v1/presence/link`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ message: 'Link failed' }));
      return { status: 'error', sourceType: payload.sourceType };
    }

    const data = await res.json();
    this.token = data.token;
    this.expiresAt = new Date(data.expiresAt).getTime();

    if (this.config.autoRefresh) {
      this._scheduleRefresh();
    }

    return {
      status: 'linked',
      sourceType: data.sourceType,
      expiresAt: data.expiresAt,
      token: data.token,
    };
  }

  /** Check current presence status from server */
  async getStatus(): Promise<PulsePresenceInfo> {
    const res = await fetch(`${this.config.baseUrl}/v1/presence/status`, {
      headers: {
        'Authorization': `Bearer ${this.config.apiKey}`,
      },
    });

    if (!res.ok) {
      return { status: 'error' };
    }

    return res.json();
  }

  /** Unlink — let token expire naturally, clear local state */
  unlink(): void {
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = null;
    }
    this.token = null;
    this.expiresAt = 0;
    this.lastPayload = null;
  }

  /** Whether we have a valid (non-expired) token */
  get isLinked(): boolean {
    return this.token !== null && Date.now() < this.expiresAt;
  }

  /** Current token (for debug/display, not for auth) */
  get currentToken(): string | null {
    return this.isLinked ? this.token : null;
  }

  private _scheduleRefresh(): void {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);

    const timeUntilExpiry = this.expiresAt - Date.now();
    const refreshIn = Math.max(0, timeUntilExpiry - this.config.refreshMarginMs);

    this.refreshTimer = setTimeout(async () => {
      if (this.lastPayload) {
        await this.link(this.lastPayload);
      }
    }, refreshIn);
  }

  /** Cleanup — call when destroying the SDK instance */
  dispose(): void {
    this.unlink();
  }
}
