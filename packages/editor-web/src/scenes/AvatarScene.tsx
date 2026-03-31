/**
 * Avatar Scene — Main Three.js scene for the 3D avatar editor.
 *
 * Features:
 *   - CameraControls (camera-controls via drei) with smooth transitions & collision
 *   - Studio lighting (3-point) for realistic skin rendering
 *   - Ground plane with subtle shadow
 *   - Dynamic avatar mesh loading and blendshape updates
 *   - Camera presets: face, full-body, profile
 */

import { Suspense, useRef, useEffect, useCallback } from 'react';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { CameraControls, Environment, ContactShadows, useGLTF } from '@react-three/drei';
// @ts-ignore — camera-controls types are provided by @react-three/drei
import type CameraControlsImpl from 'camera-controls';
import * as THREE from 'three';
import { DEFAULT_SCENES } from '../panels/SceneSelector';
import { DEFAULT_ANIMATIONS } from '../panels/AnimationPicker';

/** Props passed from App.tsx to connect UI state to the 3D viewport. */
interface AvatarSceneProps {
  glbUrl: string | null;
  blendshapes?: Record<string, number>;
  bodyParams?: { height: number; weight: number };
  onMeshLoaded?: (mesh: THREE.SkinnedMesh | null) => void;
  /** Callback fired when the Three.js scene is available (for export). */
  onSceneReady?: (scene: THREE.Scene) => void;
  /** FLAME shape parameters (300-dim PCA coefficients). Mapped to morph targets. */
  shapeParams?: number[];
  /** FLAME expression parameters (50-dim). Mapped to ARKit-compatible morph targets. */
  exprParams?: number[];
  /** Active animation clip ID from AnimationPicker. */
  activeAnimation?: string | null;
  /** Active scene preset ID from SceneSelector. */
  activeSceneId?: string;
  /** Ref to CameraControls for programmatic camera transitions (REM-CAMERA-001). */
  cameraControlsRef?: React.RefObject<CameraControlsImpl | null>;
  /**
   * Mirror Mode: when provided, these ARKit blendshape weights are applied
   * every frame, driving the avatar face from real-time webcam tracking.
   * Keys are ARKit blendshape names (e.g. "eyeBlinkLeft"), values are weights [0,1].
   */
  faceTrackingBlendshapes?: Record<string, number> | null;
  /** Head rotation from face tracking (pitch/yaw/roll in radians). */
  faceTrackingHeadRotation?: { pitch: number; yaw: number; roll: number } | null;
}

/**
 * FLAME shape parameter names — these map PCA coefficients to morph target names.
 * The first N entries in shapeParams[] correspond to these morph target names.
 * In a real FLAME model these would be auto-discovered from the GLB; here we provide
 * the standard ARKit-compatible naming convention as a bridge.
 */
const FLAME_SHAPE_NAMES = [
  'shape_0', 'shape_1', 'shape_2', 'shape_3', 'shape_4',
  'shape_5', 'shape_6', 'shape_7', 'shape_8', 'shape_9',
];

/** ARKit expression blendshape names (subset used by FLAME expression params). */
const FLAME_EXPR_NAMES = [
  'jawOpen', 'jawForward', 'jawLeft', 'jawRight',
  'mouthClose', 'mouthFunnel', 'mouthPucker', 'mouthLeft', 'mouthRight',
  'mouthSmileLeft', 'mouthSmileRight', 'mouthFrownLeft', 'mouthFrownRight',
  'mouthDimpleLeft', 'mouthDimpleRight', 'mouthStretchLeft', 'mouthStretchRight',
  'mouthRollLower', 'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpper',
  'mouthPressLeft', 'mouthPressRight', 'mouthLowerDownLeft', 'mouthLowerDownRight',
  'mouthUpperUpLeft', 'mouthUpperUpRight',
  'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight',
  'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight',
  'noseSneerLeft', 'noseSneerRight',
  'eyeBlinkLeft', 'eyeBlinkRight',
  'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight',
  'eyeLookDownLeft', 'eyeLookInLeft', 'eyeLookOutLeft', 'eyeLookUpLeft',
  'eyeLookDownRight', 'eyeLookInRight', 'eyeLookOutRight', 'eyeLookUpRight',
  'tongueOut',
];

