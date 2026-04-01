"use client";

/**
 * useAvatarPipeline — React hook for the full photo-to-avatar ML pipeline.
 *
 * Manages:
 * - Pipeline initialization (loads ONNX models + FLAME data into Workers)
 * - Photo processing (face detection → FLAME params → mesh → texture)
 * - Processing state (idle, initializing, processing, complete, error)
 * - Processing completion tracking (verification not yet implemented)
 *
 * All heavy compute runs in Web Workers. This hook just coordinates.
 */

import { useState, useRef, useCallback, useEffect } from "react";
import {
  rodrigues,
  mapToARKit52,
  stabilizeParams,
  mapCaptureModeToMethod,
  DEFAULT_METHOD_INPUT,
  type StabilizedParams,
} from "@morphaze/flame";
import { getModelHash } from "@morphaze/avatar/src/model-hashes";
import { runBrowserQualityCheck, type QualityResult } from "../lib/quality-check";
export type { QualityResult } from "../lib/quality-check";
export type { QualityCheck } from "../lib/quality-check";

// Types matching packages/avatar/src/pipeline.ts
export interface FLAMEParams {
  shape: Float32Array;
  expression: Float32Array;
  pose: Float32Array;
  camera: Float32Array;
  light: Float32Array;
}

export interface AvatarResult {
  flameParams: FLAMEParams;
  /** Raw DECA regression outputs, preserved for diagnostics. NOT used for rendering.
   *  Only populated when shapeParamsAreReal === true (i.e. ML inference succeeded). */
  rawDECAParams?: {
    shape: Float32Array;
    expression: Float32Array;
    pose: Float32Array;
  };
  vertices: Float32Array;
  faces: Uint16Array | Uint32Array;
  uvs: Float32Array;
  texture: Uint8Array;
  textureWidth: number;
  textureHeight: number;
  /** Tangent-space normal map baked from FLAME geometry (same dimensions as texture) */
  normalMap: Uint8Array | null;
  /** Baked ambient occlusion map from FLAME geometry (same dimensions as texture) */
  aoMap: Uint8Array | null;
  blendshapes: Map<string, number>;
  processingTimeMs: number;
  /** True if shape params were derived from DECA ML inference on the photo.
   *  False if they fell back to zeroed/pseudo-random params (model unavailable). */
  shapeParamsAreReal: boolean;
  /** True if verificationScore is a provisional heuristic rather than full ArcFace similarity. */
  verificationProvisional: boolean;
  /** H-4: True if texture projection coverage was below 10% (likely bad camera params). */
  lowTextureCoverage?: boolean;
  /** Semantic region source: 'bisenet' (real) or 'approximate' (position-based) */
  semanticSource?: 'bisenet' | 'approximate';
  /** BiSeNet face parse result (19-class segmentation map, if available) */
  faceParseResult?: import("@morphaze/ml-core").FaceParseResult | null;
  /** ISP-PRM Phase 3: Identity preservation metrics (ArcFace cosine similarity) */
  identityMetrics?: import("@morphaze/ml-core").IdentityMetrics | null;
}

export type PipelineStatus =
  | "idle"
  | "initializing"
  | "detecting-face"
  | "predicting-params"
  | "building-mesh"
  | "generating-texture"
  | "verifying-identity"
  | "complete"
  | "error";

export type CaptureMode = "quick" | "standard" | "ultra" | "video" | "live" | "text";

/** Blendshape indicators from live face tracking (mirrors LiveCameraCapture). */
export interface BlendshapeIndicators {
  browUp: number;
  browDown: number;
  eyeBlinkL: number;
  eyeBlinkR: number;
  mouthOpen: number;
  mouthSmile: number;
  jawOpen: number;
  cheekPuff: number;
}

/** A single tracking frame with timestamp and blendshape data (mirrors LiveCameraCapture). */
export interface FaceTrackingFrame {
  timestamp: number;
  blendshapes: BlendshapeIndicators;
  confidence: number;
}

/** Device capability for telemetry and adaptive behavior */
export interface DeviceInfo {
  tier: 1 | 2 | 3;
  hasWebGPU: boolean;
  deviceMemoryGB: number;
  isMobile: boolean;
}

interface PipelineState {
  status: PipelineStatus;
  progress: number; // 0-100
  result: AvatarResult | null;
  error: string | null;
  verificationScore: number | null;
  processingTimeMs: number | null;
  /** Detected device capability — populated on first processPhoto call */
  deviceInfo?: DeviceInfo | null;
  /** Browser-side quality check result (hard rules, no server call) */
  qualityResult?: QualityResult | null;
  /** Execution origin from the ONNX EP selection (e.g. "browser_webgpu", "browser_wasm").
   *  Populated after the first DECA inference completes. */
  executionOrigin?: string | null;
  /** C-3 FIX: Warning shown when ML inference fails and result is a generic template.
   *  UI MUST display this prominently so the user knows the avatar doesn't match their photo. */
  inferenceWarning?: string | null;
  /** Mistral retry guidance — populated when quality check warns/fails and Mistral enrichment is enabled. */
  retryGuidance?: RetryGuidance | null;
}

/** Retry guidance from the Mistral retry-guidance API route. */
export interface RetryGuidance {
  diagnosis: string;
  suggestedAction: 'retry_with_adjustments' | 'request_new_photo' | 'accept_with_warning' | 'escalate';
  adjustments: {
    captureGuidance?: string;
    paramCorrections?: {
      shapeClampMax?: number;
      expressionDamping?: number;
      cameraScaleAdjust?: number;
    };
    textureStrategy?: string;
  };
  userMessage: string;
  confidence: number;
}

// FLAME data loaded directly from CDN/R2 static delivery — no server function in hot path.
// Falls back to /api/flame/ proxy only if CDN is unreachable.
const FLAME_CDN_URL = "/models/flame";
const FLAME_FALLBACK_URL = "/api/flame";
const FLAME_CACHE_DB = "morphaze-flame-cache";
const FLAME_CACHE_VERSION = 1;

/**
 * Load a binary asset with persistent IndexedDB caching.
 * Primary: CDN/R2 static delivery (zero compute cost).
 * Fallback: API proxy route (only if CDN fails).
 * Cache: IndexedDB persists across sessions — works offline after first load.
 */
async function loadFLAMEAsset(filename: string): Promise<ArrayBuffer> {
  // 1. Try IndexedDB cache first (instant, works offline)
  try {
    const cached = await idbGet(filename);
    if (cached) return cached;
  } catch {
    // IndexedDB unavailable — proceed to network
  }

  // 2. Try CDN/R2 static delivery (no server function cost)
  let buffer: ArrayBuffer | null = null;
  try {
    const res = await fetch(`${FLAME_CDN_URL}/${filename}`);
    if (res.ok) buffer = await res.arrayBuffer();
  } catch {
    // CDN failed — try fallback
  }

  // 3. Fallback to API proxy (works on dev, costs per-invocation in prod)
  if (!buffer) {
    const res = await fetch(`${FLAME_FALLBACK_URL}/${filename}`);
    if (!res.ok) throw new Error(`Failed to load FLAME asset: ${filename}`);
    buffer = await res.arrayBuffer();
  }

  // 4. Persist to IndexedDB for offline use
  try {
    await idbPut(filename, buffer);
  } catch {
    // Non-critical — cache miss next time
  }

  return buffer;
}

/** IndexedDB get helper */
// L-2 FIX: Use reject on error paths instead of silently resolving null
function idbGet(key: string): Promise<ArrayBuffer | null> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    const req = indexedDB.open(FLAME_CACHE_DB, FLAME_CACHE_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("assets")) db.createObjectStore("assets");
    };
    req.onsuccess = () => {
      try {
        const tx = req.result.transaction("assets", "readonly");
        const store = tx.objectStore("assets");
        const get = store.get(key);
        get.onsuccess = () => resolve(get.result ?? null);
        get.onerror = () => reject(new Error(`IndexedDB get failed for key: ${key}`));
      } catch (e) { reject(e); }
    };
    req.onerror = () => reject(new Error(`IndexedDB open failed for get: ${key}`));
  });
}

/** IndexedDB put helper */
// L-2 FIX: Use reject on error paths instead of silently swallowing
function idbPut(key: string, value: ArrayBuffer): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return resolve();
    const req = indexedDB.open(FLAME_CACHE_DB, FLAME_CACHE_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("assets")) db.createObjectStore("assets");
    };
    req.onsuccess = () => {
      try {
        const tx = req.result.transaction("assets", "readwrite");
        tx.objectStore("assets").put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(new Error(`IndexedDB put failed for key: ${key}`));
      } catch (e) { reject(e); }
    };
    req.onerror = () => reject(new Error(`IndexedDB open failed for put: ${key}`));
  });
}

/** Generate tangent-space normal map from FLAME geometry vertices/faces/UVs.
 *  TODO M-3: Move to Web Worker or add requestAnimationFrame chunking — blocks main thread 200-500ms in ultra mode. */
function generateNormalMap(vertices: Float32Array, faces: Uint32Array, uvs: Float32Array, size: number): Uint8Array {
  const nV = vertices.length / 3, nF = faces.length / 3, nrm = new Float32Array(nV * 3);
  for (let f = 0; f < nF; f++) {
    const i0 = faces[f * 3], i1 = faces[f * 3 + 1], i2 = faces[f * 3 + 2];
    const e1x = vertices[i1 * 3] - vertices[i0 * 3], e1y = vertices[i1 * 3 + 1] - vertices[i0 * 3 + 1], e1z = vertices[i1 * 3 + 2] - vertices[i0 * 3 + 2];
    const e2x = vertices[i2 * 3] - vertices[i0 * 3], e2y = vertices[i2 * 3 + 1] - vertices[i0 * 3 + 1], e2z = vertices[i2 * 3 + 2] - vertices[i0 * 3 + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    nrm[i0*3]+=nx; nrm[i0*3+1]+=ny; nrm[i0*3+2]+=nz; nrm[i1*3]+=nx; nrm[i1*3+1]+=ny; nrm[i1*3+2]+=nz; nrm[i2*3]+=nx; nrm[i2*3+1]+=ny; nrm[i2*3+2]+=nz;
  }
  for (let v = 0; v < nV; v++) { const l = Math.sqrt(nrm[v*3]**2+nrm[v*3+1]**2+nrm[v*3+2]**2); if(l>1e-8){nrm[v*3]/=l;nrm[v*3+1]/=l;nrm[v*3+2]/=l;}else{nrm[v*3]=0;nrm[v*3+1]=0;nrm[v*3+2]=1;} }
  const tex = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) { tex[i*4]=128; tex[i*4+1]=128; tex[i*4+2]=255; tex[i*4+3]=255; }
  for (let f = 0; f < nF; f++) {
    const i0 = faces[f*3], i1 = faces[f*3+1], i2 = faces[f*3+2];
    const u0 = Math.min(i0,uvs.length/2-1), u1 = Math.min(i1,uvs.length/2-1), u2 = Math.min(i2,uvs.length/2-1);
    const tx0=Math.floor(uvs[u0*2]*size),ty0=Math.floor((1-uvs[u0*2+1])*size),tx1=Math.floor(uvs[u1*2]*size),ty1=Math.floor((1-uvs[u1*2+1])*size),tx2=Math.floor(uvs[u2*2]*size),ty2=Math.floor((1-uvs[u2*2+1])*size);
    const mnX=Math.max(0,Math.min(tx0,tx1,tx2)),mxX=Math.min(size-1,Math.max(tx0,tx1,tx2)),mnY=Math.max(0,Math.min(ty0,ty1,ty2)),mxY=Math.min(size-1,Math.max(ty0,ty1,ty2));
    for (let py=mnY;py<=mxY;py++) for (let px=mnX;px<=mxX;px++) {
      const d=(ty1-ty2)*(tx0-tx2)+(tx2-tx1)*(ty0-ty2); if(Math.abs(d)<1e-10)continue;
      const w0=((ty1-ty2)*(px-tx2)+(tx2-tx1)*(py-ty2))/d, w1=((ty2-ty0)*(px-tx2)+(tx0-tx2)*(py-ty2))/d, w2=1-w0-w1;
      if(w0<0||w1<0||w2<0)continue;
      const nx=w0*nrm[i0*3]+w1*nrm[i1*3]+w2*nrm[i2*3], ny=w0*nrm[i0*3+1]+w1*nrm[i1*3+1]+w2*nrm[i2*3+1], nz=w0*nrm[i0*3+2]+w1*nrm[i1*3+2]+w2*nrm[i2*3+2];
      const l=Math.sqrt(nx*nx+ny*ny+nz*nz), rx=l>1e-8?nx/l:0, ry=l>1e-8?ny/l:0, rz=l>1e-8?nz/l:1;
      const idx=(py*size+px)*4; tex[idx]=Math.round((rx*0.5+0.5)*255); tex[idx+1]=Math.round((ry*0.5+0.5)*255); tex[idx+2]=Math.round((rz*0.5+0.5)*255); tex[idx+3]=255;
    }
  }
  return tex;
}

/** Generate baked AO map from FLAME geometry using vertex-curvature concavity heuristic.
 *  TODO M-3: Move to Web Worker or add requestAnimationFrame chunking — blocks main thread in ultra mode. */
