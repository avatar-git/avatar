/**
 * Avatar SDK — Complete Example
 *
 * Demonstrates the full flow: session creation, photo upload,
 * reconstruction, polling, and asset download.
 *
 * Run:  npx tsx examples/web-sdk-example.ts
 */

import { AvatarClient, AvatarAPIError, AvatarTimeoutError } from '@prodya/avatar-sdk';
import { readFileSync } from 'node:fs';

async function main() {
  // 1. Create client
  const client = new AvatarClient({
    apiKey: process.env.PRODYA_API_KEY!,
    onEvent: (evt) => console.log(`[sdk] ${evt.type}`, evt.data),
  });

  // 2. Create session
  const session = await client.createSession({
    mode: 'standard',
    outputTier: 'metahuman_ready',
    userId: 'demo_user_001',
  });
  console.log('Session created:', session.sessionId);

  // 3. Upload frames (example: 5 photos from disk)
  const frameFiles = [
    'photos/front.jpg',
    'photos/left_45.jpg',
    'photos/right_45.jpg',
    'photos/left_90.jpg',
    'photos/right_90.jpg',
  ];

  for (let i = 0; i < frameFiles.length; i++) {
    const buf = readFileSync(frameFiles[i]);
    const blob = new Blob([buf], { type: 'image/jpeg' });
    await client.uploadFrame(session.sessionId, i, blob);
    console.log(`Uploaded frame ${i}: ${frameFiles[i]}`);
  }

  // 4. Start reconstruction
  const job = await client.startReconstruction(session.sessionId, {
    enableRestoration: true,
  });
  console.log('Reconstruction started:', job.jobId);

  // 5. Wait for completion (poll every 3s, timeout 5 min)
  try {
    const result = await client.waitForCompletion(job.jobId, 3000, 300_000);

    if (result.status === 'failed') {
      console.error('Reconstruction failed:', result.error);
      process.exit(1);
    }

    console.log('Reconstruction complete — confidence:', result.confidence);

    // 6. Get asset URLs
    const assets = await client.getAssets(job.jobId);
    console.log('Assets:');
    for (const [key, url] of Object.entries(assets.assets)) {
      console.log(`  ${key}: ${url}`);
    }
    console.log('Quality:', assets.quality);
  } catch (err) {
    if (err instanceof AvatarTimeoutError) {
      console.error('Timed out waiting for reconstruction.');
    } else if (err instanceof AvatarAPIError) {
      console.error(`API error ${err.status}: [${err.code}] ${err.message}`);
    } else {
      throw err;
    }
  }
}

main();
