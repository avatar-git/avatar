# Mistral AI Tooling Specification

## Overview

Mistral AI orchestrates the platform via typed tool calls. Each tool maps to an internal service endpoint. Mistral reviews structured evidence and dispatches decisions.

## Tool Definitions

### score_capture_session
Evaluate capture quality before reconstruction.
- **Input:** `{ sessionId, viewCount, frontalCount, avgQuality, avgSharpness, coverageMap, arcfaceSimilarityMean }`
- **Output:** `{ decision: "approve"|"request_more"|"reject", missingAngles?: string[], qualityIssues?: string[], reasonCode: string, summary: string }`
- **Owner:** Capture Service
- **Sync/Async:** Sync (<2s)
- **Retry:** No (idempotent review)

### score_identity_package
Evaluate reconstruction package quality pre-conform.
- **Input:** `{ jobId, shapeConsistency, arcfaceSimilarity, landmarkStability, expressionNeutrality, textureCoverage, perRegionConfidence, viewCoverage }`
- **Output:** `{ decision: "approve"|"retry"|"reject"|"manual_review", reasonCode: string, summary: string, retryConfig?: object }`
- **Owner:** Reconstruction Service
- **Sync/Async:** Sync (<2s)
- **Retry:** No

### request_additional_capture
Ask developer/user for more photos.
- **Input:** `{ sessionId, missingAngles: string[], qualityIssues: string[], message: string }`
- **Output:** `{ notificationSent: boolean }`
- **Owner:** Session Service
- **Sync/Async:** Async (webhook)
- **Retry:** Webhook retry policy (5 attempts)

### rerun_reconstruction_refinement
Retry reconstruction with adjusted config.
- **Input:** `{ jobId, enableGfpgan?: boolean, enableEmoca?: boolean, dropOutlierViews?: number[], adjustedConfig: object }`
- **Output:** `{ newJobId: string, status: string }`
- **Owner:** Reconstruction Service
- **Sync/Async:** Async (new job)
- **Retry:** Max 2 refinement attempts

### submit_metahuman_conform
Send approved package to Unreal worker.
- **Input:** `{ jobId, packageUrl: string, templateId?: string }`
- **Output:** `{ conformJobId: string, status: "queued" }`
- **Owner:** Unreal Worker Service
- **Sync/Async:** Async
- **Retry:** Max 3 with backoff

### get_metahuman_conform_status
Check conform job progress.
- **Input:** `{ conformJobId: string }`
- **Output:** `{ status, progress, diagnostics?: object }`
- **Owner:** Unreal Worker Service
- **Sync/Async:** Sync

### fetch_validation_renders
Get rendered images of conformed MetaHuman for visual comparison.
- **Input:** `{ conformJobId: string, angles: string[] }`
- **Output:** `{ renders: { angle: string, imageUrl: string }[] }`
- **Owner:** Unreal Worker Service
- **Sync/Async:** Sync

### compute_identity_similarity
Compare two face representations via ArcFace.
- **Input:** `{ sourceEmbedding: number[], targetRendersUrls: string[] }`
- **Output:** `{ similarities: { angle: string, similarity: number }[], meanSimilarity: number }`
- **Owner:** Identity Service
- **Sync/Async:** Sync (<3s)

### compute_landmark_drift
Measure landmark displacement pre/post conform.
- **Input:** `{ preLandmarks68: number[][], postLandmarks68: number[][] }`
- **Output:** `{ meanDriftMm: number, maxDriftMm: number, perRegionDrift: object }`
- **Owner:** Identity Service
- **Sync/Async:** Sync

### approve_asset
Mark asset as approved, trigger delivery.
- **Input:** `{ jobId, qualityReport: object, summary: string }`
- **Output:** `{ assetId: string, status: "ready", webhookSent: boolean }`
- **Owner:** Asset Service
- **Sync/Async:** Sync
- **Reason codes:** LIKENESS_CONFIRMED, LIKENESS_ACCEPTABLE_WITH_NOTES

### reject_asset
Mark asset as rejected with explanation.
- **Input:** `{ jobId, reasonCode: string, summary: string, retryable: boolean }`
- **Output:** `{ status: "rejected", webhookSent: boolean }`
- **Owner:** Asset Service
- **Reason codes:** LIKENESS_DRIFT_HIGH, CONFORM_FAILED, TEXTURE_DEGRADED, LANDMARK_UNSTABLE

### queue_manual_review
Escalate to human review.
- **Input:** `{ jobId, reasonCode: string, summary: string, diagnosticUrls: object }`
- **Output:** `{ reviewId: string, status: "queued" }`
- **Owner:** Review Service

### send_developer_webhook
Dispatch webhook to developer with decision payload.
- **Input:** `{ orgId, event: string, payload: object }`
- **Output:** `{ delivered: boolean, httpStatus?: number }`
- **Owner:** Webhook Service
- **Retry:** 5 attempts with exponential backoff
