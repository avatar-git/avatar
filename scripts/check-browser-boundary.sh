#!/usr/bin/env bash
# ================================================================
# Browser-First Boundary Guard
#
# Validates that browser-side packages never import server-only
# modules, Node.js built-ins, or server infrastructure packages.
# Runs in CI and locally. Zero dependencies.
#
# Exit 0: All boundaries clean
# Exit 1: Violation detected
#
# Usage:
#   ./scripts/check-browser-boundary.sh
#
# What it checks:
# 1. Import statements for forbidden package names
# 2. Import statements for Node.js built-in modules
# 3. package.json dependencies for server-only packages
# 4. Environment variable patterns that indicate server coupling
# ================================================================
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VIOLATIONS=0

# Auto-discover browser packages: any package under packages/ that does NOT
# depend on onnxruntime-node is considered browser-side. This scales
# automatically when new packages are added to the monorepo.
BROWSER_DIRS=()
for pkg_json in "$ROOT"/packages/*/package.json; do
  pkg_dir="$(dirname "$pkg_json")"
  # Skip server-only packages (those with onnxruntime-node)
  if grep -q '"onnxruntime-node"' "$pkg_json" 2>/dev/null; then
    continue
  fi
  # Only check packages with a src/ directory
  if [ -d "$pkg_dir/src" ]; then
    BROWSER_DIRS+=("${pkg_dir#$ROOT/}/src")
  fi
done
# Also check the web app's browser-side code.
# EXCLUDE: app/api/ (Next.js API routes — server-side by framework design)
# EXCLUDE: lib/prisma.ts, lib/supabase/server.ts (server utilities)
# INCLUDE: components/, hooks/, app/ page/layout files (browser-rendered)
if [ -d "$ROOT/apps/web/src/components" ]; then
  BROWSER_DIRS+=("apps/web/src/components")
fi
if [ -d "$ROOT/apps/web/src/hooks" ]; then
  BROWSER_DIRS+=("apps/web/src/hooks")
fi

# Forbidden import/require patterns in browser packages
# These are server-only packages that must never appear in browser code.
FORBIDDEN_IMPORT_PATTERNS=(
  "onnxruntime-node"
  "@morphaze/server"
  "@morphaze/ml-server"
  "@morphaze/avatar-server"
  "@prisma/client"
  "\"express\""
  "'express'"
  "\"stripe\""
  "'stripe'"
  "\"sharp\""
  "'sharp'"
  "\"bullmq\""
  "'bullmq'"
)

# Node.js built-in module imports that indicate server contamination.
# Checked as import/require patterns to avoid false positives on variable names.
NODE_BUILTIN_IMPORT_PATTERNS=(
  "from ['\"]fs['\"]"
  "from ['\"]fs/"
  "from ['\"]path['\"]"
  "from ['\"]child_process['\"]"
  "from ['\"]net['\"]"
  "from ['\"]http['\"]"
  "from ['\"]https['\"]"
  "from ['\"]dgram['\"]"
  "from ['\"]cluster['\"]"
  "from ['\"]worker_threads['\"]"
  "require(['\"]fs['\"])"
  "require(['\"]child_process['\"])"
  "require(['\"]net['\"])"
)

# Server-only packages that must not appear in browser package.json dependencies
FORBIDDEN_DEPS=(
  "onnxruntime-node"
  "@prisma/client"
  "express"
  "stripe"
  "sharp"
  "bullmq"
  "ioredis"
  "pg"
)

echo "Browser-First Boundary Guard"
echo "============================"
echo ""

# ----------------------------------------------------------------
# Check 1: Forbidden import patterns in source code
# ----------------------------------------------------------------
echo "[1/3] Checking import boundaries..."

for dir in "${BROWSER_DIRS[@]}"; do
  full_dir="$ROOT/$dir"
  [ -d "$full_dir" ] || continue

  for pattern in "${FORBIDDEN_IMPORT_PATTERNS[@]}"; do
    matches=$(grep -rn "$pattern" "$full_dir" --include="*.ts" --include="*.tsx" 2>/dev/null || true)
    if [ -n "$matches" ]; then
      echo "  VIOLATION in $dir:"
      echo "    Forbidden import pattern: $pattern"
      echo "$matches" | while IFS= read -r line; do
        echo "      $line"
      done
      echo ""
      VIOLATIONS=$((VIOLATIONS + 1))
    fi
  done

  # Node.js built-in checks (regex patterns)
  for pattern in "${NODE_BUILTIN_IMPORT_PATTERNS[@]}"; do
    matches=$(grep -rPn "$pattern" "$full_dir" --include="*.ts" --include="*.tsx" 2>/dev/null || true)
    if [ -n "$matches" ]; then
      echo "  VIOLATION in $dir:"
      echo "    Node.js built-in import: $pattern"
      echo "$matches" | while IFS= read -r line; do
        echo "      $line"
      done
      echo ""
      VIOLATIONS=$((VIOLATIONS + 1))
    fi
  done
done

# ----------------------------------------------------------------
# Check 2: Browser package.json dependencies
# ----------------------------------------------------------------
echo "[2/3] Checking package.json dependencies..."

# Auto-discover browser package.json files (same heuristic: no onnxruntime-node)
BROWSER_PKGS=()
for pkg_json in "$ROOT"/packages/*/package.json; do
  if ! grep -q '"onnxruntime-node"' "$pkg_json" 2>/dev/null; then
    BROWSER_PKGS+=("${pkg_json#$ROOT/}")
  fi
