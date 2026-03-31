"""
Viseme Mapper — Audio2Face/VOCA output → Oculus OVR 15 viseme blendshapes.

Visemes are mouth shapes corresponding to phoneme groups.
This mapper takes Audio2Face blendshape output and maps it to the
standard Oculus OVR viseme set used by Meta Quest, VRChat, and most
lip-sync middleware.

Exports: viseme_mapper.onnx — input (1,52) ARKit → output (1,15) OVR visemes
         viseme_names.json — ordered list of viseme names
"""
import json
from pathlib import Path

import torch
import torch.nn as nn
import numpy as np

from scripts.export.exporters import BaseExporter


# Oculus OVR 15 viseme shapes
OVR_VISEME_NAMES = [
    "sil",    # Silence / neutral
    "PP",     # P, B, M
    "FF",     # F, V
    "TH",     # Theta, DH (th)
    "DD",     # T, D, N
    "kk",     # K, G, NG
    "CH",     # tS, dZ, S, Z (ch, j, sh, zh)
    "SS",     # S, Z
    "nn",     # N, L
    "RR",     # R
    "aa",     # A (father)
    "E",      # E (bed)
    "ih",     # I (bit)
    "oh",     # O (go)
    "ou",     # U (boot)
]

# Approximate mapping from ARKit blendshapes to OVR visemes
# Each viseme is a weighted combination of ARKit mouth shapes
ARKIT_TO_VISEME_INIT = {
    # viseme_idx: [(arkit_name, weight), ...]
    0:  [],  # sil — neutral
    1:  [("mouthClose", 0.8), ("mouthPucker", 0.3)],           # PP
    2:  [("mouthFunnel", 0.6), ("mouthLowerDownLeft", 0.3)],   # FF
    3:  [("mouthLowerDownLeft", 0.4), ("tongueOut", 0.5)],      # TH
    4:  [("mouthClose", 0.5), ("mouthPressLeft", 0.3)],        # DD
    5:  [("mouthClose", 0.6), ("mouthStretchLeft", 0.2)],      # kk
    6:  [("mouthFunnel", 0.5), ("mouthShrugUpper", 0.3)],      # CH
    7:  [("mouthSmileLeft", 0.3), ("mouthSmileRight", 0.3)],   # SS
    8:  [("mouthClose", 0.3), ("mouthPressLeft", 0.2)],        # nn
    9:  [("mouthFunnel", 0.4), ("mouthPucker", 0.2)],          # RR
    10: [("jawOpen", 0.7), ("mouthLowerDownLeft", 0.3)],        # aa
    11: [("jawOpen", 0.4), ("mouthSmileLeft", 0.2), ("mouthSmileRight", 0.2)],  # E
    12: [("jawOpen", 0.2), ("mouthSmileLeft", 0.3), ("mouthSmileRight", 0.3)],  # ih
    13: [("jawOpen", 0.5), ("mouthFunnel", 0.4)],              # oh
    14: [("mouthPucker", 0.6), ("mouthFunnel", 0.4)],          # ou
}


class ARKitToVisemeMapper(nn.Module):
    """Maps 52 ARKit blendshapes to 15 OVR viseme weights."""

    def __init__(self):
        super().__init__()
        self.linear = nn.Linear(52, 15, bias=True)

    def forward(self, arkit_weights: torch.Tensor) -> torch.Tensor:
        raw = self.linear(arkit_weights)
        return torch.clamp(torch.softmax(raw, dim=-1), 0.0, 1.0)


class VisemeMapperExporter(BaseExporter):
    name = "viseme_mapper"

    def preflight(self) -> bool:
        self._calibration = self.cfg.weights_root / "viseme" / "arkit_to_viseme.pth"
        if not self._calibration.exists():
            self._calibration = None
            print("  [Viseme] No calibration weights — using heuristic initialization")
        return True

    def load_model(self):
        from scripts.export.exporters.arkit_mapper import ARKIT_BLENDSHAPE_NAMES

        self.model = ARKitToVisemeMapper()

        if self._calibration and self._calibration.exists():
            from scripts.export.utils.model_loading import safe_load_state_dict
            ckpt = torch.load(self._calibration, map_location="cpu", weights_only=True)
            safe_load_state_dict(self.model, ckpt, "viseme_mapper", min_coverage=0.90)
        else:
            # Initialize from heuristic mapping
            arkit_idx = {name: i for i, name in enumerate(ARKIT_BLENDSHAPE_NAMES)}
            with torch.no_grad():
                self.model.linear.weight.zero_()
                self.model.linear.bias.zero_()
                for vis_idx, arkit_pairs in ARKIT_TO_VISEME_INIT.items():
                    for arkit_name, weight in arkit_pairs:
                        if arkit_name in arkit_idx:
                            self.model.linear.weight[vis_idx, arkit_idx[arkit_name]] = weight

        self.model.eval()
        return self.model

    def export_onnx(self) -> list[Path]:
        outputs = []

        out_path = self.output_path("viseme_mapper.onnx")
        dummy = torch.randn(1, 52)

        torch.onnx.export(
            self.model,
            dummy,
            str(out_path),
            opset_version=self.cfg.onnx_opset,
            input_names=["arkit_weights"],
            output_names=["viseme_weights"],
            dynamic_axes={
                "arkit_weights": {0: "batch"},
                "viseme_weights": {0: "batch"},
            },
        )
        self.validate_onnx(out_path)
        outputs.append(out_path)

        # Export viseme names
        names_path = self.output_path("viseme_names.json")
        with open(names_path, "w") as f:
            json.dump({
                "names": OVR_VISEME_NAMES,
                "count": len(OVR_VISEME_NAMES),
                "standard": "Oculus OVR",
                "input": "ARKit 52 blendshapes",
            }, f, indent=2)
        outputs.append(names_path)

        print(f"  [Viseme] Exported 52→15 mapping + {len(OVR_VISEME_NAMES)} viseme names")
        return outputs
