#!/bin/bash
# =============================================================================
# Upload FLAME data + ONNX models to Cloudflare R2
# =============================================================================
#
# Prerequisites:
#   1. Install AWS CLI: brew install awscli
#   2. Configure R2 credentials:
#      aws configure --profile r2
#      AWS Access Key ID: (from R2 API token)
#      AWS Secret Access Key: (from R2 API token)
#      Default region name: auto
#
# Usage:
#   ./scripts/upload_to_r2.sh
#
# This uploads:
#   - models/flame/*.bin (11MB core mesh data)
#   - models/flame/*.json (metadata)
#   - models/*.onnx (ONNX models, when available)
# =============================================================================

set -euo pipefail

R2_ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
BUCKET="${R2_BUCKET_NAME:-avatar-studio-assets}"
PROFILE="r2"

echo "=== Uploading to Cloudflare R2 ==="
echo "Bucket: $BUCKET"
echo "Endpoint: $R2_ENDPOINT"

# Upload FLAME binary data (core mesh — 11MB)
echo ""
echo "--- FLAME model data ---"
for f in models/flame/*.bin; do
  key="models/flame/$(basename "$f")"
  size=$(stat -f%z "$f" 2>/dev/null || stat -c%s "$f")
  echo "  Uploading $key ($(echo "scale=1; $size/1024/1024" | bc)MB)"
  aws s3 cp "$f" "s3://${BUCKET}/${key}" \
    --endpoint-url "$R2_ENDPOINT" \
    --profile "$PROFILE" \
    --content-type "application/octet-stream" \
    --cache-control "public, max-age=31536000, immutable"
done

# Upload FLAME metadata
echo ""
echo "--- FLAME metadata ---"
for f in models/flame/*.json; do
  key="models/flame/$(basename "$f")"
  echo "  Uploading $key"
  aws s3 cp "$f" "s3://${BUCKET}/${key}" \
    --endpoint-url "$R2_ENDPOINT" \
    --profile "$PROFILE" \
    --content-type "application/json" \
    --cache-control "public, max-age=86400"
done

# Upload ONNX models (if they exist)
echo ""
echo "--- ONNX models ---"
for f in models/*.onnx; do
  if [ -f "$f" ]; then
    key="models/onnx/$(basename "$f")"
    size=$(stat -f%z "$f" 2>/dev/null || stat -c%s "$f")
    echo "  Uploading $key ($(echo "scale=1; $size/1024/1024" | bc)MB)"
    aws s3 cp "$f" "s3://${BUCKET}/${key}" \
      --endpoint-url "$R2_ENDPOINT" \
      --profile "$PROFILE" \
      --content-type "application/octet-stream" \
      --cache-control "public, max-age=31536000, immutable"
  fi
done

echo ""
echo "=== Upload complete ==="
echo "Public URL: ${R2_PUBLIC_URL:-https://pub-[hash].r2.dev}"
echo ""
echo "FLAME data accessible at:"
echo "  ${R2_PUBLIC_URL:-[R2_PUBLIC_URL]}/models/flame/v_template.bin"
echo "  ${R2_PUBLIC_URL:-[R2_PUBLIC_URL]}/models/flame/metadata.json"
echo ""
echo "Set R2_PUBLIC_URL in .env.local for the app to use."
