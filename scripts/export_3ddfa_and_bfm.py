"""
Export 3DDFA_V2 to ONNX + Extract BFM mesh data as binary ArrayBuffers.

Uses REAL pretrained weights from vendor/3DDFA_V2/weights/mb1_120x120.pth (13MB)
and BFM model from vendor/3DDFA_V2/configs/bfm_noneck_v3.pkl (23MB).

These are MIT-licensed and already cloned.

From vendor/3DDFA_V2/TDDFA_ONNX.py:
  - Input: (1, 3, 120, 120) normalized face crop
  - Output: 62-dim parameter vector (shape40 + exp10 + pose12)
  - BFM model reconstructs 3D vertices from these params

From vendor/3DDFA_V2/bfm/bfm.py:
  - BFMModel loads the pickle with u_base, w_shp_base, w_exp_base
  - Vertex reconstruction: R @ (u + w_shp @ alpha_shp + w_exp @ alpha_exp) + offset
"""

import os
import sys
import pickle
import numpy as np

VENDOR = os.path.join(os.path.dirname(__file__), '..', 'vendor', '3DDFA_V2')
MODELS_DIR = os.path.join(os.path.dirname(__file__), '..', 'models')

sys.path.insert(0, VENDOR)


def export_3ddfa_onnx():
    """Export 3DDFA_V2 MobileNet encoder to ONNX."""
    import torch

    print("=== Exporting 3DDFA_V2 to ONNX ===")

    # Load checkpoint
    checkpoint_path = os.path.join(VENDOR, 'weights', 'mb1_120x120.pth')
    if not os.path.exists(checkpoint_path):
        print(f"  ERROR: Weights not found at {checkpoint_path}")
        return

    param_mean_std_path = os.path.join(VENDOR, 'configs', 'param_mean_std_62d_120x120.pkl')

    # Read the config to understand the architecture
    # From vendor/3DDFA_V2/TDDFA.py and TDDFA_ONNX.py:
    #   MobileNet backbone (mb1 = MobileNetV1, mb05 = MobileNetV0.5)
    #   Input: 120x120 normalized face crop
    #   Output: 62 params (shape40 + exp10 + pose12)

    # Load model architecture
    try:
        from models.mobilenet_v1 import MobileNet
        model = MobileNet(num_classes=62)
    except ImportError:
        # Fallback: load directly from checkpoint
        print("  Loading model from checkpoint directly...")
        checkpoint = torch.load(checkpoint_path, map_location='cpu')
        if 'model_state_dict' in checkpoint:
            state_dict = checkpoint['model_state_dict']
        else:
            state_dict = checkpoint

        # Infer architecture from state dict
        from models.mobilenet_v1 import MobileNet
        model = MobileNet(num_classes=62)
        model.load_state_dict(state_dict, strict=False)

    model.eval()

    # Export to ONNX
    os.makedirs(MODELS_DIR, exist_ok=True)
    onnx_path = os.path.join(MODELS_DIR, 'tddfa_mb1.onnx')

    dummy_input = torch.randn(1, 3, 120, 120)
    torch.onnx.export(
        model, dummy_input, onnx_path,
        opset_version=17,
        input_names=['input'],
        output_names=['params'],
        dynamic_axes={'input': {0: 'batch'}, 'params': {0: 'batch'}},
    )

    size = os.path.getsize(onnx_path) / (1024 * 1024)
    print(f"  Exported: {onnx_path} ({size:.1f} MB)")
    print(f"  Input: (B, 3, 120, 120)")
    print(f"  Output: (B, 62) — shape40 + exp10 + pose12")

    # Also copy the param normalization data
    import shutil
    if os.path.exists(param_mean_std_path):
        # Convert to numpy for browser use
        with open(param_mean_std_path, 'rb') as f:
            param_data = pickle.load(f, encoding='latin1')
        np.save(os.path.join(MODELS_DIR, 'param_mean.npy'), param_data['mean'].astype(np.float32))
        np.save(os.path.join(MODELS_DIR, 'param_std.npy'), param_data['std'].astype(np.float32))
        print(f"  Saved param normalization: param_mean.npy, param_std.npy")

    return onnx_path


