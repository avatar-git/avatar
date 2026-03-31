"""
Export FLAME 2023 Open model data + MediaPipe embedding + masks + texture
as typed ArrayBuffers for browser.

Based on REAL source code from:
  vendor/FLAME_PyTorch/flame_pytorch/flame.py (FLAME class __init__, forward)
  vendor/DECA/decalib/models/FLAME.py (FLAME class with shapedirs concatenation)
  vendor/photometric_optimization/models/FLAME.py (FLAMETex, photometric fitting)
  vendor/BFM_to_FLAME/mesh_convert.py (BFM→FLAME vertex correspondence)
  vendor/TF_FLAME/fit_3D_landmarks.py (landmark-based fitting, L-BFGS-B)
  vendor/flame_to_flame_open_converter/core/conversion.py (FLAME→Open expression mapping)

Pickle structure verified from FLAME_PyTorch source (5 joints, flat kinematic tree):
  v_template:    (5023, 3)     Mean template mesh vertices
  shapedirs:     (5023, 3, 400) Shape+expr blend shapes (300 shape + 100 expression)
  posedirs:      (5023, 3, 36)  Pose-dependent blend shapes (4 joints × 9 rotation elements)
  J_regressor:   (5, 5023)      Joint regressor (root, neck, jaw, left_eye, right_eye)
  weights:       (5023, 5)      LBS skinning weights
  kintree_table: (2, 5)         Kinematic tree; parents = [-1, 0, 0, 0, 0]
  f:             (9976, 3)      Triangle face indices

MediaPipe embedding (from mediapipe_landmark_embedding.npz):
  lmk_face_idx:    (105,) uint32  — FLAME triangle per landmark
  lmk_b_coords:    (105, 3) float64 — barycentric weights
  landmark_indices: (105,) int64 — MediaPipe vertex indices

FLAME_masks.pkl: vertex index sets for face regions (face, lips, nose, eyes, neck, etc.)

FLAME_texture.npz: PCA texture model (mean + tex_dir) for albedo generation.
  Used by photometric_optimization/models/FLAME.py FLAMETex class:
    texture = mean + tex_params @ tex_dir^T

Usage:
  python scripts/export_flame_data.py \\
    --flame-path models/flame_raw/FLAME2023Open/flame2023_Open.pkl \\
    --mediapipe-path models/flame_raw/mediapipe_landmark_embedding/mediapipe_landmark_embedding.npz \\
    --masks-path models/flame_raw/FLAME_masks/FLAME_masks.pkl \\
    --texture-path models/flame_raw/TextureSpace/FLAME_texture.npz \\
    --output models/flame/

Requires: numpy, scipy (for sparse J_regressor). No PyTorch needed.
"""

import argparse
import json
import os
import pickle
import numpy as np
from pathlib import Path


def load_flame_pkl(path: str) -> dict:
    """Load FLAME .pkl, handling chumpy/numpy arrays.

    Reference: vendor/FLAME_PyTorch/flame_pytorch/flame.py lines 46-47:
      with open(config.flame_model_path, 'rb') as f:
        self.flame_model = Struct(**pickle.load(f, encoding='latin1'))
    """
    with open(path, 'rb') as f:
        data = pickle.load(f, encoding='latin1')
    # Convert chumpy objects to numpy if present
    result = {}
    for key, val in data.items():
        if hasattr(val, 'r'):  # chumpy array
            result[key] = np.array(val.r)
        elif isinstance(val, np.ndarray):
            result[key] = val
        else:
            result[key] = val
    return result


def save_bin(path: Path, arr: np.ndarray):
    """Save numpy array as raw binary file."""
    arr.tofile(str(path))


