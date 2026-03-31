# Developer API Specification

## Base URL
- Production: `https://api.morphaze.com/v1`
- Sandbox: `https://api.morphaze.com/v1` (use test API keys)

## Authentication
All requests require an API key:
```
Authorization: Bearer ak_live_xxxxxxxxxxxx
```
Test keys (`ak_test_*`) access sandbox environment only.

## Core Endpoints

### Sessions

#### POST /v1/sessions
Create a capture session for an end-user.
```json
Request:
{
  "userId": "usr_abc123",          // Your app's user ID
  "mode": "standard",              // quick | standard | ultra
  "outputTier": "standard",        // preview | standard | metahuman_ready | metahuman_conformed
  "metadata": {}                   // Optional: your custom metadata
}

Response: 201
{
  "sessionId": "ses_xxxx",
  "uploadUrls": {
    "method": "PUT",
    "baseUrl": "https://upload.morphaze.com/v1/sessions/ses_xxxx/frames/",
    "maxFrames": 24,
    "maxFileSizeMB": 10,
    "expiresAt": "2026-03-28T13:00:00Z"
  }
}
```

#### POST /v1/sessions/:id/frames/:index
Upload a single capture frame.
```
Content-Type: multipart/form-data
- image: JPEG/PNG file
- metadata: JSON { headPose, landmarks, quality, timestamp }
```

### Reconstruction

#### POST /v1/jobs/reconstruct
Start identity reconstruction from a completed session.
```json
Request:
{
  "sessionId": "ses_xxxx",
  "config": {
    "outputTier": "standard",       // preview | standard | metahuman_ready | metahuman_conformed
    "enableRestoration": false,      // GFPGAN preprocessing
    "enableDetailMap": true,         // Displacement map generation
    "textureResolution": 1024        // 512 | 1024 | 2048
  }
}

Response: 202
{
  "jobId": "job_xxxx",
  "status": "queued",
  "estimatedDurationSec": 15,
  "webhookUrl": "configured"        // If webhook registered
}
```

#### GET /v1/jobs/:id
Poll job status.
```json
Response: 200
{
  "jobId": "job_xxxx",
  "status": "reconstructing",       // queued | preprocessing | reconstructing | refining | packaging | complete | failed
  "progress": 65,                   // 0-100
  "currentStep": "identity_fusion",
  "steps": [
    { "name": "preprocessing", "status": "complete", "durationMs": 2100 },
    { "name": "identity_fusion", "status": "running" },
    { "name": "detail_enhancement", "status": "pending" },
    { "name": "texture_projection", "status": "pending" },
    { "name": "package_assembly", "status": "pending" }
  ]
}
```

### Assets

#### GET /v1/assets/:jobId
Get completed reconstruction assets.
```json
Response: 200
{
  "jobId": "job_xxxx",
  "status": "complete",
  "outputTier": "standard",
  "assets": {
    "previewRender": "https://cdn.morphaze.com/signed/preview.png?token=xxx",
    "meshGlb": "https://cdn.morphaze.com/signed/avatar.glb?token=xxx",
    "albedoTexture": "https://cdn.morphaze.com/signed/albedo_1024.png?token=xxx",
    "normalMap": "https://cdn.morphaze.com/signed/normal_1024.png?token=xxx",
    "displacementMap": "https://cdn.morphaze.com/signed/displacement_256.exr?token=xxx",
    "identityMetadata": "https://cdn.morphaze.com/signed/identity.json?token=xxx",
    "metahumanPackage": null          // Only if outputTier includes MetaHuman
  },
  "quality": {
    "confidence": 0.94,
    "shapeConsistency": 0.96,
    "textureCoverage": 0.88
  },
  "expiresAt": "2026-04-27T12:00:00Z"
}
```

### User Data

#### DELETE /v1/users/:userId/data
Delete all data for a user (GDPR right-to-erasure).
```json
Response: 202
{
  "status": "deletion_queued",
  "estimatedCompletionSec": 60
}
```

### Webhooks

#### POST /v1/webhooks
Register a webhook endpoint.
```json
Request:
{
  "url": "https://yourapp.com/webhooks/avatar",
  "events": ["job.complete", "job.failed", "asset.ready", "job.conform.complete"],
  "secret": "whsec_xxxxxxxxxxxx"
}
```

#### Webhook Payload
```json
{
  "event": "job.complete",
  "timestamp": "2026-03-28T12:05:00Z",
  "data": {
    "jobId": "job_xxxx",
    "sessionId": "ses_xxxx",
    "userId": "usr_abc123",
    "status": "complete",
    "assetUrl": "https://api.morphaze.com/v1/assets/job_xxxx"
  },
  "signature": "sha256=xxxxxxxx"
}
```

## Error Codes

| Code | HTTP | Meaning |
|------|------|---------|
| `auth_invalid` | 401 | Invalid or expired API key |
| `auth_insufficient` | 403 | API key lacks permission for this operation |
| `session_not_found` | 404 | Session ID does not exist |
| `session_expired` | 410 | Session has expired |
| `upload_too_large` | 413 | Image exceeds size limit |
| `upload_invalid_format` | 422 | Image is not JPEG/PNG or is corrupted |
| `job_not_found` | 404 | Job ID does not exist |
| `job_already_started` | 409 | Reconstruction already in progress for this session |
| `rate_limited` | 429 | Too many requests |
| `reconstruction_failed` | 500 | Internal reconstruction error |
| `conform_failed` | 500 | MetaHuman conform failed |
| `quota_exceeded` | 402 | Plan quota exceeded |

## Rate Limits

| Plan | Requests/min | Concurrent Jobs | Monthly Jobs |
|------|-------------|----------------|-------------|
| Free | 30 | 2 | 50 |
| Pro | 120 | 10 | 1,000 |
| Enterprise | 600 | 50 | Unlimited |
