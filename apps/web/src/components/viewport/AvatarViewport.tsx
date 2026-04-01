import React, { useRef, useCallback, useEffect, Suspense } from 'react';
import { Canvas, useThree, useFrame, invalidate } from '@react-three/fiber';
import {
  OrbitControls,
  useGLTF,
  Environment,
  ContactShadows,
  Center,
  Html,
} from '@react-three/drei';
import * as THREE from 'three';
import { ViewportControls, type CameraPreset } from './ViewportControls';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface AvatarViewportProps {
  glbUrl?: string;
  onScreenshot?: (dataUrl: string) => void;
  autoRotate?: boolean;
  className?: string;
}

/* ------------------------------------------------------------------ */
/*  Camera preset definitions                                          */
/* ------------------------------------------------------------------ */

const CAMERA_PRESETS: Record<CameraPreset, { position: [number, number, number]; target: [number, number, number] }> = {
  'face-closeup': { position: [0, 1.62, 0.45], target: [0, 1.62, 0] },
  'full-body': { position: [0, 0.9, 2.8], target: [0, 0.9, 0] },
  'three-quarter': { position: [1.2, 1.1, 1.8], target: [0, 1.0, 0] },
  'profile': { position: [2.0, 1.1, 0], target: [0, 1.0, 0] },
};

const DEFAULT_CAMERA: { position: [number, number, number]; target: [number, number, number] } = CAMERA_PRESETS['full-body'];

/* ------------------------------------------------------------------ */
/*  Avatar model                                                       */
/* ------------------------------------------------------------------ */

function AvatarModel({ url }: { url: string }) {
  const { scene } = useGLTF(url);

  useEffect(() => {
    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.material instanceof THREE.MeshStandardMaterial) {
          mesh.material.envMapIntensity = 0.8;
          mesh.material.needsUpdate = true;
        }
      }
    });

    // REM-WIRE-008: Upgrade skin material to TSL HD shader on WebGPU devices.
    // Graceful fallback on WebGL — GLB-embedded material remains.
    scene.traverse((child) => {
      if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
        const mesh = child as THREE.SkinnedMesh;
        import('@morphaze/render')
          .then(({ createSkinMaterial }) => {
            const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
            if (mat && 'map' in mat && (mat as any).map) {
              const upgraded = createSkinMaterial({
                diffuseMap: (mat as any).map,
                normalMap: (mat as any).normalMap ?? undefined,
                roughness: 0.65,
                fresnelIntensity: 0.5,
                useProceduralRoughnessVariation: true,
              });
              if (Array.isArray(mesh.material)) {
                mesh.material[0] = upgraded;
              } else {
                mesh.material = upgraded;
              }
              (mat as THREE.Material).dispose();
              invalidate();
            }
          })
          .catch(() => {
            // TSL skin shader requires WebGPU — graceful fallback to GLB material.
          });
      }
    });

    invalidate();
  }, [scene]);

  return (
    <Center>
      <primitive object={scene} />
    </Center>
  );
}

/* ------------------------------------------------------------------ */
/*  Placeholder shown when no GLB is loaded                            */
/* ------------------------------------------------------------------ */

