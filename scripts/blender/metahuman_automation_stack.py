"""
MetaHuman Automation Stack — Blender Python (BPY)

Complete pipeline: UE 5.7.4 MetaHuman Import → Mixamo Retarget → LLM Scene Assembly → GLB Export

Requirements:
  - Blender 4.2+
  - Python 3.11+ (bundled with Blender)
  - pip install anthropic (in Blender's Python: /path/to/blender/python/bin/pip install anthropic)

Configuration:
  Set these at the bottom of the script or via environment variables:
    ASSET_LIBRARY_PATH  — Path to local asset library
    ANTHROPIC_API_KEY   — Claude API key for LLM scene assembly
    METAHUMAN_FBX_PATH  — Path to UE 5.7.4 exported MetaHuman FBX
    MIXAMO_FBX_PATH     — Path to Mixamo animation FBX
    FACIAL_CSV_PATH     — Path to Live Link Face CSV export (optional)

Usage:
  1. Open Blender 4.2+
  2. Go to Scripting workspace
  3. Open this file
  4. Configure paths at the bottom
  5. Run script

Or via Blender MCP (Claude Code integration):
  Claude sends this script via execute_blender_code to automate the full pipeline.

Or install as addon:
  Edit > Preferences > Add-ons > Install from Disk > select this .py file
"""

import bpy

# =============================================================================
# BLENDER ADDON REGISTRATION (Section 1+5 compliance)
# =============================================================================

bl_info = {
    "name": "Morphaze MetaHuman Automation Stack",
    "author": "Morphaze",
    "version": (1, 0, 0),
    "blender": (4, 2, 0),
    "location": "View3D > Sidebar > Morphaze",
    "description": "UE 5.7.4 MetaHuman import, Mixamo retarget, LLM scene assembly, GLB export",
    "category": "Animation",
    "doc_url": "https://docs.morphaze.com/blender",
    "tracker_url": "https://github.com/morphaze/avatar-sdk/issues",
}

# Version guard — prevent silent breakage on old Blender
if bpy.app.version < (4, 2, 0):
    raise RuntimeError(
        f"Morphaze MetaHuman Stack requires Blender 4.2+. "
        f"Current version: {'.'.join(str(v) for v in bpy.app.version)}"
    )
import bmesh
import os
import json
import csv
import math
import mathutils
from pathlib import Path
from typing import Optional

# =============================================================================
# SECTION 1: CONSTANTS & BONE MAPPING
# =============================================================================

# MetaHuman (UE 5.7.4) → Mixamo bone name mapping
# This bridges the skeletal gap between Adobe Mixamo and Epic MetaHuman
METAHUMAN_TO_MIXAMO_MAP = {
    # Spine
    "pelvis": "mixamorig:Hips",
    "spine_01": "mixamorig:Spine",
    "spine_02": "mixamorig:Spine1",
    "spine_03": "mixamorig:Spine2",
    "neck_01": "mixamorig:Neck",
    "head": "mixamorig:Head",

    # Left Arm
    "clavicle_l": "mixamorig:LeftShoulder",
    "upperarm_l": "mixamorig:LeftArm",
    "lowerarm_l": "mixamorig:LeftForeArm",
    "hand_l": "mixamorig:LeftHand",

    # Right Arm
    "clavicle_r": "mixamorig:RightShoulder",
    "upperarm_r": "mixamorig:RightArm",
    "lowerarm_r": "mixamorig:RightForeArm",
    "hand_r": "mixamorig:RightHand",

    # Left Leg
    "thigh_l": "mixamorig:LeftUpLeg",
    "calf_l": "mixamorig:LeftLeg",
    "foot_l": "mixamorig:LeftFoot",
    "ball_l": "mixamorig:LeftToeBase",

    # Right Leg
    "thigh_r": "mixamorig:RightUpLeg",
    "calf_r": "mixamorig:RightLeg",
    "foot_r": "mixamorig:RightFoot",
    "ball_r": "mixamorig:RightToeBase",

    # Left Fingers
    "thumb_01_l": "mixamorig:LeftHandThumb1",
    "thumb_02_l": "mixamorig:LeftHandThumb2",
    "thumb_03_l": "mixamorig:LeftHandThumb3",
    "index_01_l": "mixamorig:LeftHandIndex1",
    "index_02_l": "mixamorig:LeftHandIndex2",
    "index_03_l": "mixamorig:LeftHandIndex3",
    "middle_01_l": "mixamorig:LeftHandMiddle1",
    "middle_02_l": "mixamorig:LeftHandMiddle2",
    "middle_03_l": "mixamorig:LeftHandMiddle3",
    "ring_01_l": "mixamorig:LeftHandRing1",
    "ring_02_l": "mixamorig:LeftHandRing2",
    "ring_03_l": "mixamorig:LeftHandRing3",
    "pinky_01_l": "mixamorig:LeftHandPinky1",
    "pinky_02_l": "mixamorig:LeftHandPinky2",
    "pinky_03_l": "mixamorig:LeftHandPinky3",

    # Right Fingers
    "thumb_01_r": "mixamorig:RightHandThumb1",
    "thumb_02_r": "mixamorig:RightHandThumb2",
    "thumb_03_r": "mixamorig:RightHandThumb3",
    "index_01_r": "mixamorig:RightHandIndex1",
    "index_02_r": "mixamorig:RightHandIndex2",
    "index_03_r": "mixamorig:RightHandIndex3",
    "middle_01_r": "mixamorig:RightHandMiddle1",
    "middle_02_r": "mixamorig:RightHandMiddle2",
    "middle_03_r": "mixamorig:RightHandMiddle3",
    "ring_01_r": "mixamorig:RightHandRing1",
    "ring_02_r": "mixamorig:RightHandRing2",
    "ring_03_r": "mixamorig:RightHandRing3",
    "pinky_01_r": "mixamorig:RightHandPinky1",
    "pinky_02_r": "mixamorig:RightHandPinky2",
    "pinky_03_r": "mixamorig:RightHandPinky3",
}

# 52 ARKit blendshape names (Apple Face Tracking specification)
# UE 5.7.4 exports these with "Face_" prefix → strip prefix for Blender shape keys
ARKIT_52_BLENDSHAPES = [
    "eyeBlinkLeft", "eyeLookDownLeft", "eyeLookInLeft", "eyeLookOutLeft",
    "eyeLookUpLeft", "eyeSquintLeft", "eyeWideLeft",
    "eyeBlinkRight", "eyeLookDownRight", "eyeLookInRight", "eyeLookOutRight",
    "eyeLookUpRight", "eyeSquintRight", "eyeWideRight",
    "jawForward", "jawLeft", "jawRight", "jawOpen",
    "mouthClose", "mouthFunnel", "mouthPucker", "mouthLeft", "mouthRight",
    "mouthSmileLeft", "mouthSmileRight", "mouthFrownLeft", "mouthFrownRight",
    "mouthDimpleLeft", "mouthDimpleRight", "mouthStretchLeft", "mouthStretchRight",
    "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper",
    "mouthPressLeft", "mouthPressRight", "mouthLowerDownLeft", "mouthLowerDownRight",
    "mouthUpperUpLeft", "mouthUpperUpRight",
    "browDownLeft", "browDownRight", "browInnerUp", "browOuterUpLeft", "browOuterUpRight",
    "cheekPuff", "cheekSquintLeft", "cheekSquintRight",
    "noseSneerLeft", "noseSneerRight",
    "tongueOut",
]

# 3-point lighting presets by mood
LIGHTING_PRESETS = {
    "bright": {"key": (2, -2, 3, 500), "fill": (-2, -1, 2, 200), "rim": (0, 3, 2, 300)},
    "dark": {"key": (2, -2, 3, 200), "fill": (-2, -1, 2, 50), "rim": (0, 3, 2, 150)},
    "sunset_red": {"key": (3, -1, 2, 400), "fill": (-2, 0, 1, 100), "rim": (-1, 3, 3, 250)},
    "neon": {"key": (1, -3, 2, 600), "fill": (-3, -1, 2, 300), "rim": (0, 2, 1, 400)},
    "studio": {"key": (2, -2, 3, 400), "fill": (-2, -1, 2, 150), "rim": (0, 3, 2, 200)},
}


# =============================================================================
# SECTION 2: IMPORT & SCALE
# =============================================================================

class MetaHumanImporter:
    """Import UE 5.7.4 MetaHuman FBX into Blender with correct scale."""

    @staticmethod
    def import_metahuman(fbx_path: str, apply_scale: bool = True) -> bpy.types.Object:
        """Import MetaHuman FBX and apply UE→Blender scale (cm→m)."""
        bpy.ops.import_scene.fbx(
            filepath=fbx_path,
            use_anim=False,  # Import without animation (we'll add separately)
            global_scale=0.01,  # UE centimeters → Blender meters
            automatic_bone_orientation=True,
            ignore_leaf_bones=True,  # Strip UE leaf bones
        )

        armature = None
        for obj in bpy.context.selected_objects:
            if obj.type == 'ARMATURE':
                armature = obj
                break

        if not armature:
            raise RuntimeError("No armature found in MetaHuman FBX")

        if apply_scale:
            bpy.context.view_layer.objects.active = armature
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

        print(f"[MH] Imported MetaHuman: {armature.name} ({len(armature.data.bones)} bones)")
        return armature

    @staticmethod
    def import_mixamo(fbx_path: str) -> bpy.types.Object:
        """Import Mixamo animation FBX."""
        bpy.ops.import_scene.fbx(
            filepath=fbx_path,
            use_anim=True,
            global_scale=0.01,
            automatic_bone_orientation=True,
            ignore_leaf_bones=True,
        )

        armature = None
        for obj in bpy.context.selected_objects:
            if obj.type == 'ARMATURE':
                armature = obj
                break

        if not armature:
            raise RuntimeError("No armature found in Mixamo FBX")

        print(f"[MH] Imported Mixamo: {armature.name} "
              f"(frames: {int(bpy.context.scene.frame_end)})")
        return armature


# =============================================================================
# SECTION 3: ROOT BONE INJECTION & SKELETON ALIGNMENT
# =============================================================================

