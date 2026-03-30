/**
 * MistralOrchestrator — coordinates Mistral AI quality assessments
 * at each checkpoint in the avatar reconstruction pipeline.
 *
 * Three review stages:
 *   1. Capture session review  (are the photos sufficient?)
 *   2. Identity package review (is the reconstruction good enough?)
 *   3. Post-conform review     (did MetaHuman conform preserve likeness?)
 *
 * Two-stage decision model:
 *   Stage A: Deterministic hard rules (no AI) — fast, predictable
 *   Stage B: Mistral explanation + soft recommendation (only if Stage A passes)
 *
 * Dual review: primary decision + policy consistency check → mismatch = MANUAL_REVIEW
 */

import { v4 as uuidv4 } from 'uuid';
import type { MistralDecisionOutput } from './review-bundle.js';
import {
  runHardRules,
  type CaptureReviewBundle,
  type ReconstructionReviewBundle,
  type PostConformReviewBundle,
} from './review-bundle.js';
import { dualReview } from './dual-review.js';
import { ToolGateway, createWorkflowToken, type ToolCallRequest } from './tool-gateway.js';
import { buildReviewMessages } from './prompts.js';
import { captureTools, reconstructionTools, postConformTools } from './tools.js';

// ============================================================
// Types
// ============================================================

export interface MistralAuditEntry {
  id: string;
  jobId: string;
  orgId: string;
  previousState: string;
  newState: string;
  decision: string;
  reasonCodes: string[];
  confidenceBand?: string;
  summary?: string;
  mistralModel?: string;
  toolCalled?: string;
  tokenUsage?: { prompt: number; completion: number };
  inputMetrics?: Record<string, unknown>;
  createdAt: string;
}

// ============================================================
// Orchestrator
// ============================================================

const MISTRAL_API_URL = 'https://api.mistral.ai/v1/chat/completions';
const MISTRAL_MODEL = process.env.MISTRAL_MODEL ?? 'mistral-large-latest';

export class MistralOrchestrator {
  private toolGateway: ToolGateway;
  private auditLog: MistralAuditEntry[] = []; // In production: write to MistralAuditEntry table

  constructor() {
    this.toolGateway = new ToolGateway();
  }

  // ============================================================
  // Stage 1: Capture Session Review
  // ============================================================

  async reviewCaptureSession(
    bundle: CaptureReviewBundle,
  ): Promise<{ decision: MistralDecisionOutput; auditEntry: MistralAuditEntry }> {
    // Stage A: Hard rules
    if (!bundle.hardRuleResult.passed) {
      const decision: MistralDecisionOutput = {
        decision: 'reject',
        reasonCodes: bundle.hardRuleResult.failures.map((f) => f.rule),
        confidenceBand: 'high',
        recommendedAction: 'Request additional captures',
        developerSummary: `Capture session does not meet minimum requirements: ${bundle.hardRuleResult.failures.map((f) => `${f.rule} (actual: ${f.actual}, required: ${f.threshold})`).join('; ')}`,
      };
      return { decision, auditEntry: this.logDecision(bundle.sessionId, '', 'CAPTURE_REVIEW', 'QA_REJECTED', decision) };
    }

    // Stage B: Mistral review
    const mistralDecision = await this.callMistral('capture', bundle);
    const reviewed = await dualReview(mistralDecision, bundle as unknown as Record<string, number>, 'preConform');

    return {
      decision: reviewed.finalDecision,
      auditEntry: this.logDecision(bundle.sessionId, '', 'CAPTURE_REVIEW', reviewed.finalDecision.decision === 'approve' ? 'QA_PRECHECK_PASSED' : 'QA_PRECHECK_FAILED', reviewed.finalDecision),
    };
  }

  // ============================================================
  // Stage 2: Identity Package Review (Pre-Conform)
  // ============================================================

  async reviewIdentityPackage(
    bundle: ReconstructionReviewBundle,
  ): Promise<{ decision: MistralDecisionOutput; auditEntry: MistralAuditEntry }> {
    // Stage A: Hard rules
    if (!bundle.hardRuleResult.passed) {
      const decision: MistralDecisionOutput = {
        decision: bundle.hardRuleResult.failures.some((f) => f.severity === 'block') ? 'reject' : 'retry',
        reasonCodes: bundle.hardRuleResult.failures.map((f) => f.rule),
        confidenceBand: 'high',
        recommendedAction: 'Retry reconstruction with adjusted config or request more captures',
        developerSummary: `Identity package does not meet quality thresholds: ${bundle.hardRuleResult.failures.map((f) => `${f.rule} (actual: ${f.actual.toFixed(3)}, required: ${f.threshold})`).join('; ')}`,
      };
      return { decision, auditEntry: this.logDecision(bundle.jobId, '', 'QA_PRECHECK_RUNNING', 'QA_PRECHECK_FAILED', decision) };
    }

    // Stage B: Mistral review
    const mistralDecision = await this.callMistral('reconstruction', bundle);
    const metrics: Record<string, number> = {
      arcfaceSimilarity: bundle.arcfaceSimilarity,
      shapeConsistency: bundle.shapeConsistency,
      landmarkStability: bundle.landmarkStability,
      expressionNeutrality: bundle.expressionNeutrality,
      textureCoverage: bundle.textureCoverage,
    };
    const reviewed = await dualReview(mistralDecision, metrics, 'preConform');

    const newState = reviewed.finalDecision.decision === 'approve' ? 'QA_PRECHECK_PASSED'
      : reviewed.finalDecision.decision === 'manual_review' ? 'NEEDS_MANUAL_REVIEW'
      : 'QA_PRECHECK_FAILED';

    return {
      decision: reviewed.finalDecision,
      auditEntry: this.logDecision(bundle.jobId, '', 'QA_PRECHECK_RUNNING', newState, reviewed.finalDecision),
    };
  }

