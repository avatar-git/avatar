/**
 * Cloudflare R2 Storage Client
 *
 * Shared R2 client for server-side file operations.
 * Used by package assembly, asset delivery, and webhook payloads.
 *
 * Tenant-scoped paths: {org_id}/{project_id}/{user_id}/{asset_id}/
 * All uploads/downloads are authenticated and scoped.
 */

import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

// Lazy-initialized singleton
let _client: S3Client | null = null;

function getClient(): S3Client {
  if (!_client) {
    const accountId = process.env.R2_ACCOUNT_ID;
    // Support both naming conventions: R2_ACCESS_KEY (from .env.r2) and R2_ACCESS_KEY_ID (legacy)
    const accessKeyId = process.env.R2_ACCESS_KEY ?? process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_KEY ?? process.env.R2_SECRET_ACCESS_KEY;
    const endpoint = process.env.R2_ENDPOINT ?? `https://${accountId}.r2.cloudflarestorage.com`;

    if (!accountId || !accessKeyId || !secretAccessKey) {
      throw new Error(
        'R2 credentials not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY, R2_SECRET_KEY in .env.r2',
      );
    }

    _client = new S3Client({
      region: 'auto',
      endpoint,
      credentials: { accessKeyId, secretAccessKey },
    });
  }
  return _client;
}

const BUCKET = process.env.R2_BUCKET_NAME ?? 'avatar-studio-assets';

// ============================================================
// Tenant-Scoped Path Builder
// ============================================================

export interface TenantScope {
  orgId: string;
  projectId?: string;
  userId?: string;
}

/**
 * Build a tenant-scoped R2 key.
 * Format: {orgId}/{projectId}/{userId}/{...rest}
 * Ensures no cross-tenant access.
 */
export function buildR2Key(scope: TenantScope, ...pathSegments: string[]): string {
  const parts = [scope.orgId];
  if (scope.projectId) parts.push(scope.projectId);
  if (scope.userId) parts.push(scope.userId);
  parts.push(...pathSegments);
  return parts.join('/');
}

/**
 * Build a package-specific R2 key prefix.
 * Format: {orgId}/{projectId}/{userId}/packages/{jobId}/
 */
export function buildPackageKey(scope: TenantScope, jobId: string, filename: string): string {
  return buildR2Key(scope, 'packages', jobId, filename);
}

// ============================================================
// Upload Operations
// ============================================================

export interface UploadOptions {
  contentType?: string;
  metadata?: Record<string, string>;
}

/**
 * Upload a buffer to R2.
 */
export async function uploadBuffer(
  key: string,
  data: Buffer | Uint8Array,
  options?: UploadOptions,
): Promise<{ key: string; size: number }> {
  const client = getClient();
  await client.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: data,
      ContentType: options?.contentType ?? 'application/octet-stream',
      Metadata: options?.metadata,
    }),
  );
  return { key, size: data.length };
}

/**
 * Upload a JSON object to R2.
 */
export async function uploadJson(
  key: string,
  data: unknown,
): Promise<{ key: string; size: number }> {
  const json = JSON.stringify(data, null, 2);
  const buf = Buffer.from(json, 'utf-8');
  return uploadBuffer(key, buf, { contentType: 'application/json' });
}

/**
 * Upload binary typed array (Float32Array, Uint16Array, etc.) to R2.
 */
export async function uploadTypedArray(
  key: string,
  data: ArrayBufferView,
  contentType = 'application/octet-stream',
): Promise<{ key: string; size: number }> {
  const buf = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  return uploadBuffer(key, buf, { contentType });
}

// ============================================================
// Download Operations
// ============================================================

/**
 * Download a file from R2 as Buffer.
 */
export async function downloadBuffer(key: string): Promise<Buffer | null> {
  const client = getClient();
  try {
    const response = await client.send(
      new GetObjectCommand({ Bucket: BUCKET, Key: key }),
    );
    const bytes = await response.Body?.transformToByteArray();
    return bytes ? Buffer.from(bytes) : null;
  } catch (err: unknown) {
    if ((err as { name?: string }).name === 'NoSuchKey') return null;
    throw err;
  }
}

/**
 * Download a JSON file from R2.
 */
export async function downloadJson<T = unknown>(key: string): Promise<T | null> {
  const buf = await downloadBuffer(key);
  if (!buf) return null;
  return JSON.parse(buf.toString('utf-8')) as T;
}

// ============================================================
// Signed URL Generation
// ============================================================

/**
 * Generate a presigned upload URL.
 */
export async function getUploadUrl(
  key: string,
  contentType = 'application/octet-stream',
  expiresIn = 3600,
): Promise<string> {
  const client = getClient();
  return getSignedUrl(
    client,
    new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType }),
    { expiresIn },
  );
}

/**
 * Generate a presigned download URL.
 */
export async function getDownloadUrl(
  key: string,
  expiresIn = 86400,
): Promise<string> {
  const client = getClient();
  return getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: BUCKET, Key: key }),
    { expiresIn },
  );
}

// ============================================================
// File Management
// ============================================================

/**
 * Check if a key exists in R2.
 */
export async function exists(key: string): Promise<boolean> {
  const client = getClient();
  try {
    await client.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    return true;
  } catch {
    return false;
  }
}

/**
 * Delete a single key from R2.
 */
export async function deleteKey(key: string): Promise<void> {
  const client = getClient();
  await client.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
}

/**
 * List all keys under a prefix.
 */
export async function listKeys(prefix: string, maxKeys = 1000): Promise<string[]> {
  const client = getClient();
  const response = await client.send(
    new ListObjectsV2Command({ Bucket: BUCKET, Prefix: prefix, MaxKeys: maxKeys }),
  );
  return (response.Contents ?? []).map((obj) => obj.Key!).filter(Boolean);
}

/**
 * Delete all keys under a prefix (for tenant data purge / GDPR erasure).
 */
export async function deletePrefix(prefix: string): Promise<number> {
  const keys = await listKeys(prefix);
  let deleted = 0;
  for (const key of keys) {
    await deleteKey(key);
    deleted++;
  }
  return deleted;
}