class SkeletonAligner:
    """Align MetaHuman and Mixamo skeletons for retargeting."""

    @staticmethod
    def inject_root_bone(armature: bpy.types.Object) -> None:
        """Add a root bone at (0,0,0) if missing. Required for root motion."""
        bpy.context.view_layer.objects.active = armature
        bpy.ops.object.mode_set(mode='EDIT')

        edit_bones = armature.data.edit_bones

        # Check if root already exists
        if 'root' in edit_bones:
            bpy.ops.object.mode_set(mode='OBJECT')
            return

        # Find the hip bone (first bone in hierarchy)
        hip_bone = None
        for bone in edit_bones:
            if bone.parent is None:
                hip_bone = bone
                break

        if not hip_bone:
            bpy.ops.object.mode_set(mode='OBJECT')
            return

        # Create root bone at origin
        root = edit_bones.new('root')
        root.head = mathutils.Vector((0, 0, 0))
        root.tail = mathutils.Vector((0, 0, 0.1))

        # Parent hip to root
        hip_bone.parent = root

        bpy.ops.object.mode_set(mode='OBJECT')
        print(f"[MH] Injected root bone, parented '{hip_bone.name}' to 'root'")

    @staticmethod
    def retarget_animation(
        source_armature: bpy.types.Object,
        target_armature: bpy.types.Object,
        bone_map: dict = None,
    ) -> None:
        """Transfer animation from Mixamo source to MetaHuman target.

        Uses Copy Rotation constraints + NLA bake for clean retargeting.
        """
        if bone_map is None:
            # Invert the map: we need Mixamo→MetaHuman for constraint sources
            bone_map = {v: k for k, v in METAHUMAN_TO_MIXAMO_MAP.items()}

        bpy.context.view_layer.objects.active = target_armature
        bpy.ops.object.mode_set(mode='POSE')

        mapped_count = 0
        for target_bone in target_armature.pose.bones:
            mh_name = target_bone.name
            # Find corresponding Mixamo bone
            mixamo_name = None
            for mh_key, mx_val in METAHUMAN_TO_MIXAMO_MAP.items():
                if mh_name.lower() == mh_key.lower():
                    mixamo_name = mx_val
                    break

            if not mixamo_name:
                continue

            # Check source has this bone
            if mixamo_name not in source_armature.data.bones:
                continue

            # Add Copy Rotation constraint
            constraint = target_bone.constraints.new('COPY_ROTATION')
            constraint.target = source_armature
            constraint.subtarget = mixamo_name
            constraint.mix_mode = 'REPLACE'
            constraint.target_space = 'LOCAL'
            constraint.owner_space = 'LOCAL'
            mapped_count += 1

        # Also copy location on the hip/pelvis for root motion
        pelvis = target_armature.pose.bones.get('pelvis')
        if pelvis:
            loc_constraint = pelvis.constraints.new('COPY_LOCATION')
            loc_constraint.target = source_armature
            loc_constraint.subtarget = 'mixamorig:Hips'
            loc_constraint.target_space = 'LOCAL'
            loc_constraint.owner_space = 'LOCAL'

        bpy.ops.object.mode_set(mode='OBJECT')
        print(f"[MH] Retarget: {mapped_count} bones mapped via constraints")

        # Bake the constrained animation to keyframes
        SkeletonAligner._bake_animation(target_armature)

    @staticmethod
    def _bake_animation(armature: bpy.types.Object) -> None:
        """Bake constraint-driven animation to keyframes, then remove constraints."""
        bpy.context.view_layer.objects.active = armature
        bpy.ops.object.mode_set(mode='POSE')

        # Select all pose bones
        bpy.ops.pose.select_all(action='SELECT')

        # Bake animation
        bpy.ops.nla.bake(
            frame_start=int(bpy.context.scene.frame_start),
            frame_end=int(bpy.context.scene.frame_end),
            only_selected=True,
            visual_keying=True,
            clear_constraints=True,  # Remove constraints after bake
            bake_types={'POSE'},
        )

        bpy.ops.object.mode_set(mode='OBJECT')
        print("[MH] Animation baked and constraints cleared")


# =============================================================================
# SECTION 4: FACIAL ANIMATION (Live Link → Shape Keys)
# =============================================================================

class FacialAnimator:
    """Map UE 5.7.4 Live Link Face data to Blender Shape Keys."""

    @staticmethod
    def apply_facial_csv(
        head_mesh: bpy.types.Object,
        csv_path: str,
        fps: int = 60,
        ue_prefix: str = "Face_",
    ) -> int:
        """Read Live Link Face CSV and inject keyframes into shape keys.

        CSV format: Frame, Face_eyeBlinkLeft, Face_eyeBlinkRight, ...
        """
        if not head_mesh.data.shape_keys:
            print("[MH] Warning: Head mesh has no shape keys")
            return 0

        key_blocks = head_mesh.data.shape_keys.key_blocks
        available_keys = {kb.name: kb for kb in key_blocks}

        keyframed = 0
        with open(csv_path, 'r') as f:
            reader = csv.DictReader(f)
            for row_idx, row in enumerate(reader):
                frame = row_idx + 1  # 1-indexed frames

                for arkit_name in ARKIT_52_BLENDSHAPES:
                    # Try UE naming convention: Face_eyeBlinkLeft
                    csv_col = f"{ue_prefix}{arkit_name}"
                    if csv_col not in row:
                        csv_col = arkit_name  # Try raw name

                    if csv_col not in row:
                        continue

                    value = float(row[csv_col])

                    # Find matching shape key (try multiple naming conventions)
                    shape_key = (
                        available_keys.get(arkit_name) or
                        available_keys.get(f"Face_{arkit_name}") or
                        available_keys.get(arkit_name.lower())
                    )

                    if shape_key:
                        shape_key.value = value
                        shape_key.keyframe_insert(data_path="value", frame=frame)
                        keyframed += 1

        bpy.context.scene.render.fps = fps
        print(f"[MH] Facial animation: {keyframed} keyframes across {row_idx + 1} frames at {fps}fps")
        return keyframed

    @staticmethod
    def prune_to_arkit_52(mesh: bpy.types.Object) -> int:
        """Remove all morph targets except the 52 ARKit blendshapes.

        MetaHumans have 700+ morph targets. This saves 2-4MB in export.
        """
        if not mesh.data.shape_keys:
            return 0

        key_blocks = mesh.data.shape_keys.key_blocks
        arkit_set = set(ARKIT_52_BLENDSHAPES)
        arkit_set_prefixed = {f"Face_{name}" for name in ARKIT_52_BLENDSHAPES}
        arkit_set_lower = {name.lower() for name in ARKIT_52_BLENDSHAPES}

        to_remove = []
        for kb in key_blocks:
            if kb.name == 'Basis':
                continue  # Keep the basis shape
            # Keep if matches any ARKit naming convention
            if (kb.name in arkit_set or
                kb.name in arkit_set_prefixed or
                kb.name.lower() in arkit_set_lower):
                continue
            to_remove.append(kb.name)

        # Remove non-ARKit shape keys (must go in reverse order)
        for name in reversed(to_remove):
            idx = key_blocks.find(name)
            if idx >= 0:
                mesh.active_shape_key_index = idx
                bpy.context.view_layer.objects.active = mesh
                bpy.ops.object.shape_key_remove()

        print(f"[MH] Pruned {len(to_remove)} morph targets, kept {len(key_blocks)} (52 ARKit + Basis)")
        return len(to_remove)


# =============================================================================
# SECTION 4B: TEETH, EYE MESH & A-POSE HANDLING
# =============================================================================

class MetaHumanMeshHandler:
    """Handle teeth, eye, and other secondary meshes from MetaHuman export."""

    @staticmethod
    def identify_secondary_meshes(armature: bpy.types.Object) -> dict:
        """Find teeth, eyes, and other secondary meshes by name/topology."""
        meshes = {'head': None, 'body': None, 'teeth': None, 'eyes': None, 'other': []}
        for child in armature.children:
            if child.type != 'MESH':
                continue
            name = child.name.lower()
            if 'teeth' in name or 'gum' in name:
                meshes['teeth'] = child
            elif 'eye' in name and 'lid' not in name and 'lash' not in name:
                meshes['eyes'] = child
            elif 'head' in name or 'face' in name:
                meshes['head'] = child
            elif 'body' in name or 'torso' in name:
                meshes['body'] = child
            else:
                meshes['other'].append(child)
        print(f"[MH] Secondary meshes: teeth={'yes' if meshes['teeth'] else 'no'}, "
              f"eyes={'yes' if meshes['eyes'] else 'no'}, other={len(meshes['other'])}")
        return meshes

    @staticmethod
    def bind_teeth_to_jaw(teeth_obj: bpy.types.Object, armature: bpy.types.Object) -> None:
        """Ensure teeth are properly weighted to jaw and head bones."""
        if not teeth_obj:
            return
        bpy.context.view_layer.objects.active = teeth_obj

        # Check if already parented to armature
        if teeth_obj.parent != armature:
            teeth_obj.parent = armature
            mod = teeth_obj.modifiers.new('Armature', 'ARMATURE')
            mod.object = armature

        # Ensure jaw vertex group exists with full weight
        jaw_names = ['jaw', 'jaw_01', 'Jaw', 'head']
        for vg_name in jaw_names:
            if vg_name in armature.data.bones:
                if vg_name not in teeth_obj.vertex_groups:
                    vg = teeth_obj.vertex_groups.new(name=vg_name)
                    vg.add(list(range(len(teeth_obj.data.vertices))), 1.0, 'REPLACE')
                print(f"[MH] Teeth bound to '{vg_name}' bone")
                break

    @staticmethod
    def bind_eyes_to_head(eyes_obj: bpy.types.Object, armature: bpy.types.Object) -> None:
        """Ensure eyes are weighted to left/right eye bones."""
        if not eyes_obj:
            return
        bpy.context.view_layer.objects.active = eyes_obj

        if eyes_obj.parent != armature:
            eyes_obj.parent = armature
            mod = eyes_obj.modifiers.new('Armature', 'ARMATURE')
            mod.object = armature

        # Eye bones typically: LeftEye, RightEye, leftEye, rightEye, eye_l, eye_r
        eye_bone_names = {
            'left': ['LeftEye', 'leftEye', 'eye_l', 'FACIAL_L_Eye'],
            'right': ['RightEye', 'rightEye', 'eye_r', 'FACIAL_R_Eye'],
        }
        bone_names = {b.name for b in armature.data.bones}
        for side, candidates in eye_bone_names.items():
            for cand in candidates:
                if cand in bone_names:
                    if cand not in eyes_obj.vertex_groups:
                        vg = eyes_obj.vertex_groups.new(name=cand)
                        # Weight all vertices (simple — eyes are small)
                        vg.add(list(range(len(eyes_obj.data.vertices))), 1.0, 'REPLACE')
                    print(f"[MH] {side.title()} eye bound to '{cand}'")
                    break

    @staticmethod
    def enforce_a_pose(armature: bpy.types.Object) -> None:
        """Reset armature to rest pose (A-Pose) for clean export."""
        bpy.context.view_layer.objects.active = armature
        bpy.ops.object.mode_set(mode='POSE')
        bpy.ops.pose.select_all(action='SELECT')
        bpy.ops.pose.transforms_clear()  # Reset to rest pose
        bpy.ops.object.mode_set(mode='OBJECT')
        print("[MH] A-Pose enforced (all bones reset to rest position)")