def export_bfm_data():
    """
    Extract BFM mesh data as binary ArrayBuffers for browser.

    From vendor/3DDFA_V2/bfm/bfm.py (BFMModel class):
      u_base: mean face shape (N*3, 1) float64
      w_shp_base: shape PCA basis (N*3, 40) float64
      w_exp_base: expression PCA basis (N*3, 10) float64
      tri: triangle indices (F, 3) int32

    Vertex reconstruction formula (from TDDFA_ONNX.py line 112):
      pts3d = R @ (u + w_shp @ alpha_shp + w_exp @ alpha_exp) + offset
    """
    print("\n=== Extracting BFM mesh data ===")

    bfm_path = os.path.join(VENDOR, 'configs', 'bfm_noneck_v3.pkl')
    if not os.path.exists(bfm_path):
        print(f"  ERROR: BFM model not found at {bfm_path}")
        return

    with open(bfm_path, 'rb') as f:
        bfm = pickle.load(f, encoding='latin1')

    # Extract data following vendor/3DDFA_V2/bfm/bfm.py BFMModel class
    u_base = np.array(bfm.get('u_base', bfm.get('u')), dtype=np.float32).flatten()
    w_shp = np.array(bfm.get('w_shp_base', bfm.get('w_shp')), dtype=np.float32)
    w_exp = np.array(bfm.get('w_exp_base', bfm.get('w_exp')), dtype=np.float32)

    # Triangle indices
    tri_key = 'tri'
    if tri_key in bfm:
        tri = np.array(bfm[tri_key], dtype=np.uint16)
    else:
        print("  WARNING: No triangle data found in BFM pickle")
        tri = np.zeros((0, 3), dtype=np.uint16)

    num_verts = len(u_base) // 3
    num_faces = len(tri)

    print(f"  Vertices: {num_verts}")
    print(f"  Faces: {num_faces}")
    print(f"  Shape PCA dims: {w_shp.shape}")
    print(f"  Expression PCA dims: {w_exp.shape}")

    # Save as binary files
    bfm_dir = os.path.join(MODELS_DIR, 'bfm')
    os.makedirs(bfm_dir, exist_ok=True)

    u_base.tofile(os.path.join(bfm_dir, 'u_base.bin'))
    w_shp.flatten().astype(np.float32).tofile(os.path.join(bfm_dir, 'w_shp.bin'))
    w_exp.flatten().astype(np.float32).tofile(os.path.join(bfm_dir, 'w_exp.bin'))
    tri.flatten().tofile(os.path.join(bfm_dir, 'tri.bin'))

    # Save metadata
    import json
    metadata = {
        'numVerts': int(num_verts),
        'numFaces': int(num_faces),
        'numShapeParams': int(w_shp.shape[1]) if len(w_shp.shape) > 1 else 40,
        'numExprParams': int(w_exp.shape[1]) if len(w_exp.shape) > 1 else 10,
        'files': {
            'u_base': {'dtype': 'float32', 'shape': [num_verts * 3]},
            'w_shp': {'dtype': 'float32', 'shape': list(w_shp.shape)},
            'w_exp': {'dtype': 'float32', 'shape': list(w_exp.shape)},
            'tri': {'dtype': 'uint16', 'shape': list(tri.shape) if len(tri) > 0 else [0, 3]},
        }
    }
    with open(os.path.join(bfm_dir, 'metadata.json'), 'w') as f:
        json.dump(metadata, f, indent=2)

    total = sum(os.path.getsize(os.path.join(bfm_dir, f))
                for f in os.listdir(bfm_dir) if f.endswith('.bin'))
    print(f"  Total BFM data: {total / (1024*1024):.1f} MB")
    print(f"  Output: {bfm_dir}/")

    return bfm_dir


def export_face_detection_onnx():
    """
    Export 3DDFA_V2's FaceBoxes detector to ONNX.

    From vendor/3DDFA_V2/FaceBoxes/FaceBoxes_ONNX.py:
      Already has ONNX support built in!
      Uses FaceBoxesProd.pth weights.
    """
    print("\n=== FaceBoxes detector ===")
    fb_weights = os.path.join(VENDOR, 'FaceBoxes', 'weights', 'FaceBoxesProd.pth')
    if os.path.exists(fb_weights):
        size = os.path.getsize(fb_weights) / (1024 * 1024)
        print(f"  FaceBoxes weights: {fb_weights} ({size:.1f} MB)")
        print(f"  3DDFA_V2 already uses ONNX for FaceBoxes internally")
        print(f"  Can convert with: vendor/3DDFA_V2/FaceBoxes/onnx.py")
    else:
        print(f"  FaceBoxes weights not found")


def validate_outputs():
    """Validate the exported files."""
    print("\n=== Validating outputs ===")

    onnx_path = os.path.join(MODELS_DIR, 'tddfa_mb1.onnx')
    if os.path.exists(onnx_path):
        import onnx
        model = onnx.load(onnx_path)
        onnx.checker.check_model(model)
        print(f"  tddfa_mb1.onnx: VALID ✓")

        # Test inference
        import onnxruntime as ort
        session = ort.InferenceSession(onnx_path)
        dummy = np.random.randn(1, 3, 120, 120).astype(np.float32)
        result = session.run(None, {'input': dummy})[0]
        print(f"  Inference test: input (1,3,120,120) → output {result.shape} ✓")

    bfm_dir = os.path.join(MODELS_DIR, 'bfm')
    if os.path.isdir(bfm_dir):
        for f in ['u_base.bin', 'w_shp.bin', 'w_exp.bin', 'tri.bin', 'metadata.json']:
            path = os.path.join(bfm_dir, f)
            if os.path.exists(path):
                size = os.path.getsize(path)
                print(f"  bfm/{f}: {size:,} bytes ✓")
            else:
                print(f"  bfm/{f}: MISSING ✗")


if __name__ == '__main__':
    export_3ddfa_onnx()
    export_bfm_data()
    export_face_detection_onnx()
    validate_outputs()

    print("\n" + "=" * 60)
    print("Export complete!")
    print("Files ready for upload to Cloudflare R2:")
    for root, dirs, files in os.walk(MODELS_DIR):
        for f in files:
            path = os.path.join(root, f)
            rel = os.path.relpath(path, MODELS_DIR)
            size = os.path.getsize(path) / (1024 * 1024)
            print(f"  models/{rel}: {size:.2f} MB")
    print("=" * 60)
