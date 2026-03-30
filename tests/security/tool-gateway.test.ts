/**
 * Security Tests — Tool Gateway
 *
 * Tests for Sprint 6 security hardening.
 */

import { describe, it, expect, beforeEach } from 'vitest'; // Or jest
import { mintToolToken, verifyToolToken, isToolAuthorized, isTenantConsistent } from '../../packages/server/src/lib/security/token-service';
import { ReplayStore } from '../../packages/server/src/lib/security/replay-store';
import { assertTenantAccess, assertR2PathScoped, TenantAccessError } from '../../packages/server/src/lib/security/tenant-guard';

describe('Token Service', () => {
  it('mints and verifies a valid token', () => {
    const token = mintToolToken({
      tenantId: 'org_123',
      jobId: 'job_456',
      allowedTools: ['approve_asset', 'reject_asset'],
    });
    const result = verifyToolToken(token);
    expect(result.valid).toBe(true);
    expect(result.claims?.tenant_id).toBe('org_123');
    expect(result.claims?.job_id).toBe('job_456');
    expect(result.claims?.allowed_tools).toEqual(['approve_asset', 'reject_asset']);
  });

  it('rejects expired token', () => {
    const token = mintToolToken({
      tenantId: 'org_123',
      jobId: 'job_456',
      allowedTools: ['approve_asset'],
      ttlMs: -1000, // Already expired
    });
    const result = verifyToolToken(token);
    expect(result.valid).toBe(false);
    expect(result.error?.code).toBe('TOOL_TOKEN_EXPIRED');
  });

  it('rejects tampered token', () => {
    const token = mintToolToken({
      tenantId: 'org_123',
      jobId: 'job_456',
      allowedTools: ['approve_asset'],
    });
    const tampered = token.slice(0, -5) + 'XXXXX';
    const result = verifyToolToken(tampered);
    expect(result.valid).toBe(false);
    expect(result.error?.code).toBe('TOOL_TOKEN_INVALID');
  });

  it('rejects malformed token', () => {
    expect(verifyToolToken('').valid).toBe(false);
    expect(verifyToolToken('not.a.token.at.all').valid).toBe(false);
    expect(verifyToolToken('abc').valid).toBe(false);
  });

  it('checks tool authorization', () => {
    const token = mintToolToken({
      tenantId: 'org_123',
      jobId: 'job_456',
      allowedTools: ['approve_asset'],
    });
    const result = verifyToolToken(token);
    expect(isToolAuthorized(result.claims!, 'approve_asset')).toBe(true);
    expect(isToolAuthorized(result.claims!, 'reject_asset')).toBe(false);
  });

  it('checks tenant consistency', () => {
    const token = mintToolToken({
      tenantId: 'org_123',
      jobId: 'job_456',
      allowedTools: ['approve_asset'],
    });
    const result = verifyToolToken(token);
    expect(isTenantConsistent(result.claims!, 'org_123', 'job_456')).toBe(true);
    expect(isTenantConsistent(result.claims!, 'org_999', 'job_456')).toBe(false);
    expect(isTenantConsistent(result.claims!, 'org_123', 'job_999')).toBe(false);
  });
});

describe('Replay Store', () => {
  let store: ReplayStore;

  beforeEach(() => {
    store = new ReplayStore(60000);
  });

  it('allows first use of jti', () => {
    const result = store.consumeOrReject('jti_1', 'org_123', 'job_456', Math.floor(Date.now()/1000) + 300);
    expect(result.consumed).toBe(true);
    expect(result.replayDetected).toBe(false);
  });

  it('rejects duplicate jti', () => {
    store.consumeOrReject('jti_1', 'org_123', 'job_456', Math.floor(Date.now()/1000) + 300);
    const result = store.consumeOrReject('jti_1', 'org_123', 'job_456', Math.floor(Date.now()/1000) + 300);
    expect(result.consumed).toBe(false);
    expect(result.replayDetected).toBe(true);
  });

  it('allows different jtis', () => {
    store.consumeOrReject('jti_1', 'org_123', 'job_456', Math.floor(Date.now()/1000) + 300);
    const result = store.consumeOrReject('jti_2', 'org_123', 'job_456', Math.floor(Date.now()/1000) + 300);
    expect(result.consumed).toBe(true);
    expect(result.replayDetected).toBe(false);
  });
});

describe('Tenant Guard', () => {
  it('allows same-tenant access', () => {
    expect(() => assertTenantAccess('org_123', {
      resourceOrgId: 'org_123',
      resourceType: 'job',
      resourceId: 'job_456',
    })).not.toThrow();
  });

  it('denies cross-tenant access', () => {
    expect(() => assertTenantAccess('org_123', {
      resourceOrgId: 'org_999',
      resourceType: 'job',
      resourceId: 'job_456',
    })).toThrow(TenantAccessError);
  });

  it('allows shared R2 paths', () => {
    expect(() => assertR2PathScoped('org_123', 'org_123/project/file.bin')).not.toThrow();
  });

  it('denies cross-tenant R2 paths', () => {
    expect(() => assertR2PathScoped('org_123', 'org_999/project/file.bin')).toThrow(TenantAccessError);
  });
});
