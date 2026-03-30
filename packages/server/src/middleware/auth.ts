/**
 * API Key Authentication Middleware — Real DB Lookup
 *
 * Validates API key by SHA256 hashing the incoming key and looking up
 * the hash in the Prisma ApiKey table. Extracts orgId, projectId,
 * permissions, and rateLimitTier from the DB record.
 *
 * Rejects revoked keys. Updates lastUsedAt on every request.
 */

import type { Request, Response, NextFunction } from 'express';
import { createHash } from 'crypto';

export interface AuthenticatedRequest extends Request {
  apiKey?: string;
  apiKeyId?: string;
  orgId?: string;
  projectId?: string;
  permissions?: string[];
  rateLimitTier?: string;
  planTier?: string;
}

/**
 * Require valid API key on the request.
 * Accepts: Authorization: Bearer <key> OR X-API-Key: <key>
 */
export async function requireApiKey(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  const xApiKey = req.headers['x-api-key'] as string | undefined;

  let rawKey: string | undefined;

  if (authHeader?.startsWith('Bearer ')) {
    rawKey = authHeader.slice(7);
  } else if (xApiKey) {
    rawKey = xApiKey;
  }

  if (!rawKey || !rawKey.startsWith('ak_')) {
    res.status(401).json({ code: 'unauthorized', message: 'Valid API key required' });
    return;
  }

  // SHA256 hash the raw key for DB lookup (we never store raw keys)
  const keyHash = createHash('sha256').update(rawKey).digest('hex');

  try {
    // Dynamic import to avoid hard dep on @prisma/client at module load time
    const { prisma } = await import('../lib/prisma.js');

    const apiKeyRecord = await prisma.apiKey.findUnique({
      where: { keyHash },
      include: { org: { select: { planId: true } } },
    });

    if (!apiKeyRecord) {
      res.status(401).json({ code: 'invalid_key', message: 'API key not recognized' });
      return;
    }

    if (apiKeyRecord.revokedAt) {
      res.status(401).json({ code: 'revoked_key', message: 'API key has been revoked' });
      return;
    }

    // Populate request with auth context
    req.apiKey = rawKey;
    req.apiKeyId = apiKeyRecord.id;
    req.orgId = apiKeyRecord.orgId;
    req.projectId = apiKeyRecord.projectId;
    req.permissions = apiKeyRecord.permissions;
    req.rateLimitTier = apiKeyRecord.rateLimitTier;
    req.planTier = apiKeyRecord.org?.planId ?? 'free';

    // Update lastUsedAt (fire-and-forget, don't block the request)
    prisma.apiKey.update({
      where: { keyHash },
      data: { lastUsedAt: new Date() },
    }).catch(() => {}); // Non-fatal if update fails

    next();
  } catch (err) {
    // Fail closed — never proceed with fake credentials
    console.error('[auth] Authentication service unavailable:', (err as Error).message);
    res.status(503).json({ error: 'Authentication service unavailable' });
    return;
  }
}