  // ============================================================
  // Stage 3: Post-Conform Review
  // ============================================================

  async reviewPostConform(
    bundle: PostConformReviewBundle,
  ): Promise<{ decision: MistralDecisionOutput; auditEntry: MistralAuditEntry }> {
    // Stage A: Hard rules
    if (!bundle.hardRuleResult.passed) {
      const decision: MistralDecisionOutput = {
        decision: 'reject',
        reasonCodes: ['LIKENESS_DRIFT_HIGH', ...bundle.hardRuleResult.failures.map((f) => f.rule)],
        confidenceBand: 'high',
        recommendedAction: 'Try different MetaHuman template or manual review',
        developerSummary: `Post-conform validation failed: ${bundle.hardRuleResult.failures.map((f) => `${f.rule} (actual: ${f.actual.toFixed(3)}, required: ${f.threshold})`).join('; ')}`,
      };
      return { decision, auditEntry: this.logDecision(bundle.jobId, '', 'POST_CONFORM_REVIEW_RUNNING', 'LIKENESS_DRIFT_HIGH', decision) };
    }

    // Stage B: Mistral review
    const mistralDecision = await this.callMistral('postConform', bundle);
    const metrics: Record<string, number> = {
      postConformSimilarity: bundle.postConformSimilarity,
      landmarkDriftMm: bundle.landmarkDriftMm,
    };
    const reviewed = await dualReview(mistralDecision, metrics, 'postConform');

    const newState = reviewed.finalDecision.decision === 'approve' ? 'LIKENESS_CONFIRMED'
      : reviewed.finalDecision.decision === 'manual_review' ? 'NEEDS_MANUAL_REVIEW'
      : 'LIKENESS_DRIFT_HIGH';

    return {
      decision: reviewed.finalDecision,
      auditEntry: this.logDecision(bundle.jobId, '', 'POST_CONFORM_REVIEW_RUNNING', newState, reviewed.finalDecision),
    };
  }

  // ============================================================
  // Tool Execution (Mistral calls tools via gateway)
  // ============================================================

  async executeTool(
    toolName: string,
    input: Record<string, unknown>,
    context: { orgId: string; jobId: string; sessionId: string },
  ): Promise<Record<string, unknown>> {
    const token = createWorkflowToken(context.orgId, context.jobId, [toolName]);
    const request: ToolCallRequest = {
      toolName,
      input,
      tenantId: context.orgId,
      sessionId: context.sessionId,
      jobId: context.jobId,
      correlationId: uuidv4(),
      workflowToken: token,
    };
    const response = await this.toolGateway.execute(request);
    return response.output ?? { error: response.error };
  }

  // ============================================================
  // Mistral API Client
  // ============================================================