def export_flame(flame_path: str, output_dir: str, n_shape: int = 100, n_exp: int = 50):
    """
    Convert FLAME .pkl to browser-ready binary files.

    Follows data loading from FLAME_PyTorch/flame.py __init__():
    - shapedirs[:,:,:n_shape] for identity, shapedirs[:,:,300:300+n_exp] for expression
    - posedirs reshaped from (5023,3,36) to (36,15069) via .reshape(-1,36).T
    - J_regressor densified from scipy sparse to dense
    - parents[0] set to -1 (root has no parent)

    FLAME forward pass (from FLAME_PyTorch + smplx.lbs):
      betas = cat(shape_params, expression_params)  → (B, n_shape+n_exp)
      v_shaped = v_template + einsum('bl,mkl->bmk', betas, shapedirs)
      J = einsum('bik,ji->bjk', v_shaped, J_regressor)
      rot_mats = rodrigues(full_pose)  → (B, 5, 3, 3)
      pose_feature = (rot_mats[:,1:] - I).view(B, -1)  → (B, 36)
      v_posed = v_shaped + matmul(pose_feature, posedirs).view(B, 5023, 3)
      verts = LBS(v_posed, J, rot_mats, lbs_weights)
    """
    out = Path(output_dir)
    out.mkdir(parents=True, exist_ok=True)

    print(f"Loading FLAME model from: {flame_path}")
    data = load_flame_pkl(flame_path)

    # --- v_template: (5023, 3) ---
    v_template = np.array(data['v_template'], dtype=np.float32)
    save_bin(out / 'v_template.bin', v_template)
    print(f"  v_template: {v_template.shape} → {v_template.nbytes / 1024:.0f} KB")

    # --- shapedirs: (5023, 3, 400) → split into shape + expression ---
    # From DECA: shapedirs[:,:,:n_shape] + shapedirs[:,:,300:300+n_exp]
    shapedirs_raw = np.array(data['shapedirs'], dtype=np.float32)
    total_dims = shapedirs_raw.shape[2]
    print(f"  shapedirs raw: {shapedirs_raw.shape} ({total_dims} total dims)")

    if total_dims == 400:
        # Standard FLAME: 300 shape + 100 expression
        shape_dirs = shapedirs_raw[:, :, :n_shape]          # (5023, 3, n_shape)
        expr_dirs = shapedirs_raw[:, :, 300:300 + n_exp]    # (5023, 3, n_exp)
    elif total_dims >= n_shape + n_exp:
        # FLAME Open or alternative layout
        shape_dirs = shapedirs_raw[:, :, :n_shape]
        expr_dirs = shapedirs_raw[:, :, n_shape:n_shape + n_exp]
    else:
        raise ValueError(f"shapedirs has {total_dims} dims, need >= {n_shape + n_exp}")

    save_bin(out / 'shapedirs.bin', shape_dirs.reshape(-1).astype(np.float32))
    save_bin(out / 'exprdirs.bin', expr_dirs.reshape(-1).astype(np.float32))
    print(f"  shapedirs ({n_shape} shape): {shape_dirs.nbytes / (1024*1024):.1f} MB")
    print(f"  exprdirs ({n_exp} expr): {expr_dirs.nbytes / (1024*1024):.1f} MB")

    # --- posedirs: (5023, 3, 36) → transpose to (36, 15069) ---
    # From FLAME_PyTorch/flame.py line 123-125:
    #   posedirs = np.reshape(self.flame_model.posedirs, [-1, num_pose_basis]).T
    posedirs_raw = np.array(data['posedirs'], dtype=np.float32)
    posedirs = posedirs_raw.reshape(-1, posedirs_raw.shape[-1]).T.astype(np.float32)
    save_bin(out / 'posedirs.bin', posedirs.reshape(-1))
    print(f"  posedirs: {posedirs.shape} → {posedirs.nbytes / (1024*1024):.1f} MB")

    # --- J_regressor: (5, 5023) sparse → dense ---
    j_reg = data['J_regressor']
    if hasattr(j_reg, 'toarray'):
        j_reg = j_reg.toarray()
    j_regressor = np.array(j_reg, dtype=np.float32)
    save_bin(out / 'J_regressor.bin', j_regressor.reshape(-1))
    print(f"  J_regressor: {j_regressor.shape} → {j_regressor.nbytes / 1024:.0f} KB")

    # --- LBS weights: (5023, 5) ---
    lbs_weights = np.array(data['weights'], dtype=np.float32)
    save_bin(out / 'lbs_weights.bin', lbs_weights.reshape(-1))
    print(f"  lbs_weights: {lbs_weights.shape} → {lbs_weights.nbytes / 1024:.0f} KB")

    # --- Faces: (9976, 3) as uint16 (max index 5022 fits) ---
    faces = np.array(data['f'], dtype=np.uint16)
    save_bin(out / 'faces.bin', faces.reshape(-1))
    print(f"  faces: {faces.shape} → {faces.nbytes / 1024:.0f} KB")

    # --- Parents: kinematic tree ---
    # From FLAME_PyTorch: parents = kintree_table[0]; parents[0] = -1
    # FLAME tree is flat: joints 1-4 are all children of root (0)
    if 'kintree_table' in data:
        parents = np.array(data['kintree_table'][0], dtype=np.int32)
    else:
        parents = np.array([4294967295, 0, 0, 0, 0], dtype=np.int32)  # -1 as uint32
    parents[0] = -1
    save_bin(out / 'parents.bin', parents)
    print(f"  parents: {parents}")

    # --- Metadata JSON ---
    metadata = {
        'version': 'FLAME2023_Open' if 'Open' in flame_path or 'open' in flame_path else 'FLAME2023',
        'numVerts': int(v_template.shape[0]),
        'numFaces': int(faces.shape[0]),
        'numJoints': int(j_regressor.shape[0]),
        'numShapeParams': n_shape,
        'numExprParams': n_exp,
        'numPoseBasis': int(posedirs.shape[0]),
        'shapedirsShape': [int(x) for x in shape_dirs.shape],
        'exprdirsShape': [int(x) for x in expr_dirs.shape],
        'posedirsShape': [int(x) for x in posedirs.shape],
        'parents': parents.tolist(),
        'jointNames': ['root', 'neck', 'jaw', 'left_eye', 'right_eye'],
        'files': {
            'v_template': {'dtype': 'float32', 'shape': list(v_template.shape)},
            'shapedirs': {'dtype': 'float32', 'shape': [int(x) for x in shape_dirs.shape]},
            'exprdirs': {'dtype': 'float32', 'shape': [int(x) for x in expr_dirs.shape]},
            'posedirs': {'dtype': 'float32', 'shape': [int(x) for x in posedirs.shape]},
            'J_regressor': {'dtype': 'float32', 'shape': list(j_regressor.shape)},
            'lbs_weights': {'dtype': 'float32', 'shape': list(lbs_weights.shape)},
            'faces': {'dtype': 'uint16', 'shape': list(faces.shape)},
            'parents': {'dtype': 'int32', 'shape': list(parents.shape)},
        }
    }
    with open(out / 'metadata.json', 'w') as f:
        json.dump(metadata, f, indent=2)
    print(f"  metadata.json written")
    return metadata


