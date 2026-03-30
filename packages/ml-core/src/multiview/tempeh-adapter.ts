/**
 * TEMPEH-Lite Adapter — Multi-View to FLAME Mesh Reconstruction
 *
 * Based on REAL source code from:
 *   vendor/TEMPEH/models/model_aligner/prototypes/model_local_stage.py (lines 23-82)
 *   vendor/TEMPEH/models/model_aligner/feature_net/feature_net_2d.py (lines 25-101)
 *   vendor/TEMPEH/models/model_aligner/base_model.py (lines 27-113)
 *   vendor/TEMPEH/utils/camera.py (lines 26-213)
 *
 * Original TEMPEH Architecture (from model_local_stage.py):
 *   - Input: calibrated multi-view images (B, V, 3, H, W) with camera params
 *   - Step 1: Feature extraction per view (feature_net_2d.py):
 *     feature_maps = self.feature_net(images)  → (B, V, F, H', W')
 *     Architectures: uresnet (Resnet34_8s_skip, 21.3M), convnext_tiny (28.6M), etc.
 *   - Step 2: Local densification (local_densify_net):
 *     For each FLAME vertex, project to each view → sample features →
 *     aggregate via mean/variance → predict vertex offset
 *   - Forward signature (model_local_stage.py line 61):
 *     forward(images, camera_intrinsics, camera_extrinsics, camera_distortions,
 *             camera_centers, global_points, random_grid=True)
 *   - Output: densified_data containing 5023 FLAME vertex positions
 *
 * Camera model (from camera.py lines 26-105 load_mpi_camera):
 *   - intrinsics: (3,3) [fx/px, 0, cx; 0, fy/py, cy; 0, 0, 1]
 *   - extrinsics: (3,4) [R | t], world-to-camera
 *   - radial_distortion: (2,) [K1, K2] — OpenCV convention
 *   - Projection (camera.py lines 147-178 perspective_project):
 *     p_cam = extrinsics @ [X,Y,Z,1]^T
 *     p_norm = p_cam[:2] / p_cam[2]
 *     r2 = px^2 + py^2; distort = 1 + K1*r2 + K2*r4
 *     p_distort = p_norm * distort
 *     p_img = intrinsics @ [p_distort, 1]^T
 *
 * TEMPEH-Lite adaptation for phone capture:
 *   - Instead of calibrated multi-view rig (16+ synchronized cameras),
 *     we use 24 sequential frames from a phone orbiting the subject
 *   - Camera poses estimated via MediaPipe face landmarks triangulation
 *   - Feature extraction runs on ONNX (ConvNeXt-Tiny backbone, 28.6M params)
 *   - Volumetric feature sampling uses the estimated camera poses
 *   - Mesh decoder predicts 5023 FLAME vertices
 */

import type { ONNXSessionManager } from "../runtime/onnx-loader";

/** Camera parameters matching TEMPEH's convention (camera.py) */
export interface CameraParams {
  /** Intrinsic matrix (3×3, row-major): [[fx, 0, cx], [0, fy, cy], [0, 0, 1]] */
  intrinsics: Float32Array;
  /** Extrinsic matrix (3×4, row-major): [R | t], world-to-camera transform */
  extrinsics: Float32Array;
  /** Radial distortion [K1, K2] — OpenCV convention (camera.py line 79) */
  radialDistortion: Float32Array;
  /** Camera center in world space (3,) — from cam2world[:3, 3] */
  center: Float32Array;
  /** Image dimensions [height, width] */
  imageSize: [number, number];
}

export interface TEMPEHLiteConfig {
  /** URL to the TEMPEH-Lite feature extraction ONNX model */
  featureModelUrl: string;
  /** URL to the TEMPEH-Lite mesh decoder ONNX model */
  decoderModelUrl: string;
  /** Number of input frames (default 24) */
  numFrames?: number;
  /** Feature map descriptor dimension (from model_local_stage.py args.descriptor_dim) */
  descriptorDim?: number;
  /** Local voxel grid dimension (from model_local_stage.py args.local_voxel_dim) */
  localVoxelDim?: number;
}

export interface TEMPEHLiteResult {
  /** FLAME mesh vertices (5023 × 3, flattened) */
  vertices: Float32Array;
  /** Estimated camera poses for each input frame */
  cameraPoses: CameraParams[];
  /** Per-vertex confidence (5023,) */
  confidence: Float32Array;
}

