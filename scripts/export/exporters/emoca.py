"""
EMOCA Exporter — Uses exact ResnetEncoder architecture from DECA,
but introspects checkpoint to get output size.

Architecture: Same as DECA ResnetEncoder(outsize=<introspected>)
  ResNet50 -> 2048 -> Linear(2048, 1024) -> ReLU -> Linear(1024, outsize)

Exports: emoca_encoder.onnx

Output size compatibility notes:
  - DECA standard: 236 = 100(shape) + 50(tex) + 50(exp) + 6(pose) + 3(cam) + 27(light)
  - EMOCA v2 (lr_mse_20): typically 236, matching DECA's FLAME param layout.
  - Some EMOCA variants (e.g., with detail code) may output 284 = 236 + 48(detail).
    The introspection below handles this automatically by reading the final linear
    weight shape from the checkpoint. If outsize != 236, the output includes
    additional detail parameters appended after the standard FLAME params.
  - SPECTRE also uses the same 236-dim layout for E_flame.
"""
from pathlib import Path

import torch

from scripts.export.exporters import BaseExporter
from scripts.export.exporters.deca_coarse import ResnetEncoder
from scripts.export.utils.model_loading import safe_load_state_dict


class EmocaExporter(BaseExporter):
    name = "emoca"

    def preflight(self) -> bool:
        self._emoca_dir = self.cfg.weights_root / "emoca" / "EMOCA_v2_lr_mse_20"
        if not self._emoca_dir.exists():
            print(f"  [SKIP] EMOCA: {self._emoca_dir} not found")
            return False
        # Find the .ckpt file
        ckpts = list(self._emoca_dir.rglob("*.ckpt"))
        if not ckpts:
            print(f"  [SKIP] EMOCA: no .ckpt file found in {self._emoca_dir}")
            return False
        # Deterministic selection: prefer 'last.ckpt', else latest by name
        ckpts.sort(key=lambda p: p.name)
        preferred = [c for c in ckpts if 'last' in c.name.lower()]
        self._ckpt_path = preferred[0] if preferred else ckpts[-1]
        self._ckpt = str(self._ckpt_path)  # For cache hash
        return True

    def load_model(self):
        ckpt = torch.load(self._ckpt_path, map_location="cpu", weights_only=False)

        # EMOCA checkpoints may store state_dict at top-level or under 'state_dict'
        sd = ckpt.get("state_dict", ckpt)

        # Find E_flame / encoder keys and determine outsize from final linear weight
        encoder_sd = {}
        for k, v in sd.items():
            # EMOCA keys may be prefixed with 'deca.' or 'model.'
            for prefix in ["deca.E_flame.", "model.E_flame.", "E_flame."]:
                if k.startswith(prefix):
                    encoder_sd[k[len(prefix):]] = v
                    break

        # Introspect output size from the final linear layer
        outsize = None
        for key_pattern in ["layers.2.weight", "layers.2.bias"]:
            if key_pattern in encoder_sd:
                outsize = encoder_sd[key_pattern].shape[0]
                break

        if outsize is None:
            # Fallback: standard DECA param count
            outsize = 236
            print(f"  [EMOCA] Could not introspect outsize, using default {outsize}")
        else:
            print(f"  [EMOCA] Introspected outsize = {outsize}")

        self.model = ResnetEncoder(outsize=outsize)
        safe_load_state_dict(self.model, encoder_sd, "emoca_encoder")
        self.model.eval()
        self._outsize = outsize
        return self.model

    # Standard FLAME parameter layout (236-dim); detail variants append extra dims
    FLAME_PARAM_LAYOUT = {
        "shape": [0, 100], "tex": [100, 150], "expr": [150, 200],
        "pose": [200, 206], "cam": [206, 209], "light": [209, 236],
    }

    def export_onnx(self) -> list[Path]:
        out_path = self.output_path("emoca_encoder.onnx")
        dummy = torch.randn(1, 3, 224, 224)

        torch.onnx.export(
            self.model,
            dummy,
            str(out_path),
            opset_version=self.cfg.onnx_opset,
            input_names=["image"],
            output_names=["parameters"],
            dynamic_axes={"image": {0: "batch"}, "parameters": {0: "batch"}},
        )
        self.validate_onnx(out_path)

        # Set param layout; if outsize > 236, append detail range
        layout = dict(self.FLAME_PARAM_LAYOUT)
        if self._outsize > 236:
            layout["detail"] = [236, self._outsize]
        self._param_layout = layout
        return [out_path]
