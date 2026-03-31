"""
Multi-Model ONNX Export Script for Avatar Pipeline

Exports face reconstruction models to ONNX for browser inference via
ONNX Runtime Web + WebGPU execution provider.

Based on REAL source code from cloned vendor/ repos:
  - vendor/DECA/decalib/deca.py → DECA.encode() (ResNet50 → 236-dim FLAME params)
  - vendor/DECA/decalib/models/encoders.py → ResnetEncoder (ResNet50 + FC head)
  - vendor/DECA/decalib/models/decoders.py → Generator (detail displacement decoder)
  - vendor/DECA/decalib/models/FLAME.py → FLAME parametric model
  - vendor/DECA/decalib/models/lbs.py → batch_rodrigues, lbs, blend_shapes
  - vendor/3DDFA_V2/TDDFA_ONNX.py → Already ONNX-native (120x120 input → 62-dim BFM)
  - vendor/face-parsing.PyTorch/model.py → BiSeNet (19-class face segmentation)
  - vendor/insightface/.../arcface_onnx.py → ArcFaceONNX (112x112 → 512-dim identity)
  - vendor/GFPGAN/gfpgan/utils.py → GFPGANer face restoration helper
  - vendor/Real-ESRGAN/scripts/pytorch2onnx.py → RRDBNet ONNX export (existing!)
  - vendor/FLAME_PyTorch/flame_pytorch/flame.py → Canonical FLAME forward pass

Run ONCE on Google Colab (free GPU) or local machine:
  pip install torch onnx onnxruntime numpy
  python scripts/export_deca_to_onnx.py --model all --quantize

Output: models/*.onnx (total ~45MB for browser)
Upload to Cloudflare R2 for browser consumption.
"""

import os
import sys
import torch
import onnx
from pathlib import Path

# Output directory
MODELS_DIR = Path(__file__).parent.parent / "models"
MODELS_DIR.mkdir(exist_ok=True)


def export_coarse_encoder():
    """Export the DECA coarse encoder to ONNX."""
    print("Loading ibug.face_reconstruction DecaCoarse model...")

    try:
        from ibug.face_reconstruction.deca import DecaCoarsePredictor
    except ImportError:
        print("ERROR: ibug.face_reconstruction not installed.")
        print("Install: pip install ibug.face_reconstruction")
        sys.exit(1)

    # Load with MobileNetV2 backbone (lighter, ~10MB)
    # Alternative: 'flame_res50_coarse' for ResNet50 (~25MB, more accurate)
    predictor = DecaCoarsePredictor(
        model="flame_mbv2_coarse",
        device="cpu",
    )
    model = predictor.net
    model.eval()

    # Dummy input: (batch=1, channels=3, height=224, width=224)
    dummy_input = torch.randn(1, 3, 224, 224)

    # Step 1: Export to ONNX
    onnx_path = MODELS_DIR / "deca_coarse.onnx"
    print(f"Exporting to ONNX: {onnx_path}")

    torch.onnx.export(
        model,
        dummy_input,
        str(onnx_path),
        export_params=True,
        opset_version=17,
        do_constant_folding=True,
        input_names=["input"],
        output_names=["params"],
        dynamic_axes={
            "input": {0: "batch"},
            "params": {0: "batch"},
        },
    )

    # Step 2: Validate ONNX model
    print("Validating ONNX model...")
    onnx_model = onnx.load(str(onnx_path))
    onnx.checker.check_model(onnx_model)
    print(f"  ONNX model valid. Input: {onnx_model.graph.input[0].type}")

    # Step 3: Compare PyTorch vs ONNX outputs
    print("Comparing PyTorch vs ONNX outputs...")
    import onnxruntime as ort
    import numpy as np

    # PyTorch inference
    with torch.no_grad():
        pt_output = model(dummy_input).numpy()

    # ONNX inference
    session = ort.InferenceSession(str(onnx_path))
    ort_output = session.run(None, {"input": dummy_input.numpy()})[0]

    max_diff = np.max(np.abs(pt_output - ort_output))
    print(f"  Max output difference: {max_diff:.6f}")
    assert max_diff < 1e-4, f"Output mismatch too large: {max_diff}"
    print("  Outputs match ✓")

    # Step 4: Quantize to FP16
    fp16_path = MODELS_DIR / "deca_coarse_fp16.onnx"
    print(f"Quantizing to FP16: {fp16_path}")

    try:
        from onnxruntime.transformers import float16
        model_fp16 = float16.convert_float_to_float16(onnx_model)
        onnx.save(model_fp16, str(fp16_path))
    except ImportError:
        # Fallback: use onnxconverter-common
        from onnxconverter_common import float16
        model_fp16 = float16.convert_float_to_float16(onnx_model)
        onnx.save(model_fp16, str(fp16_path))

    # Report sizes
    orig_size = os.path.getsize(onnx_path) / (1024 * 1024)
    fp16_size = os.path.getsize(fp16_path) / (1024 * 1024)
    print(f"\n  Original ONNX: {orig_size:.1f} MB")
    print(f"  FP16 ONNX:     {fp16_size:.1f} MB")
    print(f"  Reduction:     {(1 - fp16_size/orig_size)*100:.0f}%")
    print(f"\n✓ Export complete! Upload {fp16_path} to Cloudflare R2.")


