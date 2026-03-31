"""
FLAME Binary Data Exporter — Not a neural network.

Loads FLAME PKL files, handles chumpy arrays, and exports typed binary arrays
for browser/runtime consumption.

Exports: flame_data/ directory with .bin files for:
  - faces.bin (int32)
  - v_template.bin (float32)
  - shapedirs.bin (float32)
  - posedirs.bin (float32)
  - J_regressor.bin (float32, sparse→dense)
  - weights.bin (float32)
  - kpt_ind.bin (int32)
"""
import json
from pathlib import Path

import numpy as np

from scripts.export.exporters import BaseExporter


def _to_numpy(val) -> np.ndarray:
    """Convert chumpy arrays or other types to numpy."""
    # Handle chumpy
    if hasattr(val, "r"):
        return np.array(val.r)
    if hasattr(val, "toarray"):
        # scipy sparse
        return np.array(val.toarray())
    return np.array(val)


class FlameDataExporter(BaseExporter):
    name = "flame_data"

    def preflight(self) -> bool:
        # Priority: FLAME 2023 (enhanced PCA basis, best quality, needs chumpy)
        #         → FLAME 2023 Open (CC-BY-4.0 redistributable, clean numpy, no chumpy)
        #         → FLAME 2020 (DECA training version, needs chumpy)
        #
        # FLAME 2023 is the most tuned model. The converter bridges 2023 ↔ 2023 Open.
        # Use 2023 for internal pipeline quality; use 2023 Open for redistribution.
        candidates = [
            ("FLAME2023", self.cfg.flame_raw_root / "FLAME2023" / "flame2023.pkl"),
            ("FLAME2023", self.cfg.flame_raw_root / "FLAME2023" / "generic_model.pkl"),
            ("FLAME2023Open", self.cfg.flame_raw_root / "FLAME2023Open" / "flame2023_Open.pkl"),
            ("FLAME2020", self.cfg.flame_raw_root / "FLAME2020" / "generic_model.pkl"),
            ("unknown", self.cfg.flame_raw_root / "generic_model.pkl"),
        ]
        self._flame_pkl = None
        self._flame_source = "unknown"
        for label, path in candidates:
            if path.exists():
                self._flame_pkl = path
                self._flame_source = label
                print(f"  [FLAME] Using {label}: {path.name}")
                break
        if self._flame_pkl is None:
            print(f"  [SKIP] No FLAME PKL found. Searched:")
            for label, path in candidates:
                print(f"         {label}: {path}")
            return False
        return True

    def load_model(self):
        import pickle

        with open(self._flame_pkl, "rb") as f:
            # FLAME PKL uses chumpy, need allow_pickle
            self._data = pickle.load(f, encoding="latin1")
        print(f"  [FLAME] Loaded PKL with keys: {list(self._data.keys())[:10]}...")
        self._flame_version = self._validate_flame_version()
        return self._data

    def _validate_flame_version(self) -> dict:
        """Validate FLAME model version and check compatibility with DECA training."""
        info = {"version": "unknown", "vertex_count": 0, "shape_params": 0, "warnings": []}

        if "v_template" in self._data:
            vt = _to_numpy(self._data["v_template"])
            info["vertex_count"] = vt.shape[0]
            if vt.shape != (5023, 3):
                info["warnings"].append(
                    f"v_template.shape={vt.shape}, expected (5023, 3) for standard FLAME"
                )
                print(f"  [FLAME] WARNING: v_template.shape={vt.shape}, expected (5023, 3)")
            else:
                print(f"  [FLAME] v_template: {vt.shape} OK")

        if "shapedirs" in self._data:
            sd = _to_numpy(self._data["shapedirs"])
            n_shape = sd.shape[-1] if len(sd.shape) == 3 else sd.shape[1]
            info["shape_params"] = n_shape
            if n_shape >= 400:
                info["version"] = "FLAME2023"
                print(f"  [FLAME] Detected FLAME2023 (shapedirs last dim={n_shape})")
            elif n_shape >= 300:
                info["version"] = "FLAME2020"
                print(f"  [FLAME] Detected FLAME2020 (shapedirs last dim={n_shape})")
            else:
                info["version"] = f"FLAME_unknown_{n_shape}"
                info["warnings"].append(
                    f"Unusual shapedirs dimension {n_shape}; DECA expects 300 (FLAME2020)"
                )
                print(f"  [FLAME] WARNING: Unusual shapedirs dimension {n_shape}")

            # DECA was trained with FLAME2020 (300 shape params)
            if n_shape != 300:
                warn = (
                    f"FLAME has {n_shape} shape params but DECA was trained with 300 (FLAME2020). "
                    f"Shape parameter slicing may be needed."
                )
                info["warnings"].append(warn)
                print(f"  [FLAME] WARNING: {warn}")

        return info

    def export_onnx(self) -> list[Path]:
        """Not ONNX — exports binary arrays."""
        out_dir = self.cfg.output_root / "flame_data"
        out_dir.mkdir(parents=True, exist_ok=True)
        outputs = []
        manifest = {}

        exports = {
            "faces": ("f", np.uint16),  # Uint16 — matches flame-compute.ts (max vertex idx 5022 < 65535)
            "v_template": ("v_template", np.float32),
            "shapedirs": ("shapedirs", np.float32),
            "posedirs": ("posedirs", np.float32),
            "J_regressor": ("J_regressor", np.float32),
            "weights": ("weights", np.float32),
            "J": ("J", np.float32),              # Joint rest positions (5, 3) — neck, jaw, 2 eyes, nose
            "kintree_table": ("kintree_table", np.int32),  # Kinematic tree (2, 5) — parent-child bone pairs
            "kpt_ind": ("kpt_ind", np.int32),     # Landmark vertex indices (FLAME2020 only)
            "tex_vt": ("vt", np.float32),         # UV coordinates (Nx2, FLAME2020 only)
            "tex_ft": ("ft", np.int32),           # Face UV indices (Fx3, FLAME2020 only)
        }

        # Load FLAME2020 as secondary source for keys missing from FLAME2023
        # (kpt_ind, vt, ft exist in FLAME2020 but not FLAME2023)
        secondary_data = {}
        flame2020_candidates = [
            self.cfg.flame_raw_root / "FLAME2020" / "generic_model.pkl",
            self.cfg.flame_raw_root / "FLAME2019" / "generic_model.pkl",
        ]
        for cand in flame2020_candidates:
            if cand.exists():
                try:
                    import pickle as _pkl
                    with open(cand, "rb") as _f:
                        secondary_data = _pkl.load(_f, encoding="latin1")
                    print(f"  [FLAME] Secondary source: {cand.name} ({len(secondary_data)} keys)")
                    break
                except Exception:
                    pass

        for name, (key, dtype) in exports.items():
            # Try primary (FLAME2023) first, then secondary (FLAME2020)
            if key not in self._data:
                if key in secondary_data:
                    print(f"  [FLAME] Key '{key}' from secondary source (FLAME2020)")
                    self._data[key] = secondary_data[key]
                else:
                    print(f"  [FLAME] Key '{key}' not found in any FLAME version, skipping {name}")
                    continue
            arr = _to_numpy(self._data[key]).astype(dtype)
            bin_path = out_dir / f"{name}.bin"
            arr.tofile(str(bin_path))
            manifest[name] = {
                "file": f"{name}.bin",
                "dtype": str(dtype),
                "shape": list(arr.shape),
                "bytes": arr.nbytes,
            }
            outputs.append(bin_path)
            print(f"  [FLAME] {name}: {arr.shape} ({dtype}) → {arr.nbytes:,} bytes")

        # FLAME 2023/Open has 400-dim shapedirs (300 shape + 100 expression combined).
        # DECA/EMOCA/MICA expect separate shape (100 or 300) and expression (50) bases.
        # Split shapedirs into DECA-compatible separate files.
        if "shapedirs" in self._data:
            sd = _to_numpy(self._data["shapedirs"]).astype(np.float32)
            n_total = sd.shape[-1] if len(sd.shape) == 3 else sd.shape[1]

            if n_total >= 400:
                # FLAME 2023/Open: first 300 = shape identity, next 100 = expression
                shape_basis = sd[:, :, :300] if len(sd.shape) == 3 else sd[:, :300]
                expr_basis = sd[:, :, 300:400] if len(sd.shape) == 3 else sd[:, 300:400]

                # Export DECA-compatible 100-dim shape basis (first 100 of 300)
                shape100 = sd[:, :, :100] if len(sd.shape) == 3 else sd[:, :100]
                for label, arr in [
                    ("shapedirs_300", shape_basis),
                    ("shapedirs_100", shape100),
                    ("exprdirs_100", expr_basis),
                ]:
                    p = out_dir / f"{label}.bin"
                    arr_f = arr.astype(np.float32)
                    arr_f.tofile(str(p))
                    manifest[label] = {
                        "file": f"{label}.bin",
                        "dtype": "float32",
                        "shape": list(arr_f.shape),
                        "bytes": arr_f.nbytes,
                        "note": "Split from FLAME2023 400-dim shapedirs for DECA compatibility",
                    }
                    outputs.append(p)
                    print(f"  [FLAME] {label}: {arr_f.shape} (split from 400-dim shapedirs)")

                # Also export DECA-style 50-dim expression (first 50 of the 100 expression dims)
                expr50 = expr_basis[:, :, :50] if len(expr_basis.shape) == 3 else expr_basis[:, :50]
                p = out_dir / "exprdirs_50.bin"
                expr50_f = expr50.astype(np.float32)
                expr50_f.tofile(str(p))
                manifest["exprdirs_50"] = {
                    "file": "exprdirs_50.bin",
                    "dtype": "float32",
                    "shape": list(expr50_f.shape),
                    "bytes": expr50_f.nbytes,
                    "note": "DECA-compatible 50-dim expression basis from FLAME2023",
                }
                outputs.append(p)
                print(f"  [FLAME] exprdirs_50: {expr50_f.shape} (DECA-compatible expression)")

        # ── FLAME Masks (face region vertex indices) ──
        masks_pkl = self.cfg.flame_raw_root / "FLAME_masks" / "FLAME_masks.pkl"
        if masks_pkl.exists():
            import pickle as pkl
            with open(masks_pkl, "rb") as f:
                masks = pkl.load(f, encoding="latin1")
            for mask_name, indices in masks.items():
                arr = np.array(indices, dtype=np.int32)
                p = out_dir / f"mask_{mask_name}.bin"
                arr.tofile(str(p))
                manifest[f"mask_{mask_name}"] = {
                    "file": f"mask_{mask_name}.bin",
                    "dtype": "int32",
                    "shape": list(arr.shape),
                    "bytes": arr.nbytes,
                    "note": f"FLAME mask: {mask_name} region vertex indices",
                }
                outputs.append(p)
            print(f"  [FLAME] Exported {len(masks)} face masks (for MetaHuman region checks)")
        else:
            print(f"  [FLAME] FLAME_masks.pkl not found, skipping masks")

        # ── MediaPipe Landmark Embedding ──
        mp_npz = self.cfg.flame_raw_root / "mediapipe_landmark_embedding" / "mediapipe_landmark_embedding.npz"
        if mp_npz.exists():
            mp_data = np.load(str(mp_npz))
            mp_exports = {
                "mp_landmark_indices": ("landmark_indices", np.int32),
                "mp_lmk_bary_coords": ("lmk_b_coords", np.float32),
                "mp_lmk_face_idx": ("lmk_face_idx", np.int32),
            }
            for name, (key, dtype) in mp_exports.items():
                if key in mp_data:
                    arr = mp_data[key].astype(dtype)
                    p = out_dir / f"{name}.bin"
                    arr.tofile(str(p))
                    manifest[name] = {
                        "file": f"{name}.bin",
                        "dtype": str(dtype),
                        "shape": list(arr.shape),
                        "bytes": arr.nbytes,
                        "note": "MediaPipe 468→FLAME landmark correspondence",
                    }
                    outputs.append(p)
            print(f"  [FLAME] Exported MediaPipe landmark embedding (for browser face detection → FLAME)")
        else:
            print(f"  [FLAME] mediapipe_landmark_embedding.npz not found, skipping")

        # ── Texture Space (PCA texture basis) ──
        tex_npz = self.cfg.flame_raw_root / "TextureSpace" / "FLAME_texture.npz"
        if tex_npz.exists():
            tex_data = np.load(str(tex_npz))

            # Mean texture (512x512x3 → downsample to 128x128 for browser)
            if "mean" in tex_data:
                mean_full = tex_data["mean"].astype(np.float32)
                p = out_dir / "tex_mean.bin"
                # Downsample to 128x128 for browser efficiency
                from PIL import Image
                try:
                    mean_img = Image.fromarray((mean_full * 255).clip(0, 255).astype(np.uint8) if mean_full.max() <= 1.0 else mean_full.astype(np.uint8))
                    mean_128 = np.array(mean_img.resize((128, 128)), dtype=np.float32) / 255.0
                    mean_128.tofile(str(p))
                    manifest["tex_mean"] = {"file": "tex_mean.bin", "dtype": "float32", "shape": list(mean_128.shape), "bytes": mean_128.nbytes}
                except ImportError:
                    # No PIL — save full resolution
                    mean_full.tofile(str(p))
                    manifest["tex_mean"] = {"file": "tex_mean.bin", "dtype": "float32", "shape": list(mean_full.shape), "bytes": mean_full.nbytes}
                outputs.append(p)
                print(f"  [FLAME] Exported texture mean → tex_mean.bin")

            # PCA texture directions (512x512x3x200 → downsample to 128x128x3x50 for browser)
            if "tex_dir" in tex_data:
                tex_dir = tex_data["tex_dir"].astype(np.float32)  # (512,512,3,200)
                # Take first 50 components, downsample to 128x128
                tex_dir_50 = tex_dir[:, :, :, :50]  # (512,512,3,50)
                try:
                    from PIL import Image
                    # Downsample each component
                    h, w = 128, 128
                    n_comp = 50
                    tex_small = np.zeros((h, w, 3, n_comp), dtype=np.float32)
                    for c in range(n_comp):
                        for ch in range(3):
                            img = Image.fromarray(tex_dir_50[:, :, ch, c].astype(np.float32), mode='F')
                            tex_small[:, :, ch, c] = np.array(img.resize((w, h)))
                    p = out_dir / "tex_tex_dir_128x128_50.bin"
                    tex_small.tofile(str(p))
                    manifest["tex_tex_dir"] = {"file": "tex_tex_dir_128x128_50.bin", "dtype": "float32", "shape": list(tex_small.shape), "bytes": tex_small.nbytes, "note": "PCA texture basis (128x128, 50 components)"}
                    outputs.append(p)
                    print(f"  [FLAME] Exported PCA texture basis → tex_tex_dir_128x128_50.bin ({tex_small.nbytes/1024/1024:.1f}MB)")
                except ImportError:
                    print(f"  [FLAME] PIL not available, skipping texture PCA downsample")
        else:
            print(f"  [FLAME] FLAME_texture.npz not found, skipping texture space")

        # Add FLAME version and source info to manifest
        manifest["_flame_version"] = self._flame_version if hasattr(self, '_flame_version') else {}
        manifest["_flame_source"] = self._flame_source
        manifest["_flame_file"] = str(self._flame_pkl.name)

        # Write manifest
        manifest_path = out_dir / "manifest.json"
        with open(manifest_path, "w") as f:
            json.dump(manifest, f, indent=2)
        outputs.append(manifest_path)

        return outputs
