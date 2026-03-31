"""
DECA Detail Exporter — Split into encoder AND decoder.

From vendor/DECA/decalib/deca.py:
  E_detail = ResnetEncoder(outsize=n_detail)           → 128-dim detail code
  D_detail = Generator(latent_dim=n_detail+n_cond, out_channels=1, out_scale=max_z)
           where n_cond = n_exp + 3 (exp + jaw pose)

Generator (from vendor/DECA/decalib/models/decoders.py):
  Linear(latent_dim, 128*8*8) → reshape → 5× [BN→Upsample→Conv→BN→LeakyReLU] → Conv→Tanh * out_scale
  Output: (1, 1, 256, 256) displacement map

Exports:
  deca_detail_encoder.onnx: (1,3,224,224) → (1,128)
  deca_detail_decoder.onnx: (1,181) → (1,1,256,256)   [181 = 128 detail + 50 exp + 3 jaw]
"""
from pathlib import Path

import torch
import torch.nn as nn

from scripts.export.exporters import BaseExporter
from scripts.export.exporters.deca_coarse import ResnetEncoder
from scripts.export.utils.model_loading import safe_load_state_dict


class DetailGenerator(nn.Module):
    """Matches vendor/DECA/decalib/models/decoders.py Generator."""

    def __init__(self, latent_dim=181, out_channels=1, out_scale=0.01, sample_mode="bilinear"):
        super().__init__()
        self.out_scale = out_scale
        self.init_size = 32 // 4  # 8
        self.l1 = nn.Sequential(nn.Linear(latent_dim, 128 * self.init_size ** 2))
        self.conv_blocks = nn.Sequential(
            nn.BatchNorm2d(128),
            nn.Upsample(scale_factor=2, mode=sample_mode),  # 16
            nn.Conv2d(128, 128, 3, stride=1, padding=1),
            nn.BatchNorm2d(128, 0.8),
            nn.LeakyReLU(0.2, inplace=True),
            nn.Upsample(scale_factor=2, mode=sample_mode),  # 32
            nn.Conv2d(128, 64, 3, stride=1, padding=1),
            nn.BatchNorm2d(64, 0.8),
            nn.LeakyReLU(0.2, inplace=True),
            nn.Upsample(scale_factor=2, mode=sample_mode),  # 64
            nn.Conv2d(64, 64, 3, stride=1, padding=1),
            nn.BatchNorm2d(64, 0.8),
            nn.LeakyReLU(0.2, inplace=True),
            nn.Upsample(scale_factor=2, mode=sample_mode),  # 128
            nn.Conv2d(64, 32, 3, stride=1, padding=1),
            nn.BatchNorm2d(32, 0.8),
            nn.LeakyReLU(0.2, inplace=True),
            nn.Upsample(scale_factor=2, mode=sample_mode),  # 256
            nn.Conv2d(32, 16, 3, stride=1, padding=1),
            nn.BatchNorm2d(16, 0.8),
            nn.LeakyReLU(0.2, inplace=True),
            nn.Conv2d(16, out_channels, 3, stride=1, padding=1),
            nn.Tanh(),
        )

    def forward(self, noise):
        out = self.l1(noise)
        out = out.view(out.shape[0], 128, self.init_size, self.init_size)
        img = self.conv_blocks(out)
        return img * self.out_scale


class DecaDetailExporter(BaseExporter):
    name = "deca_detail"
    N_DETAIL = 128
    N_EXP = 50
    N_COND = N_EXP + 3  # exp + jaw pose = 53
    LATENT_DIM = N_DETAIL + N_COND  # 181

    def preflight(self) -> bool:
        self._ckpt = self.cfg.weights_root / "deca" / "deca_model.tar"
        return self._weight_check(self._ckpt, "DECA detail checkpoint")

    def load_model(self):
        ckpt = torch.load(self._ckpt, map_location="cpu", weights_only=False)

        # Encoder: E_detail
        self.encoder = ResnetEncoder(outsize=self.N_DETAIL)
        if "E_detail" in ckpt:
            safe_load_state_dict(self.encoder, ckpt["E_detail"], "deca_detail_encoder")
        self.encoder.eval()

        # Decoder: D_detail
        self.decoder = DetailGenerator(
            latent_dim=self.LATENT_DIM,
            out_channels=1,
            out_scale=0.01,
            sample_mode="bilinear",
        )
        if "D_detail" in ckpt:
            safe_load_state_dict(self.decoder, ckpt["D_detail"], "deca_detail_decoder")
        self.decoder.eval()

        return {"encoder": self.encoder, "decoder": self.decoder}

    def export_onnx(self) -> list[Path]:
        outputs = []

        # --- Encoder ---
        enc_path = self.output_path("deca_detail_encoder.onnx")
        dummy_img = torch.randn(1, 3, 224, 224)
        torch.onnx.export(
            self.encoder,
            dummy_img,
            str(enc_path),
            opset_version=self.cfg.onnx_opset,
            input_names=["image"],
            output_names=["detail_code"],
            dynamic_axes={"image": {0: "batch"}, "detail_code": {0: "batch"}},
        )
        self.validate_onnx(enc_path)
        outputs.append(enc_path)

        # --- Decoder ---
        dec_path = self.output_path("deca_detail_decoder.onnx")
        dummy_latent = torch.randn(1, self.LATENT_DIM)
        try:
            torch.onnx.export(
                self.decoder,
                dummy_latent,
                str(dec_path),
                opset_version=self.cfg.onnx_opset,
                input_names=["latent"],
                output_names=["displacement_map"],
                dynamic_axes={"latent": {0: "batch"}, "displacement_map": {0: "batch"}},
            )
            self.validate_onnx(dec_path)
            outputs.append(dec_path)
        except Exception as e:
            print(f"  [WARN] D_detail export failed (Upsample may not be fully supported): {e}")

        return outputs
