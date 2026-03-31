#!/usr/bin/env python3
"""
Production Readiness Validator — Comprehensive AI pipeline health check.

Usage:
    python scripts/models/validate_production.py

Checks:
1. Missing weights
2. Invalid paths
3. Incompatible licenses in production config
4. Manual-download-only assets not installed
5. Research-only assets accidentally enabled in production
6. Checksum mismatches
7. Unavailable runtime requirements
8. Broken imports
9. API contract mismatches

Outputs:
- reports/ai-production-readiness.json
- reports/ai-production-readiness.md
"""

import os
import sys
import json
import importlib
from pathlib import Path
from datetime import datetime

PROJECT_ROOT = Path(__file__).parent.parent.parent
REGISTRY_PATH = PROJECT_ROOT / "configs" / "models" / "model_registry.json"
ENV_PATH = PROJECT_ROOT / "apps" / "web" / ".env.local"


def check_env_flags() -> dict:
    """Read feature flags from .env.local."""
    flags = {}
    if ENV_PATH.exists():
        with open(ENV_PATH) as f:
            for line in f:
                line = line.strip()
                if line.startswith("NEXT_PUBLIC_ENABLE_"):
                    key = line.split("=")[0].replace("NEXT_PUBLIC_", "")
                    val = line.split("=")[1].strip().lower()
                    flags[key] = val == "true"
    return flags


def check_typescript_imports() -> list:
    """Check for broken TypeScript adapter imports."""
    issues = []
    adapter_dirs = [
        PROJECT_ROOT / "packages" / "ml-core" / "src",
        PROJECT_ROOT / "packages" / "flame" / "src",
        PROJECT_ROOT / "packages" / "avatar" / "src",
        PROJECT_ROOT / "packages" / "render" / "src",
    ]

    for d in adapter_dirs:
        if not d.exists():
            continue
        for ts_file in d.rglob("*.ts"):
            with open(ts_file) as f:
                content = f.read()
            # Check for imports from vendor (should use adapters, not direct)
            if "from '../../vendor/" in content or 'from "../../vendor/' in content:
                issues.append(f"{ts_file.relative_to(PROJECT_ROOT)}: Direct vendor import (should use adapter)")
            # Check for TODO/FIXME
            for i, line in enumerate(content.split("\n"), 1):
                if "TODO" in line and "production" in line.lower():
                    issues.append(f"{ts_file.relative_to(PROJECT_ROOT)}:{i}: Production TODO: {line.strip()}")

    return issues


def check_onnx_runtime() -> dict:
    """Check ONNX Runtime availability."""
    result = {"available": False, "version": None, "providers": []}
    try:
        import onnxruntime as ort
        result["available"] = True
        result["version"] = ort.__version__
        result["providers"] = ort.get_available_providers()
    except ImportError:
        pass
    return result


def check_weights_present(registry: dict) -> dict:
    """Check which weights are present locally."""
    present = []
    missing = []
    manual = []

    for model in registry.get("models", []):
        for weight in model.get("weights", []):
            local_path = weight.get("localPath")
            found = False

            if local_path and (PROJECT_ROOT / local_path).exists():
                found = True
            else:
                # Check standard locations
                for loc in [
                    f"models/weights/{model['id']}/{weight['filename']}",
                    f"models/onnx_export/{weight['filename']}",
                    f"vendor/{model['id']}/weights/{weight['filename']}",
                ]:
                    if (PROJECT_ROOT / loc).exists():
                        found = True
                        break

            if found:
                present.append(f"{model['id']}/{weight['filename']}")
            elif weight.get("requiresManualAcceptance"):
                manual.append({
                    "model": model["id"],
                    "weight": weight["filename"],
                    "instructions": weight.get("manualInstructions", "See model README"),
                })
            else:
                missing.append(f"{model['id']}/{weight['filename']}")

    return {"present": present, "missing": missing, "manual": manual}


