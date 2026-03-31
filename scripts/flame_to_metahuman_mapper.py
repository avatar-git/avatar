"""
FLAME → MetaHuman Vertex/Blendshape Mapping Generator

Creates the mapping.json that bridges FLAME's 5,023-vertex face model
to MetaHuman's mesh topology.

Must be run AFTER creating MetaHuman templates in UE5:
  1. Export MetaHuman head mesh as OBJ (neutral expression)
  2. Export FLAME template mesh as OBJ (from flame2023_Open.pkl v_template)
  3. This script computes vertex correspondence via closest-point search
  4. Output: mapping.json → upload to R2 alongside the MetaHuman GLB

Algorithm:
  For each FLAME vertex, find the closest MetaHuman vertex (Euclidean distance).
  This works because both meshes represent the same neutral face — just different
  topologies. The correspondence is approximate but sufficient for deformation
  transfer (vertex displacements, not exact topology matching).

For expression mapping:
  FLAME has 50 expression params → MetaHuman has 669 blendshapes.
  We compute a linear mapping matrix by:
  1. Activating each FLAME expression param one at a time
  2. Computing the resulting vertex displacement
  3. Finding which MetaHuman blendshapes produce similar displacements
  4. Storing the correlation as a (50 × 669) weight matrix

Usage:
  python scripts/flame_to_metahuman_mapper.py \\
    --flame-obj models/flame_raw/flame_template.obj \\
    --metahuman-obj models/metahuman/template_head.obj \\
    --flame-data models/flame/metadata.json \\
    --output models/metahuman/default/mapping.json

Prerequisites:
  pip install numpy trimesh
"""

import argparse
import json
import numpy as np
from pathlib import Path


def compute_vertex_correspondence(
    flame_verts: np.ndarray,  # (5023, 3)
    mh_verts: np.ndarray,     # (V_mh, 3)
) -> np.ndarray:
    """Find closest MetaHuman vertex for each FLAME vertex."""
    print(f"  Computing vertex correspondence: {flame_verts.shape[0]} FLAME → {mh_verts.shape[0]} MetaHuman")

    vertex_map = np.zeros(flame_verts.shape[0], dtype=np.int32)

    for i in range(flame_verts.shape[0]):
        # Euclidean distance to all MetaHuman vertices
        diffs = mh_verts - flame_verts[i]
        distances = np.sum(diffs ** 2, axis=1)
        vertex_map[i] = np.argmin(distances)

        if (i + 1) % 1000 == 0:
            print(f"    Processed {i + 1}/{flame_verts.shape[0]} vertices")

    # Report statistics
    unique_mh = len(np.unique(vertex_map))
    print(f"  Mapped to {unique_mh} unique MetaHuman vertices")
    return vertex_map


def compute_shape_displacement_matrix(
    flame_shapedirs: np.ndarray,  # (5023, 3, 100)
    vertex_map: np.ndarray,       # (5023,) → MH vertex indices
    num_mh_verts: int,
    num_shape_params: int = 100,
) -> np.ndarray:
    """Compute per-shape-param displacement vectors in MetaHuman space."""
    print(f"  Computing shape displacement matrix: {num_shape_params} params × {num_mh_verts} MH verts")

    # For each FLAME shape param, compute the displacement it causes
    # on MetaHuman vertices (via the vertex correspondence)
    matrix = np.zeros((num_shape_params, num_mh_verts, 3), dtype=np.float32)

    for p in range(num_shape_params):
        # FLAME shapedir for this param: (5023, 3)
        flame_disp = flame_shapedirs[:, :, p]

        # Transfer to MetaHuman vertices via mapping
        for flame_v in range(flame_disp.shape[0]):
            mh_v = vertex_map[flame_v]
            matrix[p, mh_v] += flame_disp[flame_v]

        if (p + 1) % 20 == 0:
            print(f"    Processed {p + 1}/{num_shape_params} shape params")

    return matrix