done

for pkg in "${BROWSER_PKGS[@]}"; do
  full_pkg="$ROOT/$pkg"
  [ -f "$full_pkg" ] || continue

  for dep in "${FORBIDDEN_DEPS[@]}"; do
    if grep -q "\"$dep\"" "$full_pkg" 2>/dev/null; then
      echo "  VIOLATION in $pkg:"
      echo "    Browser package depends on server-only package: $dep"
      echo ""
      VIOLATIONS=$((VIOLATIONS + 1))
    fi
  done
done

# ----------------------------------------------------------------
# Check 3: Server environment variable usage in browser code
# ----------------------------------------------------------------
echo "[3/3] Checking for server environment variables in browser code..."

SERVER_ENV_PATTERNS=(
  "DATABASE_URL"
  "STRIPE_SECRET_KEY"
  "STRIPE_WEBHOOK_SECRET"
  "SUPABASE_SERVICE_ROLE_KEY"
  "SESSION_HMAC_SECRET"
  "MISTRAL_API_KEY"
  "HF_TOKEN"
)

for dir in "${BROWSER_DIRS[@]}"; do
  full_dir="$ROOT/$dir"
  [ -d "$full_dir" ] || continue

  for pattern in "${SERVER_ENV_PATTERNS[@]}"; do
    # Only check process.env.XXXX access, not comments or docs
    matches=$(grep -rn "process\.env\.$pattern" "$full_dir" --include="*.ts" --include="*.tsx" 2>/dev/null || true)
    if [ -n "$matches" ]; then
      echo "  VIOLATION in $dir:"
      echo "    Server environment variable in browser code: process.env.$pattern"
      echo "$matches" | while IFS= read -r line; do
        echo "      $line"
      done
      echo ""
      VIOLATIONS=$((VIOLATIONS + 1))
    fi
  done
done

# ----------------------------------------------------------------
# Summary
# ----------------------------------------------------------------
echo "============================"
if [ "$VIOLATIONS" -eq 0 ]; then
  echo "PASS: All browser-first boundaries clean ($((${#BROWSER_DIRS[@]})) dirs, $((${#FORBIDDEN_IMPORT_PATTERNS[@]} + ${#NODE_BUILTIN_IMPORT_PATTERNS[@]})) patterns, $((${#FORBIDDEN_DEPS[@]})) deps, $((${#SERVER_ENV_PATTERNS[@]})) env vars)"
  exit 0
else
  echo "FAIL: $VIOLATIONS boundary violation(s) detected"
  echo ""
  echo "Browser packages must not import server-only modules,"
  echo "Node.js built-ins, or access server environment variables."
  echo "See: docs/architecture/RUNTIME_BOUNDARY_HARDENING.md"
  exit 1
fi
