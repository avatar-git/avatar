"""
Morphaze — FLAME Mesh to Rigged GLB Pipeline (Blender 4.2+ Headless)

Lightweight Lane A pipeline: FLAME OBJ in → Mixamo-rigged GLB out.
NOT the full 2139-line MetaHuman addon — this is purpose-built for browser delivery.

Input:  params dict with obj_path, albedo_path, normal_path, output_path, draco_level, job_id
Output: GLB file at output_path + JSON result on stdout

Usage (standalone):
  blender -b --python flame_to_glb.py -- --obj input.obj --output avatar.glb

Usage (via BlenderPool stdin):
  import json
  params = json.loads('{"obj_path": "...", "output_path": "...", "draco_level": 6}')
  exec(open('/path/to/flame_to_glb.py').read())
  run_pipeline(params)
"""

import bpy
import bmesh
import json
import os
import sys
import math
from mathutils import Vector, Matrix


# ═══════════════════════════════════════════════════════════
# CONFIGURATION
# ═══════════════════════════════════════════════════════════

FLAME_VERTEX_COUNT = 5023
FLAME_FACE_COUNT = 9976

# Mixamo-compatible skeleton hierarchy for head-only FLAME mesh.
# Bone positions are derived from mesh bounding box + vertex centroids.
BONE_HIERARCHY = [
    # (name, parent_name, head_offset_from_mesh, tail_offset)
    ("mixamorig:Hips", None, (0, 0, -0.4), (0, 0, 0.1)),
    ("mixamorig:Spine", "mixamorig:Hips", (0, 0, 0.1), (0, 0, 0.12)),
    ("mixamorig:Spine1", "mixamorig:Spine", (0, 0, 0.12), (0, 0, 0.12)),
    ("mixamorig:Spine2", "mixamorig:Spine1", (0, 0, 0.12), (0, 0, 0.1)),
    ("mixamorig:Neck", "mixamorig:Spine2", (0, 0, 0.1), (0, 0, 0.08)),
    ("mixamorig:Head", "mixamorig:Neck", (0, 0, 0.08), (0, 0, 0.15)),
    ("mixamorig:LeftEye", "mixamorig:Head", (-0.03, 0.04, 0.05), (-0.03, 0.06, 0.05)),
    ("mixamorig:RightEye", "mixamorig:Head", (0.03, 0.04, 0.05), (0.03, 0.06, 0.05)),
    ("mixamorig:Jaw", "mixamorig:Head", (0, 0.02, -0.02), (0, 0.05, -0.04)),
]


def emit_progress(stage: str, progress: float):
    """Print JSON progress line for BlenderPool stdout parsing."""
    print(json.dumps({"stage": stage, "progress": round(progress, 2)}), flush=True)


# ═══════════════════════════════════════════════════════════
# STAGE 1: Import FLAME OBJ
# ═══════════════════════════════════════════════════════════

def stage_import_mesh(obj_path: str) -> bpy.types.Object:
    """Import FLAME OBJ mesh into clean Blender scene."""
    emit_progress("import_mesh", 0.10)

    # Clear default scene
    bpy.ops.wm.read_homefile(use_empty=True)
    # Delete any remaining objects
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)

    # Import OBJ (Blender 4.0+ uses wm.obj_import)
    if bpy.app.version >= (4, 0, 0):
        bpy.ops.wm.obj_import(filepath=obj_path, forward_axis='NEGATIVE_Z', up_axis='Y')
    else:
        bpy.ops.import_scene.obj(filepath=obj_path, axis_forward='-Z', axis_up='Y')

    # Get imported mesh
    mesh_obj = None
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH':
            mesh_obj = obj
            break

    if mesh_obj is None:
        raise RuntimeError(f"No mesh found after importing {obj_path}")

    mesh_obj.name = "AvatarHead"
    mesh_obj.data.name = "AvatarHead"

    # Verify FLAME topology
    vert_count = len(mesh_obj.data.vertices)
    face_count = len(mesh_obj.data.polygons)
    print(f"  [FLAME] Imported: {vert_count} vertices, {face_count} faces", flush=True)

    if vert_count != FLAME_VERTEX_COUNT:
        print(f"  [WARN] Expected {FLAME_VERTEX_COUNT} vertices, got {vert_count}", flush=True)

    return mesh_obj


# ═══════════════════════════════════════════════════════════
# STAGE 2: Create Mixamo-Compatible Skeleton
# ═══════════════════════════════════════════════════════════

