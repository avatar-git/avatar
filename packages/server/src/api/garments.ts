/**
 * Garments API
 *
 * Upload, list, and delete custom garment GLB files
 * for avatar dressing and customization.
 *
 * Endpoints:
 *   POST   /garments/upload  — upload custom garment GLB
 *   GET    /garments         — list project garments
 *   DELETE /garments/:id     — remove garment
 */

import { Router, Request, Response } from 'express';
import crypto from 'crypto';

export const garmentsRouter = Router();

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Garment {
  garmentId: string;
  projectId: string;
  name: string;
  category: string;
  glbUrl: string;
  thumbnailUrl?: string;
  sizeBytes: number;
  createdAt: string;
}

// In-memory store (replace with database + object storage in production)
const garmentStore = new Map<string, Garment>();

// ---------------------------------------------------------------------------
// POST /garments/upload
// ---------------------------------------------------------------------------

garmentsRouter.post('/upload', (req: Request, res: Response) => {
  const { projectId, name, category, glbUrl, sizeBytes } = req.body as {
    projectId?: string;
    name?: string;
    category?: string;
    glbUrl?: string;
    sizeBytes?: number;
  };

  if (!projectId || !name || !glbUrl) {
    res.status(400).json({
      code: 'invalid_input',
      message: 'projectId, name, and glbUrl are required',
    });
    return;
  }

  const garmentId = `gar_${crypto.randomUUID()}`;
  const now = new Date().toISOString();

  const garment: Garment = {
    garmentId,
    projectId,
    name,
    category: category ?? 'other',
    glbUrl,
    sizeBytes: sizeBytes ?? 0,
    createdAt: now,
  };

  garmentStore.set(garmentId, garment);

  res.status(201).json(garment);
});

// ---------------------------------------------------------------------------
// GET /garments?projectId=xxx
// ---------------------------------------------------------------------------

garmentsRouter.get('/', (req: Request, res: Response) => {
  const projectId = req.query.projectId as string | undefined;

  if (!projectId) {
    res.status(400).json({
      code: 'invalid_input',
      message: 'projectId query parameter is required',
    });
    return;
  }

  const garments: Garment[] = [];
  for (const garment of garmentStore.values()) {
    if (garment.projectId === projectId) {
      garments.push(garment);
    }
  }

  res.json({
    projectId,
    garments,
    total: garments.length,
  });
});

// ---------------------------------------------------------------------------
// DELETE /garments/:id
// ---------------------------------------------------------------------------

garmentsRouter.delete('/:id', (req: Request, res: Response) => {
  const { id } = req.params;

  if (!garmentStore.has(id)) {
    res.status(404).json({ code: 'not_found', message: 'Garment not found' });
    return;
  }

  garmentStore.delete(id);

  res.json({
    garmentId: id,
    deleted: true,
  });
});
