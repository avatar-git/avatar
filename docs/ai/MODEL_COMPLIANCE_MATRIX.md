# AI Model Compliance Matrix

Generated: 2026-03-27T20:53:05.284533

## Summary

| Status | Count |
|--------|-------|
| Production Approved | 12 |
| Research Only | 10 |
| Blocked | 0 |
| **Total** | **22** |

## Production-Approved Models

| Model | License | Size | Feature Flag | Purpose |
|-------|---------|------|-------------|--------|
| 3DDFA_V2 Dense Face Alignment | MIT | ~3.2MB | `ENABLE_3DDFA` | Fast face alignment, 3DMM coefficient extraction (BFM format |
| DECA Coarse Encoder (via ibug) | MIT (code), FLAME weights require MPI agreement | ~10MB | `ENABLE_DECA` | Single-image 3D face reconstruction → 236 FLAME parameters |
| DECA Detail Decoder | MIT (code) | ~3MB | `ENABLE_DECA_DETAIL` | Generates 256×256 UV displacement map for wrinkle/pore detai |
| BiSeNet Face Segmentation | MIT | ~5MB | `ENABLE_FACE_SEG` | 19-class face region segmentation (skin, hair, eyes, nose, m |
| GFPGAN Face Restoration | Apache 2.0 | ~50MB | `ENABLE_GFPGAN` | Restore low-quality/blurry selfies before FLAME fitting |
| Real-ESRGAN Super Resolution | BSD-3-Clause | ~25MB | `ENABLE_ESRGAN` | General image super-resolution for low-res inputs |
| NVIDIA Audio2Face-3D | MIT (SDK), Apache (training), NVIDIA License (NIM models) | ~10MB | `ENABLE_AUDIO2FACE` | Audio → ARKit 52 blendshape weights for lip sync |
| ReStyle Iterative GAN Inversion | MIT | ~1000MB | `ENABLE_RESTYLE` | Photo cleanup via StyleGAN2 inversion (5 iterative steps) |
| DreamID-Omni Identity Preservation | Apache 2.0 (code), Ethics disclaimer for academic research | ~500MB | `ENABLE_DREAMID` | Identity-preserving avatar verification and generation |
| three-vrm VRM Support | MIT | ~0MB | `ENABLE_VRM` | VRM 1.0 import/export for Three.js |
| Spector.js WebGL Debugger | MIT | ~0MB | `ENABLE_SPECTOR` | WebGL frame debugging and render path inspection |
| FLAME 2023 Parametric Head Model | FLAME Model License (non-commercial for full, CC-BY-4.0 for Open) | ~11MB | `ENABLE_FLAME` | 5023-vertex parametric head model with 300 shape + 100 expre |

## Research-Only Models

| Model | License | Status Reason | Feature Flag |
|-------|---------|--------------|-------------|
| InsightFace ArcFace Identity Encoder | MIT (code), Non-commercial (pretrained models) | Code is MIT but pretrained model weights (buffalo_l, antelopev2) are restricted  | `ENABLE_INSIGHTFACE` |
| MICA Metrical Identity Reconstruction | MPI/MPG Non-Commercial Scientific Research | MPI non-commercial license. Contact ps-license@tuebingen.mpg.de for commercial l | `ENABLE_MICA` |
| SMIRK Emotional Face Encoder | CC-BY-NC-SA 4.0 | CC-BY-NC-SA 4.0 = non-commercial, share-alike | `ENABLE_SMIRK` |
| SPARK Real-Time Monocular Capture | CC-BY-NC-SA 4.0 | CC-BY-NC-SA 4.0 = non-commercial only. Cannot be used in production SaaS | `ENABLE_SPARK` |
| EMOCA Emotion-Aware Face Encoder | MPI/MPG Non-Commercial Scientific Research | MPI non-commercial license. Authors recommend using INFERNO instead | `ENABLE_EMOCA` |
| INFERNO Pipeline Orchestrator | MPI/MPG Non-Commercial Scientific Research | MPI non-commercial. Used as reference architecture and for EMOCA model loading,  | `ENABLE_INFERNO` |
| GaussianAvatars FLAME-Rigged Splatting | Custom (non-commercial research) | CVPR 2024 paper, custom non-commercial license. Experimental/offline only | `ENABLE_GAUSSIAN_AVATARS` |
| VOCA Speech Animation | MPI Non-Commercial | MPI non-commercial license for model and data | `ENABLE_VOCA` |
| SPECTRE Speech-Aware Face Reconstruction | CC-BY-NC-SA 4.0 | CC-BY-NC-SA 4.0 = non-commercial | `ENABLE_SPECTRE` |
| Metrical Tracker Video Face Tracking | MPI Non-Commercial | MPI non-commercial license | `ENABLE_METRICAL_TRACKER` |

## Weight Availability

| Model | Weight | Present | Auth Required | Manual |
|-------|--------|---------|--------------|--------|
| 3ddfa-v2 | mb1_120x120.pth | ✅ | No | No |
| 3ddfa-v2 | mb05_120x120.pth | ✅ | No | No |
| 3ddfa-v2 | tddfa_mb1.onnx | ✅ | No | No |
| 3ddfa-v2 | tddfa_mb1_int8.onnx | ✅ | No | No |
| deca-coarse | flame_mbv2_coarse.pth | ❌ | No | Yes |
| deca-detail | arlv1_res50_detail_research_on | ❌ | No | Yes |
| face-seg | 79999_iter.pth | ❌ | No | No |
| gfpgan | GFPGANv1.4.pth | ❌ | No | No |
| real-esrgan | RealESRGAN_x4plus.pth | ❌ | No | No |
| insightface-arcface | w600k_r50.onnx | ❌ | No | No |
| mica | mica.tar | ❌ | Yes | Yes |
| smirk | smirk_encoder.pt | ❌ | No | Yes |
| spark | spark_encoder.pt | ❌ | Yes | Yes |
| emoca | EMOCA_v2_lr_mse_20.ckpt | ❌ | Yes | Yes |
| inferno | EMICA-CVT_flame2020_notexture. | ❌ | Yes | Yes |
| gaussian-avatars | gaussian_avatar_checkpoint.pth | ❌ | Yes | Yes |
| audio2face | a2f_regression_v2.3.onnx | ❌ | No | No |
| voca | gstep_52280.model | ✅ | No | No |
| restyle-encoder | e4e_ffhq_encode.pt | ❌ | No | Yes |
| dreamid-omni | dreamid_omni_weights | ❌ | No | No |
| flame-2023 | flame2023.pkl | ✅ | Yes | Yes |
| flame-2023 | flame2023_Open.pkl | ✅ | Yes | Yes |
| spectre | spectre_model.tar | ❌ | Yes | Yes |
| metrical-tracker | metrical_tracker.pth | ❌ | Yes | Yes |

## I/O Compatibility Matrix

| Model | Input | Output | Consumer |
|-------|-------|--------|----------|
| 3ddfa-v2 | `(1, 3, 120, 120)` | `(1, 62)` | `tddfa-adapter.ts` |
| deca-coarse | `(1, 3, 224, 224)` | `(1, 236)` | `coarse-encoder.ts` |
| deca-detail | `(1, 181)` | `(1, 1, 256, 256)` | `detail-decoder.ts` |
| face-seg | `(1, 3, 512, 512)` | `(1, 19, 512, 512)` | `face-parser.ts` |
| gfpgan | `(1, 3, 512, 512)` | `(1, 3, 512, 512)` | `face-restorer.ts` |
| real-esrgan | `(1, 3, H, W)` | `(1, 3, H*4, W*4)` | `face-restorer.ts` |
| insightface-arcface | `(1, 3, 112, 112)` | `(1, 512)` | `identity-encoder.ts` |
| mica | `(1, 512)` | `(1, 300)` | `mica-adapter.ts` |
| smirk | `(1, 3, 224, 224)` | `(1, 361)` | `smirk-adapter.ts` |
| spark | `(1, 3, 224, 224)` | `(1, 161)` | `spark-adapter.ts` |
| emoca | `(1, 3, 224, 224)` | `(1, 236)` | `emoca-adapter.ts` |
| inferno | `(1, 3, 224, 224)` | `(1, 236) + vertices + landmarks` | `param-decomposer.ts` |
| gaussian-avatars | `FLAME mesh + per-triangle Gaussians` | `Rendered image (splatting)` | `gaussian-avatar.ts` |
| audio2face | `Audio features` | `(1, 52) ARKit blendshapes` | `voca-adapter.ts` |
| voca | `Audio features + condition` | `(5023, 3) vertex offsets` | `voca-adapter.ts` |
| restyle-encoder | `(1, 6, 256, 256)` | `(1, 3, 1024, 1024) + (18, 512) W+ latent` | `restyle-adapter.ts` |
| dreamid-omni | `Reference images + prompts` | `Identity-preserved video/images` | `dreamid-verifier.ts` |
| three-vrm | `GLB/glTF` | `VRM 1.0` | `vrm-exporter.ts` |
| spector-js | `N/A` | `N/A` | `spector-hook.ts` |
| flame-2023 | `shape[300] + expression[100] + pose[6]` | `(5023, 3) vertices` | `flame-model.ts` |
| spectre | `(T, 3, 224, 224) video frames` | `(T, 53) expression + jaw params` | `spectre-adapter.ts` |
| metrical-tracker | `Video frames` | `Per-frame FLAME params` | `metrical-tracker-adapter.ts` |
