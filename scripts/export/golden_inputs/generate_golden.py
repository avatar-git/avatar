"""Generate deterministic synthetic face test images for validation."""
import numpy as np
from pathlib import Path

np.random.seed(42)

# Generate 3 synthetic 224x224 RGB images with face-like patterns
# (Gaussian blob in center simulating face region)
for name, size in [('front_neutral', 224), ('left_three_quarter', 224), ('right_three_quarter', 224)]:
    img = np.random.randint(100, 200, (size, size, 3), dtype=np.uint8)
    # Add central bright region (face-like)
    y, x = np.ogrid[-size//2:size//2, -size//2:size//2]
    mask = (x*x + y*y) < (size//3)**2
    img[mask] = np.clip(img[mask] + 50, 0, 255)

    # Save as raw numpy (JPEG needs PIL which may not be available)
    np.save(str(Path(__file__).parent / f'{name}.npy'), img)
    print(f'Generated {name}.npy: {img.shape}')