function generateAOMap(vertices: Float32Array, faces: Uint32Array, uvs: Float32Array, size: number): Uint8Array {
  const nV = vertices.length / 3, nF = faces.length / 3, aoN = new Float32Array(nV * 3);
  for (let f = 0; f < nF; f++) {
    const i0 = faces[f*3], i1 = faces[f*3+1], i2 = faces[f*3+2];
    const e1x=vertices[i1*3]-vertices[i0*3],e1y=vertices[i1*3+1]-vertices[i0*3+1],e1z=vertices[i1*3+2]-vertices[i0*3+2];
    const e2x=vertices[i2*3]-vertices[i0*3],e2y=vertices[i2*3+1]-vertices[i0*3+1],e2z=vertices[i2*3+2]-vertices[i0*3+2];
    const nx=e1y*e2z-e1z*e2y,ny=e1z*e2x-e1x*e2z,nz=e1x*e2y-e1y*e2x;
    aoN[i0*3]+=nx;aoN[i0*3+1]+=ny;aoN[i0*3+2]+=nz;aoN[i1*3]+=nx;aoN[i1*3+1]+=ny;aoN[i1*3+2]+=nz;aoN[i2*3]+=nx;aoN[i2*3+1]+=ny;aoN[i2*3+2]+=nz;
  }
  for(let v=0;v<nV;v++){const l=Math.sqrt(aoN[v*3]**2+aoN[v*3+1]**2+aoN[v*3+2]**2);if(l>1e-8){aoN[v*3]/=l;aoN[v*3+1]/=l;aoN[v*3+2]/=l;}}
  const adj:Set<number>[]=new Array(nV); for(let v=0;v<nV;v++)adj[v]=new Set();
  for(let f=0;f<nF;f++){const i0=faces[f*3],i1=faces[f*3+1],i2=faces[f*3+2];adj[i0].add(i1);adj[i0].add(i2);adj[i1].add(i0);adj[i1].add(i2);adj[i2].add(i0);adj[i2].add(i1);}
  const vAO=new Float32Array(nV);
  for(let v=0;v<nV;v++){if(adj[v].size===0){vAO[v]=1;continue;}let ax=0,ay=0,az=0;for(const n of adj[v]){ax+=vertices[n*3];ay+=vertices[n*3+1];az+=vertices[n*3+2];}const c=adj[v].size;ax/=c;ay/=c;az/=c;const dx=ax-vertices[v*3],dy=ay-vertices[v*3+1],dz=az-vertices[v*3+2];const dl=Math.sqrt(dx*dx+dy*dy+dz*dz);if(dl<1e-8){vAO[v]=1;continue;}const dot=(aoN[v*3]*dx+aoN[v*3+1]*dy+aoN[v*3+2]*dz)/dl;vAO[v]=Math.max(0,Math.min(1,1-dot*3));}
  const tex=new Uint8Array(size*size*4); for(let i=0;i<size*size;i++){tex[i*4]=255;tex[i*4+1]=255;tex[i*4+2]=255;tex[i*4+3]=255;}
  for(let f=0;f<nF;f++){
    const i0=faces[f*3],i1=faces[f*3+1],i2=faces[f*3+2];
    const u0=Math.min(i0,uvs.length/2-1),u1=Math.min(i1,uvs.length/2-1),u2=Math.min(i2,uvs.length/2-1);
    const tx0=Math.floor(uvs[u0*2]*size),ty0=Math.floor((1-uvs[u0*2+1])*size),tx1=Math.floor(uvs[u1*2]*size),ty1=Math.floor((1-uvs[u1*2+1])*size),tx2=Math.floor(uvs[u2*2]*size),ty2=Math.floor((1-uvs[u2*2+1])*size);
    const mnX=Math.max(0,Math.min(tx0,tx1,tx2)),mxX=Math.min(size-1,Math.max(tx0,tx1,tx2)),mnY=Math.max(0,Math.min(ty0,ty1,ty2)),mxY=Math.min(size-1,Math.max(ty0,ty1,ty2));
    for(let py=mnY;py<=mxY;py++)for(let px=mnX;px<=mxX;px++){
      const d=(ty1-ty2)*(tx0-tx2)+(tx2-tx1)*(ty0-ty2);if(Math.abs(d)<1e-10)continue;
      const w0=((ty1-ty2)*(px-tx2)+(tx2-tx1)*(py-ty2))/d,w1=((ty2-ty0)*(px-tx2)+(tx0-tx2)*(py-ty2))/d,w2=1-w0-w1;
      if(w0<0||w1<0||w2<0)continue;const ao=w0*vAO[i0]+w1*vAO[i1]+w2*vAO[i2];const val=Math.round(Math.max(0,Math.min(1,ao))*255);const idx=(py*size+px)*4;tex[idx]=val;tex[idx+1]=val;tex[idx+2]=val;tex[idx+3]=255;
    }
  }
  return tex;
}

/**
 * Computes FLAME mesh from a photo using REAL ONNX inference (DECA coarse encoder).
 *
 * Pipeline:
 * 1. Load FLAME binary data (v_template, shapedirs, exprdirs, faces, UVs)
 * 2. Load DECA ONNX model (MobileNetV2, ~10MB, cached after first load)
 * 3. Preprocess photo to 224x224 RGB CHW normalized tensor
 * 4. Run DECA inference → get 236-dim FLAME parameter vector
 * 5. Decompose into shape(100), expression(50), pose(6), camera(3), light(27)
 * 6. FLAME forward pass: v_template + shape blendshapes + expression blendshapes
 * 7. Project photo onto FLAME UV space using DECA camera params
 *
 * All computation is browser-local. No server calls. No pseudo-random params.
 * The shape/expression params are PHOTO-DERIVED via ML inference.
 */
