"""
ARKit Blendshape Mapper — FLAME expression → Apple ARKit 52 blendshapes.

Architecture:
  Linear mapping: (1, 53) FLAME expression+jaw → (1, 52) ARKit blendshape weights
  The mapping matrix is either:
    A) Pre-computed from paired FLAME↔ARKit mocap data (ideal)
    B) Learned from FLAME expression basis semantics (fallback)

ARKit 52 blendshapes: eyeBlinkLeft, eyeBlinkRight, jawOpen, mouthSmileLeft, ...
FLAME: 50 expression + 3 jaw = 53 dims

Exports: arkit_blendshape_mapper.onnx — input (1,53) → output (1,52)
         arkit_blendshape_names.json — ordered list of ARKit shape names
"""
import json
from pathlib import Path

import torch
import torch.nn as nn
import numpy as np

from scripts.export.exporters import BaseExporter


# The 52 Apple ARKit blendshape names (official order)
ARKIT_BLENDSHAPE_NAMES = [
    "eyeBlinkLeft", "eyeLookDownLeft", "eyeLookInLeft", "eyeLookOutLeft",
    "eyeLookUpLeft", "eyeSquintLeft", "eyeWideLeft",
    "eyeBlinkRight", "eyeLookDownRight", "eyeLookInRight", "eyeLookOutRight",
    "eyeLookUpRight", "eyeSquintRight", "eyeWideRight",
    "jawForward", "jawLeft", "jawRight", "jawOpen",
    "mouthClose", "mouthFunnel", "mouthPucker", "mouthLeft", "mouthRight",
    "mouthSmileLeft", "mouthSmileRight", "mouthFrownLeft", "mouthFrownRight",
    "mouthDimpleLeft", "mouthDimpleRight", "mouthStretchLeft", "mouthStretchRight",
    "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper",
    "mouthPressLeft", "mouthPressRight", "mouthLowerDownLeft", "mouthLowerDownRight",
    "mouthUpperUpLeft", "mouthUpperUpRight",
    "browDownLeft", "browDownRight", "browInnerUp", "browOuterUpLeft", "browOuterUpRight",
    "cheekPuff", "cheekSquintLeft", "cheekSquintRight",
    "noseSneerLeft", "noseSneerRight",
    "tongueOut",
]


class FLAMEToARKitMapper(nn.Module):
    """Linear mapping from FLAME expression space to ARKit blendshapes.

    Input:  (batch, 53) — 50 FLAME expression + 3 jaw params
    Output: (batch, 52) — 52 ARKit blendshape weights, clamped [0, 1]
    """

    def __init__(self, flame_dims: int = 53, arkit_dims: int = 52):
        super().__init__()
        self.linear = nn.Linear(flame_dims, arkit_dims)
        # Initialize with small weights (refined via calibration data)
        nn.init.xavier_uniform_(self.linear.weight, gain=0.1)
        nn.init.zeros_(self.linear.bias)

    def forward(self, flame_params: torch.Tensor) -> torch.Tensor:
        raw = self.linear(flame_params)
        return torch.clamp(raw, 0.0, 1.0)


class ARKitMapperExporter(BaseExporter):
    name = "arkit_mapper"

    def preflight(self) -> bool:
        # Check for pre-trained mapping weights (optional)
        self._calibration = self.cfg.weights_root / "arkit" / "flame_to_arkit.pth"
        if not self._calibration.exists():
            self._calibration = None
            print("  [ARKit] No calibration weights found — using default initialization")
            print("  [ARKit] For better quality, provide flame_to_arkit.pth from paired mocap data")
        return True  # Always passes — can export with default init

    def load_model(self):
        self.model = FLAMEToARKitMapper(flame_dims=53, arkit_dims=52)

        if self._calibration and self._calibration.exists():
            from scripts.export.utils.model_loading import safe_load_state_dict
            ckpt = torch.load(self._calibration, map_location="cpu", weights_only=True)
            safe_load_state_dict(self.model, ckpt, "arkit_mapper", min_coverage=0.90)
            print(f"  [ARKit] Loaded calibration weights from {self._calibration}")
        else:
            # Heuristic initialization: map known FLAME↔ARKit correspondences
            self._initialize_heuristic_mapping()

        self.model.eval()
        return self.model

    def _initialize_heuristic_mapping(self):
        """Set approximate FLAME→ARKit correspondences as initial weights.

        These are rough semantic mappings — proper calibration data will override.
        FLAME expr indices: 0-49 (expression), SMIRK adds jaw at 50-52.
        """
        with torch.no_grad():
            w = self.model.linear.weight
            # jawOpen (ARKit idx 17) ← FLAME jaw_open (idx 50)
            w[17, 50] = 1.0
            # jawLeft/Right (ARKit 15,16) ← FLAME jaw_xy (idx 51,52)
            w[15, 51] = 1.0
            w[16, 52] = 1.0
            # mouthSmileLeft/Right (ARKit 23,24) ← FLAME expr[0:2] (typical smile dims)
            w[23, 0] = 0.5
            w[24, 1] = 0.5
            # browInnerUp (ARKit 43) ← FLAME expr[10] (typical brow up)
            w[43, 10] = 0.3
            # eyeBlinkLeft/Right (ARKit 0,7) ← SMIRK eyelid params
            # (Will be more accurate with calibration data)
        print("  [ARKit] Using heuristic FLAME→ARKit mapping (calibration recommended)")

    def export_onnx(self) -> list[Path]:
        outputs = []

        # Export ONNX model
        out_path = self.output_path("arkit_blendshape_mapper.onnx")
        dummy = torch.randn(1, 53)

        torch.onnx.export(
            self.model,
            dummy,
            str(out_path),
            opset_version=self.cfg.onnx_opset,
            input_names=["flame_expression"],
            output_names=["arkit_weights"],
            dynamic_axes={
                "flame_expression": {0: "batch"},
                "arkit_weights": {0: "batch"},
            },
        )
        self.validate_onnx(out_path)
        outputs.append(out_path)

        # Export blendshape name list
        names_path = self.output_path("arkit_blendshape_names.json")
        with open(names_path, "w") as f:
            json.dump({
                "names": ARKIT_BLENDSHAPE_NAMES,
                "count": len(ARKIT_BLENDSHAPE_NAMES),
                "input_dims": 53,
                "input_layout": {
                    "expression": [0, 50],
                    "jaw_open": 50,
                    "jaw_x": 51,
                    "jaw_y": 52,
                },
            }, f, indent=2)
        outputs.append(names_path)

        print(f"  [ARKit] Exported 53→52 mapping + {len(ARKIT_BLENDSHAPE_NAMES)} blendshape names")
        return outputs
