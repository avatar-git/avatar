"""
Exporter Registry — Replaces feature flags with structured model registry.
"""

REGISTRY = {
    # ── Browser Tier (progressive loading phases 1-3) ─────────────────
    "insightface_det": {
        "module": "exporters.arcface", "variant": "det", "tier": "browser",
        "profiles": ["browser_min", "server_core", "full_release"],
        "status": "stable", "license": "Apache-2.0",
        "note": "Face detection model, copies det_10g.onnx",
        "produces_for": ["arcface", "deca_coarse_mbv2", "tddfa_mb1"],
        "load_phase": 1, "precache_phase": 1,
        "max_batch": 1, "streaming_compatible": True, "warmup_time_ms": 80,
    },
    "tddfa_mb1": {
        "module": "exporters.tddfa", "tier": "browser",
        "profiles": ["browser_min", "server_core", "full_release"],
        "status": "stable", "license": "MIT",
        "load_phase": 1, "precache_phase": 1,
        "max_batch": 24, "streaming_compatible": True, "warmup_time_ms": 30,
    },
    "flame_data": {
        "module": "exporters.flame_data", "tier": "browser",
        "profiles": ["browser_min", "server_core", "full_release"],
        "status": "stable", "license": "CC-BY-4.0",
        "load_phase": 2, "precache_phase": 1,
        "max_batch": 1, "streaming_compatible": False, "warmup_time_ms": 10,
    },
    "bfm_to_flame": {
        "module": "exporters.bfm_to_flame", "tier": "browser",
        "profiles": ["browser_min", "server_core", "full_release"],
        "status": "stable", "license": "MIT",
        "produces_for": ["tddfa_mb1"],
        "load_phase": 2, "precache_phase": 1,
        "max_batch": 1, "streaming_compatible": False, "warmup_time_ms": 5,
    },
    "deca_coarse_mbv2": {
        "module": "exporters.deca_coarse", "variant": "mbv2", "tier": "browser",
        "profiles": ["browser_min", "server_core", "full_release"],
        "status": "stable", "license": "MIT",
        "load_phase": 2, "precache_phase": 2,
        "max_batch": 24, "streaming_compatible": True, "warmup_time_ms": 40,
    },
    "arcface": {
        "module": "exporters.arcface", "tier": "browser",
        "profiles": ["browser_min", "server_core", "full_release"],
        "status": "stable", "license": "Apache-2.0",
        "license_note": "Architecture is Apache-2.0. Pretrained w600k_r50 weights "
                        "are research-only (InsightFace). Commercial use requires "
                        "license from InsightFace or server-side-only deployment.",
        "load_phase": 3, "precache_phase": 3,
        "max_batch": 24, "streaming_compatible": True, "warmup_time_ms": 100,
    },
    "bisenet": {
        "module": "exporters.bisenet", "tier": "browser",
        "profiles": ["browser_min", "server_core", "full_release"],
        "status": "stable", "license": "MIT",
        "load_phase": 3, "precache_phase": 3,
        "max_batch": 24, "streaming_compatible": True, "warmup_time_ms": 60,
    },

    # ── Server Tier ───────────────────────────────────────────────────
    "deca_coarse_r50": {
        "module": "exporters.deca_coarse", "variant": "r50", "tier": "server",
        "profiles": ["server_core", "full_release"],
        "status": "stable", "license": "MIT",
        "max_batch": 24, "streaming_compatible": True, "warmup_time_ms": 150,
    },
    "deca_detail_encoder": {
        "module": "exporters.deca_detail", "variant": "encoder", "tier": "server",
        "profiles": ["server_core", "full_release"],
        "status": "stable", "license": "MIT",
        "depends_on": ["deca_coarse_r50"],
        "max_batch": 24, "streaming_compatible": True, "warmup_time_ms": 120,
    },
    "deca_detail_decoder": {
        "module": "exporters.deca_detail", "variant": "decoder", "tier": "server",
        "profiles": ["full_release"],
        "status": "experimental", "license": "MIT",
        "max_batch": 8, "streaming_compatible": False, "warmup_time_ms": 100,
    },
    "smirk": {
        "module": "exporters.smirk", "tier": "server",
        "profiles": ["server_core", "full_release"],
        "status": "stable", "license": "MIT",
        "note": "Exports 3 files: smirk_pose.onnx, smirk_shape.onnx, smirk_expression.onnx",
        "max_batch": 24, "streaming_compatible": True, "warmup_time_ms": 80,
    },
    "mica_mapping": {
        "module": "exporters.mica", "tier": "server",
        "profiles": ["server_core", "full_release"],
        "status": "stable", "license": "MPI-NonCommercial",
        "depends_on": ["arcface"], "produces_for": ["flame_forward"],
        "max_batch": 24, "streaming_compatible": True, "warmup_time_ms": 20,
    },
    "gfpgan": {
        "module": "exporters.gfpgan", "tier": "server",
        "profiles": ["full_release"],
        "status": "stable", "license": "Apache-2.0",
        "max_batch": 4, "streaming_compatible": True, "warmup_time_ms": 300,
        "skip_for_modes": ["selfie_turntable"],
        "skip_reason": "24-image turntable assumes HQ controlled capture",
    },
    "emoca": {
        "module": "exporters.emoca", "tier": "server",
        "profiles": ["full_release"],
        "status": "stable", "license": "MPI-NonCommercial",
        "max_batch": 24, "streaming_compatible": True, "warmup_time_ms": 120,
    },
    "spectre": {
        "module": "exporters.spectre", "tier": "server",
        "profiles": ["server_core", "full_release"],
        "status": "stable", "license": "MPI-NonCommercial",
        "max_batch": 24, "streaming_compatible": True, "warmup_time_ms": 120,
    },
    "voca": {
        "module": "exporters.voca", "tier": "server",
        "profiles": ["full_release"],
        "status": "experimental", "license": "MIT",
        "max_batch": 1, "streaming_compatible": False, "warmup_time_ms": 50,
    },
    "audio2face": {
        "module": "exporters.audio2face", "tier": "server",
        "profiles": ["full_release"],
        "status": "stable", "license": "Apache-2.0",
        "max_batch": 1, "streaming_compatible": False, "warmup_time_ms": 100,
    },

    # ── Data Tier ─────────────────────────────────────────────────────
    "flame_converter": {
        "module": "exporters.flame_converter", "tier": "data",
        "profiles": ["full_release"],
        "status": "stable", "license": "MIT",
        "max_batch": 1, "streaming_compatible": False, "warmup_time_ms": 0,
    },

    # ── Animation / Blendshape Tier ─────────────────────────────────
    "arkit_mapper": {
        "module": "exporters.arkit_mapper", "tier": "server",
        "profiles": ["server_core", "full_release"],
        "status": "stable", "license": "MIT",
        "note": "FLAME expression → ARKit 52 blendshapes linear mapping",
        "depends_on": ["deca_coarse_r50", "smirk"],
        "produces_for": ["arkit_face_tracking", "vtuber_pipeline", "viseme_mapper"],
        "max_batch": 24, "streaming_compatible": True, "warmup_time_ms": 5,
    },
    "viseme_mapper": {
        "module": "exporters.viseme_mapper", "tier": "server",
        "profiles": ["server_core", "full_release"],
        "status": "stable", "license": "MIT",
        "note": "ARKit 52 → Oculus OVR 15 viseme weights for lip sync",
        "depends_on": ["arkit_mapper"],
        "produces_for": ["lip_sync", "audio2face_pipeline"],
        "max_batch": 24, "streaming_compatible": True, "warmup_time_ms": 3,
    },
    "vrm_template": {
        "module": "exporters.vrm_exporter", "tier": "data",
        "profiles": ["full_release"],
        "status": "stable", "license": "CC-BY-4.0",
        "note": "VRM 1.0 avatar template + expression presets + bone mapping",
        "depends_on": ["flame_data", "arkit_mapper"],
        "produces_for": ["vrchat", "vseeFace", "social_vr"],
        "max_batch": 1, "streaming_compatible": False, "warmup_time_ms": 0,
    },
}

