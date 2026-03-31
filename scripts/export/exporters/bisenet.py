"""
BiSeNet Face Parsing Exporter.

Uses vendored code from vendor/face-parsing.PyTorch/.
BiSeNet is a bilateral segmentation network for real-time face parsing.

Exports: bisenet_face_parsing.onnx — input (1,3,512,512) → output (1,19,512,512)
"""
import sys
from pathlib import Path

import torch

from scripts.export.exporters import BaseExporter
from scripts.export.utils.model_loading import safe_load_state_dict


class BiSeNetExporter(BaseExporter):
    name = "bisenet"

    def preflight(self) -> bool:
        self._vendor_dir = self.cfg.vendor_root / "face-parsing.PyTorch"
        self._ckpt = self.cfg.weights_root / "bisenet" / "79999_iter.pth"
        if not self._ckpt.exists():
            self._ckpt = self._vendor_dir / "res" / "cp" / "79999_iter.pth"
        return self._weight_check(self._ckpt, "BiSeNet face parsing")

    def load_model(self):
        vendor_src = str(self._vendor_dir)
        if vendor_src not in sys.path:
            sys.path.insert(0, vendor_src)

        try:
            from model import BiSeNet as BiSeNetClass
            self.model = BiSeNetClass(n_classes=19)
        except ImportError:
            # Minimal fallback — BiSeNet architecture stub
            print("  [BiSeNet] vendor import failed, using minimal stub")
            raise RuntimeError(
                "BiSeNet requires vendor/face-parsing.PyTorch to be present. "
                "Cannot export without the real architecture."
            )

        ckpt = torch.load(self._ckpt, map_location="cpu", weights_only=False)
        safe_load_state_dict(self.model, ckpt, "bisenet", min_coverage=0.95)
        self.model.eval()
        return self.model

    def export_onnx(self) -> list[Path]:
        out_path = self.output_path("bisenet_face_parsing.onnx")
        dummy = torch.randn(1, 3, 512, 512)

        # BiSeNet uses shape-dependent F.interpolate with dynamic sizes.
        # PyTorch 2.8 legacy ONNX tracer can't handle shape decomposition (Gather on SymInt).
        # Use dynamo_export (PyTorch 2.x native) which handles dynamic shapes correctly.
        try:
            export_output = torch.onnx.dynamo_export(self.model, dummy)
            export_output.save(str(out_path))
        except Exception as e:
            print(f"  [bisenet] dynamo_export failed ({e}), falling back to legacy tracer")
            # Fallback: legacy tracer with opset 11, no dynamic spatial axes
            torch.onnx.export(
                self.model,
                dummy,
                str(out_path),
                opset_version=11,
                input_names=["image"],
                output_names=["segmentation"],
            )
        self.validate_onnx(out_path)
        return [out_path]
