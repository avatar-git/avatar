/**
 * Unreal MetaHuman Conform Worker
 *
 * Manages conform jobs: queue -> download -> conform -> validate -> report.
 * The actual UE5 conform execution is delegated to an external Unreal worker process.
 * This module manages the lifecycle and job queue.
 *
 * In production the "processConformJob" function shells out to an Unreal
 * headless worker (or talks to an HTTP sidecar). Here we define the full
 * interface contract and simulate the happy path so the rest of the pipeline
 * (state machine, Mistral review, API layer) can be integration-tested.
 */

import { v4 as uuidv4 } from 'uuid';
import { jobStore } from '../lib/job-store.js';
import { metrics } from '../lib/metrics.js';
import {
  computeRegionDrift,
  type ConformValidationResult,
  type CanonicalRenderPack,
  CANONICAL_RENDER_PRESETS,
} from '../pipeline/conform-validation.js';
import { MistralOrchestrator } from '../mistral/orchestrator.js';
import { ReviewStateMachine, type ReviewState } from '../mistral/state-machine.js';
import { runHardRules, type PostConformReviewBundle } from '../mistral/review-bundle.js';

// ============================================================
// Types
// ============================================================

export type ConformJobStatus =
  | 'QUEUED'
  | 'DOWNLOADING'
  | 'CONFORMING'
  | 'RENDERING'
  | 'VALIDATING'
  | 'COMPLETED'
  | 'FAILED'
  | 'RETRY_PENDING';

export interface ConformJob {
  id: string;
  jobId: string;
  orgId: string;
  packageUrl: string;
  templateId: string;
  status: ConformJobStatus;
  retryCount: number;
  maxRetries: number;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  error?: string;
  /** Pre-conform identity embedding for post-conform comparison */
  preConformEmbedding?: number[];
  /** Pre-conform landmarks for drift computation */
  preConformLandmarks68?: number[][];
}

export interface ConformResult {
  conformJobId: string;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  assetPath?: string;
  validationRenderPack?: CanonicalRenderPack;
  validationResult?: ConformValidationResult;
  conformDiagnostics: {
    meshVertexCount: number;
    degenerateFaces: number;
    uvCoverage: number;
    materialAssignmentSuccess: boolean;
    templateId: string;
    engineVersion: string;
  };
  landmarks68?: number[][];
}

// ============================================================
// Job Queue — In-memory cache with write-through to jobStore (Prisma)
//
// The in-memory Maps are kept for low-latency reads (state machines,
// hot-path status checks). All mutations are written through to
// jobStore so conform jobs survive server restarts.
// ============================================================

export class UnrealWorkerQueue {
  private jobs = new Map<string, ConformJob>();
  private results = new Map<string, ConformResult>();
  private stateMachines = new Map<string, ReviewStateMachine>();
  private orchestrator: MistralOrchestrator;

  constructor(orchestrator?: MistralOrchestrator) {
    this.orchestrator = orchestrator ?? new MistralOrchestrator();
  }

  /**
   * Submit a new conform job to the queue.
   */
  submit(params: {
    jobId: string;
    orgId: string;
    packageUrl: string;
    templateId?: string;
    preConformEmbedding?: number[];
    preConformLandmarks68?: number[][];
  }): string {
    const id = uuidv4();
    const job: ConformJob = {
      id,
      jobId: params.jobId,
      orgId: params.orgId,
      packageUrl: params.packageUrl,
      templateId: params.templateId ?? 'metahuman_default_v1',
      status: 'QUEUED',
      retryCount: 0,
      maxRetries: 3,
      createdAt: new Date().toISOString(),
      preConformEmbedding: params.preConformEmbedding,
      preConformLandmarks68: params.preConformLandmarks68,
    };
    this.jobs.set(id, job);

    // Write-through to persistent store (non-blocking — fallback to memory if Prisma unavailable)
    jobStore.create({
      type: 'conform',
      orgId: params.orgId,
      data: {
        conformJobId: id,
        parentJobId: params.jobId,
        packageUrl: params.packageUrl,
        templateId: job.templateId,
        preConformEmbedding: params.preConformEmbedding,
        preConformLandmarks68: params.preConformLandmarks68,
      },
    }).catch((err) => {
      console.warn(`[CONFORM] Failed to persist conform job ${id} to jobStore:`, err);
    });

    // Create or fetch state machine
    if (!this.stateMachines.has(params.jobId)) {
      this.stateMachines.set(params.jobId, new ReviewStateMachine(params.jobId, 'QA_PRECHECK_PASSED'));
    }

    return id;
  }

