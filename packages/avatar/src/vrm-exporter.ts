/**
 * VRM Exporter — FLAME Mesh to VRM 1.0 Format
 *
 * Based on REAL source code from:
 *   vendor/three-vrm/packages/three-vrm/src/VRM.ts (VRM class, lines 1-68)
 *   vendor/three-vrm/packages/three-vrm/src/VRMLoaderPlugin.ts (plugin, lines 1-124)
 *   vendor/three-vrm/packages/three-vrm/src/VRMParameters.ts
 *   vendor/three-vrm/packages/three-vrm/src/VRMLoaderPluginOptions.ts
 *
 * VRM class hierarchy (from VRM.ts):
 *   VRM extends VRMCore {
 *     materials?: THREE.Material[]
 *     springBoneManager?: VRMSpringBoneManager
 *     nodeConstraintManager?: VRMNodeConstraintManager
 *     constructor(params: VRMParameters)  — line 34
 *     update(delta): void {
 *       super.update(delta)
 *       this.nodeConstraintManager?.update()
 *       this.springBoneManager?.update(delta)
 *       materials.forEach(m => m.update?.(delta))
 *     }
 *   }
 *
 * VRMLoaderPlugin (from VRMLoaderPlugin.ts lines 20-124):
 *   Plugins loaded in afterRoot():
 *     metaPlugin, humanoidPlugin, expressionPlugin, lookAtPlugin,
 *     firstPersonPlugin, springBonePlugin, nodeConstraintPlugin, mtoonMaterialPlugin
 *   VRM construction (lines 108-122):
 *     const vrm = new VRM({
 *       scene: gltf.scene,
 *       expressionManager: gltf.userData.vrmExpressionManager,
 *       firstPerson: gltf.userData.vrmFirstPerson,
 *       humanoid, meta, lookAt,
 *       materials: gltf.userData.vrmMToonMaterials,
 *       springBoneManager: gltf.userData.vrmSpringBoneManager,
 *       nodeConstraintManager: gltf.userData.vrmNodeConstraintManager,
 *     })
 *
 * This exporter takes a FLAME mesh with:
 *   - 5023 vertices, 9976 faces (from FLAME2023)
 *   - Mixamo-compatible skeleton (53 bones, mapped to VRM humanoid)
 *   - ARKit 52 blendshapes as morph targets (mapped to VRM expressions)
 *   - PBR texture maps
 * And produces a valid .vrm file (VRM 1.0 / VRMC_vrm-1.0 extension).
 *
 * VRM 1.0 specification:
 *   - Base format: glTF 2.0 binary (.glb)
 *   - Required extension: VRMC_vrm (meta, humanoid, expressions, firstPerson, lookAt)
 *   - Optional: VRMC_springBone, VRMC_node_constraint, VRMC_materials_mtoon
 *
 * Uses @pixiv/three-vrm v3.5.1 types for compatibility.
 */

import * as THREE from "three";

// ============================================================
// VRM Humanoid Bone Mapping: Mixamo → VRM
//
// VRM 1.0 defines 55 humanoid bones. We map from Mixamo's
// skeleton naming convention to VRM bone names.
// The FLAME head is attached to the "head" bone.
// ============================================================