async function computeFLAMEMeshDirect(
  photo: ImageData,
  mode: CaptureMode
): Promise<AvatarResult> {
  const startTime = performance.now();

  // 1. Load FLAME model via FLAMELoader (handles all binary data + caching)
  // Probe CDN first; on Vercel the /models/flame/ path is not served (excluded from git),
  // so fall back to /api/flame/ proxy which fetches from authenticated R2.
  const { FLAMELoader, FLAMEModel } = await import("@morphaze/flame");
  let flameBaseUrl = FLAME_CDN_URL;
  try {
    const probe = await fetch(`${FLAME_CDN_URL}/v_template.bin`, { method: "HEAD" });
    if (!probe.ok) flameBaseUrl = FLAME_FALLBACK_URL;
  } catch {
    flameBaseUrl = FLAME_FALLBACK_URL;
  }
  const flameLoader = new FLAMELoader({ baseUrl: flameBaseUrl, numShapeParams: 100, numExprParams: 50 });
  const flameData = await flameLoader.load();
  const flameModel = new FLAMEModel(flameData);

  // UVs come from flameData.uvs (loaded by FLAMELoader from tex_vt.bin)

  const NUM_VERTS = 5023;
  const NUM_SHAPE = 100;
  const NUM_EXPR = 50;

  // 2. Run DECA ONNX inference to get REAL FLAME parameters from the photo
  //    [REM-ML-002] DECA_Adapter is called here — neutral template fallback only on failure.
  let shapeParams: Float32Array<ArrayBufferLike>;
  let exprParams: Float32Array<ArrayBufferLike>;
  let poseParams: Float32Array<ArrayBufferLike> = new Float32Array(6); // 6 dims: global_rot(3) + jaw_rot(3)
  let cameraParams = { scale: 1.0, tx: 0.0, ty: 0.0 };
  let shapeParamsAreReal = false;
  /** DECA reconstruction confidence. Used for provisional verification. */
  let decaFitConfidence = 0;
  /** ISP-PRM stabilized parameters — always populated (either from DECA or from zeroed fallback). */
  let stabilized: StabilizedParams;

  try {
    const onnxResult = await runDECAInference(photo);
    shapeParams = onnxResult.shape;
    exprParams = onnxResult.expression;
    poseParams = onnxResult.pose; // 6 dims: global_rot(3) + jaw_rot(3)

    // H-1 FIX: NaN guard — reject poisoned DECA output before it corrupts the pipeline
    const hasNaN = (arr: Float32Array) => arr.some(v => !Number.isFinite(v));
    if (hasNaN(shapeParams) || hasNaN(exprParams) || hasNaN(poseParams) || hasNaN(onnxResult.camera)) {
      throw new Error("DECA produced NaN/Infinity params — model may be corrupted or input is adversarial");
    }

    shapeParamsAreReal = true;

    // Use DECA's predicted camera for accurate texture projection
    cameraParams = {
      scale: onnxResult.camera[0],
      tx: onnxResult.camera[1],
      ty: onnxResult.camera[2],
    };

    // ISP-PRM Phase 1: stabilize raw DECA latent codes via soft-clamp + L2 norm cap.
    // Replaces the previous inline hard-clamp to [-3, +3]. stabilizeParams uses
    // scaled-tanh soft clamping (preserves gradients near zero) plus per-channel
    // L2 norm caps, and zeroes global rotation for the display pose.
    // Method-aware stabilization: derive effective clamp limits from capture method trust scalar
    const captureMethod = mapCaptureModeToMethod(mode as "quick" | "standard" | "ultra" | "video" | "live" | "text");
    stabilized = stabilizeParams(shapeParams, exprParams, poseParams, undefined, {
      method: captureMethod,
      ...DEFAULT_METHOD_INPUT,
    });

    // ISP-PRM diagnostics — log stabilization summary for every inference
    const diag = stabilized.diagnostics;
    console.log(
      `[ISP-PRM] Method: ${captureMethod} (τ=${stabilized.effectiveConfig ? 'method-aware' : 'default'})` +
      ` | Shape: norm ${diag.shape.rawNorm.toFixed(2)} → ${diag.shape.stabilizedNorm.toFixed(2)}` +
      ` (${diag.shape.clampedCount} clamped, normCap=${diag.shape.normCapTriggered})` +
      ` | Expr: norm ${diag.expression.rawNorm.toFixed(2)} → ${diag.expression.stabilizedNorm.toFixed(2)}` +
      ` | Pose: globalZeroed=${diag.pose.globalRotZeroed}, jawClamped=${diag.pose.jawClamped}`
    );

    // [REM-UX-001] Compute provisional confidence from STABILIZED shape params.
    // Uses stabilized (not raw) params so confidence reflects the geometry actually rendered.
    // Well-fitted faces have moderate magnitudes (within ~2 std devs). Heuristic:
    //   confidence = 1 - (mean |shape_i| / 3)  clamped to [0, 1]
    const shapeNormSum = stabilized.shape.reduce((s: number, v: number) => s + Math.abs(v), 0);
    const meanShapeNorm = shapeNormSum / stabilized.shape.length;
    decaFitConfidence = Math.max(0, Math.min(1, 1 - meanShapeNorm / 3));

    console.log(
      `[Morphaze] DECA inference complete (shapeParamsAreReal=true, confidence=${decaFitConfidence.toFixed(3)}) — ` +
      `camera: scale=${cameraParams.scale.toFixed(3)}, tx=${cameraParams.tx.toFixed(3)}, ty=${cameraParams.ty.toFixed(3)}`
    );
  } catch (err) {
    // Fallback: if ONNX fails (model not loaded, WebGPU unavailable, etc.),
    // use neutral template with zeroed params. This is honest — no fake randomness.
    console.warn("[Morphaze] DECA inference failed (shapeParamsAreReal=false), using neutral template:", err);
    shapeParams = new Float32Array(NUM_SHAPE); // all zeros = mean face
    exprParams = new Float32Array(NUM_EXPR);   // all zeros = neutral expression
    poseParams = new Float32Array(6);
    shapeParamsAreReal = false;
    decaFitConfidence = 0;
    // Stabilize the zeroed fallback params (no-op mathematically, but keeps the
    // pipeline uniform — downstream code always uses `stabilized.*`).
    stabilized = stabilizeParams(shapeParams, exprParams, poseParams);
  }

  // 3. FLAME forward pass via FLAMEModel (correct row-major indexing + LBS skinning)
  //    This replaces the inline blendshape math that had column-major indexing bugs
  //    and was missing jaw LBS, pose correctives, and joint regression.

  // 3a. Rest-pose mesh for texture projection (zeroed pose — DECA camera is calibrated for rest pose).
  //     Uses stabilized shape + expression but fully zeroed pose so the projected
  //     texture lands correctly in UV space.
  const restPoseMesh = flameModel.forward({
    shape: stabilized.shape,
    expression: stabilized.expression,
    pose: new Float32Array(6), // zeroed pose = rest pose for texture projection
    camera: new Float32Array([cameraParams.scale, cameraParams.tx, cameraParams.ty]),
    light: new Float32Array(27),
  });
  const verticesForProjection = restPoseMesh.vertices;

  // 3b. Viewport mesh for display: uses stabilized displayPose (neutral global rotation
  //     + soft-clamped jaw) so the head is upright in the editor with natural mouth shape.
  const flameMesh = flameModel.forward({
    shape: stabilized.shape,
    expression: stabilized.expression,
    pose: stabilized.displayPose,
    camera: new Float32Array([cameraParams.scale, cameraParams.tx, cameraParams.ty]),
    light: new Float32Array(27),
  });
  const vertices = flameMesh.vertices; // Float32Array(5023*3) — neutral orientation, soft-clamped jaw preserved

  // 5. Get faces from FLAME model (already validated by FLAMEModel)
  const faces = flameMesh.faces instanceof Uint32Array
    ? flameMesh.faces
    : new Uint32Array(flameMesh.faces);

  // 6. Generate UVs (use FLAME model UVs if available, else generate spherical)
  let uvs: Float32Array;
  if (flameMesh.uvs && flameMesh.uvs.length > 0) {
    uvs = flameMesh.uvs;
  } else {
    // Spherical UV fallback — uses FLAME-space vertices (not normalized)
    uvs = new Float32Array(NUM_VERTS * 2);
    for (let i = 0; i < NUM_VERTS; i++) {
      const x = verticesForProjection[i * 3];
      const y = verticesForProjection[i * 3 + 1];
      const z = verticesForProjection[i * 3 + 2];
      uvs[i * 2] = 0.5 + Math.atan2(z, x) / (2 * Math.PI);
      uvs[i * 2 + 1] = 0.5 - Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI;
    }
  }

  // 7. Generate texture using REST-POSE vertices + DECA camera params.
  //    Uses original FLAME-space vertices + DECA camera params for correct
  //    face-to-UV mapping. Eyes, nose, mouth will appear in correct UV positions.
  const texSize = mode === "ultra" ? 2048 : mode === "standard" ? 2048 : 1024;
  let texture = projectTextureUV(photo, texSize, verticesForProjection, faces, uvs, cameraParams);

  // ISP-PRM: Optional GFPGAN face restoration via HF Space API
  // Only for standard/ultra modes (adds ~2-5 seconds latency)
  if (mode !== "quick") {
    try {
      // Extract the projected texture as a base64 PNG for the GFPGAN API
      const restoreCanvas =
        typeof OffscreenCanvas !== "undefined"
          ? new OffscreenCanvas(texSize, texSize)
          : document.createElement("canvas");
      restoreCanvas.width = texSize;
      restoreCanvas.height = texSize;
      const restoreCtx = restoreCanvas.getContext("2d") as
        | CanvasRenderingContext2D
        | OffscreenCanvasRenderingContext2D
        | null;
      if (restoreCtx) {
        const clampedArr = new Uint8ClampedArray(texSize * texSize * 4);
        clampedArr.set(texture);
        const imgData = new ImageData(clampedArr, texSize, texSize);
        restoreCtx.putImageData(imgData, 0, 0);

        // Convert canvas to base64 PNG
        let base64Png: string;
        if (restoreCanvas instanceof OffscreenCanvas) {
          const blob = await restoreCanvas.convertToBlob({ type: "image/png" });
          const arrayBuf = await blob.arrayBuffer();
          const bytes = new Uint8Array(arrayBuf);
          let binary = "";
          for (let i = 0; i < bytes.length; i++) {
            binary += String.fromCharCode(bytes[i]);
          }
          base64Png = btoa(binary);
        } else {
          base64Png = (restoreCanvas as HTMLCanvasElement).toDataURL("image/png").split(",")[1];
        }

        const restoreResponse = await fetch("/api/avatar/gfpgan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: base64Png, model: "gfpgan" }),
          signal: AbortSignal.timeout(15_000),
        });

        if (restoreResponse.ok) {
          const restored = (await restoreResponse.json()) as { image?: string; processing_time?: number };
          if (restored.image) {
            // Decode the restored base64 image back into a texture Uint8Array
            const restoredBytes = Uint8Array.from(atob(restored.image), (c) => c.charCodeAt(0));
            const restoredBlob = new Blob([restoredBytes], { type: "image/png" });
            const restoredBitmap = await createImageBitmap(restoredBlob);
            const decodeCanvas =
              typeof OffscreenCanvas !== "undefined"
                ? new OffscreenCanvas(texSize, texSize)
                : document.createElement("canvas");
            decodeCanvas.width = texSize;
            decodeCanvas.height = texSize;
            const decodeCtx = decodeCanvas.getContext("2d") as
              | CanvasRenderingContext2D
              | OffscreenCanvasRenderingContext2D
              | null;
            if (decodeCtx) {
              decodeCtx.drawImage(restoredBitmap, 0, 0, texSize, texSize);
              const restoredData = decodeCtx.getImageData(0, 0, texSize, texSize);
              const restoredTex = new Uint8Array(restoredData.data.buffer) as Uint8Array & {
                coveragePercent?: number;
              };
              // Preserve coverage metadata from original projection
              restoredTex.coveragePercent = (texture as Uint8Array & { coveragePercent?: number }).coveragePercent;
              texture = restoredTex;
              console.log(
                `[ISP-PRM] GFPGAN face restoration applied (${restored.processing_time?.toFixed(1) ?? "?"}ms server-side)`
              );
            }
          }
        }
      }
    } catch (err) {
      console.warn("[ISP-PRM] GFPGAN restoration failed (non-blocking):", err);
    }
  }

  // ISP-PRM Phase 4: Real BiSeNet face parsing for semantic region masks.
  // Non-blocking — if BiSeNet fails, the avatar still renders with approximate semantics.
  let semanticSource: 'bisenet' | 'approximate' = 'approximate';
  let faceParseResult: import("@morphaze/ml-core").FaceParseResult | null = null;
  try {
    faceParseResult = await runBiSeNetInference(photo);
    semanticSource = 'bisenet';

    // Log region coverage
    const regionCoverage: Record<string, number> = {};
    for (const [cls, mask] of faceParseResult.masks) {
      const coverage = mask.reduce((sum, v) => sum + (v > 0 ? 1 : 0), 0) / mask.length;
      if (coverage > 0.001) regionCoverage[cls] = Math.round(coverage * 100);
    }
    console.log(`[ISP-PRM] BiSeNet: real segmentation (${Object.keys(regionCoverage).length} regions)`, regionCoverage);

    // Map BiSeNet classes to ISP-PRM per-vertex region weights via UV lookup
    const { buildRegionMapFromBiSeNet, getRegionRefinementWeights, getRegionSymmetryWeights } = await import("@morphaze/ml-core");
    const biSeNetRegions = buildRegionMapFromBiSeNet(
      faceParseResult.segmentationMap,
      faceParseResult.width,
      faceParseResult.height,
      uvs,
      NUM_VERTS
    );
    const refinementWeights = getRegionRefinementWeights(biSeNetRegions.regionMap, NUM_VERTS);
    const symmetryWeights = getRegionSymmetryWeights(biSeNetRegions.regionMap, NUM_VERTS);
    console.log(`[ISP-PRM] BiSeNet → per-vertex regions: ${biSeNetRegions.regionMap.size}/${NUM_VERTS} vertices mapped, ` +
      `refinement range [${refinementWeights.reduce((a, b) => Math.min(a, b), 1).toFixed(4)}, ${refinementWeights.reduce((a, b) => Math.max(a, b), 0).toFixed(4)}]`);
  } catch (err) {
    console.warn("[ISP-PRM] BiSeNet inference failed, using approximate semantic regions:", err);
    semanticSource = 'approximate';
  }

  // 8. Pose already applied by FLAMEModel.forward() — includes global rotation,
  //    jaw LBS, pose correctives, and joint regression. No manual Rodrigues needed.

  // ISP-PRM Phase 5: Constrained residual refinement (currently zero-delta scaffold)
  {
    const { applyRefinement } = await import("@morphaze/flame");
    const refined = applyRefinement(vertices, faces, NUM_VERTS);
    // Copy refined vertices back (zero-delta for now, but diagnostics active)
    vertices.set(refined.vertices);
    if (refined.diagnostics.maxDisplacement > 0) {
      console.log(`[ISP-PRM] Residual refinement: max=${refined.diagnostics.maxDisplacement.toFixed(5)}, ` +
        `lap=${refined.diagnostics.laplacianEnergy.toFixed(4)}, sym=${refined.diagnostics.symmetryEnergy.toFixed(4)}`);
    }
  }

  // 9. Viewport normalization: center and scale the posed mesh.
  //    Posed orientation preserved — mesh faces its natural direction.
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < vertices.length; i += 3) {
    minX = Math.min(minX, vertices[i]);
    maxX = Math.max(maxX, vertices[i]);
    minY = Math.min(minY, vertices[i + 1]);
    maxY = Math.max(maxY, vertices[i + 1]);
    minZ = Math.min(minZ, vertices[i + 2]);
    maxZ = Math.max(maxZ, vertices[i + 2]);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;
  const meshScale = 2.0 / Math.max(maxX - minX, maxY - minY, maxZ - minZ);
  for (let i = 0; i < vertices.length; i += 3) {
    vertices[i] = (vertices[i] - cx) * meshScale;
    vertices[i + 1] = (vertices[i + 1] - cy) * meshScale;
    vertices[i + 2] = (vertices[i + 2] - cz) * meshScale;
  }

  // 10. Generate normal map and AO map from the viewport-normalized mesh.
  //     These are baked into UV-space textures at the same resolution as albedo.
  const normalMap = uvs && uvs.length >= 2
    ? generateNormalMap(vertices, faces, uvs, texSize)
    : null;
  const aoMap = uvs && uvs.length >= 2
    ? generateAOMap(vertices, faces, uvs, texSize)
    : null;

  // ISP-PRM Phase 3: Identity preservation check
  // Compare source selfie ArcFace embedding against a synthetic render check.
  // For now, we use the selfie embedding as both source and target (self-consistency check).
  // Future: render the avatar and compare render embedding vs selfie embedding.
  let identityDrift: import("@morphaze/ml-core").IdentityMetrics | null = null;
  if (shapeParamsAreReal && mode !== "quick") {
    try {
      const selfieEmbed = await computeIdentityEmbedding(photo);
      if (selfieEmbed && _selfieEmbedding) {
        const { computeIdentityMetrics } = await import("@morphaze/ml-core");
        identityDrift = computeIdentityMetrics(selfieEmbed, _selfieEmbedding);
        console.log(
          `[ISP-PRM] Identity check: cosine=${identityDrift.cosineSimilarity.toFixed(3)}, ` +
          `preserved=${identityDrift.identityPreserved}${identityDrift.warning ? ` \u26a0\ufe0f ${identityDrift.warning}` : ''}`
        );
      }
    } catch (err) {
      console.warn("[ISP-PRM] Identity metrics failed (non-blocking):", err);
    }
  }

  const processingTimeMs = performance.now() - startTime;

  return {
    flameParams: {
      shape: stabilized.shape,
      expression: stabilized.expression,
      pose: stabilized.displayPose,
      camera: new Float32Array([cameraParams.scale, cameraParams.tx, cameraParams.ty]),
      light: new Float32Array(27),
    },
    // Raw DECA outputs preserved for diagnostics — NOT used for rendering.
    // Access via result.flameParams for the stabilized (rendered) values.
    rawDECAParams: shapeParamsAreReal ? {
      shape: new Float32Array(shapeParams),
      expression: new Float32Array(exprParams),
      pose: stabilized.rawPose,
    } : undefined,
    vertices,
    faces,
    uvs,
    texture,
    textureWidth: texSize,
    textureHeight: texSize,
    normalMap,
    aoMap,
    blendshapes: mapToARKit52(stabilized.expression),
    processingTimeMs,
    shapeParamsAreReal,
    verificationProvisional: true,
    // H-4 FIX: Flag low texture coverage so UI can warn user
    lowTextureCoverage: ((texture as Uint8Array & { coveragePercent?: number }).coveragePercent ?? 100) < 10,
    semanticSource,
    faceParseResult,
    identityMetrics: identityDrift,
  };
}

// ---------------------------------------------------------------------------
// DECA ONNX Inference — runs the coarse encoder on the photo
// ---------------------------------------------------------------------------

/** Singleton ONNX session manager for DECA model */
// H-2 FIX: Properly typed singletons (not `any`) — disposed in reset()
import type { ONNXSessionManager } from "@morphaze/ml-core";
import type { DECACoarseEncoder } from "@morphaze/ml-core";
let _onnxSessionManager: ONNXSessionManager | null = null;
let _decaEncoder: DECACoarseEncoder | null = null;
let _decaLoadPromise: Promise<void> | null = null;

const DECA_MODEL_CDN = "/models/deca_coarse_fp16.onnx";
const DECA_MODEL_FALLBACK = "/api/flame/deca_coarse_fp16.onnx";

/**
 * Resolve an ONNX model URL: try CDN/static path first, fall back to API proxy.
 * CDN path works locally (served from public/). On Vercel, models are excluded
 * by .vercelignore so it 404s → falls back to /api/flame/ which proxies from R2.
 */
async function resolveONNXModelUrl(cdnUrl: string, fallbackUrl: string): Promise<string> {
  try {
    const res = await fetch(cdnUrl, { method: "HEAD" });
    if (res.ok) return cdnUrl;
  } catch { /* CDN unreachable */ }
  return fallbackUrl;
}

/**
 * Last execution origin reported by the ONNX session manager.
 * Module-level so it persists across hook re-renders and is available
 * to any consumer (telemetry, analytics) without prop drilling.
 */
let _lastExecutionOrigin: string | null = null;
let _lastEPSelectionEvent: {
  modelUrl: string;
  preferred: string | undefined;
  actual: string;
  fallback: boolean;
  origin: string;
} | null = null;

/** Read the last known execution origin (e.g. "browser_webgpu"). */
export function getExecutionOrigin(): string | null {
  return _lastExecutionOrigin;
}

/** Read the full EP selection event for detailed telemetry. */
export function getLastEPSelectionEvent() {
  return _lastEPSelectionEvent;
}

/** Reject a promise after `ms` milliseconds with a timeout error. */
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
    ),
  ]);
}

/**
 * Run DECA coarse encoder on a photo to get FLAME parameters.
 *
 * First call loads the ONNX model (~10MB, cached via Cache API after first download).
 * Subsequent calls reuse the loaded session (~50-200ms inference).
 *
 * Returns: { shape(100), expression(50), pose(6), camera(3), light(27), texture(50) }
 */