function AvatarModel({ url, blendshapes, shapeParams, exprParams, onMeshLoaded }: {
  url: string;
  blendshapes?: Record<string, number>;
  shapeParams?: number[];
  exprParams?: number[];
  onMeshLoaded?: (mesh: THREE.SkinnedMesh | null) => void;
}) {
  const { scene } = useGLTF(url);
  const meshRef = useRef<THREE.SkinnedMesh | null>(null);
  const idleAnimatorRef = useRef<any>(null);
  const neckBoneRef = useRef<THREE.Object3D | null>(null);

  // Find skinned mesh and bones on first load
  useEffect(() => {
    meshRef.current = null;
    neckBoneRef.current = null;
    scene.traverse((child) => {
      if ((child as THREE.SkinnedMesh).isSkinnedMesh && !meshRef.current) {
        meshRef.current = child as THREE.SkinnedMesh;
        onMeshLoaded?.(meshRef.current);
      }
      // Find neck bone for idle head drift
      if ((child as THREE.Bone).isBone) {
        const name = child.name.toLowerCase();
        if (name.includes('neck') || name.includes('head')) {
          if (!neckBoneRef.current) neckBoneRef.current = child;
        }
      }
    });

    // REM-WIRE-002: Instantiate IdleAnimator for procedural micro-movements.
    // We dynamically import to avoid hard dependency on the render package build.
    import('@morphaze/render')
      .then(({ IdleAnimator }) => {
        idleAnimatorRef.current = new IdleAnimator(
          meshRef.current ?? undefined,
          neckBoneRef.current ?? undefined,
        );
      })
      .catch(() => {
        // IdleAnimator not available — render package may not be linked.
        // Gracefully skip; the avatar will still render without idle micro-movements.
        console.debug('[AvatarScene] IdleAnimator not available, skipping idle animation');
      });

    // REM-WIRE-008: Upgrade avatar skin material to TSL HD shader on WebGPU devices.
    // Falls back gracefully to the GLB-embedded material on WebGL devices.
    const skinMesh = meshRef.current;
    if (skinMesh) {
      import('@morphaze/render')
        .then(({ createSkinMaterial }) => {
          const mat = Array.isArray(skinMesh.material) ? skinMesh.material[0] : skinMesh.material;
          if (mat && 'map' in mat && (mat as any).map) {
            const upgraded = createSkinMaterial({
              diffuseMap: (mat as any).map,
              normalMap: (mat as any).normalMap ?? undefined,
              roughness: 0.65,
              fresnelIntensity: 0.5,
              useProceduralRoughnessVariation: true,
              roughnessVariationStrength: 0.15,
            });
            if (Array.isArray(skinMesh.material)) {
              skinMesh.material[0] = upgraded;
            } else {
              skinMesh.material = upgraded;
            }
            mat.dispose();
          }
        })
        .catch(() => {
          // TSL skin shader requires WebGPU — graceful fallback to GLB material.
          console.debug('[AvatarScene] TSL skin shader not available (WebGL device), using embedded material');
        });
    }

    return () => {
      idleAnimatorRef.current = null;
    };
  }, [scene, onMeshLoaded]);

  // REM-WIRE-002: Run IdleAnimator in the render loop via useFrame
  useFrame(({ clock }) => {
    if (idleAnimatorRef.current) {
      idleAnimatorRef.current.update(clock.getElapsedTime());
    }
  });

  // Apply named blendshapes (original behavior, preserved)
  if (meshRef.current?.morphTargetInfluences && blendshapes) {
    const dict = meshRef.current.morphTargetDictionary;
    if (dict) {
      for (const [name, weight] of Object.entries(blendshapes)) {
        const idx = dict[name];
        if (idx !== undefined) {
          meshRef.current.morphTargetInfluences[idx] = weight;
        }
      }
    }
  }

  // REM-WIRE-001: Apply FLAME shape parameters to morph targets
  if (meshRef.current?.morphTargetInfluences && meshRef.current.morphTargetDictionary && shapeParams) {
    const dict = meshRef.current.morphTargetDictionary;
    for (let i = 0; i < Math.min(shapeParams.length, FLAME_SHAPE_NAMES.length); i++) {
      const idx = dict[FLAME_SHAPE_NAMES[i]];
      if (idx !== undefined) {
        meshRef.current.morphTargetInfluences[idx] = shapeParams[i];
      }
    }
  }

  // REM-WIRE-001: Apply FLAME expression parameters to ARKit morph targets
  if (meshRef.current?.morphTargetInfluences && meshRef.current.morphTargetDictionary && exprParams) {
    const dict = meshRef.current.morphTargetDictionary;
    for (let i = 0; i < Math.min(exprParams.length, FLAME_EXPR_NAMES.length); i++) {
      const idx = dict[FLAME_EXPR_NAMES[i]];
      if (idx !== undefined) {
        meshRef.current.morphTargetInfluences[idx] = exprParams[i];
      }
    }
  }

  return <primitive object={scene} scale={1} position={[0, -0.8, 0]} />;
}