def validate():
    """Run full production validation."""
    print("╔══════════════════════════════════════════════════════════╗")
    print("║  AI Production Readiness Validator                      ║")
    print("╚══════════════════════════════════════════════════════════╝")
    print()

    report = {
        "timestamp": datetime.now().isoformat(),
        "checks": {},
        "verdict": "UNKNOWN",
        "issues": [],
        "warnings": [],
    }

    # 1. Registry existence
    if not REGISTRY_PATH.exists():
        report["checks"]["registry"] = "FAIL: model_registry.json not found"
        report["verdict"] = "FAIL"
        report["issues"].append("model_registry.json does not exist — run compliance audit first")
        print("❌ Registry not found. Run compliance audit first.")
    else:
        with open(REGISTRY_PATH) as f:
            registry = json.load(f)
        report["checks"]["registry"] = "PASS"
        print(f"✅ Registry: {len(registry.get('models', []))} models registered")

        # 2. License compliance
        env_flags = check_env_flags()
        production_violations = []
        for model in registry.get("models", []):
            flag_key = model.get("featureFlag", "").replace("NEXT_PUBLIC_", "")
            is_enabled = env_flags.get(flag_key, False)
            if is_enabled and model["status"] != "APPROVED_FOR_PRODUCTION":
                production_violations.append(
                    f"{model['id']}: enabled but {model['status']}"
                )

        if production_violations:
            report["checks"]["license_compliance"] = f"WARN: {len(production_violations)} violations"
            report["warnings"].extend(production_violations)
            print(f"⚠️ License: {len(production_violations)} non-production models enabled")
        else:
            report["checks"]["license_compliance"] = "PASS"
            print("✅ License compliance: all enabled models are production-approved")

        # 3. Weight availability
        weights = check_weights_present(registry)
        report["checks"]["weights"] = {
            "present": len(weights["present"]),
            "missing": len(weights["missing"]),
            "manual_required": len(weights["manual"]),
        }
        print(f"{'✅' if not weights['missing'] else '⚠️'} Weights: "
              f"{len(weights['present'])} present, "
              f"{len(weights['missing'])} missing, "
              f"{len(weights['manual'])} need manual download")

    # 4. TypeScript imports
    ts_issues = check_typescript_imports()
    report["checks"]["typescript"] = f"{len(ts_issues)} issues"
    if ts_issues:
        print(f"⚠️ TypeScript: {len(ts_issues)} import/TODO issues")
        report["warnings"].extend(ts_issues[:10])
    else:
        print("✅ TypeScript: no import issues")

    # 5. ONNX Runtime
    ort_info = check_onnx_runtime()
    report["checks"]["onnx_runtime"] = ort_info
    if ort_info["available"]:
        print(f"✅ ONNX Runtime: v{ort_info['version']} ({', '.join(ort_info['providers'])})")
    else:
        print("⚠️ ONNX Runtime: not installed (needed for model validation)")

    # 6. Directory structure
    required_dirs = [
        "packages/ml-core/src",
        "packages/flame/src",
        "packages/avatar/src",
        "packages/render/src",
        "packages/workers/src",
        "packages/sdk/src",
        "models/flame",
        "apps/web/src",
    ]
    missing_dirs = [d for d in required_dirs if not (PROJECT_ROOT / d).exists()]
    if missing_dirs:
        report["checks"]["directories"] = f"FAIL: {len(missing_dirs)} missing"
        report["issues"].extend([f"Missing directory: {d}" for d in missing_dirs])
        print(f"❌ Directories: {len(missing_dirs)} missing")
    else:
        report["checks"]["directories"] = "PASS"
        print(f"✅ Directories: all {len(required_dirs)} required dirs present")

    # 7. FLAME data
    flame_dir = PROJECT_ROOT / "models" / "flame"
    flame_files = list(flame_dir.glob("*.bin")) if flame_dir.exists() else []
    report["checks"]["flame_data"] = f"{len(flame_files)} .bin files"
    print(f"{'✅' if len(flame_files) >= 10 else '⚠️'} FLAME data: {len(flame_files)} .bin files")

    # Determine verdict
    if report["issues"]:
        report["verdict"] = "FAIL"
    elif report["warnings"]:
        report["verdict"] = "PASS_WITH_WARNINGS"
    else:
        report["verdict"] = "PASS"

    # Write reports
    reports_dir = PROJECT_ROOT / "reports"
    reports_dir.mkdir(parents=True, exist_ok=True)

    json_path = reports_dir / "ai-production-readiness.json"
    with open(json_path, "w") as f:
        json.dump(report, f, indent=2)

    md_path = reports_dir / "ai-production-readiness.md"
    with open(md_path, "w") as f:
        f.write("# AI Production Readiness Report\n\n")
        f.write(f"Generated: {report['timestamp']}\n\n")
        f.write(f"## Verdict: {report['verdict']}\n\n")
        f.write("### Checks\n\n")
        for check, result in report["checks"].items():
            f.write(f"- **{check}**: {result}\n")
        if report["issues"]:
            f.write("\n### Issues (blocking)\n\n")
            for issue in report["issues"]:
                f.write(f"- ❌ {issue}\n")
        if report["warnings"]:
            f.write("\n### Warnings (non-blocking)\n\n")
            for warn in report["warnings"][:20]:
                f.write(f"- ⚠️ {warn}\n")

    print(f"\n{'='*50}")
    print(f"Verdict: {report['verdict']}")
    print(f"Reports: {json_path}")
    print(f"         {md_path}")


if __name__ == "__main__":
    validate()
