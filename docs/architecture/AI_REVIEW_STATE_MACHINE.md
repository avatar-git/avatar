# AI Review State Machine

## Overview

The Mistral AI review layer operates a deterministic state machine that governs quality decisions throughout the pipeline. Every state transition is driven by structured evidence.

## Complete State Machine

```
RECONSTRUCTION_COMPLETE
    ↓
QA_PRECHECK_RUNNING (Mistral reviews package metrics)
    ├──→ QA_PRECHECK_PASSED (all metrics meet approve thresholds)
    │       ↓
    │   CONFORM_SUBMITTED (Mistral submits to Unreal worker)
    │       ↓
    │   CONFORM_IN_PROGRESS
    │       ├──→ CONFORM_COMPLETED
    │       │       ↓
    │       │   POST_CONFORM_REVIEW_RUNNING (Mistral reviews conform output)
    │       │       ├──→ LIKENESS_CONFIRMED (identity preserved)
    │       │       │       ↓
    │       │       │   DELIVERED (asset sent to developer)
    │       │       │
    │       │       ├──→ LIKENESS_ACCEPTABLE_WITH_NOTES (minor drift, still deliverable)
    │       │       │       ↓
    │       │       │   DELIVERED (with quality notes)
    │       │       │
    │       │       ├──→ LIKENESS_DRIFT_HIGH (significant identity loss)
    │       │       │       ↓
    │       │       │   RETRY_CONFORM (try different template, max 2)
    │       │       │       ↓
    │       │       │   CONFORM_SUBMITTED (retry)
    │       │       │
    │       │       └──→ NEEDS_MANUAL_REVIEW (unresolvable automatically)
    │       │
    │       └──→ CONFORM_FAILED
    │               ↓
    │           RETRY_CONFORM (max 3 retries with backoff)
    │               ↓
    │           CONFORM_SUBMITTED (retry) or FAILED_FINAL
    │
    ├──→ QA_PRECHECK_FAILED (metrics in retry range)
    │       ↓
    │   RETRY_RECONSTRUCTION (Mistral adjusts config, max 2 retries)
    │       ↓
    │   RECONSTRUCTION_RESTARTED
    │       ↓
    │   RECONSTRUCTION_COMPLETE (re-enters this machine)
    │
    └──→ QA_REJECTED (metrics in reject range)
            ↓
        REQUEST_MORE_CAPTURE (notify developer for more photos)
            ↓
        WAITING_FOR_CAPTURE
            ↓
        (developer submits more photos → new reconstruction cycle)
```

## State Definitions

| State | Owner | Trigger | Webhook Event |
|-------|-------|---------|---------------|
| RECONSTRUCTION_COMPLETE | Reconstruction Service | Pipeline finish | `job.reconstruction.complete` |
| QA_PRECHECK_RUNNING | Mistral AI | Auto after reconstruction | — |
| QA_PRECHECK_PASSED | Mistral AI | All metrics approve | `job.qa.precheck.passed` |
| QA_PRECHECK_FAILED | Mistral AI | Metrics in retry range | `job.qa.precheck.failed` |
| QA_REJECTED | Mistral AI | Metrics in reject range | `job.qa.rejected` |
| CONFORM_SUBMITTED | Mistral AI | Approved package sent | `job.conform.submitted` |
| CONFORM_IN_PROGRESS | Unreal Worker | Worker started | — |
| CONFORM_COMPLETED | Unreal Worker | Worker finished | `job.conform.completed` |
| CONFORM_FAILED | Unreal Worker | Worker error | `job.conform.failed` |
| POST_CONFORM_REVIEW_RUNNING | Mistral AI | Auto after conform | — |
| LIKENESS_CONFIRMED | Mistral AI | Identity preserved | `job.likeness.confirmed` |
| LIKENESS_ACCEPTABLE_WITH_NOTES | Mistral AI | Minor drift ok | `job.likeness.acceptable` |
| LIKENESS_DRIFT_HIGH | Mistral AI | Significant drift | `job.likeness.drift_high` |
| NEEDS_MANUAL_REVIEW | Mistral AI | Unresolvable auto | `job.needs_review` |
| DELIVERED | Asset Service | Assets ready + webhook sent | `asset.delivered` |
| RETRY_RECONSTRUCTION | Mistral AI | Retry decision | `job.reconstruction.retrying` |
| RETRY_CONFORM | Mistral AI | Retry with different template | `job.conform.retrying` |
| REQUEST_MORE_CAPTURE | Mistral AI | Need more photos | `capture.more_requested` |
| FAILED_FINAL | System | Max retries exhausted | `job.failed` |

## Retry Limits

| Operation | Max Retries | Backoff | After Max |
|-----------|------------|---------|-----------|
| Reconstruction refinement | 2 | Immediate (config change) | QA_REJECTED → request more capture |
| MetaHuman conform | 3 | 30s, 60s, 120s | FAILED_FINAL |
| Post-conform template swap | 2 | Immediate (different template) | NEEDS_MANUAL_REVIEW |
| Webhook delivery | 5 | 10s, 30s, 60s, 300s, 3600s | Dead letter |

## Audit Trail

Every Mistral decision is logged:
```json
{
  "jobId": "job_xxxx",
  "state": "QA_PRECHECK_PASSED",
  "previousState": "QA_PRECHECK_RUNNING",
  "timestamp": "2026-03-28T12:05:00Z",
  "mistralModel": "mistral-large-latest",
  "inputMetrics": { "arcfaceSimilarity": 0.91, "shapeConsistency": 0.22, ... },
  "decision": "approve",
  "reasonCode": "LIKENESS_CONFIRMED",
  "summary": "Identity reconstruction meets all quality thresholds...",
  "toolCalled": "submit_metahuman_conform",
  "toolInput": { "jobId": "job_xxxx", "packageUrl": "..." },
  "toolOutput": { "conformJobId": "cfm_xxxx", "status": "queued" },
  "tokenUsage": { "prompt": 1200, "completion": 350 }
}
```