/**
 * SceneExposer — Passes the R3F scene reference to a parent callback.
 * Must be rendered inside <Canvas> to access useThree().
 */
function SceneExposer({ onSceneReady }: { onSceneReady?: (scene: THREE.Scene) => void }) {
  const { scene } = useThree();
  useEffect(() => {
    if (onSceneReady && scene) {
      onSceneReady(scene);
    }
  }, [scene, onSceneReady]);
  return null;
}

function LoadingFallback() {
  return (
    <mesh>
      <sphereGeometry args={[0.3, 16, 16]} />
      <meshStandardMaterial color="#333" wireframe />
    </mesh>
  );
}

/**
 * REM-WIRE-007: SceneEnvironment — Applies scene preset (background color, exposure)
 * to the Three.js scene in response to SceneSelector changes.
 */
function SceneEnvironment({ activeSceneId }: { activeSceneId?: string }) {
  const { scene, gl } = useThree();

  useEffect(() => {
    if (!activeSceneId) return;

    // Handle custom color scenes (from color picker: "custom:#rrggbb")
    if (activeSceneId.startsWith('custom:')) {
      const hexColor = activeSceneId.slice(7);
      if (hexColor === 'transparent') {
        scene.background = null;
      } else {
        scene.background = new THREE.Color(hexColor);
      }
      return;
    }

    // Look up the preset
    const preset = DEFAULT_SCENES.find((s) => s.id === activeSceneId);
    if (!preset) return;

    if (preset.backgroundColor === 'transparent') {
      scene.background = null;
    } else if (preset.backgroundColor) {
      scene.background = new THREE.Color(preset.backgroundColor) as any;
    }

    // Apply exposure/tone mapping if renderer supports it
    if (preset.envIntensity !== undefined && 'toneMappingExposure' in gl) {
      (gl as any).toneMappingExposure = preset.envIntensity;
    }
  }, [activeSceneId, scene, gl]);

  return null;
}

/**
 * REM-WIRE-006: AnimationController — Plays body animation when activeAnimation changes.
 * Dynamically imports AvatarAnimationController from the render package and calls
 * playBody() with the selected animation clip name.
 */
function AnimationDriver({ activeAnimation }: { activeAnimation?: string | null }) {
  const controllerRef = useRef<any>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const { scene } = useThree();

  // Initialize the animation controller when the scene has a skinned mesh
  useEffect(() => {
    // Find the first skinned mesh to create a mixer
    let skinnedMesh: THREE.SkinnedMesh | null = null;
    let rootObject: THREE.Object3D | null = null;

    scene.traverse((child) => {
      if ((child as any).isSkinnedMesh && !skinnedMesh) {
        skinnedMesh = child as unknown as THREE.SkinnedMesh;
        rootObject = (child.parent ?? child) as THREE.Object3D;
      }
    });

    if (!rootObject) return;

    const mixer = new THREE.AnimationMixer(rootObject);
    mixerRef.current = mixer;

    // Try to import the AvatarAnimationController for crossfade support
    import('@morphaze/render')
      .then(({ AvatarAnimationController }) => {
        // Collect any animation clips attached to the scene
        const clips: THREE.AnimationClip[] = [];
        scene.traverse((child: any) => {
          if (child.animations?.length) {
            clips.push(...child.animations);
          }
        });
        controllerRef.current = new AvatarAnimationController(mixer, clips, skinnedMesh ?? undefined);
      })
      .catch(() => {
        console.debug('[AvatarScene] AvatarAnimationController not available, animation playback limited');
      });

    return () => {
      mixer.stopAllAction();
      mixerRef.current = null;
      controllerRef.current = null;
    };
  }, [scene]);

  // REM-WIRE-006: When activeAnimation changes, call playBody()
  useEffect(() => {
    if (!controllerRef.current) return;

    if (activeAnimation) {
      // Find the matching animation definition for loopability
      const animDef = DEFAULT_ANIMATIONS.find((a) => a.id === activeAnimation);
      controllerRef.current.playBody(activeAnimation, {
        loop: animDef?.loopable ?? true,
        speed: 1.0,
        fadeInDuration: 0.3,
      });
    } else {
      controllerRef.current.stopAll();
    }
  }, [activeAnimation]);

  // Update the mixer each frame
  useFrame((_, delta) => {
    mixerRef.current?.update(delta);
  });

  return null;
}

/**
 * REM-WIRE-003: PostProcessingController — Initializes PostProcessingPipeline.
 * Attempts to import the pipeline from the render package and hook it into the
 * R3F render loop. Falls back gracefully if the module is unavailable.
 */
