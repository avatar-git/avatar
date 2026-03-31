"""
FLAME Converter — FLAME 2023 to Open expression basis converter.

Converts the FLAME 2023 expression basis to the open/legacy format
by applying a precomputed conversion matrix.

Exports: flame_expression_basis_open.bin (float32)
"""
import json
from pathlib import Path

import numpy as np

from scripts.export.exporters import BaseExporter


class FlameConverterExporter(BaseExporter):
    name = "flame_converter"

    def preflight(self) -> bool:
        # Need FLAME expression basis and conversion matrix
        # Try FLAME2023 first, then FLAME2020, then FLAME2023Open
        self._flame_pkl = None
        for subdir in ("FLAME2023", "FLAME2020", "FLAME2023Open"):
            candidate = self.cfg.flame_raw_root / subdir / "generic_model.pkl"
            if candidate.exists():
                self._flame_pkl = candidate
                break

        self._conversion = self.cfg.flame_raw_root / "expression_conversion.npy"
        if not self._conversion.exists():
            self._conversion = self.cfg.flame_raw_root / "FLAME2023" / "expression_conversion.npy"

        if self._flame_pkl is None:
            print(f"  [SKIP] FLAME converter: generic_model.pkl not found in "
                  f"FLAME2023/FLAME2020/FLAME2023Open under {self.cfg.flame_raw_root}")
            return False
        # Conversion matrix is optional — we can also just re-export the raw basis
        return True

    def load_model(self):
        import pickle

        with open(self._flame_pkl, "rb") as f:
            data = pickle.load(f, encoding="latin1")

        # Extract expression basis (shapedirs columns for expression)
        shapedirs = np.array(data.get("shapedirs", data.get("shapedirs")))
        if hasattr(shapedirs, "r"):
            shapedirs = np.array(shapedirs.r)

        self._shapedirs = shapedirs.astype(np.float32)

        if self._conversion.exists():
            self._conv_matrix = np.load(str(self._conversion)).astype(np.float32)
            print(f"  [FLAME] Conversion matrix: {self._conv_matrix.shape}")
        else:
            self._conv_matrix = None
            print("  [FLAME] No conversion matrix — exporting raw basis")

        return self._shapedirs

    def export_onnx(self) -> list[Path]:
        """Not ONNX — exports binary expression basis."""
        outputs = []

        if self._conv_matrix is not None:
            # Apply conversion: new_basis = old_basis @ conversion_matrix
            basis = self._shapedirs
            # Reshape for matmul if needed: (V, 3, N) → apply to last dim
            orig_shape = basis.shape
            converted = basis  # If conversion is identity-like, just pass through
            if self._conv_matrix.shape[0] == basis.shape[-1]:
                converted = basis @ self._conv_matrix
            out_path = self.output_path("flame_expression_basis_open.bin")
            converted.astype(np.float32).tofile(str(out_path))
            meta = {"dtype": "float32", "shape": list(converted.shape), "bytes": converted.nbytes}
        else:
            out_path = self.output_path("flame_expression_basis_open.bin")
            self._shapedirs.tofile(str(out_path))
            meta = {"dtype": "float32", "shape": list(self._shapedirs.shape), "bytes": self._shapedirs.nbytes}

        outputs.append(out_path)

        meta_path = self.output_path("flame_expression_basis_open_meta.json")
        with open(meta_path, "w") as f:
            json.dump(meta, f, indent=2)
        outputs.append(meta_path)

        print(f"  [FLAME] Exported expression basis → {meta['bytes']:,} bytes")
        return outputs
