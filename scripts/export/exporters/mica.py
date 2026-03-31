"""
MICA Mapping Network Exporter.

Architecture (from vendor/MICA/models/generator.py):
  MappingNetwork(z_dim=512, map_hidden_dim=300, map_output_dim=300, hidden=2)
    Linear(512, 300) → [LeakyReLU(0.2) → Linear(300, 300)] × 2 → Linear(300, 300) * 0.25

Exports: mica_mapping.onnx — input (1,512) → output (1,300)
"""
import sys
from pathlib import Path

import torch
import torch.nn as nn
import torch.nn.functional as F

from scripts.export.exporters import BaseExporter
from scripts.export.utils.model_loading import safe_load_state_dict


class MappingNetwork(nn.Module):
    """Standalone copy of MICA MappingNetwork to avoid importing FLAME deps."""

    def __init__(self, z_dim=512, map_hidden_dim=300, map_output_dim=300, hidden=2):
        super().__init__()
        self.skips = [int(hidden / 2)] if hidden > 5 else []
        self.network = nn.ModuleList(
            [nn.Linear(z_dim, map_hidden_dim)]
            + [
                nn.Linear(map_hidden_dim + z_dim, map_hidden_dim) if i in self.skips
                else nn.Linear(map_hidden_dim, map_hidden_dim)
                for i in range(hidden)
            ]
        )
        self.output = nn.Linear(map_hidden_dim, map_output_dim)

    def forward(self, z):
        h = z
        for i, layer in enumerate(self.network):
            h = layer(h)
            h = F.leaky_relu(h, negative_slope=0.2)
            if i in self.skips:
                h = torch.cat([z, h], 1)
        return self.output(h)


class MicaExporter(BaseExporter):
    name = "mica"

    def preflight(self) -> bool:
        self._archive_dir = self.cfg.weights_root / "mica" / "archive"
        # MICA ships as a sharded checkpoint or single model.tar
        self._model_tar = self.cfg.weights_root / "mica" / "mica.tar"
        if self._model_tar.exists():
            return True
        if self._archive_dir.exists():
            return True
        # Also check for model.pt
        self._model_pt = self.cfg.weights_root / "mica" / "model.pt"
        if self._model_pt.exists():
            return True
        print(f"  [SKIP] MICA: no checkpoint found under {self.cfg.weights_root / 'mica'}")
        return False

    def load_model(self):
        # Try loading from various checkpoint formats
        ckpt = None
        for path in [self._model_tar,
                     getattr(self, "_model_pt", None),
                     self._archive_dir / "model.tar"]:
            if path and path.exists():
                ckpt = torch.load(path, map_location="cpu", weights_only=False)
                print(f"  [MICA] Loaded checkpoint from {path}")
                break

        if ckpt is None:
            # Try torch.save archive format unpacked on disk:
            # archive/data.pkl + archive/data/<shard files> is the internal
            # structure of a .pt zip file.  Re-pack into an in-memory zip so
            # torch.load can read it.
            data_pkl = self._archive_dir / "data.pkl"
            if data_pkl.exists() and (self._archive_dir / "data").is_dir():
                import io
                import os
                import tempfile
                import zipfile

                try:
                    buf = io.BytesIO()
                    with zipfile.ZipFile(buf, "w") as zf:
                        for root, _dirs, files in os.walk(str(self._archive_dir)):
                            for fname in files:
                                if fname == ".DS_Store":
                                    continue
                                full = os.path.join(root, fname)
                                arcname = os.path.relpath(full, str(self._archive_dir.parent))
                                zf.writestr(arcname, open(full, "rb").read())
                    buf.seek(0)
                    # Write to a temp file because torch.load needs a seekable path
                    with tempfile.NamedTemporaryFile(suffix=".pt", delete=False) as tmp:
                        tmp.write(buf.read())
                        tmp_path = tmp.name
                    ckpt = torch.load(tmp_path, map_location="cpu", weights_only=False)
                    os.unlink(tmp_path)
                    print(f"  [MICA] Loaded by repacking archive dir {self._archive_dir}")
                except Exception as e2:
                    print(f"  [MICA] archive repack load failed: {e2}")

        if ckpt is None:
            # Try individual sharded files
            shards = sorted(self._archive_dir.glob("*.pt")) + sorted(self._archive_dir.glob("*.pth"))
            if shards:
                ckpt = {}
                for s in shards:
                    ckpt.update(torch.load(s, map_location="cpu", weights_only=False))
                print(f"  [MICA] Loaded {len(shards)} sharded files from {self._archive_dir}")

        if ckpt is None:
            raise FileNotFoundError("No MICA checkpoint found")

        # Extract mapping/regressor keys
        # Handle nested checkpoint format: ckpt['flameModel'] may be a dict
        # containing 'regressor.*' keys (torch.package / archive format)
        flat_ckpt = {}
        for k, v in ckpt.items():
            if isinstance(v, dict):
                for sub_k, sub_v in v.items():
                    flat_ckpt[f"{k}.{sub_k}"] = sub_v
            else:
                flat_ckpt[k] = v

        regressor_sd = {}
        for k, v in flat_ckpt.items():
            # Keys may be: flameModel.regressor.*, mapping.*, or regressor.*
            for prefix in ["flameModel.regressor.", "mapping.", "regressor."]:
                if k.startswith(prefix):
                    new_key = k[len(prefix):]
                    regressor_sd[new_key] = v
                    break

        self.model = MappingNetwork(z_dim=512, map_hidden_dim=300, map_output_dim=300, hidden=2)
        safe_load_state_dict(self.model, regressor_sd, "mica_mapping")
        self.model.eval()
        return self.model

    def export_onnx(self) -> list[Path]:
        out_path = self.output_path("mica_mapping.onnx")
        dummy = torch.randn(1, 512)

        torch.onnx.export(
            self.model,
            dummy,
            str(out_path),
            opset_version=self.cfg.onnx_opset,
            input_names=["arcface_embedding"],
            output_names=["shape_code"],
            dynamic_axes={"arcface_embedding": {0: "batch"}, "shape_code": {0: "batch"}},
        )
        self.validate_onnx(out_path)
        return [out_path]