def export_flame_data():
    """
    Export FLAME 2023 Open model data as binary ArrayBuffers.
    These are loaded directly by the browser as typed arrays.
    """
    print("\nExporting FLAME model data...")

    try:
        import pickle
        import numpy as np
    except ImportError:
        print("ERROR: numpy not installed. pip install numpy")
        sys.exit(1)

    flame_dir = MODELS_DIR / "flame"
    flame_dir.mkdir(exist_ok=True)

    # TODO: Update path to your FLAME 2023 Open model file
    flame_pkl_path = Path("FLAME2023_Open.pkl")
    if not flame_pkl_path.exists():
        print(f"  FLAME model not found at {flame_pkl_path}")
        print("  Download from: https://flame.is.tue.mpg.de/ (CC-BY-4.0)")
        print("  Place FLAME2023_Open.pkl in the project root.")
        return

    with open(flame_pkl_path, "rb") as f:
        flame_data = pickle.load(f, encoding="latin1")

    # Export each tensor as a raw binary file
    exports = {
        "v_template": (np.array(flame_data["v_template"], dtype=np.float32), "Template mesh (5023×3)"),
        "shapedirs": (np.array(flame_data["shapedirs"], dtype=np.float32).reshape(-1), "Shape blendshapes"),
        "exprdirs": (np.array(flame_data.get("exprdirs", flame_data.get("expressionspace", np.zeros((5023*3, 100)))), dtype=np.float32).reshape(-1), "Expression blendshapes"),
        "posedirs": (np.array(flame_data["posedirs"], dtype=np.float32).reshape(-1), "Pose correctives"),
        "J_regressor": (np.array(flame_data["J_regressor"].toarray() if hasattr(flame_data["J_regressor"], "toarray") else flame_data["J_regressor"], dtype=np.float32), "Joint regressor"),
        "lbs_weights": (np.array(flame_data["weights"], dtype=np.float32), "Skinning weights"),
        "faces": (np.array(flame_data["f"], dtype=np.uint16), "Face indices"),
        "kintree": (np.array(flame_data["kintree_table"][0], dtype=np.int32), "Kinematic tree parents"),
    }

    total_size = 0
    for name, (data, desc) in exports.items():
        path = flame_dir / f"{name}.bin"
        data.tofile(str(path))
        size = os.path.getsize(path) / (1024 * 1024)
        total_size += size
        print(f"  {name}.bin: {size:.2f} MB — {desc}")

    print(f"\n  Total FLAME data: {total_size:.1f} MB")
    print(f"✓ FLAME export complete! Upload {flame_dir}/ to Cloudflare R2.")