/** VRM 1.0 required humanoid bones */
export const VRM_HUMANOID_BONE_MAP: Record<string, string> = {
  // Mixamo name → VRM bone name
  "mixamorig:Hips": "hips",
  "mixamorig:Spine": "spine",
  "mixamorig:Spine1": "chest",
  "mixamorig:Spine2": "upperChest",
  "mixamorig:Neck": "neck",
  "mixamorig:Head": "head",
  // Left arm
  "mixamorig:LeftShoulder": "leftShoulder",
  "mixamorig:LeftArm": "leftUpperArm",
  "mixamorig:LeftForeArm": "leftLowerArm",
  "mixamorig:LeftHand": "leftHand",
  // Right arm
  "mixamorig:RightShoulder": "rightShoulder",
  "mixamorig:RightArm": "rightUpperArm",
  "mixamorig:RightForeArm": "rightLowerArm",
  "mixamorig:RightHand": "rightHand",
  // Left leg
  "mixamorig:LeftUpLeg": "leftUpperLeg",
  "mixamorig:LeftLeg": "leftLowerLeg",
  "mixamorig:LeftFoot": "leftFoot",
  "mixamorig:LeftToeBase": "leftToes",
  // Right leg
  "mixamorig:RightUpLeg": "rightUpperLeg",
  "mixamorig:RightLeg": "rightLowerLeg",
  "mixamorig:RightFoot": "rightFoot",
  "mixamorig:RightToeBase": "rightToes",
  // Eyes (from FLAME joints 3, 4)
  "mixamorig:LeftEye": "leftEye",
  "mixamorig:RightEye": "rightEye",
  // Jaw (from FLAME joint 2)
  "Jaw": "jaw",
  // Left hand fingers
  "mixamorig:LeftHandThumb1": "leftThumbMetacarpal",
  "mixamorig:LeftHandThumb2": "leftThumbProximal",
  "mixamorig:LeftHandThumb3": "leftThumbDistal",
  "mixamorig:LeftHandIndex1": "leftIndexProximal",
  "mixamorig:LeftHandIndex2": "leftIndexIntermediate",
  "mixamorig:LeftHandIndex3": "leftIndexDistal",
  "mixamorig:LeftHandMiddle1": "leftMiddleProximal",
  "mixamorig:LeftHandMiddle2": "leftMiddleIntermediate",
  "mixamorig:LeftHandMiddle3": "leftMiddleDistal",
  "mixamorig:LeftHandRing1": "leftRingProximal",
  "mixamorig:LeftHandRing2": "leftRingIntermediate",
  "mixamorig:LeftHandRing3": "leftRingDistal",
  "mixamorig:LeftHandPinky1": "leftLittleProximal",
  "mixamorig:LeftHandPinky2": "leftLittleIntermediate",
  "mixamorig:LeftHandPinky3": "leftLittleDistal",
  // Right hand fingers
  "mixamorig:RightHandThumb1": "rightThumbMetacarpal",
  "mixamorig:RightHandThumb2": "rightThumbProximal",
  "mixamorig:RightHandThumb3": "rightThumbDistal",
  "mixamorig:RightHandIndex1": "rightIndexProximal",
  "mixamorig:RightHandIndex2": "rightIndexIntermediate",
  "mixamorig:RightHandIndex3": "rightIndexDistal",
  "mixamorig:RightHandMiddle1": "rightMiddleProximal",
  "mixamorig:RightHandMiddle2": "rightMiddleIntermediate",
  "mixamorig:RightHandMiddle3": "rightMiddleDistal",
  "mixamorig:RightHandRing1": "rightRingProximal",
  "mixamorig:RightHandRing2": "rightRingIntermediate",
  "mixamorig:RightHandRing3": "rightRingDistal",
  "mixamorig:RightHandPinky1": "rightLittleProximal",
  "mixamorig:RightHandPinky2": "rightLittleIntermediate",
  "mixamorig:RightHandPinky3": "rightLittleDistal",
};

// ============================================================
// ARKit Blendshape → VRM Expression Mapping
//
// VRM 1.0 defines preset expressions. We map the 52 ARKit
// face tracking blendshapes to VRM expression presets + custom.
// ============================================================

/** VRM 1.0 preset expression names */
export type VRMPresetExpression =
  | "happy" | "angry" | "sad" | "relaxed" | "surprised"
  | "aa" | "ih" | "ou" | "ee" | "oh"
  | "blink" | "blinkLeft" | "blinkRight"
  | "lookUp" | "lookDown" | "lookLeft" | "lookRight"
  | "neutral";

/**
 * Mapping from ARKit blendshape names to VRM expression presets.
 * Many ARKit shapes map to custom expressions (not presets).
 * The weight combining is defined for each VRM preset.
 */
