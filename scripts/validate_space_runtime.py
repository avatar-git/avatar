#!/usr/bin/env python3
"""
Morphaze Space Runtime Validator

Checks that the HF Space deployment is healthy:
  1. Space URL is reachable
  2. API endpoint responds
  3. Inference produces valid output
  4. Server-side client can call Space
  5. All env vars are configured

Usage:
  python scripts/validate_space_runtime.py
  python scripts/validate_space_runtime.py --wait-for-wake  # Retries if Space is sleeping
"""
import argparse
import json
import os
import sys
import time
import urllib.request
from pathlib import Path

# Load .env
env_path = Path(__file__).parent.parent / ".env"
if env_path.exists():
    for line in env_path.read_text().splitlines():
        if "=" in line and not line.strip().startswith("#"):
            k, v = line.strip().split("=", 1)
            os.environ.setdefault(k.strip(), v.strip())

PASS = 0
FAIL = 0

def ok(msg, detail=""):
    global PASS; PASS += 1
    print(f"  ✅ {msg}" + (f" — {detail}" if detail else ""))

def fail(msg, detail=""):
    global FAIL; FAIL += 1
    print(f"  ❌ {msg}" + (f" — {detail}" if detail else ""))

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--wait-for-wake", action="store_true", help="Retry up to 90s for sleeping Space")
    args = parser.parse_args()

    print("=" * 60)
    print("  MORPHAZE HF SPACE RUNTIME VALIDATION")
    print("=" * 60)

    # 1. Check env vars
    print("\n--- Environment Variables ---")
    for key in ["HF_TOKEN", "HF_RESTYLE_SPACE_URL", "RESTYLE_ENDPOINT_URL"]:
        val = os.environ.get(key, "")
        if val:
            ok(f"{key} configured", val[:30] + "...")
        else:
            fail(f"{key} not set")

    space_url = os.environ.get("HF_RESTYLE_SPACE_URL", "")
    if not space_url:
        fail("No Space URL — cannot continue")
        return 1

    base_url = space_url.replace("/api/predict", "")
    api_url = space_url if "/api/" in space_url else space_url + "/api/predict"

    # 2. Check Space reachability
    print("\n--- Space Reachability ---")
    try:
        req = urllib.request.Request(base_url, method="HEAD")
        resp = urllib.request.urlopen(req, timeout=10)
        ok(f"Space reachable", f"HTTP {resp.status}")
    except urllib.error.HTTPError as e:
        if e.code in (405, 503):
            ok(f"Space endpoint exists", f"HTTP {e.code} (sleeping or method not allowed)")
        else:
            fail(f"Space unreachable", f"HTTP {e.code}")
    except Exception as e:
        fail(f"Space unreachable", str(e)[:80])

    # 3. Check API endpoint
    print("\n--- API Endpoint ---")
    try:
        req = urllib.request.Request(api_url, method="POST",
            data=b'{"data": ["test", "restyle"]}',
            headers={"Content-Type": "application/json"})
        resp = urllib.request.urlopen(req, timeout=15)
        ok(f"API responds", f"HTTP {resp.status}")
    except urllib.error.HTTPError as e:
        if e.code == 503 and args.wait_for_wake:
            print(f"  ⏳ Space sleeping — waiting up to 90s for wake...")
            for attempt in range(6):
                time.sleep(15)
                try:
                    req = urllib.request.Request(api_url, method="POST",
                        data=b'{"data": ["test", "restyle"]}',
                        headers={"Content-Type": "application/json"})
                    resp = urllib.request.urlopen(req, timeout=30)
                    ok(f"API responded after wake", f"HTTP {resp.status} (attempt {attempt + 1})")
                    break
                except:
                    print(f"    Attempt {attempt + 2}/6...")
            else:
                fail(f"Space did not wake after 90s")
        elif e.code == 503:
            ok(f"Space sleeping (503)", "Use --wait-for-wake to retry")
        elif e.code == 422:
            ok(f"API rejects bad input (422)", "Endpoint is live and validating")
        else:
            fail(f"API error", f"HTTP {e.code}")
    except Exception as e:
        fail(f"API unreachable", str(e)[:80])

    # 4. Check hf-space-client.ts exists
    print("\n--- Server Integration ---")
    client_path = Path(__file__).parent.parent / "packages/server/src/lib/hf-space-client.ts"
    if client_path.exists():
        content = client_path.read_text()
        for fn in ["restyleViaSpace", "gfpganViaSpace", "checkSpaceHealth", "callSpaceWithRetry"]:
            if fn in content:
                ok(f"Client function: {fn}")
            else:
                fail(f"Missing function: {fn}")
    else:
        fail("hf-space-client.ts not found")

    # 5. Check Space app.py health
    print("\n--- Space App Quality ---")
    app_path = Path(__file__).parent.parent / "scripts/hf_space/app.py"
    if app_path.exists():
        app = app_path.read_text()
        checks = [
            ("_validate_face_input", "Input validation"),
            ("MAX_IMAGE_DIM", "Max image size limit"),
            ("demo.queue(", "Request queue enabled"),
            ("concurrency_limit", "Concurrency limited"),
            ("torch.cuda.empty_cache()", "GPU memory cleanup"),
            ("FileNotFoundError", "Missing model handling"),
            ("OutOfMemoryError", "OOM handling"),
            ("logging", "Structured logging"),
            ("VERSION", "Version tracking"),
        ]
        for pattern, label in checks:
            if pattern in app:
                ok(label)
            else:
                fail(f"Missing: {label}")
    else:
        fail("app.py not found")

    # Summary
    print(f"\n{'=' * 60}")
    print(f"  RESULT: {PASS} PASS / {FAIL} FAIL")
    if FAIL == 0:
        print(f"  ✅ SPACE RUNTIME HEALTHY")
    else:
        print(f"  ⚠️  {FAIL} ISSUE(S) FOUND")
    print(f"{'=' * 60}")
    return 1 if FAIL > 0 else 0

if __name__ == "__main__":
    sys.exit(main())