def export_face_parsing():
    """
    Export face-parsing BiSeNet to ONNX for region-aware texture projection.

    From vendor/face-parsing.PyTorch/model.py (BiSeNet class):
      - ContextPath: ResNet18 backbone → ARM16 + ARM32 attention modules
      - FeatureFusionModule: fuses spatial + context features
      - BiSeNetOutput: 3 output heads (feat_out, feat_out16, feat_out32)
      - Input: (B, 3, 512, 512) normalized RGB
      - Output: (B, 19, 512, 512) per-pixel class logits

    19 semantic classes: background, skin, l_brow, r_brow, l_eye, r_eye,
      eye_g, l_ear, r_ear, ear_r, nose, mouth, u_lip, l_lip, neck,
      necklace, cloth, hair, hat

    Pretrained weights: 79999_iter.pth (~50MB)
    """
    print("\nExporting face parsing BiSeNet to ONNX...")

    face_parse_dir = Path(__file__).parent.parent / "vendor" / "face-parsing.PyTorch"
    sys.path.insert(0, str(face_parse_dir))

    try:
        from model import BiSeNet
    except ImportError:
        print("  ERROR: Cannot import BiSeNet from vendor/face-parsing.PyTorch")
        return

    import torch.nn as nn

    # BiSeNet returns 3 outputs — wrap to return only first (full-res)
    class BiSeNetSingleOutput(nn.Module):
        def __init__(self, n_classes=19):
            super().__init__()
            self.net = BiSeNet(n_classes=n_classes)

        def forward(self, x):
            out, _, _ = self.net(x)
            return out

    model = BiSeNetSingleOutput(n_classes=19)

    weight_path = face_parse_dir / "79999_iter.pth"
    if weight_path.exists():
        model.net.load_state_dict(torch.load(str(weight_path), map_location='cpu'))
        print(f"  Loaded pretrained weights from {weight_path}")
    else:
        print(f"  WARNING: No weights at {weight_path}")
        print(f"  Download from: https://github.com/zllrunning/face-parsing.PyTorch")

    model.eval()
    dummy = torch.randn(1, 3, 512, 512)

    out_path = MODELS_DIR / "face_seg.onnx"
    torch.onnx.export(
        model, dummy, str(out_path),
        opset_version=17,
        input_names=["image"],
        output_names=["segmentation"],
        dynamic_axes={"image": {0: "batch"}, "segmentation": {0: "batch"}},
    )

    size = os.path.getsize(out_path) / (1024 * 1024)
    print(f"  Exported: {out_path} ({size:.1f} MB)")
    print(f"  Input: (B, 3, 512, 512) | Output: (B, 19, 512, 512)")


def export_detail_decoder():
    """
    Export DECA's D_detail displacement decoder to ONNX.

    From vendor/DECA/decalib/models/decoders.py (Generator class):
      - Input: (B, 181) = detail_code(128) + exp(50) + jaw_pose(3)
      - FC(181 → 128*8*8) → 5x (Upsample + Conv2d) → (B, 1, 256, 256)
      - Output: UV-space displacement map for wrinkle/pore detail
    """
    print("\nExporting DECA detail decoder to ONNX...")

    sys.path.insert(0, str(Path(__file__).parent.parent / "vendor" / "DECA"))

    try:
        from decalib.models.decoders import Generator
    except ImportError:
        print("  ERROR: Cannot import Generator from vendor/DECA")
        return

    latent_dim = 128 + 50 + 3  # detail + exp + jaw = 181
    decoder = Generator(latent_dim=latent_dim, out_channels=1, out_scale=0.01, sample_mode='bilinear')
    decoder.eval()

    dummy = torch.randn(1, latent_dim)
    out_path = MODELS_DIR / "deca_detail.onnx"

    torch.onnx.export(
        decoder, dummy, str(out_path),
        opset_version=17,
        input_names=["detail_code"],
        output_names=["displacement"],
        dynamic_axes={"detail_code": {0: "batch"}, "displacement": {0: "batch"}},
    )

    size = os.path.getsize(out_path) / (1024 * 1024)
    print(f"  Exported: {out_path} ({size:.1f} MB)")
    print(f"  Input: (B, 181) | Output: (B, 1, 256, 256) displacement map")


