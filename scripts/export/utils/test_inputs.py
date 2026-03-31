"""Golden test image loader for semantic validation."""
from pathlib import Path

import numpy as np


def get_golden_input(
    name: str = 'front_neutral', size: tuple = (224, 224)
) -> np.ndarray:
    """Load or generate a golden test input image.

    Searches for .npy files first (always available), then .jpg (needs PIL).
    Returns CHW float32 array with batch dim: (1, 3, H, W).
    """
    golden_dir = Path(__file__).parent.parent / 'golden_inputs'

    # Priority 1: numpy .npy files (no extra deps)
    npy_path = golden_dir / f'{name}.npy'
    if npy_path.exists():
        img = np.load(str(npy_path))  # (H, W, 3) uint8
        # Resize if needed (simple nearest-neighbor)
        if img.shape[0] != size[0] or img.shape[1] != size[1]:
            from PIL import Image
            pil_img = Image.fromarray(img).resize((size[1], size[0]))
            img = np.array(pil_img)
        arr = img.astype(np.float32) / 255.0
        arr = arr.transpose(2, 0, 1)  # HWC -> CHW
        return np.expand_dims(arr, 0)  # Add batch dim

    # Priority 2: JPEG files (needs PIL)
    img_path = golden_dir / f'{name}.jpg'
    if img_path.exists():
        try:
            from PIL import Image

            img = Image.open(img_path).resize((size[1], size[0])).convert('RGB')
            arr = np.array(img, dtype=np.float32) / 255.0
            arr = arr.transpose(2, 0, 1)  # HWC -> CHW
            return np.expand_dims(arr, 0)  # Add batch dim
        except ImportError:
            pass

    # Fallback: synthetic test input (normalized random)
    np.random.seed(42)  # Deterministic
    return np.random.randn(1, 3, size[0], size[1]).astype(np.float32) * 0.5 + 0.5


def get_golden_arcface_input() -> np.ndarray:
    return get_golden_input('front_neutral', size=(112, 112))


def get_golden_bisenet_input() -> np.ndarray:
    return get_golden_input('front_neutral', size=(512, 512))
