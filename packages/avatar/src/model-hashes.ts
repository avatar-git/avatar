/**
 * Pinned SHA256 hashes for all browser-tier ONNX models and FLAME data.
 * Generated from export manifest run_id: 2026-03-29T21-39-53_full_release.
 * Update when models are re-exported.
 *
 * These hashes are verified at download time by ONNXSessionManager
 * to prevent model supply chain attacks (C-4 remediation).
 *
 * Source: export_runs/2026-03-29T21-39-50_full_release/manifest.json
 */

export const MODEL_HASHES: Record<string, string> = {
  // ── ONNX Models (ML inference) ──────────────────────────────────
  'deca_coarse_mbv2.onnx': 'b2b46a014a65138a5f4b805b1d48a9684b553bd206fed79e7b333c677287d960',
  'deca_coarse_mbv2_fp16.onnx': '2fb0cf51e40c802e09b83d02a1be9d7550a156c35d76fe8510399cf5c61ef25d',
  // Alias: the pipeline references deca_coarse_fp16.onnx which is the mbv2 fp16 variant
  'deca_coarse_fp16.onnx': '2fb0cf51e40c802e09b83d02a1be9d7550a156c35d76fe8510399cf5c61ef25d',
  'det_10g.onnx': '6f75d8bc13d743d46019cd374f41c668c617f4b03f799b2e67e40d16cb2360ac',
  'det_10g_int8.onnx': 'adb01f7e759156328e6c366f2650c42813c2950b9e8ad04434bfa6d8d29ad10a',
  'tddfa_mb1.onnx': '9a28d739ab9fae8ccb526f3c748416d8f6103fcf513fbae710748f775acbc869',
  'tddfa_mb1_fp16.onnx': '68e325a4287f49c9a1504db1c6a2691612efed0ca8af47bc72cf38f6e39fa5f3',
  'arcface_r50.onnx': '817e8b5073b1e6ed4f8423931806094a0a169cf4da81a62c911e83e4536871ec',
  'arcface_r50_fp16.onnx': '9d881119f1b1a90a8f46ede3ef72641423af6b6c7145389fab661b842741f8db',
  'bisenet_face_parsing.onnx': '44b6c7161afa47adc5902eea1392efccd32d0408a52326da23bdab5a141f5c19',

  // ── SMIRK ONNX Models (SPARK tracking) ─────────────────────────
  'smirk_pose.onnx': '14a51a47f002b48ba8bd19c5b0653a51400a31741a87fe839ca4a312a7ba8919',
  'smirk_shape.onnx': 'fb12b3ca73e41d1bd788c055f5da0336ddf1e9f5e795c3ebe1989638152e307f',
  'smirk_expression.onnx': 'bf1d9e929c3c2ebb0ac8aab44bb64bf61c69d688a3600d6eafa899e3908d19e5',

  // ── FLAME data (mesh construction) ──────────────────────────────
  'faces.bin': '818d8c639bb78e86eb6c4cfabfc2c8375bc9c28a3b5725e056ac2bdbd1a2e838',
  'v_template.bin': 'ec56c89562ee27cfe5a125be9faf062f86f7093188bb829723cc5b5b686ed55c',
  'shapedirs.bin': 'fc03e8f24d52b3d538b4462cd1be4e8693bdea1c8b9808bf0c18c936b0b0ee4e',
  'posedirs.bin': '4cdb0969f1437eb64f3bb9ad38fdbe9e77773e3bedf006179d8bdf34852b84c9',
  'J_regressor.bin': '9fc57b5c749c12ecc98efbdd6e4e68d86c900cfbc34b2bb45038c0fada15a716',
  'weights.bin': '958221698cc84b2e567609e6d9d7f4031cc346a8bcec4e79c2d8a2c9064b2379',
  'J.bin': '3cd5740135af30d5ce43282a98e42dc470b4f46e8eba9a627a5dc80e9be2a27a',
  'kintree_table.bin': '2779a16a59082841f9f1c5a2bbc6edf30c2a15c9eeff2167735245af3ceafc92',
  'shapedirs_300.bin': 'f31593fd509b17100405dc9ec900e68dd74bb94c65f0bc1dae76c944edd766a1',
  'shapedirs_100.bin': '4af4e063b5f5fc4204729b121b6264779a72175d8d6cde14c203f940fc043545',
  'exprdirs_100.bin': '0f9f335b759b0a6893ca4c3251ed2a8cdfec50c57002c52097be875d0fe86c96',
  'exprdirs_50.bin': 'b99e60a3e870039414b8cc67c0d2bd4fb8689111258061c99b1b9fa330959f70',
  'tex_mean.bin': 'e7a12e1d683f6f223c050759f98f9e18e1d57c1d18628a9ec22f6188b286d2f1',
  'tex_tex_dir_128x128_50.bin': 'cd4642ec2eb769d59c70ecfa235740db1f7d06ca249e2eefdea520139054623c',
  'bfm_to_flame.bin': '2801e642f16dc7568ab0584c7ea6a8551888ff148ba104e3358907cc0aadae92',
  'bfm_to_flame_meta.json': '4d0475362f80fdb0fdd7edc9001b9146ddb7e5d2c88c14227a38586c26066034',

  // ── FLAME mask data ─────────────────────────────────────────────
  'mask_eye_region.bin': '8a709fcd559b6230913315c4c32544d2efee6677fc01afe89505cdcf4287c38c',
  'mask_neck.bin': '7988b7503d36a3f773c5102d931e5f2ff4500ba40dfe06fdf32084f263f6455b',
  'mask_left_eyeball.bin': 'd666843bc938766830f11aa12f8fe6558b19dcc1d71242956fb72a1e4c86926d',
  'mask_right_eyeball.bin': '021051032144b800394711003b272b9465592493f2ad9f92948bb46e49ae8afb',
  'mask_right_ear.bin': 'effc84fba7875b72ef615437bdd98eb1cf423801b78a3fb94e9e75a77e597eda',
  'mask_right_eye_region.bin': 'a2d011abf2c7777578cf05c7ca43656509f17e7eeb8b2a38bd0a6ec5bdaf1699',
  'mask_forehead.bin': '67fc20ec354fad36ccc3dbab6f41febfa759bedbcff942febd5429ef988461b3',
  'mask_lips.bin': 'e469462cf8dc787deda5aaf2e2fadb02754e1267bdd6ac032730daab030f877b',
  'mask_nose.bin': '5171fc156d4c42aa798ab47e864c57709f49935edb79e5c7d9067398a9c371fd',
  'mask_scalp.bin': '1c5750c4756f0e2c66fdd9e1a990b6a0b1aad46e2f475e9bdffc78913501578d',
  'mask_boundary.bin': '169b3adb8c5babef9339ec48f2755896c724a88d57875010e010351152f7a9ba',
  'mask_face.bin': '63617e5b9df5e73a190b264247d64240780ae8291c1145262b9e3c51030f8bcd',
  'mask_left_ear.bin': '7e835edb9a784016f95fff8bf06d7f578a64b599920f3b8d5ff921625d3632e3',
  'mask_left_eye_region.bin': '35a662a046d3f0292ce62e930fce5b741ef32446689265d7a75e32c212c3c67d',

  // ── MediaPipe landmark data ─────────────────────────────────────
  'mp_landmark_indices.bin': '4101e5879ccc14e4eff79c1a6cff080ed603c7e8810cce25ba0c3beca58dd45a',
  'mp_lmk_bary_coords.bin': '9a9d2392b4ec338d7e807ebc55d56af8c00e792875e6edbaa6af24580eae2780',
  'mp_lmk_face_idx.bin': '4dff4ab4a6dbf0b646d48f2330f129637f2da808fffa61242ba83dcf7f9b2ca4',
};

/**
 * Look up the pinned SHA256 hash for a model by filename.
 * Returns undefined if the model is not in the pinned set.
 */
export function getModelHash(filename: string): string | undefined {
  return MODEL_HASHES[filename];
}

/**
 * Extract the filename from a URL path (e.g., "/models/deca_coarse_fp16.onnx" -> "deca_coarse_fp16.onnx").
 * Then look up its pinned hash.
 */
export function getModelHashFromUrl(url: string): string | undefined {
  const filename = url.split('/').pop();
  if (!filename) return undefined;
  return MODEL_HASHES[filename];
}