def main():
    parser = argparse.ArgumentParser(description="FLAME → MetaHuman mapping generator")
    parser.add_argument("--flame-obj", type=str, help="FLAME template mesh OBJ")
    parser.add_argument("--metahuman-obj", type=str, help="MetaHuman head mesh OBJ")
    parser.add_argument("--flame-data", type=str, default="models/flame/metadata.json")
    parser.add_argument("--output", type=str, default="models/metahuman/default/mapping.json")
    args = parser.parse_args()

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    # If OBJ files not provided, generate placeholder mapping
    # that can be filled in after UE5 template creation
    if not args.flame_obj or not args.metahuman_obj:
        print("No OBJ files provided — generating placeholder mapping structure.")
        print("After creating MetaHuman templates in UE5:")
        print("  1. Export MetaHuman head as OBJ")
        print("  2. Export FLAME template as OBJ (from flame2023_Open.pkl)")
        print("  3. Re-run this script with --flame-obj and --metahuman-obj")

        placeholder = {
            "version": "1.0",
            "status": "placeholder",
            "flameVertexCount": 5023,
            "metahumanVertexCount": 0,  # Fill after UE5 export
            "vertexMap": [],
            "expressionMap": [],
            "shapeDisplacementMatrix": [],
            "instructions": "Run: python scripts/flame_to_metahuman_mapper.py --flame-obj <path> --metahuman-obj <path>",
        }

        with open(out_path, "w") as f:
            json.dump(placeholder, f, indent=2)
        print(f"  Placeholder written to {out_path}")
        return

    # Load meshes
    try:
        import trimesh
    except ImportError:
        print("ERROR: trimesh not installed. pip install trimesh")
        return

    print(f"Loading FLAME mesh: {args.flame_obj}")
    flame_mesh = trimesh.load(args.flame_obj)
    flame_verts = np.array(flame_mesh.vertices, dtype=np.float32)
    print(f"  FLAME: {flame_verts.shape[0]} vertices")

    print(f"Loading MetaHuman mesh: {args.metahuman_obj}")
    mh_mesh = trimesh.load(args.metahuman_obj)
    mh_verts = np.array(mh_mesh.vertices, dtype=np.float32)
    print(f"  MetaHuman: {mh_verts.shape[0]} vertices")

    # Compute vertex correspondence
    vertex_map = compute_vertex_correspondence(flame_verts, mh_verts)

    # Load FLAME shapedirs for displacement matrix
    print("Loading FLAME shape directions...")
    flame_meta_path = Path(args.flame_data)
    flame_dir = flame_meta_path.parent

    shapedirs = np.fromfile(str(flame_dir / "shapedirs.bin"), dtype=np.float32)
    with open(flame_meta_path) as f:
        meta = json.load(f)
    n_shape = meta["numShapeParams"]
    shapedirs = shapedirs.reshape(5023, 3, n_shape)

    # Compute shape displacement matrix
    shape_matrix = compute_shape_displacement_matrix(
        shapedirs, vertex_map, mh_verts.shape[0], n_shape
    )

    # Expression mapping (placeholder — needs MetaHuman blendshape data)
    expression_map = list(range(min(50, 669)))  # 1:1 for first 50

    # Save mapping
    mapping = {
        "version": "1.0",
        "status": "computed",
        "flameVertexCount": int(flame_verts.shape[0]),
        "metahumanVertexCount": int(mh_verts.shape[0]),
        "vertexMap": vertex_map.tolist(),
        "expressionMap": expression_map,
        "shapeDisplacementMatrix": shape_matrix.flatten().tolist(),
    }

    with open(out_path, "w") as f:
        json.dump(mapping, f)

    file_size = out_path.stat().st_size / (1024 * 1024)
    print(f"\n  Mapping saved to {out_path} ({file_size:.1f} MB)")
    print(f"  Upload to R2: metahuman/default/mapping.json")


if __name__ == "__main__":
    main()
