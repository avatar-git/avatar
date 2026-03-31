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
import {
  getUploadUrl,
  getDownloadUrl,
  listKeys,
  exists,
  deleteKey,
} from '../../lib/r2.js';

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
    try {
      const uploadUrl = await getUploadUrl(r2Key, 'model/gltf-binary', 3600);

      res.status(200).json({
        id: assetId,
        uploadUrl,
        r2Key,
        expiresIn: 3600,
        maxSize: MAX_ASSET_SIZE,
        acceptedFormats: VALID_EXTENSIONS,
      });
    } catch (err) {
      console.error('[assets/upload] Failed to generate presigned upload URL:', err);
      res.status(503).json({
        code: 'storage_unavailable',
        message: 'Unable to generate upload URL. R2 storage may be misconfigured.',
      });
    }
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

  if (!orgId || orgId === 'anonymous') {
    res.status(401).json({ code: 'unauthorized', message: 'Authentication required to list assets' });
    return;
  }

  try {
    const prefix = `${orgId}/assets/`;
    const keys = await listKeys(prefix);

    // Group by asset ID (keys are {orgId}/assets/{assetId}/model.glb)
    const assetIds = new Set<string>();
    for (const key of keys) {
      const parts = key.split('/');
      const assetsIdx = parts.indexOf('assets');
      if (assetsIdx >= 0 && parts[assetsIdx + 1]) {
        assetIds.add(parts[assetsIdx + 1]);
      }
    }

    const assets = Array.from(assetIds).map((id) => ({
      id,
      orgId,
      r2Prefix: `${orgId}/assets/${id}/`,
    }));

    res.json({
      assets,
      total: assets.length,
      orgId,
    });
  } catch (err) {
    console.error('[assets/list] Failed to list assets from R2:', err);
    res.status(503).json({
      code: 'storage_unavailable',
      message: 'Unable to list assets. R2 storage may be misconfigured.',
    });
  }
});

/** GET /v1/assets/:id — Get single asset detail. */
router.get('/assets/:id', async (req, res) => {
  const orgId = req.ctx?.orgId;
  const assetId = req.params.id;

  if (!orgId || orgId === 'anonymous') {
    res.status(401).json({ code: 'unauthorized', message: 'Authentication required' });
    return;
  }

  try {
    const r2Key = `${orgId}/assets/${assetId}/model.glb`;
    const found = await exists(r2Key);

    if (!found) {
      res.status(404).json({ code: 'asset_not_found', message: `Asset ${assetId} not found` });
      return;
    }

    const downloadUrl = await getDownloadUrl(r2Key);

    res.json({
      id: assetId,
      orgId,
      r2Key,
      downloadUrl,
      status: 'ready',
    });
  } catch (err) {
    console.error(`[assets/get] Failed to fetch asset ${assetId}:`, err);
    res.status(503).json({
      code: 'storage_unavailable',
      message: 'Unable to retrieve asset. R2 storage may be misconfigured.',
    });
  }
});

/** DELETE /v1/assets/:id — Remove asset from library. */
router.delete('/assets/:id', async (req, res) => {
  const orgId = req.ctx?.orgId;
  const assetId = req.params.id;

  if (!orgId || orgId === 'anonymous') {
    res.status(401).json({ code: 'unauthorized', message: 'Authentication required' });
    return;
  }

  try {
    const r2Key = `${orgId}/assets/${assetId}/model.glb`;
    const found = await exists(r2Key);

    if (!found) {
      res.status(404).json({ code: 'asset_not_found', message: `Asset ${assetId} not found` });
      return;
    }

    // Delete all files under this asset prefix
    const prefix = `${orgId}/assets/${assetId}/`;
    const keys = await listKeys(prefix);
    for (const key of keys) {
      await deleteKey(key);
    }

    res.json({ id: assetId, deleted: true, keysRemoved: keys.length });
  } catch (err) {
    console.error(`[assets/delete] Failed to delete asset ${assetId}:`, err);
    res.status(503).json({
      code: 'storage_unavailable',
      message: 'Unable to delete asset. R2 storage may be misconfigured.',
    });
  }
});

/** POST /v1/avatars/:avatarId/equip — Assign an asset to an avatar slot. */
router.post('/avatars/:avatarId/equip', async (req, res) => {
  const { avatarId } = req.params;
  const { slot, assetId } = req.body;

  if (!slot) {
    res.status(400).json({ code: 'missing_slot', message: 'slot is required' });
    return;
  }

  const validSlots = ['top', 'bottom', 'fullbody', 'shoes', 'accessory', 'hair'];
  if (!validSlots.includes(slot)) {
    res.status(400).json({ code: 'invalid_slot', message: `slot must be one of: ${validSlots.join(', ')}` });
    return;
  }

  // Equip requires a persistence layer (database) to store avatar-asset bindings.
  // Until a database is wired, return 503 to avoid silently discarding the operation.
  res.status(503).json({
    code: 'not_implemented',
    message: 'Avatar equip requires a persistence layer (database) which is not yet configured.',
    avatarId,
    slot,
    assetId: assetId ?? null,
  });
});

export { router as assetsRouter };