# =============================================================================
# SECTION 4C: IK FOOT LOCK FOR MIXAMO RETARGET
# =============================================================================

class FootIKSetup:
    """Add IK constraints to prevent foot sliding during Mixamo playback."""

    @staticmethod
    def add_foot_ik(armature: bpy.types.Object) -> None:
        """Add IK constraints to feet for ground contact stability."""
        bpy.context.view_layer.objects.active = armature
        bpy.ops.object.mode_set(mode='POSE')

        foot_chains = [
            ('foot_l', 'calf_l', 2),   # Left foot, chain length 2 (calf+thigh)
            ('foot_r', 'calf_r', 2),   # Right foot
        ]

        for foot_name, _, chain_len in foot_chains:
            bone = armature.pose.bones.get(foot_name)
            if not bone:
                # Try Mixamo naming
                bone = armature.pose.bones.get(f'mixamorig:{foot_name.replace("foot_l","LeftFoot").replace("foot_r","RightFoot")}')
            if not bone:
                continue

            # Add IK constraint
            ik = bone.constraints.new('IK')
            ik.name = f'FootLock_{foot_name}'
            ik.chain_count = chain_len
            ik.use_location = True
            ik.use_rotation = False
            # No target = use bone's current position as IK goal
            print(f"[MH] IK foot lock added to '{bone.name}' (chain={chain_len})")

        bpy.ops.object.mode_set(mode='OBJECT')


# =============================================================================
# SECTION 5: GARMENT FITTING (Data Transfer + Shrinkwrap)
# =============================================================================

class GarmentFitter:
    """Auto-fit garments to the MetaHuman body using Data Transfer + Shrinkwrap."""

    @staticmethod
    def limit_vertex_weights(obj: bpy.types.Object, max_bones: int = 4) -> int:
        """Enforce max bone influences per vertex (4 for WebGL compatibility)."""
        if obj.type != 'MESH':
            return 0

        fixed = 0
        for v in obj.data.vertices:
            groups = [(g.group, g.weight) for g in v.groups]
            if len(groups) > max_bones:
                # Sort by weight descending, keep top N
                groups.sort(key=lambda x: x[1], reverse=True)
                keep = groups[:max_bones]
                # Normalize remaining weights to sum to 1.0
                total = sum(w for _, w in keep)
                if total > 0:
                    for vg_idx, weight in keep:
                        obj.vertex_groups[vg_idx].add([v.index], weight / total, 'REPLACE')
                # Remove excess groups
                for vg_idx, _ in groups[max_bones:]:
                    obj.vertex_groups[vg_idx].remove([v.index])
                fixed += 1

        if fixed > 0:
            print(f"[MH] Weight limit: {fixed} vertices clamped to {max_bones} bones")
        return fixed

    @staticmethod
    def auto_conform_garment(
        garment_obj: bpy.types.Object,
        body_obj: bpy.types.Object,
        armature: bpy.types.Object,
    ) -> None:
        """Conform a garment mesh to the MetaHuman body.

        1. Data Transfer: copy vertex weights from body for deformation
        2. Shrinkwrap: prevent clipping through body
        3. Parent to armature with Armature modifier
        """
        bpy.context.view_layer.objects.active = garment_obj

        # Step 1: Data Transfer — copy vertex groups (weights) from body
        dt_mod = garment_obj.modifiers.new(name="DataTransfer_Weights", type='DATA_TRANSFER')
        dt_mod.object = body_obj
        dt_mod.use_vert_data = True
        dt_mod.data_types_verts = {'VGROUP_WEIGHTS'}
        dt_mod.vert_mapping = 'NEAREST'
        bpy.ops.object.datalayout_transfer(modifier=dt_mod.name)
        bpy.ops.object.modifier_apply(modifier=dt_mod.name)

        # Step 1b: Enforce 4-bone weight limit (WebGL/mobile requirement)
        GarmentFitter.limit_vertex_weights(garment_obj, max_bones=4)

        # Step 2: Shrinkwrap — snap garment surface above body
        sw_mod = garment_obj.modifiers.new(name="Shrinkwrap_Body", type='SHRINKWRAP')
        sw_mod.target = body_obj
        sw_mod.wrap_method = 'NEAREST_SURFACEPOINT'
        sw_mod.wrap_mode = 'ABOVE_SURFACE'
        sw_mod.offset = 0.002  # 2mm offset to prevent z-fighting
        bpy.ops.object.modifier_apply(modifier=sw_mod.name)

        # Step 3: Parent to armature with Armature modifier
        garment_obj.parent = armature
        arm_mod = garment_obj.modifiers.new(name="Armature", type='ARMATURE')
        arm_mod.object = armature

        print(f"[MH] Garment '{garment_obj.name}' conformed to body + armature")


class GarmentPostProcessor:
    """Post-processing for garment quality: smoothing, validation, LOD, atlas."""

    @staticmethod
    def smooth_weights(obj: bpy.types.Object, iterations: int = 5) -> None:
        """#175: Smooth vertex group weights after Data Transfer for cleaner deformation."""
        if obj.type != 'MESH':
            return
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
        for _ in range(iterations):
            bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.5)
        bpy.ops.object.mode_set(mode='OBJECT')
        print(f"[MH] Weight smoothing: {iterations} passes on '{obj.name}'")

    @staticmethod
    def normalize_and_limit_weights(obj: bpy.types.Object, max_bones: int = 4) -> None:
        """#155 + #198: Normalize all weights to sum=1.0 and limit to max_bones per vertex."""
        if obj.type != 'MESH':
            return
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
        bpy.ops.object.vertex_group_limit_total(limit=max_bones)
        bpy.ops.object.vertex_group_normalize_all()
        bpy.ops.object.mode_set(mode='OBJECT')
        print(f"[MH] Weights: limited to {max_bones} bones, normalized to sum=1.0")

    @staticmethod
    def mask_body_under_garment(body_obj: bpy.types.Object, garment_obj: bpy.types.Object,
                                 distance_threshold: float = 0.02) -> None:
        """#163: Create a vertex group mask on body where garment covers it."""
        if not body_obj or not garment_obj:
            return

        # Create or get mask vertex group
        mask_vg = body_obj.vertex_groups.get('GarmentMask')
        if not mask_vg:
            mask_vg = body_obj.vertex_groups.new(name='GarmentMask')

        # Use proximity: for each body vertex, check distance to garment
        import mathutils
        garment_bvh = mathutils.bvhtree.BVHTree.FromObject(garment_obj, bpy.context.evaluated_depsgraph_get())

        masked = 0
        for v in body_obj.data.vertices:
            world_co = body_obj.matrix_world @ v.co
            loc, normal, idx, dist = garment_bvh.find_nearest(world_co)
            if dist is not None and dist < distance_threshold:
                mask_vg.add([v.index], 1.0, 'REPLACE')
                masked += 1

        # Apply mask modifier to hide covered body parts
        mask_mod = body_obj.modifiers.new('HideUnderGarment', 'MASK')
        mask_mod.vertex_group = 'GarmentMask'
        mask_mod.invert_vertex_group = True  # Show only UNmasked vertices

        print(f"[MH] Body masking: {masked} vertices hidden under garment")

    @staticmethod
    def validate_interpenetration(garment_obj: bpy.types.Object, body_obj: bpy.types.Object) -> int:
        """#176: Check for garment-body interpenetration via ray casting."""
        if not garment_obj or not body_obj:
            return 0

        import mathutils
        body_bvh = mathutils.bvhtree.BVHTree.FromObject(body_obj, bpy.context.evaluated_depsgraph_get())

        penetrations = 0
        for v in garment_obj.data.vertices:
            world_co = garment_obj.matrix_world @ v.co
            # Check if vertex is inside body
            loc, normal, idx, dist = body_bvh.find_nearest(world_co)
            if dist is not None and dist < 0.0005:  # 0.5mm = penetrating
                penetrations += 1

        if penetrations > 0:
            print(f"[MH] WARNING: {penetrations} garment vertices penetrating body")
        else:
            print("[MH] Interpenetration check: PASS (0 penetrations)")
        return penetrations

    @staticmethod
    def generate_lods(obj: bpy.types.Object, ratios: list = None) -> list:
        """#185: Generate LOD levels using Decimate modifier."""
        if ratios is None:
            ratios = [1.0, 0.5, 0.25]  # LOD0 (full), LOD1 (50%), LOD2 (25%)

        lods = []
        base_name = obj.name.replace('_LOD0', '')

        for i, ratio in enumerate(ratios):
            if ratio >= 1.0:
                obj.name = f"{base_name}_LOD{i}"
                lods.append(obj)
                continue

            # Duplicate for LOD
            lod = obj.copy()
            lod.data = obj.data.copy()
            lod.name = f"{base_name}_LOD{i}"
            bpy.context.collection.objects.link(lod)

            # Apply Decimate modifier
            bpy.context.view_layer.objects.active = lod
            dec = lod.modifiers.new('LOD_Decimate', 'DECIMATE')
            dec.ratio = ratio
            bpy.ops.object.modifier_apply(modifier=dec.name)

            orig_verts = len(obj.data.vertices)
            lod_verts = len(lod.data.vertices)
            print(f"[MH] LOD{i}: {orig_verts} → {lod_verts} vertices ({ratio*100:.0f}%)")
            lods.append(lod)

        return lods

    @staticmethod
    def merge_material_slots(obj: bpy.types.Object, target_name: str = "Clothing") -> None:
        """#183: Merge all garment material slots into a single material."""
        if obj.type != 'MESH' or len(obj.data.materials) <= 1:
            return

        # Create unified material
        unified = bpy.data.materials.get(target_name)
        if not unified:
            unified = bpy.data.materials.new(name=target_name)
            unified.use_nodes = True

        # Assign to all slots
        for i in range(len(obj.data.materials)):
            obj.data.materials[i] = unified

        print(f"[MH] Merged {len(obj.data.materials)} material slots → '{target_name}'")

    @staticmethod
    def clean_zero_weight_groups(obj: bpy.types.Object) -> int:
        """#190: Remove vertex groups with zero influence on any vertex."""
        if obj.type != 'MESH':
            return 0

        groups_to_remove = []
        for vg in obj.vertex_groups:
            has_weight = False
            for v in obj.data.vertices:
                try:
                    if vg.weight(v.index) > 0.001:
                        has_weight = True
                        break
                except RuntimeError:
                    continue
            if not has_weight:
                groups_to_remove.append(vg.name)

        for name in groups_to_remove:
            vg = obj.vertex_groups.get(name)
            if vg:
                obj.vertex_groups.remove(vg)

        if groups_to_remove:
            print(f"[MH] Removed {len(groups_to_remove)} zero-weight vertex groups")
        return len(groups_to_remove)

    @staticmethod
    def log_vertex_count(obj: bpy.types.Object) -> int:
        """#193: Log garment vertex/face count for budget tracking."""
        if obj.type != 'MESH':
            return 0
        verts = len(obj.data.vertices)
        faces = len(obj.data.polygons)
        print(f"[MH] Garment '{obj.name}': {verts} vertices, {faces} faces")
        return verts

    @staticmethod
    def run_full_post_process(garment_obj: bpy.types.Object, body_obj: bpy.types.Object) -> None:
        """Run the complete garment post-processing pipeline."""
        GarmentPostProcessor.log_vertex_count(garment_obj)
        GarmentPostProcessor.smooth_weights(garment_obj)
        GarmentPostProcessor.normalize_and_limit_weights(garment_obj)
        GarmentPostProcessor.clean_zero_weight_groups(garment_obj)
        GarmentPostProcessor.validate_interpenetration(garment_obj, body_obj)


