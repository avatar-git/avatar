# FLAME Universe — Research Index

Living index of FLAME-based repositories, datasets, and papers for future pipeline upgrades.
Source: [github.com/TimoBolkart/FLAME-Universe](https://github.com/TimoBolkart/FLAME-Universe)

## Currently Integrated (37 vendor repos)

### Core Pipeline
| Repo | Role | Status |
|------|------|--------|
| FLAME_PyTorch | FLAME forward pass (TypeScript port) | ✅ WIRED |
| DECA | Coarse encoder (ResNet50 → 236 FLAME params) | ✅ WIRED |
| 3DDFA_V2 | Fast fallback geometry (MIT license) | ✅ WIRED |
| BFM_to_FLAME | BFM↔FLAME vertex correspondence | ✅ WIRED |
| MICA | Identity shape (ArcFace → 300 shape params) | ✅ WIRED |
| SMIRK | Emotional expression (triple MobileNetV3) | ✅ WIRED |
| EMOCA | Alt emotional encoder (DECA + emotion loss) | ✅ WIRED |
| SPECTRE | Speech-aware expression (temporal Conv1d) | ✅ WIRED |

### Rendering & Animation
| Repo | Role | Status |
|------|------|--------|
| GaussianAvatars | FLAME-rigged Gaussian Splatting (CVPR 2024) | ✅ WIRED |
| SplattingAvatar | Real-time Gaussian avatars (reference) | ✅ REFERENCE |
| VOCA | Speech-driven vertex animation | ✅ WIRED |
| FaceFormer | Transformer speech animation | ✅ WIRED |
| Audio2Face-3D | NVIDIA lip-sync (Apache 2.0) | ✅ WIRED |
| AlbedoMM | Morphable albedo texture (PCA) | ✅ WIRED |

### Preprocessing & Quality
| Repo | Role | Status |
|------|------|--------|
| face-parsing.PyTorch | 19-class face segmentation | ✅ WIRED |
| GFPGAN | Face restoration from degraded photos | ✅ WIRED |
| Real-ESRGAN | Super-resolution for low-res photos | ✅ WIRED |
| insightface | ArcFace identity embeddings | ✅ WIRED |
| ReStyle | Mandatory GAN inversion preprocessing (MIT) | ✅ WIRED |
| DreamID-Omni | Mandatory identity verification loop (Apache 2.0) | ✅ WIRED |

### Capture & Tracking
| Repo | Role | Status |
|------|------|--------|
| TEMPEH | Multi-view head reconstruction (24-frame mode) | ✅ WIRED |
| SPARK | Real-time webcam FLAME tracking | ✅ WIRED |
| metrical-tracker | Offline video face tracking | ✅ WIRED |
| CoMA (pytorch_coma) | Non-linear expression autoencoder | ✅ WIRED |

### Utilities & Export
| Repo | Role | Status |
|------|------|--------|
| face3d | 3D projection, camera, lighting utilities | ✅ WIRED |
| three-vrm | VRM avatar export for VTubing | ✅ WIRED |
| Spector.js | WebGL frame debugger (dev-only) | ✅ WIRED |
| photometric_optimization | FLAMETex PCA (texture model) | ✅ WIRED |
| TF_FLAME | Landmark fitting patterns (reference) | ✅ REFERENCE |
| flame_to_flame_open_converter | Expression basis projection | ✅ REFERENCE |
| facexlib | Face utility toolbox | ✅ REFERENCE |

### Reference Only (architecture study, no runtime code)
| Repo | Role | Status |
|------|------|--------|
| FLAME-Universe | This index | 📚 REFERENCE |
| inferno | EMICA orchestration patterns | 📚 REFERENCE |
| deep-image-prior | Ulyanov's architecture-as-prior concept | 📚 REFERENCE |
| flame-fitting | Chumpy-based fitting (not portable) | 📚 REFERENCE |
| RingNet | FLAME 2019 reconstruction (outdated) | 📚 REFERENCE |

## Future Upgrade Candidates

### Gaussian Splatting Avatars (2024-2026)
- **GGHead** (SIGGRAPH Asia 2024): Fast generalizable 3D Gaussian heads
- **FlashAvatar** (CVPR 2024): Efficient Gaussian head embedding
- **MonoGaussianAvatar** (SIGGRAPH 2024): Monocular Gaussian point-based
- **FATE** (CVPR 2025): Full-head Gaussian with textural editing
- **RGBAvatar** (CVPR 2025): Reduced Gaussian blendshapes for online modeling

### Speech-Driven Animation (2024-2026)
- **DiffPoseTalk** (SIGGRAPH 2024): Diffusion-based stylistic speech animation
- **MultiTalk** (INTERSPEECH 2024): Multilingual talking head generation
- **EmoVOCA** (WACV 2025): Speech-driven emotional talking heads
- **DEEPTalk** (AAAI 2025): Dynamic emotion speech animation

### Identity & Generation (2025-2026)
- **Arc2Avatar** (CVPR 2025): Expressive 3D avatars from single image via ID guidance
- **GPAvatar** (CVPR 2025): High-fidelity head avatars via Gaussian projections
- **VASA-3D** (2025): Lifelike audio-driven Gaussian head avatars

## Datasets Available
| Dataset | Subjects | Expressions | Frames |
|---------|----------|-------------|--------|
| FaMoS | 95 | 28 dynamic | ~600K |
| VOCASET | 12 | 40 speech sequences | ~14K |
| CoMA | 12 | 12 extreme | 20,466 |
| D3DFACS | 10 | 519 dynamic | ~5K |
| LYHM | 1,216 | 1 neutral each | 1,216 |

Not needed for inference — only for training custom encoders.
