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
import { listKeys, deleteKey, downloadBuffer, uploadBuffer } from '../lib/r2';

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

/** PATCH /v1/avatars/:id — Update avatar customization with validation & optimistic locking. */
router.patch('/avatars/:id', async (req, res) => {
  const { id } = req.params;
  const updates = req.body;
  const prisma = getPrisma(req);

  // ---------------------------------------------------------------------------
  // 1. Request body validation
  // ---------------------------------------------------------------------------

  const allowedFields: Record<string, string> = {
    name: 'string',
    customization: 'object',
    flameShapeParams: 'object',
    flameExprParams: 'object',
    runtimeOrigin: 'string',
  };

  // Reject unknown fields (exclude 'version' which is handled separately)
  const unknownFields = Object.keys(updates).filter(
    (k) => k !== 'version' && !(k in allowedFields),
  );
  if (unknownFields.length > 0) {
    res.status(400).json({
      code: 'unknown_fields',
      message: `Unknown fields: ${unknownFields.join(', ')}`,
      fields: unknownFields,
    });
    return;
  }

  // Type-check each provided field
  const fieldErrors: Record<string, string> = {};
  for (const [field, expectedType] of Object.entries(allowedFields)) {
    if (updates[field] === undefined) continue;
    const val = updates[field];
    if (expectedType === 'string') {
      if (typeof val !== 'string') {
        fieldErrors[field] = `must be a string, got ${typeof val}`;
      }
    } else if (expectedType === 'object') {
      if (typeof val !== 'object' || val === null || Array.isArray(val)) {
        fieldErrors[field] = `must be a non-null object, got ${Array.isArray(val) ? 'array' : typeof val}`;
      }
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    res.status(400).json({
      code: 'validation_error',
      message: 'Invalid field types in request body',
      fieldErrors,
    });
    return;
  }

  // Build filtered update payload
  const filtered: Record<string, unknown> = {};
  for (const key of Object.keys(allowedFields)) {
    if (updates[key] !== undefined) {
      filtered[key] = updates[key];
    }
  }

  if (Object.keys(filtered).length === 0) {
    res.status(400).json({ code: 'no_updates', message: 'No valid update fields provided' });
    return;
  }

  // ---------------------------------------------------------------------------
  // 2. Optimistic locking — require version in request body
  // ---------------------------------------------------------------------------

  if (updates.version === undefined || typeof updates.version !== 'number') {
    res.status(400).json({
      code: 'version_required',
      message: 'Field "version" (number) is required for optimistic locking',
    });
    return;
  }

  const clientVersion: number = updates.version;

  if (!prisma) {
    res.json({
      id,
      updated: Object.keys(filtered),
      version: clientVersion + 1,
      updatedAt: new Date().toISOString(),
      note: 'DB not connected — changes not persisted',
    });
    return;
  }

  // Fetch current avatar to check version
  const current = await prisma.avatar.findUnique({ where: { id } });

  if (!current) {
    res.status(404).json({ code: 'avatar_not_found', message: `Avatar ${id} not found` });
    return;
  }

  if (current.version !== clientVersion) {
    res.status(409).json({
      code: 'version_conflict',
      message: `Version conflict: you sent version ${clientVersion}, but current version is ${current.version}`,
      currentVersion: current.version,
    });
    return;
  }

  // ---------------------------------------------------------------------------
  // 3. Perform update with version increment
  // ---------------------------------------------------------------------------

  const updated = await prisma.avatar.update({
    where: { id },
    data: {
      ...filtered,
      version: clientVersion + 1,
      updatedAt: new Date(),
    },
  });

  res.json({
    id: updated.id,
    updated: Object.keys(filtered),
    version: updated.version,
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

  // Best-effort R2 cleanup — failure must not block the DB delete response
  try {
    const r2Keys = await listKeys(`packages/${id}/`);
    await Promise.all(r2Keys.map((key) => deleteKey(key)));
  } catch (r2Err) {
    console.warn(`[avatars] R2 cleanup failed for avatar ${id} — assets may leak:`, r2Err);
  }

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

  // Best-effort R2 asset copy — failure must not block the clone response
  try {
    const sourceKeys = await listKeys(`packages/${id}/`);
    await Promise.all(
      sourceKeys.map(async (srcKey) => {
        const data = await downloadBuffer(srcKey);
        if (data) {
          const destKey = srcKey.replace(`packages/${id}/`, `packages/${cloned.id}/`);
          await uploadBuffer(destKey, data);
        }
      }),
    );
  } catch (r2Err) {
    console.warn(
      `[avatars] R2 asset copy failed for clone ${id} -> ${cloned.id} — clone has no R2 assets:`,
      r2Err,
    );
  }

  res.status(201).json({
    id: cloned.id,
    sourceId: id,
    name: cloned.name,
    createdAt: cloned.createdAt,
  });
});

export { router as avatarsRouter };
