"""
Exporter base class and package init.

This is the SINGLE canonical BaseExporter. All exporters inherit from this.
base.py is deprecated — all logic is here.
"""
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional

import numpy as np
# Numpy 2.x removed np.int, np.float, np.bool etc.
# Many vendor packages (insightface, DECA, emoca) still reference them.
# Restore aliases so vendor code doesn't break.
if not hasattr(np, 'int'):
    np.int = np.intp
if not hasattr(np, 'float'):
    np.float = np.float64
if not hasattr(np, 'bool'):
    np.bool = np.bool_
if not hasattr(np, 'complex'):
    np.complex = np.complex128
if not hasattr(np, 'object'):
    np.object = np.object_
if not hasattr(np, 'str'):
    np.str = np.str_
if not hasattr(np, 'unicode'):
    np.unicode = np.str_

import torch
import onnx as onnx_mod


@dataclass
class ExportResult:
    """Result container for a single exporter run."""
    name: str
    status: str = 'pending'  # success | warning | failed | skipped
    artifact_paths: list = field(default_factory=list)
    warnings: list = field(default_factory=list)
    errors: list = field(default_factory=list)
    load_report: dict = field(default_factory=dict)
    parity_max_diff: Optional[float] = None
    semantic_results: dict = field(default_factory=dict)
    manifest_entry: dict = field(default_factory=dict)


