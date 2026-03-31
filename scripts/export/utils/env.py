"""Environment snapshot for reproducibility."""
import sys
import platform


def capture_environment() -> dict:
    """Capture current Python/library environment for manifest embedding.

    Returns:
        Dict of library versions and hardware info.
    """
    env = {"python": sys.version, "platform": platform.platform()}
    try:
        import torch
        env["torch"] = torch.__version__
        env["cuda_available"] = torch.cuda.is_available()
        env["mps_available"] = hasattr(torch.backends, 'mps') and torch.backends.mps.is_available()
        if torch.cuda.is_available():
            env["gpu"] = torch.cuda.get_device_name(0)
        elif env["mps_available"]:
            env["gpu"] = "Apple Silicon (MPS)"
    except ImportError:
        pass
    try:
        import onnx
        env["onnx"] = onnx.__version__
    except ImportError:
        pass
    try:
        import onnxruntime
        env["onnxruntime"] = onnxruntime.__version__
    except ImportError:
        pass
    try:
        import numpy
        env["numpy"] = numpy.__version__
    except ImportError:
        pass
    try:
        import timm
        env["timm"] = timm.__version__
    except ImportError:
        pass
    return env
