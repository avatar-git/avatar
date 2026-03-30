/**
 * Batch Pre-Signed Upload URLs — Direct-to-R2 uploads bypassing API server.
 *
 * POST /sessions/:id/upload-urls
 *   Body: { count: number }
 *   Returns: { uploadUrls: string[], expiresIn: number }
 *
 * Each URL is a pre-signed R2 PUT URL scoped to the session + frame index.
 * Client uploads images directly to R2, eliminating API server as bottleneck.
 */

import { Router } from 'express';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { requireApiKey } from '../middleware/auth.js';

const router = Router();
router.use(requireApiKey);

const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID ?? '';
const R2_BUCKET = process.env.R2_BUCKET_NAME ?? 'avatar-studio-assets';

function getR2Client(): S3Client {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID ?? '',
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? '',
    },
  });
}

router.post('/sessions/:id/upload-urls', async (req, res) => {
  try {
    const sessionId = req.params.id;
    const { count } = req.body;

    if (!count || count < 1 || count > 24) {
      return res.status(400).json({ code: 'invalid_count', message: 'count must be 1-24' });
    }

    const client = getR2Client();
    const expiresIn = 3600; // 1 hour
    const uploadUrls: string[] = [];

    for (let i = 0; i < count; i++) {
      const key = `uploads/${sessionId}/frame_${i}.webp`;
      const command = new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: key,
        ContentType: 'image/webp',
      });
      const url = await getSignedUrl(client, command, { expiresIn });
      uploadUrls.push(url);
    }

    res.json({ uploadUrls, expiresIn });
  } catch (err) {
    console.error('[upload-urls] Error:', err);
    res.status(500).json({ code: 'internal', message: 'Failed to generate upload URLs' });
  }
});

export { router as uploadUrlsRouter };
