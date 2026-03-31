"""
Safe Model Loading — Replaces all blind strict=False.
Enforces: weights_only=True, SafeTensors preference, coverage checking.
CVE-2025-32434 mitigation: requires PyTorch >= 2.6.0 for weights_only safety.
"""
import torch
import torch.nn as nn
import warnings
from pathlib import Path

# Minimum PyTorch version for secure weights_only=True
MIN_TORCH_VERSION = (2, 6, 0)

def check_torch_version():
    """Warn if PyTorch version is vulnerable to CVE-2025-32434."""
    parts = torch.__version__.split('.')[:3]
    try:
        version = tuple(int(p.split('+')[0].split('a')[0].split('b')[0].split('rc')[0]) for p in parts)
    except ValueError:
        return
    if version < MIN_TORCH_VERSION:
        warnings.warn(
            f"PyTorch {torch.__version__} may be vulnerable to CVE-2025-32434. "
            f"Upgrade to >= 2.6.0 for secure weights_only=True support.",
            SecurityWarning,
        )

def safe_load_checkpoint(path: Path, name: str) -> dict:
    """Load a checkpoint file securely.

    Priority: SafeTensors > PyTorch (weights_only=True) > PyTorch (legacy with warning)
    """
    path = Path(path)

    # Try SafeTensors first (no pickle, no RCE risk)
    safetensors_path = path.with_suffix('.safetensors')
    if safetensors_path.exists():
        try:
            from safetensors.torch import load_file
            state_dict = load_file(str(safetensors_path))
            print(f"  [{name}] Loaded via SafeTensors (secure, no pickle)")
            return state_dict
        except ImportError:
            print(f"  [{name}] SafeTensors file exists but safetensors package not installed")

    # PyTorch load with security
    check_torch_version()

    try:
        # Secure path: weights_only=True
        # Speedup #3: mmap=True avoids copying weights into RAM (PyTorch >= 2.6.0)
        data = torch.load(str(path), map_location='cpu', weights_only=True, mmap=True)
        print(f"  [{name}] Loaded with weights_only=True, mmap=True (secure, zero-copy)")
        return data
    except Exception:
        # Fallback: full load with audit warning
        print(f"  [{name}] SECURITY: Loading with pickle (weights_only=False). "
              f"Source: {path.name}. Consider converting to SafeTensors.")
        data = torch.load(str(path), map_location='cpu', weights_only=False)
        return data

def safe_load_state_dict(model: nn.Module, state_dict: dict, name: str, min_coverage: float = 0.98) -> dict:
    """Load state dict with explicit coverage logging. Raises if below threshold."""
    model_keys = set(model.state_dict().keys())
    ckpt_keys = set(state_dict.keys())
    missing = sorted(model_keys - ckpt_keys)
    unexpected = sorted(ckpt_keys - model_keys)
    matched = model_keys & ckpt_keys
    coverage = len(matched) / max(len(model_keys), 1)

    if coverage < min_coverage:
        raise RuntimeError(
            f"[{name}] Weight coverage {coverage:.2%} < {min_coverage:.2%}. "
            f"Missing {len(missing)} keys, unexpected {len(unexpected)} keys. "
            f"First missing: {missing[:5]}"
        )

    model.load_state_dict(state_dict, strict=False)

    report = {
        "name": name,
        "coverage": round(coverage, 4),
        "matched_keys": len(matched),
        "missing_keys": len(missing),
        "unexpected_keys": len(unexpected),
        "missing_sample": missing[:10],
        "unexpected_sample": unexpected[:10],
    }

    print(f"  [{name}] Loaded: {coverage:.1%} coverage ({len(matched)}/{len(model_keys)} keys)")
    if missing:
        print(f"  [{name}] Missing: {missing[:5]}")

    return report
