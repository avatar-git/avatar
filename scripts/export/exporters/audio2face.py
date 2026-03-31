"""
Audio2Face Exporter — Simple copy (already ONNX).

Source: weights/a2f/network.onnx
"""
import shutil
from pathlib import Path

import onnx

from scripts.export.exporters import BaseExporter


class Audio2FaceExporter(BaseExporter):
    name = "audio2face"

    def preflight(self) -> bool:
        self._src = self.cfg.weights_root / "a2f" / "network.onnx"
        return self._weight_check(self._src, "Audio2Face ONNX")

    def load_model(self):
        return None

    def export_onnx(self) -> list[Path]:
        out_path = self.output_path("audio2face.onnx")
        shutil.copy2(self._src, out_path)
        model = onnx.load(str(out_path))
        onnx.checker.check_model(model)
        print(f"  [audio2face] Copied & validated {out_path.name}")
        return [out_path]
