# Avatar SDK — Quickstart

## Install

```bash
npm install @morphaze/avatar-sdk
```

## 1. Initialize the API Client

```typescript
import { AvatarClient } from '@morphaze/avatar-sdk';

const client = new AvatarClient({
  apiKey: process.env.MORPHAZE_API_KEY!,
  // baseUrl defaults to https://api.morphaze.com/v1
});
```

## 2. Create a Session

```typescript
const session = await client.createSession({
  mode: 'standard',          // 'quick' | 'standard' | 'ultra'
  outputTier: 'metahuman_ready',
  userId: 'user_abc123',     // optional — links session to your user
});

console.log(session.sessionId);  // "ses_xxxx"
console.log(session.maxFrames);  // e.g. 60
```

## 3. Upload Photos

Upload frames captured from a phone camera or webcam.

```typescript
for (let i = 0; i < photos.length; i++) {
  await client.uploadFrame(session.sessionId, i, photos[i]);
}
```

## 4. Start Reconstruction

```typescript
const job = await client.startReconstruction(session.sessionId, {
  outputTier: 'metahuman_ready',
  enableRestoration: true,
});

console.log(job.jobId);   // "job_xxxx"
console.log(job.status);  // "queued"
```

## 5. Wait for Completion

```typescript
const result = await client.waitForCompletion(job.jobId, 2000, 300_000);

if (result.status === 'failed') {
  console.error('Job failed:', result.error);
  process.exit(1);
}

console.log('Confidence:', result.confidence);
```

## 6. Download Assets

```typescript
const assets = await client.getAssets(job.jobId);

console.log(assets.assets.meshGlb);        // signed URL
console.log(assets.assets.albedoTexture);   // signed URL
console.log(assets.assets.normalMap);       // signed URL
console.log(assets.quality.confidence);     // 0.0 – 1.0
```

## 7. (Optional) MetaHuman Conform

```typescript
const conform = await client.startConform(job.jobId);
const conformResult = await client.waitForCompletion(conform.conformJobId);
const conformedAssets = await client.getAssets(conform.conformJobId);
```

## 8. (Optional) Iframe Editor Mode

For an interactive editor instead of the API client:

```typescript
import { AvatarEditor } from '@morphaze/avatar-sdk';

const editor = new AvatarEditor({
  container: document.getElementById('editor')!,
  url: 'https://avatar.vercel.app/embed/avatar-editor',
});

editor.on('export', (data) => {
  console.log('GLB URL:', data.url);
});
```

## Error Handling

```typescript
import { AvatarAPIError, AvatarTimeoutError } from '@morphaze/avatar-sdk';

try {
  await client.createSession({ mode: 'standard' });
} catch (err) {
  if (err instanceof AvatarAPIError) {
    console.error(`API error ${err.status}: [${err.code}] ${err.message}`);
  } else if (err instanceof AvatarTimeoutError) {
    console.error('Request timed out:', err.message);
  }
}
```

## GDPR Data Deletion

```typescript
await client.deleteUserData('user_abc123');
```
