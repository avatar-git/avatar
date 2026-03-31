# Event and Job Lifecycle

## Session States

```
CREATED → IN_PROGRESS → MINIMUM_COVERAGE → UPLOADING → SUBMITTED → EXPIRED
                ↓                                           ↓
              ABANDONED                                  FAILED
```

| State | Meaning | Transitions |
|-------|---------|-------------|
| CREATED | Session initialized, no frames yet | → IN_PROGRESS (first frame) |
| IN_PROGRESS | Frames being captured | → MINIMUM_COVERAGE, ABANDONED |
| MINIMUM_COVERAGE | Enough views for the requested tier | → UPLOADING |
| UPLOADING | Frames being uploaded to server | → SUBMITTED |
| SUBMITTED | All frames received, ready for reconstruction | → (job created) |
| ABANDONED | No activity for 15 minutes | Terminal |
| EXPIRED | Session TTL exceeded (default 1 hour) | Terminal |

## Job States

```
QUEUED → PREPROCESSING → RECONSTRUCTING → REFINING → PACKAGING → COMPLETE
  ↓          ↓               ↓              ↓           ↓
  └──────────┴───────────────┴──────────────┴───────────┴──→ FAILED
                                                              ↓
                                                        FAILED_RETRYABLE → (retry) → QUEUED
```

| State | Meaning | Webhook Event |
|-------|---------|---------------|
| QUEUED | Job accepted, waiting for worker | `job.queued` |
| PREPROCESSING | Running GFPGAN/ESRGAN if enabled | `job.preprocessing.started` |
| RECONSTRUCTING | Running MICA + DECA + fusion | `job.reconstructing.started` |
| REFINING | Running detail decoder + optional models | `job.refining.started` |
| PACKAGING | Assembling output assets | `job.packaging.started` |
| COMPLETE | All assets ready | `job.complete` |
| FAILED | Unrecoverable error | `job.failed` |
| FAILED_RETRYABLE | Transient error, will auto-retry | `job.retrying` |

## Conform States (MetaHuman)

```
QUEUED → DOWNLOADING → IMPORTING → CONFORMING → VALIDATING → CONFORMED
  ↓          ↓            ↓            ↓            ↓
  └──────────┴────────────┴────────────┴────────────┴──→ FAILED_RETRYABLE (max 3)
                                                              ↓
                                                        FAILED_FINAL
                                                              ↓
                                                        NEEDS_MANUAL_REVIEW
```

| State | Webhook Event |
|-------|---------------|
| CONFORMED | `job.conform.complete` |
| FAILED_FINAL | `job.conform.failed` |
| NEEDS_MANUAL_REVIEW | `job.conform.needs_review` |

## Asset States

```
GENERATING → READY → DELIVERED → EXPIRED → DELETED
                        ↓
                     ACCESSED (download logged)
```

| State | Meaning |
|-------|---------|
| GENERATING | Asset being produced (in packaging step) |
| READY | Asset available for download |
| DELIVERED | Webhook sent to developer |
| ACCESSED | Developer has downloaded at least once |
| EXPIRED | Past retention period, scheduled for deletion |
| DELETED | Permanently removed from storage |

## Webhook Events (Complete List)

| Event | Trigger | Data |
|-------|---------|------|
| `session.created` | New capture session | sessionId, userId |
| `session.minimum_coverage` | Enough views captured | sessionId, viewCount |
| `job.queued` | Reconstruction job created | jobId, sessionId |
| `job.reconstructing.started` | Core pipeline started | jobId |
| `job.complete` | All assets ready | jobId, assetUrls, confidence |
| `job.failed` | Unrecoverable error | jobId, errorCode, errorMessage |
| `job.conform.complete` | MetaHuman conform succeeded | jobId, conformedAssetUrl |
| `job.conform.needs_review` | Conform quality below threshold | jobId, qualityReport |
| `asset.ready` | Individual asset available | assetId, assetType, downloadUrl |
| `user.data.deleted` | User data purge complete | userId |

## Retry Semantics

| Context | Max Retries | Backoff | Timeout |
|---------|------------|---------|---------|
| Reconstruction step (core) | 2 | 5s, 15s | 60s per step |
| Reconstruction step (optional) | 0 | — | 60s |
| MetaHuman conform | 3 | 30s, 60s, 120s | 10 minutes |
| Webhook delivery | 5 | 10s, 30s, 60s, 300s, 3600s | 5s per attempt |
| Asset upload to CDN | 3 | 5s, 15s, 30s | 120s |

## Observability

Every state transition emits:
- Structured log entry (JSON)
- Metric counter (for dashboards)
- Trace span (for distributed tracing)
- Optional webhook event (if subscribed)
