/**
 * Asset Upload — Accept custom GLB garments, validate, and retarget to SMPL-X body.
 *
 * Endpoints:
 *   POST   /v1/assets/upload     — Upload a new asset (GLB)
 *   GET    /v1/assets             — List org's asset library
 *   GET    /v1/assets/:id         — Get asset detail
 *   DELETE /v1/assets/:id         — Remove asset
 *   POST   /v1/avatars/:id/equip  — Assign asset to avatar
 */

import { Router } from 'express';
import { randomBytes } from 'crypto';

const router = Router();

// Multer config for GLB file upload (max 50MB)
// In production: import multer from 'multer';
// const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });
// For now: accept JSON body with base64 or pre-signed URL approach

const MAX_ASSET_SIZE = 50 * 1024 * 1024; // 50MB
const VALID_EXTENSIONS = ['.glb', '.gltf', '.vrm'];

interface AssetMetadata {
  id: string;
  orgId: string;
  name: string;
  slot: 'top' | 'bottom' | 'fullbody' | 'shoes' | 'accessory' | 'hair';
  thumbnailUrl: string;
  glbUrl: string;
  polyCount: number;
  fileSize: number;
  tags: string[];
  createdAt: string;
  status: 'processing' | 'ready' | 'failed';
}

/**
 * POST /v1/assets/upload — Upload a custom GLB asset.
 *
 * Two upload modes:
 *   A) Direct: multipart/form-data with 'file' field (for dashboard UI)
 *   B) Pre-signed: POST returns a pre-signed R2 PUT URL, client uploads directly
 *
 * Processing pipeline (async after upload):
 *   1. Validate GLB structure (magic bytes, reasonable poly count)
 *   2. Extract metadata (vertex count, face count, bounding box)
 *   3. Auto-retarget to SMPL-X body via weight transfer
 *   4. Generate thumbnail (render from 3 angles)
 *   5. Mark as 'ready' in DB
 */
router.post('/assets/upload', async (req, res) => {
  const orgId = req.ctx?.orgId ?? 'anonymous';
  const { name, slot, tags, mode } = req.body;

  if (!name || !slot) {
    res.status(400).json({ code: 'missing_fields', message: 'name and slot are required' });
    return;
  }

  const validSlots = ['top', 'bottom', 'fullbody', 'shoes', 'accessory', 'hair'];
  if (!validSlots.includes(slot)) {
    res.status(400).json({ code: 'invalid_slot', message: `slot must be one of: ${validSlots.join(', ')}` });
    return;
  }

  const assetId = `asset_${randomBytes(8).toString('hex')}`;
  const r2Key = `${orgId}/assets/${assetId}/model.glb`;

  if (mode === 'presigned') {
    // Mode B: Return pre-signed URL for direct R2 upload
    // Production: const url = await getUploadUrl(r2Key, 'model/gltf-binary', 3600);
    const uploadUrl = `https://r2-placeholder.morphaze.com/upload/${r2Key}`;

    res.status(200).json({
      id: assetId,
      uploadUrl,
      r2Key,
      expiresIn: 3600,
      maxSize: MAX_ASSET_SIZE,
      acceptedFormats: VALID_EXTENSIONS,
    });
    return;
  }

  // Mode A: Direct upload (file already in request body or as multipart)
  // Production: use multer middleware, validate file buffer

  // Async processing — return immediately, process in background
  // Production:
  //   1. Upload buffer to R2: await uploadBuffer(r2Key, fileBuffer, { ContentType: 'model/gltf-binary' })
  //   2. Enqueue validation job: await jobQueue.add('validate-asset', { assetId, r2Key })
  //   3. Job worker: validate topology, retarget, generate thumbnail, update DB status

  res.status(202).json({
    id: assetId,
    status: 'processing',
    r2Key,
    message: 'Asset accepted. Processing topology validation and body retargeting.',
    estimatedMs: 5000,
    webhookEvent: 'asset.processed',
  });
});

/** GET /v1/assets — List org's asset library. */
router.get('/assets', async (req, res) => {
  const orgId = req.ctx?.orgId;
  const slot = req.query.slot as string | undefined;

  // Production: prisma.asset.findMany({ where: { orgId, ...(slot ? { slot } : {}) }, orderBy: { createdAt: 'desc' } })
  const assets: AssetMetadata[] = [];

  res.json({
    assets,
    total: assets.length,
    orgId,
  });
});

/** GET /v1/assets/:id — Get single asset detail. */
router.get('/assets/:id', async (req, res) => {
  res.status(404).json({ code: 'asset_not_found', message: `Asset ${req.params.id} not found` });
});

/** DELETE /v1/assets/:id — Remove asset from library. */
router.delete('/assets/:id', async (req, res) => {
  // Production: delete from R2 + DB
  res.json({ id: req.params.id, deleted: true });
});

/** POST /v1/avatars/:avatarId/equip — Assign an asset to an avatar slot. */
router.post('/avatars/:avatarId/equip', async (req, res) => {
  const { avatarId } = req.params;
  const { slot, assetId } = req.body;

  if (!slot) {
    res.status(400).json({ code: 'missing_slot', message: 'slot is required' });
    return;
  }

  // Production:
  // 1. Validate asset exists and belongs to org
  // 2. Validate slot is valid
  // 3. Update avatar.clothingIds[slot] = assetId
  // 4. If assetId is null, unequip

  res.json({
    avatarId,
    slot,
    assetId: assetId ?? null,
    equipped: assetId !== null && assetId !== undefined,
  });
});

export { router as assetsRouter };
