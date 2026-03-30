/**
 * Branding Configuration API
 *
 * Manages per-project branding settings (colors, logos, themes)
 * stored in Project.brandingConfig.
 *
 * Endpoints:
 *   GET  /branding/:projectId — get branding config
 *   PUT  /branding/:projectId — update branding config
 */

import { Router, Request, Response } from 'express';

export const brandingRouter = Router();

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface BrandingConfig {
  primaryColor?: string;
  secondaryColor?: string;
  backgroundColor?: string;
  logoUrl?: string;
  fontFamily?: string;
  borderRadius?: number;
  customCSS?: string;
  companyName?: string;
  watermarkEnabled?: boolean;
}

// In-memory store (replace with Prisma Project.brandingConfig in production)
const brandingStore = new Map<string, BrandingConfig>();

// ---------------------------------------------------------------------------
// GET /branding/:projectId
// ---------------------------------------------------------------------------

brandingRouter.get('/:projectId', (req: Request, res: Response) => {
  const { projectId } = req.params;

  if (!projectId) {
    res.status(400).json({ code: 'invalid_input', message: 'projectId is required' });
    return;
  }

  const config = brandingStore.get(projectId) ?? {};

  res.json({
    projectId,
    branding: config,
  });
});

// ---------------------------------------------------------------------------
// PUT /branding/:projectId
// ---------------------------------------------------------------------------

brandingRouter.put('/:projectId', (req: Request, res: Response) => {
  const { projectId } = req.params;
  const body = req.body as BrandingConfig;

  if (!projectId) {
    res.status(400).json({ code: 'invalid_input', message: 'projectId is required' });
    return;
  }

  // Validate color formats if provided
  const colorFields = ['primaryColor', 'secondaryColor', 'backgroundColor'] as const;
  for (const field of colorFields) {
    if (body[field] && !/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(body[field]!)) {
      res.status(400).json({
        code: 'invalid_color',
        message: `${field} must be a valid hex color (e.g., #ff0000)`,
      });
      return;
    }
  }

  const existing = brandingStore.get(projectId) ?? {};
  const updated: BrandingConfig = { ...existing, ...body };
  brandingStore.set(projectId, updated);

  res.json({
    projectId,
    branding: updated,
    updatedAt: new Date().toISOString(),
  });
});
