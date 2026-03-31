/**
 * @morphaze/avatar-sdk — Embeddable Avatar Editor
 *
 * Thin iframe SDK (~50KB) for third-party developers to embed
 * the avatar editor in their own web apps.
 *
 * Architecture: iframe + postMessage (same as Avaturn's @avaturn/sdk)
 *
 * Usage:
 *   import { AvatarEditor } from '@morphaze/avatar-sdk';
 *
 *   const editor = new AvatarEditor({
 *     container: document.getElementById('avatar-editor'),
 *     url: 'https://avatar.vercel.app/embed/avatar-editor',
 *   });
 *
 *   editor.on('load', () => console.log('Editor ready'));
 *   editor.on('export', (data) => {
 *     console.log('Avatar GLB URL:', data.url);
 *     // GLB with 669 MetaHuman blendshapes, 713 joints
 *   });
 */

import type { AvatarSDKMessage, AvatarExportEvent, AvatarErrorEvent } from "./protocol";

export interface AvatarEditorConfig {
  /** Container element to mount the iframe */
  container: HTMLElement;
  /** URL of the avatar editor embed page */
  url: string;
  /** CSS class for the iframe element */
  iframeClassName?: string;
  /** Disable the built-in UI (headless mode for custom UI) */
  disableUi?: boolean;
  /** R2 CDN base URL for model preloading (default: inferred from editor URL) */
  cdnUrl?: string;
  /** Phase 1 model filenames to prefetch before iframe loads */
  prefetchModels?: string[];
}

type EventMap = {
  load: AvatarEditor;
  export: AvatarExportEvent;
  error: AvatarErrorEvent;
};

type EventCallback<T extends keyof EventMap> = (data: EventMap[T]) => void;

export class AvatarEditor {
  private iframe: HTMLIFrameElement | null = null;
  private config: AvatarEditorConfig;
  private listeners: Map<string, Set<EventCallback<keyof EventMap>>> = new Map();
  private messageHandler: ((event: MessageEvent) => void) | null = null;

  constructor(config: AvatarEditorConfig) {
    this.config = config;
    this.injectPreloads();
    this.mount();
  }

  /**
   * Register an event listener.
   *
   * Events:
   *   'load'   — Editor and avatar loaded successfully
   *   'export' — User clicked export / export triggered programmatically
   *   'error'  — An error occurred
   */
  on<T extends keyof EventMap>(event: T, callback: EventCallback<T>): this {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback as EventCallback<keyof EventMap>);
    return this;
  }

  /**
   * Remove an event listener.
   */
  off<T extends keyof EventMap>(event: T, callback: EventCallback<T>): this {
    this.listeners.get(event)?.delete(callback as EventCallback<keyof EventMap>);
    return this;
  }

  /**
   * Programmatically trigger avatar export.
   * Returns a promise that resolves with the export data.
   */
  async export(timeoutMs = 30_000): Promise<AvatarExportEvent> {
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer);
        this.off("export", onExport);
        this.off("error", onError);
      };
      const onExport = (data: AvatarExportEvent) => {
        cleanup();
        resolve(data);
      };
      const onError = (data: AvatarErrorEvent) => {
        cleanup();
        reject(new Error(data.message));
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`Export timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      this.on("export", onExport);
      this.on("error", onError);
      this.sendMessage({ type: "trigger-export" });
    });
  }

  /**
   * Destroy the editor and clean up resources.
   */
  destroy(): void {
    if (this.messageHandler) {
      window.removeEventListener("message", this.messageHandler);
      this.messageHandler = null;
    }
    if (this.iframe) {
      this.iframe.remove();
      this.iframe = null;
    }
    this.listeners.clear();
  }

  /**
   * Inject <link rel="preconnect"> and <link rel="prefetch"> hints
   * into the parent page before the iframe loads. This ensures Phase 1
   * models are in the browser HTTP cache by the time the iframe requests them.
   */
  private injectPreloads(): void {
    if (typeof document === 'undefined') return;

    const cdnUrl = this.config.cdnUrl;
    if (cdnUrl) {
      // Preconnect to R2 CDN (saves DNS + TLS handshake ~100ms)
      const preconnect = document.createElement('link');
      preconnect.rel = 'preconnect';
      preconnect.href = cdnUrl;
      preconnect.crossOrigin = 'anonymous';
      document.head.appendChild(preconnect);
    }

    // Prefetch Phase 1 models (browser downloads during idle time)
    const models = this.config.prefetchModels ?? [];
    for (const model of models) {
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.href = model;
      link.as = 'fetch';
      link.crossOrigin = 'anonymous';
      document.head.appendChild(link);
    }
  }

  private mount(): void {
    // Create iframe
    this.iframe = document.createElement("iframe");
    this.iframe.src = this.buildUrl();
    this.iframe.style.width = "100%";
    this.iframe.style.height = "100%";
    this.iframe.style.border = "none";
    this.iframe.allow = "camera; microphone";

    if (this.config.iframeClassName) {
      this.iframe.className = this.config.iframeClassName;
    }

    this.config.container.appendChild(this.iframe);

    // Listen for postMessage events from iframe
    this.messageHandler = (event: MessageEvent) => {
      // Security: validate origin to prevent cross-origin message spoofing (XSS)
      const expectedOrigin = new URL(this.config.url).origin;
      if (event.origin !== expectedOrigin) return;

      const data = event.data as AvatarSDKMessage;
      if (data?.source !== "morphaze-avatar-sdk") return;

      switch (data.eventName) {
        case "editor.loaded":
          this.emit("load", this);
          break;
        case "avatar.exported":
          this.emit("export", data.data as AvatarExportEvent);
          break;
        case "editor.error":
          this.emit("error", data.data as AvatarErrorEvent);
          break;
      }
    };
    window.addEventListener("message", this.messageHandler);
  }

  private buildUrl(): string {
    const url = new URL(this.config.url);
    if (this.config.disableUi) {
      url.searchParams.set("headless", "true");
    }
    return url.toString();
  }

  private sendMessage(message: Record<string, unknown>): void {
    // Security: target specific origin instead of wildcard to prevent data leakage
    const targetOrigin = new URL(this.config.url).origin;
    this.iframe?.contentWindow?.postMessage(
      { source: "morphaze-avatar-sdk-parent", ...message },
      targetOrigin,
    );
  }

  private emit<T extends keyof EventMap>(event: T, data: EventMap[T]): void {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      for (const cb of callbacks) {
        cb(data);
      }
    }
  }
}