function PostProcessingController() {
  const { gl, scene, camera } = useThree();
  const pipelineRef = useRef<any>(null);

  useEffect(() => {
    let disposed = false;

    import('@morphaze/render')
      .then(async ({ PostProcessingPipeline }) => {
        if (disposed) return;
        const pp = new PostProcessingPipeline(
          gl as unknown as import('three').WebGLRenderer,
          scene,
          camera as unknown as import('three').PerspectiveCamera,
        );
        await pp.initialize();
        // Enable subtle bloom for avatar rendering
        await pp.enableBloom({ strength: 0.4, threshold: 0.8 });
        pipelineRef.current = pp;
      })
      .catch(() => {
        // PostProcessingPipeline not available — graceful fallback.
        console.debug('[AvatarScene] PostProcessingPipeline not available, using default rendering');
      });

    return () => {
      disposed = true;
      pipelineRef.current?.dispose();
      pipelineRef.current = null;
    };
  }, [gl, scene, camera]);

  // Hook into R3F render loop — if pipeline exists, it takes over rendering
  useFrame(() => {
    if (pipelineRef.current) {
      pipelineRef.current.render();
    }
  }, 1); // Priority 1: run after default scene updates

  return null;
}

/**
 * REM-CAMERA-001: CameraCollisionHandler — Sets collider meshes on
 * CameraControls when avatar meshes are available, preventing the camera
 * from clipping through the model.
 */
function CameraCollisionHandler({
  cameraControlsRef,
  avatarMeshes,
}: {
  cameraControlsRef: React.RefObject<CameraControlsImpl | null>;
  avatarMeshes: THREE.Mesh[];
}) {
  useEffect(() => {
    if (cameraControlsRef.current && avatarMeshes.length) {
      cameraControlsRef.current.colliderMeshes = avatarMeshes;
    }
  }, [cameraControlsRef, avatarMeshes]);

  return null;
}

/**
 * FaceTrackingDriver — Applies real-time face tracking blendshapes to the avatar mesh
 * every render frame. This is the "Mirror Mode" bridge: webcam -> MediaPipe -> blendshapes -> morph targets.
 *
 * Runs inside the R3F Canvas so it has access to the render loop via useFrame.
 * When faceTrackingBlendshapes is null/undefined, this component is a no-op.
 */
function FaceTrackingDriver({
  faceTrackingBlendshapes,
  faceTrackingHeadRotation,
}: {
  faceTrackingBlendshapes?: Record<string, number> | null;
  faceTrackingHeadRotation?: { pitch: number; yaw: number; roll: number } | null;
}) {
  const { scene } = useThree();
  const meshRef = useRef<THREE.SkinnedMesh | null>(null);
  const headBoneRef = useRef<THREE.Bone | null>(null);

  // Find the skinned mesh and head bone once
  useEffect(() => {
    meshRef.current = null;
    headBoneRef.current = null;
    scene.traverse((child) => {
      if ((child as THREE.SkinnedMesh).isSkinnedMesh && !meshRef.current) {
        meshRef.current = child as THREE.SkinnedMesh;
      }
      if ((child as THREE.Bone).isBone) {
        const name = child.name.toLowerCase();
        if (name.includes('head') && !headBoneRef.current) {
          headBoneRef.current = child as THREE.Bone;
        }
      }
    });
  }, [scene]);

  // Apply blendshapes every frame for smooth real-time updates
  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh?.morphTargetInfluences || !mesh.morphTargetDictionary) return;
    if (!faceTrackingBlendshapes) return;

    const dict = mesh.morphTargetDictionary;
    const influences = mesh.morphTargetInfluences;

    for (const [name, weight] of Object.entries(faceTrackingBlendshapes)) {
      const idx = dict[name];
      if (idx !== undefined) {
        influences[idx] = Math.max(0, Math.min(1, weight));
      }
    }

    // Apply head rotation to the head bone if available
    if (faceTrackingHeadRotation && headBoneRef.current) {
      const { pitch, yaw, roll } = faceTrackingHeadRotation;
      // Clamp rotations to reasonable range to avoid extreme head poses
      const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));
      headBoneRef.current.rotation.x = clamp(pitch, 0.5);
      // Mirror yaw: webcam left = avatar right
      headBoneRef.current.rotation.y = clamp(-yaw, 0.7);
      headBoneRef.current.rotation.z = clamp(-roll, 0.4);
    }
  });

  return null;
}

