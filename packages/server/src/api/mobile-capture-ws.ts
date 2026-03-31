/**
 * Mobile Capture WebSocket Relay — Desktop-to-mobile camera bridge.
 *
 * Handles relay of mobile capture messages between desktop and mobile
 * clients that share a session token. The desktop creates a session
 * (via QRCaptureFlow), the phone joins by scanning the QR, and frames
 * are relayed from phone to desktop over WebSocket.
 *
 * Message types:
 *   mobile_connect     — mobile client joins the session
 *   mobile_frame       — mobile sends a captured frame (base64 JPEG)
 *   mobile_expression  — mobile sends expression/blendshape data
 *   mobile_complete    — mobile signals capture is finished
 *
 * Wired into the main WebSocket handler via handleMobileCaptureMessage().
 */

import type { WebSocket } from 'ws';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface MobileCaptureMessage {
  type: 'mobile_connect' | 'mobile_frame' | 'mobile_expression' | 'mobile_complete';
  sessionToken: string;
  payload?: any; // frame data, expression data, etc.
}

// ---------------------------------------------------------------------------
// Session management
// ---------------------------------------------------------------------------

/**
 * Map of session tokens to the set of WebSocket clients participating
 * in that session. Typically contains one desktop and one mobile client.
 */
export const mobileSessions = new Map<string, Set<WebSocket>>();

/** Maximum allowed age for a session before it is considered expired (15 minutes). */
const SESSION_MAX_AGE_MS = 15 * 60 * 1000;

/** Tracks when each session was created for expiry checks. */
const sessionCreatedAt = new Map<string, number>();

/**
 * Register a session token (called when the desktop client joins).
 * If the session already exists, this is a no-op.
 */
export function registerMobileSession(sessionToken: string, ws: WebSocket): void {
  if (!mobileSessions.has(sessionToken)) {
    mobileSessions.set(sessionToken, new Set());
    sessionCreatedAt.set(sessionToken, Date.now());
  }
  mobileSessions.get(sessionToken)!.add(ws);
}

/**
 * Remove a WebSocket from all mobile capture sessions it belongs to.
 * Cleans up empty sessions.
 */
export function removeMobileClient(ws: WebSocket): void {
  for (const [token, clients] of mobileSessions) {
    clients.delete(ws);
    if (clients.size === 0) {
      mobileSessions.delete(token);
      sessionCreatedAt.delete(token);
    }
  }
}

/** Check whether a session token exists and has not expired. */
function isValidSession(sessionToken: string): boolean {
  const created = sessionCreatedAt.get(sessionToken);
  if (created === undefined) return false;
  if (Date.now() - created > SESSION_MAX_AGE_MS) {
    // Expired — clean up
    mobileSessions.delete(sessionToken);
    sessionCreatedAt.delete(sessionToken);
    return false;
  }
  return true;
}

/** Relay a message to all other clients in the session (excluding the sender). */
function relayToSession(sessionToken: string, msg: object, sender: WebSocket): void {
  const clients = mobileSessions.get(sessionToken);
  if (!clients) return;

  const payload = JSON.stringify(msg);
  for (const client of clients) {
    if (client !== sender && client.readyState === 1 /* WebSocket.OPEN */) {
      client.send(payload);
    }
  }
}

// ---------------------------------------------------------------------------
// Message handler (called from websocket.ts)
// ---------------------------------------------------------------------------

/**
 * Handle an incoming mobile capture WebSocket message.
 *
 * @param ws       The WebSocket that sent the message.
 * @param message  The parsed message (must have a `type` field matching a mobile capture type).
 * @param sessions The global session map (passed from the main WS handler for testability).
 * @returns `true` if the message was handled, `false` if the type did not match.
 */
export function handleMobileCaptureMessage(
  ws: WebSocket,
  message: { type: string; data?: any },
  sessions: Map<string, Set<WebSocket>>,
): boolean {
  const { type, data } = message;

  // Extract session token from data payload
  const sessionToken: string | undefined = data?.sessionToken;

  // Handle desktop join (registers the session)
  if (type === 'mobile_capture_join') {
    if (!sessionToken) {
      ws.send(JSON.stringify({ type: 'error', data: { message: 'Missing sessionToken' } }));
      return true;
    }
    registerMobileSession(sessionToken, ws);
    console.log(`[MobileCapture] Desktop joined session ${sessionToken.slice(0, 8)}...`);
    return true;
  }

  // All other mobile_* types require a valid session
  if (!type.startsWith('mobile_')) {
    return false; // not a mobile capture message
  }

  if (!sessionToken) {
    ws.send(JSON.stringify({ type: 'error', data: { message: 'Missing sessionToken' } }));
    return true;
  }

  if (!isValidSession(sessionToken)) {
    ws.send(JSON.stringify({ type: 'error', data: { message: 'Session expired or not found' } }));
    return true;
  }

  switch (type) {
    case 'mobile_connect': {
      // Register the mobile client in the session
      mobileSessions.get(sessionToken)!.add(ws);
      console.log(`[MobileCapture] Mobile client joined session ${sessionToken.slice(0, 8)}...`);

      // Notify desktop that mobile has connected
      relayToSession(sessionToken, { type: 'mobile_connect', data: { sessionToken } }, ws);
      break;
    }

    case 'mobile_frame': {
      // Relay the frame (base64 JPEG + metadata) to desktop
      relayToSession(
        sessionToken,
        {
          type: 'mobile_frame',
          data: {
            frame: data.frame,
            index: data.index,
            timestamp: data.timestamp ?? Date.now(),
            mode: data.mode,
          },
        },
        ws,
      );
      break;
    }

    case 'mobile_expression': {
      // Relay expression/blendshape recording data to desktop
      relayToSession(
        sessionToken,
        { type: 'mobile_expression', data: data },
        ws,
      );
      break;
    }

    case 'mobile_complete': {
      // Signal capture complete to desktop
      relayToSession(
        sessionToken,
        {
          type: 'mobile_complete',
          data: {
            sessionToken,
            totalFrames: data.totalFrames,
            mode: data.mode,
          },
        },
        ws,
      );
      console.log(`[MobileCapture] Session ${sessionToken.slice(0, 8)}... completed (${data.totalFrames ?? '?'} frames)`);
      break;
    }

    default: {
      // Unknown mobile_* subtype
      ws.send(JSON.stringify({
        type: 'error',
        data: { message: `Unknown mobile capture message type: ${type}` },
      }));
    }
  }

  return true;
}
