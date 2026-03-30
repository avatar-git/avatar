# Collaboration & Social Audit Findings

**Slug:** viewport-anim
**Checklist range:** Items 1941-1970 (CHK-COLLAB-0001 through CHK-COLLAB-0030)
**Auditor:** Collaboration & Social Audit Team
**Date:** 2026-03-30
**Prior claim:** 0%
**Verified result:** 0% — confirmed. No collaboration or social feature has functional implementation.

---

## Methodology

Searched the full project tree for: WebRTC, WebSocket collaboration, CRDT/Yjs,
co-editing, annotations, activity feeds, showcase/gallery, voting, challenges,
notifications, and push notifications. Inspected key files:

- `packages/server/src/api/websocket.ts`
- `apps/web/prisma/schema.prisma`
- `packages/server/src/webhooks/dispatcher.ts`
- `apps/web/public/sw.js`

Also grepped `pnpm-lock.yaml` for collaboration libraries (yjs, y-websocket,
y-webrtc, socket.io) and searched all source for relevant patterns.

---

## Checklist Items (CHK-COLLAB-0001 through CHK-COLLAB-0030)

### WebRTC (CHK-COLLAB-0001 to CHK-COLLAB-0003)

| # | Item | Status | Evidence |
|---|------|--------|----------|
| 0001 | WebRTC peer connection setup | MISSING | No `RTCPeerConnection` in any source file. Only doc-level mentions in audit reports. |
| 0002 | WebRTC signaling server | MISSING | No signaling logic in websocket.ts or elsewhere. |
| 0003 | WebRTC data channel for co-edit | MISSING | No `RTCDataChannel` usage anywhere. |

### WebSocket Collaboration (CHK-COLLAB-0004 to CHK-COLLAB-0007)

