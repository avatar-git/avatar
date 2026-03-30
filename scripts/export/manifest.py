"""
Artifact Manifest - SHA256 + lineage + validation for every exported artifact.
"""
import json
from pathlib import Path
from datetime import datetime
from dataclasses import dataclass, field

from .utils.hashes import sha256_file
from .utils.env import capture_environment
from .registry import REGISTRY, CAPTURE_MODE_REQUIREMENTS, PRECACHE_PHASES


@dataclass
class ManifestEntry:
    name: str
    filename: str
    sha256: str
    size_bytes: int
    exporter: str
    source_checkpoint: str
    source_sha256: str = ''
    correlation_id: str = ''  # Traces this artifact to the originating export run/request
    capture_mode: str = ''    # quick | standard | ultra — if applicable
    tier: str = 'server'
    opset: int = 17
    input_shape: list = field(default_factory=list)
    output_shape: list = field(default_factory=list)
    license: str = 'unknown'
    validation: dict = field(default_factory=dict)
    status: str = 'exported'
    param_layout: dict = field(default_factory=dict)
    # e.g., {"shape": [0,100], "tex": [100,150], "expr": [150,200], "pose": [200,206], "cam": [206,209], "light": [209,236]}
    benchmark: dict = field(default_factory=dict)
    quantization_variants: list = field(default_factory=list)
    max_batch: int = 1
    streaming_compatible: bool = False
    precache_phase: int = 0


