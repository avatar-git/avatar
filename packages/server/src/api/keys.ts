/**
 * API Key Management — Real Prisma CRUD
 *
 * POST   /v1/keys     — Create new key (returns raw key ONCE)
 * GET    /v1/keys     — List keys (masked)
 * DELETE /v1/keys/:id — Revoke key
 * PUT    /v1/keys/:id — Update name/permissions
 *
 * Keys stored as SHA256 hashes in Supabase Postgres via Prisma.
 * Raw key only returned on creation — never stored or logged.
 */

import { Router } from 'express';
import { randomBytes, createHash } from 'crypto';
import { requireApiKey, type AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();
router.use(requireApiKey as any);

function hashKey(rawKey: string): string {
  return createHash('sha256').update(rawKey).digest('hex');
}

router.post('/keys', async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const orgId = authReq.orgId ?? 'default';
  const { name, permissions, environment, projectId } = req.body ?? {};

  try {
    const { prisma } = await import('../lib/prisma.js');

    const env = environment === 'test' ? 'test' : 'live';
    const rawKey = `ak_${env}_${randomBytes(16).toString('hex')}`;
    const keyH = hashKey(rawKey);

    const entry = await prisma.apiKey.create({
      data: {
        orgId,
        projectId: projectId ?? authReq.projectId ?? 'default',
        keyHash: keyH,
        keyPrefix: `ak_${env}_`,
        name: name ?? `Key ${randomBytes(4).toString('hex')}`,
        permissions: permissions ?? ['reconstruct', 'conform'],
        rateLimitTier: 'standard',
      },
    });

    // Return raw key ONCE
    res.status(201).json({
      id: entry.id,
      key: rawKey,
      keyPrefix: entry.keyPrefix,
      name: entry.name,
      permissions: entry.permissions,
      createdAt: entry.createdAt,
    });
  } catch (err) {
    console.error('[keys] Create failed:', err);
    res.status(500).json({ code: 'internal', message: 'Failed to create API key' });
  }
});

router.get('/keys', async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const orgId = authReq.orgId ?? 'default';

  try {
    const { prisma } = await import('../lib/prisma.js');

    const keys = await prisma.apiKey.findMany({
      where: { orgId, revokedAt: null },
      select: {
        id: true,
        keyPrefix: true,
        name: true,
        permissions: true,
        rateLimitTier: true,
        lastUsedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      keys: keys.map((k) => ({
        ...k,
        keyPrefix: k.keyPrefix + '****', // Mask
      })),
    });
  } catch (err) {
    console.error('[keys] List failed:', err);
    res.status(500).json({ code: 'internal', message: 'Failed to list keys' });
  }
});

router.delete('/keys/:id', async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const orgId = authReq.orgId ?? 'default';

  try {
    const { prisma } = await import('../lib/prisma.js');

    const updated = await prisma.apiKey.updateMany({
      where: { id: req.params.id, orgId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    if (updated.count === 0) {
      return res.status(404).json({ code: 'not_found', message: 'Key not found' });
    }

    res.json({ status: 'revoked', id: req.params.id });
  } catch (err) {
    console.error('[keys] Revoke failed:', err);
    res.status(500).json({ code: 'internal', message: 'Failed to revoke key' });
  }
});

router.put('/keys/:id', async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const orgId = authReq.orgId ?? 'default';
  const { name, permissions } = req.body ?? {};

  if (name !== undefined && typeof name !== 'string') {
    return res.status(400).json({ code: 'invalid_name', message: 'name must be a string' });
  }
  if (permissions !== undefined && !Array.isArray(permissions)) {
    return res.status(400).json({ code: 'invalid_permissions', message: 'permissions must be an array' });
  }

  try {
    const { prisma } = await import('../lib/prisma.js');

    const updated = await prisma.apiKey.updateMany({
      where: { id: req.params.id, orgId, revokedAt: null },
      data: {
        ...(name ? { name } : {}),
        ...(permissions ? { permissions } : {}),
      },
    });

    if (updated.count === 0) {
      return res.status(404).json({ code: 'not_found', message: 'Key not found' });
    }

    res.json({ status: 'updated', id: req.params.id });
  } catch (err) {
    console.error('[keys] Update failed:', err);
    res.status(500).json({ code: 'internal', message: 'Failed to update key' });
  }
});

export { router as keysRouter };