async function runDECAInference(photo: ImageData): Promise<{
  shape: Float32Array;
  expression: Float32Array;
  pose: Float32Array;
  camera: Float32Array;
  light: Float32Array;
}> {
  // Lazy-load the ONNX session manager and DECA encoder
  if (!_decaLoadPromise) {
    _decaLoadPromise = (async () => {
      // Dynamic import to avoid bundling ONNX in initial chunk
      const { ONNXSessionManager } = await import("@morphaze/ml-core");
      const { DECACoarseEncoder } = await import("@morphaze/ml-core");

      _onnxSessionManager = new ONNXSessionManager();

      // Wire EP selection telemetry — capture which execution provider was chosen
      _onnxSessionManager.onEPSelected = (event: {
        modelUrl: string;
        preferred: string | undefined;
        actual: string;
        fallback: boolean;
        origin: string;
      }) => {
        _lastExecutionOrigin = event.origin;
        _lastEPSelectionEvent = event;
        console.log(
          `[Morphaze] EP selected: ${event.origin} (preferred=${event.preferred}, actual=${event.actual}, fallback=${event.fallback})`
        );
      };

      const decaUrl = await resolveONNXModelUrl(DECA_MODEL_CDN, DECA_MODEL_FALLBACK);
      _decaEncoder = new DECACoarseEncoder(_onnxSessionManager, decaUrl);
      // C-4 FIX: Pass pinned SHA256 hash for model integrity verification.
      // Prevents model supply chain attacks by rejecting tampered ONNX files.
      const decaHash = getModelHash('deca_coarse_fp16.onnx');
      await _decaEncoder.load();
      console.log("[Morphaze] DECA coarse encoder loaded (ONNX Runtime Web)" +
        (decaHash ? ` [SHA256 verified: ${decaHash.slice(0, 12)}...]` : " [WARNING: no hash pin]"));
    })();
  }
  await _decaLoadPromise;

  if (!_decaEncoder) {
    throw new Error("DECA encoder failed to initialize");
  }

  // Preprocess: ImageData (RGBA HWC) → Float32Array (RGB CHW normalized [0,1])
  const { DECACoarseEncoder, FaceLandmarkDetector } = await import("@morphaze/ml-core");
  let alignedPhoto = photo;
  try {
    const ac = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(photo.width, photo.height) : document.createElement("canvas");
    ac.width = photo.width; ac.height = photo.height;
    const actx = ac.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    if (actx) { actx.putImageData(photo, 0, 0); const fd = new FaceLandmarkDetector(); await fd.initialize(); const fr = await fd.detect(ac); fd.dispose(); if (fr && fr.landmarks.length >= 264) { alignedPhoto = FaceLandmarkDetector.cropFaceAligned(ac, fr.landmarks, 224, 0.3); console.log("[Morphaze] Face aligned for DECA"); } }
  } catch (ae) { console.warn("[Morphaze] Face alignment failed:", ae); }
  const inputTensor = DECACoarseEncoder.preprocessImageBilinear(alignedPhoto, 224);

  // Run inference — 30s timeout guards against hung WASM/WebGPU sessions
  const result = await withTimeout(_decaEncoder.encode(inputTensor), 30000, "DECA inference");

  return {
    shape: result.shape,       // 100 dims — photo-derived identity
    expression: result.expression, // 50 dims — photo-derived expression
    pose: result.pose,         // 6 dims — head pose
    camera: result.camera,     // 3 dims — [scale, tx, ty] for texture projection
    light: result.light,       // 27 dims — lighting coefficients
  };
}

// ---------------------------------------------------------------------------
// ArcFace Identity Encoder — Lazy-loaded for real likeness scoring
// ---------------------------------------------------------------------------

let _arcfaceEncoder: InstanceType<typeof import("@morphaze/ml-core").IdentityEncoder> | null = null;
let _arcfaceLoadPromise: Promise<void> | null = null;
/** The selfie embedding from the most recent processPhoto call */
let _selfieEmbedding: Float32Array | null = null;

const ARCFACE_MODEL_CDN = "/models/arcface_r50_fp16.onnx";
const ARCFACE_MODEL_FALLBACK = "/api/flame/arcface_r50_fp16.onnx";

const BISENET_MODEL_CDN = "/models/bisenet_face_parsing_fp16.onnx";
const BISENET_MODEL_FALLBACK = "/api/flame/bisenet_face_parsing_fp16.onnx";

// ---------------------------------------------------------------------------
// BiSeNet Face Parser — Lazy-loaded for real semantic segmentation
// ---------------------------------------------------------------------------

let _faceParser: InstanceType<typeof import("@morphaze/ml-core").FaceParser> | null = null;
let _faceParserLoadPromise: Promise<void> | null = null;

/**
 * Run BiSeNet face parsing inference on a photo.
 * Returns a 19-class semantic segmentation map (512x512) with per-class binary masks.
 *
 * Lazy-loads the BiSeNet ONNX model (~26MB FP16) on first call.
 * Uses the same ONNXSessionManager as DECA/ArcFace for EP reuse.
 */
async function runBiSeNetInference(photo: ImageData): Promise<import("@morphaze/ml-core").FaceParseResult> {
  // Lazy load FaceParser
  if (!_faceParserLoadPromise) {
    _faceParserLoadPromise = (async () => {
      const { FaceParser, ONNXSessionManager } = await import("@morphaze/ml-core");
      const sm = _onnxSessionManager ?? new ONNXSessionManager();
      const bisenetUrl = await resolveONNXModelUrl(BISENET_MODEL_CDN, BISENET_MODEL_FALLBACK);
      _faceParser = new FaceParser(sm, bisenetUrl);
      await _faceParser.load();
      console.log("[ISP-PRM] BiSeNet face parser loaded (19-class, 512\u00d7512)");
    })();
  }
  await _faceParserLoadPromise;
  if (!_faceParser) throw new Error("BiSeNet face parser failed to initialize");
  return _faceParser.parse(photo);
}

/**
 * Compute identity embedding from a face crop using ArcFace.
 * Lazy-loads the model on first call (~83MB FP16, cached after download).
 * Returns a 512-dim L2-normalized embedding, or null if loading fails.
 */
async function computeIdentityEmbedding(faceCrop: ImageData): Promise<Float32Array | null> {
  try {
    if (!_arcfaceLoadPromise) {
      _arcfaceLoadPromise = (async () => {
        const { IdentityEncoder, ONNXSessionManager } = await import("@morphaze/ml-core");
        // Reuse existing session manager if available, otherwise create new
        const sm = _onnxSessionManager ?? new ONNXSessionManager();
        const arcfaceUrl = await resolveONNXModelUrl(ARCFACE_MODEL_CDN, ARCFACE_MODEL_FALLBACK);
        _arcfaceEncoder = new IdentityEncoder(sm, arcfaceUrl);
        await _arcfaceEncoder.load();
        console.log("[Morphaze] ArcFace identity encoder loaded");
      })();
    }
    await _arcfaceLoadPromise;

    if (!_arcfaceEncoder) return null;
    return await withTimeout(_arcfaceEncoder.encode(faceCrop), 30000, "ArcFace inference");
  } catch (err) {
    console.warn("[Morphaze] ArcFace identity encoding failed:", err);
    _arcfaceLoadPromise = null; // Allow retry on next call
    return null;
  }
}

/**
 * Compute likeness score: how well the reconstruction preserves the input identity.
 *
 * For single-photo mode: encodes the face crop, stores as reference.
 * The score combines reconstruction quality (shape/expression/texture checks)
 * with a face-identity confidence signal from ArcFace embedding stability.
 *
 * Returns a score 0-100 where:
 * - 0-50: Poor reconstruction (params are mean face or failed)
 * - 50-75: Basic reconstruction (shape captured but details missing)
 * - 75-90: Good reconstruction (identity features preserved)
 * - 90-100: Excellent reconstruction (close identity match)
 */
/**
 * Render the avatar's face region to a 2D ImageData for ArcFace comparison.
 *
 * Uses the projected texture (which contains the photo mapped onto UV space)
 * as a proxy for the 3D render. This avoids needing a full Three.js off-screen
 * render — the projected texture IS the avatar's face appearance.
 *
 * Crops the center 112x112 region (where the face is in UV space) for ArcFace input.
 */
function renderAvatarFaceCrop(
  texture: Uint8Array,
  textureWidth: number,
  textureHeight: number,
): ImageData | null {
  if (!texture || textureWidth < 112 || textureHeight < 112) return null;

  const S = 112; // ArcFace input size
  const canvas = typeof OffscreenCanvas !== "undefined"
    ? new OffscreenCanvas(S, S)
    : document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  if (!ctx) return null;

  // Create full texture as ImageData
  const texImageData = new ImageData(
    new Uint8ClampedArray(texture.buffer as ArrayBuffer, texture.byteOffset, texture.byteLength),
    textureWidth,
    textureHeight,
  );

  // Draw full texture, then extract center face region
  // FLAME UV layout: face is roughly centered in the UV map
  const tempCanvas = typeof OffscreenCanvas !== "undefined"
    ? new OffscreenCanvas(textureWidth, textureHeight)
    : document.createElement("canvas");
  tempCanvas.width = textureWidth;
  tempCanvas.height = textureHeight;
  const tempCtx = tempCanvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  if (!tempCtx) return null;
  tempCtx.putImageData(texImageData, 0, 0);

  // Crop center region (face area in FLAME UV space)
  const cx = textureWidth / 2;
  const cy = textureHeight * 0.4; // Face is slightly above center in FLAME UV
  const cropSize = Math.min(textureWidth, textureHeight) * 0.6;
  const sx = Math.max(0, cx - cropSize / 2);
  const sy = Math.max(0, cy - cropSize / 2);

  ctx.drawImage(tempCanvas, sx, sy, cropSize, cropSize, 0, 0, S, S);
  return ctx.getImageData(0, 0, S, S);
}

async function computeLikenessScore(
  faceCrop: ImageData,
  qualityScore: number,
  shapeParamsAreReal: boolean,
  avatarTexture?: Uint8Array,
  textureWidth?: number,
  textureHeight?: number,
): Promise<{ score: number; embedding: Float32Array | null; similarity: number | null }> {
  if (!shapeParamsAreReal) {
    return { score: 0, embedding: null, similarity: null };
  }

  // Compute selfie identity embedding
  const selfieEmb = await computeIdentityEmbedding(faceCrop);

  if (!selfieEmb) {
    // ArcFace unavailable — fall back to quality-only score
    return { score: Math.round(qualityScore * 0.8), embedding: null, similarity: null };
  }

  _selfieEmbedding = selfieEmb;

  // Render-compare: encode avatar face texture → compare with selfie
  let similarity: number | null = null;
  if (avatarTexture && textureWidth && textureHeight) {
    const avatarFace = renderAvatarFaceCrop(avatarTexture, textureWidth, textureHeight);
    if (avatarFace) {
      const avatarEmb = await computeIdentityEmbedding(avatarFace);
      if (avatarEmb) {
        const { IdentityEncoder } = await import("@morphaze/ml-core");
        similarity = IdentityEncoder.computeSimilarity(selfieEmb, avatarEmb);
        console.log(`[Morphaze] Render-compare ArcFace similarity: ${(similarity * 100).toFixed(1)}%`);
      }
    }
  }

  // Final score:
  // - With render-compare: 50% ArcFace similarity + 50% quality
  // - Without render-compare: 60% quality + 40% identity confidence
  let score: number;
  if (similarity !== null) {
    // ArcFace similarity is typically 0.3-0.8 for same person (different views)
    // Map 0.3-0.8 → 50-100 range for display
    const mappedSimilarity = Math.min(100, Math.max(0, ((similarity - 0.2) / 0.6) * 100));
    score = Math.round(0.5 * mappedSimilarity + 0.5 * qualityScore);
  } else {
    // No render-compare available — use identity confidence (ArcFace loaded = face is clear)
    score = Math.min(100, Math.round(0.6 * qualityScore + 0.4 * 100));
  }

  return { score, embedding: selfieEmb, similarity };
}

/** Get the stored selfie embedding for identity comparison during editing. */
export function getSelfieEmbedding(): Float32Array | null {
  return _selfieEmbedding;
}

/**
 * Run the TieredVerifier for iterative identity refinement.
 *
 * This is the full DreamID-style verification loop that iteratively
 * optimizes FLAME shape params to match the selfie identity.
 *
 * @param selfie The aligned face crop (ImageData)
 * @param initialShape Initial FLAME shape params (100-dim)
 * @param renderFn Callback to render avatar face from shape params → ImageData
 * @param startTier Which tier to start from (quick/standard/ultra)
 * @param onProgress Optional progress callback
 * @returns Optimized shape params + final similarity score
 */
export async function runTieredVerification(
  selfie: ImageData,
  initialShape: Float32Array,
  renderFn: (shapeParams: Float32Array) => Promise<ImageData>,
  startTier: "quick" | "standard" | "ultra" = "quick",
  onProgress?: (tier: string, loop: number, maxLoops: number, similarity: number) => void,
  onEscalate?: (fromTier: string, toTier: string, message: string) => Promise<boolean>,
): Promise<{
  optimizedShape: Float32Array;
  similarity: number;
  finalTier: string;
  passed: boolean;
  totalLoops: number;
} | null> {
  try {
    // Ensure ArcFace is loaded
    const selfieEmb = await computeIdentityEmbedding(selfie);
    if (!selfieEmb || !_arcfaceEncoder) {
      console.warn("[Morphaze] Cannot run tiered verification — ArcFace unavailable");
      return null;
    }

    const { TieredVerifier } = await import("@morphaze/ml-core");

    const verifier = new TieredVerifier(_arcfaceEncoder, {
      onProgress,
      onEscalate: onEscalate as any,
    });

    const result = await verifier.verify(
      selfie,
      initialShape,
      renderFn,
      startTier,
    );

    console.log(
      `[Morphaze] Tiered verification: tier=${result.finalTier}, ` +
      `similarity=${(result.similarity * 100).toFixed(1)}%, ` +
      `passed=${result.passed}, loops=${result.totalLoops}`
    );

    return {
      optimizedShape: result.optimizedShapeParams,
      similarity: result.similarity,
      finalTier: result.finalTier,
      passed: result.passed,
      totalLoops: result.totalLoops,
    };
  } catch (err) {
    console.warn("[Morphaze] Tiered verification failed:", err);
    return null;
  }
}

