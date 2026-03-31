"""
Morphaze Environment Provisioner — First-Run Setup

Downloads and installs:
  1. Mixamo Blender Addon (mixamo2bl community fork for Blender 4.2+)
  2. Python dependencies (Pillow for ORM texture packing)
  3. Configures Cycles/OptiX for GPU-accelerated baking

Run inside Blender:
  blender -b -P setup_env.py

Official sources:
  - Blender 4.2+: https://www.blender.org/download/
  - Mixamo Addon (mixamo2bl): https://github.com/ywaby/mixamo2bl
  - Adobe Mixamo service: https://www.mixamo.com
  - Blender Python API: https://docs.blender.org/api/current/
"""

import bpy
import os
import sys
import subprocess
import urllib.request
import zipfile
import shutil

# ═══════════════════════════════════════════════════
# CONFIGURATION
# ═══════════════════════════════════════════════════

# Official community fork maintained for Blender 4.x
# Source: https://github.com/ywaby/mixamo2bl
# Pinned to a specific release tag for reproducible builds — avoid tracking
# `master` HEAD which can introduce breaking changes without warning.
# To upgrade: check https://github.com/ywaby/mixamo2bl/releases for new tags.
MIXAMO_ADDON_URL = "https://github.com/ywaby/mixamo2bl/archive/refs/tags/v0.1.0.zip"
MIXAMO_ADDON_MODULE = "mixamo2bl-0.1.0"  # Folder name inside the zip (matches tag)

ADDON_DOWNLOAD_PATH = "/tmp/mixamo2bl.zip"
ADDON_EXTRACT_PATH = "/tmp/mixamo2bl_extracted"


# ═══════════════════════════════════════════════════
# STEP 1: Verify Blender Version
# ═══════════════════════════════════════════════════

def verify_blender_version():
    """Require Blender 4.2+ for Extensions API and EEVEE Next."""
    version = bpy.app.version
    version_str = f"{version[0]}.{version[1]}.{version[2]}"
    print(f"[SETUP] Blender version: {version_str}")

    if version < (4, 2, 0):
        print(f"[SETUP] ERROR: Blender 4.2+ required. Current: {version_str}")
        print(f"[SETUP] Download from: https://www.blender.org/download/")
        sys.exit(1)

    print(f"[SETUP] Version check: PASS")
    return version_str


# ═══════════════════════════════════════════════════
# STEP 2: Install Mixamo Addon
# ═══════════════════════════════════════════════════

def install_mixamo_addon():
    """Download and install the mixamo2bl addon from official GitHub repo.

    Source: https://github.com/ywaby/mixamo2bl
    Features: scale to 1, apply rotation, merge animation, rename bones,
              add action to NLA, add root motion.
    """
    # Check if already installed
    if MIXAMO_ADDON_MODULE in bpy.context.preferences.addons:
        print(f"[SETUP] Mixamo addon already installed and enabled")
        return True

    # Also check by common module names
    for mod_name in ['mixamo2bl', 'mixamo2bl-master', 'mixamo_rig']:
        if mod_name in bpy.context.preferences.addons:
            print(f"[SETUP] Mixamo addon found as '{mod_name}'")
            return True

    print(f"[SETUP] Downloading Mixamo addon from: {MIXAMO_ADDON_URL}")

    try:
        # Download
        urllib.request.urlretrieve(MIXAMO_ADDON_URL, ADDON_DOWNLOAD_PATH)
        print(f"[SETUP] Downloaded to: {ADDON_DOWNLOAD_PATH}")

        # Install via Blender's official addon_install operator
        # Reference: https://docs.blender.org/api/current/bpy.ops.preferences.html
        bpy.ops.preferences.addon_install(filepath=ADDON_DOWNLOAD_PATH)
        print(f"[SETUP] Addon installed via bpy.ops.preferences.addon_install")

        # Enable the addon
        # The zip extracts to a folder; try common module names
        enabled = False
        for mod_name in [MIXAMO_ADDON_MODULE, 'mixamo2bl', 'mixamo2bl-master']:
            try:
                bpy.ops.preferences.addon_enable(module=mod_name)
                print(f"[SETUP] Addon enabled as '{mod_name}'")
                enabled = True
                break
            except Exception:
                continue

        if not enabled:
            print(f"[SETUP] WARNING: Addon installed but could not auto-enable.")
            print(f"[SETUP] Enable manually: Edit > Preferences > Add-ons > Search 'mixamo'")

        # Save preferences so it persists across restarts
        bpy.ops.wm.save_userpref()

        # Clean up download
        if os.path.exists(ADDON_DOWNLOAD_PATH):
            os.remove(ADDON_DOWNLOAD_PATH)

        return enabled

    except Exception as e:
        print(f"[SETUP] WARNING: Failed to install Mixamo addon: {e}")
        print(f"[SETUP] The pipeline will use built-in retarget logic instead.")
        print(f"[SETUP] Manual install: download from https://github.com/ywaby/mixamo2bl")
        return False


