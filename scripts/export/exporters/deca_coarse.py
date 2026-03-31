"""
DECA Coarse Encoder Exporter.

Architecture (from vendor/DECA/decalib/models/encoders.py):
  ResnetEncoder(outsize):
    encoder = ResNet50 (Bottleneck [3,4,6,3]) → 2048-dim
    layers  = Linear(2048, 1024) → ReLU → Linear(1024, outsize)

Two variants:
  - MobileNetV2 (browser): ibug DecaCoarsePredictor or manual build
  - ResNet50 (server):     load from flame_res50_coarse.pth

Both: input (1,3,224,224) → output (1,236)
"""
import sys
from pathlib import Path

import torch
import torch.nn as nn
# Speedup #2: torchvision imported lazily inside load_model() where needed

from scripts.export.exporters import BaseExporter
from scripts.export.utils.model_loading import safe_load_state_dict


# ── Standalone ResNet50 encoder matching DECA architecture ────────────

class _Bottleneck(nn.Module):
    expansion = 4

    def __init__(self, inplanes, planes, stride=1, downsample=None):
        super().__init__()
        self.conv1 = nn.Conv2d(inplanes, planes, 1, bias=False)
        self.bn1 = nn.BatchNorm2d(planes)
        self.conv2 = nn.Conv2d(planes, planes, 3, stride=stride, padding=1, bias=False)
        self.bn2 = nn.BatchNorm2d(planes)
        self.conv3 = nn.Conv2d(planes, planes * 4, 1, bias=False)
        self.bn3 = nn.BatchNorm2d(planes * 4)
        self.relu = nn.ReLU(inplace=True)
        self.downsample = downsample
        self.stride = stride

    def forward(self, x):
        identity = x
        out = self.relu(self.bn1(self.conv1(x)))
        out = self.relu(self.bn2(self.conv2(out)))
        out = self.bn3(self.conv3(out))
        if self.downsample is not None:
            identity = self.downsample(x)
        out += identity
        return self.relu(out)


class ResNet50Backbone(nn.Module):
    def __init__(self):
        super().__init__()
        self.inplanes = 64
        self.conv1 = nn.Conv2d(3, 64, 7, stride=2, padding=3, bias=False)
        self.bn1 = nn.BatchNorm2d(64)
        self.relu = nn.ReLU(inplace=True)
        self.maxpool = nn.MaxPool2d(3, stride=2, padding=1)
        self.layer1 = self._make_layer(64, 3)
        self.layer2 = self._make_layer(128, 4, stride=2)
        self.layer3 = self._make_layer(256, 6, stride=2)
        self.layer4 = self._make_layer(512, 3, stride=2)
        self.avgpool = nn.AdaptiveAvgPool2d(1)

    def _make_layer(self, planes, blocks, stride=1):
        downsample = None
        if stride != 1 or self.inplanes != planes * 4:
            downsample = nn.Sequential(
                nn.Conv2d(self.inplanes, planes * 4, 1, stride=stride, bias=False),
                nn.BatchNorm2d(planes * 4),
            )
        layers = [_Bottleneck(self.inplanes, planes, stride, downsample)]
        self.inplanes = planes * 4
        for _ in range(1, blocks):
            layers.append(_Bottleneck(self.inplanes, planes))
        return nn.Sequential(*layers)

    def forward(self, x):
        x = self.maxpool(self.relu(self.bn1(self.conv1(x))))
        x = self.layer4(self.layer3(self.layer2(self.layer1(x))))
        return self.avgpool(x).flatten(1)


class ResnetEncoder(nn.Module):
    """Matches vendor/DECA/decalib/models/encoders.py exactly."""

    def __init__(self, outsize, last_op=None):
        super().__init__()
        self.encoder = ResNet50Backbone()
        self.layers = nn.Sequential(
            nn.Linear(2048, 1024),
            nn.ReLU(),
            nn.Linear(1024, outsize),
        )
        self.last_op = last_op

    def forward(self, x):
        features = self.encoder(x)
        parameters = self.layers(features)
        if self.last_op:
            parameters = self.last_op(parameters)
        return parameters


class DecaCoarseExporter(BaseExporter):
    name = "deca_coarse"
    # DECA n_param = 100(shape) + 50(tex) + 50(exp) + 6(pose) + 3(cam) + 27(light) = 236
    N_PARAM = 236
    variant = "r50"  # default; overridden by notebook Cell 3 from registry entry

    def preflight(self) -> bool:
        variant = self.variant
        if variant == "mbv2":
            # Primary path includes FLAME/ subdirectory
            self._ckpt = self.cfg.weights_root / "deca" / "FLAME" / "flame_mbv2_coarse.pth"
            if not self._ckpt.exists():
                # Fallback: check without FLAME/ subdirectory
                self._ckpt = self.cfg.weights_root / "deca" / "flame_mbv2_coarse.pth"
        else:
            self._ckpt = self.cfg.weights_root / "deca" / "deca_model.tar"
        return self._weight_check(self._ckpt, f"DECA coarse ({variant})")

    def load_model(self):
        ckpt = torch.load(self._ckpt, map_location="cpu", weights_only=False)

        # deca_model.tar stores keys under 'E_flame'
        # flame_mbv2_coarse.pth / flame_res50_coarse.pth store under 'state_dict'
        if isinstance(ckpt, dict) and "E_flame" in ckpt:
            sd = ckpt["E_flame"]
        elif isinstance(ckpt, dict) and "state_dict" in ckpt:
            sd = ckpt["state_dict"]
        else:
            sd = ckpt

        # Strip prefix for R50 variant: coarse_encoder.* → encoder.*
        if self.variant != 'mbv2' and any(k.startswith("coarse_encoder.") for k in sd.keys()):
            sd = {k.replace("coarse_encoder.", "encoder.", 1): v for k, v in sd.items()}

        if self.variant == 'mbv2':
            import torchvision.models as models

            class MBV2Encoder(torch.nn.Module):
                def __init__(self, outsize=236):
                    super().__init__()
                    backbone = models.mobilenet_v2(weights=None)
                    self.features = backbone.features
                    self.pool = torch.nn.AdaptiveAvgPool2d(1)
                    # 2-layer head matching checkpoint: coarse_layers.0 + coarse_layers.2
                    self.coarse_layers = nn.Sequential(
                        nn.Linear(1280, 640),
                        nn.ReLU(),
                        nn.Linear(640, outsize),
                    )

                def forward(self, x):
                    x = self.features(x)
                    x = self.pool(x).flatten(1)
                    return self.coarse_layers(x)

            self.model = MBV2Encoder(outsize=self.N_PARAM)
            # Checkpoint uses coarse_encoder.features → features, coarse_layers → coarse_layers
            # Only strip coarse_encoder. prefix, keep coarse_layers as-is
            if any(k.startswith("coarse_encoder.") for k in sd.keys()):
                sd = {k.removeprefix("coarse_encoder."): v for k, v in sd.items()}
        else:
            self.model = ResnetEncoder(outsize=self.N_PARAM)

        safe_load_state_dict(self.model, sd, "deca_coarse")
        self.model.eval()
        return self.model

    # Standard FLAME parameter layout for the 236-dim output vector
    FLAME_PARAM_LAYOUT = {
        "shape": [0, 100], "tex": [100, 150], "expr": [150, 200],
        "pose": [200, 206], "cam": [206, 209], "light": [209, 236],
    }

    def export_onnx(self) -> list[Path]:
        variant = self.variant
        out_path = self.output_path(f"deca_coarse_{variant}.onnx")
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
