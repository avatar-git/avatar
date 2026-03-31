#!/usr/bin/env python3
"""
Export MICA MappingNetwork to ONNX.

MICA architecture:
  ArcFace (already exported as InsightFace w600k_r50.onnx)
  -> MappingNetwork: Linear(512,300) -> [LeakyReLU(0.2) -> Linear(300,300)] x 2 -> output x 0.25
  -> 300-dim FLAME shape params

The MappingNetwork is the only novel component in MICA. ArcFace is reused
from InsightFace (w600k_r50.onnx), and FLAME is a differentiable mesh decoder
handled on the JS side. So we only export the mapping network.

Source architecture: vendor/MICA/models/generator.py (MappingNetwork class)

Usage:
  python scripts/export_mica_to_onnx.py
"""

import os
import sys
import pickle
from pathlib import Path

import torch
import torch.nn as nn
import torch.nn.functional as F
import numpy as np

# ============================================================
# Paths
# ============================================================

PROJECT_ROOT = Path(__file__).resolve().parent.parent
MICA_ARCHIVE = PROJECT_ROOT / "vendor" / "weights" / "mica" / "archive"
OUTPUT_DIR = PROJECT_ROOT / "models" / "onnx_export"
OUTPUT_PATH = OUTPUT_DIR / "mica_mapping.onnx"

# ============================================================
# MappingNetwork (standalone, no vendor imports needed)
# Mirrors vendor/MICA/models/generator.py exactly.
# ============================================================

class MappingNetwork(nn.Module):
    """
    MICA MappingNetwork: maps 512-dim ArcFace embedding to 300-dim FLAME shape.

    Architecture (hidden=2, no skip connections):
      Linear(512, 300) -> LeakyReLU(0.2)
      Linear(300, 300) -> LeakyReLU(0.2)
      Linear(300, 300) -> LeakyReLU(0.2)
      Linear(300, 300) [output head]

    Output is scaled by 0.25 (baked into output layer weights at init,
    but we load pretrained weights so init scaling is irrelevant).
    """

    def __init__(self, z_dim=512, map_hidden_dim=300, map_output_dim=300, hidden=2):
        super().__init__()
        self.skips = []  # hidden <= 5, so no skip connections

        self.network = nn.ModuleList(
            [nn.Linear(z_dim, map_hidden_dim)] +
            [nn.Linear(map_hidden_dim, map_hidden_dim) for _ in range(hidden)]
        )
        self.output = nn.Linear(map_hidden_dim, map_output_dim)

    def forward(self, z):
        h = z
        for i, layer in enumerate(self.network):
            h = layer(h)
            h = F.leaky_relu(h, negative_slope=0.2)
        return self.output(h)


# ============================================================
# Load MICA checkpoint and extract mapping network weights
# ============================================================

def load_mapping_weights(model: MappingNetwork) -> MappingNetwork:
    """Load pretrained weights from the MICA checkpoint archive."""
    data_pkl = MICA_ARCHIVE / "data.pkl"
    if not data_pkl.exists():
        print(f"ERROR: MICA checkpoint not found at {data_pkl}")
        print("  Expected: vendor/weights/mica/archive/data.pkl")
        print("  Download MICA pretrained model from: https://github.com/Zielon/MICA")
        sys.exit(1)

    print(f"Loading MICA checkpoint from {MICA_ARCHIVE}/")

    # The MICA checkpoint is a torch.save archive.
    # It contains 'flameModel' state_dict which has the Generator weights.
    # The Generator wraps: regressor (MappingNetwork) + generator (FLAME).
    # We only need the regressor weights.
    checkpoint = torch.load(str(data_pkl), map_location="cpu", weights_only=False)

    # Extract regressor weights from the flameModel state dict
    if "flameModel" in checkpoint:
        flame_sd = checkpoint["flameModel"]
    else:
        # Might be a flat state dict
        flame_sd = checkpoint

    # Map flameModel keys -> MappingNetwork keys
    # flameModel stores: regressor.network.{0,1,2}.{weight,bias}, regressor.output.{weight,bias}
    mapping_sd = {}
    for key, val in flame_sd.items():
        if key.startswith("regressor."):
            new_key = key.replace("regressor.", "")
            mapping_sd[new_key] = val

    if not mapping_sd:
        print("WARNING: No 'regressor.*' keys found. Trying direct load...")
        # Fallback: maybe the checkpoint IS the mapping network state dict
        mapping_sd = flame_sd

    model.load_state_dict(mapping_sd, strict=True)
    print(f"  Loaded {len(mapping_sd)} parameter tensors into MappingNetwork")
    return model


# ============================================================
# Export to ONNX
# ============================================================

def main():
    print("=" * 60)
    print("MICA MappingNetwork -> ONNX Export")
    print("=" * 60)

    # 1. Build model and load weights
    model = MappingNetwork(z_dim=512, map_hidden_dim=300, map_output_dim=300, hidden=2)
    model = load_mapping_weights(model)
    model.eval()

    # 2. Create output directory
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    # 3. Export to ONNX
    dummy_input = torch.randn(1, 512)
    print(f"\nExporting to ONNX: {OUTPUT_PATH}")

    torch.onnx.export(
        model,
        dummy_input,
        str(OUTPUT_PATH),
        export_params=True,
        opset_version=17,
        do_constant_folding=True,
        input_names=["arcface_embedding"],
        output_names=["shape_params"],
        dynamic_axes={
            "arcface_embedding": {0: "batch"},
            "shape_params": {0: "batch"},
        },
    )

    # 4. Validate with ONNX checker
    print("Validating ONNX model...")
    import onnx
    onnx_model = onnx.load(str(OUTPUT_PATH))
    onnx.checker.check_model(onnx_model)
    print("  ONNX checker passed")

    # 5. Numerical parity test: PyTorch vs ONNX Runtime
    print("Comparing PyTorch vs ONNX Runtime outputs...")
    import onnxruntime as ort

    test_input = torch.randn(1, 512)
    with torch.no_grad():
        pt_output = model(test_input).numpy()

    session = ort.InferenceSession(str(OUTPUT_PATH))
    ort_output = session.run(None, {"arcface_embedding": test_input.numpy()})[0]

    max_diff = np.max(np.abs(pt_output - ort_output))
    print(f"  Max output difference: {max_diff:.8f}")
    assert max_diff < 1e-5, f"Output mismatch too large: {max_diff}"
    print("  Parity check passed")

    # 6. Report
    size_mb = os.path.getsize(OUTPUT_PATH) / (1024 * 1024)
    print(f"\n  Model: {OUTPUT_PATH}")
    print(f"  Size:  {size_mb:.2f} MB")
    print(f"  Input: arcface_embedding (1, 512) float32")
    print(f"  Output: shape_params (1, 300) float32")
    print(f"  Opset: 17")
    print(f"\nExport complete!")


if __name__ == "__main__":
    main()
