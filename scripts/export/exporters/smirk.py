"""
SMIRK Exporter — Uses EXACT vendor architecture.

Architecture (from vendor/smirk/src/smirk_encoder.py):
  PoseEncoder:       tf_mobilenetv3_small_minimal_100 → Linear(feat, 6) → pose(3)+cam(3)
  ShapeEncoder:      tf_mobilenetv3_large_minimal_100 → Linear(feat, 300)
  ExpressionEncoder: tf_mobilenetv3_large_minimal_100 → Linear(feat, 55)  [50 exp + 2 eyelid + 3 jaw]

Exports: smirk_pose.onnx, smirk_shape.onnx, smirk_expression.onnx
         + smirk_{tag}_meta.json documenting output layout
"""
import json
import sys
from pathlib import Path

import torch

from scripts.export.exporters import BaseExporter
from scripts.export.utils.model_loading import safe_load_state_dict


class SmirkExporter(BaseExporter):
    name = "smirk"

    def preflight(self) -> bool:
        self._ckpt = self.cfg.weights_root / "smirk" / "SMIRK_em1.pt"
        return self._weight_check(self._ckpt, "SMIRK checkpoint")

    def load_model(self):
        # Add vendor path so we can import the real architecture
        vendor_src = str(self.cfg.vendor_root / "smirk" / "src")
        if vendor_src not in sys.path:
            sys.path.insert(0, vendor_src)

        from smirk_encoder import PoseEncoder, ShapeEncoder, ExpressionEncoder

        ckpt = torch.load(self._ckpt, map_location="cpu", weights_only=False)

        self.pose_encoder = PoseEncoder()
        self.shape_encoder = ShapeEncoder(n_shape=300)
        self.expression_encoder = ExpressionEncoder(n_exp=50)

        # Extract sub-dicts — handle both direct keys and encoder.-prefixed keys
        # Some checkpoints store as: pose_encoder.backbone.conv...
        # Others wrap as: encoder.pose_encoder.backbone.conv...
        def extract_subdict(full_ckpt, prefix):
            """Extract keys matching prefix, stripping the prefix."""
            # Try direct prefix first
            sd = {k[len(prefix):]: v for k, v in full_ckpt.items()
                  if k.startswith(prefix)}
            if sd:
                return sd
            # Try encoder.{prefix} (SmirkEncoder wrapper)
            wrapped = f"encoder.{prefix}"
            sd = {k[len(wrapped):]: v for k, v in full_ckpt.items()
                  if k.startswith(wrapped)}
            if sd:
                return sd
            # Try model.{prefix} (another common wrapper)
            model_wrapped = f"model.{prefix}"
            sd = {k[len(model_wrapped):]: v for k, v in full_ckpt.items()
                  if k.startswith(model_wrapped)}
            if sd:
                return sd
            # Try smirk_encoder.{prefix} (full SMIRK checkpoint wrapper)
            smirk_wrapped = f"smirk_encoder.{prefix}"
            sd = {k[len(smirk_wrapped):]: v for k, v in full_ckpt.items()
                  if k.startswith(smirk_wrapped)}
            return sd

        pose_sd = extract_subdict(ckpt, "pose_encoder.")
        shape_sd = extract_subdict(ckpt, "shape_encoder.")
        expr_sd = extract_subdict(ckpt, "expression_encoder.")

        safe_load_state_dict(self.pose_encoder, pose_sd, "smirk_pose")
        safe_load_state_dict(self.shape_encoder, shape_sd, "smirk_shape")
        safe_load_state_dict(self.expression_encoder, expr_sd, "smirk_expression")

        self.pose_encoder.eval()
        self.shape_encoder.eval()
        self.expression_encoder.eval()

        return {
            "pose": self.pose_encoder,
            "shape": self.shape_encoder,
            "expression": self.expression_encoder,
        }

    # Output layout metadata for each encoder.
    # Maps encoder tag -> {field_name: [start_index, end_index]} in the flat output.
    # Keys must match the actual dict keys returned by each encoder's forward()
    _OUTPUT_LAYOUTS = {
        "pose": {"pose_params": [0, 3], "cam": [3, 6]},
        "shape": {"shape_params": [0, 300]},
        "expression": {"expression_params": [0, 50], "eyelid_params": [50, 52], "jaw_params": [52, 55]},
    }

    def export_onnx(self) -> list[Path]:
        dummy = torch.randn(1, 3, 224, 224)
        outputs = []

        for tag, model in [
            ("pose", self.pose_encoder),
            ("shape", self.shape_encoder),
            ("expression", self.expression_encoder),
        ]:
            out_path = self.output_path(f"smirk_{tag}.onnx")
            print(f"  Exporting smirk_{tag} ...")

            # Wrap forward to return a single flat tensor for ONNX.
            # Use explicit key ordering from _OUTPUT_LAYOUTS to ensure
            # deterministic concatenation order matching the metadata files.
            layout_keys = list(SmirkExporter._OUTPUT_LAYOUTS.get(tag, {}).keys())

            class _Wrap(torch.nn.Module):
                def __init__(self, enc, ordered_keys):
                    super().__init__()
                    self.enc = enc
                    self.ordered_keys = ordered_keys

                def forward(self, x):
                    d = self.enc(x)
                    if self.ordered_keys:
                        return torch.cat([d[k] for k in self.ordered_keys], dim=-1)
                    return torch.cat([v for v in d.values()], dim=-1)

            wrapped = _Wrap(model, layout_keys)
            wrapped.eval()

            torch.onnx.export(
                wrapped,
                dummy,
                str(out_path),
                opset_version=self.cfg.onnx_opset,
                input_names=["image"],
                output_names=["parameters"],
                dynamic_axes={"image": {0: "batch"}, "parameters": {0: "batch"}},
            )
            self.validate_onnx(out_path)
            outputs.append(out_path)

            # Write output layout metadata so consumers know how to slice
            meta_path = self.output_path(f"smirk_{tag}_meta.json")
            layout = self._OUTPUT_LAYOUTS.get(tag, {})
            with open(meta_path, "w") as f:
                json.dump(layout, f, indent=2)
            outputs.append(meta_path)
            print(f"  Wrote {meta_path.name}: {layout}")

        return outputs
