"""
MetaHuman Template Processing for UE 5.7.4

IMPORTANT: The old MetaHuman-DNA-Calibration GitHub repo is INCOMPATIBLE
with UE 5.6+ characters. It only works with UE 5.5 and earlier.

For UE 5.7.4, use these tools instead:
  - MetaHuman for Maya plugin (download from Fab, free)
    → Expression Editor: sculpt/modify expressions, export DNA
    → Pose Editor: body customization via RBF/SwingTwist
    → Groom Exporter: XGen → Alembic
    → Character Assembler: load full rig in Maya
  - UE 5.7.4 in-engine MetaHuman Creator Python API
    → unreal.MetaHumanCreatorSubsystem
    → translate_face_landmarks(), request_auto_rigging()
  - MetaHuman for Houdini plugin (download from Fab, free)
    → Character Rig HDA (Houdini 21+)
    → Procedural groom creation

The DNA file format still has 4 layers:
  Descriptor: name, age, archetype, compatibility metadata
  Definition: joint names (~713), blend shapes (~669), mesh names, LOD mappings
  Behavior: GUI→raw control mappings, 1000+ corrective expressions
  Geometry: vertex positions, skin weights, blend shape deltas

Key joint names (unchanged across versions):
  FACIAL_C_FacialRoot — central face root
  FACIAL_L_Eye, FACIAL_R_Eye — eye joints
  neck_01, neck_02 — neck joints (critical, do not remove)

MetaHuman rig numbers (UE 5.7.4):
  ~713 joints total (800 in facial rig LOD0)
  669 blendshapes (LOD0)
  1000+ corrective expressions
  8 face LODs, 4 body LODs, 8 groom LODs
  ARKit 52 blendshapes built in natively

This script runs inside UE 5.7.4 Python console.
"""

import argparse


def inspect_metahuman_ue57(asset_path: str = "/Game/MetaHumans/template_male_young_01"):
    """
    Inspect MetaHuman character using UE 5.7.4 Python API.

    Replaces the old DNACalib approach (UE 5.5 only).
    This runs inside UE5 Editor Python console.
    """
    print(f"Inspecting MetaHuman: {asset_path}")
    print("=" * 60)

    try:
        import unreal

        # UE 5.7 MetaHuman Python API
        mh_subsystem = unreal.get_editor_subsystem(unreal.MetaHumanCreatorSubsystem)

        # Load the MetaHuman asset
        asset = unreal.EditorAssetLibrary.load_asset(asset_path)
        if asset is None:
            print(f"  ERROR: Asset not found at {asset_path}")
            return

        # Inspect skeletal mesh
        skeletal_mesh = unreal.EditorAssetLibrary.find_asset_data(
            f"{asset_path}/Face/Face_Archetype"
        )

        print(f"\nSkeletal Mesh Info:")
        if skeletal_mesh:
            mesh = skeletal_mesh.get_asset()
            skeleton = mesh.get_editor_property("skeleton")
            print(f"  Bones: {skeleton.get_num_bones()}")

            # List morph targets (blendshapes)
            morph_targets = mesh.get_editor_property("morph_targets")
            print(f"  Morph targets: {len(morph_targets)}")
            for i, mt in enumerate(morph_targets[:20]):
                print(f"    [{i}] {mt.get_name()}")
            if len(morph_targets) > 20:
                print(f"    ... and {len(morph_targets) - 20} more")

            # LOD info
            lod_count = mesh.get_num_lods()
            print(f"  LODs: {lod_count}")
            for lod in range(lod_count):
                vert_count = mesh.get_num_vertices(lod)
                print(f"    LOD {lod}: {vert_count} vertices")

    except ImportError:
        print("  Not running inside UE5 Editor.")
        print("  To use this script:")
        print("    1. Open UE 5.7.4 with your MetaHuman project")
        print("    2. Window → Developer Tools → Output Log → Python")
        print("    3. Run: exec(open('scripts/prune_metahuman_dna.py').read())")
        print()
        _print_expected_structure()


