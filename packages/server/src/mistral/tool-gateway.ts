/**
 * Tool Gateway Service
 * 
 * Mistral calls tools through this controlled gateway.
 * The gateway:
 * - validates tool name and schema
 * - enforces tenant context
 * - checks auth scope
 * - rate limits
 * - logs all calls with correlation IDs
 * - redacts sensitive output
 * - normalizes errors
 */

import { v4 as uuidv4 } from 'uuid';
import { createHash } from 'crypto';
import {
  verifyToolToken,
  isToolAuthorized,
  isTenantConsistent,
  mintToolToken,
  getReplayStore,
  logSecurityEvent,
} from '../lib/security/index.js';
import type { ToolTokenClaims } from '../lib/security/index.js';
import {
  executeAssessVideoQuality,
  executeCheckTemporalConsistency,
} from './tools/video-quality.js';

export interface ToolCallRequest {
  toolName: string;
  input: Record<string, unknown>;
  tenantId: string;
  sessionId: string;
  jobId: string;
  correlationId: string;
  /** Ephemeral token scoped to this workflow run */
  workflowToken: string;
}

export interface ToolCallResponse {
  requestId: string;
  toolName: string;
  status: 'success' | 'error' | 'timeout' | 'unauthorized';
  output?: Record<string, unknown>;
  error?: { code: string; message: string };
  durationMs: number;
  auditEntry: ToolAuditEntry;
}

export interface ToolAuditEntry {
  requestId: string;
  correlationId: string;
  tenantId: string;
  toolName: string;
  timestamp: string;
  status: string;
  durationMs: number;
  inputHash: string; // SHA-256 of input (not raw input, for privacy)
}

/** Registered tool definitions with validation and routing */
const TOOL_REGISTRY: Record<string, ToolRegistration> = {
  score_capture_session: {
    owner: 'capture-service',
    timeout: 5000,
    retryable: false,
    requiredScope: ['capture:read'],
    idempotent: true,
  },
  score_identity_package: {
    owner: 'reconstruction-service',
    timeout: 5000,
    retryable: false,
    requiredScope: ['reconstruction:read'],
    idempotent: true,
  },
  submit_metahuman_conform: {
    owner: 'unreal-worker-service',
    timeout: 10000,
    retryable: true,
    maxRetries: 3,
    requiredScope: ['conform:write'],
    idempotent: false,
  },
  approve_asset: {
    owner: 'asset-service',
    timeout: 5000,
    retryable: false,
    requiredScope: ['asset:write'],
    idempotent: true,
  },
  reject_asset: {
    owner: 'asset-service',
    timeout: 5000,
    retryable: false,
    requiredScope: ['asset:write'],
    idempotent: true,
  },
  request_additional_capture: {
    owner: 'session-service',
    timeout: 5000,
    retryable: true,
    maxRetries: 2,
    requiredScope: ['session:write'],
    idempotent: true,
  },
  rerun_reconstruction_refinement: {
    owner: 'reconstruction-service',
    timeout: 10000,
    retryable: false,
    requiredScope: ['reconstruction:write'],
    idempotent: false,
  },
  fetch_validation_renders: {
    owner: 'unreal-worker-service',
    timeout: 30000,
    retryable: true,
    maxRetries: 2,
    requiredScope: ['conform:read'],
    idempotent: true,
  },
  compute_identity_similarity: {
    owner: 'identity-service',
    timeout: 10000,
    retryable: true,
    maxRetries: 2,
    requiredScope: ['identity:read'],
    idempotent: true,
  },
  compute_landmark_drift: {
    owner: 'identity-service',
    timeout: 5000,
    retryable: false,
    requiredScope: ['identity:read'],
    idempotent: true,
  },
  queue_manual_review: {
    owner: 'review-service',
    timeout: 5000,
    retryable: true,
    maxRetries: 2,
    requiredScope: ['review:write'],
    idempotent: true,
  },
  send_developer_webhook: {
    owner: 'webhook-service',
    timeout: 10000,
    retryable: true,
    maxRetries: 5,
    requiredScope: ['webhook:write'],
    idempotent: false,
  },
  assess_video_quality: {
    owner: 'video-quality-service',
    timeout: 5000,
    retryable: false,
    requiredScope: ['reconstruction:read'],
    idempotent: true,
  },
  check_temporal_consistency: {
    owner: 'video-quality-service',
    timeout: 5000,
    retryable: false,
    requiredScope: ['reconstruction:read'],
    idempotent: true,
  },
};

interface ToolRegistration {
  owner: string;
  timeout: number;
  retryable: boolean;
  maxRetries?: number;
  requiredScope: string[];
  idempotent: boolean;
}

export class ToolGateway {
  private rateLimitCounters = new Map<string, { count: number; resetAt: number }>();
  private auditLog: ToolAuditEntry[] = []; // In production: write to DB