def stage_create_skeleton(mesh_obj: bpy.types.Object) -> bpy.types.Object:
    """Create a 9-bone Mixamo skeleton positioned relative to the mesh."""
    emit_progress("create_skeleton", 0.25)

    # Compute mesh bounding box center for positioning
    bbox = [mesh_obj.matrix_world @ Vector(corner) for corner in mesh_obj.bound_box]
    center = sum(bbox, Vector()) / 8
    min_z = min(v.z for v in bbox)
    max_z = max(v.z for v in bbox)
    mesh_height = max_z - min_z

    # Create armature
    arm_data = bpy.data.armatures.new("AvatarSkeleton")
    arm_obj = bpy.data.objects.new("AvatarSkeleton", arm_data)
    bpy.context.collection.objects.link(arm_obj)

    # Enter edit mode to add bones
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')

    bone_map = {}
    for bone_name, parent_name, head_offset, tail_offset in BONE_HIERARCHY:
        bone = arm_data.edit_bones.new(bone_name)

        # Position relative to mesh center
        base = Vector((center.x, center.y, min_z))
        bone.head = base + Vector(head_offset) * mesh_height
        bone.tail = bone.head + Vector(tail_offset) * mesh_height

        if parent_name and parent_name in bone_map:
            bone.parent = bone_map[parent_name]
            bone.use_connect = False

        bone_map[bone_name] = bone

    bpy.ops.object.mode_set(mode='OBJECT')
    print(f"  [SKELETON] Created {len(BONE_HIERARCHY)} bones", flush=True)
    return arm_obj


# ═══════════════════════════════════════════════════════════
# STAGE 3: Skin Mesh to Skeleton
# ═══════════════════════════════════════════════════════════

def stage_skin_mesh(mesh_obj: bpy.types.Object, arm_obj: bpy.types.Object):
    """Parent mesh to armature with automatic weights."""
    emit_progress("skin_mesh", 0.40)

    # Select mesh, then armature (armature must be active)
    bpy.ops.object.select_all(action='DESELECT')
    mesh_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    # Parent with automatic weights
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')

    # Normalize vertex groups
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
    bpy.ops.object.vertex_group_normalize_all()
    bpy.ops.object.mode_set(mode='OBJECT')

    vg_count = len(mesh_obj.vertex_groups)
    print(f"  [SKIN] {vg_count} vertex groups created", flush=True)


# ═══════════════════════════════════════════════════════════
# STAGE 4: Create PBR Material
# ═══════════════════════════════════════════════════════════

def stage_create_material(
    mesh_obj: bpy.types.Object,
    albedo_path: str = None,
    normal_path: str = None,
):
    """Create Principled BSDF material with optional textures."""
    emit_progress("create_material", 0.55)

    mat = bpy.data.materials.new("AvatarSkin")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    # Get Principled BSDF (created by default)
    bsdf = nodes.get("Principled BSDF")
    if bsdf is None:
        bsdf = nodes.new("ShaderNodeBsdfPrincipled")

    # Skin-like defaults
    bsdf.inputs["Roughness"].default_value = 0.5
    bsdf.inputs["Specular IOR Level"].default_value = 0.5
    # SSS for skin (Blender 4.x)
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.3
        bsdf.inputs["Subsurface Radius"].default_value = (0.95, 0.6, 0.5)

    # Albedo texture
    if albedo_path and os.path.exists(albedo_path):
        tex_node = nodes.new("ShaderNodeTexImage")
        tex_node.image = bpy.data.images.load(albedo_path)
        tex_node.image.colorspace_settings.name = 'sRGB'
        links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
        print(f"  [MATERIAL] Albedo: {albedo_path}", flush=True)
    else:
        # Default skin color
        bsdf.inputs["Base Color"].default_value = (0.76, 0.60, 0.50, 1.0)

    # Normal map
    if normal_path and os.path.exists(normal_path):
        normal_tex = nodes.new("ShaderNodeTexImage")
        normal_tex.image = bpy.data.images.load(normal_path)
        normal_tex.image.colorspace_settings.name = 'Non-Color'
        normal_map = nodes.new("ShaderNodeNormalMap")
        normal_map.inputs["Strength"].default_value = 1.0
        links.new(normal_tex.outputs["Color"], normal_map.inputs["Color"])
        links.new(normal_map.outputs["Normal"], bsdf.inputs["Normal"])
        print(f"  [MATERIAL] Normal map: {normal_path}", flush=True)

    # Assign material to mesh
    if mesh_obj.data.materials:
        mesh_obj.data.materials[0] = mat
    else:
        mesh_obj.data.materials.append(mat)

    print(f"  [MATERIAL] PBR material created (SSS skin)", flush=True)


# ═══════════════════════════════════════════════════════════
# STAGE 5: Optimize Mesh
# ═══════════════════════════════════════════════════════════

def stage_optimize(mesh_obj: bpy.types.Object):
    """Clean mesh: remove doubles, recalculate normals, apply transforms."""
    emit_progress("optimize_mesh", 0.70)

    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.mode_set(mode='EDIT')

    # Remove duplicate vertices
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.0001)

    # Recalculate normals (outward facing)
    bpy.ops.mesh.normals_make_consistent(inside=False)

    bpy.ops.object.mode_set(mode='OBJECT')

    # Apply all transforms
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    print(f"  [OPTIMIZE] Mesh cleaned + transforms applied", flush=True)


# ═══════════════════════════════════════════════════════════
# STAGE 6: Export GLB with Draco Compression
# ═══════════════════════════════════════════════════════════