# ═══════════════════════════════════════════════════
# STEP 3: Install Python Dependencies
# ═══════════════════════════════════════════════════

def install_python_deps():
    """Install Python packages into Blender's bundled Python.

    Uses Blender's internal pip (standard practice per community):
    https://docs.blender.org/api/current/info_tips_and_tricks.html
    """
    python_exe = sys.executable
    packages = ['Pillow', 'anthropic']

    for pkg in packages:
        try:
            __import__(pkg.lower().replace('-', '_'))
            print(f"[SETUP] {pkg}: already installed")
        except ImportError:
            print(f"[SETUP] Installing {pkg}...")
            try:
                subprocess.check_call(
                    [python_exe, "-m", "pip", "install", "--quiet", pkg],
                    timeout=120,
                )
                print(f"[SETUP] {pkg}: installed")
            except (subprocess.CalledProcessError, FileNotFoundError) as e:
                print(f"[SETUP] WARNING: Failed to install {pkg}: {e}")
                if pkg == 'anthropic':
                    print(f"[SETUP]   LLM scene assembly will use keyword fallback")
                elif pkg == 'Pillow':
                    print(f"[SETUP]   ORM texture packing will be unavailable")


# ═══════════════════════════════════════════════════
# STEP 4: Configure GPU (Cycles + OptiX)
# ═══════════════════════════════════════════════════

def configure_gpu():
    """Enable GPU compute for Cycles rendering (OptiX if NVIDIA, otherwise CUDA).

    Reference: https://docs.blender.org/api/current/bpy.types.CyclesPreferences.html
    """
    try:
        cycles_prefs = bpy.context.preferences.addons.get('cycles')
        if not cycles_prefs:
            print(f"[SETUP] Cycles addon not found (may be built-in)")
            return

        prefs = cycles_prefs.preferences

        # Try OptiX first (fastest on RTX GPUs), fall back to CUDA
        for device_type in ['OPTIX', 'CUDA', 'HIP', 'METAL']:
            try:
                prefs.compute_device_type = device_type
                prefs.get_devices()  # Refresh device list

                # Enable all available devices
                for device in prefs.devices:
                    device.use = True
                    print(f"[SETUP] GPU: {device.name} ({device_type}) enabled")

                print(f"[SETUP] Compute device: {device_type}")
                bpy.ops.wm.save_userpref()
                return

            except Exception:
                continue

        print(f"[SETUP] No GPU found — will use CPU for Cycles")

    except Exception as e:
        print(f"[SETUP] GPU config warning: {e}")


# ═══════════════════════════════════════════════════
# STEP 5: Verify Morphaze Scripts
# ═══════════════════════════════════════════════════

def verify_morphaze_scripts():
    """Check that the main automation script is accessible."""
    script_dir = os.path.dirname(os.path.abspath(__file__))
    parent_dir = os.path.dirname(script_dir)

    main_script = os.path.join(parent_dir, 'metahuman_automation_stack.py')
    if os.path.exists(main_script):
        print(f"[SETUP] Main script found: {main_script}")

        # Quick import check (parse only, don't execute)
        import ast
        with open(main_script) as f:
            try:
                ast.parse(f.read())
                print(f"[SETUP] Main script: syntax OK")
            except SyntaxError as e:
                print(f"[SETUP] WARNING: Main script has syntax error: {e}")
    else:
        print(f"[SETUP] WARNING: Main script not found at {main_script}")


# ═══════════════════════════════════════════════════
# MAIN
# ═══════════════════════════════════════════════════

def main():
    print("=" * 60)
    print("  Morphaze Environment Provisioner v1.0")
    print("=" * 60)

    version = verify_blender_version()
    install_mixamo_addon()
    install_python_deps()
    configure_gpu()
    verify_morphaze_scripts()

    print()
    print("=" * 60)
    print(f"  Morphaze Environment Ready")
    print(f"  Blender: {version}")
    print(f"  Mixamo Addon: {'Installed' if any(m in bpy.context.preferences.addons for m in ['mixamo2bl', MIXAMO_ADDON_MODULE]) else 'Fallback mode'}")
    print(f"  GPU: {bpy.context.preferences.addons.get('cycles', {})}")
    print("=" * 60)


if __name__ == "__main__":
    main()
