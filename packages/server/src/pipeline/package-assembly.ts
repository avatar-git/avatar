/**
 * MetaHuman Package Assembly
 *
 * Takes the fused identity + detail + texture and produces the
 * final handoff package for Unreal MetaHuman conform.
 *
 * This is the CRITICAL ARTIFACT of the entire system:
 * A high-fidelity, clean, identity-faithful face package
 * optimized for MetaHuman Identity / Mesh to MetaHuman conform.
 *
 * Package structure per METAHUMAN_HANDOFF_SPEC:
 * ```
 * {orgId}/{projectId}/{userId}/packages/{jobId}/
 * ├── mesh/face_vertices.bin, face_normals.bin, face_uvs.bin, face.obj
 * ├── textures/albedo_1024.png, normal_1024.png, displacement_256.exr
 * ├── params/mica_shape_300.json, flame_params_236.json, ...
 * ├── landmarks/flame_68.json, mediapipe_468.json, correspondences.json
 * ├── quality/confidence.json, view_coverage.json, reconstruction_report.json
 * ├── identity.json
 * └── metadata.json
 * ```
 */

import type { IdentityResult, MetaHumanPackage } from '../types.js';
import {
  uploadBuffer,
  uploadJson,
  uploadTypedArray,
  buildPackageKey,
  getDownloadUrl,
  type TenantScope,
} from '../lib/r2.js';

export interface PackageInput {
  jobId: string;
  scope: TenantScope;
  identity: IdentityResult;
  /** FLAME mesh vertices (5023 x 3, deformed by fused params) */
  meshVertices: Float32Array;
  /** FLAME face indices (9976 x 3) */
  meshFaces: Uint16Array;
  /** FLAME vertex normals (5023 x 3) */
  meshNormals?: Float32Array;
  /** UV texture coordinates (5023 x 2) */
  meshUVs: Float32Array;
  /** Projected albedo texture (1024 x 1024 x 4 RGBA as PNG buffer) */
  albedoTexturePng: Buffer;
  /** Normal map (1024 x 1024 as PNG buffer) */
  normalMapPng?: Buffer;
  /** Displacement map from detail decoder (256 x 256 as EXR buffer) */
  displacementExr?: Buffer;
  /** Pipeline timing */
  timing: {
    preprocessingMs: number;
    identityFusionMs: number;
    detailEnhancementMs: number;
    textureProjectionMs: number;
    packageAssemblyMs: number;
    totalMs: number;
  };
  /** View coverage from capture session */
  viewCoverage: {
    frontal: boolean;
    left45: boolean;
    right45: boolean;
    left90: boolean;
    right90: boolean;
    totalViews: number;
  };
  /** FLAME 68 landmarks from reconstruction */
  landmarks68?: number[][];
  /** MediaPipe 468 landmarks */
  landmarks468?: number[][];
  /** Landmark-to-vertex correspondences */
  correspondences?: Record<string, unknown>;
}

interface UploadResult {
  key: string;
  size: number;
}

/**
 * Assemble and upload the MetaHuman handoff package to R2.
 */