def export_mediapipe_embedding(npz_path: str, output_dir: str):
    """Export MediaPipe → FLAME landmark embedding.

    From mediapipe_landmark_embedding.npz (verified from actual file):
      lmk_face_idx:    (105,) uint32  — FLAME triangle index per landmark
      lmk_b_coords:    (105, 3) float64 — Barycentric weights
      landmark_indices: (105,) int64 — MediaPipe vertex indices

    Usage in browser (from TF_FLAME/utils/landmarks.py tf_get_model_lmks):
      faces_for_lmk = faces[lmk_face_idx]  // (105, 3) vertex indices
      v0, v1, v2 = vertices[faces_for_lmk[:, 0/1/2]]  // triangle vertex positions
      landmark = bary[0]*v0 + bary[1]*v1 + bary[2]*v2  // barycentric interpolation
    """
    out = Path(output_dir)
    print(f"\nLoading MediaPipe embedding from: {npz_path}")
    data = np.load(npz_path, allow_pickle=True)

    lmk_face_idx = data['lmk_face_idx']          # (105,) uint32
    lmk_b_coords = data['lmk_b_coords']          # (105, 3) float64
    landmark_indices = data['landmark_indices']    # (105,) int64

    print(f"  lmk_face_idx: {lmk_face_idx.shape} {lmk_face_idx.dtype}")
    print(f"  lmk_b_coords: {lmk_b_coords.shape} {lmk_b_coords.dtype}")
    print(f"  landmark_indices: {landmark_indices.shape} {landmark_indices.dtype}")

    save_bin(out / 'mp_lmk_face_idx.bin', lmk_face_idx.astype(np.uint32))
    save_bin(out / 'mp_lmk_bary_coords.bin', lmk_b_coords.astype(np.float32))
    save_bin(out / 'mp_landmark_indices.bin', landmark_indices.astype(np.int32))

    mp_meta = {
        'numLandmarks': int(lmk_face_idx.shape[0]),
        'description': '105 MediaPipe landmarks mapped to FLAME surface via barycentric interpolation',
        'files': {
            'lmk_face_idx': {'dtype': 'uint32', 'shape': list(lmk_face_idx.shape)},
            'lmk_bary_coords': {'dtype': 'float32', 'shape': list(lmk_b_coords.shape)},
            'landmark_indices': {'dtype': 'int32', 'shape': list(landmark_indices.shape)},
        }
    }
    with open(out / 'mediapipe_metadata.json', 'w') as f:
        json.dump(mp_meta, f, indent=2)
    print(f"  mediapipe_metadata.json written")


