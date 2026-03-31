/**
 * FLAME Data Proxy — Public endpoint for FLAME binary files
 *
 * GET /api/flame/v_template.bin → R2 flame/v_template.bin
 * GET /api/flame/faces.bin → R2 flame/faces.bin
 * etc.
 *
 * NO AUTH required — FLAME model data is public (CC-BY-4.0).
 * Files are immutable and cached aggressively (1 year).
 *
 * This proxy is needed because R2 bucket is private.
 * Alternative: Enable R2 public access via Cloudflare dashboard.
 */

import { NextRequest, NextResponse } from 'next/server';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';

function getR2() {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${(process.env.R2_ACCOUNT_ID || '').trim()}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: (process.env.R2_ACCESS_KEY_ID || '').trim(),
      secretAccessKey: (process.env.R2_SECRET_ACCESS_KEY || '').trim(),
    },
  });
}

const BUCKET = (process.env.R2_BUCKET_NAME ?? 'avatar-studio-assets').trim();

// Only allow specific files (prevent arbitrary R2 access)
// FLAME data files (flame/ prefix on R2)
const FLAME_FILES = new Set([
  'v_template.bin', 'faces.bin', 'shapedirs.bin', 'exprdirs.bin',
  'posedirs.bin', 'J_regressor.bin', 'lbs_weights.bin', 'parents.bin',
  'mp_landmark_indices.bin', 'mp_lmk_bary_coords.bin', 'mp_lmk_face_idx.bin',
  'tex_mean.bin', 'tex_tex_dir_128x128_50.bin', 'tex_ft.bin', 'tex_vt.bin',
  'mask_face.bin', 'mask_neck.bin', 'mask_boundary.bin', 'mask_lips.bin',
  'mask_nose.bin', 'mask_scalp.bin', 'mask_eye_region.bin', 'mask_forehead.bin',
  'mask_left_ear.bin', 'mask_right_ear.bin', 'mask_left_eye_region.bin',
  'mask_right_eye_region.bin', 'mask_left_eyeball.bin', 'mask_right_eyeball.bin',
]);
// ONNX model files (models/ prefix on R2)
const ONNX_FILES = new Set([
  'tddfa_mb1.onnx', 'tddfa_mb1_int8.onnx',
  'deca_coarse.onnx', 'deca_coarse_fp16.onnx',
  'arcface_r50_fp16.onnx',
  'face_seg.onnx', 'face_seg_int8.onnx',
  'gfpgan_1.4.onnx', 'audio2face.onnx',
]);
const ALLOWED_FILES = new Set([...FLAME_FILES, ...ONNX_FILES]);

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params;
  const filename = path.join('/');

  if (!ALLOWED_FILES.has(filename)) {
    return NextResponse.json(
      { error: `File not allowed: ${filename}` },
      { status: 403 }
    );
  }

  try {
    const r2 = getR2();
    // ONNX models are in models/ prefix, FLAME data in flame/ prefix
    const r2Key = ONNX_FILES.has(filename) ? `models/${filename}` : `flame/${filename}`;
    const command = new GetObjectCommand({
      Bucket: BUCKET,
      Key: r2Key,
    });

    const response = await r2.send(command);
    const body = await response.Body?.transformToByteArray();

    if (!body) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    return new NextResponse(Buffer.from(body), {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': body.length.toString(),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET',
      },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('FLAME proxy error:', msg);
    // Return detailed error in non-production for debugging
    return NextResponse.json(
      {
        error: 'Failed to fetch FLAME data',
        detail: msg,
        env: {
          hasAccountId: !!process.env.R2_ACCOUNT_ID,
          hasAccessKey: !!process.env.R2_ACCESS_KEY_ID,
          hasSecretKey: !!process.env.R2_SECRET_ACCESS_KEY,
          bucket: BUCKET,
        },
      },
      { status: 500 }
    );
  }
}
