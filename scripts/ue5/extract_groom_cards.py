"""
UE 5.7 Groom Card Mesh Extraction Script

Called by: UnrealEditor-Cmd.exe Project.uproject -ExecutePythonScript=extract_groom_cards.py

This script runs inside Unreal Engine's Python environment to:
1. Enumerate all MetaHuman groom card meshes (hair, eyebrows, eyelashes, beards)
2. Export each as FBX at LOD 2-3 (card meshes, not strands)
3. Export associated textures (diffuse, alpha, root gradient, flow map)
4. Generate a manifest.json cataloging all extracted assets

Output Structure:
  /tmp/morphaze-groom-export/
  ├── manifest.json
  ├── hair/
  │   ├── Hair_S_Coil_LOD2.fbx
  │   ├── Hair_S_Coil_Diffuse.png
  │   ├── Hair_S_Coil_Alpha.png
  │   └── ...
  ├── eyebrows/
  ├── eyelashes/
  └── beards/

After extraction, run scripts/blender/groom_to_glb.py to convert FBX → GLB with Draco + KTX2.
Then run scripts/upload_to_r2.sh to upload to Cloudflare R2 CDN.

CLI Arguments:
  -outputDir=/tmp/morphaze-groom-export   Export directory
  -lodLevel=2                             Target LOD (2=cards, 0=strands)
  -metahumanContentPath=/Game/MetaHumans  Content path prefix
"""

import sys
import os
import json
import argparse

def parse_args():
    parser = argparse.ArgumentParser(description='MetaHuman Groom Card Extraction')
    parser.add_argument('-outputDir', type=str, default='/tmp/morphaze-groom-export')
    parser.add_argument('-lodLevel', type=int, default=2)
    parser.add_argument('-metahumanContentPath', type=str, default='/Game/MetaHumans')
    args, _ = parser.parse_known_args()
    return args

