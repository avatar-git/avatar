"""
VRM 1.0 Exporter — FLAME mesh + ARKit blendshapes → VRM avatar.

VRM (Virtual Reality Model) is the dominant avatar format for:
  - VRChat, VSeeFace, cluster (VTubing platforms)
  - Social VR applications
  - Cross-platform avatar portability

VRM 1.0 spec: https://vrm.dev/en/vrm1/

This exporter takes:
  1. FLAME mesh (5023 vertices, exported as GLB)
  2. ARKit 52 blendshapes (from arkit_mapper)
  3. Bone hierarchy (head, neck, eye_L, eye_R, jaw)
And produces a VRM 1.0 compliant .vrm file (which is a GLB with VRM extensions).

Exports: avatar_template.vrm — base VRM with expression presets
         vrm_expression_presets.json — VRM expression preset definitions
"""
import json
import struct
from pathlib import Path

import numpy as np

from scripts.export.exporters import BaseExporter


# VRM 1.0 expression preset names (maps to ARKit subsets)
VRM_EXPRESSION_PRESETS = {
    "happy":    {"mouthSmileLeft": 0.8, "mouthSmileRight": 0.8, "cheekSquintLeft": 0.3, "cheekSquintRight": 0.3},
    "angry":    {"browDownLeft": 0.7, "browDownRight": 0.7, "mouthFrownLeft": 0.5, "mouthFrownRight": 0.5, "noseSneerLeft": 0.3, "noseSneerRight": 0.3},
    "sad":      {"browInnerUp": 0.5, "mouthFrownLeft": 0.6, "mouthFrownRight": 0.6, "eyeSquintLeft": 0.2, "eyeSquintRight": 0.2},
    "relaxed":  {"mouthSmileLeft": 0.3, "mouthSmileRight": 0.3, "eyeSquintLeft": 0.1, "eyeSquintRight": 0.1},
    "surprised": {"browOuterUpLeft": 0.6, "browOuterUpRight": 0.6, "eyeWideLeft": 0.7, "eyeWideRight": 0.7, "jawOpen": 0.4},
    "aa":       {"jawOpen": 0.6, "mouthLowerDownLeft": 0.3, "mouthLowerDownRight": 0.3},
    "ih":       {"jawOpen": 0.2, "mouthSmileLeft": 0.3, "mouthSmileRight": 0.3},
    "ou":       {"mouthPucker": 0.6, "mouthFunnel": 0.3},
    "ee":       {"mouthSmileLeft": 0.4, "mouthSmileRight": 0.4, "jawOpen": 0.1},
    "oh":       {"jawOpen": 0.5, "mouthFunnel": 0.4},
    "blink":    {"eyeBlinkLeft": 1.0, "eyeBlinkRight": 1.0},
    "blinkLeft":  {"eyeBlinkLeft": 1.0},
    "blinkRight": {"eyeBlinkRight": 1.0},
    "lookUp":   {"eyeLookUpLeft": 1.0, "eyeLookUpRight": 1.0},
    "lookDown": {"eyeLookDownLeft": 1.0, "eyeLookDownRight": 1.0},
    "lookLeft": {"eyeLookOutLeft": 1.0, "eyeLookInRight": 1.0},
    "lookRight": {"eyeLookInLeft": 1.0, "eyeLookOutRight": 1.0},
    "neutral":  {},
}

# Minimal VRM bone hierarchy (humanoid required bones)
VRM_HUMANOID_BONES = {
    "hips": {"node": 0, "required": True},
    "spine": {"node": 1, "required": True},
    "chest": {"node": 2, "required": False},
    "neck": {"node": 3, "required": True},
    "head": {"node": 4, "required": True},
    "leftEye": {"node": 5, "required": False},
    "rightEye": {"node": 6, "required": False},
    "jaw": {"node": 7, "required": False},
}


