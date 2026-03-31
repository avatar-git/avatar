"""
3DDFA_V2 MobileNet Exporter.

Uses vendored code from vendor/3DDFA_V2/.
The model is a MobileNetV1-based BFM regressor.

Exports: tddfa_mb1.onnx — input (1,3,120,120) → output (1,62)
"""
import sys
from pathlib import Path

import torch

from scripts.export.exporters import BaseExporter
from scripts.export.utils.model_loading import safe_load_state_dict


class TddfaExporter(BaseExporter):
    name = "tddfa"

    def preflight(self) -> bool:
        self._vendor_dir = self.cfg.vendor_root / "3DDFA_V2"
        self._ckpt = self._vendor_dir / "weights" / "mb1_120x120.pth"
        # Also check weights_root fallback
        if not self._ckpt.exists():
            self._ckpt = self.cfg.weights_root / "3ddfa" / "mb1_120x120.pth"
        return self._weight_check(self._ckpt, "3DDFA_V2 MobileNet")

    def load_model(self):
        vendor_src = str(self._vendor_dir)
        if vendor_src not in sys.path:
            sys.path.insert(0, vendor_src)

        try:
            from models import mobilenet_v1
        except ImportError:
            raise ImportError(
                "vendor/3DDFA_V2 model not found — cannot use empty fallback. "
                "Ensure vendor/3DDFA_V2 is present and on sys.path."
            )

        ckpt = torch.load(self._ckpt, map_location="cpu", weights_only=False)
        sd = ckpt if not isinstance(ckpt, dict) or "state_dict" not in ckpt else ckpt["state_dict"]

        # Strip DataParallel 'module.' prefix if present
        if any(k.startswith("module.") for k in sd.keys()):
            sd = {k.removeprefix("module."): v for k, v in sd.items()}

        # Remap multi-head checkpoint: fc_param → fc (3DMM params head)
        if "fc_param.weight" in sd and "fc.weight" not in sd:
            sd["fc.weight"] = sd.pop("fc_param.weight")
            sd["fc.bias"] = sd.pop("fc_param.bias")
            # Drop landmark head (fc_lm) — not needed for 3DMM export
            sd.pop("fc_lm.weight", None)
            sd.pop("fc_lm.bias", None)

        # Attempt to use the vendor model builder
        try:
            from models.mobilenet_v1 import mobilenet_1 as build_model
            self.model = build_model(num_classes=62)
        except Exception:
            # Fallback: use torchvision MobileNetV2 with custom head
            import torchvision.models as tv
            base = tv.mobilenet_v2(weights=None)
            base.classifier = torch.nn.Sequential(torch.nn.Linear(1280, 62))
            self.model = base
            # Try loading — may need key remapping
            print("  [3DDFA] Using torchvision fallback architecture")

        safe_load_state_dict(self.model, sd, "tddfa_mb1", min_coverage=0.90)
        self.model.eval()
        return self.model

    def export_onnx(self) -> list[Path]:
        out_path = self.output_path("tddfa_mb1.onnx")
        dummy = torch.randn(1, 3, 120, 120)

        torch.onnx.export(
            self.model,
            dummy,
            str(out_path),
            opset_version=self.cfg.onnx_opset,
            input_names=["image"],
            output_names=["bfm_params"],
            dynamic_axes={"image": {0: "batch"}, "bfm_params": {0: "batch"}},
        )
        self.validate_onnx(out_path)
        return [out_path]