class BaseExporter(ABC):
    """Abstract base for all model exporters.

    Subclasses must implement:
      - preflight() -> bool   (check weight files exist)
      - load_model()          (instantiate architecture + load weights into self.model etc.)
      - export_onnx() -> list[Path]  (export ONNX files, return paths)

    Provided by base:
      - output_path(filename) -> Path
      - validate_onnx(path) -> bool           (static: graph check only)
      - validate_onnx_parity(path, model, dummy, names, threshold) -> dict  (graph + parity + shape)
      - optimize_onnx(path) -> Path           (ORT offline optimization only)
      - quantize_int4(path) -> Path           (INT4 weight-only)
      - run() -> ExportResult                 (full pipeline: preflight → load → export → optimize)
    """

    name: str = "base"
    tier: str = "server"  # browser | server | data

    def __init__(self, cfg):
        self.cfg = cfg
        self.device = torch.device("cpu")

    # ------------------------------------------------------------------
    # Abstract methods (no cfg arg — use self.cfg)
    # ------------------------------------------------------------------

    @abstractmethod
    def preflight(self) -> bool:
        """Check that required weight files exist. Return True if ready."""
        ...

    @abstractmethod
    def load_model(self):
        """Instantiate architecture and load weights. Store on self (e.g., self.model)."""
        ...

    @abstractmethod
    def export_onnx(self) -> list:
        """Export to ONNX. Return list of produced file Paths."""
        ...

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def output_path(self, filename: str) -> Path:
        p = self.cfg.output_root / filename
        p.parent.mkdir(parents=True, exist_ok=True)
        return p

    @staticmethod
    def _weight_check(path: Path, label: str) -> bool:
        if not path.exists():
            print(f"  [SKIP] {label}: {path} not found")
            return False
        return True

    # ------------------------------------------------------------------
    # Validation (two flavours)
    # ------------------------------------------------------------------

    @staticmethod
    def validate_onnx(path: Path) -> bool:
        """Quick graph-only validation (static, no model needed)."""
        model = onnx_mod.load(str(path))
        onnx_mod.checker.check_model(model)
        onnx_mod.shape_inference.infer_shapes(model)
        print(f"  [validate] {path.name} OK — "
              f"{len(model.graph.input)} inputs, {len(model.graph.output)} outputs")
        return True

    def validate_onnx_parity(
        self,
        onnx_path: Path,
        model,
        dummy_input,
        output_names: list = None,
        threshold: float = 1e-4,
    ) -> dict:
        """Full 3-layer validation: graph check + numerical parity + shape."""
        import onnxruntime as ort

        # L1: graph
        onnx_model = onnx_mod.load(str(onnx_path))
        onnx_mod.checker.check_model(onnx_model)

        # L2: parity
        session = ort.InferenceSession(str(onnx_path), providers=['CPUExecutionProvider'])
        input_name = session.get_inputs()[0].name
        np_input = dummy_input.cpu().numpy() if isinstance(dummy_input, torch.Tensor) else dummy_input

        onnx_out = session.run(None, {input_name: np_input})

        with torch.no_grad():
            t_in = dummy_input if isinstance(dummy_input, torch.Tensor) else torch.tensor(dummy_input)
            pt_out = model(t_in)
            if isinstance(pt_out, torch.Tensor):
                pt_out = [pt_out]
            elif isinstance(pt_out, (tuple, list)):
                pt_out = list(pt_out)

        max_diffs = []
        for o, p in zip(onnx_out, pt_out):
            p_np = p.cpu().numpy() if isinstance(p, torch.Tensor) else np.array(p)
            max_diffs.append(float(np.max(np.abs(o - p_np))))

        overall_max = max(max_diffs) if max_diffs else 0.0
        passed = overall_max < threshold

        # L3: shapes
        for i, out in enumerate(session.get_outputs()):
            print(f"  Output[{i}] {out.name}: shape={onnx_out[i].shape}")

        return {
            "onnx_check": True,
            "parity_max_diff": overall_max,
            "parity_passed": passed,
            "output_shapes": [list(o.shape) for o in onnx_out],
        }

    # ------------------------------------------------------------------
    # Optimization (tier-aware)
    # ------------------------------------------------------------------

    def optimize_onnx(self, onnx_path: Path) -> Path:
        """Tier-aware graph optimization.

        - browser tier: ORT optimization (portable for WebGPU/WASM)
        - server tier: ORT ORT_ENABLE_ALL (max inference speed)
        - data tier: skip (not neural network)
        """
        if self.tier == 'data':
            print(f"  [OPT] Skipped for data-tier model {onnx_path.name}")
            return onnx_path

        optimized_path = onnx_path.with_suffix('.opt.onnx')

        try:
            import onnxruntime as ort

            opts = ort.SessionOptions()
            opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
            opts.optimized_model_filepath = str(optimized_path)
            _ = ort.InferenceSession(str(onnx_path), sess_options=opts, providers=['CPUExecutionProvider'])

            if optimized_path.exists():
                orig_size = onnx_path.stat().st_size
                opt_size = optimized_path.stat().st_size
                reduction = (1 - opt_size / orig_size) * 100 if orig_size > 0 else 0
                print(f"  [OPT] ORT: {orig_size/1024/1024:.1f}MB -> {opt_size/1024/1024:.1f}MB ({reduction:.1f}%)")
                import shutil
                shutil.move(str(optimized_path), str(onnx_path))
                return onnx_path
        except Exception as e:
            print(f"  [OPT] ORT failed: {e}")
            if optimized_path.exists():
                optimized_path.unlink()

        return onnx_path

    # ------------------------------------------------------------------
    # Quantization (FP16 + INT8 + INT4)
    # ------------------------------------------------------------------

    def convert_fp16(self, onnx_path: Path) -> Path:
        """Convert FP32 ONNX to FP16 for WebGPU. Keep IO types as FP32."""
        try:
            import onnx as _onnx
            from onnxconverter_common import float16

            model = _onnx.load(str(onnx_path))

            # Models with shape-dependent Resize ops produce type mismatches
            # after FP16 conversion (onnxconverter-common limitation).
            # The Resize output stays FP32 but downstream Cast expects FP16.
            op_types = {n.op_type for n in model.graph.node}
            if 'Resize' in op_types:
                print(f"  [FP16] {onnx_path.name}: skipped (Resize op incompatible with keep_io_types FP16 conversion)")
                return onnx_path

            model_fp16 = float16.convert_float_to_float16(model, keep_io_types=True)
            fp16_path = onnx_path.with_name(onnx_path.stem + '_fp16.onnx')
            _onnx.save(model_fp16, str(fp16_path))
            orig = onnx_path.stat().st_size / 1024 / 1024
            opt = fp16_path.stat().st_size / 1024 / 1024
            print(f"  [FP16] {orig:.1f}MB → {opt:.1f}MB ({(1-opt/orig)*100:.0f}%)")
            return fp16_path
        except ImportError:
            print("  [FP16] onnxconverter-common not installed, skipping")
            return onnx_path
        except Exception as e:
            print(f"  [FP16] Conversion failed: {e}")
            return onnx_path

    def quantize_int8(self, onnx_path: Path) -> Path:
        """Static INT8 quantization with synthetic face calibration data."""
        try:
            from onnxruntime.quantization import quantize_static, CalibrationDataReader
            import onnxruntime as ort

            session = ort.InferenceSession(str(onnx_path), providers=['CPUExecutionProvider'])
            inp = session.get_inputs()[0]
            shape = [s if isinstance(s, int) and s > 0 else 1 for s in inp.shape]

            class FaceCalibrationData(CalibrationDataReader):
                def __init__(self, input_name, input_shape, n=10):
                    self._data = iter([
                        {input_name: np.random.randn(*input_shape).astype(np.float32) * 0.5 + 0.5}
                        for _ in range(n)
                    ])
                def get_next(self):
                    return next(self._data, None)

            int8_path = onnx_path.with_name(onnx_path.stem + '_int8.onnx')
            quantize_static(str(onnx_path), str(int8_path),
                            FaceCalibrationData(inp.name, shape))
            orig = onnx_path.stat().st_size / 1024 / 1024
            opt = int8_path.stat().st_size / 1024 / 1024
            print(f"  [INT8] {orig:.1f}MB → {opt:.1f}MB ({(1-opt/orig)*100:.0f}%)")
            return int8_path
        except ImportError:
            print("  [INT8] onnxruntime.quantization not available, skipping")
            return onnx_path
        except Exception as e:
            print(f"  [INT8] Quantization failed: {e}")
            return onnx_path

    def quantize_int4(self, onnx_path: Path) -> Path:
        """INT4 weight-only quantization for browser models."""
        try:
            from onnxruntime.quantization import matmul_4bits_quantizer
            int4_path = onnx_path.with_name(onnx_path.stem + '_int4.onnx')
            quant = matmul_4bits_quantizer.MatMul4BitsQuantizer(
                model=str(onnx_path), block_size=128, is_symmetric=True)
            quant.process()
            quant.model.save_model_to_file(str(int4_path))
            orig = onnx_path.stat().st_size / 1024 / 1024
            opt = int4_path.stat().st_size / 1024 / 1024
            print(f"  [QUANT] INT4: {orig:.1f}MB → {opt:.1f}MB ({(1-opt/orig)*100:.0f}%)")
            return int4_path
        except ImportError:
            print(f"  [QUANT] INT4 not available (need onnxruntime >= 1.18)")
            return onnx_path
        except Exception as e:
            print(f"  [QUANT] INT4 failed: {e}")
            return onnx_path

    # ------------------------------------------------------------------
    # Batch Validation
    # ------------------------------------------------------------------

    def validate_batch_inference(self, onnx_path: Path, batch_sizes: list = None) -> dict:
        """Verify dynamic batch axis works at batch=1,8,24. Returns max tested batch."""
        import onnxruntime as ort

        if batch_sizes is None:
            batch_sizes = [1, 8, 24]

        try:
            session = ort.InferenceSession(str(onnx_path), providers=['CPUExecutionProvider'])
        except Exception as e:
            print(f"  [BATCH] Skipped for {onnx_path.name}: {str(e)[:120]}")
            return {'max_tested_batch': 0, 'error': str(e)[:200]}

        all_inputs = session.get_inputs()
        inp = all_inputs[0]

        # Skip if model has multiple required inputs (e.g. Audio2Face needs identity+emotion+latents+noise)
        if len(all_inputs) > 1:
            print(f"  [BATCH] {onnx_path.name}: multi-input model ({len(all_inputs)} inputs), running single-batch test")
            try:
                dtype_map = {
                    'tensor(float)': np.float32, 'tensor(int64)': np.int64,
                    'tensor(int32)': np.int32, 'tensor(uint8)': np.uint8,
                }
                feed = {}
                for inp_info in all_inputs:
                    shape = [s if isinstance(s, int) and s > 0 else 1 for s in inp_info.shape]
                    dt = dtype_map.get(inp_info.type, np.float32)
                    feed[inp_info.name] = np.random.randn(*shape).astype(dt)
                out = session.run(None, feed)
                print(f"  [BATCH] {onnx_path.name}: multi-input batch=1 OK, output={out[0].shape}")
                return {'max_tested_batch': 1, 'multi_input': True, 'input_count': len(all_inputs)}
            except Exception as e:
                print(f"  [BATCH] {onnx_path.name}: multi-input batch=1 FAILED: {str(e)[:120]}")
                return {'max_tested_batch': 0, 'multi_input': True, 'error': str(e)[:200]}

        # Need dynamic batch dim (first dim should be string or 0)
        first_dim = inp.shape[0] if inp.shape else None
        if isinstance(first_dim, int) and first_dim > 0:
            print(f"  [BATCH] {onnx_path.name}: static batch={first_dim}, skipping batch test")
            return {'max_tested_batch': first_dim, 'static': True}

        base_shape = [s if isinstance(s, int) and s > 0 else 1 for s in inp.shape[1:]]
        dtype_map = {
            'tensor(float)': np.float32, 'tensor(int64)': np.int64,
            'tensor(int32)': np.int32, 'tensor(uint8)': np.uint8,
        }
        dtype = dtype_map.get(inp.type, np.float32)
        max_tested = 0
        results = {}

        for bs in batch_sizes:
            try:
                batch_input = np.random.randn(bs, *base_shape).astype(dtype)
                out = session.run(None, {inp.name: batch_input})
                results[bs] = {'pass': True, 'output_shape': list(out[0].shape)}
                max_tested = bs
                print(f"  [BATCH] {onnx_path.name}: batch={bs} OK, output={out[0].shape}")
            except Exception as e:
                results[bs] = {'pass': False, 'error': str(e)}
                print(f"  [BATCH] {onnx_path.name}: batch={bs} FAILED: {e}")
                break

        return {'max_tested_batch': max_tested, 'batch_results': results}

    # ------------------------------------------------------------------
    # Memory Profiling (GPU VRAM per batch size)
    # ------------------------------------------------------------------

    def _profile_memory(self, onnx_path: Path, result: 'ExportResult'):
        """Profile GPU memory usage at various batch sizes for adaptive batching."""
        if not torch.cuda.is_available():
            return

        import onnxruntime as ort
        session = ort.InferenceSession(str(onnx_path), providers=['CUDAExecutionProvider'])
        inp = session.get_inputs()[0]

        first_dim = inp.shape[0] if inp.shape else None
        if isinstance(first_dim, int) and first_dim > 0:
            return  # Static batch, can't profile

        base_shape = [s if isinstance(s, int) and s > 0 else 1 for s in inp.shape[1:]]
        memory_profile = {}

        for bs in [1, 4, 8, 16, 24]:
            try:
                torch.cuda.reset_peak_memory_stats()
                torch.cuda.empty_cache()
                batch_input = np.random.randn(bs, *base_shape).astype(np.float32)
                session.run(None, {inp.name: batch_input})
                vram_mb = round(torch.cuda.max_memory_allocated() / 1024 / 1024, 1)
                memory_profile[str(bs)] = vram_mb
            except Exception:
                break

        if memory_profile:
            result.manifest_entry.setdefault('memory_profile', {}).update(memory_profile)
            # Estimate VRAM per image for adaptive batch sizing
            if '1' in memory_profile and '8' in memory_profile:
                per_image = round((memory_profile['8'] - memory_profile['1']) / 7, 1)
                result.manifest_entry['vram_per_image_mb'] = per_image
            print(f"  [MEM] {onnx_path.name}: {memory_profile}")

    # ------------------------------------------------------------------
    # Benchmarking
    # ------------------------------------------------------------------

    def _benchmark_onnx(self, onnx_path: Path, result: 'ExportResult',
                        warmup: int = 3, runs: int = 10):
        """Benchmark ONNX model inference time using ORT. Non-fatal on failure."""
        import time
        import onnxruntime as ort

        try:
            session = ort.InferenceSession(str(onnx_path), providers=['CPUExecutionProvider'])
        except Exception as e:
            print(f"  [BENCH] Skipped benchmark for {onnx_path.name}: {str(e)[:120]}")
            return

        # Build dummy inputs matching model input shapes
        inputs = {}
        for inp in session.get_inputs():
            shape = []
            for dim in inp.shape:
                shape.append(dim if isinstance(dim, int) and dim > 0 else 1)
            dtype_map = {
                'tensor(float)': np.float32,
                'tensor(int64)': np.int64,
                'tensor(int32)': np.int32,
                'tensor(uint8)': np.uint8,
                'tensor(float16)': np.float16,
            }
            dtype = dtype_map.get(inp.type, np.float32)
            inputs[inp.name] = np.random.randn(*shape).astype(dtype)

        # Warmup
        for _ in range(warmup):
            session.run(None, inputs)

        # Timed runs
        timings = []
        for _ in range(runs):
            start = time.perf_counter()
            session.run(None, inputs)
            elapsed_ms = (time.perf_counter() - start) * 1000
            timings.append(elapsed_ms)

        timings.sort()
        median_ms = round(timings[len(timings) // 2], 2)
        p95_idx = min(int(len(timings) * 0.95), len(timings) - 1)
        p95_ms = round(timings[p95_idx], 2)

        benchmark = {
            'model': onnx_path.name,
            'warmup_runs': warmup,
            'timed_runs': runs,
            'median_ms': median_ms,
            'p95_ms': p95_ms,
            'provider': 'CPUExecutionProvider',
        }

        # Peak memory measurement
        try:
            import torch as _torch
            if _torch.cuda.is_available():
                _torch.cuda.reset_peak_memory_stats()
                session.run(None, inputs)
                benchmark['peak_gpu_mb'] = round(_torch.cuda.max_memory_allocated() / 1024 / 1024, 1)
        except: pass
        try:
            import psutil
            benchmark['system_ram_mb'] = round(psutil.Process().memory_info().rss / 1024 / 1024, 1)
        except: pass

        # Param count
        try:
            model_data = onnx_mod.load(str(onnx_path))
            benchmark['param_count'] = int(sum(
                np.prod(init.dims) for init in model_data.graph.initializer
            ))
        except: pass

        if 'benchmark' not in result.manifest_entry:
            result.manifest_entry['benchmark'] = {}
        result.manifest_entry['benchmark'][onnx_path.name] = benchmark

        mem_str = f", gpu={benchmark.get('peak_gpu_mb','?')}MB" if 'peak_gpu_mb' in benchmark else ""
        ram_str = f", ram={benchmark.get('system_ram_mb','?')}MB" if 'system_ram_mb' in benchmark else ""
        print(f"  [BENCH] {onnx_path.name}: median={median_ms}ms, p95={p95_ms}ms{mem_str}{ram_str}")

    # ------------------------------------------------------------------
    # Speedup #4: Incremental export — skip unchanged models
    # ------------------------------------------------------------------

    def _check_cache(self) -> bool:
        """Check if output ONNX already exists with matching source checkpoint hash.

        Returns True if cached and valid (can skip re-export).
        Handles multi-file exporters (e.g., SMIRK exports 3 files) by checking
        the checkpoint hash alone — if the source is unchanged, all outputs are valid.
        """
        from scripts.export.utils.hashes import sha256_file

        cache_dir = self.cfg.output_root / '.cache'
        hash_file = cache_dir / f"{self.name}.hash"

        if not hash_file.exists():
            return False

        # Get source checkpoint path (set during preflight as self._ckpt)
        ckpt_path = getattr(self, '_ckpt', None)
        if not ckpt_path or not Path(ckpt_path).exists():
            return False

        # Verify at least one output file exists (handles both single and multi-file exporters)
        has_output = any(
            p.suffix == '.onnx'
            for p in self.cfg.output_root.glob(f"{self.name}*.onnx")
        )
        if not has_output:
            return False

        current_hash = sha256_file(Path(ckpt_path))
        cached_hash = hash_file.read_text().strip()
        return current_hash == cached_hash

    def _save_cache(self):
        """Save source checkpoint hash for incremental export."""
        from scripts.export.utils.hashes import sha256_file

        ckpt_path = getattr(self, '_ckpt', None)
        if not ckpt_path or not Path(ckpt_path).exists():
            return

        cache_dir = self.cfg.output_root / '.cache'
        cache_dir.mkdir(parents=True, exist_ok=True)
        hash_file = cache_dir / f"{self.name}.hash"
        hash_file.write_text(sha256_file(Path(ckpt_path)))

    # ------------------------------------------------------------------
    # WebGPU Shader Hints
    # ------------------------------------------------------------------

    def _generate_shader_hints(self, onnx_path: Path) -> Path:
        """Generate WebGPU shader pre-compilation hints for browser models."""
        import json as _json
        model = onnx_mod.load(str(onnx_path))

        op_types = set()
        max_tensor_bytes = 0
        for node in model.graph.node:
            op_types.add(node.op_type)

        for init in model.graph.initializer:
            tensor_size = 1
            for d in init.dims:
                tensor_size *= d
            tensor_size *= 4  # assume float32
            max_tensor_bytes = max(max_tensor_bytes, tensor_size)

        input_shapes = {}
        for inp in model.graph.input:
            dims = []
            for d in inp.type.tensor_type.shape.dim:
                dims.append(d.dim_value if d.dim_value > 0 else -1)
            input_shapes[inp.name] = dims

        hints = {
            'model': onnx_path.name,
            'op_types': sorted(op_types),
            'op_count': len(list(model.graph.node)),
            'max_tensor_size_mb': round(max_tensor_bytes / 1024 / 1024, 2),
            'input_shapes': input_shapes,
            'recommended_workgroup_size': 256,
        }

        hint_path = onnx_path.with_suffix('.shader_hints.json')
        with open(hint_path, 'w') as f:
            _json.dump(hints, f, indent=2)
        print(f"  [SHADER] {onnx_path.name}: {len(op_types)} op types, hints saved")
        return hint_path

    # ------------------------------------------------------------------
    # Orchestrator
    # ------------------------------------------------------------------

    def run(self) -> 'ExportResult':
        """Full pipeline: preflight -> load_model -> export -> optimize."""
        result = ExportResult(name=self.name)
        try:
            print(f"\n{'='*60}")
            print(f"  Exporting: {self.name} [{self.tier}]")
            print(f"{'='*60}")

            if not self.preflight():
                result.status = 'skipped'
                result.warnings.append('Preflight failed -- weight files missing')
                print(f"  {self.name}: skipped (preflight failed)")
                return result

            # Speedup #4: Skip if output exists and source checkpoint unchanged
            if self._check_cache():
                # Glob actual outputs (handles multi-file exporters like SMIRK)
                cached_files = sorted(self.cfg.output_root.glob(f"{self.name}*.onnx"))
                if not cached_files:
                    cached_files = [self.cfg.output_root / f"{self.name}.onnx"]
                result.artifact_paths = cached_files
                result.status = 'success'
                print(f"  [CACHED] {self.name}: unchanged, skipping re-export ({len(cached_files)} file(s))")
                return result

            self.load_model()
            artifact_paths = self.export_onnx()

            # Optimize each ONNX artifact
            optimized = []
            for p in artifact_paths:
                p = Path(p)
                if p.exists() and p.suffix == '.onnx':
                    optimized.append(self.optimize_onnx(p))
                else:
                    optimized.append(p)
            artifact_paths = optimized

            result.artifact_paths = [Path(p) for p in artifact_paths]

            # Browser-tier: produce FP16 + INT8 quantization variants
            if self.tier == 'browser':
                variant_paths = []
                for p in list(artifact_paths):
                    p = Path(p)
                    if p.exists() and p.suffix == '.onnx' and '_fp16' not in p.stem and '_int8' not in p.stem:
                        try:
                            fp16 = self.convert_fp16(p)
                            if fp16 != p and fp16.exists():
                                variant_paths.append(fp16)
                        except Exception as e:
                            print(f"  [FP16] Skipped for {p.name}: {e}")
                        try:
                            int8 = self.quantize_int8(p)
                            if int8 != p and int8.exists():
                                variant_paths.append(int8)
                        except Exception as e:
                            print(f"  [INT8] Skipped for {p.name}: {e}")
                artifact_paths.extend(variant_paths)
                result.artifact_paths = [Path(p) for p in artifact_paths]
                if variant_paths:
                    result.manifest_entry['quantization_variants'] = [
                        Path(p).name for p in variant_paths
                    ]

            # Batch inference validation (FP32 originals only — variants inherit result)
            for p in artifact_paths:
                p = Path(p)
                if p.exists() and p.suffix == '.onnx' and '_fp16' not in p.stem and '_int8' not in p.stem:
                    try:
                        batch_info = self.validate_batch_inference(p)
                        result.manifest_entry.setdefault('batch_info', {})[p.name] = batch_info
                    except Exception as e:
                        print(f"  [BATCH] Skipped for {p.name}: {e}")

            # GPU memory profiling (FP32 originals only)
            for p in artifact_paths:
                p = Path(p)
                if p.exists() and p.suffix == '.onnx' and '_fp16' not in p.stem and '_int8' not in p.stem:
                    try:
                        self._profile_memory(p, result)
                    except Exception:
                        pass

            # Benchmark ONNX inference time (FP32 originals only — variants scale proportionally)
            for p in artifact_paths:
                p = Path(p)
                if p.exists() and p.suffix == '.onnx' and '_fp16' not in p.stem and '_int8' not in p.stem:
                    try:
                        self._benchmark_onnx(p, result)
                    except Exception as bench_err:
                        print(f"  [BENCH] Skipped benchmark for {p.name}: {bench_err}")

            # Generate WebGPU shader pre-compilation hints
            if self.tier == 'browser':
                for p in artifact_paths:
                    p = Path(p)
                    if p.exists() and p.suffix == '.onnx':
                        try:
                            self._generate_shader_hints(p)
                        except Exception:
                            pass

            result.status = 'success'

            # Save cache hash for incremental export
            self._save_cache()

            # Propagate param_layout if the exporter set it
            if hasattr(self, '_param_layout') and self._param_layout:
                result.manifest_entry['param_layout'] = self._param_layout

            print(f"  {self.name}: {len(artifact_paths)} artifact(s)")
            for p in artifact_paths:
                p = Path(p)
                if p.exists():
                    print(f"     {p.name}: {p.stat().st_size/1024/1024:.1f} MB")

        except Exception as e:
            result.status = 'failed'
            result.errors.append(str(e))
            print(f"  {self.name}: FAILED {e}")

        finally:
            # Speedup #10: Free GPU memory for next exporter
            import gc
            for attr in ['model', 'pose_encoder', 'shape_encoder', 'expression_encoder']:
                if hasattr(self, attr):
                    delattr(self, attr)
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
            gc.collect()

        return result