| # | Item | Status | Evidence |
|---|------|--------|----------|
| 0004 | WebSocket server exists | PARTIAL | `websocket.ts` exists and is functional, but serves avatar streaming (Live Link Face, biometric heartbeat, job progress) -- NOT collaboration. |
| 0005 | Collab room/session management | MISSING | WebSocket has session-scoped broadcast but no room concept for multi-user editing. Sessions are 1:1 avatar streaming. |
| 0006 | Presence/awareness (cursors, who's editing) | MISSING | No presence tracking, cursor sharing, or awareness protocol. |
| 0007 | Conflict resolution for concurrent edits | MISSING | No OT or CRDT logic. |

### CRDT / Yjs (CHK-COLLAB-0008 to CHK-COLLAB-0010)

| # | Item | Status | Evidence |
|---|------|--------|----------|
| 0008 | Yjs (or equivalent CRDT) dependency | MISSING | Not in `pnpm-lock.yaml` or any `package.json`. |
| 0009 | Y.Doc integration for shared state | MISSING | No Y.Doc, no shared document bindings. |
| 0010 | Yjs provider (y-websocket or y-webrtc) | MISSING | No provider configured. |

### Co-Editing (CHK-COLLAB-0011 to CHK-COLLAB-0014)

| # | Item | Status | Evidence |
|---|------|--------|----------|
| 0011 | Multi-user avatar editing session | MISSING | `AvatarSession` model in Prisma is single-user SDK sessions only. |
| 0012 | Shared parameter state (FLAME params, customization) | MISSING | No shared state mechanism. |
| 0013 | Edit permission model (owner/editor/viewer) | MISSING | Membership model has org roles but no per-avatar or per-session edit permissions. |
| 0014 | Undo/redo with collab awareness | MISSING | No collaborative undo stack. |

### Annotations (CHK-COLLAB-0015 to CHK-COLLAB-0017)

| # | Item | Status | Evidence |
|---|------|--------|----------|
| 0015 | Annotation model in DB schema | MISSING | No `Annotation`, `Comment`, or similar model in Prisma schema. |
| 0016 | Annotation UI (pin on 3D model, text thread) | MISSING | No annotation components in `apps/web/src/components/`. |
| 0017 | Annotation resolution workflow | MISSING | No resolve/unresolve logic. |

### Activity Feed (CHK-COLLAB-0018 to CHK-COLLAB-0020)

| # | Item | Status | Evidence |
|---|------|--------|----------|
| 0018 | Activity/event model in DB | MISSING | `BillingEvent` exists but is billing-only; no general activity feed model. |
| 0019 | Activity feed API endpoint | MISSING | No feed or timeline endpoint in server routes. |
| 0020 | Activity feed UI component | MISSING | No feed component in web app. |

### Showcase Gallery (CHK-COLLAB-0021 to CHK-COLLAB-0023)

| # | Item | Status | Evidence |
|---|------|--------|----------|
| 0021 | Public gallery/showcase model | MISSING | No gallery, showcase, or public avatar listing in Prisma schema. |
| 0022 | Gallery browsing UI | MISSING | No gallery page or components. |
| 0023 | Gallery submission/curation workflow | MISSING | No submission or moderation logic. |

### Voting & Challenges (CHK-COLLAB-0024 to CHK-COLLAB-0026)

| # | Item | Status | Evidence |
|---|------|--------|----------|
| 0024 | Vote/like model in DB | MISSING | No vote, like, or reaction model. |
| 0025 | Challenge/contest model | MISSING | No challenge or contest schema. |
| 0026 | Leaderboard or ranking system | MISSING | No leaderboard logic. |

### Notifications & Push (CHK-COLLAB-0027 to CHK-COLLAB-0030)

| # | Item | Status | Evidence |
|---|------|--------|----------|
| 0027 | In-app notification model | MISSING | No notification table in Prisma schema. |
| 0028 | Notification delivery via WebSocket | MISSING | WebSocket pushes job progress only, not user notifications. |
| 0029 | Push notification (Web Push API / VAPID) | MISSING | Service worker (`sw.js`) handles caching only; no `PushManager`, no VAPID keys, no `push` event listener. |
| 0030 | Mobile push (FCM / APNs) | MISSING | No Firebase or APNs integration. `pnpm-lock.yaml` has no FCM dependency. |

---

## Summary

| Category | Items | Implemented | Partial | Missing |
|----------|-------|-------------|---------|---------|
| WebRTC | 3 | 0 | 0 | 3 |
| WebSocket Collab | 4 | 0 | 1 | 3 |
| CRDT / Yjs | 3 | 0 | 0 | 3 |
| Co-Editing | 4 | 0 | 0 | 4 |
| Annotations | 3 | 0 | 0 | 3 |
| Activity Feed | 3 | 0 | 0 | 3 |
| Showcase Gallery | 3 | 0 | 0 | 3 |
| Voting & Challenges | 3 | 0 | 0 | 3 |
| Notifications & Push | 4 | 0 | 0 | 4 |
| **Total** | **30** | **0** | **1** | **29** |

**Overall score: 0%** (the single PARTIAL item -- WebSocket server existing --
serves avatar streaming, not collaboration, so it does not count toward
collaboration completion).

---

## What Does Exist (non-collab infrastructure that could be leveraged)

1. **WebSocket server** (`packages/server/src/api/websocket.ts`): Functional ws-based server with auth, session-scoped broadcast, and heartbeat. Could be extended for collaboration rooms.
2. **Webhook dispatcher** (`packages/server/src/webhooks/dispatcher.ts`): HMAC-signed delivery with retry + dead-letter queue. Could feed activity events.
3. **Service worker** (`apps/web/public/sw.js`): Handles offline caching. Could be extended with `push` event listener for Web Push.
4. **Membership model** (Prisma schema): Multi-org membership with roles. Foundation for permission-based collaboration.
5. **BillingEvent** (Prisma schema): Append-only event log pattern that could be extended to activity feeds.

---

## Recommendations for Implementation

1. **Highest leverage:** Add Yjs + y-websocket provider on top of existing WebSocket server for real-time co-editing of avatar parameters.
2. **Quick win:** Add `Notification` model to Prisma schema and push via existing WebSocket connection.
3. **Service worker push:** Add `push` event listener to `sw.js` and VAPID key generation for browser push notifications.
4. **Activity feed:** Extend `BillingEvent` pattern to a general `ActivityEvent` model.
5. **Social layer:** Add `Gallery`, `Vote`, `Comment` models -- these are schema-only changes with straightforward CRUD APIs.
