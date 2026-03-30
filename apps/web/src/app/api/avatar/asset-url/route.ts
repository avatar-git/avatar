/**
 * API Route: R2 Signed URL Generation
 *
 * POST /api/avatar/asset-url — Generate presigned URL for R2 upload/download
 *
 * Used for:
 *   - Uploading avatar GLBs to R2 after export
 *   - Uploading face textures
 *   - Downloading MetaHuman templates
 *   - Downloading ONNX models (first load only, then cached by SW)
 *
 * Cloudflare R2 is S3-compatible, so we use AWS SDK v3.
 */

import { NextRequest, NextResponse } from "next/server";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const r2Client = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
});

const BUCKET = process.env.R2_BUCKET_NAME ?? "avatar-studio-assets";

// Allowed path prefixes (prevent arbitrary file access)
const ALLOWED_PREFIXES = [
  "avatars/",         // Per-user avatar GLBs + textures
  "metahuman/",       // MetaHuman template GLBs
  "models/flame/",    // FLAME binary data
  "models/onnx/",     // ONNX models
  "assets/garments/", // Clothing GLBs
  "assets/hair/",     // Hair GLBs
  "assets/textures/", // HDR, LUT, etc.
];

export async function POST(request: NextRequest) {
  // Auth check
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { key, operation, contentType } = body as {
    key: string;
    operation: "upload" | "download";
    contentType?: string;
  };

  if (!key || !operation) {
    return NextResponse.json(
      { error: "Missing key or operation" },
      { status: 400 }
    );
  }

  // Validate path prefix
  const isAllowed = ALLOWED_PREFIXES.some((prefix) => key.startsWith(prefix));
  if (!isAllowed) {
    return NextResponse.json(
      { error: `Path not allowed. Must start with: ${ALLOWED_PREFIXES.join(", ")}` },
      { status: 403 }
    );
  }

  // For user-specific paths, ensure they can only access their own data
  if (key.startsWith("avatars/")) {
    const expectedPrefix = `avatars/${user.id}/`;
    if (!key.startsWith(expectedPrefix)) {
      return NextResponse.json(
        { error: "Cannot access other users' avatars" },
        { status: 403 }
      );
    }
  }

  try {
    let url: string;

    if (operation === "upload") {
      const command = new PutObjectCommand({
        Bucket: BUCKET,
        Key: key,
        ContentType: contentType ?? "application/octet-stream",
      });
      url = await getSignedUrl(r2Client, command, { expiresIn: 900 }); // 15 minutes (hardened)
    } else {
      const command = new GetObjectCommand({
        Bucket: BUCKET,
        Key: key,
      });
      url = await getSignedUrl(r2Client, command, { expiresIn: 14400 }); // 4 hours (hardened)
    }

    return NextResponse.json({ url, key, expiresIn: operation === "upload" ? 900 : 14400 });
  } catch (error) {
    console.error("R2 signed URL error:", error);
    return NextResponse.json(
      { error: "Failed to generate signed URL" },
      { status: 500 }
    );
  }
}
