"""SHA256 file hashing for artifact integrity."""
import hashlib
from pathlib import Path


def sha256_file(path: Path) -> str:
    """Compute SHA256 hex digest of a file.

    Args:
        path: Path to the file to hash.

    Returns:
        Hex string of the SHA256 digest.
    """
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(8192), b''):
            h.update(chunk)
    return h.hexdigest()