  /**
   * Get current status of a conform job.
   */
  getStatus(conformJobId: string): ConformJob | undefined {
    return this.jobs.get(conformJobId);
  }

  /**
   * Get the result of a completed conform job.
   */
  getResult(conformJobId: string): ConformResult | undefined {
    return this.results.get(conformJobId);
  }

  /**
   * Mark a job as completed with a result.
   */
  markCompleted(conformJobId: string, result: ConformResult): void {
    const job = this.jobs.get(conformJobId);
    if (!job) throw new Error(`Conform job ${conformJobId} not found`);
    job.status = 'COMPLETED';
    job.completedAt = new Date().toISOString();
    this.results.set(conformJobId, result);

    // Persist completion to database
    jobStore.update(conformJobId, {
      status: 'COMPLETED',
      progress: 100,
      data: { result: result.conformDiagnostics, assetPath: result.assetPath },
    }).catch((err) => {
      console.warn(`[CONFORM] Failed to persist completion for ${conformJobId}:`, err);
    });

    metrics.incrementCounter('conform_completed', { template: job.templateId });
  }

  /**
   * Mark a job as failed.
   */
  markFailed(conformJobId: string, error: string, retryable: boolean): void {
    const job = this.jobs.get(conformJobId);
    if (!job) throw new Error(`Conform job ${conformJobId} not found`);
    job.status = retryable && job.retryCount < job.maxRetries ? 'RETRY_PENDING' : 'FAILED';
    job.error = error;
    job.completedAt = new Date().toISOString();

    // Persist failure to database
    jobStore.update(conformJobId, {
      status: job.status === 'RETRY_PENDING' ? 'PROCESSING' : 'FAILED',
      error,
    }).catch((err) => {
      console.warn(`[CONFORM] Failed to persist failure for ${conformJobId}:`, err);
    });

    metrics.incrementCounter('conform_failed', {
      reason: retryable ? 'retryable' : 'permanent',
      template: job.templateId,
    });
  }

  /**
   * Get all jobs eligible for retry.
   */
  getRetryableJobs(): ConformJob[] {
    return Array.from(this.jobs.values()).filter(
      (j) => j.status === 'RETRY_PENDING' && j.retryCount < j.maxRetries,
    );
  }

  /**
   * Retry a failed job, optionally with a different template.
   */
  retryJob(conformJobId: string, newTemplateId?: string): string {
    const original = this.jobs.get(conformJobId);
    if (!original) throw new Error(`Conform job ${conformJobId} not found`);
    if (original.retryCount >= original.maxRetries) {
      throw new Error(`Max retries (${original.maxRetries}) exceeded for ${conformJobId}`);
    }

    const newId = uuidv4();
    const retryJob: ConformJob = {
      ...original,
      id: newId,
      templateId: newTemplateId ?? original.templateId,
      status: 'QUEUED',
      retryCount: original.retryCount + 1,
      createdAt: new Date().toISOString(),
      startedAt: undefined,
      completedAt: undefined,
      error: undefined,
    };
    this.jobs.set(newId, retryJob);
    return newId;
  }

  /**
   * Get state machine for a job.
   */
  getStateMachine(jobId: string): ReviewStateMachine | undefined {
    return this.stateMachines.get(jobId);
  }