class VRMExporter(BaseExporter):
    name = "vrm_exporter"

    def preflight(self) -> bool:
        # VRM export needs FLAME data for the mesh template
        self._flame_pkl = self.cfg.flame_raw_root / "FLAME2020" / "generic_model.pkl"
        if not self._flame_pkl.exists():
            self._flame_pkl = self.cfg.flame_raw_root / "generic_model.pkl"
        if not self._flame_pkl.exists():
            self._flame_pkl = self.cfg.flame_raw_root / "FLAME2023" / "generic_model.pkl"
        return self._weight_check(self._flame_pkl, "FLAME model for VRM base mesh")

    def load_model(self):
        import pickle

        with open(self._flame_pkl, "rb") as f:
            self._flame = pickle.load(f, encoding="latin1")

        # Extract mesh data
        v = self._flame["v_template"]
        if hasattr(v, "r"):
            v = np.array(v.r)
        self._vertices = np.array(v, dtype=np.float32)

        f = self._flame["f"]
        if hasattr(f, "r"):
            f = np.array(f.r)
        self._faces = np.array(f, dtype=np.int32)

        print(f"  [VRM] FLAME mesh: {self._vertices.shape[0]} vertices, {self._faces.shape[0]} faces")
        return self._flame

    def export_onnx(self) -> list[Path]:
        """Export VRM template file + expression preset definitions.

        Note: VRM is a GLB container, not ONNX. We export:
        1. A minimal GLB with VRM 1.0 extensions (the avatar template)
        2. Expression preset JSON for runtime blendshape driving
        """
        outputs = []

        # Export VRM expression presets
        presets_path = self.output_path("vrm_expression_presets.json")
        with open(presets_path, "w") as f:
            json.dump({
                "version": "1.0",
                "format": "VRM",
                "presets": VRM_EXPRESSION_PRESETS,
                "preset_count": len(VRM_EXPRESSION_PRESETS),
                "arkit_blendshape_count": 52,
                "humanoid_bones": VRM_HUMANOID_BONES,
                "meta": {
                    "title": "Morphaze Avatar",
                    "version": "1.0",
                    "author": "Morphaze Avatar Studio",
                    "licenseUrl": "https://vrm.dev/licenses/1.0/",
                    "allowedUserName": "Everyone",
                    "violentUsage": "Disallow",
                    "sexualUsage": "Disallow",
                    "commercialUsage": "Allow",
                    "otherPermissionUrl": "",
                    "licenseName": "CC_BY_4_0",
                },
            }, f, indent=2)
        outputs.append(presets_path)
        print(f"  [VRM] Exported {len(VRM_EXPRESSION_PRESETS)} expression presets")

        # Export minimal VRM-compatible GLB template
        # This is the FLAME mean face as a GLB with VRM extensions
        glb_path = self.output_path("avatar_template.vrm")
        self._write_vrm_glb(glb_path)
        outputs.append(glb_path)
        print(f"  [VRM] Exported VRM template: {glb_path.stat().st_size / 1024:.0f} KB")

        # Export bone mapping for runtime rig setup
        bones_path = self.output_path("vrm_bone_mapping.json")
        with open(bones_path, "w") as f:
            json.dump({
                "humanoid_bones": VRM_HUMANOID_BONES,
                "flame_joint_count": 5,
                "vrm_required_bones": [k for k, v in VRM_HUMANOID_BONES.items() if v["required"]],
            }, f, indent=2)
        outputs.append(bones_path)

        return outputs

    def _write_vrm_glb(self, path: Path):
        """Write a minimal GLB file with VRM 1.0 extensions.

        GLB format: 12-byte header + JSON chunk + BIN chunk
        VRM extensions are added to the glTF JSON.
        """
        # Build binary buffer (vertices + indices)
        vertices = self._vertices.astype(np.float32)
        indices = self._faces.astype(np.uint32).flatten()

        vertex_bytes = vertices.tobytes()
        index_bytes = indices.tobytes()
        bin_data = vertex_bytes + index_bytes

        # Build glTF JSON with VRM extensions
        gltf = {
            "asset": {"version": "2.0", "generator": "Morphaze Avatar Studio"},
            "extensionsUsed": ["VRMC_vrm"],
            "extensionsRequired": ["VRMC_vrm"],
            "extensions": {
                "VRMC_vrm": {
                    "specVersion": "1.0",
                    "meta": {
                        "name": "Morphaze Avatar",
                        "version": "1.0",
                        "authors": ["Morphaze"],
                        "licenseUrl": "https://vrm.dev/licenses/1.0/",
                        "allowExcessivelySexualUsage": False,
                        "allowExcessivelyViolentUsage": False,
                        "commercialUsage": "personalNonProfit",
                    },
                    "humanoid": {
                        "humanBones": {
                            bone: {"node": info["node"]}
                            for bone, info in VRM_HUMANOID_BONES.items()
                        },
                    },
                    "expressions": {
                        "preset": {
                            name: {
                                "morphTargetBinds": [
                                    {"node": 0, "index": i, "weight": w}
                                    for i, (shape, w) in enumerate(weights.items())
                                ],
                            }
                            for name, weights in VRM_EXPRESSION_PRESETS.items()
                            if weights  # Skip empty neutral
                        },
                    },
                },
            },
            "scene": 0,
            "scenes": [{"nodes": [0]}],
            "nodes": [
                {"name": "hips", "children": [1]},
                {"name": "spine", "children": [2]},
                {"name": "chest", "children": [3]},
                {"name": "neck", "children": [4]},
                {"name": "head", "mesh": 0, "children": [5, 6, 7]},
                {"name": "leftEye"},
                {"name": "rightEye"},
                {"name": "jaw"},
            ],
            "meshes": [{
                "primitives": [{
                    "attributes": {"POSITION": 0},
                    "indices": 1,
                }],
            }],
            "accessors": [
                {
                    "bufferView": 0,
                    "componentType": 5126,  # FLOAT
                    "count": len(vertices),
                    "type": "VEC3",
                    "max": vertices.max(axis=0).tolist(),
                    "min": vertices.min(axis=0).tolist(),
                },
                {
                    "bufferView": 1,
                    "componentType": 5125,  # UNSIGNED_INT
                    "count": len(indices),
                    "type": "SCALAR",
                },
            ],
            "bufferViews": [
                {"buffer": 0, "byteOffset": 0, "byteLength": len(vertex_bytes), "target": 34962},
                {"buffer": 0, "byteOffset": len(vertex_bytes), "byteLength": len(index_bytes), "target": 34963},
            ],
            "buffers": [{"byteLength": len(bin_data)}],
        }

        json_str = json.dumps(gltf, separators=(",", ":"))
        # Pad JSON to 4-byte alignment
        json_bytes = json_str.encode("utf-8")
        json_pad = (4 - len(json_bytes) % 4) % 4
        json_bytes += b" " * json_pad

        # Pad BIN to 4-byte alignment
        bin_pad = (4 - len(bin_data) % 4) % 4
        bin_data += b"\x00" * bin_pad

        # GLB header (12 bytes)
        total_size = 12 + 8 + len(json_bytes) + 8 + len(bin_data)
        header = struct.pack("<III", 0x46546C67, 2, total_size)  # magic, version, length

        # JSON chunk
        json_chunk = struct.pack("<II", len(json_bytes), 0x4E4F534A) + json_bytes

        # BIN chunk
        bin_chunk = struct.pack("<II", len(bin_data), 0x004E4942) + bin_data

        with open(path, "wb") as f:
            f.write(header + json_chunk + bin_chunk)