export function AvatarScene({
  glbUrl,
  blendshapes,
  onMeshLoaded,
  onSceneReady,
  shapeParams,
  exprParams,
  activeAnimation,
  activeSceneId,
  cameraControlsRef: externalRef,
  faceTrackingBlendshapes,
  faceTrackingHeadRotation,
}: AvatarSceneProps) {
  // REM-CAMERA-001: Internal ref for CameraControls; use external if provided
  const internalRef = useRef<CameraControlsImpl>(null);
  const cameraControlsRef = externalRef ?? internalRef;

  // Collect avatar meshes for collision detection
  const avatarMeshesRef = useRef<THREE.Mesh[]>([]);

  const handleMeshLoaded = useCallback(
    (mesh: THREE.SkinnedMesh | null) => {
      if (mesh) {
        avatarMeshesRef.current = [mesh];
      } else {
        avatarMeshesRef.current = [];
      }
      onMeshLoaded?.(mesh);
    },
    [onMeshLoaded],
  );

  return (
    <Canvas
      camera={{ position: [0, 0, 2.5], fov: 30 }}
      style={{ background: '#1a1a1a' }}
      shadows
    >
      {/* Expose scene ref to parent for export */}
      <SceneExposer onSceneReady={onSceneReady} />

      {/* 3-point studio lighting */}
      <ambientLight intensity={0.3} />
      <directionalLight
        position={[3, 4, 5]}
        intensity={1.2}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <directionalLight position={[-2, 3, -3]} intensity={0.4} />
      <pointLight position={[0, -1, 2]} intensity={0.3} color="#b3a0ff" />

      {/* REM-WIRE-007: Apply scene preset to viewport */}
      <SceneEnvironment activeSceneId={activeSceneId} />

      {/* REM-WIRE-006: Animation playback driven by AnimationPicker selection */}
      <AnimationDriver activeAnimation={activeAnimation} />

      {/* REM-WIRE-003: Post-processing pipeline (bloom, tone mapping) */}
      <PostProcessingController />

      {/* Mirror Mode: Apply real-time face tracking blendshapes to avatar */}
      <FaceTrackingDriver
        faceTrackingBlendshapes={faceTrackingBlendshapes}
        faceTrackingHeadRotation={faceTrackingHeadRotation}
      />

      {/* Avatar */}
      <Suspense fallback={<LoadingFallback />}>
        {glbUrl && (
          <AvatarModel
            url={glbUrl}
            blendshapes={blendshapes}
            shapeParams={shapeParams}
            exprParams={exprParams}
            onMeshLoaded={handleMeshLoaded}
          />
        )}
        <Environment preset="studio" />
      </Suspense>

      {/* Ground */}
      <ContactShadows
        position={[0, -0.8, 0]}
        opacity={0.4}
        scale={3}
        blur={2}
      />

      {/* REM-CAMERA-001: CameraControls replaces OrbitControls for smooth
          transitions, collision detection, and programmatic camera movement. */}
      <CameraControls
        ref={cameraControlsRef}
        smoothTime={0.25}
        minDistance={0.5}
        maxDistance={5}
        minPolarAngle={Math.PI / 6}
        maxPolarAngle={Math.PI / 1.5}
        dragToOffset={true}
      />

      {/* REM-CAMERA-001: Set collider meshes when avatar loads */}
      <CameraCollisionHandler
        cameraControlsRef={cameraControlsRef}
        avatarMeshes={avatarMeshesRef.current}
      />
    </Canvas>
  );
}

/** Camera preset positions for quick navigation. */
export const CAMERA_PRESETS = {
  face: { position: [0, 0.1, 1.5] as [number, number, number], target: [0, 0.1, 0] as [number, number, number] },
  fullBody: { position: [0, 0, 3.5] as [number, number, number], target: [0, -0.3, 0] as [number, number, number] },
  leftProfile: { position: [-1.5, 0.1, 0.5] as [number, number, number], target: [0, 0.1, 0] as [number, number, number] },
  rightProfile: { position: [1.5, 0.1, 0.5] as [number, number, number], target: [0, 0.1, 0] as [number, number, number] },
};

/**
 * REM-CAMERA-001: Navigate camera to a preset with smooth transition.
 * Call this from UI buttons that trigger camera preset changes.
 *
 * @param controls  - CameraControls ref.current
 * @param presetKey - Key from CAMERA_PRESETS
 * @param enableTransition - Whether to animate (default: true)
 */
export function navigateToPreset(
  controls: CameraControlsImpl | null,
  presetKey: keyof typeof CAMERA_PRESETS,
  enableTransition = true,
): void {
  if (!controls) return;
  const preset = CAMERA_PRESETS[presetKey];
  const [px, py, pz] = preset.position;
  const [tx, ty, tz] = preset.target;
  controls.setLookAt(px, py, pz, tx, ty, tz, enableTransition);
}