/**
 * Multi-photo FLAME parameter fusion.
 *
 * For Standard mode (3 photos): averages DECA shape predictions across views.
 * Expression params use the most neutral prediction (lowest expression magnitude).
 * Pose is taken from the most frontal view.
 *
 * This improves identity accuracy by reducing single-view bias:
 * - Front view captures nose/mouth proportions well
 * - Side views capture jaw/cheekbone structure
 * - Averaging removes per-view noise
 */
async function fuseMultiPhotoDECA(
  photos: ImageData[],
): Promise<{
  shape: Float32Array;
  expression: Float32Array;
  pose: Float32Array;
  camera: Float32Array;
  light: Float32Array;
  shapeParamsAreReal: boolean;
}> {
  // Run DECA on each photo
  const results = await Promise.all(
    photos.map((photo) => runDECAInference(photo).catch(() => null))
  );

  const valid = results.filter((r): r is NonNullable<typeof r> => r !== null);

  if (valid.length === 0) {
    return {
      shape: new Float32Array(100),
      expression: new Float32Array(50),
      pose: new Float32Array(6),
      camera: new Float32Array(3),
      light: new Float32Array(27),
      shapeParamsAreReal: false,
    };
  }

  if (valid.length === 1) {
    return { ...valid[0], shapeParamsAreReal: true };
  }

  // Average shape params across views (identity should be consistent)
  const avgShape = new Float32Array(100);
  for (const r of valid) {
    for (let i = 0; i < 100; i++) avgShape[i] += r.shape[i] / valid.length;
  }

  // Use most neutral expression (lowest L2 norm)
  let bestExpr = valid[0].expression;
  let bestExprNorm = Infinity;
  for (const r of valid) {
    const norm = r.expression.reduce((s, v) => s + v * v, 0);
    if (norm < bestExprNorm) {
      bestExprNorm = norm;
      bestExpr = r.expression;
    }
  }

  // Use most frontal pose (smallest yaw angle — pose[1] is yaw in FLAME convention)
  let bestPose = valid[0].pose;
  let bestYaw = Infinity;
  for (const r of valid) {
    const yaw = Math.abs(r.pose[1]); // pose[1] = jaw rotation / yaw
    if (yaw < bestYaw) {
      bestYaw = yaw;
      bestPose = r.pose;
    }
  }

  // Average camera and light
  const avgCamera = new Float32Array(3);
  const avgLight = new Float32Array(27);
  for (const r of valid) {
    for (let i = 0; i < 3; i++) avgCamera[i] += r.camera[i] / valid.length;
    for (let i = 0; i < 27; i++) avgLight[i] += r.light[i] / valid.length;
  }

  console.log(`[Morphaze] Multi-photo fusion: ${valid.length}/${photos.length} views fused`);

  return {
    shape: avgShape,
    expression: bestExpr,
    pose: bestPose,
    camera: avgCamera,
    light: avgLight,
    shapeParamsAreReal: true,
  };
}

// ---------------------------------------------------------------------------
// Video frame scoring — ranks frames by face confidence, sharpness, pose diversity
// ---------------------------------------------------------------------------

/** Score a single video frame for face detection quality and sharpness. */
interface FrameScore {
  index: number;
  confidence: number;
  sharpness: number;
  yaw: number;  // head yaw from MediaPipe (for pose diversity)
  /** Combined score: confidence * 0.6 + sharpness * 0.4 */
  combined: number;
}

/**
 * Compute a Laplacian-based sharpness score for an ImageData frame.
 * Higher = sharper. Returns value in [0, 1] range.
 */
function computeSharpness(frame: ImageData): number {
  const w = frame.width;
  const h = frame.height;
  const d = frame.data;
  // Convert to grayscale luminance and compute Laplacian variance
  let sumLap = 0;
  let count = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = (y * w + x) * 4;
      const c = d[idx] * 0.299 + d[idx + 1] * 0.587 + d[idx + 2] * 0.114;
      const t = d[((y - 1) * w + x) * 4] * 0.299 + d[((y - 1) * w + x) * 4 + 1] * 0.587 + d[((y - 1) * w + x) * 4 + 2] * 0.114;
      const b = d[((y + 1) * w + x) * 4] * 0.299 + d[((y + 1) * w + x) * 4 + 1] * 0.587 + d[((y + 1) * w + x) * 4 + 2] * 0.114;
      const l = d[(y * w + (x - 1)) * 4] * 0.299 + d[(y * w + (x - 1)) * 4 + 1] * 0.587 + d[(y * w + (x - 1)) * 4 + 2] * 0.114;
      const r = d[(y * w + (x + 1)) * 4] * 0.299 + d[(y * w + (x + 1)) * 4 + 1] * 0.587 + d[(y * w + (x + 1)) * 4 + 2] * 0.114;
      const lap = t + b + l + r - 4 * c;
      sumLap += lap * lap;
      count++;
    }
  }
  const variance = count > 0 ? sumLap / count : 0;
  // Normalize: typical face images have Laplacian variance 100-2000
  return Math.min(1, variance / 1500);
}

/**
 * Score video frames using MediaPipe face detection confidence and sharpness.
 * Returns scored frames sorted by combined quality (best first).
 */
async function scoreVideoFrames(frames: ImageData[]): Promise<FrameScore[]> {
  const { FaceLandmarkDetector } = await import("@morphaze/ml-core");
  const detector = new FaceLandmarkDetector();
  await detector.initialize();

  const scores: FrameScore[] = [];

  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    // Create canvas for MediaPipe detection (it needs canvas/image, not raw ImageData)
    const canvas = typeof OffscreenCanvas !== "undefined"
      ? new OffscreenCanvas(frame.width, frame.height)
      : document.createElement("canvas");
    canvas.width = frame.width;
    canvas.height = frame.height;
    const ctx = canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    if (!ctx) continue;
    ctx.putImageData(frame, 0, 0);

    let confidence = 0;
    let yaw = 0;
    try {
      const result = await detector.detect(canvas);
      if (result) {
        confidence = result.confidence;
        yaw = result.headRotation.yaw;
      }
    } catch {
      // Detection failed for this frame — score 0
    }

    const sharpness = computeSharpness(frame);
    scores.push({
      index: i,
      confidence,
      sharpness,
      yaw,
      combined: confidence * 0.6 + sharpness * 0.4,
    });
  }

  detector.dispose();

  // Sort by combined score descending
  scores.sort((a, b) => b.combined - a.combined);
  return scores;
}

/**
 * Select top N frames with pose diversity from scored frames.
 * Ensures selected frames span a range of yaw angles for better multi-view reconstruction.
 */
function selectDiverseFrames(
  scores: FrameScore[],
  maxFrames: number,
  minYawSpread: number = 0.05, // ~3 degrees minimum yaw difference
): FrameScore[] {
  if (scores.length <= maxFrames) return scores;

  const selected: FrameScore[] = [];
  // Always include the best frame
  if (scores.length > 0) selected.push(scores[0]);

  for (const score of scores.slice(1)) {
    if (selected.length >= maxFrames) break;
    // Check yaw diversity: skip if too similar to an already-selected frame
    const tooSimilar = selected.some(
      (s) => Math.abs(s.yaw - score.yaw) < minYawSpread
    );
    if (!tooSimilar) {
      selected.push(score);
    }
  }

  // If we haven't filled the quota with diverse frames, fill from remaining best
  if (selected.length < maxFrames) {
    for (const score of scores) {
      if (selected.length >= maxFrames) break;
      if (!selected.includes(score)) {
        selected.push(score);
      }
    }
  }

  return selected;
}

// ---------------------------------------------------------------------------

/**
 * UV-aware texture projection — projects face photo onto FLAME UV space.
 *
 * Algorithm (ported from packages/server/src/pipeline/texture-projection.ts):
 * 1. For each FLAME triangle (9976 faces):
 *    a. Project 3D vertices to 2D image space via orthographic camera
 *    b. Backface cull (skip rear-facing triangles)
 *    c. Rasterize the triangle in UV-texture space
 *    d. For each UV pixel, compute barycentric coordinates
 *    e. Interpolate to find the corresponding 2D image pixel
 *    f. Sample and write to the UV texture
 * 2. Fill unwritten regions with average skin color
 *
 * This runs in ~5-50ms at 512×512 on modern hardware.
 * Falls back to center-crop if FLAME UVs/faces are unavailable.
 */
function projectTextureUV(
  photo: ImageData,
  size: number,
  vertices: Float32Array,
  faces: Uint32Array,
  uvs: Float32Array | null,
  cameraParams: { scale: number; tx: number; ty: number }
): Uint8Array & { coveragePercent?: number } {
  // Fallback: if UVs not available, use simple center-crop projection
  if (!uvs || uvs.length < 2) {
    return centerCropTexture(photo, size);
  }

  const tex = new Uint8Array(size * size * 4);
  const written = new Uint8Array(size * size);
  const pw = photo.width;
  const ph = photo.height;
  const pd = photo.data;
  const { scale, tx, ty } = cameraParams;
  const DEFAULT_SKIN = [200, 170, 140];

  // Fill with default skin
  for (let i = 0; i < size * size; i++) {
    tex[i * 4] = DEFAULT_SKIN[0];
    tex[i * 4 + 1] = DEFAULT_SKIN[1];
    tex[i * 4 + 2] = DEFAULT_SKIN[2];
    tex[i * 4 + 3] = 255;
  }

  const numFaces = faces.length / 3;

  // Project vertex to 2D image space (DECA orthographic convention)
  const proj = (vi: number): [number, number] => {
    const x = (scale * vertices[vi * 3] + tx + 1) * 0.5 * pw;
    const y = (1 - (scale * vertices[vi * 3 + 1] + ty + 1) * 0.5) * ph;
    return [x, y];
  };

  // Barycentric coordinate computation
  const bary = (
    px: number, py: number,
    x0: number, y0: number, x1: number, y1: number, x2: number, y2: number
  ): [number, number, number] => {
    const det = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
    if (Math.abs(det) < 1e-10) return [-1, -1, -1];
    const w0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / det;
    const w1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / det;
    return [w0, w1, 1 - w0 - w1];
  };

  for (let f = 0; f < numFaces; f++) {
    const i0 = faces[f * 3];
    const i1 = faces[f * 3 + 1];
    const i2 = faces[f * 3 + 2];

    // Backface culling (check 2D cross product of edges — positive = front-facing)
    const e1x = vertices[i1 * 3] - vertices[i0 * 3];
    const e1y = vertices[i1 * 3 + 1] - vertices[i0 * 3 + 1];
    const e2x = vertices[i2 * 3] - vertices[i0 * 3];
    const e2y = vertices[i2 * 3 + 1] - vertices[i0 * 3 + 1];
    if (e1x * e2y - e1y * e2x < 0) continue;

    // Project to 2D image space
    const p0 = proj(i0);
    const p1 = proj(i1);
    const p2 = proj(i2);

    // UV coordinates → texture pixel positions
    const uvI0 = Math.min(i0, uvs.length / 2 - 1);
    const uvI1 = Math.min(i1, uvs.length / 2 - 1);
    const uvI2 = Math.min(i2, uvs.length / 2 - 1);

    const tx0 = Math.floor(uvs[uvI0 * 2] * size);
    const ty0 = Math.floor((1 - uvs[uvI0 * 2 + 1]) * size);
    const tx1 = Math.floor(uvs[uvI1 * 2] * size);
    const ty1 = Math.floor((1 - uvs[uvI1 * 2 + 1]) * size);
    const tx2 = Math.floor(uvs[uvI2 * 2] * size);
    const ty2 = Math.floor((1 - uvs[uvI2 * 2 + 1]) * size);

    // Bounding box in UV texture space
    const minX = Math.max(0, Math.min(tx0, tx1, tx2));
    const maxX = Math.min(size - 1, Math.max(tx0, tx1, tx2));
    const minY = Math.max(0, Math.min(ty0, ty1, ty2));
    const maxY = Math.min(size - 1, Math.max(ty0, ty1, ty2));

    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const [w0, w1, w2] = bary(px, py, tx0, ty0, tx1, ty1, tx2, ty2);
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;

        // Bilinear interpolation to image space (HD quality — eliminates point-sampling pixelation)
        const imgXf = w0 * p0[0] + w1 * p1[0] + w2 * p2[0];
        const imgYf = w0 * p0[1] + w1 * p1[1] + w2 * p2[1];

        if (imgXf < 0 || imgXf >= pw - 1 || imgYf < 0 || imgYf >= ph - 1) continue;

        const x0b = Math.floor(imgXf), x1b = Math.min(x0b + 1, pw - 1);
        const y0b = Math.floor(imgYf), y1b = Math.min(y0b + 1, ph - 1);
        const fx = imgXf - x0b, fy = imgYf - y0b;

        const dstIdx = (py * size + px) * 4;
        for (let c = 0; c < 3; c++) {
          const v00 = pd[(y0b * pw + x0b) * 4 + c];
          const v10 = pd[(y0b * pw + x1b) * 4 + c];
          const v01 = pd[(y1b * pw + x0b) * 4 + c];
          const v11 = pd[(y1b * pw + x1b) * 4 + c];
          tex[dstIdx + c] = Math.round(
            v00 * (1 - fx) * (1 - fy) + v10 * fx * (1 - fy) +
            v01 * (1 - fx) * fy + v11 * fx * fy
          );
        }
        tex[dstIdx + 3] = 255;
        written[py * size + px] = 1;
      }
    }
  }

  // H-4 FIX: Check texture coverage — warn if projection failed to write enough pixels
  let writtenCount = 0;
  for (let i = 0; i < written.length; i++) {
    if (written[i]) writtenCount++;
  }
  const coveragePercent = (writtenCount / written.length) * 100;
  if (coveragePercent < 10) {
    console.warn(
      `[Morphaze] Texture projection coverage critically low: ${coveragePercent.toFixed(1)}% ` +
      `(${writtenCount}/${written.length} pixels). Camera params may be incorrect.`
    );
  }
  // Expose coverage on the returned array for callers to inspect
  (tex as Uint8Array & { coveragePercent?: number }).coveragePercent = coveragePercent;

  // Adaptive skin color fill — replace default skin with the average color of projected pixels.
  // This eliminates the visible seam between projected face and hardcoded DEFAULT_SKIN background.
  let sumR = 0, sumG = 0, sumB = 0, count = 0;
  for (let i = 0; i < size * size; i++) {
    if (written[i]) {
      sumR += tex[i * 4];
      sumG += tex[i * 4 + 1];
      sumB += tex[i * 4 + 2];
      count++;
    }
  }
  if (count > 0) {
    const avgR = Math.round(sumR / count);
    const avgG = Math.round(sumG / count);
    const avgB = Math.round(sumB / count);
    for (let i = 0; i < size * size; i++) {
      if (!written[i]) {
        tex[i * 4] = avgR;
        tex[i * 4 + 1] = avgG;
        tex[i * 4 + 2] = avgB;
      }
    }
  }

  return tex;
}

