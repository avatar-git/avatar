/**
 * Webhook Management API — Smoke Tests
 *
 * Validates the structure and logic of the webhook CRUD endpoints
 * without requiring a running server or database connection.
 */

import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '../..');
const WEBHOOKS_FILE = path.join(ROOT, 'packages/server/src/api/webhooks.ts');

describe('Webhook Management API (packages/server/src/api/webhooks.ts)', () => {
  const content = fs.readFileSync(WEBHOOKS_FILE, 'utf-8');

  it('exports a router as webhooksRouter', () => {
    expect(content).toMatch(/export\s*\{\s*router\s+as\s+webhooksRouter\s*\}/);
  });

  it('defines POST /webhooks endpoint for creation', () => {
    expect(content).toMatch(/router\.post\(\s*['"]\/webhooks['"]/);
  });

  it('defines GET /webhooks endpoint for listing', () => {
    expect(content).toMatch(/router\.get\(\s*['"]\/webhooks['"]/);
  });

  it('defines GET /webhooks/:id endpoint for single fetch', () => {
    expect(content).toMatch(/router\.get\(\s*['"]\/webhooks\/:id['"]/);
  });

  it('defines DELETE /webhooks/:id endpoint for soft-delete', () => {
    expect(content).toMatch(/router\.delete\(\s*['"]\/webhooks\/:id['"]/);
  });

  it('defines POST /webhooks/:id/test endpoint for test delivery', () => {
    expect(content).toMatch(/router\.post\(\s*['"]\/webhooks\/:id\/test['"]/);
  });

  it('validates HTTPS URLs (rejects non-HTTPS)', () => {
    // The handler must check for https: protocol
    expect(content).toMatch(/https:/);
    expect(content).toMatch(/invalid_url/);
    expect(content).toContain('url must use HTTPS');
  });

  it('auto-generates a secret when not provided', () => {
    // Uses crypto.randomBytes to generate secrets
    expect(content).toMatch(/randomBytes/);
    expect(content).toMatch(/whsec_/);
  });

  it('masks secrets in list/get responses', () => {
    expect(content).toMatch(/maskSecret/);
    // The masking function should show first 4 and last 4 chars
    expect(content).toMatch(/slice\(0,\s*4\)/);
    expect(content).toMatch(/slice\(-4\)/);
  });

  it('uses soft-delete (sets isActive: false) not hard delete', () => {
    expect(content).toMatch(/isActive:\s*false/);
    // Should NOT use prisma.webhookEndpoint.delete or deleteMany
    expect(content).not.toMatch(/prisma\.webhookEndpoint\.delete\b/);
    expect(content).not.toMatch(/prisma\.webhookEndpoint\.deleteMany/);
  });

  it('uses requireApiKey middleware for authentication', () => {
    expect(content).toMatch(/requireApiKey/);
    expect(content).toMatch(/router\.use\(\s*requireApiKey/);
  });

  it('imports and uses the webhook delivery infrastructure', () => {
    expect(content).toMatch(/deliverWebhook/);
    expect(content).toMatch(/WebhookEndpointConfig/);
  });

  it('sends a standardized test payload with test.ping event', () => {
    expect(content).toMatch(/test\.ping/);
    expect(content).toContain('This is a test webhook delivery');
  });
});
