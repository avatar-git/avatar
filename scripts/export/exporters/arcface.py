"""
ArcFace Exporter — Simple copy (already ONNX).

Source: weights/insightface/w600k_r50.onnx
"""
import shutil
from pathlib import Path

import onnx

from scripts.export.exporters import BaseExporter


class ArcfaceExporter(BaseExporter):
    name = "arcface"
    variant = "r50"  # default; "det" for det_10g face detection model

    def preflight(self) -> bool:
        self._src = self.cfg.weights_root / "insightface" / "w600k_r50.onnx"
        self._det_src = self.cfg.weights_root / "insightface" / "det_10g.onnx"

        if self.variant == "det":
            return self._weight_check(self._det_src, "InsightFace det_10g ONNX")
        return self._weight_check(self._src, "ArcFace ONNX")

    def load_model(self):
        # No model to build — already ONNX
        return None

    def export_onnx(self) -> list[Path]:
        outputs = []

        if self.variant == "det":
            # Export only det_10g
            det_out = self.output_path("det_10g.onnx")
            shutil.copy2(self._det_src, det_out)
            model = onnx.load(str(det_out))
            onnx.checker.check_model(model)
            print(f"  [insightface_det] Copied & validated {det_out.name}")
            outputs.append(det_out)
        else:
            # Export arcface w600k_r50
            out_path = self.output_path("arcface_r50.onnx")
            shutil.copy2(self._src, out_path)
            model = onnx.load(str(out_path))
            onnx.checker.check_model(model)
            print(f"  [arcface] Copied & validated {out_path.name}")
            outputs.append(out_path)

            # Also copy det_10g if available (common dependency)
            if self._det_src.exists():
                det_out = self.output_path("det_10g.onnx")
                shutil.copy2(self._det_src, det_out)
                det_model = onnx.load(str(det_out))
                onnx.checker.check_model(det_model)
                print(f"  [arcface] Also copied & validated {det_out.name}")
                outputs.append(det_out)

        return outputs