export async function assemblePackage(input: PackageInput): Promise<MetaHumanPackage> {
  const { jobId, scope, identity, timing, viewCoverage } = input;
  const k = (filename: string) => buildPackageKey(scope, jobId, filename);

  const uploads: UploadResult[] = [];

  // --- Mesh ---
  uploads.push(await uploadTypedArray(k('mesh/face_vertices.bin'), input.meshVertices));
  uploads.push(await uploadTypedArray(k('mesh/face_uvs.bin'), input.meshUVs));
  uploads.push(await uploadTypedArray(k('mesh/face_indices.bin'), input.meshFaces));
  if (input.meshNormals) {
    uploads.push(await uploadTypedArray(k('mesh/face_normals.bin'), input.meshNormals));
  }
  // Generate OBJ text
  const objText = generateObj(input.meshVertices, input.meshFaces, input.meshUVs);
  uploads.push(await uploadBuffer(k('mesh/face.obj'), Buffer.from(objText), { contentType: 'text/plain' }));

  // --- Textures ---
  uploads.push(await uploadBuffer(k('textures/albedo_1024.png'), input.albedoTexturePng, { contentType: 'image/png' }));
  if (input.normalMapPng) {
    uploads.push(await uploadBuffer(k('textures/normal_1024.png'), input.normalMapPng, { contentType: 'image/png' }));
  }
  if (input.displacementExr) {
    uploads.push(await uploadBuffer(k('textures/displacement_256.exr'), input.displacementExr, { contentType: 'image/x-exr' }));
  }

  // --- Params ---
  uploads.push(await uploadJson(k('params/mica_shape_300.json'), Array.from(identity.shapeParams300)));
  uploads.push(await uploadJson(k('params/flame_params_236.json'), Array.from(identity.flameParams236)));
  uploads.push(await uploadJson(k('params/arcface_embedding_512.json'), Array.from(identity.identityEmbedding512)));
  // Extract expression (dims 100-149 of flameParams236) and pose (dims 150-155)
  uploads.push(await uploadJson(k('params/expression_50.json'), Array.from(identity.flameParams236.slice(100, 150))));
  uploads.push(await uploadJson(k('params/pose_6.json'), Array.from(identity.flameParams236.slice(150, 156))));

  // --- Landmarks ---
  if (input.landmarks68) {
    uploads.push(await uploadJson(k('landmarks/flame_68.json'), {
      format: 'flame_68',
      count: 68,
      landmarks: input.landmarks68,
    }));
  }
  if (input.landmarks468) {
    uploads.push(await uploadJson(k('landmarks/mediapipe_468.json'), {
      format: 'mediapipe_468',
      count: 468,
      landmarks: input.landmarks468,
    }));
  }
  if (input.correspondences) {
    uploads.push(await uploadJson(k('landmarks/correspondences.json'), input.correspondences));
  }

  // --- Quality ---
  uploads.push(await uploadJson(k('quality/confidence.json'), identity.confidence));
  uploads.push(await uploadJson(k('quality/view_coverage.json'), viewCoverage));
  uploads.push(await uploadJson(k('quality/reconstruction_report.json'), {
    timing,
    viewCoverage,
    confidence: identity.confidence,
    shapeParams: identity.shapeParams300.length,
    flameParams: identity.flameParams236.length,
  }));

  // --- Identity + Metadata ---
  const identityDoc = {
    sessionId: jobId,
    userId: scope.userId,
    orgId: scope.orgId,
    captureTimestamp: new Date().toISOString(),
    inputImageCount: viewCoverage.totalViews,
    identity: {
      micaShape300: Array.from(identity.shapeParams300),
      flameParams236: Array.from(identity.flameParams236),
      arcfaceEmbedding512: Array.from(identity.identityEmbedding512),
      confidence: identity.confidence,
    },
    viewCoverage,
  };
  uploads.push(await uploadJson(k('identity.json'), identityDoc));

  const metadataDoc = {
    pipelineVersion: '1.0.0',
    packageSchemaVersion: '1.0.0',
    generatedAt: new Date().toISOString(),
    models: {
      mica: { version: '1.0', checkpoint: 'mica_archive' },
      deca_coarse: { version: 'res50', checkpoint: 'flame_res50_coarse.pth' },
      deca_detail: { version: '1.0', checkpoint: 'deca_model.tar' },
    },
    timing,
    flameVersion: 'FLAME2023Open',
    textureResolution: 1024,
    displacementResolution: input.displacementExr ? 256 : 0,
    totalUploadedFiles: uploads.length,
    totalUploadedBytes: uploads.reduce((s, u) => s + u.size, 0),
  };
  uploads.push(await uploadJson(k('metadata.json'), metadataDoc));

  // --- Build package manifest with signed download URLs ---
  const packageUrl = `packages/${jobId}/`;

  return {
    id: `pkg_${jobId}`,
    jobId,
    userId: scope.userId ?? 'unknown',
    status: 'READY',
    contents: {
      meshObj: await getDownloadUrl(k('mesh/face.obj')),
      albedoPng: await getDownloadUrl(k('textures/albedo_1024.png')),
      normalPng: input.normalMapPng ? await getDownloadUrl(k('textures/normal_1024.png')) : '',
      displacementExr: input.displacementExr ? await getDownloadUrl(k('textures/displacement_256.exr')) : undefined,
      identityJson: await getDownloadUrl(k('identity.json')),
      metadataJson: await getDownloadUrl(k('metadata.json')),
    },
    createdAt: new Date().toISOString(),
  };
}

/**
 * Generate a simple OBJ file from FLAME mesh data.
 */
function generateObj(
  vertices: Float32Array,
  faces: Uint16Array,
  uvs: Float32Array,
): string {
  const lines: string[] = ['# FLAME mesh - Avatar Platform', `# Vertices: ${vertices.length / 3}`, ''];

  // Vertices
  for (let i = 0; i < vertices.length; i += 3) {
    lines.push(`v ${vertices[i].toFixed(6)} ${vertices[i + 1].toFixed(6)} ${vertices[i + 2].toFixed(6)}`);
  }

  // Texture coordinates
  for (let i = 0; i < uvs.length; i += 2) {
    lines.push(`vt ${uvs[i].toFixed(6)} ${uvs[i + 1].toFixed(6)}`);
  }

  // Faces (OBJ is 1-indexed)
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i] + 1;
    const b = faces[i + 1] + 1;
    const c = faces[i + 2] + 1;
    lines.push(`f ${a}/${a} ${b}/${b} ${c}/${c}`);
  }

  return lines.join('\n');
}