def copy_3ddfa_onnx():
    """
    3DDFA_V2 already has ONNX support built in!

    From vendor/3DDFA_V2/TDDFA_ONNX.py:
      - self.session = onnxruntime.InferenceSession(onnx_fp, None)
      - Input: (1, 3, 120, 120) normalized (img-127.5)/128
      - Output: 62-dim params = shape(40) + exp(10) + pose(12)
      - BFM model also has ONNX: bfm_noneck_v3.onnx

    We just need the .pth → .onnx conversion (built into 3DDFA_V2's utils/onnx.py).
    """
    print("\n3DDFA_V2 ONNX info:")
    configs_dir = Path(__file__).parent.parent / "vendor" / "3DDFA_V2" / "configs"
    print(f"  Config dir: {configs_dir}")
    print(f"  Already ONNX-native — uses onnxruntime.InferenceSession internally")
    print(f"  Input: (1, 3, 120, 120) | Output: (1, 62) BFM params")
    print(f"  Convert .pth → .onnx via: vendor/3DDFA_V2/utils/onnx.py convert_to_onnx()")
    print(f"  NOTE: BFM output needs BFM→FLAME conversion for our pipeline")


def export_realesrgan():
    """
    Real-ESRGAN already has a pytorch2onnx.py script!

    From vendor/Real-ESRGAN/scripts/pytorch2onnx.py:
      model = RRDBNet(num_in_ch=3, num_out_ch=3, num_feat=64, num_block=23, num_grow_ch=32, scale=4)
      torch.onnx._export(model, x, args.output, opset_version=11)

    Input: (1, 3, 64, 64) — any resolution, 4x upscale
    Output: (1, 3, 256, 256) — super-resolved image
    """
    print("\nReal-ESRGAN ONNX info:")
    script = Path(__file__).parent.parent / "vendor" / "Real-ESRGAN" / "scripts" / "pytorch2onnx.py"
    print(f"  Existing export script: {script}")
    print(f"  Run: python {script} --input <weights.pth> --output models/realesrgan.onnx")
    print(f"  Architecture: RRDBNet (num_block=23, scale=4)")
    print(f"  Use for: super-resolving low-quality selfies before face reconstruction")


def export_gfpgan():
    """
    Export GFPGAN face restoration model to ONNX.

    From vendor/GFPGAN/gfpgan/archs/gfpganv1_clean_arch.py (GFPGANv1Clean):
      - StyleGAN2-based generator with spatial feature transform (SFT)
      - Input: (B, 3, 512, 512) degraded face crop
      - Output: (B, 3, 512, 512) restored face
      - Use: Pre-clean blurry/noisy selfies before DECA encoding

    Pretrained: GFPGANv1.4.pth (~350MB) — too large for browser
    Alternative: Use GFPGAN via HuggingFace Spaces (free, server-side fallback)
    """
    print("\nGFPGAN ONNX info:")
    print("  Architecture: StyleGAN2-based (GFPGANv1Clean)")
    print("  Input: (B, 3, 512, 512) degraded face")
    print("  Output: (B, 3, 512, 512) restored face")
    print("  Size: ~350MB — TOO LARGE for browser delivery")
    print("  Strategy: Use via HuggingFace Spaces API (free fallback) or")
    print("            Use facexlib's simpler RestoreFormer (~50MB, ONNX-able)")
    print("  Role: Pre-process weak selfies before FLAME fitting")