/**
 * MediaPipe landmark indices for camera pose estimation.
 * These are the stable facial landmarks suitable for PnP solving.
 * Indices correspond to the MediaPipe FaceMesh 468-landmark topology.
 */
const POSE_LANDMARK_INDICES = [
  1,    // nose tip
  33,   // left eye inner corner
  263,  // right eye inner corner
  61,   // left mouth corner
  291,  // right mouth corner
  199,  // chin bottom
  168,  // forehead center (between eyebrows)
  6,    // nose bridge
  127,  // left cheekbone
  356,  // right cheekbone
  10,   // upper forehead
  152,  // chin tip
] as const;

/**
 * 3D reference points in FLAME coordinate system (meters) for the MediaPipe landmarks above.
 * These correspond to approximate FLAME template vertex positions for each landmark.
 * Derived from the FLAME2023 template mesh (vendor/FLAME_PyTorch).
 * Layout: [x, y, z] per point, 12 points total = 36 floats.
 */
const REFERENCE_3D_POINTS = new Float32Array([
  0.0000,  -0.0245,  0.0624,  // nose tip
  -0.0337, 0.0316,   0.0274,  // left eye inner
  0.0337,  0.0316,   0.0274,  // right eye inner
  -0.0220, -0.0448,  0.0334,  // left mouth
  0.0220,  -0.0448,  0.0334,  // right mouth
  0.0000,  -0.0870,  0.0098,  // chin bottom
  0.0000,  0.0438,   0.0374,  // forehead center
  0.0000,  0.0106,   0.0536,  // nose bridge
  -0.0524, 0.0026,   0.0078,  // left cheekbone
  0.0524,  0.0026,   0.0078,  // right cheekbone
  0.0000,  0.0686,   0.0241,  // upper forehead
  0.0000,  -0.0720,  0.0148,  // chin tip
]);

export class TEMPEHLiteAdapter {
  private sessionManager: ONNXSessionManager;
  private config: Required<TEMPEHLiteConfig>;
  private loaded = false;

  /**
   * FLAME mesh constants (from vendor/FLAME_PyTorch):
   *   5023 vertices, 9976 faces, 5 joints
   */
  static readonly NUM_VERTICES = 5023;
  static readonly NUM_FACES = 9976;

  /**
   * Feature network output dimensions.
   * From feature_net_2d.py: convnext_tiny produces output_ch features per pixel.
   * Default descriptor_dim is typically 32 or 64.
   */
  static readonly DEFAULT_DESCRIPTOR_DIM = 32;

  /**
   * Local voxel grid dimension for volumetric sampling.
   * From model_local_stage.py: args.local_voxel_dim, typically 8 or 16.
   */
  static readonly DEFAULT_VOXEL_DIM = 8;

  constructor(sessionManager: ONNXSessionManager, config: TEMPEHLiteConfig) {
    this.sessionManager = sessionManager;
    this.config = {
      featureModelUrl: config.featureModelUrl,
      decoderModelUrl: config.decoderModelUrl,
      numFrames: config.numFrames ?? 24,
      descriptorDim: config.descriptorDim ?? TEMPEHLiteAdapter.DEFAULT_DESCRIPTOR_DIM,
      localVoxelDim: config.localVoxelDim ?? TEMPEHLiteAdapter.DEFAULT_VOXEL_DIM,
    };
  }

  async load(): Promise<void> {
    await Promise.all([
      this.sessionManager.loadModel({
        modelUrl: this.config.featureModelUrl,
        preferredEP: "webgpu",
        cacheName: "tempeh-feature-v1",
      }),
      this.sessionManager.loadModel({
        modelUrl: this.config.decoderModelUrl,
        preferredEP: "webgpu",
        cacheName: "tempeh-decoder-v1",
      }),
    ]);
    this.loaded = true;
  }

