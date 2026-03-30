/**
 * Presence Token API — Morphaze Pulse server endpoints.
 *
 * POST /v1/presence/link   — Link a pulse source (receives consent payload, no raw BPM)
 * GET  /v1/presence/status — Check current presence link status
 *
 * The server never receives raw heart rate data.
 * It only knows: sourceType, consentScope, baselineBucket, freshnessMs.
 */

import { Router } from 'express';
import crypto from 'node:crypto';

const router = Router();

/** In-memory presence store (replace with Prisma in production) */
const presenceLinks = new Map<string, {
  token: string;
  orgId: string;
  sourceType: string;
  consentScope: string;
  baselineBucket: string;
  linkedAt: string;
  expiresAt: string;
  lastPingMs: number;
}>();

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * POST /v1/presence/link
 * Body: { sourceType, consentScope, baselineBucket, freshnessMs }
 * Returns: { token, expiresAt, status: 'linked' }
 */
router.post('/presence/link', async (req, res) => {
  const orgId = req.ctx?.orgId;
  if (!orgId) {
    return res.status(401).json({ code: 'unauthorized', message: 'Missing org context' });
  }

  const { sourceType, consentScope, baselineBucket, freshnessMs } = req.body ?? {};

  if (!sourceType || !consentScope) {
    return res.status(400).json({
      code: 'invalid_payload',
      message: 'sourceType and consentScope are required',
    });
  }

  const validScopes = ['presence-only', 'presence-and-analytics'];
  if (!validScopes.includes(consentScope)) {
    return res.status(400).json({
      code: 'invalid_scope',
      message: `consentScope must be one of: ${validScopes.join(', ')}`,
    });
  }

  const token = crypto.randomBytes(32).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + TOKEN_TTL_MS);

  const link = {
    token,
    orgId,
    sourceType,
    consentScope,
    baselineBucket: baselineBucket ?? 'unknown',
    linkedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    lastPingMs: typeof freshnessMs === 'number' ? freshnessMs : 0,
  };

  presenceLinks.set(orgId, link);

  // Persist to DB if available
  try {
    const { prisma } = await import('../lib/prisma.js');
    await prisma.$executeRaw`
      INSERT INTO "PresenceLink" ("id", "orgId", "token", "sourceType", "consentScope", "baselineBucket", "linkedAt", "expiresAt")
      VALUES (${crypto.randomUUID()}, ${orgId}, ${token}, ${sourceType}, ${consentScope}, ${link.baselineBucket}, ${now}, ${expiresAt})
      ON CONFLICT ("orgId") DO UPDATE SET
        "token" = ${token},
        "sourceType" = ${sourceType},
        "consentScope" = ${consentScope},
        "baselineBucket" = ${link.baselineBucket},
        "linkedAt" = ${now},
        "expiresAt" = ${expiresAt}
    `.catch(() => { /* DB not available, in-memory fallback */ });
  } catch {
    // Prisma not available — in-memory only
  }

  res.json({
    status: 'linked',
    token,
    expiresAt: expiresAt.toISOString(),
    sourceType,
  });
});

/**
 * GET /v1/presence/status
 * Returns: { status: 'linked' | 'expired' | 'not_linked', ... }
 */
router.get('/presence/status', async (req, res) => {
  const orgId = req.ctx?.orgId;
  if (!orgId) {
    return res.status(401).json({ code: 'unauthorized', message: 'Missing org context' });
  }

  const link = presenceLinks.get(orgId);

  if (!link) {
    return res.json({ status: 'not_linked' });
  }

  const now = Date.now();
  const expiresAtMs = new Date(link.expiresAt).getTime();

  if (now > expiresAtMs) {
    presenceLinks.delete(orgId);
    return res.json({
      status: 'expired',
      expiredAt: link.expiresAt,
      sourceType: link.sourceType,
    });
  }

  res.json({
    status: 'linked',
    sourceType: link.sourceType,
    consentScope: link.consentScope,
    baselineBucket: link.baselineBucket,
    linkedAt: link.linkedAt,
    expiresAt: link.expiresAt,
  });
});

export { router as presenceRouter };
