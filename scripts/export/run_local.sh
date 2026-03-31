#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# Morphaze — Local ONNX Export (Apple M4 / MPS)
#
# Usage:
#   ./scripts/export/run_local.sh                          # full_release, all models
#   ./scripts/export/run_local.sh --profile browser_min    # browser models only
#   ./scripts/export/run_local.sh --model deca             # single model
#   ./scripts/export/run_local.sh --skip-deps              # skip pip install
# ═══════════════════════════════════════════════════════════
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

echo "═══════════════════════════════════════════════════════════"
echo "  Morphaze Local ONNX Export — $(date '+%Y-%m-%d %H:%M')"
echo "  Project: $PROJECT_ROOT"
echo "═══════════════════════════════════════════════════════════"

# Check weights
if [ ! -d "$PROJECT_ROOT/vendor/weights" ]; then
    echo "ERROR: vendor/weights/ not found at $PROJECT_ROOT"
    exit 1
fi
echo "Weights: $PROJECT_ROOT/vendor/weights/"

# Parse --skip-deps flag
SKIP_DEPS=false
PASSTHROUGH_ARGS=()
for arg in "$@"; do
    if [ "$arg" = "--skip-deps" ]; then
        SKIP_DEPS=true
    else
        PASSTHROUGH_ARGS+=("$arg")
    fi
done

# Install dependencies (one-time)
if [ "$SKIP_DEPS" = false ]; then
    echo ""
    echo "Installing dependencies..."
    pip3 install -q \
        safetensors>=0.4.0 \
        insightface \
        gfpgan==1.3.8 \
        basicsr==1.4.2 \
        facexlib==0.3.0 \
        tf2onnx \
        onnxconverter-common>=1.14.0 \
        timm \
        kornia \
        onnxsim \
        2>&1 | tail -5
    echo "Dependencies OK"
fi

# Set env
export AVATAR_PROJECT_ROOT="$PROJECT_ROOT"
export PYTORCH_ENABLE_MPS_FALLBACK=1

echo ""
echo "Running export pipeline..."
echo ""

cd "$PROJECT_ROOT"
exec python3 scripts/export/run_export.py "${PASSTHROUGH_ARGS[@]}"
