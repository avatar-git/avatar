/**
 * Anonymous User API
 *
 * Creates and manages project-scoped anonymous users for SDK consumers.
 * Maps external user IDs to internal avatar platform users.
 *
 * Endpoints:
 *   POST /users/anonymous — create project-scoped anonymous user
 */

import { Router, Request, Response } from 'express';
import crypto from 'crypto';

export const usersRouter = Router();

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface AnonymousUser {
  userId: string;
  externalUserId: string;
  projectId: string;
  orgId: string;
  createdAt: string;
  lastActiveAt: string;
}

interface CreateAnonymousUserBody {
  externalUserId: string;
  projectId: string;
  orgId: string;
}

// In-memory store (replace with Prisma in production)
const userStore = new Map<string, AnonymousUser>();

// Build lookup key from external ID + project scope
function lookupKey(externalUserId: string, projectId: string): string {
  return `${projectId}:${externalUserId}`;
}

// ---------------------------------------------------------------------------
// POST /users/anonymous
// ---------------------------------------------------------------------------

usersRouter.post('/anonymous', (req: Request, res: Response) => {
  const body = req.body as CreateAnonymousUserBody;

  if (!body.externalUserId || !body.projectId || !body.orgId) {
    res.status(400).json({
      code: 'invalid_input',
      message: 'externalUserId, projectId, and orgId are required',
    });
    return;
  }

  // Check for existing mapping (idempotent)
  const key = lookupKey(body.externalUserId, body.projectId);
  const existing = userStore.get(key);

  if (existing) {
    existing.lastActiveAt = new Date().toISOString();
    res.json({
      userId: existing.userId,
      externalUserId: existing.externalUserId,
      projectId: existing.projectId,
      isNew: false,
      createdAt: existing.createdAt,
    });
    return;
  }

  // Create new anonymous user
  const userId = `usr_${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  const user: AnonymousUser = {
    userId,
    externalUserId: body.externalUserId,
    projectId: body.projectId,
    orgId: body.orgId,
    createdAt: now,
    lastActiveAt: now,
  };

  userStore.set(key, user);

  res.status(201).json({
    userId: user.userId,
    externalUserId: user.externalUserId,
    projectId: user.projectId,
    isNew: true,
    createdAt: user.createdAt,
  });
});
