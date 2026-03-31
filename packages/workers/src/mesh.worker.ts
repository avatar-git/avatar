/**
 * Mesh Generation Worker
 *
 * Runs in a dedicated Web Worker thread:
 * - FLAME mesh construction (pure matrix math)
 * - Head-body stitching (vertex blending)
 * - ARKit 52 blendshape generation
 * - Viseme derivation
 *
 * All operations are pure TypeScript math — no GPU needed.
 */

import { FLAMEModel, FLAMELoader, mapToARKit52, getProvisionalARKitMapping } from "@morphaze/flame";

// Worker state
let flameModel: FLAMEModel | null = null;
let initialized = false;

// ARKit mapping matrix — uses built-in provisional mapping by default.
// Can be overridden by loading a learned matrix from R2.
let arkitMappingMatrix: Float32Array | null = null;

self.onmessage = async (event: MessageEvent) => {
  const { type, ...data } = event.data;

  try {
    switch (type) {
      case "init":
        await handleInit(data.config);
        break;
      case "build-mesh":
        await handleBuildMesh(data.params);
        break;
      default:
        self.postMessage({ success: false, error: `Unknown message type: ${type}` });
    }
  } catch (error) {
    self.postMessage({
      success: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};

async function handleInit(config: { flameBaseUrl: string }) {
  // Load FLAME model data from R2
  const loader = new FLAMELoader({
    baseUrl: config.flameBaseUrl,
  });
  const modelData = await loader.load();
  flameModel = new FLAMEModel(modelData);

  // Use built-in provisional ARKit mapping (non-zero, directionally correct).
  // Override with a learned matrix from R2 when available.
  arkitMappingMatrix = getProvisionalARKitMapping();

  initialized = true;
  self.postMessage({ success: true, type: "init-complete" });
}

async function handleBuildMesh(params: {
  shape: ArrayBuffer;
  expression: ArrayBuffer;
  pose: ArrayBuffer;
}) {
  if (!flameModel) {
    throw new Error("FLAME model not loaded");
  }

  const shape = new Float32Array(params.shape);
  const expression = new Float32Array(params.expression);
  const pose = new Float32Array(params.pose);

  // Construct FLAME mesh
  const mesh = flameModel.forward({ shape, expression, pose });

  // Generate ARKit 52 blendshape weights
  const blendshapes: Record<string, number> = {};
  if (arkitMappingMatrix) {
    const arkitMap = mapToARKit52(expression, arkitMappingMatrix);
    for (const [name, weight] of arkitMap) {
      blendshapes[name] = weight;
    }
  }

  // Transfer buffers back to main thread (zero-copy)
  self.postMessage({
    success: true,
    type: "mesh-built",
    vertices: mesh.vertices.buffer,
    faces: mesh.faces.buffer,
    uvs: mesh.uvs.buffer,
    joints: mesh.joints.buffer,
    blendshapes,
  }, {
    transfer: [
      mesh.vertices.buffer,
      mesh.faces.buffer,
      mesh.uvs.buffer,
      mesh.joints.buffer,
    ],
  });
}