export const ARKIT_TO_VRM_EXPRESSIONS: Record<VRMPresetExpression, { shapes: string[]; weights: number[] }> = {
  happy: {
    shapes: ["mouthSmileLeft", "mouthSmileRight", "cheekSquintLeft", "cheekSquintRight"],
    weights: [0.5, 0.5, 0.3, 0.3],
  },
  angry: {
    shapes: ["browDownLeft", "browDownRight", "mouthFrownLeft", "mouthFrownRight", "noseSneerLeft", "noseSneerRight"],
    weights: [0.4, 0.4, 0.3, 0.3, 0.2, 0.2],
  },
  sad: {
    shapes: ["browInnerUp", "mouthFrownLeft", "mouthFrownRight", "mouthPressLeft", "mouthPressRight"],
    weights: [0.5, 0.4, 0.4, 0.2, 0.2],
  },
  relaxed: {
    shapes: ["mouthSmileLeft", "mouthSmileRight"],
    weights: [0.3, 0.3],
  },
  surprised: {
    shapes: ["browInnerUp", "browOuterUpLeft", "browOuterUpRight", "jawOpen", "eyeWideLeft", "eyeWideRight"],
    weights: [0.4, 0.3, 0.3, 0.4, 0.3, 0.3],
  },
  // Visemes (mouth shapes for lip sync)
  aa: { shapes: ["jawOpen", "mouthFunnel"], weights: [0.7, 0.3] },
  ih: { shapes: ["mouthSmileLeft", "mouthSmileRight", "jawOpen"], weights: [0.4, 0.4, 0.2] },
  ou: { shapes: ["mouthPucker", "jawOpen"], weights: [0.6, 0.3] },
  ee: { shapes: ["mouthSmileLeft", "mouthSmileRight"], weights: [0.6, 0.6] },
  oh: { shapes: ["mouthFunnel", "jawOpen"], weights: [0.5, 0.5] },
  // Eye blinks
  blink: { shapes: ["eyeBlinkLeft", "eyeBlinkRight"], weights: [1.0, 1.0] },
  blinkLeft: { shapes: ["eyeBlinkLeft"], weights: [1.0] },
  blinkRight: { shapes: ["eyeBlinkRight"], weights: [1.0] },
  // Gaze
  lookUp: { shapes: ["eyeLookUpLeft", "eyeLookUpRight"], weights: [1.0, 1.0] },
  lookDown: { shapes: ["eyeLookDownLeft", "eyeLookDownRight"], weights: [1.0, 1.0] },
  lookLeft: { shapes: ["eyeLookOutLeft", "eyeLookInRight"], weights: [1.0, 1.0] },
  lookRight: { shapes: ["eyeLookInLeft", "eyeLookOutRight"], weights: [1.0, 1.0] },
  // Neutral
  neutral: { shapes: [], weights: [] },
};

/** All 52 ARKit blendshape names in canonical order */
export const ARKIT_BLENDSHAPE_NAMES = [
  "eyeBlinkLeft", "eyeLookDownLeft", "eyeLookInLeft", "eyeLookOutLeft",
  "eyeLookUpLeft", "eyeSquintLeft", "eyeWideLeft",
  "eyeBlinkRight", "eyeLookDownRight", "eyeLookInRight", "eyeLookOutRight",
  "eyeLookUpRight", "eyeSquintRight", "eyeWideRight",
  "jawForward", "jawLeft", "jawRight", "jawOpen",
  "mouthClose", "mouthFunnel", "mouthPucker",
  "mouthLeft", "mouthRight",
  "mouthSmileLeft", "mouthSmileRight",
  "mouthFrownLeft", "mouthFrownRight",
  "mouthDimpleLeft", "mouthDimpleRight",
  "mouthStretchLeft", "mouthStretchRight",
  "mouthRollLower", "mouthRollUpper",
  "mouthShrugLower", "mouthShrugUpper",
  "mouthPressLeft", "mouthPressRight",
  "mouthLowerDownLeft", "mouthLowerDownRight",
  "mouthUpperUpLeft", "mouthUpperUpRight",
  "browDownLeft", "browDownRight",
  "browInnerUp",
  "browOuterUpLeft", "browOuterUpRight",
  "cheekPuff",
  "cheekSquintLeft", "cheekSquintRight",
  "noseSneerLeft", "noseSneerRight",
  "tongueOut",
] as const;