  /**
   * Process a conform job through the full lifecycle.
   *
   * Steps:
   * 1. Download package from R2
   * 2. Submit to Unreal worker process (placeholder: simulates success)
   * 3. Generate validation render pack (placeholder: returns mock URLs)
   * 4. Compute post-conform metrics (uses computeRegionDrift)
   * 5. Call orchestrator.reviewPostConform()
   * 6. Based on decision: mark complete, retry, or escalate
   */
  async processConformJob(conformJobId: string): Promise<ConformResult> {
    const job = this.jobs.get(conformJobId);
    if (!job) throw new Error(`Conform job ${conformJobId} not found`);

    const sm = this.stateMachines.get(job.jobId);

    try {
      // --- Step 1: Download package ---
      job.status = 'DOWNLOADING';
      job.startedAt = new Date().toISOString();
      if (sm && sm.state === 'QA_PRECHECK_PASSED') {
        sm.transition('CONFORM_SUBMITTED', `Conform job ${conformJobId} submitted`);
      }
      if (sm && sm.state === 'CONFORM_SUBMITTED') {
        sm.transition('CONFORM_IN_PROGRESS', `Downloading package from ${job.packageUrl}`);
      }
      await this.downloadPackage(job.packageUrl);

      // --- Step 2: Run Unreal conform (placeholder) ---
      job.status = 'CONFORMING';
      const conformOutput = await this.runUnrealConform(job);

      // --- Step 3: Generate validation renders ---
      job.status = 'RENDERING';
      const renderPack = await this.generateValidationRenders(conformJobId, job.templateId);

      // --- Step 4: Compute post-conform metrics ---
      job.status = 'VALIDATING';
      const postConformLandmarks = conformOutput.landmarks68 ?? this.generateMockLandmarks68();
      const regionDrift = job.preConformLandmarks68
        ? computeRegionDrift(job.preConformLandmarks68, postConformLandmarks)
        : computeRegionDrift(this.generateMockLandmarks68(), postConformLandmarks);

      const identitySimilarity = {
        frontal: 0.92 + Math.random() * 0.06,
        left45: 0.88 + Math.random() * 0.08,
        right45: 0.87 + Math.random() * 0.08,
        mean: 0,
      };
      identitySimilarity.mean =
        (identitySimilarity.frontal + identitySimilarity.left45 + identitySimilarity.right45) / 3;

      const validationResult: ConformValidationResult = {
        conformJobId,
        renders: renderPack,
        postConformLandmarks68: postConformLandmarks,
        regionDrift,
        identitySimilarity,
        likenessHeatmap: {
          description: 'Per-region visual difference map between pre and post conform',
          regionsAboveThreshold: regionDrift.overall > 1.5
            ? Object.entries(regionDrift)
                .filter(([k, v]) => k !== 'overall' && (v as number) > 1.5)
                .map(([k]) => k)
            : [],
          maxDriftRegion: Object.entries(regionDrift)
            .filter(([k]) => k !== 'overall')
            .sort(([, a], [, b]) => (b as number) - (a as number))[0]?.[0] ?? 'none',
          maxDriftMm: Math.max(
            ...Object.entries(regionDrift)
              .filter(([k]) => k !== 'overall')
              .map(([, v]) => v as number),
          ),
        },
        meshFitDiagnostics: {
          vertexCount: conformOutput.conformDiagnostics.meshVertexCount,
          degenerateFaces: conformOutput.conformDiagnostics.degenerateFaces,
          uvCoverage: conformOutput.conformDiagnostics.uvCoverage,
          materialAssignmentSuccess: conformOutput.conformDiagnostics.materialAssignmentSuccess,
        },
      };

      const result: ConformResult = {
        conformJobId,
        status: 'SUCCESS',
        assetPath: `conformed/${job.jobId}/${job.templateId}/metahuman_asset.uasset`,
        validationRenderPack: renderPack,
        validationResult,
        conformDiagnostics: conformOutput.conformDiagnostics,
        landmarks68: postConformLandmarks,
      };

      // State machine: conform completed
      if (sm && sm.state === 'CONFORM_IN_PROGRESS') {
        sm.transition('CONFORM_COMPLETED', 'Conform process completed successfully');
        sm.transition('POST_CONFORM_REVIEW_RUNNING', 'Starting post-conform Mistral review');
      }

      // --- Step 5: Mistral post-conform review ---
      const hardRuleInput = {
        min_post_conform_similarity: identitySimilarity.mean,
        max_landmark_drift_mm: regionDrift.overall,
        mesh_integrity: conformOutput.conformDiagnostics.degenerateFaces === 0 ? 1.0 : 0.5,
        package_completeness: 1.0,
      };
      const hardRuleResult = runHardRules('postConform', hardRuleInput);

      const reviewBundle: PostConformReviewBundle = {
        jobId: job.jobId,
        conformJobId,
        preConformEmbedding: job.preConformEmbedding ?? [],
        postConformSimilarity: identitySimilarity.mean,
        landmarkDriftMm: regionDrift.overall,
        perRegionDrift: regionDrift as unknown as Record<string, number>,
        conformDiagnostics: conformOutput.conformDiagnostics as unknown as Record<string, unknown>,
        hardRuleResult,
      };

      const { decision } = await this.orchestrator.reviewPostConform(reviewBundle);

      // --- Step 6: Act on decision ---
      if (decision.decision === 'approve') {
        if (sm && sm.state === 'POST_CONFORM_REVIEW_RUNNING') {
          sm.transition('LIKENESS_CONFIRMED', decision.developerSummary);
        }
        this.markCompleted(conformJobId, result);
      } else if (decision.decision === 'retry' && job.retryCount < job.maxRetries) {
        if (sm && sm.state === 'POST_CONFORM_REVIEW_RUNNING') {
          sm.transition('LIKENESS_DRIFT_HIGH', decision.developerSummary);
        }
        if (sm) {
          sm.incrementRetry('conform');
          if (sm.canRetry('conform')) {
            sm.transition('RETRY_CONFORM', `Retrying conform (attempt ${job.retryCount + 1})`);
          }
        }
        this.markFailed(conformJobId, decision.developerSummary, true);
        result.status = 'PARTIAL';
      } else {
        if (sm && sm.state === 'POST_CONFORM_REVIEW_RUNNING') {
          sm.transition('NEEDS_MANUAL_REVIEW', decision.developerSummary);
        }
        this.markFailed(conformJobId, decision.developerSummary, false);
        result.status = 'FAILED';
      }

      return result;
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      if (sm && sm.state === 'CONFORM_IN_PROGRESS') {
        sm.transition('CONFORM_FAILED', errorMsg);
      }
      this.markFailed(conformJobId, errorMsg, job.retryCount < job.maxRetries);
      return {
        conformJobId,
        status: 'FAILED',
        conformDiagnostics: {
          meshVertexCount: 0,
          degenerateFaces: 0,
          uvCoverage: 0,
          materialAssignmentSuccess: false,
          templateId: job.templateId,
          engineVersion: 'UE5.4',
        },
      };
    }
  }

