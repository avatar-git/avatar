# Gold Standard ONNX Export Pipeline — Docker Build
#
# Usage:
#   docker build -t avatar-export scripts/export/
#   docker run --gpus all -v $(pwd)/vendor/weights:/app/vendor/weights \
#              -v $(pwd)/models:/app/models \
#              -v $(pwd)/export_runs:/app/export_runs \
#              avatar-export --profile full_release
#
# This allows running the export pipeline outside Colab on any GPU machine.

FROM nvidia/cuda:12.1.0-runtime-ubuntu22.04

RUN apt-get update && apt-get install -y \
    python3 python3-pip python3-dev git \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies (pinned)
COPY requirements-export.txt /app/scripts/export/
RUN pip3 install --no-cache-dir -r /app/scripts/export/requirements-export.txt

# Copy export module
COPY . /app/scripts/export/

# NOTE: Mount configs at runtime via -v flag:
#   -v $(pwd)/configs/export:/app/configs/export

# Entrypoint
ENTRYPOINT ["python3", "/app/scripts/export/run_export.py"]
CMD ["--profile", "full_release", "--dry-run"]
