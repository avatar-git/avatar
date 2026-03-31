# ═══════════════════════════════════════════════════════════════
# Morphaze GPU Worker — Blender 4.2 + Mixamo + CUDA 12.1
#
# Headless MetaHuman pipeline: Conform → Retarget → Export GLB
#
# Build:
#   docker build -t morphaze-blender-worker docker/blender-worker/
#
# Run:
#   docker run --gpus all \
#     -v $(pwd)/scripts/blender:/opt/morphaze/scripts \
#     -v $(pwd)/exports:/opt/morphaze/exports \
#     morphaze-blender-worker \
#     --userId "user_123" --platform "WEB_MOBILE"
# ═══════════════════════════════════════════════════════════════

FROM nvidia/cuda:12.1.0-base-ubuntu22.04

LABEL maintainer="Morphaze <team@morphaze.com>"
LABEL description="Headless Blender 4.2 worker for MetaHuman-to-Web pipeline"

# ── 1. System Dependencies (GL libs for Blender headless) ──
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    bzip2 \
    xz-utils \
    libfreetype6 \
    libgl1-mesa-dev \
    libglu1-mesa \
    libxi6 \
    libxrender1 \
    libxkbcommon0 \
    libsm6 \
    python3-pip \
    && rm -rf /var/lib/apt/lists/*

# ── 2. Install Blender 4.2.1 (Official tarball) ──
ENV BLENDER_VERSION=4.2.1
ENV BLENDER_URL=https://download.blender.org/release/Blender4.2/blender-${BLENDER_VERSION}-linux-x64.tar.xz

RUN curl -fSL ${BLENDER_URL} -o /tmp/blender.tar.xz \
    && tar -xJf /tmp/blender.tar.xz -C /usr/local/ \
    && mv /usr/local/blender-${BLENDER_VERSION}-linux-x64 /usr/local/blender \
    && ln -s /usr/local/blender/blender /usr/local/bin/blender \
    && rm /tmp/blender.tar.xz

# Verify Blender is callable
RUN blender --version

# ── 3. Install Python deps into Blender's bundled Python ──
# Blender ships its own Python 3.11; install packages there
RUN /usr/local/blender/${BLENDER_VERSION}/python/bin/python3.11 -m ensurepip \
    && /usr/local/blender/${BLENDER_VERSION}/python/bin/python3.11 -m pip install --upgrade pip \
    && /usr/local/blender/${BLENDER_VERSION}/python/bin/python3.11 -m pip install \
        anthropic \
        Pillow \
    || echo "Note: pip install into Blender Python may require --target flag on some builds"

# ── 4. Copy Morphaze scripts + addons ──
WORKDIR /opt/morphaze

COPY scripts/blender/ /opt/morphaze/scripts/
COPY scripts/blender/setup/ /opt/morphaze/setup/

# ── 5. Copy Mixamo addon (downloaded separately, see setup_env.py) ──
# The addon is fetched at first run via setup_env.py if not present
RUN mkdir -p /opt/morphaze/addons

# ── 6. Environment for headless rendering ──
# No display needed — Blender runs in -b (background) mode
# EEVEE needs a GPU context; Cycles+OptiX works headless
ENV NVIDIA_VISIBLE_DEVICES=all
ENV NVIDIA_DRIVER_CAPABILITIES=compute,utility,graphics

# ── 7. Entrypoint: run setup then pipeline ──
COPY docker/blender-worker/entrypoint.sh /opt/morphaze/entrypoint.sh
RUN chmod +x /opt/morphaze/entrypoint.sh

ENTRYPOINT ["/opt/morphaze/entrypoint.sh"]
CMD ["--userId", "default", "--platform", "UNIVERSAL"]