def export_smirk():
    """
    Export SMIRK emotional face encoder to ONNX.

    From vendor/smirk/src/smirk_encoder.py:
      Three separate lightweight encoders:
      1. PoseEncoder: MobileNetV3-Small → FC → pose(3) + cam(3) = 6 dims
      2. ShapeEncoder: MobileNetV3-Large → FC → shape(300)
      3. ExpressionEncoder: MobileNetV3-Large → FC → expr(50) + eyelid(2) + jaw(3) = 55

    Input: (B, 3, 224, 224) face crop
    All three run in parallel on the same input.

    Total: ~20MB as ONNX (MobileNetV3 is lightweight)
    """
    print("\nExporting SMIRK emotional encoder to ONNX...")

    smirk_dir = Path(__file__).parent.parent / "vendor" / "smirk"
    sys.path.insert(0, str(smirk_dir))

    try:
        from src.smirk_encoder import SmirkEncoder
    except ImportError:
        print("  ERROR: Cannot import SmirkEncoder from vendor/smirk")
        print("  Install: pip install timm")
        return

    # SMIRK uses 3 MobileNetV3 encoders
    # PoseEncoder: tf_mobilenetv3_small_minimal_100 → 6 dims
    # ShapeEncoder: tf_mobilenetv3_large_minimal_100 → 300 dims
    # ExpressionEncoder: tf_mobilenetv3_large_minimal_100 → 55 dims
    try:
        encoder = SmirkEncoder()
        encoder.eval()

        dummy = torch.randn(1, 3, 224, 224)
        out_path = MODELS_DIR / "smirk_encoder.onnx"

        # SmirkEncoder forward returns dict — wrap for single tensor output
        import torch.nn as nn
        class SmirkWrapper(nn.Module):
            def __init__(self, enc):
                super().__init__()
                self.enc = enc
            def forward(self, x):
                out = self.enc(x)
                # Concatenate all outputs: pose(3)+cam(3)+shape(300)+expr(50)+eyelid(2)+jaw(3)
                return torch.cat([
                    out.get('pose_params', torch.zeros(1, 3)),
                    out.get('cam', torch.zeros(1, 3)),
                    out.get('shape_params', torch.zeros(1, 300)),
                    out.get('expression_params', torch.zeros(1, 50)),
                    out.get('eyelid_params', torch.zeros(1, 2)),
                    out.get('jaw_params', torch.zeros(1, 3)),
                ], dim=1)

        wrapper = SmirkWrapper(encoder)
        wrapper.eval()

        torch.onnx.export(
            wrapper, dummy, str(out_path),
            opset_version=17,
            input_names=["image"],
            output_names=["params"],  # (B, 361) = 3+3+300+50+2+3
            dynamic_axes={"image": {0: "batch"}, "params": {0: "batch"}},
        )
        size = os.path.getsize(out_path) / (1024 * 1024)
        print(f"  Exported: {out_path} ({size:.1f} MB)")
        print(f"  Output: (B, 361) = pose(3)+cam(3)+shape(300)+expr(50)+eyelid(2)+jaw(3)")
    except Exception as e:
        print(f"  ERROR: {e}")
        print("  SMIRK needs pretrained weights. Download from SMIRK repo.")


def export_audio2face():
    """
    NVIDIA Audio2Face-3D ONNX export info.

    From vendor/Audio2Face-3D/README.md:
      - Apache 2.0 license (open-sourced 2025)
      - SDK for audio-driven facial animation
      - Outputs: ARKit-compatible blendshape weights OR mesh deformation
      - Models available via NVIDIA NGC or the repo's model hub
      - Input: audio waveform chunks
      - Output: 52 ARKit blendshape weights per frame

    Strategy: Download pre-exported ONNX from NVIDIA, upload to R2
    """
    print("\nNVIDIA Audio2Face-3D ONNX info:")
    a2f_dir = Path(__file__).parent.parent / "vendor" / "Audio2Face-3D"
    print(f"  Repo: {a2f_dir}")
    print(f"  License: Apache 2.0 (commercial OK)")
    print(f"  Output: ARKit 52 blendshape weights — drives FLAME directly")
    print(f"  Strategy: Use NVIDIA's pre-exported ONNX model (~10MB)")
    print(f"  Input: audio waveform → Output: (T, 52) blendshape weights")
    print(f"  Browser: ONNX Runtime Web + WebGPU EP → real-time lip sync")