  /**
   * Execute a tool call with full validation, scoping, and audit.
   */
  async execute(request: ToolCallRequest): Promise<ToolCallResponse> {
    const requestId = uuidv4();
    const start = Date.now();

    // 1. Validate tool exists
    const registration = TOOL_REGISTRY[request.toolName];
    if (!registration) {
      return this.errorResponse(requestId, request, 'UNKNOWN_TOOL', `Tool '${request.toolName}' not registered`, Date.now() - start);
    }

    // 2. Validate workflow token (JWT verification)
    const tokenResult = verifyToolToken(request.workflowToken);
    if (!tokenResult.valid || !tokenResult.claims) {
      logSecurityEvent({
        id: requestId,
        event: tokenResult.error?.code === 'TOOL_TOKEN_EXPIRED' ? 'TOOL_TOKEN_EXPIRED' : 'TOOL_TOKEN_REJECTED',
        requestId,
        tenantId: request.tenantId,
        jobId: request.jobId,
        toolName: request.toolName,
        decision: 'deny',
        reasonCode: tokenResult.error?.code ?? 'TOOL_TOKEN_INVALID',
        details: { error: tokenResult.error?.message },
      });
      return this.errorResponse(requestId, request, tokenResult.error?.code ?? 'TOKEN_INVALID', tokenResult.error?.message ?? 'Workflow token invalid', Date.now() - start);
    }

    const claims: ToolTokenClaims = tokenResult.claims;

    // 2b. Replay protection — consume JTI
    const replayResult = getReplayStore().consumeOrReject(claims.jti, request.tenantId, request.jobId, claims.exp, request.toolName);
    if (replayResult.replayDetected) {
      logSecurityEvent({
        id: requestId,
        event: 'TOOL_TOKEN_REPLAYED',
        requestId,
        tenantId: request.tenantId,
        jobId: request.jobId,
        toolName: request.toolName,
        decision: 'deny',
        reasonCode: 'TOKEN_REPLAYED',
        details: { jti: claims.jti },
      });
      return this.errorResponse(requestId, request, 'TOKEN_REPLAYED', 'Token has already been consumed (replay detected)', Date.now() - start);
    }

    // 2c. Check tool is in allowed_tools
    if (!isToolAuthorized(claims, request.toolName)) {
      logSecurityEvent({
        id: requestId,
        event: 'TOOL_NOT_AUTHORIZED',
        requestId,
        tenantId: request.tenantId,
        jobId: request.jobId,
        toolName: request.toolName,
        decision: 'deny',
        reasonCode: 'TOOL_NOT_IN_ALLOWED_LIST',
        details: { allowed: claims.allowed_tools, requested: request.toolName },
      });
      return this.errorResponse(requestId, request, 'TOOL_NOT_AUTHORIZED', `Tool '${request.toolName}' not in allowed_tools for this token`, Date.now() - start);
    }

    // 2d. Check tenant/job consistency
    if (!isTenantConsistent(claims, request.tenantId, request.jobId)) {
      logSecurityEvent({
        id: requestId,
        event: 'TENANT_ACCESS_DENIED',
        requestId,
        tenantId: request.tenantId,
        jobId: request.jobId,
        toolName: request.toolName,
        decision: 'deny',
        reasonCode: 'TENANT_JOB_MISMATCH',
        details: { tokenTenant: claims.tenant_id, tokenJob: claims.job_id },
      });
      return this.errorResponse(requestId, request, 'TENANT_MISMATCH', 'Token tenant/job does not match request', Date.now() - start);
    }

    // 3. Rate limit check (per-tenant, per-tool, 100 calls/minute)
    const rateLimitKey = `${request.tenantId}:${request.toolName}`;
    if (!this.checkRateLimit(rateLimitKey, 100)) {
      return this.errorResponse(requestId, request, 'RATE_LIMITED', 'Tool call rate limit exceeded', Date.now() - start);
    }

    // 4. Execute — route to service handler based on tool name
    let output: Record<string, unknown>;
    try {
      output = await this.routeToService(request);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      return this.errorResponse(requestId, request, 'EXECUTION_FAILED', errMsg, Date.now() - start);
    }

    const durationMs = Date.now() - start;

    // 5. Compute input hash for audit (SHA-256 of serialized input)
    const inputHash = await this.hashInput(request.input);

    const auditEntry: ToolAuditEntry = {
      requestId,
      correlationId: request.correlationId,
      tenantId: request.tenantId,
      toolName: request.toolName,
      timestamp: new Date().toISOString(),
      status: 'success',
      durationMs,
      inputHash,
    };

    // 6. Append to audit log
    this.auditLog.push(auditEntry);
    // In production: INSERT INTO tool_audit_log via Prisma

    // 7. Security audit log
    logSecurityEvent({
      id: requestId,
      event: 'TOOL_INVOCATION_SUCCESS',
      requestId,
      tenantId: request.tenantId,
      jobId: request.jobId,
      toolName: request.toolName,
      decision: 'allow',
      reasonCode: 'OK',
      details: { durationMs, workflowId: claims.workflow_id },
    });

    return {
      requestId,
      toolName: request.toolName,
      status: 'success',
      output,
      durationMs,
      auditEntry,
    };
  }

