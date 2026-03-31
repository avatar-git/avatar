"""
Downsample FLAME texture PCA for browser delivery.

The raw tex_tex_dir.bin is 600MB (512×512×3×200 components).
For browser: use first 50 components at 256×256 = ~9.4MB.

Input:  models/flame/tex_tex_dir.bin (512×512×3×200) float32 = 600MB
        models/flame/tex_mean.bin (512×512×3) float32 = 3MB
Output: models/flame/tex_tex_dir_256.bin (256×256×3×50) float32 = 9.4MB
        models/flame/tex_mean_256.bin (256×256×3) float32 = 750KB

Usage:
  python scripts/downsample_texture_pca.py
"""

import numpy as np
from pathlib import Path

def downsample():
    flame_dir = Path("models/flame")

    # Load mean texture
    mean_path = flame_dir / "tex_mean.bin"
    if not mean_path.exists():
        print(f"ERROR: {mean_path} not found. Run export_flame_data.py first.")
        return

    # Load metadata to get shapes
    import json
    with open(flame_dir / "texture_metadata.json") as f:
        meta = json.load(f)

    mean_shape = meta["mean"]["shape"]  # [512, 512, 3]
    dir_shape = meta["tex_dir"]["shape"]  # [512, 512, 3, 200]

    H, W, C = mean_shape[0], mean_shape[1], mean_shape[2]
    N_COMPONENTS = dir_shape[3] if len(dir_shape) > 3 else 200

    print(f"Original: {H}×{W}×{C}, {N_COMPONENTS} PCA components")

    # Target
    H_OUT, W_OUT = 256, 256
    N_OUT = 50  # First 50 components capture most variance

    print(f"Target: {H_OUT}×{W_OUT}×{C}, {N_OUT} PCA components")

    # Load and downsample mean
    mean = np.fromfile(str(mean_path), dtype=np.float32).reshape(H, W, C)
    mean_ds = downsample_image(mean, H_OUT, W_OUT)
    out_mean = flame_dir / "tex_mean_256.bin"
    mean_ds.astype(np.float32).tofile(str(out_mean))
    print(f"  Mean: {mean.nbytes / 1e6:.1f}MB → {mean_ds.nbytes / 1e6:.1f}MB ({out_mean})")

    # Load and downsample PCA directions (first N_OUT only)
    dir_path = flame_dir / "tex_tex_dir.bin"
    print(f"  Loading tex_dir ({dir_path.stat().st_size / 1e6:.0f}MB)...")
    tex_dir = np.fromfile(str(dir_path), dtype=np.float32).reshape(H, W, C, N_COMPONENTS)

    # Take first N_OUT components
    tex_dir_subset = tex_dir[:, :, :, :N_OUT]
    print(f"  Subset: {N_COMPONENTS} → {N_OUT} components")

    # Downsample each component
    tex_dir_ds = np.zeros((H_OUT, W_OUT, C, N_OUT), dtype=np.float32)
    for comp in range(N_OUT):
        for ch in range(C):
            tex_dir_ds[:, :, ch, comp] = downsample_channel(
                tex_dir_subset[:, :, ch, comp], H_OUT, W_OUT
            )
        if (comp + 1) % 10 == 0:
            print(f"    Downsampled {comp + 1}/{N_OUT} components")

    out_dir = flame_dir / "tex_tex_dir_256.bin"
    tex_dir_ds.tofile(str(out_dir))
    print(f"  Dir: {tex_dir.nbytes / 1e6:.0f}MB → {tex_dir_ds.nbytes / 1e6:.1f}MB ({out_dir})")

    # Update metadata
    meta_256 = {
        "mean": {"shape": [H_OUT, W_OUT, C], "dtype": "float32", "file": "tex_mean_256.bin"},
        "tex_dir": {"shape": [H_OUT, W_OUT, C, N_OUT], "dtype": "float32", "file": "tex_tex_dir_256.bin"},
        "original_components": N_COMPONENTS,
        "downsampled_components": N_OUT,
        "original_resolution": [H, W],
        "downsampled_resolution": [H_OUT, W_OUT],
    }
    meta_path = flame_dir / "texture_256_metadata.json"
    with open(meta_path, "w") as f:
        json.dump(meta_256, f, indent=2)

    total_original = mean.nbytes + tex_dir.nbytes
    total_ds = mean_ds.nbytes + tex_dir_ds.nbytes
    print(f"\n  Total: {total_original / 1e6:.0f}MB → {total_ds / 1e6:.1f}MB ({100 * total_ds / total_original:.1f}%)")
    print(f"  Upload tex_mean_256.bin + tex_tex_dir_256.bin to R2")


def downsample_image(img: np.ndarray, target_h: int, target_w: int) -> np.ndarray:
    """Bilinear downsampling using area averaging (no scipy/cv2 needed)."""
    H, W, C = img.shape
    scale_h = H // target_h
    scale_w = W // target_w
    result = np.zeros((target_h, target_w, C), dtype=np.float32)
    for c in range(C):
        for y in range(target_h):
            for x in range(target_w):
                result[y, x, c] = img[y * scale_h:(y + 1) * scale_h,
                                       x * scale_w:(x + 1) * scale_w, c].mean()
    return result


def downsample_channel(channel: np.ndarray, target_h: int, target_w: int) -> np.ndarray:
    """Downsample a single 2D channel."""
    H, W = channel.shape
    scale_h = H // target_h
    scale_w = W // target_w
    result = np.zeros((target_h, target_w), dtype=np.float32)
    for y in range(target_h):
        for x in range(target_w):
            result[y, x] = channel[y * scale_h:(y + 1) * scale_h,
                                    x * scale_w:(x + 1) * scale_w].mean()
    return result


if __name__ == "__main__":
    downsample()