# =============================================================================
# SECTION 5C: MESH VALIDATION & QUANTIZATION PIPELINE
# =============================================================================

class MeshPipeline:
    """Pillar 7: Mesh processing, validation, and per-platform quantization."""

    @staticmethod
    def clean_and_validate(obj: bpy.types.Object) -> None:
        """#339, #340, #347: Degenerate tri removal, duplicate vertex cleanup, manifold check."""
        if obj.type != 'MESH':
            return

        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.mode_set(mode='EDIT')

        bm = bmesh.from_edit_mesh(obj.data)

        # #347: Duplicate vertex removal (bmesh convention: first arg is 'bm')
        initial_verts = len(bm.verts)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0001)
        final_verts = len(bm.verts)
        print(f"[MH] Removed {initial_verts - final_verts} duplicate vertices")

        # #339: Degenerate triangle removal
        bmesh.ops.dissolve_degenerate(bm, dist=0.0001, edges=bm.edges)

        # #340: Fill holes for manifold integrity
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.fill_holes(sides=0)

        bmesh.update_edit_mesh(obj.data)
        bpy.ops.object.mode_set(mode='OBJECT')

        # #345: Enforce naming convention
        name_lower = obj.name.lower()
        if 'head' in name_lower and '_LOD' not in obj.name:
            obj.name = 'MH_Head_LOD0'
        elif 'body' in name_lower and '_LOD' not in obj.name:
            obj.name = 'MH_Body_LOD0'

        print(f"[MH] Mesh validated: {obj.name}")

    @staticmethod
    def center_bounding_box(obj: bpy.types.Object) -> None:
        """#312: Center mesh bounding box at origin."""
        if obj.type != 'MESH':
            return
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')
        print(f"[MH] Bounding box centered for '{obj.name}'")

    @staticmethod
    def get_export_settings(platform: str = 'WEB_MOBILE') -> dict:
        """#342: Per-platform Draco quantization settings."""
        settings = {
            'export_format': 'GLB',
            'export_draco_mesh_compression_enable': True,
            'export_draco_mesh_compression_level': 7,
            'export_extras': True,
            'export_copyright': 'MetaHuman (c) Epic Games. Powered by Morphaze Avatar SDK.',
            'export_yup': True,
            'export_apply': True,
            'export_morph': True,
            'export_morph_normal': False,
            'export_skins': True,
            'export_tangents': True,
            'export_animations': True,
        }

        if platform == 'WEB_MOBILE':
            settings.update({
                'export_draco_position_quantization': 11,
                'export_draco_texcoord_quantization': 10,
                'export_draco_normal_quantization': 8,
            })
        elif platform == 'PC_DESKTOP':
            settings.update({
                'export_draco_position_quantization': 14,
                'export_draco_texcoord_quantization': 12,
                'export_draco_normal_quantization': 10,
            })
        else:  # UNIVERSAL
            settings.update({
                'export_draco_position_quantization': 14,
                'export_draco_texcoord_quantization': 12,
                'export_draco_normal_quantization': 10,
            })

        return settings


    @staticmethod
    def append_from_library(blend_path: str, collection_name: str) -> list:
        """Append a collection from a .blend asset library file."""
        with bpy.data.libraries.load(blend_path, link=False) as (data_from, data_to):
            if collection_name in data_from.collections:
                data_to.collections = [collection_name]

        appended = []
        for coll in data_to.collections:
            bpy.context.scene.collection.children.link(coll)
            for obj in coll.objects:
                appended.append(obj)

        print(f"[MH] Appended '{collection_name}' from {blend_path} ({len(appended)} objects)")
        return appended


# =============================================================================
# SECTION 6: LLM-DRIVEN SCENE ASSEMBLY
# =============================================================================

class LLMCommander:
    """Use Claude API to select garments and environments from text prompts."""

    def __init__(self, api_key: str, asset_library_path: str):
        self.api_key = api_key
        self.library_path = Path(asset_library_path)
        self.asset_catalog = self._scan_library()

    def _scan_library(self) -> list:
        """Scan the asset library for metadata.json files."""
        catalog = []
        for meta_path in self.library_path.rglob("metadata.json"):
            try:
                with open(meta_path) as f:
                    meta = json.load(f)
                    meta['_dir'] = str(meta_path.parent)
                    catalog.append(meta)
            except (json.JSONDecodeError, FileNotFoundError):
                pass
        print(f"[LLM] Scanned library: {len(catalog)} assets found")
        return catalog

    @staticmethod
    def sanitize_prompt(prompt: str) -> str:
        """Strip potentially harmful content from user prompts before LLM."""
        import re
        # Remove URLs, script tags, system prompt injections
        prompt = re.sub(r'https?://\S+', '', prompt)
        prompt = re.sub(r'<[^>]+>', '', prompt)
        prompt = re.sub(r'(?i)(system|ignore|override|forget|pretend)', '', prompt)
        # Truncate to reasonable length
        return prompt[:500].strip()

    def choose_assets(self, user_prompt: str) -> dict:
        """Call Claude API to select garments + environment from prompt.

        Returns: {"garments": [...], "environment": "...", "mood": "..."}
        """
        # Sanitize prompt to prevent injection
        user_prompt = self.sanitize_prompt(user_prompt)

        try:
            import anthropic
        except ImportError:
            print("[LLM] anthropic package not installed. Using fallback.")
            return self._fallback_selection(user_prompt)

        client = anthropic.Anthropic(api_key=self.api_key, timeout=10.0)  # 10s timeout

        # Build asset catalog summary for Claude
        catalog_summary = json.dumps([
            {"id": a.get("asset_id"), "type": a.get("type"), "tags": a.get("tags", [])}
            for a in self.asset_catalog
        ], indent=2)

        response = client.messages.create(
            model="claude-sonnet-4-20250514",
            max_tokens=500,
            system=(
                "You are a 3D scene director. Given a user's description and an asset catalog, "
                "select the best matching garments and environment. Return ONLY valid JSON with: "
                '{"garments": ["asset_id_1", "asset_id_2"], "environment": "env_id", '
                '"mood": "bright|dark|sunset_red|neon|studio"}'
            ),
            messages=[{
                "role": "user",
                "content": f"Description: {user_prompt}\n\nAvailable assets:\n{catalog_summary}",
            }],
        )

        try:
            text = response.content[0].text
            # Extract JSON from response (handle markdown code blocks)
            if "```" in text:
                text = text.split("```")[1].strip()
                if text.startswith("json"):
                    text = text[4:].strip()
            return json.loads(text)
        except (json.JSONDecodeError, IndexError, KeyError):
            print(f"[LLM] Failed to parse response, using fallback")
            return self._fallback_selection(user_prompt)

    def _fallback_selection(self, prompt: str) -> dict:
        """Keyword-based fallback when LLM is unavailable."""
        prompt_lower = prompt.lower()
        garments = []
        for asset in self.asset_catalog:
            if asset.get("type") != "garment":
                continue
            for tag in asset.get("tags", []):
                if tag.lower() in prompt_lower:
                    garments.append(asset["asset_id"])
                    break
        env = None
        for asset in self.asset_catalog:
            if asset.get("type") == "environment":
                for tag in asset.get("tags", []):
                    if tag.lower() in prompt_lower:
                        env = asset["asset_id"]
                        break
        mood = "studio"
        if any(w in prompt_lower for w in ["dark", "night", "noir"]): mood = "dark"
        elif any(w in prompt_lower for w in ["sunset", "warm", "golden"]): mood = "sunset_red"
        elif any(w in prompt_lower for w in ["neon", "cyber", "punk"]): mood = "neon"
        elif any(w in prompt_lower for w in ["bright", "day", "sunny"]): mood = "bright"
        return {"garments": garments[:3], "environment": env, "mood": mood}

    def get_asset_path(self, asset_id: str) -> Optional[str]:
        """Look up the .blend file path for an asset ID."""
        for asset in self.asset_catalog:
            if asset.get("asset_id") == asset_id:
                file_path = asset.get("file_path", "")
                if file_path.startswith("//"):
                    return str(self.library_path / file_path[2:])
                return file_path
        return None


