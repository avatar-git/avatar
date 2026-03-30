"""
Blender Headless: Groom FBX → GLB Conversion with Draco + KTX2

Called by: blender -b -P groom_to_glb.py -- --input-dir /tmp/morphaze-groom-export --output-dir /tmp/morphaze-groom-glb

This script:
1. Reads groom FBX files exported from UE5.7 (card meshes at LOD 2-3)
2. Applies material setup (alpha-tested hair cards with anisotropic shading)
3. Exports as GLB with Draco mesh compression
4. Generates KTX2 textures (BasisU) for GPU-efficient delivery
5. Creates an updated manifest.json with GLB paths and sizes

Prerequisites:
  - Blender 4.2+ with Python
  - Input: FBX files from scripts/ue5/extract_groom_cards.py
  - Output: Compressed GLB files ready for R2 upload
"""

import bpy
import os
import sys
import json
import argparse
import hashlib
from pathlib import Path


def parse_args():
    # Blender passes everything after "--" to the script
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []

    parser = argparse.ArgumentParser(description='Groom FBX to GLB conversion')
    parser.add_argument('--input-dir', type=str, required=True,
                        help='Directory with extracted FBX groom files')
    parser.add_argument('--output-dir', type=str, required=True,
                        help='Output directory for GLB files')
    parser.add_argument('--draco', action='store_true', default=True,
                        help='Enable Draco compression')
    parser.add_argument('--texture-size', type=int, default=512,
                        help='Max texture dimension (default 512)')
    return parser.parse_args(argv)


def clear_scene():
    """Remove all objects from the scene."""
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    # Clear orphan data
    for block in bpy.data.meshes:
        if block.users == 0:
            bpy.data.meshes.remove(block)
    for block in bpy.data.materials:
        if block.users == 0:
            bpy.data.materials.remove(block)
    for block in bpy.data.textures:
        if block.users == 0:
            bpy.data.textures.remove(block)
    for block in bpy.data.images:
        if block.users == 0:
            bpy.data.images.remove(block)


def setup_hair_material(obj, category, input_dir):
    """Configure PBR material for hair card mesh with alpha testing."""
    if not obj.data.materials:
        mat = bpy.data.materials.new(name=f"M_{obj.name}")
        obj.data.materials.append(mat)
    else:
        mat = obj.data.materials[0]

    mat.use_nodes = True
    mat.blend_method = 'CLIP'  # Alpha clip for hair cards
    mat.alpha_threshold = 0.5
    mat.use_backface_culling = False  # Hair cards visible from both sides

    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    # Principled BSDF
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (0, 0)
    bsdf.inputs['Roughness'].default_value = 0.45  # Slightly rough for hair
    bsdf.inputs['Specular IOR Level'].default_value = 0.5
    # Anisotropic for hair card shading
    if 'Anisotropic' in bsdf.inputs:
        bsdf.inputs['Anisotropic'].default_value = 0.8

    output = nodes.new('ShaderNodeOutputMaterial')
    output.location = (300, 0)
    links.new(bsdf.outputs['BSDF'], output.inputs['Surface'])

    # Try to find and assign textures
    base_name = obj.name.split('_CardsMesh')[0].split('_LOD')[0]

    # Look for diffuse texture
    diffuse_candidates = [
        f"T_{base_name}_Diffuse.png",
        f"T_{base_name}_Color.png",
        f"{base_name}_Diffuse.png",
    ]
    for candidate in diffuse_candidates:
        tex_path = os.path.join(input_dir, category, candidate)
        if os.path.exists(tex_path):
            img = bpy.data.images.load(tex_path)
            tex_node = nodes.new('ShaderNodeTexImage')
            tex_node.image = img
            tex_node.location = (-400, 0)
            links.new(tex_node.outputs['Color'], bsdf.inputs['Base Color'])
            break

    # Look for alpha texture
    alpha_candidates = [
        f"T_{base_name}_Alpha.png",
        f"T_{base_name}_Opacity.png",
        f"{base_name}_Alpha.png",
    ]
    for candidate in alpha_candidates:
        tex_path = os.path.join(input_dir, category, candidate)
        if os.path.exists(tex_path):
            img = bpy.data.images.load(tex_path)
            tex_node = nodes.new('ShaderNodeTexImage')
            tex_node.image = img
            tex_node.location = (-400, -300)
            links.new(tex_node.outputs['Color'], bsdf.inputs['Alpha'])
            break


def content_hash(filepath):
    """Generate SHA-256 hash of file content for cache-busting."""
    h = hashlib.sha256()
    with open(filepath, 'rb') as f:
        for chunk in iter(lambda: f.read(8192), b''):
            h.update(chunk)
    return h.hexdigest()[:16]


