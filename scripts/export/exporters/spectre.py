"""
SPECTRE Exporter — Exports the E_flame ResnetEncoder from SPECTRE.

Architecture: Same ResNet50-based encoder as DECA/EMOCA.
  ResNet50 -> 2048 -> Linear(2048, 1024) -> ReLU -> Linear(1024, 236)

SPECTRE also has a PerceptualEncoder (E_expression) for temporal expression
refinement, but that uses Conv1d temporal layers and is not exported here.
Only the E_flame encoder is exported as a single-frame ONNX model.

Weight source: vendor/weights/spectre/archive/ (torch.save format)
Export: input (1,3,224,224) -> output (1,236) FLAME params
"""
from pathlib import Path

import torch

from scripts.export.exporters import BaseExporter
from scripts.export.exporters.deca_coarse import ResnetEncoder
from scripts.export.utils.model_loading import safe_load_state_dict, safe_load_checkpoint


class SpectreExporter(BaseExporter):
    name = "spectre"

    # SPECTRE uses same FLAME param count as DECA:
    # 100(shape) + 50(tex) + 50(exp) + 6(pose) + 3(cam) + 27(light) = 236
    N_PARAM = 236

    def preflight(self) -> bool:
        self._weights_dir = self.cfg.weights_root / "spectre"
        # SPECTRE weights are stored as a torch archive (archive/data.pkl)
        self._archive_path = self._weights_dir / "archive" / "data.pkl"
        if not self._archive_path.exists():
            # Also check for a single .pt / .pth file
            for ext in (".pt", ".pth", ".ckpt"):
                candidate = self._weights_dir / f"spectre{ext}"
                if candidate.exists():
                    self._archive_path = candidate
                    break
        return self._weight_check(self._archive_path, "SPECTRE checkpoint")

    def load_model(self):
        # Load checkpoint -- SPECTRE stores as torch archive (unpacked zip format)
        # archive/data.pkl + archive/data/<shard files> need repacking for torch.load
        ckpt = None
        if self._archive_path.name == "data.pkl" and (self._archive_path.parent / "data").is_dir():
            import io, os, tempfile, zipfile
            archive_dir = self._archive_path.parent
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w") as zf:
                for root, _dirs, files in os.walk(str(archive_dir)):
                    for fname in files:
                        if fname == ".DS_Store":
                            continue
                        full = os.path.join(root, fname)
                        arcname = os.path.relpath(full, str(archive_dir.parent))
                        zf.writestr(arcname, open(full, "rb").read())
            buf.seek(0)
            with tempfile.NamedTemporaryFile(suffix=".pt", delete=False) as tmp:
                tmp.write(buf.read())
                tmp_path = tmp.name
            ckpt = torch.load(tmp_path, map_location="cpu", weights_only=False)
            os.unlink(tmp_path)
            print(f"  [SPECTRE] Loaded by repacking archive dir")
        else:
            ckpt = torch.load(
                str(self._archive_path), map_location="cpu", weights_only=False
            )

        # Extract E_flame state dict from checkpoint
        # SPECTRE checkpoint has 'E_flame' as a nested dict (like DECA)
        if isinstance(ckpt, dict) and "E_flame" in ckpt and isinstance(ckpt["E_flame"], dict):
            encoder_sd = ckpt["E_flame"]
        elif isinstance(ckpt, dict) and "state_dict" in ckpt:
            encoder_sd = ckpt["state_dict"]
        else:
            sd = ckpt if isinstance(ckpt, dict) else {}
            # Try flat-key prefix stripping as fallback
            encoder_sd = {}
            for k, v in sd.items():
                for prefix in ["deca.E_flame.", "E_flame.", "model.E_flame."]:
                    if k.startswith(prefix):
                        encoder_sd[k[len(prefix):]] = v
                        break
            if not encoder_sd:
                encoder_sd = sd

        # Introspect output size from final linear weight
        outsize = self.N_PARAM
        for key_pattern in ["layers.2.weight", "layers.2.bias"]:
            if key_pattern in encoder_sd:
                outsize = encoder_sd[key_pattern].shape[0]
                break
        print(f"  [SPECTRE] E_flame outsize = {outsize}")

        self.model = ResnetEncoder(outsize=outsize)
        safe_load_state_dict(self.model, encoder_sd, "spectre_encoder")
        self.model.eval()
        self._outsize = outsize
        return self.model

    # Standard FLAME parameter layout for the 236-dim output vector
    FLAME_PARAM_LAYOUT = {
        "shape": [0, 100], "tex": [100, 150], "expr": [150, 200],
        "pose": [200, 206], "cam": [206, 209], "light": [209, 236],
    }

    def export_onnx(self) -> list[Path]:
        out_path = self.output_path("spectre_encoder.onnx")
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
        self._param_layout = self.FLAME_PARAM_LAYOUT
        return [out_path]
