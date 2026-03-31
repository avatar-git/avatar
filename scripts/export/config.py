"""
Export Configuration — Typed config with profile support.
"""
from dataclasses import dataclass
from pathlib import Path
import json


@dataclass
class ExportConfig:
    weights_root: Path          # vendor/weights/
    flame_raw_root: Path        # models/flame_raw/
    vendor_root: Path           # vendor/
    output_root: Path           # Per-run: export_runs/{timestamp}/
    temp_root: Path             # Per-run temp, cleaned after
    manifest_path: Path         # output_root/manifest.json
    profile: str = 'full_release'
    validation_mode: str = 'standard'
    publish_mode: str = 'no_upload'
    dry_run: bool = True
    onnx_opset: int = 17
    # Speedup #5: Use torch.onnx.export(dynamo=True) for faster export.
    # Experimental — enable per-model or globally. When True, exporters
    # should pass dynamo=True to torch.onnx.export (requires PyTorch >= 2.6).
    # Not enabled by default because not all models support dynamo tracing yet.
    use_dynamo_export: bool = False

    @classmethod
    def from_project_root(cls, project_root: Path, profile: str = 'full_release') -> 'ExportConfig':
        """Create config from an explicit project root. USE THIS ON COLAB."""
        project_root = Path(project_root)
        if not (project_root / 'vendor' / 'weights').exists():
            raise FileNotFoundError(
                f"vendor/weights/ not found at {project_root}. "
                f"Check that PROJECT_ROOT points to the repo root."
            )
        from datetime import datetime
        run_id = datetime.now().strftime('%Y-%m-%dT%H-%M-%S') + f'_{profile}'
        output = project_root / 'export_runs' / run_id
        output.mkdir(parents=True, exist_ok=True)
        return cls(
            weights_root=project_root / 'vendor' / 'weights',
            flame_raw_root=project_root / 'models' / 'flame_raw',
            vendor_root=project_root / 'vendor',
            output_root=output,
            temp_root=output / 'temp',
            manifest_path=output / 'manifest.json',
            profile=profile,
        )

    @classmethod
    def from_environment(cls, profile: str = 'full_release') -> 'ExportConfig':
        """Auto-detect paths. Tries cwd parents, then common Colab Drive paths."""
        import os

        # Priority 1: AVATAR_PROJECT_ROOT env var
        env_root = os.environ.get('AVATAR_PROJECT_ROOT')
        if env_root and (Path(env_root) / 'vendor' / 'weights').exists():
            return cls.from_project_root(Path(env_root), profile)

        # Priority 2: cwd and parents
        for base in [Path.cwd(), Path.cwd().parent, Path.cwd().parent.parent]:
            if (base / 'vendor' / 'weights').exists():
                return cls.from_project_root(base, profile)

        # Priority 3: Common Colab Drive mount paths
        colab_candidates = [
            Path('/content/drive/MyDrive/Avatar'),
            Path('/content/drive/MyDrive/Avatar/Avatar'),
            Path('/content/Avatar'),
        ]
        for base in colab_candidates:
            if (base / 'vendor' / 'weights').exists():
                return cls.from_project_root(base, profile)

        raise FileNotFoundError(
            "Cannot find vendor/weights/. Set AVATAR_PROJECT_ROOT env var "
            "or pass project root explicitly: ExportConfig.from_project_root(path, profile)"
        )

    @classmethod
    def from_json(cls, path: Path) -> 'ExportConfig':
        with open(path) as f:
            data = json.load(f)
        return cls(**{k: Path(v) if k.endswith('_root') or k.endswith('_path') else v
                      for k, v in data.items()})