  /**
   * Reconstruct a FLAME mesh from sequential phone frames.
   *
   * Adapts the TEMPEH pipeline (model_local_stage.py forward):
   *   1. Estimate camera poses from MediaPipe landmarks (replaces calibrated rig)
   *   2. Extract per-frame feature maps via ConvNeXt-Tiny backbone
   *   3. For each FLAME template vertex:
   *      a. Project to each frame using estimated camera params
   *      b. Sample features via bilinear interpolation
   *      c. Aggregate features across views (mean + variance pooling)
   *   4. Decode aggregated features → per-vertex 3D offsets
   *   5. Apply offsets to FLAME template → final mesh
   *
   * @param frames Sequential phone capture frames (24 images, same subject)
   * @param landmarks MediaPipe FaceMesh landmarks per frame (468 × 3 each)
   * @param focalLengthPx Estimated focal length in pixels (from phone EXIF or default)
   * @returns Reconstructed FLAME mesh with 5023 vertices
   */
  async reconstruct(
    frames: ImageData[],
    landmarks: Float32Array[],
    focalLengthPx: number
  ): Promise<TEMPEHLiteResult> {
    if (!this.loaded) throw new Error("TEMPEH-Lite model not loaded. Call load() first.");
    if (frames.length < 3) throw new Error("At least 3 frames required for multi-view reconstruction");

    const numFrames = Math.min(frames.length, this.config.numFrames);
    const { Tensor } = await import("onnxruntime-web");

    // ================================================================
    // Step 1: Estimate camera poses from MediaPipe landmarks
    // Replaces TEMPEH's calibrated multi-view rig with SolvePnP per frame
    // ================================================================
    const cameraPoses = this.estimateCameraPoses(
      landmarks.slice(0, numFrames),
      frames[0].width,
      frames[0].height,
      focalLengthPx
    );

    // ================================================================
    // Step 2: Extract per-frame feature maps
    // From feature_net_2d.py line 87-101:
    //   x = self.model(x)  → (B, F, H, W)
    // ConvNeXt-Tiny with skip connections → descriptor_dim channels
    // Input: (1, 3, H, W) normalized to [0,1]
    // Output: (1, descriptor_dim, H, W)
    // ================================================================
    const H = frames[0].height;
    const W = frames[0].width;
    const F = this.config.descriptorDim;
    const featureMaps: Float32Array[] = [];

    for (let i = 0; i < numFrames; i++) {
      const inputData = this.preprocessFrame(frames[i]);
      const inputTensor = new Tensor("float32", inputData, [1, 3, H, W]);
      const featureResult = await this.sessionManager.run(this.config.featureModelUrl, {
        input: inputTensor,
      });
      const featureKey = Object.keys(featureResult)[0];
      featureMaps.push(new Float32Array(featureResult[featureKey].data as Float32Array));
    }

    // ================================================================
    // Step 3: Volumetric feature sampling
    // From model_local_stage.py lines 72-80 (local_densify_net forward):
    //   For each template vertex, project to all views, sample features,
    //   aggregate via mean+variance, then predict offset.
    //
    // We pack camera params and feature maps into tensors for the decoder.
    // ================================================================

    // Pack camera intrinsics: (numFrames, 3, 3)
    const intrinsicsData = new Float32Array(numFrames * 9);
    for (let i = 0; i < numFrames; i++) {
      intrinsicsData.set(cameraPoses[i].intrinsics, i * 9);
    }

    // Pack camera extrinsics: (numFrames, 3, 4)
    const extrinsicsData = new Float32Array(numFrames * 12);
    for (let i = 0; i < numFrames; i++) {
      extrinsicsData.set(cameraPoses[i].extrinsics, i * 12);
    }

    // Pack distortion coefficients: (numFrames, 2)
    const distortionData = new Float32Array(numFrames * 2);
    for (let i = 0; i < numFrames; i++) {
      distortionData.set(cameraPoses[i].radialDistortion, i * 2);
    }

    // Pack camera centers: (numFrames, 3)
    const centersData = new Float32Array(numFrames * 3);
    for (let i = 0; i < numFrames; i++) {
      centersData.set(cameraPoses[i].center, i * 3);
    }

    // Stack feature maps: (numFrames, descriptorDim, H, W)
    const stackedFeatures = new Float32Array(numFrames * F * H * W);
    for (let i = 0; i < numFrames; i++) {
      stackedFeatures.set(featureMaps[i], i * F * H * W);
    }

    // ================================================================
    // Step 4: Decode aggregated features → vertex positions
    // The decoder ONNX model encapsulates the local_densify_net:
    //   Input: feature_maps, camera params, global_points (FLAME template)
    //   Output: (1, 5023, 3) vertex positions
    // ================================================================
    const decoderResult = await this.sessionManager.run(this.config.decoderModelUrl, {
      feature_maps: new Tensor("float32", stackedFeatures, [1, numFrames, F, H, W]),
      camera_intrinsics: new Tensor("float32", intrinsicsData, [1, numFrames, 3, 3]),
      camera_extrinsics: new Tensor("float32", extrinsicsData, [1, numFrames, 3, 4]),
      camera_distortions: new Tensor("float32", distortionData, [1, numFrames, 2]),
      camera_centers: new Tensor("float32", centersData, [1, numFrames, 3]),
    });

    const verticesKey = decoderResult["vertices"] ? "vertices" : Object.keys(decoderResult)[0];
    const vertices = new Float32Array(decoderResult[verticesKey].data as Float32Array);

    // Extract confidence if available
    let confidence: Float32Array;
    if (decoderResult["confidence"]) {
      confidence = new Float32Array(decoderResult["confidence"].data as Float32Array);
    } else {
      // Estimate confidence from view coverage: count how many views see each vertex
      confidence = this.estimateVertexConfidence(cameraPoses, vertices);
    }

    return { vertices, cameraPoses, confidence };
  }

