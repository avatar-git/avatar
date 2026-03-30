/**
 * Security Audit Logger
 *
 * Every security-sensitive event is logged with full correlation context.
 * Append-only. In production: write to structured log store + MistralAuditEntry table.
 */

export type SecurityEventType =
  | 'TOOL_TOKEN_MINTED'
  | 'TOOL_TOKEN_MISSING'
  | 'TOOL_TOKEN_INVALID'
  | 'TOOL_TOKEN_VERIFIED'
  | 'TOOL_TOKEN_REJECTED'
  | 'TOOL_TOKEN_EXPIRED'
  | 'TOOL_TOKEN_REPLAYED'
  | 'TOOL_INVOCATION_SUCCESS'
  | 'TOOL_INVOCATION_DENIED'
  | 'TOOL_NOT_AUTHORIZED'
  | 'TOOL_TENANT_MISMATCH'
  | 'TOOL_JOB_MISMATCH'
  | 'TENANT_ACCESS_GRANTED'
  | 'TENANT_ACCESS_DENIED'
  | 'SIGNED_URL_MINTED'
  | 'SIGNED_URL_DENIED'
  | 'SIGNED_URL_TENANT_MISMATCH'
  | 'WEBHOOK_SIGNATURE_VERIFIED'
  | 'WEBHOOK_SIGNATURE_INVALID'
  | 'WEBHOOK_SIGNATURE_FAILED'
  | 'WEBHOOK_SECRET_MISSING'
  | 'WEBHOOK_REPLAY_DETECTED'
  | 'RATE_LIMIT_HIT';

export interface SecurityAuditEntry {
  id: string;
  event: SecurityEventType;
  requestId: string;
  tenantId: string;
  projectId?: string;
  jobId?: string;
  toolName?: string;
  decision: 'allow' | 'deny';
  reasonCode: string;
  details?: Record<string, unknown>;
  timestamp: string;
}

const auditLog: SecurityAuditEntry[] = [];

/**
 * Log a security event.
 */
export function logSecurityEvent(entry: Omit<SecurityAuditEntry, 'timestamp'>): void {
  const full: SecurityAuditEntry = {
    ...entry,
    timestamp: new Date().toISOString(),
  };
  auditLog.push(full);
  // Structured JSON log (production: send to log aggregator)
  console.log('[SECURITY]', JSON.stringify(full));
}

/**
 * Get audit log (for debugging/testing).
 */
export function getSecurityAuditLog(filters?: { tenantId?: string; event?: SecurityEventType }): SecurityAuditEntry[] {
  let result = [...auditLog];
  if (filters?.tenantId) result = result.filter((e) => e.tenantId === filters.tenantId);
  if (filters?.event) result = result.filter((e) => e.event === filters.event);
  return result;
}

/**
 * Clear audit log (for testing only).
 */
export function clearSecurityAuditLog(): void {
  auditLog.length = 0;
}