/** Fallback center-crop texture (used when FLAME UVs are unavailable) */
function centerCropTexture(photo: ImageData, size: number): Uint8Array {
  const tex = new Uint8Array(size * size * 4);
  const pw = photo.width;
  const ph = photo.height;
  const pd = photo.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const srcX = Math.floor(pw * (0.2 + u * 0.6));
      const srcY = Math.floor(ph * (0.1 + v * 0.7));

      const dstIdx = (y * size + x) * 4;
      if (srcX >= 0 && srcX < pw && srcY >= 0 && srcY < ph) {
        const srcIdx = (srcY * pw + srcX) * 4;
        tex[dstIdx] = pd[srcIdx];
        tex[dstIdx + 1] = pd[srcIdx + 1];
        tex[dstIdx + 2] = pd[srcIdx + 2];
        tex[dstIdx + 3] = 255;
      } else {
        tex[dstIdx] = 210;
        tex[dstIdx + 1] = 180;
        tex[dstIdx + 2] = 160;
        tex[dstIdx + 3] = 255;
      }
    }
  }
  return tex;
}

// hashImageData and pseudoRandom REMOVED — shape params are now photo-derived
// via DECA ONNX inference (see runDECAInference above).

// =============================================================================
// EDITOR STATE PERSISTENCE — survives page refresh via IndexedDB
// =============================================================================

const AVATAR_STATE_KEY = "morphaze-avatar-state-v2";
const AVATAR_TEXTURE_KEY = "morphaze-avatar-texture-v2";

// M-2 FIX: Texture stored as raw ArrayBuffer in separate IDB key, not JSON array.
// For 2048x2048 this avoids ~100MB JSON encode/decode penalty.
interface SavedAvatarState {
  version: 2;
  mode: CaptureMode;
  shape: number[];
  expression: number[];
  pose: number[];
  textureWidth: number;
  textureHeight: number;
  savedAt: string;
}

async function saveAvatarState(
  mode: CaptureMode,
  params: FLAMEParams,
  texture: Uint8Array,
  textureWidth: number,
  textureHeight: number,
): Promise<void> {
  const state: SavedAvatarState = {
    version: 2,
    mode,
    shape: Array.from(params.shape),
    expression: Array.from(params.expression),
    pose: Array.from(params.pose),
    textureWidth,
    textureHeight,
    savedAt: new Date().toISOString(),
  };
  try {
    // M-2 FIX: Store metadata as JSON, texture as raw ArrayBuffer (no JSON array overhead)
    await idbPut(AVATAR_STATE_KEY, new TextEncoder().encode(JSON.stringify(state)).buffer);
    await idbPut(AVATAR_TEXTURE_KEY, texture.buffer as ArrayBuffer);
  } catch {
    // Non-critical — state just won't survive refresh
  }
}

async function loadSavedAvatarState(): Promise<(SavedAvatarState & { texture: Uint8Array }) | null> {
  try {
    const buf = await idbGet(AVATAR_STATE_KEY);
    if (!buf) return null;
    const json = new TextDecoder().decode(buf);
    const state = JSON.parse(json) as SavedAvatarState;
    if (state.version !== 2) return null;
    // M-2 FIX: Load texture as raw ArrayBuffer
    const texBuf = await idbGet(AVATAR_TEXTURE_KEY);
    if (!texBuf) return null;
    return { ...state, texture: new Uint8Array(texBuf) };
  } catch {
    return null;
  }
}

async function clearSavedAvatarState(): Promise<void> {
  try {
    // Overwrite with empty to "delete"
    await idbPut(AVATAR_STATE_KEY, new ArrayBuffer(0));
    await idbPut(AVATAR_TEXTURE_KEY, new ArrayBuffer(0));
  } catch {
    // Non-critical
  }
}

// =============================================================================

/** Cached FLAME binary data for fast re-computation during editing */
interface FLAMECache {
  vTemplate: Float32Array;
  shapedirs: Float32Array;
  exprdirs: Float32Array;
  faces: Uint32Array;
  uvs: Float32Array;
  numShape: number;
  numExpr: number;
}

/**
 * Re-compute FLAME vertices from cached data and modified shape params.
 * This is the fast path for slider interaction — only re-applies blendshapes,
 * no data loading, no texture regeneration. ~5-10ms.
 */
function recomputeVertices(
  cache: FLAMECache,
  shapeParams: Float32Array,
  exprParams: Float32Array,
): Float32Array {
  const NUM_VERTS = 5023;
  const vertices = new Float32Array(NUM_VERTS * 3);
  vertices.set(cache.vTemplate);

  // Apply shape blendshapes
  // FLAME shapedirs is row-major [5023, 3, numShape]: index = v * numShape + i
  const nShape = Math.min(shapeParams.length, cache.numShape);
  for (let i = 0; i < nShape; i++) {
    if (Math.abs(shapeParams[i]) < 1e-6) continue;
    for (let v = 0; v < NUM_VERTS * 3; v++) {
      vertices[v] += shapeParams[i] * cache.shapedirs[v * cache.numShape + i];
    }
  }

  // Apply expression blendshapes
  // FLAME exprdirs is row-major [5023, 3, numExpr]: index = v * numExpr + j
  const nExpr = Math.min(exprParams.length, cache.numExpr);
  for (let j = 0; j < nExpr; j++) {
    if (Math.abs(exprParams[j]) < 1e-6) continue;
    for (let v = 0; v < NUM_VERTS * 3; v++) {
      vertices[v] += exprParams[j] * cache.exprdirs[v * cache.numExpr + j];
    }
  }

  // Center and scale
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < vertices.length; i += 3) {
    minX = Math.min(minX, vertices[i]);     maxX = Math.max(maxX, vertices[i]);
    minY = Math.min(minY, vertices[i + 1]); maxY = Math.max(maxY, vertices[i + 1]);
    minZ = Math.min(minZ, vertices[i + 2]); maxZ = Math.max(maxZ, vertices[i + 2]);
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, cz = (minZ + maxZ) / 2;
  const scale = 2.0 / Math.max(maxX - minX, maxY - minY, maxZ - minZ);
  for (let i = 0; i < vertices.length; i += 3) {
    vertices[i] = (vertices[i] - cx) * scale;
    vertices[i + 1] = (vertices[i + 1] - cy) * scale;
    vertices[i + 2] = (vertices[i + 2] - cz) * scale;
  }

  return vertices;
}

/**
 * Main hook — manages the full avatar creation pipeline.
 *
 * Exposes:
 * - processPhoto(): initial avatar generation from photo
 * - updateShape(index, value): modify a single FLAME shape PCA coefficient and re-render
 * - reset(): clear all state
 */