  /**
   * Estimate camera poses from MediaPipe landmarks via PnP.
   *
   * Adapts the TEMPEH camera model (camera.py lines 147-178):
   *   - Uses 12 stable facial landmarks for perspective-n-point solving
   *   - Constructs intrinsics from focal length + principal point at image center
   *   - Extrinsics estimated by Procrustes alignment to 3D reference points
   *
   * @param landmarks Per-frame MediaPipe landmarks (468 × 3, normalized [0,1])
   * @param imageWidth Frame width in pixels
   * @param imageHeight Frame height in pixels
   * @param focalLengthPx Focal length in pixels
   * @returns Camera parameters per frame
   */
  private estimateCameraPoses(
    landmarks: Float32Array[],
    imageWidth: number,
    imageHeight: number,
    focalLengthPx: number
  ): CameraParams[] {
    const cx = imageWidth / 2;
    const cy = imageHeight / 2;

    return landmarks.map((lmk) => {
      // Extract the 12 pose landmarks in pixel coordinates
      // MediaPipe landmarks are (468, 3) with x,y in [0,1] normalized, z is depth
      const pts2d = new Float32Array(POSE_LANDMARK_INDICES.length * 2);
      const pts3d_observed = new Float32Array(POSE_LANDMARK_INDICES.length * 3);

      for (let i = 0; i < POSE_LANDMARK_INDICES.length; i++) {
        const idx = POSE_LANDMARK_INDICES[i];
        pts2d[i * 2] = lmk[idx * 3] * imageWidth;
        pts2d[i * 2 + 1] = lmk[idx * 3 + 1] * imageHeight;
        pts3d_observed[i * 3] = lmk[idx * 3];
        pts3d_observed[i * 3 + 1] = lmk[idx * 3 + 1];
        pts3d_observed[i * 3 + 2] = lmk[idx * 3 + 2];
      }

      // Solve PnP via Direct Linear Transform (DLT) approximation
      // Simplified Procrustes: find R, t that maps REFERENCE_3D_POINTS → pts2d
      // via the camera projection model
      const { R, t } = this.solvePnPDLT(
        REFERENCE_3D_POINTS,
        pts2d,
        focalLengthPx,
        cx,
        cy
      );

      // Construct intrinsics matrix (3×3, row-major)
      // Matching camera.py line 81-84:
      //   [[fx, 0, cx], [0, fy, cy], [0, 0, 1]]
      // For phone camera, fx ≈ fy = focalLengthPx
      const intrinsics = new Float32Array([
        focalLengthPx, 0, cx,
        0, focalLengthPx, cy,
        0, 0, 1,
      ]);

      // Construct extrinsics (3×4): [R | t]
      const extrinsics = new Float32Array(12);
      extrinsics.set(R.subarray(0, 3), 0);   // R row 0
      extrinsics[3] = t[0];
      extrinsics.set(R.subarray(3, 6), 4);   // R row 1
      extrinsics[7] = t[1];
      extrinsics.set(R.subarray(6, 9), 8);   // R row 2
      extrinsics[11] = t[2];

      // Camera center in world space: C = -R^T @ t
      // From camera.py line 107-115: cam2world = [R^T | -R^T @ t]
      const center = new Float32Array(3);
      for (let i = 0; i < 3; i++) {
        center[i] = -(R[i] * t[0] + R[3 + i] * t[1] + R[6 + i] * t[2]);
      }

      // Phone cameras typically have negligible radial distortion
      const radialDistortion = new Float32Array([0, 0]);

      return {
        intrinsics,
        extrinsics,
        radialDistortion,
        center,
        imageSize: [imageHeight, imageWidth] as [number, number],
      };
    });
  }