class ManifestBuilder:
    def __init__(self, profile: str, output_root: Path, run_id: str = ''):
        self.run_id = run_id or (datetime.now().strftime('%Y-%m-%dT%H-%M-%S') + f'_{profile}')
        self.profile = profile
        self.output_root = output_root
        self.entries: list = []
        self.environment = capture_environment()

    def add(self, entry: ManifestEntry):
        self.entries.append(entry)

    def add_from_export_result(self, result, registry_entry: dict, source_path: str = ''):
        # Extract enriched metadata from result if available
        extra = result.manifest_entry if hasattr(result, 'manifest_entry') and isinstance(result.manifest_entry, dict) else {}
        param_layout = extra.get('param_layout', {})
        benchmark = extra.get('benchmark', {})
        quant_variants = extra.get('quantization_variants', [])
        batch_info = extra.get('batch_info', {})

        for path in result.artifact_paths:
            p = Path(path)
            if p.exists():
                # Determine max_batch from batch validation
                file_batch = batch_info.get(p.name, {})
                max_batch = file_batch.get('max_tested_batch', registry_entry.get('max_batch', 1))

                self.entries.append(ManifestEntry(
                    name=p.stem,
                    filename=p.name,
                    sha256=sha256_file(p),
                    size_bytes=p.stat().st_size,
                    exporter=result.name,
                    source_checkpoint=source_path,
                    tier=registry_entry.get('tier', 'server'),
                    license=registry_entry.get('license', 'unknown'),
                    validation=(
                        result.semantic_results
                        if hasattr(result, 'semantic_results')
                        else {}
                    ),
                    status='exported',
                    param_layout=param_layout,
                    benchmark=benchmark.get(p.name, {}),
                    quantization_variants=quant_variants if p.stem == result.name else [],
                    max_batch=max_batch,
                    streaming_compatible=registry_entry.get('streaming_compatible', False),
                    precache_phase=registry_entry.get('precache_phase', 0),
                ))

    def check_dependency_graph(self) -> dict:
        """Check that exported artifacts have their dependencies also exported.

        For each exported artifact, verifies that models listed in its
        'depends_on' registry field were also exported. Reports orphans
        (models missing their dependencies).
        """
        exported_names = set()
        for entry in self.entries:
            exported_names.add(entry.exporter)
            exported_names.add(entry.name)

        missing_deps = []
        satisfied = []
        orphans = []

        for entry in self.entries:
            exporter_name = entry.exporter
            reg = REGISTRY.get(exporter_name, {})
            depends_on = reg.get('depends_on', [])
            produces_for = reg.get('produces_for', [])

            for dep in depends_on:
                if dep not in exported_names:
                    missing_deps.append({
                        'model': exporter_name,
                        'missing_dependency': dep,
                    })
                else:
                    satisfied.append({
                        'model': exporter_name,
                        'dependency': dep,
                    })

        # Find orphans: models whose depends_on lists contain items not in this export
        orphan_set = set()
        for m in missing_deps:
            orphan_set.add(m['model'])
        orphans = list(orphan_set)

        result = {
            'total_exported': len(exported_names),
            'satisfied_dependencies': len(satisfied),
            'missing_dependencies': missing_deps,
            'orphans': orphans,
            'status': 'clean' if not missing_deps else 'has_orphans',
        }

        if missing_deps:
            print(f"  [DEPS] WARNING: {len(missing_deps)} missing dependency link(s):")
            for m in missing_deps:
                print(f"    - {m['model']} depends on {m['missing_dependency']} (not exported)")
        else:
            print(f"  [DEPS] All dependency links satisfied ({len(satisfied)} checked)")

        return result

    def build(self) -> dict:
        dep_check = self.check_dependency_graph()

        # Build precache strategy: phase -> list of filenames in this export
        exported_names = {e.exporter for e in self.entries}
        precache_strategy = {}
        for phase, models in PRECACHE_PHASES.items():
            phase_files = []
            for entry in self.entries:
                if entry.exporter in models or entry.name in models:
                    phase_files.append(entry.filename)
            if phase_files:
                precache_strategy[phase] = phase_files

        # Build capture mode coverage: which modes this export supports
        # NOTE: In dry/preview builds with no entries, all modes show as missing.
        # This is correct — coverage reflects actually exported artifacts only.
        capture_mode_coverage = {}
        is_dry = len(self.entries) == 0
        for mode, required in CAPTURE_MODE_REQUIREMENTS.items():
            present = [m for m in required if m in exported_names]
            missing = [m for m in required if m not in exported_names]
            capture_mode_coverage[mode] = {
                'ready': len(missing) == 0,
                'present': present,
                'missing': missing,
                **(({'note': 'dry build — no artifacts exported yet'}) if is_dry else {}),
            }

        # SDK/server upload contract: what mobile clients must send
        upload_contract = {
            'embeddings_only': {
                'description': 'Mobile SDKs send on-device inference results instead of raw images',
                'per_frame_fields': {
                    'arcface_embedding': {'type': 'float32', 'shape': [512], 'bytes': 2048},
                    'flame_params': {'type': 'float32', 'shape': [236], 'bytes': 944},
                    'head_pose': {'type': 'float32', 'shape': [6], 'bytes': 24},
                },
                'required_crops': {
                    'description': 'Best 3-5 frontal face crops required for texture projection',
                    'format': 'jpeg',
                    'size': '112x112',
                    'max_count': 5,
                    'approx_bytes_each': 15000,
                },
                'security': {
                    'hmac_required': True,
                    'hmac_algorithm': 'SHA256',
                    'hmac_key_source': 'session_secret',
                    'description': 'Embeddings must be HMAC-signed to prevent spoofing',
                },
            },
            'raw_images': {
                'description': 'Web/server clients send preprocessed images',
                'max_size_px': 1024,
                'format': 'webp',
                'quality': 0.85,
                'approx_bytes_each': 150000,
            },
        }

        # Manifest version for SDK compatibility checks
        manifest_version = {
            'major': 4,
            'minor': 1,
            'format': 'avatar-studio-manifest',
            'min_sdk_version': '0.1.0',
            'breaking_changes': [],
        }

        return {
            'manifest_version': manifest_version,
            'run_id': self.run_id,
            'profile': self.profile,
            'generated_at': datetime.now().isoformat(),
            'environment': self.environment,
            'artifact_count': len(self.entries),
            'total_size_mb': round(
                sum(e.size_bytes for e in self.entries) / 1024 / 1024, 1
            ),
            'artifacts': [vars(e) for e in self.entries],
            'dependency_check': dep_check,
            'precache_strategy': precache_strategy,
            'capture_mode_coverage': capture_mode_coverage,
            'upload_contract': upload_contract,
        }

    def save(self, path: Path = None):
        manifest = self.build()
        out = path or self.output_root / 'manifest.json'
        out.parent.mkdir(parents=True, exist_ok=True)
        with open(out, 'w') as f:
            json.dump(manifest, f, indent=2, default=str)
        print(
            f"Manifest saved: {out} "
            f"({len(self.entries)} artifacts, {manifest['total_size_mb']} MB)"
        )
        return manifest
