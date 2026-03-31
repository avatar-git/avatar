#!/bin/bash
set -e

echo "═══════════════════════════════════════════════"
echo "  Morphaze Blender Worker — Starting"
echo "═══════════════════════════════════════════════"

# ── Step 1: First-run provisioning (addon install, deps) ──
if [ ! -f /opt/morphaze/.provisioned ]; then
    echo "[SETUP] First run — provisioning environment..."
    blender -b -P /opt/morphaze/setup/setup_env.py
    touch /opt/morphaze/.provisioned
    echo "[SETUP] Provisioning complete."
else
    echo "[SETUP] Already provisioned, skipping."
fi

# ── Step 2: Run the MetaHuman pipeline ──
echo "[PIPELINE] Starting MetaHuman automation..."
echo "[PIPELINE] Args: $@"

blender -b -P /opt/morphaze/scripts/metahuman_automation_stack.py -- "$@"

echo "═══════════════════════════════════════════════"
echo "  Morphaze Blender Worker — Done"
echo "═══════════════════════════════════════════════"