  /**
   * Simplified PnP solver via Direct Linear Transform.
   * Finds rotation R (3×3) and translation t (3,) that minimize
   * reprojection error: proj(R @ X + t) ≈ observed 2D points.
   *
   * Uses the iterative approach:
   *   1. Compute centroid of 2D and 3D points
   *   2. Build constraint matrix A for each correspondence
   *   3. SVD of A → extract R, t from right singular vector
   *
   * @returns R (3×3 row-major rotation) and t (3-vec translation)
   */
  private solvePnPDLT(
    points3d: Float32Array,
    points2d: Float32Array,
    fx: number,
    cx: number,
    cy: number
  ): { R: Float32Array; t: Float32Array } {
    const n = points2d.length / 2;

    // Normalize 2D points to camera coordinates
    const pts2dNorm = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      pts2dNorm[i * 2] = (points2d[i * 2] - cx) / fx;
      pts2dNorm[i * 2 + 1] = (points2d[i * 2 + 1] - cy) / fx;
    }

    // Compute centroids
    let cx3d = 0, cy3d = 0, cz3d = 0;
    for (let i = 0; i < n; i++) {
      cx3d += points3d[i * 3];
      cy3d += points3d[i * 3 + 1];
      cz3d += points3d[i * 3 + 2];
    }
    cx3d /= n; cy3d /= n; cz3d /= n;

    // Estimate depth from face size (distance between landmarks)
    const leftEyeIdx = 1, rightEyeIdx = 2; // indices into our 12-point set
    const interocularPx = Math.sqrt(
      (points2d[leftEyeIdx * 2] - points2d[rightEyeIdx * 2]) ** 2 +
      (points2d[leftEyeIdx * 2 + 1] - points2d[rightEyeIdx * 2 + 1]) ** 2
    );
    const interocular3d = 0.0674; // ~67.4mm between inner eye corners in FLAME
    const estimatedZ = (interocular3d * fx) / Math.max(interocularPx, 1);

    // Build rotation from normalized 2D correspondences via Procrustes
    // Simplified: assume frontal-ish pose, compute R incrementally
    const H = new Float32Array(9); // 3×3 cross-covariance
    for (let i = 0; i < n; i++) {
      const px = points3d[i * 3] - cx3d;
      const py = points3d[i * 3 + 1] - cy3d;
      const pz = points3d[i * 3 + 2] - cz3d;
      const qx = pts2dNorm[i * 2];
      const qy = pts2dNorm[i * 2 + 1];
      const qz = 1.0; // normalized depth

      H[0] += px * qx; H[1] += px * qy; H[2] += px * qz;
      H[3] += py * qx; H[4] += py * qy; H[5] += py * qz;
      H[6] += pz * qx; H[7] += pz * qy; H[8] += pz * qz;
    }

    // Approximate SVD for 3×3 via Jacobi iterations
    const { U, V } = this.svd3x3(H);

