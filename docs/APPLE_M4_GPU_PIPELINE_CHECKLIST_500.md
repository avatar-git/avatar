# Apple M4 GPU — Full Pipeline Checklist (500 Items)

**Target:** Apple M4 Mac (MPS backend) running the complete ONNX export → R2 upload → HF Space deployment pipeline.
**Generated:** 2026-03-29
**Scope:** Local export on M4, validation, R2 CDN publish, HuggingFace Space deployment, browser runtime verification.

---

## SECTION 1: M4 ENVIRONMENT SETUP (Items 1-40)

### Python & PyTorch (1-15)
- [ ] 1. Python 3.10+ installed (`python3 --version`)
- [ ] 2. pip upgraded (`pip3 install --upgrade pip`)
- [ ] 3. PyTorch ≥2.6.0 installed with MPS support (`torch.backends.mps.is_available()`)
- [ ] 4. `torch.device('mps')` creates MPS device without error
- [ ] 5. MPS allocates tensor: `torch.zeros(1).to('mps')` succeeds
- [ ] 6. torchvision installed (matching PyTorch version)
- [ ] 7. onnx==1.16.1 installed
- [ ] 8. onnxruntime==1.18.0 installed (CPU — no CUDA on Mac)
- [ ] 9. onnxsim>=0.4.33 installed
- [ ] 10. numpy<2.0 installed (1.26.4 — chumpy compat)
- [ ] 11. scipy installed
- [ ] 12. timm==1.0.7 installed (SMIRK backbones)
- [ ] 13. safetensors>=0.4.0 installed
- [ ] 14. onnxconverter-common>=1.14.0 installed (FP16 conversion)
- [ ] 15. chumpy installed (FLAME pickle loading)

### Additional Dependencies (16-25)
- [ ] 16. gfpgan==1.3.8 installed
- [ ] 17. basicsr==1.4.2 installed
- [ ] 18. facexlib==0.3.0 installed
- [ ] 19. tensorflow==2.15.0 installed (VOCA TF→ONNX)
- [ ] 20. tf2onnx installed
- [ ] 21. boto3 installed (R2 upload)
- [ ] 22. pyyaml installed
- [ ] 23. gdown installed (Google Drive downloads)
- [ ] 24. huggingface_hub installed (HF Space deploy)
- [ ] 25. python-dotenv installed (env var loading)

### M4 Hardware Verification (26-35)
- [ ] 26. Apple M4 chip detected: `platform.processor()` returns 'arm'
- [ ] 27. Unified memory ≥16GB available for large model loading
- [ ] 28. MPS backend reports: `torch.backends.mps.is_built()` = True
- [ ] 29. MPS inference test: ResNet50 forward pass completes on MPS device
- [ ] 30. MPS memory: `torch.mps.current_allocated_memory()` returns valid value
- [ ] 31. Disk space: ≥30GB free for export outputs + temp files
- [ ] 32. Network: can reach R2 endpoint (curl test)
- [ ] 33. Network: can reach HuggingFace API (curl test)
- [ ] 34. `/Volumes/Desktop2/Avatar/Avatar/` project root accessible
- [ ] 35. `vendor/weights/` directory exists with 17GB of weights

### Environment Variables (36-40)
- [ ] 36. `.env` file exists at project root with all keys
- [ ] 37. R2_ACCOUNT_ID set and non-empty
- [ ] 38. R2_ACCESS_KEY set and non-empty
- [ ] 39. R2_SECRET_KEY set and non-empty
- [ ] 40. HF_TOKEN set and non-empty

---

## SECTION 2: WEIGHT FILE VERIFICATION (Items 41-80)

### Critical Weights (41-55)
- [ ] 41. `vendor/weights/deca/FLAME/flame_mbv2_coarse.pth` exists (12MB)
- [ ] 42. `vendor/weights/deca/FLAME/flame_res50_coarse.pth` exists (99MB)
- [ ] 43. `vendor/weights/deca/deca_model.tar` exists (414MB) — contains E_flame, E_detail, D_detail
- [ ] 44. `vendor/weights/3ddfa/mb1_120x120.pth` exists (symlink resolves)
- [ ] 45. `vendor/weights/bisenet/79999_iter.pth` exists (51MB)
- [ ] 46. `vendor/weights/insightface/w600k_r50.onnx` exists (166MB)
- [ ] 47. `vendor/weights/insightface/det_10g.onnx` exists (16MB)
- [ ] 48. `vendor/weights/mica/archive/data.pkl` exists (sharded checkpoint)
- [ ] 49. `vendor/weights/smirk/SMIRK_em1.pt` exists (145MB)
- [ ] 50. `vendor/weights/gfpgan/GFPGANv1.4.pth` exists (336MB)
- [ ] 51. `vendor/weights/emoca/EMOCA_v2_lr_mse_20/` directory exists with .ckpt
- [ ] 52. `vendor/weights/spectre/archive/data.pkl` exists
- [ ] 53. `vendor/weights/a2f/network.onnx` exists (691MB)
- [ ] 54. `vendor/weights/a2f/model_data_Claire.npz` exists
- [ ] 55. `vendor/weights/voca/gstep_52280.model.index` exists (symlink resolves)