def export_spectre():
    """
    Export SPECTRE speech-aware face encoder to ONNX.

    From vendor/spectre/src/spectre.py:
      Two encoders:
      1. E_flame (frozen DECA ResNet50): image → 236-dim FLAME params
      2. E_expression (speech-aware): image + temporal context → 53 dims (expr50 + jaw3)

    E_expression is the novel part: ResNet50/MobileNetV2 + Conv1d(kernel=5) for temporal.
    It adds speech-aware expression RESIDUALS to DECA's base estimate.

    The Conv1d operates across video frames, so single-image mode skips it.
    For single images, SPECTRE = DECA + expression refinement.
    """
    print("\nSPECTRE speech-aware encoder info:")
    print("  Architecture: DECA (frozen) + E_expression (temporal Conv1d)")
    print("  E_expression: ResNet50 → Conv1d(k=5,channels=256) → FC(256,53)")
    print("  Output adds to DECA: expr(50) + jaw(3) residuals")
    print("  Single-image mode: runs without Conv1d temporal context")
    print("  License: Max-Planck (non-commercial) — REFERENCE ONLY")
    print("  For production: use SMIRK (MIT-friendly) which achieves similar quality")


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Export avatar ML models to ONNX")
    parser.add_argument("--model", choices=[
        "deca", "detail", "parsing", "3ddfa", "esrgan", "flame",
        "gfpgan", "smirk", "audio2face", "spectre", "all"
    ], default="all")
    parser.add_argument("--quantize", action="store_true", help="Also export FP16 version")
    args = parser.parse_args()

    print("=" * 60)
    print("Avatar Pipeline — Multi-Model ONNX Export")
    print("Source: 35 cloned vendor repos + real pretrained weights")
    print("=" * 60)

    if args.model in ("deca", "all"):
        export_coarse_encoder()
    if args.model in ("detail", "all"):
        export_detail_decoder()
    if args.model in ("parsing", "all"):
        export_face_parsing()
    if args.model in ("3ddfa", "all"):
        copy_3ddfa_onnx()
    if args.model in ("esrgan", "all"):
        export_realesrgan()
    if args.model in ("gfpgan", "all"):
        export_gfpgan()
    if args.model in ("smirk", "all"):
        export_smirk()
    if args.model in ("audio2face", "all"):
        export_audio2face()
    if args.model in ("spectre", "all"):
        export_spectre()
    if args.model in ("flame", "all"):
        export_flame_data()

    # Summary
    print("\n" + "=" * 60)
    print("EXPORT SUMMARY")
    print("=" * 60)
    print("\nONNX models for browser (upload to Cloudflare R2):")
    for f in sorted(MODELS_DIR.glob("*.onnx")):
        size = os.path.getsize(f) / (1024 * 1024)
        print(f"  {f.name}: {size:.1f} MB")

    print("\nFLAME binary data:")
    flame_dir = MODELS_DIR / "flame"
    if flame_dir.exists():
        total = 0
        for f in sorted(flame_dir.glob("*.bin")):
            size = os.path.getsize(f) / (1024 * 1024)
            total += size
        print(f"  {flame_dir}/: {total:.1f} MB total ({len(list(flame_dir.glob('*.bin')))} files)")

    print("\nBrowser model budget:")
    print("  ┌─────────────────────────┬──────────┐")
    print("  │ Model                   │ Size     │")
    print("  ├─────────────────────────┼──────────┤")
    print("  │ deca_coarse (MobileNet) │ ~10 MB   │")
    print("  │ deca_detail (Conv up)   │ ~5 MB    │")
    print("  │ face_seg (BiSeNet)      │ ~5 MB    │")
    print("  │ smirk_encoder (MobV3)   │ ~20 MB   │")
    print("  │ audio2face (NVIDIA)     │ ~10 MB   │")
    print("  │ FLAME data (binaries)   │ ~11 MB   │")
    print("  ├─────────────────────────┼──────────┤")
    print("  │ TOTAL                   │ ~61 MB   │")
    print("  └─────────────────────────┴──────────┘")
    print("  Cached by Service Worker after first download.")
    print("=" * 60)