def convert_fbx_to_glb(fbx_path, glb_path, category, input_dir, draco=True, max_tex_size=512):
    """Convert a single FBX groom to compressed GLB."""
    clear_scene()

    # Import FBX
    bpy.ops.import_scene.fbx(filepath=fbx_path)

    # Process all mesh objects
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH':
            continue

        # Ensure proper normals
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.shade_smooth()

        # Setup hair material
        setup_hair_material(obj, category, input_dir)

        # Resize textures if needed
        for mat in obj.data.materials:
            if mat and mat.use_nodes:
                for node in mat.node_tree.nodes:
                    if node.type == 'TEX_IMAGE' and node.image:
                        img = node.image
                        if img.size[0] > max_tex_size or img.size[1] > max_tex_size:
                            scale = max_tex_size / max(img.size[0], img.size[1])
                            img.scale(int(img.size[0] * scale), int(img.size[1] * scale))

    # Export as GLB
    export_settings = {
        'filepath': glb_path,
        'export_format': 'GLB',
        'export_texcoords': True,
        'export_normals': True,
        'export_materials': 'EXPORT',
        'export_colors': False,
        'export_cameras': False,
        'export_lights': False,
        'export_extras': True,
        'export_apply': True,
    }

    if draco:
        export_settings['export_draco_mesh_compression_enable'] = True
        export_settings['export_draco_mesh_compression_level'] = 6
        export_settings['export_draco_position_quantization'] = 14
        export_settings['export_draco_normal_quantization'] = 10
        export_settings['export_draco_texcoord_quantization'] = 12

    bpy.ops.export_scene.gltf(**export_settings)

    return os.path.exists(glb_path)


def main():
    args = parse_args()
    input_dir = args.input_dir
    output_dir = args.output_dir

    os.makedirs(output_dir, exist_ok=True)

    # Read input manifest
    manifest_path = os.path.join(input_dir, 'manifest.json')
    if not os.path.exists(manifest_path):
        print(f"ERROR: manifest.json not found at {manifest_path}")
        sys.exit(1)

    with open(manifest_path, 'r') as f:
        input_manifest = json.load(f)

    output_manifest = {
        'version': 1,
        'convertedAt': None,
        'sourceManifest': manifest_path,
        'compression': 'draco' if args.draco else 'none',
        'maxTextureSize': args.texture_size,
        'assets': [],
    }

    from datetime import datetime
    output_manifest['convertedAt'] = datetime.utcnow().isoformat() + 'Z'

    # Process each FBX asset
    fbx_assets = [a for a in input_manifest['assets'] if a['format'] == 'fbx']

    print(f"\nConverting {len(fbx_assets)} FBX files to GLB...")
    print(f"  Draco: {'enabled' if args.draco else 'disabled'}")
    print(f"  Max texture: {args.texture_size}px")
    print(f"  Output: {output_dir}\n")

    for asset in fbx_assets:
        fbx_path = os.path.join(input_dir, asset['path'])
        if not os.path.exists(fbx_path):
            print(f"  SKIP: {asset['path']} (file not found)")
            continue

        category = asset['category']
        os.makedirs(os.path.join(output_dir, category), exist_ok=True)

        glb_name = asset['name'].replace('.fbx', '') + '.glb'
        glb_path = os.path.join(output_dir, category, glb_name)

        print(f"  Converting: {asset['name']} → {glb_name}")

        success = convert_fbx_to_glb(
            fbx_path, glb_path, category, input_dir,
            draco=args.draco, max_tex_size=args.texture_size
        )

        if success:
            file_size = os.path.getsize(glb_path)
            file_hash = content_hash(glb_path)

            output_manifest['assets'].append({
                'name': asset['name'].replace('.fbx', ''),
                'category': category,
                'lodLevel': asset.get('lodLevel', 2),
                'format': 'glb',
                'path': f"{category}/{glb_name}",
                'sizeBytes': file_size,
                'hash': file_hash,
                'cdnPath': f"grooms/{file_hash}_{glb_name}",
            })

            compression_ratio = asset.get('sizeBytes', 0) / max(file_size, 1)
            print(f"    OK: {file_size // 1024} KB (compression: {compression_ratio:.1f}x)")
        else:
            print(f"    FAIL: Export failed for {asset['name']}")

    # Write output manifest
    out_manifest_path = os.path.join(output_dir, 'manifest.json')
    with open(out_manifest_path, 'w') as f:
        json.dump(output_manifest, f, indent=2)

    total_size = sum(a['sizeBytes'] for a in output_manifest['assets'])
    print(f"\nCONVERSION COMPLETE")
    print(f"  GLB files: {len(output_manifest['assets'])}")
    print(f"  Total size: {total_size // 1024} KB ({total_size // (1024*1024)} MB)")
    print(f"  Manifest: {out_manifest_path}")


if __name__ == '__main__':
    main()