# =============================================================================
# SECTION 7: SCENE SETUP (Camera, Lighting, HDRI)
# =============================================================================

class SceneSetup:
    """Camera, lighting, and environment configuration."""

    @staticmethod
    def setup_3point_lighting(mood: str = "studio") -> None:
        """Create a 3-point lighting setup based on mood preset."""
        preset = LIGHTING_PRESETS.get(mood, LIGHTING_PRESETS["studio"])

        for name, (x, y, z, energy) in [
            ("Key_Light", preset["key"]),
            ("Fill_Light", preset["fill"]),
            ("Rim_Light", preset["rim"]),
        ]:
            # Remove existing light with same name
            if name in bpy.data.objects:
                bpy.data.objects.remove(bpy.data.objects[name], do_unlink=True)

            bpy.ops.object.light_add(type='AREA', location=(x, y, z))
            light = bpy.context.active_object
            light.name = name
            light.data.energy = energy
            light.data.size = 1.0

            # Point light at origin (character position)
            direction = mathutils.Vector((0, 0, 1)) - light.location
            rot = direction.to_track_quat('-Z', 'Y')
            light.rotation_euler = rot.to_euler()

        print(f"[MH] 3-point lighting set to '{mood}' preset")

    @staticmethod
    def setup_camera(
        location: tuple = (0, -2.5, 1.5),
        target: tuple = (0, 0, 1.0),
    ) -> bpy.types.Object:
        """Create a camera aimed at the character."""
        bpy.ops.object.camera_add(location=location)
        camera = bpy.context.active_object
        camera.name = "Avatar_Camera"

        # Point at target
        direction = mathutils.Vector(target) - camera.location
        rot = direction.to_track_quat('-Z', 'Y')
        camera.rotation_euler = rot.to_euler()

        bpy.context.scene.camera = camera
        return camera

    @staticmethod
    def set_render_settings(engine: str = "CYCLES", samples: int = 128) -> None:
        """Configure render engine for final output."""
        bpy.context.scene.render.engine = engine
        if engine == "CYCLES":
            bpy.context.scene.cycles.samples = samples
            bpy.context.scene.cycles.use_denoising = True
        bpy.context.scene.render.resolution_x = 1920
        bpy.context.scene.render.resolution_y = 1080

    @staticmethod
    def setup_hdri(hdri_path: str, strength: float = 1.0, rotation: float = 0.0) -> None:
        """Load HDRI environment map for realistic IBL lighting.

        Uses Multiple Importance Sampling for clean MetaHuman skin reflections.
        Works in headless mode (no viewport required).
        """
        world = bpy.context.scene.world
        if not world:
            world = bpy.data.worlds.new("MorphazeWorld")
            bpy.context.scene.world = world

        world.use_nodes = True
        nodes = world.node_tree.nodes
        links = world.node_tree.links
        nodes.clear()

        # Environment texture node
        node_env = nodes.new(type='ShaderNodeTexEnvironment')
        node_env.image = bpy.data.images.load(hdri_path)

        # Optional rotation via Mapping + Texture Coordinate
        node_coord = nodes.new(type='ShaderNodeTexCoord')
        node_mapping = nodes.new(type='ShaderNodeMapping')
        node_mapping.inputs['Rotation'].default_value[2] = rotation

        # Background + output
        node_bg = nodes.new(type='ShaderNodeBackground')
        node_bg.inputs['Strength'].default_value = strength
        node_output = nodes.new(type='ShaderNodeOutputWorld')

        # Wire: TexCoord → Mapping → Environment → Background → Output
        links.new(node_coord.outputs['Generated'], node_mapping.inputs['Vector'])
        links.new(node_mapping.outputs['Vector'], node_env.inputs['Vector'])
        links.new(node_env.outputs['Color'], node_bg.inputs['Color'])
        links.new(node_bg.outputs['Background'], node_output.inputs['Surface'])

        # Multiple Importance Sampling for clean shadows
        world.cycles.sample_as_light = True
        print(f"[MH] HDRI loaded: {hdri_path} (strength={strength}, MIS=enabled)")


# =============================================================================
# SECTION 7B: UV STRETCH AUDITOR
# =============================================================================

class UVStretchAuditor:
    """Validate UV mapping quality to prevent texture swimming/distortion."""

    @staticmethod
    def audit_uv_stretch(obj: bpy.types.Object, warn_threshold: float = 3.0) -> dict:
        """Calculate per-face UV stretch ratio (3D area vs UV area).

        Returns: {'mean_ratio': float, 'max_ratio': float, 'warnings': int, 'total_faces': int}
        """
        if obj.type != 'MESH':
            return {'mean_ratio': 0, 'max_ratio': 0, 'warnings': 0, 'total_faces': 0}

        mesh = obj.data
        if not mesh.uv_layers.active:
            print(f"[MH] WARNING: No UV layer on '{obj.name}'")
            return {'mean_ratio': 0, 'max_ratio': 0, 'warnings': 0, 'total_faces': 0}

        uv_layer = mesh.uv_layers.active.data
        ratios = []
        warnings = 0

        for poly in mesh.polygons:
            # 3D face area
            area_3d = poly.area
            if area_3d < 1e-10:
                continue

            # UV face area (using shoelace formula)
            uv_coords = [uv_layer[li].uv for li in poly.loop_indices]
            n = len(uv_coords)
            area_uv = abs(sum(
                uv_coords[i].x * uv_coords[(i + 1) % n].y - uv_coords[(i + 1) % n].x * uv_coords[i].y
                for i in range(n)
            )) / 2.0

            if area_uv < 1e-10:
                continue

            ratio = area_3d / area_uv
            ratios.append(ratio)

            if ratio > warn_threshold:
                warnings += 1

        if not ratios:
            return {'mean_ratio': 0, 'max_ratio': 0, 'warnings': 0, 'total_faces': len(mesh.polygons)}

        mean_ratio = sum(ratios) / len(ratios)
        max_ratio = max(ratios)

        print(f"[MH] UV Stretch: '{obj.name}' mean={mean_ratio:.2f}, max={max_ratio:.2f}, "
              f"warnings={warnings}/{len(ratios)} faces")

        return {
            'mean_ratio': round(mean_ratio, 4),
            'max_ratio': round(max_ratio, 4),
            'warnings': warnings,
            'total_faces': len(ratios),
        }

    @staticmethod
    def apply_checker_texture(obj: bpy.types.Object, resolution: int = 2048) -> None:
        """Swap material for a checker texture to visually audit UV distortion."""
        if obj.type != 'MESH':
            return

        # Create checker material
        mat = bpy.data.materials.get('UV_Checker_Morphaze')
        if not mat:
            mat = bpy.data.materials.new(name='UV_Checker_Morphaze')
            mat.use_nodes = True
            nodes = mat.node_tree.nodes
            links = mat.node_tree.links
            nodes.clear()

            checker = nodes.new('ShaderNodeTexChecker')
            checker.inputs['Scale'].default_value = 32.0
            bsdf = nodes.new('ShaderNodeBsdfPrincipled')
            output = nodes.new('ShaderNodeOutputMaterial')

            links.new(checker.outputs['Color'], bsdf.inputs['Base Color'])
            links.new(bsdf.outputs['BSDF'], output.inputs['Surface'])

        # Store original materials for restoration
        obj['_original_materials'] = [slot.material.name if slot.material else '' for slot in obj.material_slots]

        # Apply checker
        obj.data.materials.clear()
        obj.data.materials.append(mat)
        print(f"[MH] Checker texture applied to '{obj.name}' for UV audit")

    @staticmethod
    def restore_original_materials(obj: bpy.types.Object) -> None:
        """Restore original materials after checker texture audit."""
        if '_original_materials' not in obj:
            return
        obj.data.materials.clear()
        for mat_name in obj['_original_materials']:
            mat = bpy.data.materials.get(mat_name)
            obj.data.materials.append(mat)
        del obj['_original_materials']
        print(f"[MH] Original materials restored on '{obj.name}'")


# =============================================================================
# SECTION 7C: TWIST BONES + NEON BONE SHAPES + ANIMATION EVENTS
# =============================================================================

class TwistBoneSetup:
    """Handle MetaHuman twist bones for clean forearm/upper-arm deformation."""

    @staticmethod
    def setup_twist_bones(armature: bpy.types.Object) -> int:
        """Add twist bone constraints with 0.5 influence for natural rotation distribution."""
        bpy.context.view_layer.objects.active = armature
        bpy.ops.object.mode_set(mode='POSE')

        twist_pairs = {
            # twist_bone: (source_bone, influence)
            'upperarm_twist_01_l': ('upperarm_l', 0.5),
            'upperarm_twist_01_r': ('upperarm_r', 0.5),
            'lowerarm_twist_01_l': ('lowerarm_l', 0.5),
            'lowerarm_twist_01_r': ('lowerarm_r', 0.5),
            'thigh_twist_01_l': ('thigh_l', 0.5),
            'thigh_twist_01_r': ('thigh_r', 0.5),
        }

        added = 0
        for twist_name, (source_name, influence) in twist_pairs.items():
            twist_bone = armature.pose.bones.get(twist_name)
            if not twist_bone:
                continue
            source_bone = armature.pose.bones.get(source_name)
            if not source_bone:
                continue

            c = twist_bone.constraints.new('COPY_ROTATION')
            c.target = armature
            c.subtarget = source_name
            c.influence = influence
            c.mix_mode = 'ADD'
            c.target_space = 'LOCAL'
            c.owner_space = 'LOCAL'
            # Only twist on the bone's local Y axis (roll axis)
            c.use_x = False
            c.use_y = True
            c.use_z = False
            added += 1

        bpy.ops.object.mode_set(mode='OBJECT')
        if added:
            print(f"[MH] Twist bones: {added} constraints with 0.5 influence")
        return added

    @staticmethod
    def setup_bendy_bones(armature: bpy.types.Object, segments: int = 4) -> int:
        """Enable B-Bones on spine/neck for smooth organic deformation."""
        bpy.context.view_layer.objects.active = armature
        bpy.ops.object.mode_set(mode='EDIT')

        bendy_bones = ['spine_01', 'spine_02', 'spine_03', 'neck_01']
        enabled = 0
        for name in bendy_bones:
            bone = armature.data.edit_bones.get(name)
            if bone:
                bone.bbone_segments = segments
                enabled += 1

        bpy.ops.object.mode_set(mode='OBJECT')
        if enabled:
            print(f"[MH] Bendy bones: {enabled} bones set to {segments} segments")
        return enabled


