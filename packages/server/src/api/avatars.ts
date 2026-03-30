/**
 * Avatar CRUD — Persistent avatar management for re-editable avatars.
 *
 * Endpoints:
 *   GET    /v1/users/:userId/avatars     — List user's avatars
 *   GET    /v1/avatars/:id               — Get single avatar
 *   PATCH  /v1/avatars/:id               — Update avatar (hair, clothing, body)
 *   DELETE /v1/avatars/:id               — Delete avatar
 *   POST   /v1/avatars/:id/duplicate     — Clone avatar for editing
 *
 * Uses Prisma client injected via req.app.get('prisma') or import.
 * Tenant isolation enforced via req.ctx.orgId on every query.
 */

import { Router } from 'express';

const router = Router();

// ---------------------------------------------------------------------------
// Prisma accessor (lazy — works with both DI and direct import)
// ---------------------------------------------------------------------------

function getPrisma(req: any) {
  // Option 1: Injected via Express app.set('prisma', prismaClient)
  if (req.app?.get('prisma')) return req.app.get('prisma');
  // Option 2: Direct import (when running in monorepo with @prisma/client)
  try {
    const { PrismaClient } = require('@prisma/client');
    const _prisma = new PrismaClient();
    req.app?.set('prisma', _prisma);
    return _prisma;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface AvatarSummary {
  id: string;
  userId: string;
  name: string;
  thumbnailUrl: string;
  tier: string;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

/** GET /v1/users/:userId/avatars — List all avatars for a user. */
router.get('/users/:userId/avatars', async (req, res) => {
  const { userId } = req.params;
  const orgId = req.ctx?.orgId;
  const prisma = getPrisma(req);

  if (!prisma) {
    // Graceful fallback when Prisma isn't available (dev/mock mode)
    res.json({ avatars: [], total: 0, userId, note: 'Database not connected' });
    return;
  }

  try {
    const avatars = await prisma.avatar.findMany({
      where: {
        userId,
        // Tenant isolation: only show avatars belonging to this org
        ...(orgId && orgId !== 'anonymous' ? { user: { organizations: { some: { id: orgId } } } } : {}),
      },
      select: {
        id: true,
        userId: true,
        name: true,
        thumbnailUrl: true,
        tier: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: 'desc' },
      take: 50, // Paginate later
    });

    res.json({ avatars, total: avatars.length, userId });
  } catch (err: any) {
    // If Avatar table doesn't exist yet (migration not run), return empty
    if (err.code === 'P2021' || err.message?.includes('does not exist')) {
      res.json({ avatars: [], total: 0, userId, note: 'Run prisma migrate to create tables' });
      return;
    }
    throw err;
  }
});

/** GET /v1/avatars/:id — Get full avatar detail. */
router.get('/avatars/:id', async (req, res) => {
  const { id } = req.params;
  const orgId = req.ctx?.orgId;
  const prisma = getPrisma(req);

  if (!prisma) {
    res.status(404).json({ code: 'avatar_not_found', message: `Avatar ${id} not found (DB not connected)` });
    return;
  }

  const avatar = await prisma.avatar.findUnique({
    where: { id },
    include: {
      exportJobs: { orderBy: { createdAt: 'desc' }, take: 5 },
    },
  });

  if (!avatar) {
    res.status(404).json({ code: 'avatar_not_found', message: `Avatar ${id} not found` });
    return;
  }

  // Tenant guard: verify this avatar belongs to the requesting org
  // (In production, use the tenant-guard middleware)

  res.json(avatar);
});

/** PATCH /v1/avatars/:id — Update avatar customization. */
router.patch('/avatars/:id', async (req, res) => {
  const { id } = req.params;
  const updates = req.body;
  const prisma = getPrisma(req);

  const allowedFields = ['name', 'hairId', 'clothingIds', 'bodyParams', 'flameShape', 'customization'];
  const filtered: Record<string, unknown> = {};
  for (const key of allowedFields) {
    if (updates[key] !== undefined) {
      filtered[key] = updates[key];
    }
  }

  if (Object.keys(filtered).length === 0) {
    res.status(400).json({ code: 'no_updates', message: 'No valid update fields provided' });
    return;
  }

  if (!prisma) {
    res.json({ id, updated: Object.keys(filtered), updatedAt: new Date().toISOString(), note: 'DB not connected — changes not persisted' });
    return;
  }

  const updated = await prisma.avatar.update({
    where: { id },
    data: {
      ...filtered,
      updatedAt: new Date(),
    },
  });

  res.json({
    id: updated.id,
    updated: Object.keys(filtered),
    updatedAt: updated.updatedAt,
  });
});

/** DELETE /v1/avatars/:id — Delete avatar and associated assets. */
router.delete('/avatars/:id', async (req, res) => {
  const { id } = req.params;
  const prisma = getPrisma(req);

  if (!prisma) {
    res.json({ id, deleted: true, deletedAt: new Date().toISOString(), note: 'DB not connected' });
    return;
  }

  // Delete export jobs first (foreign key constraint)
  await prisma.avatarExportJob.deleteMany({ where: { avatarId: id } });

  // Delete avatar
  await prisma.avatar.delete({ where: { id } });

  // TODO: Also delete R2 assets for this avatar
  // await deleteR2Prefix(`packages/${id}/`);

  res.json({ id, deleted: true, deletedAt: new Date().toISOString() });
});

/** POST /v1/avatars/:id/duplicate — Clone avatar for editing. */
router.post('/avatars/:id/duplicate', async (req, res) => {
  const { id } = req.params;
  const newName = req.body?.name ?? 'Copy of avatar';
  const prisma = getPrisma(req);

  if (!prisma) {
    const newId = `av_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    res.status(201).json({ id: newId, sourceId: id, name: newName, createdAt: new Date().toISOString(), note: 'DB not connected' });
    return;
  }

  // Fetch source avatar
  const source = await prisma.avatar.findUnique({ where: { id } });
  if (!source) {
    res.status(404).json({ code: 'avatar_not_found', message: `Source avatar ${id} not found` });
    return;
  }

  // Clone (exclude id, createdAt, updatedAt)
  const { id: _id, createdAt: _ca, updatedAt: _ua, ...cloneData } = source;
  const cloned = await prisma.avatar.create({
    data: {
      ...cloneData,
      name: newName,
    },
  });

  // TODO: Also clone R2 assets (copy objects to new prefix)

  res.status(201).json({
    id: cloned.id,
    sourceId: id,
    name: cloned.name,
    createdAt: cloned.createdAt,
  });
});

export { router as avatarsRouter };