### FLAME Raw Data (56-65)
- [ ] 56. `models/flame_raw/` directory exists
- [ ] 57. `models/flame_raw/FLAME2020/generic_model.pkl` exists OR FLAME2023 variant
- [ ] 58. FLAME pkl loads without error: `pickle.load(f, encoding='latin1')`
- [ ] 59. FLAME pkl contains key 'v_template' with shape (5023, 3)
- [ ] 60. FLAME pkl contains key 'f' (faces) with shape (9976, 3)
- [ ] 61. FLAME pkl contains key 'shapedirs' with 300 shape components
- [ ] 62. FLAME pkl contains key 'posedirs'
- [ ] 63. FLAME pkl contains key 'J_regressor'
- [ ] 64. FLAME pkl contains key 'weights' (blend weights)
- [ ] 65. FLAME version verified: 5023 vertices = FLAME2020+

### Vendor Code (66-75)
- [ ] 66. `vendor/DECA/decalib/models/encoders.py` exists (ResnetEncoder)
- [ ] 67. `vendor/DECA/decalib/models/resnet.py` exists (ResNet50 Bottleneck)
- [ ] 68. `vendor/DECA/decalib/models/decoders.py` exists (DetailGenerator)
- [ ] 69. `vendor/MICA/models/generator.py` exists (MappingNetwork)
- [ ] 70. `vendor/smirk/src/smirk_encoder.py` exists (PoseEncoder, ShapeEncoder, ExpressionEncoder)
- [ ] 71. `vendor/emoca/gdl/models/DecaEncoder.py` exists
- [ ] 72. `vendor/face-parsing.PyTorch/model.py` exists (BiSeNet)
- [ ] 73. `vendor/3DDFA_V2/models/mobilenet_v1.py` exists
- [ ] 74. `vendor/GFPGAN/gfpgan/archs/gfpganv1_clean_arch.py` exists
- [ ] 75. `vendor/BFM_to_FLAME/data/BFM_to_FLAME_corr.npz` exists

### Conversion Data (76-80)
- [ ] 76. BFM→FLAME correspondence matrix loadable via np.load
- [ ] 77. No corrupted .pth files (torch.load succeeds for each)
- [ ] 78. All symlinks in vendor/weights/ resolve to valid targets
- [ ] 79. Total weight directory size ~17GB (du -sh vendor/weights/)
- [ ] 80. No zero-byte weight files

---

## SECTION 3: EXPORT MODULE IMPORT CHAIN (Items 81-110)

### Core Imports (81-90)
- [ ] 81. `from scripts.export.config import ExportConfig` succeeds
- [ ] 82. `from scripts.export.registry import REGISTRY` succeeds
- [ ] 83. `from scripts.export.exporters import BaseExporter, ExportResult` succeeds
- [ ] 84. `from scripts.export.manifest import ManifestBuilder` succeeds
- [ ] 85. `from scripts.export.validation import ValidationEngine` succeeds
- [ ] 86. `from scripts.export.upload import ReleaseUploader` succeeds
- [ ] 87. `from scripts.export.utils.env import capture_environment` succeeds
- [ ] 88. `from scripts.export.utils.hashes import sha256_file` succeeds
- [ ] 89. `from scripts.export.utils.model_loading import safe_load_state_dict` succeeds
- [ ] 90. REGISTRY contains 21 exporters

### Exporter Imports (91-110)
- [ ] 91. `exporters.deca_coarse` imports → DecaCoarseExporter
- [ ] 92. `exporters.deca_detail` imports → DecaDetailExporter
- [ ] 93. `exporters.tddfa` imports → TddfaExporter
- [ ] 94. `exporters.bisenet` imports → BiSeNetExporter
- [ ] 95. `exporters.arcface` imports → ArcfaceExporter
- [ ] 96. `exporters.mica` imports → MicaExporter
- [ ] 97. `exporters.smirk` imports → SmirkExporter
- [ ] 98. `exporters.gfpgan` imports → GfpganExporter
- [ ] 99. `exporters.emoca` imports → EmocaExporter
- [ ] 100. `exporters.spectre` imports → SpectreExporter
- [ ] 101. `exporters.voca` imports → VocaExporter
- [ ] 102. `exporters.audio2face` imports → Audio2FaceExporter
- [ ] 103. `exporters.flame_data` imports → FlameDataExporter
- [ ] 104. `exporters.flame_converter` imports → FlameConverterExporter
- [ ] 105. `exporters.bfm_to_flame` imports → BfmToFlameExporter
- [ ] 106. `exporters.arkit_mapper` imports → ARKitMapperExporter
- [ ] 107. `exporters.viseme_mapper` imports → VisemeMapperExporter
- [ ] 108. `exporters.vrm_exporter` imports → VRMExporter
- [ ] 109. All exporter classes inherit from BaseExporter
- [ ] 110. No circular import errors in any exporter