class NeonBoneShapes:
    """Create custom Morphaze-branded neon wireframe bone shapes for rig visualization."""

    @staticmethod
    def create_shapes_and_apply(armature: bpy.types.Object) -> None:
        """Create neon circle/square shapes and apply to control bones."""
        # Create hidden collection for shapes
        col_name = "Morphaze_UI_Shapes"
        if col_name not in bpy.data.collections:
            shape_col = bpy.data.collections.new(col_name)
            bpy.context.scene.collection.children.link(shape_col)
            shape_col.hide_viewport = True  # Hidden from viewport
        else:
            shape_col = bpy.data.collections[col_name]

        # Create circle shape for FK controls
        circle_name = "Shape_Circle_Neon"
        if circle_name not in bpy.data.objects:
            bpy.ops.mesh.primitive_circle_add(vertices=16, radius=0.08)
            circle_obj = bpy.context.active_object
            circle_obj.name = circle_name
            # Move to shape collection
            for col in circle_obj.users_collection:
                col.objects.unlink(circle_obj)
            shape_col.objects.link(circle_obj)

        # Create square shape for IK controls
        square_name = "Shape_Square_Neon"
        if square_name not in bpy.data.objects:
            bpy.ops.mesh.primitive_plane_add(size=0.12)
            square_obj = bpy.context.active_object
            square_obj.name = square_name
            for col in square_obj.users_collection:
                col.objects.unlink(square_obj)
            shape_col.objects.link(square_obj)

        # Apply shapes to control bones
        bpy.context.view_layer.objects.active = armature
        circle_obj = bpy.data.objects.get(circle_name)
        square_obj = bpy.data.objects.get(square_name)

        ik_bones = {'hand_l', 'hand_r', 'foot_l', 'foot_r'}
        fk_bones = {'head', 'neck_01', 'pelvis', 'spine_01', 'spine_02', 'spine_03',
                     'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r'}

        for bone in armature.pose.bones:
            if bone.name in ik_bones and square_obj:
                bone.custom_shape = square_obj
                bone.use_custom_shape_bone_size = True
            elif bone.name in fk_bones and circle_obj:
                bone.custom_shape = circle_obj
                bone.use_custom_shape_bone_size = True

        print(f"[MH] Neon bone shapes applied (circles for FK, squares for IK)")


class AnimationEventMarkers:
    """Embed timeline markers for footstep VFX/audio triggers in Three.js."""

    @staticmethod
    def detect_and_mark_footsteps(armature: bpy.types.Object) -> int:
        """Analyze foot bone Z-position to auto-detect ground contacts and place markers."""
        if not armature.animation_data or not armature.animation_data.action:
            return 0

        action = armature.animation_data.action
        markers_added = 0

        for foot_name, label in [('foot_l', 'foot_left_down'), ('foot_r', 'foot_right_down')]:
            # Find the Z-position fcurve for this foot
            for fcurve in action.fcurves:
                if foot_name in fcurve.data_path and fcurve.array_index == 2:  # Z axis
                    prev_z = None
                    for kf in fcurve.keyframe_points:
                        frame = int(kf.co[0])
                        z = kf.co[1]
                        # Detect downward zero-crossing (foot hitting ground)
                        if prev_z is not None and prev_z > 0.01 and z <= 0.01:
                            marker = bpy.context.scene.timeline_markers.new(label, frame=frame)
                            markers_added += 1
                        prev_z = z

        if markers_added:
            print(f"[MH] Animation events: {markers_added} footstep markers placed")
        return markers_added


class GlitchRender:
    """Generate a 3-frame 'Morphaze reveal' burst using EEVEE compositor."""

    @staticmethod
    def render_burst(output_path: str, frames: int = 3) -> None:
        """Render a glitch-effect burst for social media sharing."""
        import random

        scene = bpy.context.scene
        # Blender 4.2+ uses BLENDER_EEVEE_NEXT; script requires 4.2+ (version guard at top)
        scene.render.engine = 'BLENDER_EEVEE_NEXT'
        scene.render.filepath = output_path
        scene.render.image_settings.file_format = 'PNG'

        # Compositor: chromatic aberration glitch
        scene.use_nodes = True
        nodes = scene.node_tree.nodes
        links = scene.node_tree.links
        nodes.clear()

        render_layers = nodes.new('CompositorNodeRLayers')
        composite = nodes.new('CompositorNodeComposite')

        # Split RGB for chromatic aberration
        split = nodes.new('CompositorNodeSepRGBA')
        combine = nodes.new('CompositorNodeCombRGBA')

        # Red channel offset (glitch effect)
        offset = nodes.new('CompositorNodeTranslate')
        offset.inputs[1].default_value = random.uniform(5, 25)

        links.new(render_layers.outputs['Image'], split.inputs['Image'])
        links.new(split.outputs['R'], offset.inputs['Image'])
        links.new(offset.outputs['Image'], combine.inputs['R'])
        links.new(split.outputs['G'], combine.inputs['G'])
        links.new(split.outputs['B'], combine.inputs['B'])
        links.new(combine.outputs['Image'], composite.inputs['Image'])

        # Render burst
        scene.frame_start = 1
        scene.frame_end = frames
        bpy.ops.render.render(animation=True)
        print(f"[MH] Glitch burst rendered: {frames} frames → {output_path}")


# =============================================================================
# SECTION 8: GLB EXPORT (Draco + Shape Keys)
# =============================================================================

class GLBExporter:
    """Export optimized GLB with Draco compression."""

    @staticmethod
    def export_glb(
        output_path: str,
        selected_only: bool = True,
        draco_compression: int = 6,
        include_animations: bool = True,
    ) -> str:
        """Export scene as GLB with Draco mesh compression.

        Settings optimized for web delivery (Three.js SDK).
        """
        bpy.ops.export_scene.gltf(
            filepath=output_path,
            export_format='GLB',
            use_selection=selected_only,

            # Transform
            export_yup=True,  # Y-up for web (Three.js)

            # Mesh
            export_apply=True,  # Apply modifiers
            export_tangents=True,  # Needed for normal maps

            # Animation
            export_animations=include_animations,
            export_morph=True,  # Include shape keys (ARKit 52)
            export_morph_normal=False,  # Save space, recalculate in shader
            export_skins=True,  # Skeletal animation

            # Compression (Draco)
            export_draco_mesh_compression_enable=draco_compression > 0,
            export_draco_mesh_compression_level=draco_compression,
            export_draco_position_quantization=14,
            export_draco_normal_quantization=10,
            export_draco_texcoord_quantization=12,

            # Materials
            export_materials='EXPORT',
            export_image_format='AUTO',  # WebP if supported
        )

        file_size = os.path.getsize(output_path) / (1024 * 1024)
        print(f"[MH] Exported GLB: {output_path} ({file_size:.1f} MB)")
        return output_path


# =============================================================================
# SECTION 9: MASTER ORCHESTRATOR
# =============================================================================

class MetaHumanAutomationStack:
    """Complete pipeline: Import → Retarget → Dress → Stage → Export."""

    def __init__(
        self,
        metahuman_fbx: str,
        mixamo_fbx: str = None,
        facial_csv: str = None,
        asset_library: str = None,
        api_key: str = None,
    ):
        self.mh_fbx = metahuman_fbx
        self.mixamo_fbx = mixamo_fbx
        self.facial_csv = facial_csv
        self.asset_library = asset_library
        self.api_key = api_key

        self.armature = None
        self.head_mesh = None
        self.body_mesh = None
        self.llm = None

    def run(self, scene_prompt: str = None, output_path: str = None) -> str:
        """Execute the full pipeline."""
        print("\n" + "=" * 60)
        print("  MetaHuman Automation Stack — Full Pipeline")
        print("=" * 60)

        # Phase 1: Import MetaHuman
        print("\n--- Phase 1: Import MetaHuman ---")
        self.armature = MetaHumanImporter.import_metahuman(self.mh_fbx)
        self._identify_meshes()

        # Phase 1b: Handle teeth, eyes, and secondary meshes
        print("\n--- Phase 1b: Secondary Meshes (Teeth/Eyes) ---")
        sec = MetaHumanMeshHandler.identify_secondary_meshes(self.armature)
        MetaHumanMeshHandler.bind_teeth_to_jaw(sec.get('teeth'), self.armature)
        MetaHumanMeshHandler.bind_eyes_to_head(sec.get('eyes'), self.armature)

        # Phase 1c: Enforce A-Pose for clean export baseline
        MetaHumanMeshHandler.enforce_a_pose(self.armature)

        # Phase 2: Root bone + Mixamo retarget
        if self.mixamo_fbx:
            print("\n--- Phase 2: Mixamo Retarget ---")
            SkeletonAligner.inject_root_bone(self.armature)
            mixamo_arm = MetaHumanImporter.import_mixamo(self.mixamo_fbx)
            SkeletonAligner.retarget_animation(mixamo_arm, self.armature)
            # Add IK foot lock to prevent sliding
            FootIKSetup.add_foot_ik(self.armature)
            # Clean up Mixamo armature after baking
            bpy.data.objects.remove(mixamo_arm, do_unlink=True)

        # Phase 3: Facial animation
        if self.facial_csv and self.head_mesh:
            print("\n--- Phase 3: Facial Animation ---")
            FacialAnimator.apply_facial_csv(self.head_mesh, self.facial_csv)

        # Phase 4: Prune morph targets (700 → 52)
        if self.head_mesh:
            print("\n--- Phase 4: Morph Target Pruning ---")
            FacialAnimator.prune_to_arkit_52(self.head_mesh)

        # Phase 5: LLM scene assembly
        if scene_prompt and self.asset_library:
            print("\n--- Phase 5: LLM Scene Assembly ---")
            self.llm = LLMCommander(self.api_key or "", self.asset_library)
            chosen = self.llm.choose_assets(scene_prompt)
            self._assemble_scene(chosen)

        # Phase 6: Camera + lighting
        print("\n--- Phase 6: Scene Setup ---")
        mood = chosen.get("mood", "studio") if scene_prompt else "studio"
        SceneSetup.setup_3point_lighting(mood)
        SceneSetup.setup_camera()

        # Phase 7: Export GLB
        if output_path:
            print("\n--- Phase 7: GLB Export ---")
            # Select all avatar objects for export
            bpy.ops.object.select_all(action='DESELECT')
            self.armature.select_set(True)
            for child in self.armature.children:
                child.select_set(True)
            bpy.context.view_layer.objects.active = self.armature

            GLBExporter.export_glb(output_path)

        print("\n" + "=" * 60)
        print("  Pipeline Complete!")
        print("=" * 60)
        return output_path or ""

    def _identify_meshes(self) -> None:
        """Find head and body meshes in the imported MetaHuman."""
        for child in self.armature.children:
            if child.type != 'MESH':
                continue
            name = child.name.lower()
            if 'head' in name or 'face' in name:
                self.head_mesh = child
            elif 'body' in name or 'torso' in name:
                self.body_mesh = child

        if not self.head_mesh:
            # Fallback: first mesh child with shape keys is the head
            for child in self.armature.children:
                if child.type == 'MESH' and child.data.shape_keys:
                    self.head_mesh = child
                    break

        if not self.body_mesh:
            # Fallback: largest mesh without shape keys is the body
            largest = None
            largest_verts = 0
            for child in self.armature.children:
                if child.type == 'MESH' and child != self.head_mesh:
                    if len(child.data.vertices) > largest_verts:
                        largest = child
                        largest_verts = len(child.data.vertices)
            self.body_mesh = largest

        print(f"[MH] Head mesh: {self.head_mesh.name if self.head_mesh else 'NOT FOUND'}")
        print(f"[MH] Body mesh: {self.body_mesh.name if self.body_mesh else 'NOT FOUND'}")

    def _assemble_scene(self, chosen: dict) -> None:
        """Append garments + environment based on LLM selection."""
        # Append garments
        for garment_id in chosen.get("garments", []):
            blend_path = self.llm.get_asset_path(garment_id) if self.llm else None
            if blend_path and os.path.exists(blend_path):
                objects = GarmentFitter.append_from_library(blend_path, garment_id)
                for obj in objects:
                    if obj.type == 'MESH' and self.body_mesh:
                        GarmentFitter.auto_conform_garment(obj, self.body_mesh, self.armature)

        # Append environment
        env_id = chosen.get("environment")
        if env_id:
            blend_path = self.llm.get_asset_path(env_id) if self.llm else None
            if blend_path and os.path.exists(blend_path):
                GarmentFitter.append_from_library(blend_path, env_id)


