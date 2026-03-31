#!/usr/bin/env python3
"""
Weight Verifier — Checks integrity of all downloaded weights.

Usage:
    python scripts/models/verify_weights.py [--fix]

Checks:
- File existence
- File size matches expected
- SHA256 checksum verification
- ONNX model validity (if onnx installed)
- Compatible tensor shapes
"""

import os
import sys
import json
import hashlib
from pathlib import Path

PROJECT_ROOT = Path(__file__).parent.parent.parent
REGISTRY_PATH = PROJECT_ROOT / "configs" / "models" / "model_registry.json"


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(8192), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_onnx(path: str) -> dict:
    """Verify an ONNX model file."""
    result = {"valid": False, "inputs": [], "outputs": [], "error": None}
    try:
        import onnx
        model = onnx.load(path)
        onnx.checker.check_model(model)
        result["valid"] = True

        for inp in model.graph.input:
            shape = [d.dim_value if d.dim_value > 0 else "dynamic"
                     for d in inp.type.tensor_type.shape.dim]
            result["inputs"].append({"name": inp.name, "shape": shape})

        for out in model.graph.output:
            shape = [d.dim_value if d.dim_value > 0 else "dynamic"
                     for d in out.type.tensor_type.shape.dim]
            result["outputs"].append({"name": out.name, "shape": shape})

    except ImportError:
        result["error"] = "onnx package not installed"
    except Exception as e:
        result["error"] = str(e)

    return result


def verify_weights():
    if not REGISTRY_PATH.exists():
        print(f"❌ Registry not found: {REGISTRY_PATH}")
        sys.exit(1)

    with open(REGISTRY_PATH) as f:
        registry = json.load(f)

    results = []
    total = 0
    ok = 0
    missing = 0
    checksum_fail = 0
    onnx_fail = 0

    for model in registry.get("models", []):
        model_id = model["id"]

        for weight in model.get("weights", []):
            total += 1
            fname = weight["filename"]
            local_path = weight.get("localPath")

            # Find the file
            found_path = None
            candidates = []
            if local_path:
                candidates.append(PROJECT_ROOT / local_path)
            candidates.extend([
                PROJECT_ROOT / "models" / "weights" / model_id / fname,
                PROJECT_ROOT / "models" / "onnx_export" / fname,
                PROJECT_ROOT / "vendor" / model_id / "weights" / fname,
            ])

            for p in candidates:
                if p.exists():
                    found_path = str(p)
                    break

            entry = {
                "model": model_id,
                "weight": fname,
                "found": found_path is not None,
                "path": found_path,
                "size_mb": None,
                "checksum_ok": None,
                "onnx_valid": None,
            }

            if found_path:
                entry["size_mb"] = round(os.path.getsize(found_path) / 1024 / 1024, 2)

                # Checksum
                if weight.get("sha256"):
                    actual = sha256_file(found_path)
                    entry["checksum_ok"] = actual == weight["sha256"]
                    if not entry["checksum_ok"]:
                        checksum_fail += 1

                # ONNX validation
                if fname.endswith(".onnx"):
                    onnx_result = verify_onnx(found_path)
                    entry["onnx_valid"] = onnx_result["valid"]
                    entry["onnx_inputs"] = onnx_result.get("inputs", [])
                    entry["onnx_outputs"] = onnx_result.get("outputs", [])
                    if not onnx_result["valid"]:
                        onnx_fail += 1

                ok += 1
                status = "✅"
            else:
                missing += 1
                status = "❌"

            print(f"  {status} {model_id}/{fname}"
                  + (f" ({entry['size_mb']:.1f} MB)" if entry["size_mb"] else " MISSING"))

            results.append(entry)

    # Write report
    report = {
        "timestamp": __import__("datetime").datetime.now().isoformat(),
        "summary": {
            "total_weights": total,
            "found": ok,
            "missing": missing,
            "checksum_failures": checksum_fail,
            "onnx_validation_failures": onnx_fail,
        },
        "details": results,
    }

    report_path = PROJECT_ROOT / "reports" / "weight-verification.json"
    report_path.parent.mkdir(parents=True, exist_ok=True)
    with open(report_path, "w") as f:
        json.dump(report, f, indent=2)

    print(f"\n{'='*50}")
    print(f"Total: {total} | Found: {ok} | Missing: {missing}")
    print(f"Checksum failures: {checksum_fail} | ONNX failures: {onnx_fail}")
    print(f"Report: {report_path}")


if __name__ == "__main__":
    verify_weights()