def export_masks(masks_path: str, output_dir: str):
    """Export FLAME vertex region masks.

    FLAME_masks.pkl contains vertex index arrays for semantic face regions.
    Used for region-aware texture projection and head-body stitching.
    """
    out = Path(output_dir)
    print(f"\nLoading FLAME masks from: {masks_path}")
    data = load_flame_pkl(masks_path)

    masks_info = {}
    for key, val in data.items():
        if isinstance(val, np.ndarray):
            indices = val.flatten().astype(np.int32)
            save_bin(out / f'mask_{key}.bin', indices)
            masks_info[key] = {'file': f'mask_{key}.bin', 'count': int(len(indices))}
            print(f"  mask_{key}: {len(indices)} vertices")
        elif isinstance(val, (list, tuple)):
            indices = np.array(val, dtype=np.int32).flatten()
            save_bin(out / f'mask_{key}.bin', indices)
            masks_info[key] = {'file': f'mask_{key}.bin', 'count': int(len(indices))}
            print(f"  mask_{key}: {len(indices)} vertices")

    with open(out / 'masks_metadata.json', 'w') as f:
        json.dump(masks_info, f, indent=2)
    print(f"  masks_metadata.json written")


def export_texture(texture_path: str, output_dir: str):
    """Export FLAME texture PCA model.

    From photometric_optimization/models/FLAME.py class FLAMETex:
      texture_model = np.load(texture_path)
      self.texture_mean = texture_model['mean']    # mean albedo
      self.texture_basis = texture_model['tex_dir'] # PCA texture directions
      Albedo = mean + tex_params @ tex_dir
    """
    out = Path(output_dir)
    print(f"\nLoading FLAME texture from: {texture_path}")
    data = np.load(texture_path)

    tex_meta = {}
    for key in data.files:
        arr = data[key]
        arr32 = arr.astype(np.float32) if arr.dtype == np.float64 else arr.astype(np.float32)
        save_bin(out / f'tex_{key}.bin', arr32.reshape(-1))
        tex_meta[key] = {'dtype': 'float32', 'shape': list(arr.shape)}
        size_mb = arr32.nbytes / (1024 * 1024)
        print(f"  tex_{key}: {arr.shape} → {size_mb:.1f} MB")

    with open(out / 'texture_metadata.json', 'w') as f:
        json.dump(tex_meta, f, indent=2)
    print(f"  texture_metadata.json written")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Export FLAME model data for browser')
    parser.add_argument('--flame-path',
                        default='models/flame_raw/FLAME2023Open/flame2023_Open.pkl',
                        help='Path to FLAME .pkl file')
    parser.add_argument('--mediapipe-path',
                        default='models/flame_raw/mediapipe_landmark_embedding/mediapipe_landmark_embedding.npz',
                        help='Path to MediaPipe landmark embedding .npz')
    parser.add_argument('--masks-path',
                        default='models/flame_raw/FLAME_masks/FLAME_masks.pkl',
                        help='Path to FLAME masks .pkl')
    parser.add_argument('--texture-path',
                        default='models/flame_raw/TextureSpace/FLAME_texture.npz',
                        help='Path to FLAME texture .npz')
    parser.add_argument('--output', default='models/flame', help='Output directory')
    parser.add_argument('--n-shape', type=int, default=100,
                        help='Shape params to export (of 300)')
    parser.add_argument('--n-exp', type=int, default=50,
                        help='Expression params to export (of 100)')
    args = parser.parse_args()

    print("=" * 60)
    print("FLAME → Browser Binary Export")
    print("Source: 35 cloned repos + downloaded FLAME model files")
    print("=" * 60)

    # 1. Core FLAME model
    metadata = export_flame(args.flame_path, args.output, args.n_shape, args.n_exp)

    # 2. MediaPipe landmark embedding
    if os.path.exists(args.mediapipe_path):
        export_mediapipe_embedding(args.mediapipe_path, args.output)

    # 3. FLAME vertex masks
    if os.path.exists(args.masks_path):
        export_masks(args.masks_path, args.output)

    # 4. Texture PCA model
    if os.path.exists(args.texture_path):
        export_texture(args.texture_path, args.output)

    # Summary
    out = Path(args.output)
    total = sum(os.path.getsize(out / f) for f in os.listdir(out) if f.endswith('.bin'))
    print(f"\n{'=' * 60}")
    print(f"EXPORT COMPLETE")
    print(f"  Output: {args.output}")
    print(f"  Total binary: {total / (1024*1024):.1f} MB")
    print(f"  FLAME: {metadata['numVerts']} verts, {metadata['numFaces']} faces, {metadata['numJoints']} joints")
    print(f"  Shape: {metadata['numShapeParams']}, Expression: {metadata['numExprParams']}")
    print(f"  Run: Upload {args.output}/*.bin to Cloudflare R2")
    print(f"{'=' * 60}")
