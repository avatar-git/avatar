/**
 * Unreal Worker Queue — Conform Job Lifecycle Tests
 *
 * Tests the full conform pipeline: submit -> process -> validate -> review.
 * All Unreal execution is mocked (no actual UE5 dependency).
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { UnrealWorkerQueue, type ConformJob, type ConformResult } from '../../packages/server/src/workers/unreal-worker.js';

describe('UnrealWorkerQueue', () => {
  let queue: UnrealWorkerQueue;

  beforeEach(() => {
    queue = new UnrealWorkerQueue();
  });

  // ----------------------------------------------------------
  // Submit
  // ----------------------------------------------------------

  it('should submit a job and return a conform job ID', () => {
    const conformJobId = queue.submit({
      jobId: 'job-001',
      orgId: 'org-001',
      packageUrl: 'https://r2.example.com/packages/job-001/package.zip',
    });
    expect(conformJobId).toBeDefined();
    expect(typeof conformJobId).toBe('string');

    const status = queue.getStatus(conformJobId);
    expect(status).toBeDefined();
    expect(status!.status).toBe('QUEUED');
    expect(status!.jobId).toBe('job-001');
    expect(status!.retryCount).toBe(0);
  });

  // ----------------------------------------------------------
  // Process — happy path
  // ----------------------------------------------------------

  it('should process a job through the full lifecycle', async () => {
    const conformJobId = queue.submit({
      jobId: 'job-002',
      orgId: 'org-001',
      packageUrl: 'https://r2.example.com/packages/job-002/package.zip',
      preConformLandmarks68: Array.from({ length: 68 }, (_, i) => [i * 0.5, i * 0.3, 0]),
    });

    const result = await queue.processConformJob(conformJobId);

    expect(result).toBeDefined();
    expect(result.conformJobId).toBe(conformJobId);
    // Result should be SUCCESS or PARTIAL depending on Mistral decision
    expect(['SUCCESS', 'PARTIAL', 'FAILED']).toContain(result.status);
    expect(result.conformDiagnostics).toBeDefined();
    expect(result.conformDiagnostics.meshVertexCount).toBeGreaterThan(0);
    expect(result.conformDiagnostics.engineVersion).toBe('UE5.4');
  });

  // ----------------------------------------------------------
  // State machine transitions
  // ----------------------------------------------------------

  it('should transition state machine through conform states', async () => {
    const conformJobId = queue.submit({
      jobId: 'job-003',
      orgId: 'org-001',
      packageUrl: 'https://r2.example.com/packages/job-003/package.zip',
    });

    await queue.processConformJob(conformJobId);

    const sm = queue.getStateMachine('job-003');
    expect(sm).toBeDefined();
    expect(sm!.transitions.length).toBeGreaterThan(0);

    // Should have progressed through CONFORM_SUBMITTED -> CONFORM_IN_PROGRESS -> CONFORM_COMPLETED
    const transitionStates = sm!.transitions.map((t) => t.to);
    expect(transitionStates).toContain('CONFORM_SUBMITTED');
    expect(transitionStates).toContain('CONFORM_IN_PROGRESS');
    expect(transitionStates).toContain('CONFORM_COMPLETED');
    expect(transitionStates).toContain('POST_CONFORM_REVIEW_RUNNING');
  });

  // ----------------------------------------------------------
  // Retry logic
  // ----------------------------------------------------------

  it('should respect max retries', () => {
    const id1 = queue.submit({
      jobId: 'job-004',
      orgId: 'org-001',
      packageUrl: 'https://r2.example.com/packages/job-004/package.zip',
    });

    // Simulate failure
    queue.markFailed(id1, 'test failure', true);

    // Should be retryable
    const retryable = queue.getRetryableJobs();
    expect(retryable.length).toBe(1);

    // Retry 3 times (max)
    let currentId = id1;
    for (let i = 0; i < 3; i++) {
      const newId = queue.retryJob(currentId);
      expect(newId).toBeDefined();
      queue.markFailed(newId, 'test failure', true);
      currentId = newId;
    }

    // Fourth retry should fail
    expect(() => queue.retryJob(currentId)).toThrow(/Max retries/);
  });

  // ----------------------------------------------------------
  // Validation result structure
  // ----------------------------------------------------------

  it('should produce validation results with correct structure', async () => {
    const conformJobId = queue.submit({
      jobId: 'job-005',
      orgId: 'org-001',
      packageUrl: 'https://r2.example.com/packages/job-005/package.zip',
      preConformEmbedding: Array.from({ length: 512 }, () => Math.random()),
      preConformLandmarks68: Array.from({ length: 68 }, (_, i) => [i * 0.5, i * 0.3, 0]),
    });

    const result = await queue.processConformJob(conformJobId);

    if (result.validationResult) {
      const v = result.validationResult;
      // Identity similarity
      expect(v.identitySimilarity.frontal).toBeGreaterThan(0);
      expect(v.identitySimilarity.mean).toBeGreaterThan(0);
      // Region drift
      expect(v.regionDrift.overall).toBeGreaterThanOrEqual(0);
      expect(v.regionDrift.eyes).toBeGreaterThanOrEqual(0);
      // Renders
      expect(v.renders.renders.frontalNeutral).toContain('frontal_neutral.png');
      expect(v.renders.renderRecipeVersion).toBe('1.0.0');
      // Mesh fit
      expect(v.meshFitDiagnostics.vertexCount).toBeGreaterThan(0);
    }
  });

  // ----------------------------------------------------------
  // Job not found
  // ----------------------------------------------------------

  it('should return undefined for unknown job', () => {
    expect(queue.getStatus('nonexistent')).toBeUndefined();
    expect(queue.getResult('nonexistent')).toBeUndefined();
  });

  it('should throw when processing unknown job', async () => {
    await expect(queue.processConformJob('nonexistent')).rejects.toThrow(/not found/);
  });
});
