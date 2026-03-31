# Avatar SDK — API Reference

## Class: `AvatarClient`

### Constructor

```typescript
new AvatarClient(config: AvatarClientConfig)
```

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `apiKey` | `string` | **required** | API key (`ak_live_xxx` or `ak_test_xxx`) |
| `baseUrl` | `string` | `https://api.morphaze.com/v1` | API base URL |
| `timeout` | `number` | `30000` | Request timeout in ms |
| `onEvent` | `(event: SDKEvent) => void` | — | Optional event callback for observability |

### Methods

#### `createSession(options): Promise<SessionResponse>`

Create a capture session.

| Param | Type | Description |
|-------|------|-------------|
| `options.mode` | `'quick' \| 'standard' \| 'ultra'` | Capture quality tier |
| `options.outputTier` | `OutputTierValue` | Output format tier (optional) |
| `options.userId` | `string` | Your application's user ID (optional) |
| `options.metadata` | `Record<string, unknown>` | Arbitrary metadata (optional) |

#### `uploadFrame(sessionId, frameIndex, image, metadata?): Promise<{ uploaded: boolean }>`

Upload a single image frame via multipart POST.

| Param | Type | Description |
|-------|------|-------------|
| `sessionId` | `string` | Session ID from `createSession` |
| `frameIndex` | `number` | Zero-based frame index |
| `image` | `Blob \| Buffer` | Image data |
| `metadata` | `Record<string, unknown>` | Per-frame metadata (optional) |

#### `startReconstruction(sessionId, config?): Promise<JobResponse>`

Start a 3D reconstruction job.

| Param | Type | Description |
|-------|------|-------------|
| `sessionId` | `string` | Session ID |
| `config.outputTier` | `string` | Override output tier (optional) |
| `config.enableRestoration` | `boolean` | Enable image restoration (optional) |

#### `startConform(jobId, templateId?): Promise<ConformResponse>`

Start a MetaHuman conform pass on a completed reconstruction.

#### `getJobStatus(jobId): Promise<JobResponse>`

Poll the current status of a job.

#### `getAssets(jobId): Promise<AssetResponse>`

Retrieve signed download URLs for completed job assets.

#### `deleteUserData(userId): Promise<DeleteUserDataResponse>`

GDPR-compliant deletion of all data for a user.

#### `waitForCompletion(jobId, pollIntervalMs?, timeoutMs?): Promise<JobResponse>`

Poll until the job reaches `completed` or `failed`.

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `pollIntervalMs` | `number` | `2000` | Polling interval |
| `timeoutMs` | `number` | `300000` | Overall timeout |

## Error Classes

### `AvatarAPIError`

Thrown on non-2xx API responses.

| Property | Type | Description |
|----------|------|-------------|
| `status` | `number` | HTTP status code |
| `code` | `string` | API error code |
| `message` | `string` | Human-readable message |
| `body` | `unknown` | Raw response body |

### `AvatarTimeoutError`

Thrown when a request or polling exceeds the timeout.

## Constants

| Name | Values |
|------|--------|
| `OutputTier` | `Preview`, `Standard`, `MetaHumanReady`, `MetaHumanConformed` |
| `ReasonCode` | `LowConfidence`, `OcclusionDetected`, `InsufficientCoverage`, `BlurryInput`, `LightingInconsistency`, `PoseOutOfRange`, `TextureArtifact` |
| `SessionMode` | `Quick`, `Standard`, `Ultra` |