# ── Capture Mode Requirements ─────────────────────────────────────────
# Maps each capture mode to the models required for processing.
CAPTURE_MODE_REQUIREMENTS = {
    "selfie_quick": [
        "insightface_det", "tddfa_mb1", "deca_coarse_mbv2",
        "bfm_to_flame", "flame_data",
    ],
    "selfie_standard": [
        "insightface_det", "tddfa_mb1", "deca_coarse_mbv2",
        "bfm_to_flame", "flame_data", "arcface", "bisenet",
    ],
    "selfie_turntable": [
        # Browser-side (preview during capture):
        "insightface_det", "tddfa_mb1", "bfm_to_flame",
        "deca_coarse_mbv2", "flame_data",
        "arcface", "bisenet",
        # Server-side (full quality):
        "deca_coarse_r50", "deca_detail_encoder",
        "emoca", "smirk", "mica_mapping",
    ],
    "chat_realtime": [
        "insightface_det", "tddfa_mb1", "deca_coarse_mbv2",
        "bfm_to_flame", "smirk",
    ],
    # P2: Live camera → avatar (SPARK encoder client-side, server-side fusion)
    "live_camera": [
        "insightface_det", "tddfa_mb1", "deca_coarse_mbv2",
        "bfm_to_flame", "flame_data", "smirk",
        "arcface", "mica_mapping",  # server-side identity fusion after convergence
    ],
    # P3: Text-only chat → avatar (Path A: Mistral→FLAME, Path B: image gen→photo pipeline)
    "chat_text": [
        "flame_data",  # FLAME forward pass for Path A
        # Path B uses selfie_standard models after image generation
    ],
    # P5: Video attachment → avatar (server-side ffmpeg + frame selection + fusion)
    "chat_video": [
        "insightface_det", "tddfa_mb1", "deca_coarse_mbv2",
        "bfm_to_flame", "flame_data", "arcface", "bisenet",
        "deca_coarse_r50", "mica_mapping", "smirk",
    ],
}

# ── Precache Phases ───────────────────────────────────────────────────
# Phase 1: Capture-ready (det + align + FLAME data)
# Phase 2: Preview mesh (+ coarse DECA)
# Phase 3: Full browser (+ identity + segmentation)
PRECACHE_PHASES = {
    1: [name for name, meta in REGISTRY.items() if meta.get("precache_phase") == 1],
    2: [name for name, meta in REGISTRY.items() if meta.get("precache_phase") == 2],
    3: [name for name, meta in REGISTRY.items() if meta.get("precache_phase") == 3],
}


def get_exporters_for_profile(profile: str) -> list:
    """Return list of exporter names enabled for the given profile."""
    return [name for name, meta in REGISTRY.items() if profile in meta["profiles"]]


def get_registry_entry(name: str) -> dict:
    """Return the registry metadata for a named exporter."""
    return REGISTRY[name]