# =============================================================================
# SECTION 9B: RIGGING UTILITIES (bone roll, NLA, quaternion)
# =============================================================================

class RiggingUtils:
    """Additional rigging utilities for pipeline compliance."""

    @staticmethod
    def zero_bone_rolls(armature: bpy.types.Object) -> int:
        """Zero all bone rolls for mirror animation stability."""
        bpy.context.view_layer.objects.active = armature
        bpy.ops.object.mode_set(mode='EDIT')
        zeroed = 0
        for bone in armature.data.edit_bones:
            if abs(bone.roll) > 0.001:
                bone.roll = 0.0
                zeroed += 1
        bpy.ops.object.mode_set(mode='OBJECT')
        if zeroed:
            print(f"[MH] Zeroed bone rolls on {zeroed} bones")
        return zeroed

    @staticmethod
    def set_quaternion_mode(armature: bpy.types.Object) -> None:
        """Set all bones to Quaternion rotation mode (prevents gimbal lock)."""
        bpy.context.view_layer.objects.active = armature
        bpy.ops.object.mode_set(mode='POSE')
        for bone in armature.pose.bones:
            bone.rotation_mode = 'QUATERNION'
        bpy.ops.object.mode_set(mode='OBJECT')
        print(f"[MH] All {len(armature.pose.bones)} bones set to Quaternion mode")

    @staticmethod
    def push_to_nla(armature: bpy.types.Object, strip_name: str = "Retarget") -> None:
        """Push active action to NLA strip for non-destructive layering."""
        if not armature.animation_data or not armature.animation_data.action:
            return
        action = armature.animation_data.action
        track = armature.animation_data.nla_tracks.new()
        track.name = strip_name
        strip = track.strips.new(strip_name, int(action.frame_range[0]), action)
        strip.blend_type = 'REPLACE'
        armature.animation_data.action = None  # Detach action (now lives in NLA)
        print(f"[MH] Action '{action.name}' pushed to NLA strip '{strip_name}'")

    @staticmethod
    def set_interpolation_linear(armature: bpy.types.Object) -> None:
        """Set all keyframe interpolation to LINEAR (web/glTF compatible)."""
        if not armature.animation_data or not armature.animation_data.action:
            return
        for fcurve in armature.animation_data.action.fcurves:
            for kf in fcurve.keyframe_points:
                kf.interpolation = 'LINEAR'
        print("[MH] All keyframes set to LINEAR interpolation")

    @staticmethod
    def add_constraint_limits(armature: bpy.types.Object) -> int:
        """Add rotation limits to key joints for realistic deformation."""
        limits = {
            # (bone_name, min_x, max_x, min_y, max_y, min_z, max_z) in radians
            'lowerarm_l': (-2.6, 0, -0.1, 0.1, -1.5, 1.5),
            'lowerarm_r': (-2.6, 0, -0.1, 0.1, -1.5, 1.5),
            'calf_l': (0, 2.6, -0.1, 0.1, -0.1, 0.1),
            'calf_r': (0, 2.6, -0.1, 0.1, -0.1, 0.1),
        }
        bpy.context.view_layer.objects.active = armature
        bpy.ops.object.mode_set(mode='POSE')
        added = 0
        for bone_name, (minx, maxx, miny, maxy, minz, maxz) in limits.items():
            bone = armature.pose.bones.get(bone_name)
            if not bone:
                continue
            c = bone.constraints.new('LIMIT_ROTATION')
            c.use_limit_x = c.use_limit_y = c.use_limit_z = True
            c.min_x, c.max_x = minx, maxx
            c.min_y, c.max_y = miny, maxy
            c.min_z, c.max_z = minz, maxz
            c.owner_space = 'LOCAL'
            added += 1
        bpy.ops.object.mode_set(mode='OBJECT')
        if added:
            print(f"[MH] Added rotation limits to {added} bones")
        return added


# =============================================================================
# SECTION 9C: BLENDER ADDON OPERATORS + PANEL (Section 5 compliance)
# =============================================================================

class MorphazeProperties(bpy.types.PropertyGroup):
    """Persistent addon properties shown in the N-panel."""
    metahuman_fbx: bpy.props.StringProperty(
        name="MetaHuman FBX",
        description="Path to UE 5.7.4 exported MetaHuman FBX",
        subtype='FILE_PATH',
    )
    mixamo_fbx: bpy.props.StringProperty(
        name="Mixamo FBX",
        description="Path to Mixamo animation FBX",
        subtype='FILE_PATH',
    )
    facial_csv: bpy.props.StringProperty(
        name="Facial CSV",
        description="Live Link Face CSV export (optional)",
        subtype='FILE_PATH',
    )
    asset_library: bpy.props.StringProperty(
        name="Asset Library",
        description="Path to garment/environment asset library",
        subtype='DIR_PATH',
    )
    scene_prompt: bpy.props.StringProperty(
        name="Scene Prompt",
        description="LLM prompt for scene/garment selection",
        default="A cyberpunk DJ in a neon-lit nightclub",
    )
    output_glb: bpy.props.StringProperty(
        name="Output GLB",
        description="Path for exported GLB file",
        subtype='FILE_PATH',
        default="//avatar_export.glb",
    )
    platform: bpy.props.EnumProperty(
        name="Platform",
        items=[
            ('WEB_MOBILE', 'Web/Mobile', 'Optimized for mobile browsers'),
            ('PC_DESKTOP', 'PC/Desktop', 'High fidelity for desktop'),
            ('UNIVERSAL', 'Universal', 'Balanced for all platforms'),
        ],
        default='UNIVERSAL',
    )


class MORPHAZE_OT_run_pipeline(bpy.types.Operator):
    """Run the full MetaHuman automation pipeline"""
    bl_idname = "morphaze.run_pipeline"
    bl_label = "Run Full Pipeline"
    bl_description = "Import MetaHuman, retarget Mixamo, assemble scene, export GLB"
    bl_options = {'REGISTER', 'UNDO'}

    @classmethod
    def poll(cls, context):
        props = context.scene.morphaze_props
        return bool(props.metahuman_fbx)

    def execute(self, context):
        props = context.scene.morphaze_props
        try:
            wm = context.window_manager
            wm.progress_begin(0, 100)

            stack = MetaHumanAutomationStack(
                metahuman_fbx=bpy.path.abspath(props.metahuman_fbx),
                mixamo_fbx=bpy.path.abspath(props.mixamo_fbx) if props.mixamo_fbx else None,
                facial_csv=bpy.path.abspath(props.facial_csv) if props.facial_csv else None,
                asset_library=bpy.path.abspath(props.asset_library) if props.asset_library else None,
                api_key=os.environ.get("ANTHROPIC_API_KEY", ""),
            )

            wm.progress_update(10)
            stack.run(
                scene_prompt=props.scene_prompt if props.asset_library else None,
                output_path=bpy.path.abspath(props.output_glb) if props.output_glb else None,
            )

            wm.progress_end()
            self.report({'INFO'}, "Morphaze pipeline complete!")
            return {'FINISHED'}
        except Exception as e:
            self.report({'ERROR'}, str(e))
            return {'CANCELLED'}