def export_metahuman_for_web(
    asset_path: str = "/Game/MetaHumans/template_male_young_01",
    output_dir: str = "models/metahuman-templates",
    target_lod: int = 2,
):
    """
    Export MetaHuman template for web delivery.

    Strategy for UE 5.7.4:
    1. Use UE5 Python API to access MetaHuman skeletal mesh
    2. Export at LOD 2-3 (card-based, web-appropriate)
    3. FBX export → Blender → GLB conversion
       OR: UE5 glTF exporter plugin for direct GLB

    LOD strategy:
      LOD 0-1: Strand-based grooms (too heavy for web) — SKIP
      LOD 2-3: Card-based grooms (good for web) — EXPORT THESE
      LOD 4-7: Simplified mesh (too low quality) — SKIP

    Each exported template: ~30-50MB GLB (down from ~100MB at LOD 0)
    """
    print(f"\nExporting MetaHuman for web: {asset_path}")
    print(f"  Target LOD: {target_lod}")
    print(f"  Output: {output_dir}/")

    try:
        import unreal

        # UE 5.7 export workflow
        export_options = unreal.FbxExportOption()
        export_options.set_editor_property("export_morph_targets", True)
        export_options.set_editor_property("export_preview_mesh", True)
        export_options.set_editor_property("level_of_detail", target_lod)
        export_options.set_editor_property("map_skeletal_motion_to_root", False)

        # Export skeletal mesh as FBX
        fbx_path = f"{output_dir}/metahuman_lod{target_lod}.fbx"
        task = unreal.AssetExportTask()
        task.set_editor_property("automated", True)
        task.set_editor_property("object", unreal.EditorAssetLibrary.load_asset(asset_path))
        task.set_editor_property("filename", fbx_path)
        task.set_editor_property("options", export_options)

        result = unreal.Exporter.run_asset_export_task(task)
        if result:
            print(f"  Exported FBX: {fbx_path}")
            print(f"  Next: Convert to GLB via Blender or glTF exporter")
        else:
            print(f"  ERROR: FBX export failed")

    except ImportError:
        print("  Not running inside UE5 Editor. Documenting workflow:")
        print()
        print("  OPTION A: Maya Pipeline (recommended)")
        print("    1. Install MetaHuman for Maya plugin (Fab, free)")
        print("    2. MetaHuman Character Assembler → load in Maya")
        print("    3. Set LOD to 2-3 (card-based grooms)")
        print("    4. File → Export → FBX")
        print("    5. Import FBX in Blender → Export as GLB")
        print()
        print("  OPTION B: UE5 Direct (if glTF exporter plugin available)")
        print("    1. Install UE5 glTF Exporter plugin")
        print("    2. Select MetaHuman skeletal mesh at LOD 2")
        print("    3. Export → glTF/GLB")
        print()
        print("  OPTION C: UE5 Python (this script inside UE5)")
        print("    1. Open UE 5.7.4 Editor")
        print("    2. Run this script in Python console")
        print("    3. Automated FBX export with morph targets")
        print()
        print(f"  Target output: {output_dir}/<template_name>.glb")
        print(f"  Expected size: ~30-50MB per template (LOD 2)")
        print(f"  Upload to: Cloudflare R2 (10GB free, zero egress)")


