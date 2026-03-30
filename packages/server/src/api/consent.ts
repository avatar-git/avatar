/**
 * Consent Management API — Real Prisma Persistence
 *
 * POST   /v1/consent        — Record consent
 * GET    /v1/consent        — Check current state
 * DELETE /v1/consent/:type  — Revoke consent (soft delete)
 *
 * Persisted in Supabase Postgres via Prisma AnalyticsConsent model.
 */

import { Router } from 'express';

const router = Router();

const VALID_TYPES = ['analytics', 'marketing', 'geo_tracking'];

router.post('/consent', async (req, res) => {
  const { consentType, granted } = req.body ?? {};
  const orgId = req.ctx?.orgId ?? 'anonymous';

  if (!consentType || !VALID_TYPES.includes(consentType)) {
    return res.status(400).json({ code: 'invalid_type', message: `consentType must be one of: ${VALID_TYPES.join(', ')}` });
  }
  if (typeof granted !== 'boolean') {
    return res.status(400).json({ code: 'invalid_granted', message: 'granted must be a boolean' });
  }

  try {
    const { prisma } = await import('../lib/prisma.js');

    // Upsert: if consent for this org+type exists, update it
    await prisma.analyticsConsent.create({
      data: {
        orgId,
        consentType,
        granted,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']?.slice(0, 255),
      },
    });

    res.json({ status: 'recorded', consentType, granted });
  } catch (err) {
    console.error('[consent] Record failed:', err);
    res.status(500).json({ code: 'internal', message: 'Failed to record consent' });
  }
});

router.get('/consent', async (req, res) => {
  const orgId = req.ctx?.orgId ?? 'anonymous';

  try {
    const { prisma } = await import('../lib/prisma.js');

    const consents = await prisma.analyticsConsent.findMany({
      where: { orgId, revokedAt: null },
      select: { consentType: true, granted: true, grantedAt: true },
      orderBy: { grantedAt: 'desc' },
    });

    res.json({ consents });
  } catch (err) {
    console.error('[consent] List failed:', err);
    res.status(500).json({ code: 'internal', message: 'Failed to list consents' });
  }
});

router.delete('/consent/:type', async (req, res) => {
  const orgId = req.ctx?.orgId ?? 'anonymous';
  const { type } = req.params;

  if (!VALID_TYPES.includes(type)) {
    return res.status(400).json({ code: 'invalid_type', message: `consentType must be one of: ${VALID_TYPES.join(', ')}` });
  }

  try {
    const { prisma } = await import('../lib/prisma.js');

    await prisma.analyticsConsent.updateMany({
      where: { orgId, consentType: type, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    res.json({ status: 'revoked', consentType: type });
  } catch (err) {
    console.error('[consent] Revoke failed:', err);
    res.status(500).json({ code: 'internal', message: 'Failed to revoke consent' });
  }
});

export { router as consentRouter };
