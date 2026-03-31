"""
Export BFM→FLAME correspondence matrix for browser use.

Based on REAL source code from:
  vendor/BFM_to_FLAME/mesh_convert.py line 22-24:
    def convert_mesh(mesh, corr_setup):
        v = np.vstack((mesh.v, np.zeros_like(mesh.v)))
        return Mesh(corr_setup['mtx'].dot(v), corr_setup['f_out'])

The correspondence data is stored in vendor/BFM_to_FLAME/data/BFM_to_FLAME_corr.npz:
  - BFM2017_corr: { mtx: sparse(V_flame, 2*V_bfm), f_out, f_in }
  - BFM2009_corr: { mtx: sparse(V_flame, 2*V_bfm), f_out, f_in }

The mtx matrix performs barycentric interpolation from BFM vertex space
to FLAME vertex space. The zero-padding doubles BFM vertices as a convention
for the pre-computed correspondence.

For our pipeline: 3DDFA_V2 outputs BFM vertices → this mapping converts
them to FLAME topology → then FLAME forward model takes over.

Usage:
  python scripts/export_bfm_to_flame_mapping.py
"""

import json
import os
import numpy as np
from pathlib import Path


def export_mapping():
    corr_path = Path("vendor/BFM_to_FLAME/data/BFM_to_FLAME_corr.npz")
    if not corr_path.exists():
        print(f"ERROR: Correspondence file not found at {corr_path}")
        print("Download from BFM_to_FLAME repo's data/ directory")
        return

    print(f"Loading BFM→FLAME correspondence from {corr_path}")
    data = np.load(str(corr_path), allow_pickle=True)

    out_dir = Path("models/flame")
    out_dir.mkdir(parents=True, exist_ok=True)

    # Export BFM2017 correspondence (most common for 3DDFA_V2)
    for variant in ['BFM2017_corr', 'BFM2009_corr']:
        if variant not in data:
            continue

        corr = data[variant].item()
        mtx = corr['mtx']

        # Convert sparse matrix to CSR format for efficient browser use
        if hasattr(mtx, 'tocsr'):
            mtx_csr = mtx.tocsr()
        else:
            from scipy import sparse
            mtx_csr = sparse.csr_matrix(mtx)

        prefix = variant.replace('_corr', '').lower()

        # Save CSR components as binary
        np.array(mtx_csr.data, dtype=np.float32).tofile(str(out_dir / f'{prefix}_mtx_data.bin'))
        np.array(mtx_csr.indices, dtype=np.int32).tofile(str(out_dir / f'{prefix}_mtx_indices.bin'))
        np.array(mtx_csr.indptr, dtype=np.int32).tofile(str(out_dir / f'{prefix}_mtx_indptr.bin'))

        f_out = np.array(corr['f_out'], dtype=np.uint16)
        np.array(f_out).tofile(str(out_dir / f'{prefix}_faces.bin'))

        meta = {
            'shape': list(mtx_csr.shape),
            'nnz': int(mtx_csr.nnz),
            'faces_shape': list(f_out.shape),
        }

        print(f"  {variant}: mtx {mtx_csr.shape}, nnz={mtx_csr.nnz}, faces {f_out.shape}")

        with open(out_dir / f'{prefix}_metadata.json', 'w') as f:
            json.dump(meta, f, indent=2)

    print("BFM→FLAME mapping exported.")
    print("Usage in browser: load CSR components → sparse matmul with BFM vertices")


if __name__ == '__main__':
    export_mapping()
