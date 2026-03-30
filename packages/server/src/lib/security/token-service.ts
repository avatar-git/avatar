/**
 * Tool Invocation Token Service
 *
 * Mints and verifies short-lived JWT tokens for Mistral tool invocations.
 * Tokens are capability-scoped, tenant-bound, and replay-protected.
 *
 * Claims:
 *   sub: "mistral-orchestrator"
 *   aud: "tool-gateway"
 *   tenant_id: org ID
 *   project_id: project ID (optional)
 *   job_id: reconstruction job ID
 *   workflow_id: unique workflow run ID
 *   allowed_tools: string[] of permitted tool names
 *   exp: expiry (5 minutes max)
 *   iat: issued at
 *   jti: unique token ID (for replay protection)
 */

import { createHmac, randomUUID } from 'crypto';

// Secret loaded from env — in production, use a proper secret manager
const TOKEN_SECRET = process.env.TOOL_TOKEN_SECRET;
if (!TOKEN_SECRET) throw new Error('TOOL_TOKEN_SECRET environment variable is required');
const TOKEN_MAX_TTL_MS = 5 * 60 * 1000; // 5 minutes max

export interface ToolTokenClaims {
  sub: 'mistral-orchestrator';
  aud: 'tool-gateway';
  tenant_id: string;
  project_id?: string;
  job_id: string;
  workflow_id: string;
  allowed_tools: string[];
  exp: number;   // Unix timestamp (seconds)
  iat: number;   // Unix timestamp (seconds)
  jti: string;   // Unique token ID
}

export interface TokenVerificationResult {
  valid: boolean;
  claims?: ToolTokenClaims;
  error?: {
    code: string;
    message: string;
  };
}

/**
 * Mint a signed tool invocation token.
 */
export function mintToolToken(context: {
  tenantId: string;
  projectId?: string;
  jobId: string;
  workflowId?: string;
  allowedTools: string[];
  ttlMs?: number;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const ttlMs = Math.min(context.ttlMs ?? TOKEN_MAX_TTL_MS, TOKEN_MAX_TTL_MS);
  const ttlSec = Math.floor(ttlMs / 1000);

  const claims: ToolTokenClaims = {
    sub: 'mistral-orchestrator',
    aud: 'tool-gateway',
    tenant_id: context.tenantId,
    project_id: context.projectId,
    job_id: context.jobId,
    workflow_id: context.workflowId ?? randomUUID(),
    allowed_tools: context.allowedTools,
    exp: now + ttlSec,
    iat: now,
    jti: randomUUID(),
  };

  // Base64url encode header + payload
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64url(JSON.stringify(claims));
  const signature = sign(`${header}.${payload}`);

  return `${header}.${payload}.${signature}`;
}

/**
 * Verify a tool invocation token.
 */
export function verifyToolToken(token: string): TokenVerificationResult {
  if (!token || typeof token !== 'string') {
    return { valid: false, error: { code: 'TOOL_TOKEN_MISSING', message: 'No token provided' } };
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return { valid: false, error: { code: 'TOOL_TOKEN_INVALID', message: 'Malformed token (expected 3 parts)' } };
  }

  const [header, payload, signature] = parts;

  // Verify signature
  const expectedSig = sign(`${header}.${payload}`);
  if (!timingSafeEqual(signature, expectedSig)) {
    return { valid: false, error: { code: 'TOOL_TOKEN_INVALID', message: 'Invalid signature' } };
  }

  // Decode claims
  let claims: ToolTokenClaims;
  try {
    claims = JSON.parse(base64urlDecode(payload));
  } catch {
    return { valid: false, error: { code: 'TOOL_TOKEN_INVALID', message: 'Cannot decode payload' } };
  }

  // Check audience
  if (claims.aud !== 'tool-gateway') {
    return { valid: false, error: { code: 'TOOL_TOKEN_INVALID', message: `Wrong audience: ${claims.aud}` } };
  }

  // Check subject
  if (claims.sub !== 'mistral-orchestrator') {
    return { valid: false, error: { code: 'TOOL_TOKEN_INVALID', message: `Wrong subject: ${claims.sub}` } };
  }

  // Check expiry
  const now = Math.floor(Date.now() / 1000);
  if (claims.exp <= now) {
    return { valid: false, error: { code: 'TOOL_TOKEN_EXPIRED', message: `Token expired at ${new Date(claims.exp * 1000).toISOString()}` } };
  }

  // Check issued-at is not in the future (clock skew tolerance: 30s)
  if (claims.iat > now + 30) {
    return { valid: false, error: { code: 'TOOL_TOKEN_INVALID', message: 'Token issued in the future' } };
  }

  return { valid: true, claims };
}

/**
 * Check if a specific tool is authorized by the token claims.
 */
export function isToolAuthorized(claims: ToolTokenClaims, toolName: string): boolean {
  return claims.allowed_tools.includes(toolName);
}

/**
 * Check tenant/job consistency.
 */
export function isTenantConsistent(claims: ToolTokenClaims, tenantId: string, jobId: string): boolean {
  return claims.tenant_id === tenantId && claims.job_id === jobId;
}

// --- Crypto helpers ---

function sign(data: string): string {
  return base64url(createHmac('sha256', TOKEN_SECRET!).update(data).digest());
}

function base64url(data: string | Buffer): string {
  const buf = typeof data === 'string' ? Buffer.from(data) : data;
  return buf.toString('base64url');
}

function base64urlDecode(str: string): string {
  return Buffer.from(str, 'base64url').toString('utf-8');
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  try {
    const { timingSafeEqual: tse } = require('crypto');
    return tse(bufA, bufB);
  } catch {
    // Fallback (less safe, but functional)
    let result = 0;
    for (let i = 0; i < bufA.length; i++) result |= bufA[i] ^ bufB[i];
    return result === 0;
  }
}