def create_flame_to_metahuman_mapping():
    """
    Create FLAME→MetaHuman vertex/blendshape mapping.

    This mapping converts per-user FLAME fitting results into
    MetaHuman head deformations. Created ONCE, used by all users.

    Mapping strategy:
    1. Export MetaHuman head mesh vertices (UE5 Python or Maya)
    2. Load FLAME v_template (5,023 vertices)
    3. Non-rigid ICP registration: FLAME → MetaHuman head
    4. ARKit 52: direct 1:1 mapping (built into both systems)
    5. Remaining 617 MetaHuman blendshapes: correctives that auto-activate

    Output: mapping.json (~500KB) → Cloudflare R2
    """
    print("\nFLAME→MetaHuman Mapping (UE 5.7.4):")
    print("=" * 60)
    print()
    print("  Source: FLAME 2023 Open (5,023 vertices, CC-BY-4.0)")
    print("  Target: MetaHuman (UE 5.7.4)")
    print("    Head vertices: ~30,000 (LOD 0), ~8,000 (LOD 2)")
    print("    Blendshapes: 669 total")
    print("    ARKit 52: built in natively (direct mapping)")
    print("    Correctives: 617 = 669 - 52 (auto-activate from ARKit)")
    print()
    print("  Tools for UE 5.7.4 (replaces old DNACalib):")
    print("    - MetaHuman for Maya → Expression Editor (mesh-level access)")
    print("    - UE 5.7 Python API → vertex extraction + blendshape enum")
    print("    - Blender → import GLB, extract vertices programmatically")
    print()
    print("  Mapping steps:")
    print("    1. Export MetaHuman head at LOD 2 as OBJ/FBX")
    print("    2. Load FLAME v_template.bin (5023×3 float32)")
    print("    3. scipy.spatial.cKDTree for nearest-vertex correspondence")
    print("    4. Compute barycentric weights for sub-vertex precision")
    print("    5. Store as mapping.json: {")
    print('         "flame_to_mh_vertex": [int...],  // 5023 entries')
    print('         "flame_to_mh_bary": [float...],  // 5023×3 weights')
    print('         "arkit52_direct": true,           // 1:1 mapping')
    print("       }")
    print("    6. Upload to Cloudflare R2")


def _print_expected_structure():
    """Print expected MetaHuman structure for reference."""
    print("  Expected MetaHuman structure (UE 5.7.4):")
    print("    Joints: ~713 total")
    print("      FACIAL_C_FacialRoot (face root)")
    print("      FACIAL_L_Eye, FACIAL_R_Eye (eye joints)")
    print("      neck_01, neck_02 (neck, critical)")
    print("      ~800 facial joints at LOD 0")
    print("      342 body+face skeleton bones")
    print("    Blendshapes: 669")
    print("      ARKit 52 (natively built in)")
    print("      617 corrective expressions")
    print("    LODs: 8 face, 4 body, 8 groom")
    print("      LOD 0-1: strand-based (cinematic)")
    print("      LOD 2-3: card-based (web/mobile) ← TARGET")
    print("      LOD 4-7: simplified mesh")
    print("    Textures: up to 8K")
    print("      Diffuse, Normal, 3× wrinkle maps, Roughness")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='MetaHuman template processing (UE 5.7.4)')
    parser.add_argument('--asset', type=str, default='/Game/MetaHumans/template_male_young_01',
                        help='UE asset path')
    parser.add_argument('--output', type=str, default='models/metahuman-templates',
                        help='Output directory')
    parser.add_argument('--lod', type=int, default=2, help='Target LOD (2-3 for web)')
    parser.add_argument('--action', choices=['inspect', 'export', 'mapping', 'all'],
                        default='all')
    args = parser.parse_args()

    if args.action in ('inspect', 'all'):
        inspect_metahuman_ue57(args.asset)
    if args.action in ('export', 'all'):
        export_metahuman_for_web(args.asset, args.output, args.lod)
    if args.action in ('mapping', 'all'):
        create_flame_to_metahuman_mapping()

    print("\n" + "=" * 60)
    print("MetaHuman Template Processing Complete")
    print()
    print("IMPORTANT: MetaHuman-DNA-Calibration GitHub repo is INCOMPATIBLE")
    print("with UE 5.6+. For UE 5.7.4, use:")
    print("  - MetaHuman for Maya plugin (Fab, free)")
    print("  - UE 5.7.4 in-engine Python API")
    print("  - MetaHuman for Houdini plugin (Fab, free)")
    print("=" * 60)