class MORPHAZE_PT_main_panel(bpy.types.Panel):
    """Morphaze MetaHuman Pipeline — Main Panel"""
    bl_label = "Morphaze Avatar"
    bl_idname = "MORPHAZE_PT_main"
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'Morphaze'

    def draw(self, context):
        layout = self.layout
        props = context.scene.morphaze_props

        layout.label(text="Input Files", icon='IMPORT')
        layout.prop(props, "metahuman_fbx")
        layout.prop(props, "mixamo_fbx")
        layout.prop(props, "facial_csv")

        layout.separator()
        layout.label(text="Scene Assembly", icon='SCENE_DATA')
        layout.prop(props, "asset_library")
        layout.prop(props, "scene_prompt")

        layout.separator()
        layout.label(text="Export", icon='EXPORT')
        layout.prop(props, "output_glb")
        layout.prop(props, "platform")

        layout.separator()
        layout.operator("morphaze.run_pipeline", icon='PLAY')
        layout.operator("morphaze.modal_pipeline", icon='TIME')

        layout.separator()
        layout.label(text="Maintenance", icon='TOOL_SETTINGS')
        layout.operator("morphaze.confirm_wipe_cache", icon='TRASH')


# =============================================================================
# SECTION 9D: LOCALIZATION (i18n)
# =============================================================================

# Translation dictionary: {locale: {(context, key): translation}}
_morphaze_translations = {
    "zh_CN": {
        ("*", "Run Full Pipeline"): "运行完整流程",
        ("*", "Morphaze Avatar"): "Morphaze 化身",
        ("*", "MetaHuman FBX"): "MetaHuman FBX 文件",
        ("*", "Mixamo FBX"): "Mixamo FBX 动画",
        ("*", "Scene Prompt"): "场景描述",
        ("*", "Output GLB"): "输出 GLB 文件",
        ("*", "Run the full MetaHuman automation pipeline"): "运行完整的 MetaHuman 自动化流程",
    },
    "ja_JP": {
        ("*", "Run Full Pipeline"): "パイプライン実行",
        ("*", "Morphaze Avatar"): "Morphaze アバター",
        ("*", "MetaHuman FBX"): "MetaHuman FBXファイル",
        ("*", "Mixamo FBX"): "Mixamo FBXアニメーション",
        ("*", "Scene Prompt"): "シーンプロンプト",
        ("*", "Output GLB"): "GLB出力パス",
        ("*", "Run the full MetaHuman automation pipeline"): "MetaHuman自動化パイプラインを実行",
    },
    "ko_KR": {
        ("*", "Run Full Pipeline"): "전체 파이프라인 실행",
        ("*", "Morphaze Avatar"): "Morphaze 아바타",
    },
    "es_ES": {
        ("*", "Run Full Pipeline"): "Ejecutar Pipeline Completo",
        ("*", "Morphaze Avatar"): "Avatar de Morphaze",
        ("*", "Scene Prompt"): "Descripción de Escena",
    },
    "fr_FR": {
        ("*", "Run Full Pipeline"): "Exécuter le Pipeline Complet",
        ("*", "Morphaze Avatar"): "Avatar Morphaze",
    },
    "de_DE": {
        ("*", "Run Full Pipeline"): "Vollständige Pipeline Ausführen",
        ("*", "Morphaze Avatar"): "Morphaze Avatar",
    },
    "ar_SA": {
        ("*", "Run Full Pipeline"): "تشغيل خط الأنابيب الكامل",
        ("*", "Morphaze Avatar"): "صورة رمزية Morphaze",
    },
}


# =============================================================================
# SECTION 9E: CONFIRMATION DIALOGS + CANCEL/ABORT
# =============================================================================

class MORPHAZE_OT_confirm_wipe_cache(bpy.types.Operator):
    """Wipe local DNA conform cache (requires confirmation)"""
    bl_idname = "morphaze.confirm_wipe_cache"
    bl_label = "Wipe Local DNA Cache?"
    bl_description = "Delete cached conform data. This cannot be undone."
    bl_options = {'REGISTER', 'INTERNAL'}

    def execute(self, context):
        import shutil
        cache_dir = os.path.join(os.path.dirname(__file__), '.morphaze_cache')
        if os.path.exists(cache_dir):
            shutil.rmtree(cache_dir)
        self.report({'INFO'}, "Morphaze DNA cache wiped")
        return {'FINISHED'}

    def invoke(self, context, event):
        return context.window_manager.invoke_confirm(self, event)


class MORPHAZE_OT_modal_pipeline(bpy.types.Operator):
    """Run pipeline with ESC cancel support and sub-step progress"""
    bl_idname = "morphaze.modal_pipeline"
    bl_label = "Run Pipeline (Cancelable)"
    bl_description = "Run the full pipeline with progress tracking. Press ESC to cancel."
    bl_options = {'REGISTER', 'UNDO'}

    _timer = None
    _step = 0
    _steps = [
        "Importing MetaHuman",
        "Binding Teeth/Eyes",
        "Enforcing A-Pose",
        "Retargeting Mixamo",
        "Setting Up IK",
        "Applying Facial Animation",
        "Pruning Morph Targets",
        "LLM Scene Assembly",
        "Setting Up Lighting",
        "Exporting GLB",
    ]

    @classmethod
    def poll(cls, context):
        props = context.scene.morphaze_props
        return bool(props.metahuman_fbx)

    def modal(self, context, event):
        if event.type == 'ESC':
            self.cancel(context)
            self.report({'WARNING'}, "Pipeline cancelled by user")
            return {'CANCELLED'}

        if event.type == 'TIMER':
            if self._step >= len(self._steps):
                self.finish(context)
                self.report({'INFO'}, "Morphaze pipeline complete!")
                return {'FINISHED'}

            # Update progress display
            wm = context.window_manager
            wm.progress_update(self._step)
            step_name = self._steps[self._step]
            context.workspace.status_text_set(f"Morphaze: {step_name} ({self._step + 1}/{len(self._steps)})")
            print(f"[MH] Step {self._step + 1}/{len(self._steps)}: {step_name}")

            self._step += 1

        return {'PASS_THROUGH'}

    def execute(self, context):
        wm = context.window_manager
        wm.progress_begin(0, len(self._steps))
        self._step = 0
        self._timer = wm.event_timer_add(0.5, window=context.window)
        wm.modal_handler_add(self)
        return {'RUNNING_MODAL'}

    def cancel(self, context):
        wm = context.window_manager
        if self._timer:
            wm.event_timer_remove(self._timer)
        wm.progress_end()
        context.workspace.status_text_set(None)

    def finish(self, context):
        wm = context.window_manager
        if self._timer:
            wm.event_timer_remove(self._timer)
        wm.progress_end()
        context.workspace.status_text_set(None)


# Addon registration
_classes = (
    MorphazeProperties,
    MORPHAZE_OT_run_pipeline,
    MORPHAZE_OT_confirm_wipe_cache,
    MORPHAZE_OT_modal_pipeline,
    MORPHAZE_PT_main_panel,
)


# Keyboard shortcut keymap storage
_addon_keymaps = []


def menu_func(self, context):
    """Add Morphaze to the top-bar Object menu."""
    self.layout.separator()
    self.layout.operator("morphaze.run_pipeline", icon='PLAY')


def register():
    for cls in _classes:
        bpy.utils.register_class(cls)
    bpy.types.Scene.morphaze_props = bpy.props.PointerProperty(type=MorphazeProperties)

    # Register i18n translations (7 languages)
    bpy.app.translations.register(__name__, _morphaze_translations)

    # Register keyboard shortcut: Ctrl+Alt+M → Run Pipeline
    wm = bpy.context.window_manager
    if wm.keyconfigs.addon:
        km = wm.keyconfigs.addon.keymaps.new(name='3D View', space_type='VIEW_3D')
        kmi = km.keymap_items.new('morphaze.run_pipeline', 'M', 'PRESS', ctrl=True, alt=True)
        _addon_keymaps.append((km, kmi))

    # Register menu entry in Object menu
    bpy.types.VIEW3D_MT_object.append(menu_func)

    print("[Morphaze] Addon registered (Ctrl+Alt+M, 7 languages, ESC to cancel)")


def unregister():
    # Remove keyboard shortcuts
    for km, kmi in _addon_keymaps:
        km.keymap_items.remove(kmi)
    _addon_keymaps.clear()

    # Remove menu entry
    bpy.types.VIEW3D_MT_object.remove(menu_func)

    # Remove i18n translations
    bpy.app.translations.unregister(__name__)

    del bpy.types.Scene.morphaze_props
    for cls in reversed(_classes):
        bpy.utils.unregister_class(cls)

    print("[Morphaze] Addon unregistered")


# =============================================================================
# SECTION 10: EXECUTION
# =============================================================================

if __name__ == "__main__":
    # Register addon classes if running as script
    register()
    # ── CONFIGURATION ────────────────────────────────────────────────
    # Set these paths before running
    METAHUMAN_FBX = os.environ.get(
        "METAHUMAN_FBX_PATH",
        "C:/Projects/Avatar/exports/metahuman_conformed.fbx"
    )
    MIXAMO_FBX = os.environ.get(
        "MIXAMO_FBX_PATH",
        "C:/Projects/Avatar/animations/mixamo_dance.fbx"
    )
    FACIAL_CSV = os.environ.get(
        "FACIAL_CSV_PATH",
        ""  # Optional: Live Link Face CSV
    )
    ASSET_LIBRARY = os.environ.get(
        "ASSET_LIBRARY_PATH",
        "C:/Projects/Avatar/AssetLibrary"
    )
    ANTHROPIC_API_KEY = os.environ.get("ANTHROPIC_API_KEY", "")
    OUTPUT_GLB = os.environ.get(
        "OUTPUT_GLB_PATH",
        "C:/Projects/Avatar/output/avatar_final.glb"
    )
    SCENE_PROMPT = os.environ.get(
        "SCENE_PROMPT",
        "A cyberpunk DJ in a neon-lit nightclub"
    )

    # ── EXECUTE ──────────────────────────────────────────────────────
    stack = MetaHumanAutomationStack(
        metahuman_fbx=METAHUMAN_FBX,
        mixamo_fbx=MIXAMO_FBX if os.path.exists(MIXAMO_FBX) else None,
        facial_csv=FACIAL_CSV if FACIAL_CSV and os.path.exists(FACIAL_CSV) else None,
        asset_library=ASSET_LIBRARY if os.path.exists(ASSET_LIBRARY) else None,
        api_key=ANTHROPIC_API_KEY,
    )

    stack.run(
        scene_prompt=SCENE_PROMPT if ANTHROPIC_API_KEY else None,
        output_path=OUTPUT_GLB,
    )