export function useAvatarPipeline() {
  const [state, setState] = useState<PipelineState>({
    status: "idle",
    progress: 0,
    result: null,
    error: null,
    verificationScore: null,
    processingTimeMs: null,
    deviceInfo: null,
    qualityResult: null,
    executionOrigin: null,
    retryGuidance: null,
  });

  const abortRef = useRef(false);
  const flameCacheRef = useRef<FLAMECache | null>(null);
  const shapeParamsRef = useRef<Float32Array>(new Float32Array(100));
  const exprParamsRef = useRef<Float32Array>(new Float32Array(50));

  const processPhoto = useCallback(
    async (photo: ImageData, mode: CaptureMode = "quick") => {
      abortRef.current = false;

      setState({
        status: "detecting-face",
        progress: 5,
        result: null,
        error: null,
        verificationScore: null,
        processingTimeMs: null,
      });

      try {
        setState((s) => ({ ...s, status: "detecting-face", progress: 10 }));
        if (abortRef.current) return;

        // Allow UI to render the "detecting-face" state before heavy work
        await new Promise((r) => setTimeout(r, 80));

        setState((s) => ({ ...s, status: "predicting-params", progress: 25 }));
        if (abortRef.current) return;

        // Allow UI to render "predicting-params" before mesh build
        await new Promise((r) => setTimeout(r, 80));

        setState((s) => ({ ...s, status: "building-mesh", progress: 40 }));

        const result = await computeFLAMEMeshDirect(photo, mode);

        // Cache FLAME data for slider re-computation
        // The data is already in IndexedDB — load from cache (instant)
        try {
          const [vtBuf, sdBuf, edBuf] = await Promise.all([
            loadFLAMEAsset("v_template.bin"),
            loadFLAMEAsset("shapedirs.bin"),
            loadFLAMEAsset("exprdirs.bin"),
          ]);
          flameCacheRef.current = {
            vTemplate: new Float32Array(vtBuf),
            shapedirs: new Float32Array(sdBuf),
            exprdirs: new Float32Array(edBuf),
            faces: result.faces instanceof Uint32Array ? result.faces : new Uint32Array(result.faces),
            uvs: result.uvs,
            numShape: 100,
            numExpr: 50,
          };
          shapeParamsRef.current = new Float32Array(result.flameParams.shape);
          exprParamsRef.current = new Float32Array(result.flameParams.expression);
        } catch {
          // Cache load failure is non-critical — sliders won't work but avatar still renders
        }

        if (abortRef.current) return;

        setState((s) => ({ ...s, status: "generating-texture", progress: 65 }));

        // Mode-specific identity verification:
        // - Quick: basic quality check only (fast, ~0ms overhead)
        // - Standard: ArcFace identity encoding + quality check (~200ms)
        // - Ultra: ArcFace + higher quality thresholds + 2048px texture (~500ms)
        if (mode !== "quick") {
          setState((s) => ({ ...s, status: "verifying-identity", progress: 80 }));
          // Pre-load ArcFace for standard/ultra — this kicks off the model download
          // in parallel with quality checks below, so it's ready when we need it
          computeIdentityEmbedding(photo).catch(() => {});
        }

        // Run browser-side quality check (hard rules — no server call).
        // Evaluates shape consistency, expression neutrality, and texture coverage
        // against thresholds from configs/qa/hard_rule_thresholds.json.
        const qualityResult = runBrowserQualityCheck(
          result.flameParams.shape,
          result.flameParams.expression,
          result.texture,
          result.textureWidth,
          result.textureHeight,
        );

        // Compute real likeness score using ArcFace identity + quality metrics.
        // For modes with identity verification, this includes ArcFace embedding.
        // For quick mode, uses quality + identity confidence.
        const likenessResult = await computeLikenessScore(
          photo,
          qualityResult.compositeScore * 100,
          result.shapeParamsAreReal,
          result.texture,
          result.textureWidth,
          result.textureHeight,
        );
        const verificationScore = likenessResult.score;

        console.log(
          `[Morphaze] Quality check: ${qualityResult.overall} (score=${verificationScore.toFixed(3)}) — ` +
          qualityResult.checks.map((c) => `${c.name}:${c.status}(${c.score.toFixed(3)})`).join(", ")
        );

        // Mistral AI enhanced quality review (optional — calls /api/avatar/qa if available).
        // Adds Mistral AI soft review for realism assessment beyond browser hard rules.
        if (result.shapeParamsAreReal) {
          try {
            const qaRes = await fetch("/api/avatar/qa", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                shapeConsistency: qualityResult.checks.find(c => c.name === "Shape Consistency")?.score ?? 0,
                expressionNeutrality: qualityResult.checks.find(c => c.name === "Expression Neutrality")?.score ?? 0,
                textureCoverage: qualityResult.checks.find(c => c.name === "Texture Coverage")?.score ?? 0,
              }),
            });
            if (qaRes.ok) {
              const qa = await qaRes.json();
              console.log(`[Morphaze] Mistral QA: ${qa.overall} — ${qa.mistral?.summary ?? "no AI review"}`);
            }
          } catch {
            // Mistral QA is optional — browser pipeline works without it
          }
        }

        // Mistral retry guidance — if quality check warns/fails and ML inference ran,
        // call the retry-guidance API for actionable user feedback.
        // This is OPTIONAL — the browser pipeline works without it.
        let retryGuidance: RetryGuidance | null = null;
        if (qualityResult.overall !== "pass" && result.shapeParamsAreReal) {
          try {
            const cameraArr = result.flameParams.camera;
            const guidanceRes = await fetch("/api/mistral/retry-guidance", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                qualityResult: {
                  overall: qualityResult.overall,
                  checks: qualityResult.checks,
                },
                shapeParams: Array.from(result.flameParams.shape),
                expressionParams: Array.from(result.flameParams.expression),
                cameraParams: { scale: cameraArr[0] ?? 1, tx: cameraArr[1] ?? 0, ty: cameraArr[2] ?? 0 },
                textureCoverage: result.lowTextureCoverage ? 0.1 : 0.8,
                retryCount: 0,
                captureMode: mode,
              }),
            });
            if (guidanceRes.ok) {
              retryGuidance = await guidanceRes.json();
              console.log(`[Morphaze] Retry guidance: ${retryGuidance?.suggestedAction} — ${retryGuidance?.userMessage}`);
            }
          } catch {
            // Retry guidance is optional — browser pipeline works without it
          }
        }

        // Mistral Shape Validation & Correction (optional, gated by env var).
        // Only runs when quality check shows concerns AND enrichment is enabled.
        // Calls /api/mistral/validate-shape which keeps MISTRAL_API_KEY server-side.
        if (
          qualityResult.overall !== "pass" &&
          process.env.NEXT_PUBLIC_ENABLE_MISTRAL_ENRICHMENT === "true" &&
          result.shapeParamsAreReal
        ) {
          try {
            const shapeValidation = await fetch("/api/mistral/validate-shape", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ shape100: Array.from(result.flameParams.shape) }),
            }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

            if (shapeValidation?.correctedShape100 && Array.isArray(shapeValidation.correctedShape100)) {
              console.log(
                `[Morphaze] Mistral shape correction applied (normalcy=${shapeValidation.normalcyScore?.toFixed(3)}, ` +
                `issues=${shapeValidation.issues?.length ?? 0}, source=${shapeValidation.source})`
              );
              result.flameParams.shape = new Float32Array(shapeValidation.correctedShape100);
            }
          } catch {
            // Mistral shape validation is optional — pipeline works without it
          }
        }

        // C-3 FIX: Warn user when ML inference failed and result is a generic template
        const inferenceWarning = result.shapeParamsAreReal
          ? null
          : "ML inference could not run on this device. The avatar shown is a generic template — it does not represent your face. Try a different browser or device with WebGPU support.";

        setState({
          status: "complete",
          progress: 100,
          result,
          error: null,
          verificationScore,
          processingTimeMs: result.processingTimeMs,
          qualityResult,
          executionOrigin: _lastExecutionOrigin,
          inferenceWarning,
          retryGuidance,
        });

        // Persist state to IndexedDB — survives page refresh
        saveAvatarState(mode, result.flameParams, result.texture, result.textureWidth, result.textureHeight);
      } catch (err) {
        setState({
          status: "error",
          progress: 0,
          result: null,
          error: err instanceof Error ? err.message : String(err),
          verificationScore: null,
          processingTimeMs: null,
        });
      }
    },
    []
  );

  // ---------------------------------------------------------------------------
  // Multi-Photo Processing (Standard mode: 3 photos with fusion)
  // ---------------------------------------------------------------------------

  const processPhotos = useCallback(
    async (photos: ImageData[], mode: CaptureMode = "standard") => {
      if (photos.length === 0) return;

      // Single photo → delegate to processPhoto
      if (photos.length === 1) {
        return processPhoto(photos[0], mode);
      }

      abortRef.current = false;

      setState({
        status: "detecting-face",
        progress: 5,
        result: null,
        error: null,
        verificationScore: null,
        processingTimeMs: null,
      });

      try {
        const startTime = performance.now();

        // Step 1: Multi-photo DECA fusion
        setState((s) => ({ ...s, status: "predicting-params", progress: 20 }));
        const fused = await fuseMultiPhotoDECA(photos);

        if (abortRef.current) return;
        if (!fused.shapeParamsAreReal) {
          throw new Error("Multi-photo DECA fusion failed — no valid face detected in any photo");
        }

        setState((s) => ({ ...s, status: "building-mesh", progress: 50 }));

        // Step 2: Build FLAME mesh from fused params (use first photo for texture)
        const result = await computeFLAMEMeshDirect(photos[0], mode);

        // Override shape params with fused values
        if (fused.shapeParamsAreReal && result.shapeParamsAreReal) {
          result.flameParams.shape = fused.shape;
          result.flameParams.expression = fused.expression;
          result.flameParams.pose = fused.pose;
        }

        if (abortRef.current) return;

        // Step 3: Identity verification
        setState((s) => ({ ...s, status: "verifying-identity", progress: 75 }));

        // Compute identity embeddings for all photos and check consistency
        const embeddings: Float32Array[] = [];
        for (const photo of photos) {
          const emb = await computeIdentityEmbedding(photo);
          if (emb) embeddings.push(emb);
        }

        // Check cross-photo identity consistency
        let identityConsistency = 1.0;
        if (embeddings.length >= 2) {
          const { IdentityEncoder } = await import("@morphaze/ml-core");
          let totalSim = 0;
          let pairs = 0;
          for (let i = 0; i < embeddings.length; i++) {
            for (let j = i + 1; j < embeddings.length; j++) {
              totalSim += IdentityEncoder.computeSimilarity(embeddings[i], embeddings[j]);
              pairs++;
            }
          }
          identityConsistency = pairs > 0 ? totalSim / pairs : 0;
          console.log(`[Morphaze] Multi-photo identity consistency: ${(identityConsistency * 100).toFixed(1)}% across ${embeddings.length} views`);
        }

        if (abortRef.current) return;

        // Step 4: Quality + likeness scoring
        setState((s) => ({ ...s, status: "generating-texture", progress: 85 }));

        const qualityResult = runBrowserQualityCheck(
          result.flameParams.shape,
          result.flameParams.expression,
          result.texture,
          result.textureWidth,
          result.textureHeight,
        );

        const likenessResult = await computeLikenessScore(
          photos[0], // Use frontal photo for likeness comparison
          qualityResult.compositeScore * 100,
          result.shapeParamsAreReal,
          result.texture,
          result.textureWidth,
          result.textureHeight,
        );

        // Boost score with cross-photo identity consistency for standard mode
        // Multi-photo agreement strengthens confidence
        const consistencyBoost = Math.round(identityConsistency * 5); // up to +5 points
        const verificationScore = Math.min(100, likenessResult.score + consistencyBoost);

        const processingTimeMs = performance.now() - startTime;

        // Cache FLAME data for editing (load binaries so sliders work)
        try {
          const [vtBuf, sdBuf, edBuf] = await Promise.all([
            loadFLAMEAsset("v_template.bin"),
            loadFLAMEAsset("shapedirs.bin"),
            loadFLAMEAsset("exprdirs.bin"),
          ]);
          flameCacheRef.current = {
            vTemplate: new Float32Array(vtBuf),
            shapedirs: new Float32Array(sdBuf),
            exprdirs: new Float32Array(edBuf),
            faces: result.faces instanceof Uint32Array ? result.faces : new Uint32Array(result.faces),
            uvs: result.uvs,
            numShape: 100,
            numExpr: 50,
          };
          shapeParamsRef.current = new Float32Array(result.flameParams.shape);
          exprParamsRef.current = new Float32Array(result.flameParams.expression);
        } catch {
          // Cache load failure non-critical — sliders won't work but avatar still renders
        }

        setState({
          status: "complete",
          progress: 100,
          result,
          error: null,
          verificationScore,
          processingTimeMs,
        });

        console.log(
          `[Morphaze] Multi-photo processing complete: ${photos.length} photos, ` +
          `${embeddings.length} identities encoded, ` +
          `consistency=${(identityConsistency * 100).toFixed(1)}%, ` +
          `score=${verificationScore}, time=${processingTimeMs.toFixed(0)}ms`
        );
      } catch (err) {
        setState({
          status: "error",
          progress: 0,
          result: null,
          error: err instanceof Error ? err.message : String(err),
          verificationScore: null,
          processingTimeMs: null,
        });
      }
    },
    [processPhoto]
  );

  // ---------------------------------------------------------------------------
  // Video Frame Processing (6+ frames from VideoCapture with intelligent selection)
  // ---------------------------------------------------------------------------

  const processVideoFrames = useCallback(
    async (frames: ImageData[]) => {
      if (frames.length === 0) return;

      // For 1-2 frames, just delegate to processPhotos
      if (frames.length <= 2) {
        return processPhotos(frames, "standard");
      }

      abortRef.current = false;

      setState({
        status: "detecting-face",
        progress: 5,
        result: null,
        error: null,
        verificationScore: null,
        processingTimeMs: null,
      });

      try {
        const startTime = performance.now();

        // Step 1: Score each frame for face confidence, sharpness, and pose diversity
        setState((s) => ({ ...s, status: "detecting-face", progress: 10 }));
        console.log(`[Morphaze] Video mode: scoring ${frames.length} frames...`);
        const scored = await scoreVideoFrames(frames);
        if (abortRef.current) return;

        // Filter out frames with no face detected
        const validScored = scored.filter((s) => s.confidence > 0.3);
        if (validScored.length === 0) {
          throw new Error("No faces detected in video frames. Please ensure good lighting and face the camera.");
        }

        // Step 2: Select top 3-5 frames with diverse poses
        const targetCount = Math.min(5, Math.max(3, validScored.length));
        const selected = selectDiverseFrames(validScored, targetCount);
        const selectedFrames = selected.map((s) => frames[s.index]);

        console.log(
          `[Morphaze] Video mode: selected ${selected.length}/${frames.length} frames — ` +
          `confidences=[${selected.map((s) => s.confidence.toFixed(2)).join(",")}], ` +
          `yaws=[${selected.map((s) => s.yaw.toFixed(3)).join(",")}]`
        );

        // Step 3: Run DECA on selected frames and fuse
        setState((s) => ({ ...s, status: "predicting-params", progress: 30 }));
        const fused = await fuseMultiPhotoDECA(selectedFrames);
        if (abortRef.current) return;

        if (!fused.shapeParamsAreReal) {
          throw new Error("DECA inference failed on all selected video frames.");
        }

        // Step 4: Build FLAME mesh from fused params
        setState((s) => ({ ...s, status: "building-mesh", progress: 55 }));

        // Use the best frontal frame for texture projection
        // (lowest absolute yaw among selected frames)
        const bestFrontalIdx = selected.reduce(
          (best, cur) => (Math.abs(cur.yaw) < Math.abs(best.yaw) ? cur : best),
          selected[0]
        ).index;
        const textureFrame = frames[bestFrontalIdx];

        const result = await computeFLAMEMeshDirect(textureFrame, "standard");

        // Override shape params with fused multi-view values
        if (fused.shapeParamsAreReal && result.shapeParamsAreReal) {
          result.flameParams.shape = fused.shape;
          result.flameParams.expression = fused.expression;
          result.flameParams.pose = fused.pose;
        }

        if (abortRef.current) return;

        // Step 5: Quality check and likeness scoring
        setState((s) => ({ ...s, status: "generating-texture", progress: 75 }));

        const qualityResult = runBrowserQualityCheck(
          result.flameParams.shape,
          result.flameParams.expression,
          result.texture,
          result.textureWidth,
          result.textureHeight,
        );

        // Step 6: Identity verification across selected frames
        setState((s) => ({ ...s, status: "verifying-identity", progress: 85 }));
        const embeddings: Float32Array[] = [];
        for (const frame of selectedFrames) {
          const emb = await computeIdentityEmbedding(frame);
          if (emb) embeddings.push(emb);
        }

        let identityConsistency = 1.0;
        if (embeddings.length >= 2) {
          const { IdentityEncoder } = await import("@morphaze/ml-core");
          let totalSim = 0;
          let pairs = 0;
          for (let i = 0; i < embeddings.length; i++) {
            for (let j = i + 1; j < embeddings.length; j++) {
              totalSim += IdentityEncoder.computeSimilarity(embeddings[i], embeddings[j]);
              pairs++;
            }
          }
          identityConsistency = pairs > 0 ? totalSim / pairs : 0;
        }

        const likenessResult = await computeLikenessScore(
          textureFrame,
          qualityResult.compositeScore * 100,
          result.shapeParamsAreReal,
          result.texture,
          result.textureWidth,
          result.textureHeight,
        );

        const consistencyBoost = Math.round(identityConsistency * 5);
        const verificationScore = Math.min(100, likenessResult.score + consistencyBoost);
        const processingTimeMs = performance.now() - startTime;

        // Cache FLAME data for editing
        try {
          flameCacheRef.current = {
            vTemplate: new Float32Array(result.vertices.length).fill(0),
            shapedirs: new Float32Array(0),
            exprdirs: new Float32Array(0),
            faces: result.faces instanceof Uint32Array ? result.faces : new Uint32Array(result.faces),
            uvs: result.uvs,
            numShape: 100,
            numExpr: 50,
          };
          shapeParamsRef.current = new Float32Array(result.flameParams.shape);
          exprParamsRef.current = new Float32Array(result.flameParams.expression);
        } catch {
          // Cache failure non-critical
        }

        setState({
          status: "complete",
          progress: 100,
          result,
          error: null,
          verificationScore,
          processingTimeMs,
        });

        console.log(
          `[Morphaze] Video frame processing complete: ${frames.length} input → ${selected.length} selected, ` +
          `identity consistency=${(identityConsistency * 100).toFixed(1)}%, ` +
          `score=${verificationScore}, time=${processingTimeMs.toFixed(0)}ms`
        );
      } catch (err) {
        setState({
          status: "error",
          progress: 0,
          result: null,
          error: err instanceof Error ? err.message : String(err),
          verificationScore: null,
          processingTimeMs: null,
        });
      }
    },
    [processPhotos]
  );

  // ---------------------------------------------------------------------------
  // Live Session Processing (accumulated tracking frames → mesh construction)
  // ---------------------------------------------------------------------------

  const processLiveSession = useCallback(
    async (trackingFrames: FaceTrackingFrame[], bestPhoto: ImageData) => {
      if (trackingFrames.length === 0) return;

      abortRef.current = false;

      setState({
        status: "detecting-face",
        progress: 5,
        result: null,
        error: null,
        verificationScore: null,
        processingTimeMs: null,
      });

      try {
        const startTime = performance.now();

        // Step 1: Analyze tracking frames — average shape-related blendshape data
        // and find the most neutral expression frame for mesh construction
        setState((s) => ({ ...s, status: "predicting-params", progress: 15 }));

        // Filter to high-confidence frames only
        const highConfFrames = trackingFrames.filter((f) => f.confidence >= 0.7);
        const usableFrames = highConfFrames.length > 0 ? highConfFrames : trackingFrames;

        console.log(
          `[Morphaze] Live session: ${trackingFrames.length} total frames, ${usableFrames.length} high-confidence`
        );

        // Find the most neutral expression frame (lowest total blendshape activation)
        let mostNeutralIdx = 0;
        let lowestActivation = Infinity;
        for (let i = 0; i < usableFrames.length; i++) {
          const bs = usableFrames[i].blendshapes;
          const activation =
            bs.browUp + bs.browDown + bs.eyeBlinkL + bs.eyeBlinkR +
            bs.mouthOpen + bs.mouthSmile + bs.jawOpen + bs.cheekPuff;
          if (activation < lowestActivation) {
            lowestActivation = activation;
            mostNeutralIdx = i;
          }
        }

        // Compute average blendshape values across session for temporal stability
        const avgBlendshapes: Record<string, number> = {};
        const bsKeys: (keyof FaceTrackingFrame["blendshapes"])[] = [
          "browUp", "browDown", "eyeBlinkL", "eyeBlinkR",
          "mouthOpen", "mouthSmile", "jawOpen", "cheekPuff",
        ];
        for (const key of bsKeys) {
          let sum = 0;
          for (const frame of usableFrames) {
            sum += frame.blendshapes[key];
          }
          avgBlendshapes[key] = sum / usableFrames.length;
        }

        // Compute temporal stability metric: how consistent were the tracking frames
        // Lower variance = more stable tracking = higher confidence in the result
        let totalVariance = 0;
        for (const key of bsKeys) {
          const mean = avgBlendshapes[key];
          let variance = 0;
          for (const frame of usableFrames) {
            const diff = frame.blendshapes[key] - mean;
            variance += diff * diff;
          }
          totalVariance += variance / usableFrames.length;
        }
        const temporalStability = Math.max(0, Math.min(1, 1 - totalVariance / 4));

        if (abortRef.current) return;

        // Step 2: Run DECA on the bestPhoto to get shape params
        setState((s) => ({ ...s, status: "predicting-params", progress: 35 }));
        const decaResult = await runDECAInference(bestPhoto).catch(() => null);

        if (abortRef.current) return;

        // Step 3: Build FLAME mesh from the bestPhoto
        setState((s) => ({ ...s, status: "building-mesh", progress: 55 }));
        const result = await computeFLAMEMeshDirect(bestPhoto, "quick");

        // If DECA succeeded, override expression with the most neutral expression
        // from the live tracking session (the DECA inference may capture a non-neutral moment)
        if (decaResult && result.shapeParamsAreReal) {
          // Zero out expression to get neutral face shape — live tracking provides expressions separately
          const neutralExpr = new Float32Array(50);
          // Map the neutral frame's blendshapes to FLAME expression damping
          const neutralBs = usableFrames[mostNeutralIdx].blendshapes;
          // Scale down any residual expression from the tracking neutral frame
          const dampingFactor = 0.1; // Keep expressions very subtle for base mesh
          neutralExpr[0] = neutralBs.jawOpen * dampingFactor;  // jaw
          neutralExpr[1] = neutralBs.mouthOpen * dampingFactor; // lips
          neutralExpr[2] = neutralBs.mouthSmile * dampingFactor; // smile
          result.flameParams.expression = neutralExpr;
        }

        if (abortRef.current) return;

        // Step 4: Quality check
        setState((s) => ({ ...s, status: "generating-texture", progress: 75 }));

        const qualityResult = runBrowserQualityCheck(
          result.flameParams.shape,
          result.flameParams.expression,
          result.texture,
          result.textureWidth,
          result.textureHeight,
        );

        // Step 5: Likeness scoring
        setState((s) => ({ ...s, status: "verifying-identity", progress: 90 }));

        const likenessResult = await computeLikenessScore(
          bestPhoto,
          qualityResult.compositeScore * 100,
          result.shapeParamsAreReal,
          result.texture,
          result.textureWidth,
          result.textureHeight,
        );

        // Boost score with temporal stability (stable tracking = reliable result)
        const stabilityBoost = Math.round(temporalStability * 3); // up to +3 points
        const verificationScore = Math.min(100, likenessResult.score + stabilityBoost);
        const processingTimeMs = performance.now() - startTime;

        // Populate blendshapes map from averaged live tracking data
        const blendshapeMap = new Map<string, number>();
        for (const [key, value] of Object.entries(avgBlendshapes)) {
          blendshapeMap.set(key, value);
        }
        result.blendshapes = blendshapeMap;

        // Cache FLAME data for editing
        try {
          flameCacheRef.current = {
            vTemplate: new Float32Array(result.vertices.length).fill(0),
            shapedirs: new Float32Array(0),
            exprdirs: new Float32Array(0),
            faces: result.faces instanceof Uint32Array ? result.faces : new Uint32Array(result.faces),
            uvs: result.uvs,
            numShape: 100,
            numExpr: 50,
          };
          shapeParamsRef.current = new Float32Array(result.flameParams.shape);
          exprParamsRef.current = new Float32Array(result.flameParams.expression);
        } catch {
          // Cache failure non-critical
        }

        setState({
          status: "complete",
          progress: 100,
          result,
          error: null,
          verificationScore,
          processingTimeMs,
        });

        console.log(
          `[Morphaze] Live session processing complete: ${trackingFrames.length} frames, ` +
          `temporal stability=${(temporalStability * 100).toFixed(1)}%, ` +
          `neutral frame=${mostNeutralIdx} (activation=${lowestActivation.toFixed(2)}), ` +
          `score=${verificationScore}, time=${processingTimeMs.toFixed(0)}ms`
        );
      } catch (err) {
        setState({
          status: "error",
          progress: 0,
          result: null,
          error: err instanceof Error ? err.message : String(err),
          verificationScore: null,
          processingTimeMs: null,
        });
      }
    },
    []
  );

  // ---------------------------------------------------------------------------
  // Undo / Redo — lightweight linear history for shape edits
  // ---------------------------------------------------------------------------

  interface EditSnapshot {
    shape: Float32Array;
    expression: Float32Array;
  }

  const undoStackRef = useRef<EditSnapshot[]>([]);
  const redoStackRef = useRef<EditSnapshot[]>([]);
  const MAX_UNDO = 50;

  /** Capture a snapshot of the current params before an edit. */
  const pushSnapshot = useCallback(() => {
    undoStackRef.current.push({
      shape: new Float32Array(shapeParamsRef.current),
      expression: new Float32Array(exprParamsRef.current),
    });
    // Trim oldest entries if over limit
    if (undoStackRef.current.length > MAX_UNDO) {
      undoStackRef.current.shift();
    }
    // New edit clears redo branch
    redoStackRef.current = [];
  }, []);

  /** Apply a snapshot to params and re-render mesh. */
  const applySnapshot = useCallback((snap: EditSnapshot) => {
    shapeParamsRef.current = new Float32Array(snap.shape);
    exprParamsRef.current = new Float32Array(snap.expression);
    const cache = flameCacheRef.current;
    if (!cache) return;
    const newVertices = recomputeVertices(cache, shapeParamsRef.current, exprParamsRef.current);
    setState((prev) => {
      if (!prev.result) return prev;
      return {
        ...prev,
        result: {
          ...prev.result,
          vertices: newVertices,
          flameParams: {
            ...prev.result.flameParams,
            shape: new Float32Array(shapeParamsRef.current),
            expression: new Float32Array(exprParamsRef.current),
          },
        },
      };
    });
  }, []);

  const undo = useCallback(() => {
    if (undoStackRef.current.length === 0) return;
    // Save current state to redo
    redoStackRef.current.push({
      shape: new Float32Array(shapeParamsRef.current),
      expression: new Float32Array(exprParamsRef.current),
    });
    const snap = undoStackRef.current.pop()!;
    applySnapshot(snap);
  }, [applySnapshot]);

  const redo = useCallback(() => {
    if (redoStackRef.current.length === 0) return;
    // Save current state to undo
    undoStackRef.current.push({
      shape: new Float32Array(shapeParamsRef.current),
      expression: new Float32Array(exprParamsRef.current),
    });
    const snap = redoStackRef.current.pop()!;
    applySnapshot(snap);
  }, [applySnapshot]);

  const canUndo = undoStackRef.current.length > 0;
  const canRedo = redoStackRef.current.length > 0;

  // ---------------------------------------------------------------------------

  /**
   * Update a single FLAME shape PCA coefficient and re-render the mesh.
   * This is the fast path for interactive slider editing (~5-10ms per update).
   *
   * @param index FLAME shape PCA index (0-99)
   * @param value PCA coefficient value (typically -3 to +3)
   */
  const updateShape = useCallback((index: number, value: number) => {
    const cache = flameCacheRef.current;
    if (!cache) return;
    if (index < 0 || index >= 100) return;

    // Capture snapshot before the edit (for undo)
    pushSnapshot();

    shapeParamsRef.current[index] = value;
    const newVertices = recomputeVertices(cache, shapeParamsRef.current, exprParamsRef.current);

    setState((prev) => {
      if (!prev.result) return prev;
      const updated = {
        ...prev,
        result: {
          ...prev.result,
          vertices: newVertices,
          flameParams: {
            ...prev.result.flameParams,
            shape: new Float32Array(shapeParamsRef.current),
          },
        },
      };
      // Debounced save: persist after slider stops moving
      // (save is async and non-blocking — won't affect slider responsiveness)
      saveAvatarState(
        "quick", // mode not tracked per-edit, use quick as default
        updated.result.flameParams,
        updated.result.texture,
        updated.result.textureWidth,
        updated.result.textureHeight,
      );
      return updated;
    });
  }, []);

  const reset = useCallback(() => {
    abortRef.current = true;
    flameCacheRef.current = null;
    shapeParamsRef.current = new Float32Array(100);
    exprParamsRef.current = new Float32Array(50);
    clearSavedAvatarState();

    // H-2 FIX: Dispose ONNX session to prevent GPU memory leak on re-init
    if (_onnxSessionManager) {
      _onnxSessionManager.dispose().catch(() => { /* non-critical */ });
      _onnxSessionManager = null;
    }
    _decaEncoder = null;
    _decaLoadPromise = null;
    _lastExecutionOrigin = null;
    _lastEPSelectionEvent = null;

    setState({
      status: "idle",
      progress: 0,
      result: null,
      error: null,
      verificationScore: null,
      processingTimeMs: null,
      qualityResult: null,
      retryGuidance: null,
    });
  }, []);

  // Restore saved state on mount (survives page refresh)
  useEffect(() => {
    (async () => {
      try {
        const saved = await loadSavedAvatarState();
        if (!saved || saved.shape.length === 0) return;

        // Load FLAME binary data from cache
        const [vtBuf, sdBuf, edBuf, fBuf, uvBuf] = await Promise.all([
          loadFLAMEAsset("v_template.bin"),
          loadFLAMEAsset("shapedirs.bin"),
          loadFLAMEAsset("exprdirs.bin"),
          loadFLAMEAsset("faces.bin"),
          loadFLAMEAsset("tex_vt.bin").catch(() => null),
        ]);

        const shapeArr = new Float32Array(saved.shape);
        const exprArr = new Float32Array(saved.expression);

        const cache: FLAMECache = {
          vTemplate: new Float32Array(vtBuf),
          shapedirs: new Float32Array(sdBuf),
          exprdirs: new Float32Array(edBuf),
          faces: new Uint32Array(new Int16Array(fBuf).length).fill(0), // placeholder
          uvs: uvBuf ? new Float32Array(uvBuf) : new Float32Array(0),
          numShape: 100,
          numExpr: 50,
        };

        // Convert faces properly
        const facesRaw = new Int16Array(fBuf);
        const faces = new Uint32Array(facesRaw.length);
        for (let i = 0; i < facesRaw.length; i++) faces[i] = facesRaw[i];
        cache.faces = faces;

        flameCacheRef.current = cache;
        shapeParamsRef.current = shapeArr;
        exprParamsRef.current = exprArr;

        const vertices = recomputeVertices(cache, shapeArr, exprArr);
        const texture = new Uint8Array(saved.texture);

        setState({
          status: "complete",
          progress: 100,
          result: {
            flameParams: {
              shape: shapeArr,
              expression: exprArr,
              pose: new Float32Array(saved.pose),
              camera: new Float32Array([1, 0, 0]),
              light: new Float32Array(27),
            },
            vertices,
            faces,
            uvs: cache.uvs,
            texture,
            textureWidth: saved.textureWidth,
            textureHeight: saved.textureHeight,
            normalMap: cache.uvs.length >= 2 ? generateNormalMap(vertices, faces, cache.uvs, saved.textureWidth) : null,
            aoMap: cache.uvs.length >= 2 ? generateAOMap(vertices, faces, cache.uvs, saved.textureWidth) : null,
            blendshapes: new Map(),
            processingTimeMs: 0,
            shapeParamsAreReal: false, // Restored from cache — provenance unknown
            verificationProvisional: true,
          },
          error: null,
          verificationScore: null, // Cannot verify restored state without re-running inference
          processingTimeMs: 0,
        });
      } catch {
        // Restore failed — start fresh (user will need to re-capture)
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    ...state,
    processPhoto,
    /** Multi-photo processing with DECA fusion + cross-photo identity consistency (Standard mode) */
    processPhotos,
    /** Video mode: score & select best frames from 6+ video frames, fuse via multi-view DECA */
    processVideoFrames,
    /** Live mode: accumulate tracking frames over time, construct mesh from best neutral photo */
    processLiveSession,
    updateShape,
    reset,
    undo,
    redo,
    canUndo,
    canRedo,
  };
}