def main():
    args = parse_args()
    output_dir = args.outputDir
    lod_level = args.lodLevel
    content_path = args.metahumanContentPath

    # Ensure UE5 Python API is available
    try:
        import unreal
    except ImportError:
        print("ERROR: This script must be run inside Unreal Engine's Python environment.")
        print("Usage: UnrealEditor-Cmd <Project.uproject> -ExecutePythonScript=extract_groom_cards.py")
        sys.exit(1)

    # Create output directories
    categories = ['hair', 'eyebrows', 'eyelashes', 'beards']
    for cat in categories:
        os.makedirs(os.path.join(output_dir, cat), exist_ok=True)

    manifest = {
        'version': 1,
        'extractedAt': None,
        'lodLevel': lod_level,
        'assets': []
    }

    # Get current timestamp
    from datetime import datetime
    manifest['extractedAt'] = datetime.utcnow().isoformat() + 'Z'

    # Define search paths for each category
    search_paths = {
        'hair': [
            f'{content_path}/Common/FemaleHair/Hair',
            f'{content_path}/Common/MaleHair/Hair',
            f'{content_path}/Ada/FemaleHair/Hair',
        ],
        'eyebrows': [
            f'{content_path}/Common/Face/Eyebrows',
            f'{content_path}/Ada/FemaleHair/Hair',  # Eyebrows sometimes nested here
        ],
        'eyelashes': [
            f'{content_path}/Common/Face/Eyelashes',
            f'{content_path}/Ada/FemaleHair/Hair',
        ],
        'beards': [
            f'{content_path}/Common/FacialHair',
            f'{content_path}/Common/Face/FacialHair',
        ],
    }

    asset_registry = unreal.AssetRegistryHelpers.get_asset_registry()

    for category, paths in search_paths.items():
        print(f"\n{'='*60}")
        print(f"Scanning category: {category}")
        print(f"{'='*60}")

        for search_path in paths:
            # Find all StaticMesh or SkeletalMesh assets with "Cards" or "CardsMesh" in name
            filter_obj = unreal.ARFilter()
            filter_obj.package_paths = [search_path]
            filter_obj.recursive_paths = True

            assets = asset_registry.get_assets(filter_obj)

            for asset_data in assets:
                asset_name = str(asset_data.asset_name)
                asset_path = str(asset_data.package_name)

                # Filter for card meshes at target LOD
                is_card_mesh = 'CardsMesh' in asset_name or 'Cards' in asset_name
                is_target_lod = f'LOD{lod_level}' in asset_name or (is_card_mesh and 'LOD' not in asset_name)
                is_groom = 'Groom' not in asset_name  # Skip groom bindings, we want meshes

                if not (is_card_mesh and is_target_lod and is_groom):
                    continue

                print(f"  Found: {asset_name}")

                # Load the asset
                loaded_asset = unreal.EditorAssetLibrary.load_asset(asset_path)
                if loaded_asset is None:
                    print(f"  WARNING: Could not load {asset_path}")
                    continue

                # Export as FBX
                fbx_filename = f"{asset_name}.fbx"
                fbx_path = os.path.join(output_dir, category, fbx_filename)

                export_task = unreal.AssetExportTask()
                export_task.object = loaded_asset
                export_task.filename = fbx_path
                export_task.automated = True
                export_task.replace_identical = True
                export_task.prompt = False

                success = unreal.Exporter.run_asset_export_task(export_task)
                if success:
                    file_size = os.path.getsize(fbx_path) if os.path.exists(fbx_path) else 0
                    print(f"  Exported: {fbx_path} ({file_size // 1024} KB)")

                    manifest['assets'].append({
                        'name': asset_name,
                        'category': category,
                        'lodLevel': lod_level,
                        'format': 'fbx',
                        'path': f"{category}/{fbx_filename}",
                        'sizeBytes': file_size,
                        'sourcePath': asset_path,
                    })
                else:
                    print(f"  ERROR: Export failed for {asset_name}")

    # Export textures associated with groom materials
    print(f"\n{'='*60}")
    print("Scanning for groom textures...")
    print(f"{'='*60}")

    texture_paths = [
        f'{content_path}/Common/FemaleHair/Textures',
        f'{content_path}/Common/Face/Textures',
        f'{content_path}/Common/Materials/Textures',
        f'{content_path}/Ada/FemaleHair/Textures',
    ]

    for tex_search_path in texture_paths:
        filter_obj = unreal.ARFilter()
        filter_obj.package_paths = [tex_search_path]
        filter_obj.recursive_paths = True
        filter_obj.class_names = ['Texture2D']

        tex_assets = asset_registry.get_assets(filter_obj)

        for asset_data in tex_assets:
            tex_name = str(asset_data.asset_name)
            tex_asset_path = str(asset_data.package_name)

            # Only export hair-related textures
            is_hair_tex = any(kw in tex_name.lower() for kw in [
                'hair', 'eyebrow', 'eyelash', 'beard', 'peachfuzz',
                'diffuse', 'alpha', 'root', 'flow', 'depth', 'id'
            ])
            if not is_hair_tex:
                continue

            # Determine category from name
            if 'eyebrow' in tex_name.lower():
                tex_category = 'eyebrows'
            elif 'eyelash' in tex_name.lower():
                tex_category = 'eyelashes'
            elif 'beard' in tex_name.lower() or 'facial' in tex_name.lower():
                tex_category = 'beards'
            else:
                tex_category = 'hair'

            loaded_tex = unreal.EditorAssetLibrary.load_asset(tex_asset_path)
            if loaded_tex is None:
                continue

            png_filename = f"{tex_name}.png"
            png_path = os.path.join(output_dir, tex_category, png_filename)

            export_task = unreal.AssetExportTask()
            export_task.object = loaded_tex
            export_task.filename = png_path
            export_task.automated = True
            export_task.replace_identical = True
            export_task.prompt = False

            success = unreal.Exporter.run_asset_export_task(export_task)
            if success and os.path.exists(png_path):
                file_size = os.path.getsize(png_path)
                print(f"  Texture: {png_path} ({file_size // 1024} KB)")

                manifest['assets'].append({
                    'name': tex_name,
                    'category': tex_category,
                    'lodLevel': 0,
                    'format': 'png',
                    'path': f"{tex_category}/{png_filename}",
                    'sizeBytes': file_size,
                    'sourcePath': tex_asset_path,
                    'textureType': _classify_texture(tex_name),
                })

    # Write manifest
    manifest_path = os.path.join(output_dir, 'manifest.json')
    with open(manifest_path, 'w') as f:
        json.dump(manifest, f, indent=2)

    print(f"\n{'='*60}")
    print(f"EXTRACTION COMPLETE")
    print(f"  Assets: {len(manifest['assets'])}")
    print(f"  Manifest: {manifest_path}")
    print(f"  Output: {output_dir}")
    print(f"{'='*60}")


def _classify_texture(name):
    """Classify texture type from filename."""
    name_lower = name.lower()
    if 'diffuse' in name_lower or 'color' in name_lower:
        return 'diffuse'
    elif 'alpha' in name_lower or 'opacity' in name_lower:
        return 'alpha'
    elif 'root' in name_lower:
        return 'rootGradient'
    elif 'flow' in name_lower or 'tangent' in name_lower:
        return 'flowMap'
    elif 'depth' in name_lower or 'ao' in name_lower:
        return 'depthAO'
    elif 'id' in name_lower:
        return 'strandId'
    return 'unknown'


if __name__ == '__main__':
    main()
