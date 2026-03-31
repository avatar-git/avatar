"""
GFPGAN Exporter — Uses clean architecture from vendor.

Architecture from vendor/GFPGAN/gfpgan/archs/gfpganv1_clean_arch.py:
  GFPGANv1Clean — StyleGAN2-based face restoration network.

Exports: gfpgan_v1.4.onnx — input (1,3,512,512) → output (1,3,512,512)
"""
import sys
from pathlib import Path

import torch

from scripts.export.exporters import BaseExporter
from scripts.export.utils.model_loading import safe_load_state_dict


class GfpganExporter(BaseExporter):
    name = "gfpgan"

    def preflight(self) -> bool:
        self._vendor_dir = self.cfg.vendor_root / "GFPGAN"
        self._ckpt = self.cfg.weights_root / "gfpgan" / "GFPGANv1.4.pth"
        if not self._ckpt.exists():
            self._ckpt = self.cfg.weights_root / "gfpgan" / "GFPGANv1.3.pth"
        if not self._ckpt.exists():
            self._ckpt = self.cfg.weights_root / "gfpgan" / "GFPGANCleanv1-NoCE-C2.pth"
        return self._weight_check(self._ckpt, "GFPGAN")

    @staticmethod
    def _ensure_basicsr_submodules():
        """Pre-register basicsr package skeleton so submodule imports
        (basicsr.utils.registry, basicsr.archs.arch_util) succeed without
        triggering basicsr/__init__.py, which eagerly imports basicsr.data
        and fails on a torchvision version mismatch."""
        import types
        import importlib.util as ilu

        if "basicsr" in sys.modules:
            return  # already loaded (or shimmed)

        pkg_dir = None
        # Locate the installed basicsr package directory
        for finder in sys.meta_path:
            if hasattr(finder, "find_module"):
                loader = finder.find_module("basicsr")
                if loader and hasattr(loader, "path"):
                    pkg_dir = str(Path(loader.path).parent)
                    break
        if pkg_dir is None:
            # Fallback: use importlib to find it
            spec = ilu.find_spec("basicsr")
            if spec and spec.submodule_search_locations:
                pkg_dir = str(spec.submodule_search_locations[0])
        if pkg_dir is None:
            return  # basicsr not installed; let normal import fail

        # Register a hollow basicsr package (skips __init__.py)
        dummy = types.ModuleType("basicsr")
        dummy.__path__ = [pkg_dir]
        sys.modules["basicsr"] = dummy

        # Pre-load only the two sub-packages the clean arch files need
        for sub in ["utils", "archs"]:
            sub_dir = str(Path(pkg_dir) / sub)
            sub_init = str(Path(pkg_dir) / sub / "__init__.py")
            sub_full = f"basicsr.{sub}"
            if sub_full not in sys.modules and Path(sub_init).exists():
                spec = ilu.spec_from_file_location(
                    sub_full, sub_init,
                    submodule_search_locations=[sub_dir],
                )
                mod = ilu.module_from_spec(spec)
                sys.modules[sub_full] = mod
                spec.loader.exec_module(mod)

    def load_model(self):
        vendor_src = str(self._vendor_dir)
        if vendor_src not in sys.path:
            sys.path.insert(0, vendor_src)

        try:
            # Shim basicsr so its broken __init__.py (torchvision compat)
            # does not block the clean-arch imports we actually need.
            self._ensure_basicsr_submodules()

            # Direct import bypassing gfpgan/__init__.py which also triggers
            # the broken basicsr.data import chain.
            import importlib.util

            def _load_vendor_module(mod_name, file_path):
                spec = importlib.util.spec_from_file_location(mod_name, file_path)
                mod = importlib.util.module_from_spec(spec)
                sys.modules[mod_name] = mod
                spec.loader.exec_module(mod)
                return mod

            archs_dir = self._vendor_dir / "gfpgan" / "archs"
            _load_vendor_module(
                "gfpgan.archs.stylegan2_clean_arch",
                str(archs_dir / "stylegan2_clean_arch.py"),
            )
            clean_mod = _load_vendor_module(
                "gfpgan.archs.gfpganv1_clean_arch",
                str(archs_dir / "gfpganv1_clean_arch.py"),
            )
            GFPGANv1CleanArch = clean_mod.GFPGANv1Clean
            self.model = GFPGANv1CleanArch(
                out_size=512,
                num_style_feat=512,
                channel_multiplier=2,
                decoder_load_path=None,
                fix_decoder=False,
                num_mlp=8,
                input_is_latent=True,
                different_w=True,
                narrow=1,
                sft_half=True,
            )
        except ImportError:
            raise RuntimeError(
                "GFPGAN requires vendor/GFPGAN to be present. "
                "Cannot export without the real architecture."
            )

        ckpt = torch.load(self._ckpt, map_location="cpu", weights_only=False)
        # GFPGAN checkpoints may have 'params_ema', 'params', or flat state dict
        if "params_ema" in ckpt:
            sd = ckpt["params_ema"]
        elif "params" in ckpt:
            sd = ckpt["params"]
        else:
            sd = ckpt

        safe_load_state_dict(self.model, sd, "gfpgan", min_coverage=0.90)
        self.model.eval()
        return self.model

    def export_onnx(self) -> list[Path]:
        out_path = self.output_path("gfpgan_v1.4.onnx")
        dummy = torch.randn(1, 3, 512, 512)

        # GFPGAN uses StyleGAN2 ModulatedConv2d with groups=batch.
        # ONNX can't handle dynamic groups, so export with fixed batch=1 only.
        torch.onnx.export(
            self.model,
            dummy,
            str(out_path),
            opset_version=self.cfg.onnx_opset,
            input_names=["degraded_image"],
            output_names=["restored_image"],
            # No dynamic_axes — batch=1 only (ModulatedConv2d limitation)
        )
        self.validate_onnx(out_path)
        return [out_path]
