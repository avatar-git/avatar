/**
 * Capture Session API
 *
 * Handles the upload and validation of user photos from the browser.
 * Browser sends curated image bundle + alignment/landmark metadata.
 *
 * Endpoints:
 *   POST /capture/session   — Create a new capture session
 *   POST /capture/analyze   — Validate uploaded images (quality, coverage)
 *   GET  /capture/:id       — Get session status
 */

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import type { CaptureSession, AlignmentMetadata } from '../types.js';

export const captureRouter = Router();

// In-memory store (replace with database in production)
const sessions = new Map<string, CaptureSession>();

/**
 * POST /capture/session
 * Create a new capture session. Browser calls this before uploading images.
 */
captureRouter.post('/session', (req: Request, res: Response) => {
  const { userId, tier, inputMode, imageCount } = req.body;

  const session: CaptureSession = {
    id: uuidv4(),
    userId: userId || 'anonymous',
    tier: tier || 'STANDARD',
    inputMode: inputMode || 'THREE_PHOTOS',
    imageCount: imageCount || 3,
    status: 'UPLOADING',
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(), // 1 hour
  };

  sessions.set(session.id, session);

  res.json({
    sessionId: session.id,
    uploadUrl: `/capture/${session.id}/upload`,
    expiresAt: session.expiresAt,
  });
});

/**
 * POST /capture/analyze
 * Validate the uploaded image set: quality, head pose coverage, alignment.
 * Returns a readiness report for the reconstruction pipeline.
 */
captureRouter.post('/analyze', async (req: Request, res: Response) => {
  const { sessionId, alignmentData } = req.body as {
    sessionId: string;
    alignmentData: AlignmentMetadata[];
  };

  const session = sessions.get(sessionId);
  if (!session) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }

  // Validate coverage and quality
  const analysis = analyzeCapture(alignmentData, session.tier);

  session.status = analysis.ready ? 'READY' : 'ANALYZING';
  session.alignmentData = alignmentData;

  res.json({
    sessionId,
    ready: analysis.ready,
    coverage: analysis.coverage,
    qualityReport: analysis.qualityReport,
    recommendations: analysis.recommendations,
  });
});

/**
 * GET /capture/:id
 */
captureRouter.get('/:id', (req: Request, res: Response) => {
  const session = sessions.get(req.params.id);
  if (!session) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }
  res.json(session);
});

// --- Internal helpers ---

function analyzeCapture(
  alignments: AlignmentMetadata[],
  tier: string,
) {
  const coverage = {
    frontal: false,
    left45: false,
    right45: false,
    left90: false,
    right90: false,
    totalViews: alignments.length,
  };

  let totalQuality = 0;

  for (const a of alignments) {
    totalQuality += a.quality;
    const yaw = a.headPose.yaw;
    if (Math.abs(yaw) < 15) coverage.frontal = true;
    if (yaw > 30 && yaw < 60) coverage.left45 = true;
    if (yaw < -30 && yaw > -60) coverage.right45 = true;
    if (yaw > 75) coverage.left90 = true;
    if (yaw < -75) coverage.right90 = true;
  }

  const avgQuality = totalQuality / Math.max(alignments.length, 1);
  const requiredViews = tier === 'ULTRA' || tier === 'SERVER' ? 12 : tier === 'STANDARD' ? 3 : 1;

  const recommendations: string[] = [];
  if (!coverage.frontal) recommendations.push('Need a clear frontal view');
  if (tier !== 'QUICK' && !coverage.left45) recommendations.push('Need a left 45-degree view');
  if (tier !== 'QUICK' && !coverage.right45) recommendations.push('Need a right 45-degree view');
  if (avgQuality < 0.6) recommendations.push('Image quality is low — improve lighting');

  return {
    ready: coverage.frontal && alignments.length >= requiredViews && avgQuality > 0.5,
    coverage,
    qualityReport: {
      averageQuality: avgQuality,
      viewCount: alignments.length,
      requiredViews,
    },
    recommendations,
  };
}
