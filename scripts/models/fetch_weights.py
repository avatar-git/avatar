#!/usr/bin/env python3
"""
Weight Fetcher — Downloads pretrained weights for all pipeline models.

Usage:
    python scripts/models/fetch_weights.py [--production-only] [--force]

Respects download permissions:
- Auto-downloads weights with public URLs
- Skips weights requiring manual acceptance (prints instructions)
- Skips weights requiring authentication (prints login instructions)
- Never bypasses terms of service
"""

import os
import sys
import json
import hashlib
import urllib.request
import shutil
from pathlib import Path
from typing import Optional

PROJECT_ROOT = Path(__file__).parent.parent.parent
REGISTRY_PATH = PROJECT_ROOT / "configs" / "models" / "model_registry.json"
WEIGHTS_DIR = PROJECT_ROOT / "models" / "weights"
ONNX_DIR = PROJECT_ROOT / "models" / "onnx_export"


def sha256_file(path: str) -> str:
    """Compute SHA256 hash of a file."""
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(8192), b""):
            h.update(chunk)
    return h.hexdigest()


def download_file(url: str, dest: str, desc: str = "") -> bool:
    """Download a file with progress reporting."""
    try:
        print(f"  Downloading {desc or url}...")
        urllib.request.urlretrieve(url, dest)
        size_mb = os.path.getsize(dest) / 1024 / 1024
        print(f"  ✅ {os.path.basename(dest)}: {size_mb:.1f} MB")
        return True
    except Exception as e:
        print(f"  ❌ Download failed: {e}")
        return False


def check_local_weight(weight: dict, model_id: str) -> Optional[str]:
    """Check if a weight file exists locally. Returns path if found."""
    candidates = [
        WEIGHTS_DIR / model_id / weight["filename"],
        ONNX_DIR / weight["filename"],
        PROJECT_ROOT / "vendor" / model_id / "weights" / weight["filename"],
    ]
    if weight.get("localPath"):
        candidates.insert(0, PROJECT_ROOT / weight["localPath"])

    for path in candidates:
        if path.exists():
            return str(path)
    return None


def fetch_weights(production_only: bool = False, force: bool = False):
    """Main weight fetching logic."""
    if not REGISTRY_PATH.exists():
        print(f"❌ Registry not found: {REGISTRY_PATH}")
        print("  Run the compliance audit first to generate model_registry.json")
        sys.exit(1)

    with open(REGISTRY_PATH) as f:
        registry = json.load(f)

    WEIGHTS_DIR.mkdir(parents=True, exist_ok=True)

    stats = {"downloaded": 0, "skipped_present": 0, "skipped_manual": 0,
             "skipped_auth": 0, "failed": 0, "skipped_license": 0}

    for model in registry.get("models", []):
        model_id = model["id"]
        status = model["status"]

        if production_only and status != "APPROVED_FOR_PRODUCTION":
            stats["skipped_license"] += 1
            continue

        print(f"\n{'='*60}")
        print(f"Model: {model['name']} ({model_id})")
        print(f"Status: {status}")
        print(f"License: {model['license']}")

        for weight in model.get("weights", []):
            fname = weight["filename"]
            local = check_local_weight(weight, model_id)

            if local and not force:
                size_mb = os.path.getsize(local) / 1024 / 1024
                print(f"  ✅ {fname}: present ({size_mb:.1f} MB) at {local}")
                stats["skipped_present"] += 1

                # Verify checksum if available
                if weight.get("sha256"):
                    actual = sha256_file(local)
                    if actual == weight["sha256"]:
                        print(f"     Checksum: ✅ verified")
                    else:
                        print(f"     Checksum: ⚠️ mismatch (expected {weight['sha256'][:16]}..., got {actual[:16]}...)")
                continue

            if weight.get("requiresManualAcceptance"):
                print(f"  ⚠️ {fname}: requires manual acceptance")
                if weight.get("manualInstructions"):
                    print(f"     → {weight['manualInstructions']}")
                stats["skipped_manual"] += 1
                continue

            if weight.get("requiresAuth"):
                print(f"  ⚠️ {fname}: requires authentication")
                if weight.get("manualInstructions"):
                    print(f"     → {weight['manualInstructions']}")
                stats["skipped_auth"] += 1
                continue

            url = weight.get("downloadUrl")
            if url:
                dest_dir = WEIGHTS_DIR / model_id
                dest_dir.mkdir(parents=True, exist_ok=True)
                dest = str(dest_dir / fname)

                if download_file(url, dest, fname):
                    stats["downloaded"] += 1
                    # Verify checksum
                    if weight.get("sha256"):
                        actual = sha256_file(dest)
                        if actual != weight["sha256"]:
                            print(f"     ⚠️ Checksum mismatch!")
                else:
                    stats["failed"] += 1
            else:
                print(f"  ❌ {fname}: no download URL available")
                stats["failed"] += 1

    print(f"\n{'='*60}")
    print("SUMMARY:")
    print(f"  Downloaded: {stats['downloaded']}")
    print(f"  Already present: {stats['skipped_present']}")
    print(f"  Manual download needed: {stats['skipped_manual']}")
    print(f"  Auth required: {stats['skipped_auth']}")
    print(f"  Skipped (license): {stats['skipped_license']}")
    print(f"  Failed: {stats['failed']}")


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Fetch pretrained weights")
    parser.add_argument("--production-only", action="store_true",
                       help="Only fetch production-approved weights")
    parser.add_argument("--force", action="store_true",
                       help="Re-download even if present")
    args = parser.parse_args()
    fetch_weights(production_only=args.production_only, force=args.force)