def stage_export_glb(output_path: str, draco_level: int = 6) -> dict:
    """Export scene as GLB with optional Draco compression."""
    emit_progress("export_glb", 0.85)

    # Ensure output directory exists
    os.makedirs(os.path.dirname(output_path) or ".", exist_ok=True)

    # Select all exportable objects
    bpy.ops.object.select_all(action='SELECT')

    # Export GLB (matches metahuman_automation_stack.py GLBExporter settings)
    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format='GLB',
        use_selection=False,
        export_apply=True,
        export_yup=True,                # Y-up for Three.js
        export_tangents=True,
        export_materials='EXPORT',
        export_colors=False,
        export_skins=True,              # Include skeleton
        export_animations=True,         # Include any animation clips
        export_morph=True,              # ARKit 52 blendshapes (if shape keys exist on mesh)
        export_draco_mesh_compression_enable=draco_level > 0,
        export_draco_mesh_compression_level=draco_level,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
    )

    if not os.path.exists(output_path):
        raise RuntimeError(f"GLB export failed — file not found at {output_path}")

    file_size = os.path.getsize(output_path)
    file_size_mb = round(file_size / (1024 * 1024), 2)

    # Count mesh stats
    mesh_obj = None
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH':
            mesh_obj = obj
            break

    poly_count = len(mesh_obj.data.polygons) if mesh_obj else 0
    vertex_count = len(mesh_obj.data.vertices) if mesh_obj else 0

    result = {
        "output_path": output_path,
        "file_size_mb": file_size_mb,
        "file_size_bytes": file_size,
        "poly_count": poly_count,
        "vertex_count": vertex_count,
        "has_skeleton": True,
        "has_material": True,
        "draco_enabled": draco_level > 0,
        "draco_level": draco_level,
        "format": "GLB",
    }

    print(f"  [EXPORT] GLB: {output_path} ({file_size_mb} MB, {poly_count} faces)", flush=True)
    return result


# ═══════════════════════════════════════════════════════════
# MAIN PIPELINE
# ═══════════════════════════════════════════════════════════

def run_pipeline(params: dict) -> dict:
    """
    Execute the full FLAME→GLB pipeline.

    Args:
        params: dict with keys:
            obj_path (str): Path to FLAME OBJ file
            output_path (str): Where to write the GLB
            albedo_path (str, optional): Path to albedo texture PNG
            normal_path (str, optional): Path to normal map PNG
            draco_level (int, optional): Draco compression level (0-6, default 6)
            job_id (str, optional): Job identifier for logging

    Returns:
        dict with output metadata (file_size, poly_count, etc.)
    """
    job_id = params.get("job_id", "unknown")
    print(f"\n{'='*60}", flush=True)
    print(f"  FLAME→GLB Pipeline (job: {job_id})", flush=True)
    print(f"{'='*60}", flush=True)

    obj_path = params["obj_path"]
    output_path = params["output_path"]
    albedo_path = params.get("albedo_path")
    normal_path = params.get("normal_path")
    draco_level = params.get("draco_level", 6)

    if not os.path.exists(obj_path):
        raise FileNotFoundError(f"FLAME OBJ not found: {obj_path}")

    # Run 6 stages
    mesh_obj = stage_import_mesh(obj_path)
    arm_obj = stage_create_skeleton(mesh_obj)
    stage_skin_mesh(mesh_obj, arm_obj)
    stage_create_material(mesh_obj, albedo_path, normal_path)
    stage_optimize(mesh_obj)

    # Check for existing shape keys and log
    if mesh_obj.data.shape_keys and mesh_obj.data.shape_keys.key_blocks:
        sk_count = len(mesh_obj.data.shape_keys.key_blocks) - 1  # exclude Basis
        sk_names = [kb.name for kb in mesh_obj.data.shape_keys.key_blocks if kb.name != "Basis"]
        print(f"  [MORPH] Found {sk_count} shape keys: {', '.join(sk_names[:5])}{'...' if sk_count > 5 else ''}", flush=True)
    else:
        print(f"  [MORPH] No shape keys found on mesh — morph targets will be empty in GLB", flush=True)

    result = stage_export_glb(output_path, draco_level)

    emit_progress("complete", 1.0)

    # Print final result as JSON (BlenderPool parses last JSON line with "result" key)
    print(json.dumps({"result": result}), flush=True)
    return result


# ═══════════════════════════════════════════════════════════
# CLI MODE (standalone testing)
# ═══════════════════════════════════════════════════════════

if __name__ == "__main__":
    # Parse CLI args (after --)
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []

    import argparse
    parser = argparse.ArgumentParser(description="FLAME OBJ → Rigged GLB")
    parser.add_argument("--obj", required=True, help="Input FLAME OBJ path")
    parser.add_argument("--output", default="avatar.glb", help="Output GLB path")
    parser.add_argument("--albedo", default=None, help="Albedo texture PNG")
    parser.add_argument("--normal", default=None, help="Normal map PNG")
    parser.add_argument("--draco", type=int, default=6, help="Draco compression level (0-6)")
    args = parser.parse_args(argv)

    run_pipeline({
        "obj_path": args.obj,
        "output_path": args.output,
        "albedo_path": args.albedo,
        "normal_path": args.normal,
        "draco_level": args.draco,
        "job_id": "cli_test",
    })
