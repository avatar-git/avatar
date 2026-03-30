/**
 * MetaHuman Handoff API
 *
 * Manages the handoff from server reconstruction to Unreal/MetaHuman conform.
 *
 * Key principle: MetaHuman receives a pre-computed identity package.
 * MetaHuman does NOT generate identity — it operationalizes it into a rig.
 *
 * Endpoints:
 *   POST /metahuman/package    — Build handoff package for Unreal
 *   GET  /metahuman/package/:id — Get package status and download URLs
 */

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import type { MetaHumanPackage } from '../types.js';

export const metahumanRouter = Router();

const packages = new Map<string, MetaHumanPackage>();

/**
 * POST /metahuman/package
 * Build the MetaHuman-optimized identity handoff package.
 *
 * This package is specifically designed for:
 * - MetaHuman Identity Plugin ingestion
 * - Mesh-to-MetaHuman conform workflow
 * - Maximum likeness preservation through the conform process
 *
 * Package requirements for best MetaHuman conform results:
 * - Clean mesh topology (FLAME 5023 vertices, no holes)
 * - Stable landmarks with known correspondence to FLAME topology
 * - Neutral expression (no smile/frown bias)
 * - Consistent head pose (near-frontal canonical)
 * - Clean albedo texture (no shadows, balanced lighting)
 * - Face region properly segmented (no neck/clothing artifacts)
 */
metahumanRouter.post('/package', async (req: Request, res: Response) => {
  const { jobId, userId } = req.body;

  const pkg: MetaHumanPackage = {
    id: uuidv4(),
    jobId,
    userId: userId || 'unknown',
    status: 'ASSEMBLING',
    contents: {
      meshObj: `metahuman_package/${jobId}/mesh.obj`,
      albedoPng: `metahuman_package/${jobId}/albedo_1024.png`,
      normalPng: `metahuman_package/${jobId}/normal_1024.png`,
      displacementExr: `metahuman_package/${jobId}/displacement_256.exr`,
      identityJson: `metahuman_package/${jobId}/identity.json`,
      metadataJson: `metahuman_package/${jobId}/metadata.json`,
    },
    createdAt: new Date().toISOString(),
  };

  packages.set(pkg.id, pkg);

  // In production: dispatch to MetaHuman package assembly worker
  res.json({
    packageId: pkg.id,
    status: pkg.status,
    contents: pkg.contents,
    message:
      'Identity package is being assembled for MetaHuman conform. ' +
      'The Unreal worker will ingest this package via Mesh-to-MetaHuman workflow.',
  });
});

/**
 * GET /metahuman/package/:id
 */
metahumanRouter.get('/package/:id', (req: Request, res: Response) => {
  const pkg = packages.get(String(req.params.id));
  if (!pkg) {
    res.status(404).json({ error: 'Package not found' });
    return;
  }
  res.json(pkg);
});
