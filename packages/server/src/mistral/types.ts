/**
 * Mistral QA review types for the avatar reconstruction pipeline.
 */

/** Input provided to Mistral for quality assessment review. */
export interface QAReviewInput {
  /** Unique job identifier */
  jobId: string;

  /** Session identifier from capture phase */
  sessionId: string;

  /** Requested output tier (preview | standard | metahuman_ready | metahuman_conformed | animation_ready) */
  tier: string;

  /** Review stage: capture | reconstruction | post_conform */
  stage: 'capture' | 'reconstruction' | 'post_conform';

  /** Metrics collected from the pipeline at this stage */
  metrics: Record<string, number>;

  /** Paths or URLs to artifact files for inspection */
  artifactPaths: Record<string, string>;

  /** Number of retry attempts already made */
  retryCount: number;

  /** Maximum retries allowed for this stage */
  maxRetries: number;

  /** Optional: previous review decisions for context */
  previousDecisions?: QAReviewDecision[];
}

/** Decision output from Mistral after reviewing a QA checkpoint. */
export interface QAReviewDecision {
  /** Whether the review passed, failed (retryable), or was rejected (terminal) */
  outcome: 'pass' | 'fail_retry' | 'reject' | 'needs_review';

  /** Structured reason code from reason_codes.json */
  reasonCode: string;

  /** Human-readable summary of the decision */
  summary: string;

  /** Confidence score for this decision (0-1) */
  confidence: number;

  /** Suggested parameters for retry, if outcome is fail_retry */
  retryConfig?: {
    adjustments: Record<string, unknown>;
    suggestedWait: number;
  };

  /** Specific metrics that influenced the decision */
  relevantMetrics?: Record<string, number>;

  /** ISO timestamp of when this decision was made */
  timestamp: string;
}

/** Immutable audit log entry for every Mistral interaction. */
export interface MistralAuditEntry {
  /** Unique audit entry identifier */
  auditId: string;

  /** Job this entry belongs to */
  jobId: string;

  /** Review stage */
  stage: 'capture' | 'reconstruction' | 'post_conform';

  /** Full input sent to Mistral (redacted of PII) */
  input: QAReviewInput;

  /** Raw messages sent to Mistral API */
  messages: Array<{ role: string; content: string }>;

  /** Tools made available in this call */
  toolsProvided: string[];

  /** Tool calls Mistral chose to invoke */
  toolCalls: Array<{
    toolName: string;
    arguments: Record<string, unknown>;
    result: unknown;
  }>;

  /** Final decision returned */
  decision: QAReviewDecision;

  /** Mistral model used */
  model: string;

  /** Token usage for this call */
  tokenUsage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };

  /** Latency in milliseconds */
  latencyMs: number;

  /** ISO timestamp */
  timestamp: string;
}