function PlaceholderFigure() {
  return (
    <group position={[0, 0.9, 0]}>
      {/* Head */}
      <mesh position={[0, 0.65, 0]} castShadow>
        <sphereGeometry args={[0.14, 32, 32]} />
        <meshStandardMaterial color="#2a2040" roughness={0.6} metalness={0.1} />
      </mesh>
      {/* Torso */}
      <mesh position={[0, 0.25, 0]} castShadow>
        <capsuleGeometry args={[0.16, 0.4, 8, 16]} />
        <meshStandardMaterial color="#1e1833" roughness={0.7} metalness={0.05} />
      </mesh>
      {/* Left leg */}
      <mesh position={[-0.08, -0.3, 0]} castShadow>
        <capsuleGeometry args={[0.06, 0.35, 8, 16]} />
        <meshStandardMaterial color="#1e1833" roughness={0.7} metalness={0.05} />
      </mesh>
      {/* Right leg */}
      <mesh position={[0.08, -0.3, 0]} castShadow>
        <capsuleGeometry args={[0.06, 0.35, 8, 16]} />
        <meshStandardMaterial color="#1e1833" roughness={0.7} metalness={0.05} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/*  Studio lighting rig                                                */
/* ------------------------------------------------------------------ */

function StudioLighting() {
  return (
    <>
      {/* Key light - warm, from upper right */}
      <directionalLight
        position={[3, 4, 2]}
        intensity={1.6}
        color="#fff5e6"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-far={20}
        shadow-camera-left={-3}
        shadow-camera-right={3}
        shadow-camera-top={3}
        shadow-camera-bottom={-3}
        shadow-bias={-0.0005}
      />
      {/* Fill light - cool, from left */}
      <directionalLight
        position={[-2, 2, 1]}
        intensity={0.6}
        color="#b8d0ff"
      />
      {/* Rim light - from behind */}
      <directionalLight
        position={[0, 3, -3]}
        intensity={0.9}
        color="#d0bcff"
      />
      {/* Ambient base */}
      <ambientLight intensity={0.15} color="#4cd7f6" />
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Ground plane                                                       */
/* ------------------------------------------------------------------ */

function GroundPlane() {
  return (
    <>
      <ContactShadows
        position={[0, 0, 0]}
        opacity={0.5}
        scale={8}
        blur={2.5}
        far={4}
        resolution={512}
        color="#000000"
      />
      {/* Subtle radial grid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]} receiveShadow>
        <circleGeometry args={[3, 64]} />
        <meshStandardMaterial
          color="#0a0f1e"
          transparent
          opacity={0.6}
          roughness={0.95}
          metalness={0}
        />
      </mesh>
      {/* Grid rings */}
      {[0.5, 1.0, 1.5, 2.0, 2.5].map((radius) => (
        <mesh
          key={radius}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, -0.003, 0]}
        >
          <ringGeometry args={[radius - 0.003, radius + 0.003, 64]} />
          <meshBasicMaterial color="#1a2540" transparent opacity={0.3} />
        </mesh>
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Camera controller with animated transitions                        */
/* ------------------------------------------------------------------ */

interface CameraRigProps {
  autoRotate: boolean;
  controlsRef: React.MutableRefObject<any>;
}

function CameraRig({ autoRotate, controlsRef }: CameraRigProps) {
  const targetPosition = useRef<THREE.Vector3 | null>(null);
  const targetLookAt = useRef<THREE.Vector3 | null>(null);

  useFrame(({ camera }) => {
    if (targetPosition.current && targetLookAt.current && controlsRef.current) {
      camera.position.lerp(targetPosition.current, 0.05);
      controlsRef.current.target.lerp(targetLookAt.current, 0.05);
      controlsRef.current.update();

      if (camera.position.distanceTo(targetPosition.current) < 0.01) {
        camera.position.copy(targetPosition.current);
        controlsRef.current.target.copy(targetLookAt.current);
        controlsRef.current.update();
        targetPosition.current = null;
        targetLookAt.current = null;
      }
      invalidate();
    }
  });

  useEffect(() => {
    if (controlsRef.current) {
      (controlsRef.current as any).__animateTo = (
        pos: [number, number, number],
        look: [number, number, number]
      ) => {
        targetPosition.current = new THREE.Vector3(...pos);
        targetLookAt.current = new THREE.Vector3(...look);
        invalidate();
      };
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      autoRotate={autoRotate}
      autoRotateSpeed={1.2}
      enableDamping
      dampingFactor={0.08}
      minDistance={0.3}
      maxDistance={6}
      minPolarAngle={Math.PI * 0.1}
      maxPolarAngle={Math.PI * 0.85}
      enablePan={false}
      makeDefault
    />
  );
}

/* ------------------------------------------------------------------ */
/*  Loading indicator                                                  */
/* ------------------------------------------------------------------ */

function LoadingIndicator() {
  return (
    <Html center>
      <div className="flex flex-col items-center gap-3">
        <div
          className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin"
          style={{ borderColor: '#d0bcff', borderTopColor: 'transparent' }}
        />
        <span
          className="text-xs tracking-widest uppercase"
          style={{ color: '#dae2fc', fontFamily: 'Manrope, sans-serif' }}
        >
          Loading
        </span>
      </div>
    </Html>
  );
}

/* ------------------------------------------------------------------ */
/*  Post-processing pipeline                                           */
/* ------------------------------------------------------------------ */

function PostProcessingController() {
  const { gl, scene, camera } = useThree();
  const pipelineRef = useRef<any>(null);

  useEffect(() => {
    let disposed = false;
    import('@morphaze/render')
      .then(async ({ PostProcessingPipeline }) => {
        if (disposed) return;
        const pp = new PostProcessingPipeline(
          gl as unknown as THREE.WebGLRenderer,
          scene,
          camera as unknown as THREE.PerspectiveCamera,
        );
        await pp.initialize();
        await pp.enableBloom({ strength: 0.35, threshold: 0.82 });
        pipelineRef.current = pp;
        invalidate();
      })
      .catch(() => {
        // PostProcessingPipeline not available — graceful fallback.
      });
    return () => {
      disposed = true;
      pipelineRef.current?.dispose();
      pipelineRef.current = null;
    };
  }, [gl, scene, camera]);

  useFrame(() => {
    if (pipelineRef.current) {
      pipelineRef.current.render();
    }
  }, 1);

  return null;
}

/* ------------------------------------------------------------------ */
/*  Screenshot helper                                                  */
/* ------------------------------------------------------------------ */

function ScreenshotHelper({
  screenshotRef,
}: {
  screenshotRef: React.MutableRefObject<(() => string) | null>;
}) {
  const { gl, scene, camera } = useThree();

  useEffect(() => {
    screenshotRef.current = () => {
      gl.render(scene, camera);
      return gl.domElement.toDataURL('image/png');
    };
  }, [gl, scene, camera, screenshotRef]);

  return null;
}

/* ------------------------------------------------------------------ */
/*  Main component                                                     */
/* ------------------------------------------------------------------ */

export const AvatarViewport: React.FC<AvatarViewportProps> = ({
  glbUrl,
  onScreenshot,
  autoRotate: autoRotateInitial = false,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<any>(null);
  const screenshotRef = useRef<(() => string) | null>(null);
  const [autoRotate, setAutoRotate] = React.useState(autoRotateInitial);
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  const handleScreenshot = useCallback(() => {
    if (screenshotRef.current) {
      const dataUrl = screenshotRef.current();
      onScreenshot?.(dataUrl);
    }
  }, [onScreenshot]);

  const handleFullscreen = useCallback(() => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true));
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false));
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleResetCamera = useCallback(() => {
    if (controlsRef.current?.__animateTo) {
      controlsRef.current.__animateTo(DEFAULT_CAMERA.position, DEFAULT_CAMERA.target);
    }
  }, []);

  const handleCameraPreset = useCallback((preset: CameraPreset) => {
    const cfg = CAMERA_PRESETS[preset];
    if (controlsRef.current?.__animateTo) {
      controlsRef.current.__animateTo(cfg.position, cfg.target);
    }
  }, []);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden ${className}`}
      style={{
        background: 'linear-gradient(180deg, #060e20 0%, #0b1325 100%)',
      }}
    >
      <Canvas
        frameloop="demand"
        dpr={[1, 2]}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.1,
          preserveDrawingBuffer: true,
        }}
        camera={{
          position: DEFAULT_CAMERA.position,
          fov: 35,
          near: 0.01,
          far: 100,
        }}
        shadows
      >
        <fog attach="fog" args={['#060e20', 6, 16]} />

        <StudioLighting />
        <GroundPlane />

        <PostProcessingController />
        <CameraRig autoRotate={autoRotate} controlsRef={controlsRef} />
        <ScreenshotHelper screenshotRef={screenshotRef} />

        {/* HDR IBL environment — unlocks PBR reflections on all materials.
             Custom studio HDR from public/; drei preset as fallback. */}
        <Environment files="/env/studio.hdr" preset="studio" background={false} />

        <Suspense fallback={<LoadingIndicator />}>
          {glbUrl ? <AvatarModel url={glbUrl} /> : <PlaceholderFigure />}
        </Suspense>
      </Canvas>

      <ViewportControls
        autoRotate={autoRotate}
        isFullscreen={isFullscreen}
        onAutoRotateToggle={() => {
          setAutoRotate((v) => !v);
          invalidate();
        }}
        onScreenshot={handleScreenshot}
        onFullscreen={handleFullscreen}
        onResetCamera={handleResetCamera}
        onCameraPreset={handleCameraPreset}
      />
    </div>
  );
};

export default AvatarViewport;
