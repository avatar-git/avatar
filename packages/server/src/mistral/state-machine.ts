/**
 * AI Review State Machine
 *
 * Deterministic FSM governing quality decisions throughout the pipeline.
 * Every state transition is driven by structured evidence.
 *
 * 18 states from AI_REVIEW_STATE_MACHINE.md:
 * RECONSTRUCTION_COMPLETE → QA_PRECHECK → CONFORM → POST_CONFORM → DELIVERED/FAILED
 */

export type ReviewState =
  | 'RECONSTRUCTION_COMPLETE'
  | 'QA_PRECHECK_RUNNING'
  | 'QA_PRECHECK_PASSED'
  | 'QA_PRECHECK_FAILED'
  | 'QA_REJECTED'
  | 'CONFORM_SUBMITTED'
  | 'CONFORM_IN_PROGRESS'
  | 'CONFORM_COMPLETED'
  | 'CONFORM_FAILED'
  | 'POST_CONFORM_REVIEW_RUNNING'
  | 'LIKENESS_CONFIRMED'
  | 'LIKENESS_ACCEPTABLE_WITH_NOTES'
  | 'LIKENESS_DRIFT_HIGH'
  | 'NEEDS_MANUAL_REVIEW'
  | 'DELIVERED'
  | 'RETRY_RECONSTRUCTION'
  | 'RETRY_CONFORM'
  | 'REQUEST_MORE_CAPTURE'
  | 'FAILED_FINAL';

/** Valid state transitions */
const TRANSITIONS: Record<ReviewState, ReviewState[]> = {
  RECONSTRUCTION_COMPLETE: ['QA_PRECHECK_RUNNING'],
  QA_PRECHECK_RUNNING: ['QA_PRECHECK_PASSED', 'QA_PRECHECK_FAILED', 'QA_REJECTED', 'NEEDS_MANUAL_REVIEW'],
  QA_PRECHECK_PASSED: ['CONFORM_SUBMITTED', 'DELIVERED'],
  QA_PRECHECK_FAILED: ['RETRY_RECONSTRUCTION', 'NEEDS_MANUAL_REVIEW'],
  QA_REJECTED: ['REQUEST_MORE_CAPTURE', 'NEEDS_MANUAL_REVIEW'],
  CONFORM_SUBMITTED: ['CONFORM_IN_PROGRESS'],
  CONFORM_IN_PROGRESS: ['CONFORM_COMPLETED', 'CONFORM_FAILED'],
  CONFORM_COMPLETED: ['POST_CONFORM_REVIEW_RUNNING'],
  CONFORM_FAILED: ['RETRY_CONFORM', 'FAILED_FINAL'],
  POST_CONFORM_REVIEW_RUNNING: ['LIKENESS_CONFIRMED', 'LIKENESS_ACCEPTABLE_WITH_NOTES', 'LIKENESS_DRIFT_HIGH', 'NEEDS_MANUAL_REVIEW'],
  LIKENESS_CONFIRMED: ['DELIVERED'],
  LIKENESS_ACCEPTABLE_WITH_NOTES: ['DELIVERED'],
  LIKENESS_DRIFT_HIGH: ['RETRY_CONFORM', 'NEEDS_MANUAL_REVIEW'],
  NEEDS_MANUAL_REVIEW: ['DELIVERED', 'FAILED_FINAL'],
  DELIVERED: [],
  RETRY_RECONSTRUCTION: ['RECONSTRUCTION_COMPLETE', 'FAILED_FINAL'],
  RETRY_CONFORM: ['CONFORM_SUBMITTED', 'FAILED_FINAL'],
  REQUEST_MORE_CAPTURE: ['RECONSTRUCTION_COMPLETE', 'FAILED_FINAL'],
  FAILED_FINAL: [],
};

/** Retry limits per operation */
const RETRY_LIMITS: Record<string, number> = {
  reconstruction: 2,
  conform: 3,
  templateSwap: 2,
  webhook: 5,
};