---

## SECTION 4: CONFIG & PREFLIGHT (Items 111-140)

### ExportConfig (111-120)
- [ ] 111. `ExportConfig.from_project_root('.')` finds vendor/weights/
- [ ] 112. Config creates export_runs/{timestamp}_{profile}/ directory
- [ ] 113. Config sets weights_root correctly
- [ ] 114. Config sets vendor_root correctly
- [ ] 115. Config sets flame_raw_root correctly
- [ ] 116. Config onnx_opset = 17
- [ ] 117. Profile 'browser_min' returns 7 exporters
- [ ] 118. Profile 'server_core' returns 14 exporters
- [ ] 119. Profile 'full_release' returns 21 exporters
- [ ] 120. Config output_root is writable

### Preflight All 21 Exporters (121-140)
- [ ] 121. insightface_det preflight: True
- [ ] 122. tddfa_mb1 preflight: True
- [ ] 123. flame_data preflight: True (finds FLAME pkl)
- [ ] 124. bfm_to_flame preflight: True (finds BFM_to_FLAME_corr.npz)
- [ ] 125. deca_coarse_mbv2 preflight: True (finds FLAME/flame_mbv2_coarse.pth)
- [ ] 126. arcface preflight: True (finds w600k_r50.onnx)
- [ ] 127. bisenet preflight: True (finds 79999_iter.pth)
- [ ] 128. deca_coarse_r50 preflight: True (finds deca_model.tar)
- [ ] 129. deca_detail_encoder preflight: True
- [ ] 130. deca_detail_decoder preflight: True
- [ ] 131. smirk preflight: True (finds SMIRK_em1.pt)
- [ ] 132. mica_mapping preflight: True (finds mica/archive/)
- [ ] 133. gfpgan preflight: True (finds GFPGANv1.4.pth)
- [ ] 134. emoca preflight: True (finds EMOCA_v2_lr_mse_20/*.ckpt)
- [ ] 135. spectre preflight: True (finds spectre/archive/data.pkl)
- [ ] 136. voca preflight: True (finds gstep_*.model.index)
- [ ] 137. audio2face preflight: True (finds a2f/network.onnx)
- [ ] 138. flame_converter preflight: True (finds FLAME2023 pkl)
- [ ] 139. arkit_mapper preflight: True (always — heuristic init)
- [ ] 140. viseme_mapper preflight: True (always — heuristic init)

---

## SECTION 5: M4 MPS EXPORT — BROWSER MODELS (Items 141-200)

### insightface_det (141-148)
- [ ] 141. Copies det_10g.onnx to output (not re-export)
- [ ] 142. onnx.checker.check_model passes
- [ ] 143. File size matches source (~16MB)
- [ ] 144. ORT InferenceSession loads on CPU
- [ ] 145. Input name = 'input.1' or similar
- [ ] 146. Output contains bbox + score tensors
- [ ] 147. FP16 variant produced
- [ ] 148. INT8 variant produced

### tddfa_mb1 (149-158)
- [ ] 149. Vendor MobileNetV1 architecture loaded from vendor/3DDFA_V2
- [ ] 150. safe_load_state_dict coverage ≥90%
- [ ] 151. torch.onnx.export succeeds with opset 17
- [ ] 152. Output shape: (1, 62) BFM params
- [ ] 153. No NaN in output on random input
- [ ] 154. ORT parity: max diff < 1e-4 vs PyTorch
- [ ] 155. FP16 variant ~2.5MB
- [ ] 156. INT8 variant ~1.3MB
- [ ] 157. Batch=24 inference passes
- [ ] 158. Shader hints JSON generated

### deca_coarse_mbv2 (159-170)
- [ ] 159. MBV2Encoder uses torchvision MobileNetV2 backbone (NOT ResNet50)
- [ ] 160. safe_load_state_dict coverage ≥98%
- [ ] 161. torch.onnx.export succeeds
- [ ] 162. Output shape: (1, 236) FLAME params
- [ ] 163. FLAME param layout: shape[0:100] tex[100:150] expr[150:200] pose[200:206] cam[206:209] light[209:236]
- [ ] 164. No NaN/Inf in output
- [ ] 165. ORT parity < 1e-4
- [ ] 166. FP16 variant ~6MB
- [ ] 167. INT8 variant ~3MB
- [ ] 168. Batch=24 passes
- [ ] 169. Shader hints generated
- [ ] 170. param_layout saved in manifest_entry

### arcface (171-178)
- [ ] 171. Copies w600k_r50.onnx (not re-export)
- [ ] 172. onnx.checker passes
- [ ] 173. Output shape: (1, 512) identity embedding
- [ ] 174. L2-normalized output (norm ≈ 1.0)
- [ ] 175. FP16 variant ~83MB
- [ ] 176. INT8 variant ~42MB
- [ ] 177. Batch=24 passes on CPU
- [ ] 178. Same-person cosine similarity > 0.7 on test pair

### bisenet (179-186)
- [ ] 179. BiSeNet architecture loaded from vendor/face-parsing.PyTorch
- [ ] 180. safe_load_state_dict coverage ≥95%
- [ ] 181. Output shape: (1, 19, 512, 512) segmentation
- [ ] 182. 19 classes present in output argmax
- [ ] 183. No NaN/Inf
- [ ] 184. FP16 variant ~25MB
- [ ] 185. INT8 variant ~13MB
- [ ] 186. Shader hints generated

### flame_data (187-195)
- [ ] 187. Pickle loads with chumpy handling (_to_numpy)
- [ ] 188. faces.bin exported as int32
- [ ] 189. v_template.bin exported as float32, shape (5023, 3)
- [ ] 190. shapedirs.bin exported as float32
- [ ] 191. posedirs.bin exported
- [ ] 192. J_regressor.bin exported (sparse→dense)
- [ ] 193. weights.bin exported
- [ ] 194. flame_data/manifest.json written with shapes + dtypes
- [ ] 195. All .bin files non-zero size

### bfm_to_flame (196-200)
- [ ] 196. BFM_to_FLAME_corr.npz loaded via np.load
- [ ] 197. Matrix extracted and cast to float32
- [ ] 198. bfm_to_flame.bin exported
- [ ] 199. bfm_to_flame_meta.json written with shape + dtype
- [ ] 200. Matrix shape compatible with 3DDFA 62-dim output

---

## SECTION 6: M4 MPS EXPORT — SERVER MODELS (Items 201-280)

### deca_coarse_r50 (201-210)
- [ ] 201. deca_model.tar loaded, E_flame key extracted
- [ ] 202. ResnetEncoder(outsize=236) matches vendor architecture exactly
- [ ] 203. Bottleneck [3,4,6,3] config in ResNet50Backbone
- [ ] 204. safe_load coverage ≥98%
- [ ] 205. Output shape (1, 236)
- [ ] 206. ORT parity < 1e-4
- [ ] 207. ~99MB ONNX file
- [ ] 208. Batch=24 passes
- [ ] 209. Benchmark: median < 100ms on M4 CPU
- [ ] 210. param_layout in manifest

### deca_detail_encoder (211-218)
- [ ] 211. E_detail key extracted from deca_model.tar
- [ ] 212. ResnetEncoder(outsize=128)
- [ ] 213. safe_load coverage ≥98%
- [ ] 214. Output shape (1, 128) detail code
- [ ] 215. ORT parity < 1e-4
- [ ] 216. ~99MB ONNX
- [ ] 217. Batch=24 passes
- [ ] 218. Named output: 'detail_code'

### deca_detail_decoder (219-226)
- [ ] 219. D_detail key extracted from deca_model.tar
- [ ] 220. DetailGenerator(latent_dim=181) matches vendor decoders.py
- [ ] 221. 5 Upsample blocks: 8→16→32→64→128→256
- [ ] 222. Output shape (1, 1, 256, 256) displacement map
- [ ] 223. Upsample mode='bilinear' exports without error
- [ ] 224. ~5MB ONNX
- [ ] 225. Output values in reasonable range (-0.01 to 0.01 due to out_scale)
- [ ] 226. Named output: 'displacement_map'

### smirk (227-240)
- [ ] 227. vendor/smirk/src/smirk_encoder.py imported via sys.path
- [ ] 228. PoseEncoder uses tf_mobilenetv3_small_minimal_100
- [ ] 229. ShapeEncoder uses tf_mobilenetv3_large_minimal_100
- [ ] 230. ExpressionEncoder uses tf_mobilenetv3_large_minimal_100
- [ ] 231. Checkpoint key extraction handles 'pose_encoder.' prefix
- [ ] 232. Also handles 'encoder.pose_encoder.' wrapped prefix
- [ ] 233. safe_load coverage ≥98% for all 3 encoders
- [ ] 234. smirk_pose.onnx: output shape (1, 6) [pose(3)+cam(3)]
- [ ] 235. smirk_shape.onnx: output shape (1, 300)
- [ ] 236. smirk_expression.onnx: output shape (1, 55) [expr(50)+eyelid(2)+jaw(3)]
- [ ] 237. All 3 files pass onnx.checker
- [ ] 238. smirk_pose_meta.json has layout: pose[0:3], cam[3:6]
- [ ] 239. smirk_expression_meta.json has layout: expr[0:50], eyelid[50:52], jaw[52:55]
- [ ] 240. _Wrap module concatenates dict values correctly

### mica_mapping (241-250)
- [ ] 241. MappingNetwork(z_dim=512, map_hidden_dim=300, map_output_dim=300, hidden=2)
- [ ] 242. skips = [] for hidden=2 (no skip connections)
- [ ] 243. 3 Linear layers: 512→300, 300→300, 300→300 + output 300→300
- [ ] 244. LeakyReLU(0.2) between layers
- [ ] 245. Checkpoint loaded from mica/archive or mica.tar
- [ ] 246. Key extraction: flameModel.regressor.*, mapping.*, regressor.*
- [ ] 247. safe_load coverage ≥98%
- [ ] 248. Output shape (1, 300) FLAME shape
- [ ] 249. ~4MB ONNX
- [ ] 250. Named I/O: arcface_embedding → shape_code

### gfpgan (251-258)
- [ ] 251. GFPGANv1CleanArch loaded from vendor
- [ ] 252. Checkpoint key: params_ema → params → direct (priority order)
- [ ] 253. safe_load coverage ≥90%
- [ ] 254. Output shape (1, 3, 512, 512) restored face
- [ ] 255. ~336MB ONNX
- [ ] 256. Output pixel values in valid range
- [ ] 257. Benchmark: ~200ms on M4 CPU (heavy model)
- [ ] 258. Named I/O: degraded_image → restored_image

### emoca (259-266)
- [ ] 259. Checkpoint found via rglob('*.ckpt') in EMOCA_v2_lr_mse_20/
- [ ] 260. Outsize introspected from layers.2.weight.shape[0]
- [ ] 261. Uses same ResnetEncoder as DECA
- [ ] 262. Key extraction: deca.E_flame.*, model.E_flame.*, E_flame.*
- [ ] 263. safe_load coverage ≥98%
- [ ] 264. Output shape matches introspected outsize
- [ ] 265. ORT parity < 1e-4
- [ ] 266. ~99MB ONNX

### spectre (267-272)
- [ ] 267. Archive loaded from spectre/archive/data.pkl
- [ ] 268. Outsize introspected (default 236)
- [ ] 269. Uses ResnetEncoder from deca_coarse
- [ ] 270. safe_load coverage ≥98%
- [ ] 271. Output shape (1, 236)
- [ ] 272. ~99MB ONNX

### voca (273-278)
- [ ] 273. TF1 checkpoint detected: gstep_*.model.index pattern
- [ ] 274. tf2onnx subprocess called with correct prefix
- [ ] 275. ONNX file produced (or graceful skip)
- [ ] 276. onnx.checker passes if file produced
- [ ] 277. ~30MB ONNX (if successful)
- [ ] 278. Graceful failure message if tf2onnx unavailable

### audio2face + arkit + viseme + vrm + flame_converter (279-280)
- [ ] 279. audio2face: copies network.onnx (~691MB) + validates
- [ ] 280. arkit_mapper + viseme_mapper + vrm_template + flame_converter: all export without error

---

## SECTION 7: OPTIMIZATION ON M4 (Items 281-320)

### ORT Optimization (281-295)
- [ ] 281. ORT ORT_ENABLE_ALL applied to every ONNX (except data tier)
- [ ] 282. Optimized file replaces original (shutil.move)
- [ ] 283. Temp files (.opt.onnx, .tmp.onnx) cleaned up
- [ ] 284. Size reduction logged for each model
- [ ] 285. No ORT errors on M4 CPU provider
- [ ] 286. Browser models: ORT optimization produces portable ONNX
- [ ] 287. Server models: ORT optimization aggressive (fused ops OK)
- [ ] 288. Data models: optimization skipped entirely
- [ ] 289. ONNX still passes checker after optimization
- [ ] 290. No node count increase after optimization
- [ ] 291. Dynamic axes preserved after optimization
- [ ] 292. Input/output names unchanged after optimization
- [ ] 293. Batch inference still works after optimization
- [ ] 294. FP16 conversion applied AFTER optimization (not before)
- [ ] 295. INT8 calibration runs AFTER optimization

### FP16 Conversion (296-305)
- [ ] 296. onnxconverter_common.float16.convert_float_to_float16 called
- [ ] 297. keep_io_types=True (inputs/outputs stay FP32)
- [ ] 298. FP16 file ~50% size of FP32
- [ ] 299. FP16 passes onnx.checker
- [ ] 300. FP16 inference produces no NaN/Inf
- [ ] 301. FP16 output diff vs FP32 < 0.01 (relaxed tolerance)
- [ ] 302. Only browser-tier models get FP16
- [ ] 303. Server models skip FP16
- [ ] 304. FP16 filename: {model}_fp16.onnx
- [ ] 305. FP16 listed in manifest quantization_variants

### INT8 Quantization (306-315)
- [ ] 306. quantize_static called with CalibrationDataReader
- [ ] 307. 10 synthetic face calibration samples generated
- [ ] 308. Calibration input shape matches model input
- [ ] 309. INT8 file ~25% size of FP32
- [ ] 310. INT8 passes onnx.checker
- [ ] 311. INT8 inference produces no NaN/Inf
- [ ] 312. INT8 output diff vs FP32 < 0.05 (relaxed for quantization)
- [ ] 313. Only browser-tier models get INT8
- [ ] 314. INT8 filename: {model}_int8.onnx
- [ ] 315. INT8 listed in manifest quantization_variants

### Shader Hints (316-320)
- [ ] 316. .shader_hints.json generated for every browser ONNX
- [ ] 317. Contains op_types (sorted list of ONNX ops used)
- [ ] 318. Contains max_tensor_size_mb
- [ ] 319. Contains input_shapes with dimension info
- [ ] 320. File is valid JSON

---

## SECTION 8: VALIDATION ON M4 (Items 321-380)

### Layer 1: Export Integrity (321-330)
- [ ] 321. onnx.checker.check_model passes for ALL exported files
- [ ] 322. onnx.shape_inference.infer_shapes succeeds
- [ ] 323. Opset version = 17 for all
- [ ] 324. Input names correct per model
- [ ] 325. Output names correct per model
- [ ] 326. Dynamic batch axis (dim 0) present where expected
- [ ] 327. No external data references (all weights embedded)
- [ ] 328. File size > 0 for every artifact
- [ ] 329. No duplicate filenames in output directory
- [ ] 330. Total artifact count matches profile expectation

### Layer 2: Load Integrity (331-340)
- [ ] 331. safe_load_state_dict coverage ≥98% for neural network models
- [ ] 332. Coverage ≥90% for GFPGAN (complex checkpoint format)
- [ ] 333. Missing keys count logged for each model
- [ ] 334. Unexpected keys count logged
- [ ] 335. No model loaded with 0% coverage
- [ ] 336. Coverage below threshold raises RuntimeError
- [ ] 337. Pre-built ONNX models (arcface, det, a2f) skip load check
- [ ] 338. Data exports (flame, bfm, converter) skip load check
- [ ] 339. Load report stored in ExportResult.load_report
- [ ] 340. Load report includes missing_sample and unexpected_sample

### Layer 3: Numerical Parity (341-350)
- [ ] 341. PyTorch vs ONNX max diff < 1e-4 for all PyTorch exports
- [ ] 342. Parity tested on CPU (M4 doesn't have CUDA)
- [ ] 343. Parity test uses same dummy input for both
- [ ] 344. Multiple outputs compared element-wise
- [ ] 345. Output shapes match between PyTorch and ONNX
- [ ] 346. Pre-built ONNX models skip parity (no PyTorch model)
- [ ] 347. Data exports skip parity
- [ ] 348. Parity max_diff stored in ExportResult.parity_max_diff
- [ ] 349. Parity failure prints clear error with model name + diff value
- [ ] 350. No inf values in any parity comparison

### Layer 4: Semantic Checks (351-365)
- [ ] 351. DECA models: output dim = 236
- [ ] 352. MICA: output dim = 300
- [ ] 353. ArcFace: output dim = 512
- [ ] 354. BiSeNet: output shape [1, 19, H, W]
- [ ] 355. 3DDFA: output dim = 62
- [ ] 356. SMIRK pose: output dim = 6
- [ ] 357. SMIRK shape: output dim = 300
- [ ] 358. SMIRK expression: output dim = 55
- [ ] 359. ARKit mapper: output dim = 52
- [ ] 360. Viseme mapper: output dim = 15
- [ ] 361. Detail decoder: output shape [1, 1, 256, 256]
- [ ] 362. GFPGAN: output shape [1, 3, 512, 512]
- [ ] 363. No NaN in ANY model output
- [ ] 364. No Inf in ANY model output
- [ ] 365. Output variance > 0 (not collapsed to constant)

### Layer 5: Batch Inference (366-375)
- [ ] 366. Batch=1 passes for all models
- [ ] 367. Batch=8 passes for all dynamic-axis models
- [ ] 368. Batch=24 passes for all dynamic-axis models
- [ ] 369. Static-batch models (audio2face) correctly skip batch test
- [ ] 370. Output batch dim matches input batch dim
- [ ] 371. max_tested_batch stored in manifest
- [ ] 372. OOM does not crash (catches and reports)
- [ ] 373. M4 unified memory handles batch=24 for browser models
- [ ] 374. M4 may OOM on batch=24 for GFPGAN (512×512 input) — graceful
- [ ] 375. Batch results stored in manifest batch_info

### Layer 6: EP Compatibility (376-380)
- [ ] 376. WASM problematic ops detected: Resize, GridSample, NonMaxSuppression, RoiAlign
- [ ] 377. WebGPU problematic ops detected: Loop, Scan, If, SequenceConstruct
- [ ] 378. CPU inference succeeds for all models on M4
- [ ] 379. No CUDA-specific ops in exported ONNX (M4 has no CUDA)
- [ ] 380. Compatibility results stored in validation report

---

## SECTION 9: MANIFEST GENERATION (Items 381-410)

### Manifest Content (381-400)
- [ ] 381. manifest.json written to output_root
- [ ] 382. run_id matches output directory name
- [ ] 383. profile field set correctly
- [ ] 384. generated_at is valid ISO 8601
- [ ] 385. environment.python version correct
- [ ] 386. environment.torch version correct
- [ ] 387. environment.onnx version correct
- [ ] 388. environment.onnxruntime version correct
- [ ] 389. environment.numpy version correct
- [ ] 390. environment.cuda_available = false (M4 has no CUDA)
- [ ] 391. artifact_count matches actual file count
- [ ] 392. total_size_mb is accurate (within 1MB)
- [ ] 393. Every artifact has SHA256 hash
- [ ] 394. Every artifact has size_bytes
- [ ] 395. Every artifact has tier (browser/server/data)
- [ ] 396. Every artifact has license
- [ ] 397. param_layout present for FLAME-outputting models
- [ ] 398. benchmark data present for ONNX models
- [ ] 399. quantization_variants listed for browser models
- [ ] 400. max_batch from batch validation per model

### Manifest Metadata (401-410)
- [ ] 401. manifest_version.major = 4
- [ ] 402. precache_strategy maps 3 phases to file lists
- [ ] 403. capture_mode_coverage: all 4 modes show present models
- [ ] 404. upload_contract.embeddings_only defined with HMAC requirement
- [ ] 405. upload_contract.raw_images defined with max_size + format
- [ ] 406. dependency_check.status = 'clean' (no orphans)
- [ ] 407. dependency_check: deca_detail_encoder → deca_coarse_r50 satisfied
- [ ] 408. dependency_check: mica_mapping → arcface satisfied
- [ ] 409. dependency_check: arkit_mapper → deca_coarse_r50 + smirk satisfied
- [ ] 410. JSON is valid (json.loads succeeds on manifest.json)

---

## SECTION 10: R2 UPLOAD FROM M4 (Items 411-450)

### Connection & Auth (411-420)
- [ ] 411. boto3 S3 client connects to R2 endpoint
- [ ] 412. R2_ACCOUNT_ID read from .env
- [ ] 413. R2_ACCESS_KEY read from .env
- [ ] 414. R2_SECRET_KEY read from .env
- [ ] 415. R2_ENDPOINT matches account URL
- [ ] 416. Bucket 'avatar-studio-assets' accessible
- [ ] 417. ListObjectsV2 succeeds (permissions OK)
- [ ] 418. PutObject succeeds (write permission)
- [ ] 419. HeadObject succeeds (read permission)
- [ ] 420. No credential errors on any operation

### Upload Process (421-440)
- [ ] 421. Versioned prefix: releases/{run_id}/{tier}/
- [ ] 422. Browser artifacts → releases/{run_id}/browser/
- [ ] 423. Server artifacts → releases/{run_id}/server/
- [ ] 424. Data artifacts → releases/{run_id}/data/
- [ ] 425. Cache-Control: 'public, max-age=31536000, immutable' on every file
- [ ] 426. ContentType set correctly per file type
- [ ] 427. TransferConfig with max_concurrency=10
- [ ] 428. Parallel upload via ThreadPoolExecutor
- [ ] 429. Post-upload size verification (HeadObject ContentLength)
- [ ] 430. Manifest uploaded LAST (after all artifacts)
- [ ] 431. No partial uploads left on error
- [ ] 432. Error per-artifact doesn't block other uploads
- [ ] 433. Upload progress printed per file
- [ ] 434. Total upload time logged
- [ ] 435. Differential upload: unchanged files use CopyObject
- [ ] 436. Previous manifest fetched for diff comparison
- [ ] 437. Dry-run mode prints plan without uploading
- [ ] 438. Thread-safe client initialization (Lock or singleton)
- [ ] 439. M4 upload bandwidth: ~50-100 Mbps typical (WiFi/Ethernet)
- [ ] 440. Total upload size for full_release: ~1.8GB (+ variants = ~3GB)

### Promotion & Rollback (441-450)
- [ ] 441. releases/current.json promoted atomically
- [ ] 442. Promotion includes promoted_at timestamp
- [ ] 443. releases/previous.json saved before promotion
- [ ] 444. Rollback restores previous.json → current.json
- [ ] 445. Rollback tested: current.json points to previous release
- [ ] 446. No data loss on promotion failure
- [ ] 447. R2 public URL accessible for promoted release
- [ ] 448. CDN edge cache serves immutable files
- [ ] 449. Manifest downloadable from promoted URL
- [ ] 450. Browser can fetch ONNX files from R2 public URL

---

## SECTION 11: HUGGINGFACE SPACE DEPLOYMENT (Items 451-490)

### HF Space Setup (451-465)
- [ ] 451. HF_TOKEN set and valid (huggingface_hub login succeeds)
- [ ] 452. HF Space exists or can be created
- [ ] 453. Space SDK: Gradio (for demo) or Docker (for production)
- [ ] 454. Space hardware: ZeroGPU or CPU (free tier)
- [ ] 455. Space visibility: public (for demo) or private
- [ ] 456. requirements.txt includes: onnxruntime, numpy, Pillow, gradio
- [ ] 457. Model files uploaded to Space or fetched from R2 at runtime
- [ ] 458. Space app.py loads ONNX models on startup
- [ ] 459. Space handles cold start < 30s
- [ ] 460. Space handles concurrent requests (Gradio queue)
- [ ] 461. FLAME binary data accessible in Space
- [ ] 462. BFM→FLAME conversion matrix accessible
- [ ] 463. ONNX Runtime CPU provider works in HF Space
- [ ] 464. No CUDA dependency in HF Space code
- [ ] 465. Space .gitattributes configured for LFS (large ONNX files)

### HF Space Inference (466-480)
- [ ] 466. Face detection: det_10g.onnx loads and runs
- [ ] 467. Face alignment: tddfa_mb1.onnx loads and runs
- [ ] 468. DECA coarse: deca_coarse_mbv2.onnx produces 236-dim output
- [ ] 469. ArcFace: w600k_r50.onnx produces 512-dim embedding
- [ ] 470. MICA: mica_mapping.onnx produces 300-dim shape
- [ ] 471. BiSeNet: bisenet_face_parsing.onnx produces segmentation mask
- [ ] 472. End-to-end: photo → detect → align → DECA → FLAME params
- [ ] 473. FLAME forward pass: params → 3D vertex positions
- [ ] 474. 3D mesh rendered or exported as GLB
- [ ] 475. Processing time < 10s per photo on ZeroGPU
- [ ] 476. Processing time < 30s per photo on CPU-only
- [ ] 477. No memory leak across multiple requests
- [ ] 478. Input validation: rejects non-face images gracefully
- [ ] 479. Output: 3D mesh preview + downloadable GLB
- [ ] 480. Gradio interface: image upload + 3D viewer + download button

### HF Space Monitoring (481-490)
- [ ] 481. Space status: Running (not Building/Error)
- [ ] 482. Space logs accessible via HF dashboard
- [ ] 483. Error rate < 5% on valid face inputs
- [ ] 484. Space auto-restarts on crash
- [ ] 485. Space sleep timer configured (saves compute)
- [ ] 486. README.md describes the demo purpose
- [ ] 487. Demo link shareable: https://huggingface.co/spaces/{username}/{space}
- [ ] 488. CORS headers allow embedding in external sites (if needed)
- [ ] 489. Rate limiting applied (prevent abuse of free tier)
- [ ] 490. Model versions match R2 manifest (no stale models)

---

## SECTION 12: END-TO-END PIPELINE VERIFICATION (Items 491-500)

### Full Pipeline Test (491-500)
- [ ] 491. M4 export: `python3 scripts/export/run_export.py --profile browser_min` completes
- [ ] 492. All 7 browser models + variants produced in export_runs/
- [ ] 493. manifest.json valid with all SHA256 hashes
- [ ] 494. R2 upload: all files reach releases/{run_id}/browser/
- [ ] 495. R2 promotion: current.json points to new release
- [ ] 496. Browser fetch: ONNX file downloadable from R2 public URL
- [ ] 497. HF Space: loads models from R2 (or local) and runs inference
- [ ] 498. HF Space: produces valid 3D mesh from uploaded selfie
- [ ] 499. Round-trip time: M4 export + R2 upload + HF verify < 15 minutes
- [ ] 500. No secrets/credentials in any exported artifact or manifest

---

**Verification approach:**
- Items 1-40: Run once on M4 setup (automated script)
- Items 41-140: Run before every export (preflight)
- Items 141-380: Run during export (BaseExporter.run() handles most)
- Items 381-450: Run after export (manifest + upload verification)
- Items 451-490: Run after HF Space deployment
- Items 491-500: Full end-to-end integration test
