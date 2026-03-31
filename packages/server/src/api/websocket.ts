/**
 * WebSocket Endpoint — Real-time bidirectional avatar streaming.
 *
 * Handles:
 *   1. Live Link Face streaming (ARKit 52 blendshapes at 60fps)
 *   2. Job progress push (replaces SSE for persistent connections)
 *   3. Biometric heartbeat bridge (BPM → breathing sync)
 *
 * Protocol: JSON messages with { type, data } structure.
 *
 * Wiring: Express server + ws library (not Socket.IO — lighter, standard)
 * Reference: https://github.com/websockets/ws
 */

import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';
import { requireApiKey, type AuthenticatedRequest } from '../middleware/auth.js';
import { generateCorrelationId } from '../lib/event-context.js';
import { handleAudioStreamMessage, removeStreamState } from './audio-stream.js';
import {
  handleMobileCaptureMessage,
  registerMobileSession,
  removeMobileClient,
  mobileSessions,
} from './mobile-capture-ws.js';

interface WSClient {
  ws: WebSocket;
  orgId: string;
  sessionId: string;
  correlationId: string;
  connectedAt: number;
}

const clients = new Map<string, WSClient>();

export function attachWebSocketServer(server: Server): WebSocketServer {
  const wss = new WebSocketServer({
    server,
    path: '/v1/ws',
    // Auth via query param (WebSocket doesn't support custom headers on connect)
    verifyClient: (info, callback) => {
      const url = new URL(info.req.url ?? '', 'http://localhost');
      const token = url.searchParams.get('token');
      if (!token || !token.startsWith('ak_')) {
        callback(false, 401, 'Unauthorized');
        return;
      }
      // Attach orgId for downstream use
      (info.req as any).orgId = token.startsWith('ak_live_') ? token.slice(8, 16) : 'default';
      callback(true);
    },
  });

  wss.on('connection', (ws, req) => {
    const correlationId = generateCorrelationId();
    const orgId = (req as any).orgId ?? 'anonymous';
    const url = new URL(req.url ?? '', 'http://localhost');
    const sessionId = url.searchParams.get('sessionId') ?? correlationId;

    const client: WSClient = {
      ws,
      orgId,
      sessionId,
      correlationId,
      connectedAt: Date.now(),
    };

    clients.set(correlationId, client);
    console.log(`[WS] Client connected: ${orgId} (session=${sessionId})`);

    // Send welcome
    ws.send(JSON.stringify({
      type: 'connected',
      data: { correlationId, sessionId },
    }));

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        handleMessage(client, msg);
      } catch {
        ws.send(JSON.stringify({ type: 'error', data: { message: 'Invalid JSON' } }));
      }
    });

    ws.on('close', () => {
      clients.delete(correlationId);
      removeStreamState(correlationId);
      removeMobileClient(ws);
      console.log(`[WS] Client disconnected: ${orgId}`);
    });

    // Ping/pong heartbeat every 30s
    const pingInterval = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      } else {
        clearInterval(pingInterval);
      }
    }, 30_000);

    ws.on('close', () => clearInterval(pingInterval));
  });

  console.log(`[WS] WebSocket server attached at /v1/ws`);
  return wss;
}

async function handleMessage(client: WSClient, msg: { type: string; data: any }): Promise<void> {
  // Delegate audio streaming messages (audio_chunk, audio_stream_config)
  if (msg.type.startsWith('audio_')) {
    const handled = await handleAudioStreamMessage(client.ws, client.correlationId, msg);
    if (handled) return;
  }

  // Delegate mobile capture messages (mobile_connect, mobile_frame, etc.)
  if (msg.type.startsWith('mobile_') || msg.type === 'mobile_capture_join') {
    const handled = handleMobileCaptureMessage(client.ws, msg, mobileSessions);
    if (handled) return;
  }

  switch (msg.type) {
    case 'livelink_face': {
      // ARKit 52 blendshape weights at 60fps
      // Forward to any connected viewers for this session
      broadcastToSession(client.sessionId, {
        type: 'face_update',
        data: msg.data, // { weights: Record<string, number>, timestamp: number }
      }, client.correlationId);
      break;
    }

    case 'biometric_heartbeat': {
      // BPM from Apple Watch / HealthKit
      broadcastToSession(client.sessionId, {
        type: 'heartbeat_update',
        data: { bpm: msg.data.bpm, timestamp: Date.now() },
      }, client.correlationId);
      break;
    }

    case 'ping': {
      client.ws.send(JSON.stringify({ type: 'pong', data: { timestamp: Date.now() } }));
      break;
    }

    default:
      client.ws.send(JSON.stringify({
        type: 'error',
        data: { message: `Unknown message type: ${msg.type}` },
      }));
  }
}

/** Broadcast a message to all clients in a session (except sender). */
function broadcastToSession(sessionId: string, msg: object, excludeId?: string): void {
  for (const [id, client] of clients) {
    if (client.sessionId === sessionId && id !== excludeId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(JSON.stringify(msg));
    }
  }
}

/** Push a job progress update to a specific org's clients. */
export function pushJobProgress(orgId: string, jobId: string, progress: number, stage: string): void {
  for (const client of clients.values()) {
    if (client.orgId === orgId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(JSON.stringify({
        type: 'job_progress',
        data: { jobId, progress, stage, timestamp: Date.now() },
      }));
    }
  }
}
