#!/usr/bin/env python3
"""
Gold Standard ONNX Export Orchestrator

Usage:
  python scripts/export/run_export.py --profile full_release --validate standard --publish no_upload
  python scripts/export/run_export.py --profile browser_min --validate quick --dry-run
"""
import argparse
import importlib
import sys
from pathlib import Path

# Add project root to path
sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from scripts.export.config import ExportConfig
from scripts.export.registry import REGISTRY, get_exporters_for_profile
from scripts.export.validation import ValidationEngine
from scripts.export.manifest import ManifestBuilder
from scripts.export.upload import ReleaseUploader
from scripts.export.utils.env import capture_environment


def main():
    parser = argparse.ArgumentParser(description='Gold Standard ONNX Export')
    parser.add_argument(
        '--profile',
        choices=['browser_min', 'server_core', 'full_release'],
        default='full_release',
    )
    parser.add_argument(
        '--validate',
        choices=['quick', 'standard', 'full_semantic', 'release_gate'],
        default='standard',
    )
    parser.add_argument(
        '--publish',
        choices=['no_upload', 'staging', 'promote', 'rollback'],
        default='no_upload',
    )
    parser.add_argument('--dry-run', action='store_true', default=True)
    parser.add_argument('--model', help='Export single model by name')
    args = parser.parse_args()

    print("=" * 70)
    print("  Gold Standard ONNX Export Pipeline")
    print(
        f"  Profile: {args.profile} | "
        f"Validate: {args.validate} | "
        f"Publish: {args.publish}"
    )
    print("=" * 70)

    # 1. Config
    cfg = ExportConfig.from_environment(args.profile)
    cfg.validation_mode = args.validate
    cfg.publish_mode = args.publish
    cfg.dry_run = args.dry_run
    print(f"\nOutput: {cfg.output_root}")
    print(f"Weights: {cfg.weights_root}")

    # 2. Environment
    env = capture_environment()
    print(f"\nPython: {env.get('python', '?')[:20]}")
    print(f"PyTorch: {env.get('torch', '?')} | CUDA: {env.get('cuda_available', '?')}")

    # 3. Select models
    if args.model:
        model_names = [args.model]
    else:
        model_names = get_exporters_for_profile(args.profile)
    print(f"\nModels to export: {len(model_names)}")
    for name in model_names:
        entry = REGISTRY.get(name, {})
        print(f"   [{entry.get('tier', '?'):7s}] {name} ({entry.get('license', '?')})")

    # 4. Export
    manifest_builder = ManifestBuilder(args.profile, cfg.output_root)
    validator = ValidationEngine()
    results = []

    for name in model_names:
        entry = REGISTRY.get(name, {})
        module_path = entry.get('module', '')

        try:
            # Dynamic import of exporter
            mod = importlib.import_module(f'scripts.export.{module_path}')
            exporter_class = None
            for attr_name in dir(mod):
                obj = getattr(mod, attr_name)
                if (
                    isinstance(obj, type)
                    and hasattr(obj, 'export_onnx')
                    and attr_name != 'BaseExporter'
                ):
                    exporter_class = obj
                    break

            if not exporter_class:
                print(f"\nWARNING: No exporter class found in {module_path}")
                continue

            exporter = exporter_class(cfg)
            exporter.name = name
            exporter.tier = entry.get('tier', 'server')
            if hasattr(entry, 'get') and entry.get('variant'):
                exporter.variant = entry['variant']
            result = exporter.run()
            results.append(result)

            # Add to manifest
            if result.status == 'success':
                manifest_builder.add_from_export_result(result, entry)

        except Exception as e:
            print(f"\nERROR {name}: {str(e)[:200]}")

    # 5. Validation report
    validation_results = []
    for r in results:
        if r.status != 'success':
            continue
        for artifact_path in r.artifact_paths:
            p = Path(artifact_path)
            if p.exists() and p.suffix == '.onnx':
                vr = validator.validate(
                    artifact_path=p,
                    exporter_name=r.name,
                    load_report=r.load_report if hasattr(r, 'load_report') else None,
                    parity_diff=r.parity_max_diff if hasattr(r, 'parity_max_diff') else None,
                )
                validation_results.append(vr)
                status = 'PASS' if vr.overall_pass else 'FAIL'
                print(f"  [VALIDATE] {r.name}/{p.name}: {status}")

    if validation_results:
        report = validator.generate_report(validation_results, cfg.output_root)
        print(f"\nValidation: {report.get('passed', 0)}/{report.get('total', 0)} passed")

    # 6. Summary
    succeeded = sum(1 for r in results if r.status == 'success')
    failed = sum(1 for r in results if r.status == 'failed')
    skipped = sum(1 for r in results if r.status == 'skipped')

    print(f"\n{'=' * 70}")
    print("  EXPORT SUMMARY")
    print(
        f"  Succeeded: {succeeded} | "
        f"Failed: {failed} | "
        f"Skipped: {skipped}"
    )
    print(f"{'=' * 70}")

    # 7. Save manifest
    manifest = manifest_builder.save()

    # 8. Publish
    if args.publish != 'no_upload' and succeeded > 0:
        uploader = ReleaseUploader()
        if args.publish == 'rollback':
            uploader.rollback(dry_run=args.dry_run)
        else:
            upload_result = uploader.upload_release(
                manifest, cfg.output_root, dry_run=args.dry_run
            )
            if args.publish == 'promote':
                uploader.promote(manifest['run_id'], dry_run=args.dry_run)

    return 0 if failed == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