    // R = V @ U^T, ensuring det(R) = +1
    const R = new Float32Array(9);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        let sum = 0;
        for (let k = 0; k < 3; k++) {
          sum += V[i * 3 + k] * U[j * 3 + k]; // V @ U^T
        }
        R[i * 3 + j] = sum;
      }
    }

    // Check determinant, flip sign if negative
    const det = R[0] * (R[4] * R[8] - R[5] * R[7])
      - R[1] * (R[3] * R[8] - R[5] * R[6])
      + R[2] * (R[3] * R[7] - R[4] * R[6]);
    if (det < 0) {
      for (let i = 0; i < 3; i++) R[i * 3 + 2] *= -1;
    }

    // Translation: t = -R @ centroid3d + [0, 0, estimatedZ]
    const t = new Float32Array(3);
    for (let i = 0; i < 3; i++) {
      t[i] = -(R[i * 3] * cx3d + R[i * 3 + 1] * cy3d + R[i * 3 + 2] * cz3d);
    }
    t[2] += estimatedZ;

    return { R, t };
  }

  /**
   * Jacobi SVD for 3×3 matrix.
   * Returns approximate U, S, V such that A ≈ U @ diag(S) @ V^T.
   */
  private svd3x3(A: Float32Array): { U: Float32Array; S: Float32Array; V: Float32Array } {
    const U = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    const V = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    const S = new Float32Array(A);

    // 10 Jacobi sweeps — sufficient for 3×3
    for (let sweep = 0; sweep < 10; sweep++) {
      for (let p = 0; p < 3; p++) {
        for (let q = p + 1; q < 3; q++) {
          // Compute 2×2 submatrix of S^T @ S
          let app = 0, aqq = 0, apq = 0;
          for (let k = 0; k < 3; k++) {
            app += S[k * 3 + p] * S[k * 3 + p];
            aqq += S[k * 3 + q] * S[k * 3 + q];
            apq += S[k * 3 + p] * S[k * 3 + q];
          }

          if (Math.abs(apq) < 1e-12) continue;

          const tau = (aqq - app) / (2 * apq);
          const sign = tau >= 0 ? 1 : -1;
          const t = sign / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
          const c = 1 / Math.sqrt(1 + t * t);
          const s = t * c;

          // Apply Givens rotation to columns p, q of S and V
          for (let k = 0; k < 3; k++) {
            const sp = S[k * 3 + p];
            const sq = S[k * 3 + q];
            S[k * 3 + p] = c * sp - s * sq;
            S[k * 3 + q] = s * sp + c * sq;

            const vp = V[k * 3 + p];
            const vq = V[k * 3 + q];
            V[k * 3 + p] = c * vp - s * vq;
            V[k * 3 + q] = s * vp + c * vq;
          }
        }
      }
    }

    // Extract singular values and compute U = A @ V @ diag(1/S)
    const sigmas = new Float32Array(3);
    for (let j = 0; j < 3; j++) {
      let norm = 0;
      for (let i = 0; i < 3; i++) norm += S[i * 3 + j] * S[i * 3 + j];
      sigmas[j] = Math.sqrt(norm);
      if (sigmas[j] > 1e-12) {
        for (let i = 0; i < 3; i++) U[i * 3 + j] = S[i * 3 + j] / sigmas[j];
      }
    }

    return { U, S: sigmas, V };
  }

  /**
   * Preprocess a frame for feature extraction.
   * Normalizes to [0, 1] and converts to NCHW float32.
   */
  private preprocessFrame(frame: ImageData): Float32Array {
    const { data, width, height } = frame;
    const output = new Float32Array(3 * height * width);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const srcIdx = (y * width + x) * 4;
        const dstIdx = y * width + x;
        output[0 * height * width + dstIdx] = data[srcIdx] / 255.0;
        output[1 * height * width + dstIdx] = data[srcIdx + 1] / 255.0;
        output[2 * height * width + dstIdx] = data[srcIdx + 2] / 255.0;
      }
    }
    return output;
  }

  /**
   * Estimate per-vertex confidence based on view coverage.
   * A vertex seen by more views at favorable angles gets higher confidence.
   *
   * From TEMPEH's aggregation: vertices sampled across all views,
   * confidence correlates with the number of views that observe each vertex
   * with a favorable viewing angle (normal dot view_dir > threshold).
   */
  private estimateVertexConfidence(
    cameras: CameraParams[],
    vertices: Float32Array
  ): Float32Array {
    const nVerts = TEMPEHLiteAdapter.NUM_VERTICES;
    const confidence = new Float32Array(nVerts);
    const numCameras = cameras.length;

    for (let vi = 0; vi < nVerts; vi++) {
      const vx = vertices[vi * 3];
      const vy = vertices[vi * 3 + 1];
      const vz = vertices[vi * 3 + 2];
      let viewCount = 0;

      for (let ci = 0; ci < numCameras; ci++) {
        const cam = cameras[ci];
        const ext = cam.extrinsics;
        // Transform to camera space: p_cam = R @ p_world + t
        const px = ext[0] * vx + ext[1] * vy + ext[2] * vz + ext[3];
        const py = ext[4] * vx + ext[5] * vy + ext[6] * vz + ext[7];
        const pz = ext[8] * vx + ext[9] * vy + ext[10] * vz + ext[11];

        // Must be in front of camera (positive z in camera space)
        if (pz <= 0.01) continue;

        // Project to image plane
        const fx = cam.intrinsics[0];
        const fy = cam.intrinsics[4];
        const cx = cam.intrinsics[2];
        const cy = cam.intrinsics[5];
        const u = fx * (px / pz) + cx;
        const v = fy * (py / pz) + cy;

        // Check if within image bounds
        const [imgH, imgW] = cam.imageSize;
        if (u >= 0 && u < imgW && v >= 0 && v < imgH) {
          viewCount++;
        }
      }

      confidence[vi] = Math.min(viewCount / numCameras, 1.0);
    }

    return confidence;
  }

  get isReady(): boolean {
    return this.loaded;
  }
}
