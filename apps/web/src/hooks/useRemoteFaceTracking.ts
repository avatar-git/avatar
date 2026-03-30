/**
 * useRemoteFaceTracking — Receives face tracking data over WebSocket.
 *
 * This is the server-relay path for remote tracking apps:
 *   iOS ARKit app -> WebSocket (livelink_face) -> server broadcasts (face_update) -> this hook -> avatar
 *
 * The server (packages/server/src/api/websocket.ts) handles:
 *   - 'livelink_face' messages from the sender (ARKit app)
 *   - Broadcasts 'face_update' to all session viewers
 *
 * This hook listens for 'face_update' messages and exposes the same
 * FaceTrackingFrame interface as useFaceTracking for seamless swapping.
 */

import { useRef, useState, useCallback, useEffect } from "react";
import type { FaceTrackingFrame } from "./useFaceTracking";

export interface RemoteFaceTrackingOptions {
  /** WebSocket server URL (e.g. "wss://api.morphaze.com/v1/ws") */
  wsUrl: string;
  /** API token for authentication */
  token: string;
  /** Session ID to join */
  sessionId: string;
}

export interface RemoteFaceTrackingState {
  /** Connect to the WebSocket server and start receiving face updates. */
  connect: () => void;
  /** Disconnect from the server. */
  disconnect: () => void;
  /** Whether we're connected and receiving data */
  isConnected: boolean;
  /** The most recent tracking frame from the remote sender */
  currentFrame: FaceTrackingFrame | null;
  /** Error message if connection failed */
  error: string | null;
}

export function useRemoteFaceTracking(
  options: RemoteFaceTrackingOptions
): RemoteFaceTrackingState {
  const [isConnected, setIsConnected] = useState(false);
  const [currentFrame, setCurrentFrame] = useState<FaceTrackingFrame | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const connect = useCallback(() => {
    if (wsRef.current) return;

    try {
      setError(null);
      const url = `${options.wsUrl}?token=${encodeURIComponent(options.token)}&sessionId=${encodeURIComponent(options.sessionId)}`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "face_update" && msg.data) {
            // Server broadcasts: { type: 'face_update', data: { weights, timestamp } }
            const weights: Record<string, number> = msg.data.weights ?? {};
            const frame: FaceTrackingFrame = {
              blendshapes: weights,
              headRotation: msg.data.headRotation ?? { pitch: 0, yaw: 0, roll: 0 },
              confidence: msg.data.confidence ?? 1.0,
              timestamp: msg.data.timestamp ?? performance.now(),
            };
            setCurrentFrame(frame);
          }
        } catch {
          // Ignore malformed messages
        }
      };

      ws.onerror = () => {
        setError("WebSocket connection error");
      };

      ws.onclose = () => {
        setIsConnected(false);
        wsRef.current = null;
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect");
    }
  }, [options.wsUrl, options.token, options.sessionId]);

  const disconnect = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsConnected(false);
    setCurrentFrame(null);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  return {
    connect,
    disconnect,
    isConnected,
    currentFrame,
    error,
  };
}