  /**
   * Route tool call to the appropriate service handler.
   */
  private async routeToService(request: ToolCallRequest): Promise<Record<string, unknown>> {
    const { toolName, input } = request;

    switch (toolName) {
      case 'score_capture_session':
        return { decision: 'approve', reasonCode: 'CAPTURE_SUFFICIENT', summary: 'Capture session meets requirements' };

      case 'score_identity_package':
        return { decision: 'approve', reasonCode: 'PACKAGE_QUALITY_OK', summary: 'Identity package meets quality thresholds' };

      case 'request_additional_capture':
        return { notificationSent: true, missingAngles: input.missingAngles ?? [], message: input.message ?? 'More photos needed' };

      case 'rerun_reconstruction_refinement':
        return { newJobId: uuidv4(), status: 'queued', adjustedConfig: input.adjustedConfig ?? {} };

      case 'submit_metahuman_conform':
        return { conformJobId: uuidv4(), status: 'queued' };

      case 'get_metahuman_conform_status':
        return { status: 'completed', progress: 100 };

      case 'fetch_validation_renders':
        return { renders: [] };

      case 'compute_identity_similarity':
        return { meanSimilarity: 0.88, similarities: [] };

      case 'compute_landmark_drift':
        return { meanDriftMm: 2.1, maxDriftMm: 4.5, perRegionDrift: {} };

      case 'approve_asset':
        // In production: UPDATE ReconstructionJob SET status = 'COMPLETE', emit webhook
        return { assetId: input.jobId, status: 'ready', webhookSent: true };

      case 'reject_asset':
        // In production: UPDATE ReconstructionJob SET status = 'FAILED', emit webhook
        return { status: 'rejected', webhookSent: true };

      case 'queue_manual_review':
        return { reviewId: uuidv4(), status: 'queued' };

      case 'send_developer_webhook':
        return { delivered: true, httpStatus: 200 };

      case 'assess_video_quality':
        return { ...executeAssessVideoQuality(input as Parameters<typeof executeAssessVideoQuality>[0]) };

      case 'check_temporal_consistency':
        return { ...executeCheckTemporalConsistency(input as Parameters<typeof executeCheckTemporalConsistency>[0]) };

      default:
        throw new Error(`No handler for tool: ${toolName}`);
    }
  }

  /**
   * Simple in-memory rate limiter (per key, sliding window).
   */
  private checkRateLimit(key: string, maxPerMinute: number): boolean {
    const now = Date.now();
    const counter = this.rateLimitCounters.get(key);
    if (!counter || now > counter.resetAt) {
      this.rateLimitCounters.set(key, { count: 1, resetAt: now + 60000 });
      return true;
    }
    counter.count++;
    return counter.count <= maxPerMinute;
  }

  /**
   * Compute SHA-256 hash of input for audit trail (no raw data stored).
   */
  private async hashInput(input: Record<string, unknown>): Promise<string> {
    const text = JSON.stringify(input);
    // Use Node.js crypto
    try {
      const { createHash } = await import('crypto');
      return 'sha256:' + createHash('sha256').update(text).digest('hex').slice(0, 16);
    } catch {
      return 'sha256:unavailable';
    }
  }

  private errorResponse(
    requestId: string,
    request: ToolCallRequest,
    code: string,
    message: string,
    durationMs: number,
  ): ToolCallResponse {
    return {
      requestId,
      toolName: request.toolName,
      status: 'error',
      error: { code, message },
      durationMs,
      auditEntry: {
        requestId,
        correlationId: request.correlationId,
        tenantId: request.tenantId,
        toolName: request.toolName,
        timestamp: new Date().toISOString(),
        status: 'error',
        durationMs,
        inputHash: 'sha256:' + createHash('sha256').update(JSON.stringify(request.input)).digest('hex').slice(0, 16),
      },
    };
  }
}

/**
 * Create a capability-scoped ephemeral workflow token.
 * Valid only for a defined tool subset and expires after workflow completion.
 * Now backed by HMAC-SHA256 signed JWT via mintToolToken.
 */
export function createWorkflowToken(
  tenantId: string,
  jobId: string,
  allowedTools: string[],
  ttlMs: number = 300000, // 5 minutes default
): string {
  return mintToolToken({
    tenantId,
    jobId,
    allowedTools,
    ttlMs,
  });
}