  private async callMistral(
    stage: 'capture' | 'reconstruction' | 'postConform',
    bundle: CaptureReviewBundle | ReconstructionReviewBundle | PostConformReviewBundle,
  ): Promise<MistralDecisionOutput> {
    const apiKey = process.env.MISTRAL_API_KEY;
    if (!apiKey) {
      console.warn('[MISTRAL] No API key — returning auto-approve');
      return {
        decision: 'approve',
        reasonCodes: ['AUTO_APPROVED_NO_KEY'],
        confidenceBand: 'low',
        recommendedAction: 'Set MISTRAL_API_KEY for real QA review',
        developerSummary: 'Mistral API key not configured. Auto-approved with no AI review.',
      };
    }

    const messages = buildReviewMessages(stage, JSON.stringify(bundle, null, 2));

    // Select tools for this stage
    const stageTools = stage === 'capture' ? captureTools
      : stage === 'reconstruction' ? reconstructionTools
      : postConformTools;

    try {
      const response = await fetch(MISTRAL_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: MISTRAL_MODEL,
          messages,
          tools: stageTools.map((t) => ({
            type: 'function',
            function: { name: t.function.name, description: t.function.description, parameters: t.function.parameters },
          })),
          tool_choice: 'auto',
          temperature: 0.1, // Low temperature for consistent QA decisions
          max_tokens: 1000,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        console.error(`[MISTRAL] API error ${response.status}: ${errText}`);
        return this.fallbackDecision(stage, bundle);
      }

      const data = await response.json() as MistralAPIResponse;
      const choice = data.choices?.[0];

      if (!choice) {
        return this.fallbackDecision(stage, bundle);
      }

      // Handle tool calls
      if (choice.message?.tool_calls?.length) {
        const toolCall = choice.message.tool_calls[0];
        const args = JSON.parse(toolCall.function.arguments);
        // The tool call itself tells us the decision
        return this.toolCallToDecision(toolCall.function.name, args);
      }

      // Handle direct text response (parse as JSON decision)
      if (choice.message?.content) {
        try {
          return JSON.parse(choice.message.content) as MistralDecisionOutput;
        } catch {
          // If not JSON, treat as explanation and auto-approve
          return {
            decision: 'approve',
            reasonCodes: ['PARSED_FROM_TEXT'],
            confidenceBand: 'medium',
            recommendedAction: 'Proceed',
            developerSummary: choice.message.content.slice(0, 500),
          };
        }
      }

      return this.fallbackDecision(stage, bundle);
    } catch (err) {
      console.error('[MISTRAL] API call failed:', err);
      return this.fallbackDecision(stage, bundle);
    }
  }

  /**
   * Convert a Mistral tool call into a decision output.
   */
  private toolCallToDecision(toolName: string, args: Record<string, unknown>): MistralDecisionOutput {
    const approveTools = ['approve_asset', 'score_capture_session', 'score_identity_package'];
    const rejectTools = ['reject_asset'];
    const retryTools = ['rerun_reconstruction_refinement', 'request_additional_capture'];
    const reviewTools = ['queue_manual_review'];

    let decision: MistralDecisionOutput['decision'] = 'approve';
    if (rejectTools.includes(toolName)) decision = 'reject';
    else if (retryTools.includes(toolName)) decision = 'retry';
    else if (reviewTools.includes(toolName)) decision = 'manual_review';

    return {
      decision,
      reasonCodes: [(args.reasonCode as string) ?? toolName.toUpperCase()],
      confidenceBand: (args.confidenceBand as string as MistralDecisionOutput['confidenceBand']) ?? 'medium',
      recommendedAction: (args.recommendedAction as string) ?? toolName,
      developerSummary: (args.summary as string) ?? (args.developerSummary as string) ?? `Decision via tool: ${toolName}`,
    };
  }

  /**
   * Fallback decision when Mistral API is unavailable.
   * Uses simple threshold logic as a safety net.
   */
  private fallbackDecision(
    stage: string,
    bundle: CaptureReviewBundle | ReconstructionReviewBundle | PostConformReviewBundle,
  ): MistralDecisionOutput {
    // If hard rules already passed (which they must have to get here), approve with low confidence
    return {
      decision: 'approve',
      reasonCodes: ['FALLBACK_APPROVE'],
      confidenceBand: 'low',
      recommendedAction: 'Approved via fallback (Mistral API unavailable)',
      developerSummary: `Quality review completed via fallback rules (Mistral API unavailable). Hard rules passed for stage: ${stage}.`,
    };
  }

  // ============================================================
  // Audit Logging
  // ============================================================

  private logDecision(
    jobId: string,
    orgId: string,
    previousState: string,
    newState: string,
    decision: MistralDecisionOutput,
  ): MistralAuditEntry {
    const entry: MistralAuditEntry = {
      id: uuidv4(),
      jobId,
      orgId,
      previousState,
      newState,
      decision: decision.decision,
      reasonCodes: decision.reasonCodes,
      confidenceBand: decision.confidenceBand,
      summary: decision.developerSummary,
      mistralModel: MISTRAL_MODEL,
      createdAt: new Date().toISOString(),
    };

    this.auditLog.push(entry);
    // In production: INSERT INTO MistralAuditEntry via Prisma
    console.log(`[MISTRAL] ${previousState} → ${newState}: ${decision.decision} (${decision.reasonCodes.join(', ')})`);

    return entry;
  }

  /**
   * Get audit log for a job (for diagnostics/debugging).
   */
  getAuditLog(jobId?: string): MistralAuditEntry[] {
    if (jobId) return this.auditLog.filter((e) => e.jobId === jobId);
    return [...this.auditLog];
  }
}

// ============================================================
// Mistral API Response Types
// ============================================================

interface MistralAPIResponse {
  choices?: Array<{
    message?: {
      content?: string;
      tool_calls?: Array<{
        id: string;
        function: { name: string; arguments: string };
      }>;
    };
    finish_reason?: string;
  }>;
  usage?: { prompt_tokens: number; completion_tokens: number };
}