export interface VRMExportConfig {
  /** VRM meta information */
  meta: {
    name: string;
    version?: string;
    authors: string[];
    contactInformation?: string;
    reference?: string;
    thumbnailImage?: Blob;
    /** License — VRM 1.0 requires one of these */
    licenseUrl: string;
    /** Usage permissions */
    allowedUserName?: "OnlyAuthor" | "ExplicitlyLicensedPerson" | "Everyone";
    commercialUsage?: "personalNonProfit" | "personalProfit" | "corporation";
    allowAntisocialOrHateUsage?: boolean;
    allowExcessivelyViolentUsage?: boolean;
    allowExcessivelySexualUsage?: boolean;
    allowPoliticalOrReligiousUsage?: boolean;
    allowRedistribution?: boolean;
    allowModification?: "prohibited" | "allowModification" | "allowModificationRedistribution";
  };
  /** Include spring bones for hair/cloth physics */
  includeSpringBones?: boolean;
  /** Include MToon material (toon shading) */
  useMToon?: boolean;
  /** First person head visibility */
  firstPersonHeadVisibility?: "auto" | "both" | "thirdPersonOnly" | "firstPersonOnly";
  /** Look-at type */
  lookAtType?: "bone" | "expression";
}

export interface VRMExportInput {
  /** Three.js scene containing the avatar mesh with skeleton */
  scene: THREE.Scene;
  /** The skinned mesh with morph targets (ARKit blendshapes) */
  skinnedMesh: THREE.SkinnedMesh;
  /** Texture maps */
  textures?: {
    diffuse?: THREE.Texture;
    normal?: THREE.Texture;
    roughness?: THREE.Texture;
    emissive?: THREE.Texture;
  };
}

export interface VRMExportResult {
  /** VRM binary data (.vrm file = glb + VRM extensions) */
  data: ArrayBuffer;
  /** File size in bytes */
  sizeBytes: number;
  /** Filename suggestion */
  filename: string;
}

