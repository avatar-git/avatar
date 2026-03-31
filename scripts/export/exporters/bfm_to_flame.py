"""
BFM→FLAME Conversion Matrix Exporter.

Exports the precomputed BFM-to-FLAME expression/shape basis conversion matrix
as a binary array for runtime use.

Exports: bfm_to_flame.bin (float32)
"""
import json
from pathlib import Path

import numpy as np

from scripts.export.exporters import BaseExporter


class BfmToFlameExporter(BaseExporter):
    name = "bfm_to_flame"

    def preflight(self) -> bool:
        # Search multiple known locations for the BFM→FLAME mapping
        candidates = [
            self.cfg.vendor_root / "BFM_to_FLAME" / "data" / "BFM_to_FLAME_corr.npz",
            self.cfg.vendor_root / "BFM_to_FLAME" / "data" / "bfm_to_flame.npz",
            self.cfg.flame_raw_root / "bfm_to_flame.npz",
            self.cfg.flame_raw_root / "bfm_to_flame.npy",
            self.cfg.weights_root / "bfm" / "bfm_to_flame.npy",
        ]
        self._matrix_path = None
        for p in candidates:
            if p.exists():
                self._matrix_path = p
                break
        if self._matrix_path is None:
            print(f"  [SKIP] BFM→FLAME matrix not found. Searched:")
            for p in candidates:
                print(f"         {p}")
            return False
        return True

    def load_model(self):
        if self._matrix_path.suffix == ".npz":
            data = np.load(str(self._matrix_path), allow_pickle=True)
            # Take the first array
            key = list(data.keys())[0]
            self._matrix = data[key].astype(np.float32)
        else:
            self._matrix = np.load(str(self._matrix_path)).astype(np.float32)
        print(f"  [BFM→FLAME] Matrix shape: {self._matrix.shape}")
        return self._matrix

    def export_onnx(self) -> list[Path]:
        """Not ONNX — exports binary conversion matrix."""
        out_path = self.output_path("bfm_to_flame.bin")
        self._matrix.tofile(str(out_path))

        # Also write metadata
        meta_path = self.output_path("bfm_to_flame_meta.json")
        with open(meta_path, "w") as f:
            json.dump({
                "dtype": "float32",
                "shape": list(self._matrix.shape),
                "bytes": self._matrix.nbytes,
            }, f, indent=2)

        print(f"  [BFM→FLAME] Exported {self._matrix.shape} → {self._matrix.nbytes:,} bytes")
        return [out_path, meta_path]
