/**
 * PostMessage communication hook — talks to parent window.
 *
 * Protocol:
 *   iframe → parent: { source: "morphaze-avatar-sdk", eventName, data }
 *   parent → iframe: { source: "morphaze-avatar-sdk-parent", type, ... }
 *
 * Security: validates origin of incoming messages.
 */

import { useCallback, useEffect, useRef } from "react";

interface ParentMessage {
  source: "morphaze-avatar-sdk-parent";
  type: string;
  [key: string]: unknown;
}

export function useParentComms() {
  const parentOriginRef = useRef<string>("*");

  // Detect parent origin from referrer or document.referrer
  useEffect(() => {
    try {
      if (window.parent !== window && document.referrer) {
        parentOriginRef.current = new URL(document.referrer).origin;
      }
    } catch {
      // Cross-origin referrer blocked — use wildcard with caution
      parentOriginRef.current = "*";
    }
  }, []);

  // Send event to parent
  const sendEvent = useCallback(
    (eventName: string, data: unknown) => {
      if (window.parent === window) return; // Not in iframe

      window.parent.postMessage(
        {
          source: "morphaze-avatar-sdk" as const,
          eventName,
          data,
        },
        parentOriginRef.current,
      );
    },
    [],
  );

  // Listen for commands from parent
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const msg = event.data as ParentMessage;
      if (msg?.source !== "morphaze-avatar-sdk-parent") return;

      // Validate origin (if we know the parent origin)
      if (
        parentOriginRef.current !== "*" &&
        event.origin !== parentOriginRef.current
      ) {
        console.warn(
          `[embed] Rejected message from unexpected origin: ${event.origin}`,
        );
        return;
      }

      // Handle parent commands
      switch (msg.type) {
        case "trigger-export":
          // Handled by App component via export button
          break;
        case "set-capture-mode":
          // TODO: dynamically switch capture mode
          break;
        case "preload-models":
          // TODO: trigger model preloading
          break;
      }
    };

    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, []);

  return { sendEvent };
}