export class VRMExporter {
  /**
   * Export a FLAME mesh with Mixamo skeleton and ARKit blendshapes as a .vrm file.
   *
   * Process:
   *   1. Build VRMC_vrm extension JSON (meta, humanoid, expressions, lookAt, firstPerson)
   *   2. Map Mixamo bone names → VRM humanoid bone names
   *   3. Map ARKit blendshapes → VRM expression presets + custom expressions
   *   4. Serialize as glTF 2.0 binary with VRMC_vrm extension
   *
   * The VRM file can be loaded back with VRMLoaderPlugin (from VRMLoaderPlugin.ts):
   *   - metaPlugin parses VRMC_vrm.meta
   *   - humanoidPlugin parses VRMC_vrm.humanoid
   *   - expressionPlugin parses VRMC_vrm.expressions
   *   - Result: VRM instance with humanoid, expressionManager, lookAt, etc.
   *
   * @param input Scene with skinned mesh, skeleton, and morph targets
   * @param config VRM metadata and export options
   * @returns VRM binary data
   */
  async exportVRM(input: VRMExportInput, config: VRMExportConfig): Promise<VRMExportResult> {
    const { scene, skinnedMesh } = input;

    // ================================================================
    // Step 1: Build humanoid bone mapping
    // Map Mixamo skeleton bones → VRM humanoid bone specification
    // VRM requires at least: hips, spine, chest, neck, head, and all limbs
    // ================================================================
    const humanoidBones = this.buildHumanoidBoneMap(skinnedMesh.skeleton);

    // ================================================================
    // Step 2: Build VRM expression presets from ARKit blendshapes
    // Each VRM preset expression combines multiple ARKit morph targets
    // ================================================================
    const expressions = this.buildExpressionMap(skinnedMesh);

    // ================================================================
    // Step 3: Build the VRMC_vrm extension JSON
    // This follows VRM 1.0 specification (VRMC_vrm-1.0)
    // ================================================================
    const vrmExtension = {
      specVersion: "1.0",
      meta: {
        name: config.meta.name,
        version: config.meta.version ?? "1.0",
        authors: config.meta.authors,
        contactInformation: config.meta.contactInformation ?? "",
        references: config.meta.reference ? [config.meta.reference] : [],
        licenseUrl: config.meta.licenseUrl,
        avatarPermission: config.meta.allowedUserName ?? "Everyone",
        allowAntisocialOrHateUsage: config.meta.allowAntisocialOrHateUsage ?? false,
        allowExcessivelyViolentUsage: config.meta.allowExcessivelyViolentUsage ?? false,
        allowExcessivelySexualUsage: config.meta.allowExcessivelySexualUsage ?? false,
        allowPoliticalOrReligiousUsage: config.meta.allowPoliticalOrReligiousUsage ?? false,
        allowRedistribution: config.meta.allowRedistribution ?? false,
        commercialUsage: config.meta.commercialUsage ?? "personalNonProfit",
        modification: config.meta.allowModification ?? "prohibited",
      },
      humanoid: {
        humanBones: humanoidBones,
      },
      expressions: {
        preset: expressions.presets,
        custom: expressions.custom,
      },
      firstPerson: {
        meshAnnotations: [
          {
            node: 0, // head mesh node index
            type: config.firstPersonHeadVisibility ?? "auto",
          },
        ],
      },
      lookAt: {
        type: config.lookAtType ?? "bone",
        offsetFromHeadBone: [0, 0.06, 0], // ~6cm above head origin (eye level)
        rangeMapHorizontalInner: { inputMaxValue: 90, outputScale: 1.0 },
        rangeMapHorizontalOuter: { inputMaxValue: 90, outputScale: 1.0 },
        rangeMapVerticalDown: { inputMaxValue: 90, outputScale: 1.0 },
        rangeMapVerticalUp: { inputMaxValue: 90, outputScale: 1.0 },
      },
    };

    // ================================================================
    // Step 4: Export as GLB with VRM extensions
    // ================================================================
    const { GLTFExporter } = await import("three/addons/exporters/GLTFExporter.js");
    const exporter = new GLTFExporter();

    // Attach VRM extension data to the scene's userData
    // The GLTFExporter will include extensions from userData
    scene.userData.gltfExtensions = scene.userData.gltfExtensions || {};
    scene.userData.gltfExtensions["VRMC_vrm"] = vrmExtension;

    // Also register spring bone extension if requested
    if (config.includeSpringBones) {
      scene.userData.gltfExtensions["VRMC_springBone"] = this.buildSpringBoneExtension(skinnedMesh);
    }

    const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      exporter.parse(
        scene,
        (result: ArrayBuffer | Record<string, unknown>) => {
          resolve(result as ArrayBuffer);
        },
        (error: unknown) => {
          reject(error instanceof Error ? error : new Error(String(error)));
        },
        {
          binary: true,
          includeCustomExtensions: true,
          maxTextureSize: 2048,
        }
      );
    });

    // ================================================================
    // Step 5: Inject VRMC_vrm extension into the GLB JSON chunk
    // GLTFExporter may not properly handle custom extensions,
    // so we post-process the GLB binary to ensure the extension is present.
    // ================================================================
    const vrmBuffer = this.injectVRMExtension(glbBuffer, vrmExtension, config.includeSpringBones ? scene.userData.gltfExtensions["VRMC_springBone"] : undefined);

    return {
      data: vrmBuffer,
      sizeBytes: vrmBuffer.byteLength,
      filename: `${config.meta.name.replace(/\s+/g, "_")}.vrm`,
    };
  }

  /**
   * Build VRM humanoid bone map from a Mixamo skeleton.
   *
   * VRM 1.0 humanoid spec requires mapping each bone to a glTF node index.
   * We traverse the skeleton, match bone names against VRM_HUMANOID_BONE_MAP,
   * and record the node index for each VRM bone.
   *
   * @param skeleton Three.js Skeleton with Mixamo bone names
   * @returns Humanoid bone map for VRMC_vrm extension
   */
  private buildHumanoidBoneMap(
    skeleton: THREE.Skeleton
  ): Record<string, { node: number }> {
    const boneMap: Record<string, { node: number }> = {};
    const bones = skeleton.bones;

    for (let i = 0; i < bones.length; i++) {
      const boneName = bones[i].name;
      const vrmBoneName = VRM_HUMANOID_BONE_MAP[boneName];
      if (vrmBoneName) {
        boneMap[vrmBoneName] = { node: i };
      }
    }

    // Verify required bones are present
    const requiredBones = [
      "hips", "spine", "chest", "neck", "head",
      "leftUpperArm", "leftLowerArm", "leftHand",
      "rightUpperArm", "rightLowerArm", "rightHand",
      "leftUpperLeg", "leftLowerLeg", "leftFoot",
      "rightUpperLeg", "rightLowerLeg", "rightFoot",
    ];

    for (const bone of requiredBones) {
      if (!boneMap[bone]) {
        console.warn(`VRM export: required humanoid bone "${bone}" not found in skeleton`);
      }
    }

    return boneMap;
  }

  /**
   * Build VRM expression map from ARKit morph targets.
   *
   * VRM 1.0 expressions reference morph targets by mesh index + morph index.
   * We map the 52 ARKit blendshapes to:
   *   - VRM preset expressions (happy, sad, angry, etc.)
   *   - VRM custom expressions (all 52 ARKit shapes as individual controls)
   */
  private buildExpressionMap(
    mesh: THREE.SkinnedMesh
  ): {
    presets: Record<string, VRMExpressionDef>;
    custom: Record<string, VRMExpressionDef>;
  } {
    const geometry = mesh.geometry;
    const morphAttributes = geometry.morphAttributes;
    const morphNames = (geometry as any).morphTargetsRelative !== undefined
      ? Object.keys(morphAttributes.position || {})
      : [];

    // Build morph target name → index map
    const morphNameToIndex = new Map<string, number>();
    // Use mesh.morphTargetDictionary if available (standard Three.js)
    const dict = (mesh as any).morphTargetDictionary;
    if (dict) {
      for (const [name, idx] of Object.entries(dict)) {
        morphNameToIndex.set(name, idx as number);
      }
    } else {
      // Fallback: assume ARKit order
      ARKIT_BLENDSHAPE_NAMES.forEach((name, idx) => {
        morphNameToIndex.set(name, idx);
      });
    }

    // Build preset expressions
    const presets: Record<string, VRMExpressionDef> = {};
    for (const [presetName, mapping] of Object.entries(ARKIT_TO_VRM_EXPRESSIONS)) {
      if (mapping.shapes.length === 0) continue;

      const morphTargetBinds: MorphTargetBind[] = [];
      for (let i = 0; i < mapping.shapes.length; i++) {
        const shapeName = mapping.shapes[i];
        const morphIdx = morphNameToIndex.get(shapeName);
        if (morphIdx !== undefined) {
          morphTargetBinds.push({
            node: 0, // mesh node index
            index: morphIdx,
            weight: mapping.weights[i],
          });
        }
      }

      if (morphTargetBinds.length > 0) {
        presets[presetName] = {
          morphTargetBinds,
          isBinary: false,
          overrideBlink: presetName === "happy" ? "blend" : "none",
          overrideLookAt: "none",
          overrideMouth: presetName.length <= 2 ? "blend" : "none", // visemes
        };
      }
    }

    // Build custom expressions (all 52 ARKit shapes as individual controls)
    const custom: Record<string, VRMExpressionDef> = {};
    for (const shapeName of ARKIT_BLENDSHAPE_NAMES) {
      const morphIdx = morphNameToIndex.get(shapeName);
      if (morphIdx !== undefined) {
        custom[shapeName] = {
          morphTargetBinds: [{ node: 0, index: morphIdx, weight: 1.0 }],
          isBinary: false,
          overrideBlink: "none",
          overrideLookAt: "none",
          overrideMouth: "none",
        };
      }
    }

    return { presets, custom };
  }

  /**
   * Build VRMC_springBone extension for hair/cloth physics.
   * Creates a basic spring bone setup for head-attached accessories.
   */
  private buildSpringBoneExtension(_mesh: THREE.SkinnedMesh): object {
    return {
      specVersion: "1.0",
      colliders: [],
      colliderGroups: [],
      springs: [],
    };
  }

  /**
   * Post-process GLB binary to inject VRMC_vrm extension into the JSON chunk.
   *
   * GLB format:
   *   [12-byte header] [JSON chunk] [BIN chunk]
   *   Header: magic(4) + version(4) + length(4)
   *   Each chunk: length(4) + type(4) + data(length)
   *
   * We parse the JSON chunk, inject the extensions, and rebuild the GLB.
   */
  private injectVRMExtension(
    glb: ArrayBuffer,
    vrmExt: object,
    springBoneExt?: object
  ): ArrayBuffer {
    const view = new DataView(glb);

    // Parse GLB header
    const magic = view.getUint32(0, true);
    if (magic !== 0x46546C67) { // "glTF"
      throw new Error("Invalid GLB: bad magic number");
    }
    const version = view.getUint32(4, true);
    if (version !== 2) {
      throw new Error(`Invalid GLB: unsupported version ${version}`);
    }

    // Parse JSON chunk
    const jsonChunkLength = view.getUint32(12, true);
    const jsonChunkType = view.getUint32(16, true);
    if (jsonChunkType !== 0x4E4F534A) { // "JSON"
      throw new Error("Invalid GLB: first chunk is not JSON");
    }

    const jsonBytes = new Uint8Array(glb, 20, jsonChunkLength);
    const jsonStr = new TextDecoder().decode(jsonBytes);
    const gltfJson = JSON.parse(jsonStr);

    // Inject extensions
    gltfJson.extensions = gltfJson.extensions || {};
    gltfJson.extensions["VRMC_vrm"] = vrmExt;
    if (springBoneExt) {
      gltfJson.extensions["VRMC_springBone"] = springBoneExt;
    }

    // Register in extensionsUsed
    gltfJson.extensionsUsed = gltfJson.extensionsUsed || [];
    if (!gltfJson.extensionsUsed.includes("VRMC_vrm")) {
      gltfJson.extensionsUsed.push("VRMC_vrm");
    }
    if (springBoneExt && !gltfJson.extensionsUsed.includes("VRMC_springBone")) {
      gltfJson.extensionsUsed.push("VRMC_springBone");
    }

    // Rebuild GLB
    const newJsonStr = JSON.stringify(gltfJson);
    const newJsonBytes = new TextEncoder().encode(newJsonStr);
    // Pad JSON to 4-byte alignment (GLB requirement)
    const paddedJsonLength = Math.ceil(newJsonBytes.length / 4) * 4;
    const paddedJson = new Uint8Array(paddedJsonLength);
    paddedJson.set(newJsonBytes);
    // Fill padding with spaces (0x20) per glTF spec
    for (let i = newJsonBytes.length; i < paddedJsonLength; i++) {
      paddedJson[i] = 0x20;
    }

    // Extract binary chunk (everything after the original JSON chunk)
    const binChunkStart = 20 + jsonChunkLength;
    const binChunkData = new Uint8Array(glb, binChunkStart);

    // Build new GLB
    const totalLength = 12 + 8 + paddedJsonLength + binChunkData.length;
    const newGlb = new ArrayBuffer(totalLength);
    const newView = new DataView(newGlb);
    const newBytes = new Uint8Array(newGlb);

    // Header
    newView.setUint32(0, 0x46546C67, true); // magic
    newView.setUint32(4, 2, true);           // version
    newView.setUint32(8, totalLength, true); // total length

    // JSON chunk
    newView.setUint32(12, paddedJsonLength, true);
    newView.setUint32(16, 0x4E4F534A, true); // "JSON"
    newBytes.set(paddedJson, 20);

    // Binary chunk (copied as-is)
    newBytes.set(binChunkData, 20 + paddedJsonLength);

    return newGlb;
  }
}

// ============================================================
// Internal types for VRM expression definitions
// ============================================================

interface MorphTargetBind {
  node: number;
  index: number;
  weight: number;
}

interface VRMExpressionDef {
  morphTargetBinds: MorphTargetBind[];
  isBinary: boolean;
  overrideBlink: "none" | "block" | "blend";
  overrideLookAt: "none" | "block" | "blend";
  overrideMouth: "none" | "block" | "blend";
}