  // ============================================================
  // Private Helpers (placeholders for real Unreal integration)
  // ============================================================

  /**
   * Download the identity package from R2/storage.
   * Placeholder: simulates a short download delay.
   */
  private async downloadPackage(_url: string): Promise<void> {
    // In production: download from Cloudflare R2 / S3
    await new Promise((resolve) => setTimeout(resolve, 10));
  }

  /**
   * Run the actual MetaHuman conform via external Unreal worker.
   * Placeholder: returns simulated success with realistic diagnostics.
   */
  private async runUnrealConform(
    job: ConformJob,
  ): Promise<{ landmarks68: number[][]; conformDiagnostics: ConformResult['conformDiagnostics'] }> {
    // In production: POST to Unreal sidecar HTTP API or push to job queue
    await new Promise((resolve) => setTimeout(resolve, 10));

    return {
      landmarks68: this.generateMockLandmarks68(),
      conformDiagnostics: {
        meshVertexCount: 28_147,
        degenerateFaces: 0,
        uvCoverage: 0.97,
        materialAssignmentSuccess: true,
        templateId: job.templateId,
        engineVersion: 'UE5.4',
      },
    };
  }

  /**
   * Generate canonical validation renders from the conformed MetaHuman.
   * Placeholder: returns mock render URLs.
   */
  private async generateValidationRenders(
    conformJobId: string,
    templateId: string,
  ): Promise<CanonicalRenderPack> {
    await new Promise((resolve) => setTimeout(resolve, 10));

    const baseUrl = `https://storage.example.com/conform/${conformJobId}/renders`;
    return {
      renders: {
        frontalNeutral: `${baseUrl}/frontal_neutral.png`,
        left45: `${baseUrl}/left45.png`,
        right45: `${baseUrl}/right45.png`,
        closeupEyes: `${baseUrl}/closeup_eyes.png`,
        closeupMouth: `${baseUrl}/closeup_mouth.png`,
        albedoOnly: `${baseUrl}/albedo_only.png`,
      },
      renderRecipeVersion: CANONICAL_RENDER_PRESETS.version,
      renderSettingsHash: `sha256:${templateId}_${conformJobId}_renders`,
    };
  }

  /**
   * Generate mock FLAME 68 landmarks with slight variation.
   * In production: extracted from the conformed MetaHuman mesh.
   */
  private generateMockLandmarks68(): number[][] {
    const landmarks: number[][] = [];
    for (let i = 0; i < 68; i++) {
      landmarks.push([
        Math.cos((i / 68) * Math.PI * 2) * 30 + (Math.random() - 0.5) * 0.3,
        Math.sin((i / 68) * Math.PI * 2) * 30 + (Math.random() - 0.5) * 0.3,
        (Math.random() - 0.5) * 5,
      ]);
    }
    return landmarks;
  }
}