/** Webhook event for each state */
const STATE_WEBHOOKS: Partial<Record<ReviewState, string>> = {
  QA_PRECHECK_PASSED: 'job.qa.precheck.passed',
  QA_PRECHECK_FAILED: 'job.qa.precheck.failed',
  QA_REJECTED: 'job.qa.rejected',
  CONFORM_SUBMITTED: 'job.conform.submitted',
  CONFORM_COMPLETED: 'job.conform.completed',
  CONFORM_FAILED: 'job.conform.failed',
  LIKENESS_CONFIRMED: 'job.likeness.confirmed',
  LIKENESS_ACCEPTABLE_WITH_NOTES: 'job.likeness.acceptable',
  LIKENESS_DRIFT_HIGH: 'job.likeness.drift_high',
  NEEDS_MANUAL_REVIEW: 'job.needs_review',
  DELIVERED: 'asset.delivered',
  FAILED_FINAL: 'job.failed',
  REQUEST_MORE_CAPTURE: 'capture.more_requested',
};

export interface StateTransition {
  from: ReviewState;
  to: ReviewState;
  reason: string;
  timestamp: string;
  webhookEvent?: string;
}

export class ReviewStateMachine {
  private currentState: ReviewState;
  private history: StateTransition[] = [];
  private retryCounts: Record<string, number> = {
    reconstruction: 0,
    conform: 0,
    templateSwap: 0,
  };
  public readonly jobId: string;

  constructor(jobId: string, initialState: ReviewState = 'RECONSTRUCTION_COMPLETE') {
    this.jobId = jobId;
    this.currentState = initialState;
  }

  get state(): ReviewState {
    return this.currentState;
  }

  get transitions(): StateTransition[] {
    return [...this.history];
  }

  /**
   * Attempt a state transition. Throws if transition is invalid.
   */
  transition(to: ReviewState, reason: string): StateTransition {
    const validTargets = TRANSITIONS[this.currentState];
    if (!validTargets || !validTargets.includes(to)) {
      throw new Error(
        `Invalid transition: ${this.currentState} → ${to}. ` +
        `Valid targets: ${validTargets?.join(', ') ?? 'none (terminal state)'}`,
      );
    }

    const transition: StateTransition = {
      from: this.currentState,
      to,
      reason,
      timestamp: new Date().toISOString(),
      webhookEvent: STATE_WEBHOOKS[to],
    };

    this.history.push(transition);
    this.currentState = to;

    return transition;
  }

  /**
   * Check if a retry is allowed for an operation.
   */
  canRetry(operation: 'reconstruction' | 'conform' | 'templateSwap'): boolean {
    return (this.retryCounts[operation] ?? 0) < (RETRY_LIMITS[operation] ?? 0);
  }

  /**
   * Increment retry counter. Returns false if limit exceeded.
   */
  incrementRetry(operation: 'reconstruction' | 'conform' | 'templateSwap'): boolean {
    if (!this.canRetry(operation)) return false;
    this.retryCounts[operation] = (this.retryCounts[operation] ?? 0) + 1;
    return true;
  }

  /**
   * Get retry count for an operation.
   */
  getRetryCount(operation: 'reconstruction' | 'conform' | 'templateSwap'): number {
    return this.retryCounts[operation] ?? 0;
  }

  /**
   * Check if current state is terminal.
   */
  isTerminal(): boolean {
    return this.currentState === 'DELIVERED' || this.currentState === 'FAILED_FINAL';
  }

  /**
   * Get the webhook event for current state (if any).
   */
  getWebhookEvent(): string | undefined {
    return STATE_WEBHOOKS[this.currentState];
  }

  /**
   * Serialize for persistence.
   */
  toJSON(): { jobId: string; state: ReviewState; history: StateTransition[]; retryCounts: Record<string, number> } {
    return {
      jobId: this.jobId,
      state: this.currentState,
      history: this.history,
      retryCounts: this.retryCounts,
    };
  }

  /**
   * Restore from persistence.
   */
  static fromJSON(data: { jobId: string; state: ReviewState; history: StateTransition[]; retryCounts: Record<string, number> }): ReviewStateMachine {
    const sm = new ReviewStateMachine(data.jobId, data.state);
    sm.history.push(...data.history);
    sm.retryCounts = { ...data.retryCounts };
    return sm;
  }
}
