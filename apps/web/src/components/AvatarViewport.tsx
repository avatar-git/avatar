"use client";

/**
 * 3D Avatar Viewport — Renders FLAME mesh in Three.js via R3F
 *
 * Takes raw FLAME mesh data (vertices, faces, UVs) and renders it
 * as an interactive 3D head with orbit controls.
 *
 * Rendering enhancements (Team 3 — Render Quality):
 * - Normal map from FLAME geometry for wrinkle-level surface detail
 * - Baked ambient occlusion map for cavity darkening
 * - Enhanced skin material (clearcoat, sheen, realistic roughness)
 * - Improved environment lighting (envMapIntensity 1.0, eye-region cornea props)
 *
 * Uses @react-three/fiber for React integration.
 * Renders via WebGL 2.0 through React Three Fiber (R3F).
 */

import { useRef, useMemo, useEffect, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Environment } from "@react-three/drei";
import * as THREE from "three";

interface AvatarViewportProps {
  /** Vertex positions (V×3 flat Float32Array) */
  vertices: Float32Array;
  /** Face indices (F×3 flat Uint32Array, Uint16Array, or Int32Array) */
  faces: Uint32Array | Uint16Array | Int32Array;
  /** UV coordinates (V×2 flat Float32Array), optional */
  uvs?: Float32Array;
  /** Texture as RGBA Uint8Array, optional */
  texture?: Uint8Array;
  /** Texture width */
  textureWidth?: number;
  /** Texture height */
  textureHeight?: number;
  /** Tangent-space normal map as RGBA Uint8Array (from generateNormalMap), optional */
  normalMap?: Uint8Array | null;
  /** Baked ambient occlusion map as RGBA Uint8Array (from generateAOMap), optional */
  aoMap?: Uint8Array | null;
  /** Container width */
  width?: number;
  /** Container height */
  height?: number;
}

function FLAMEMesh({
  vertices,
  faces,
  uvs,
  texture,
  textureWidth,
  textureHeight,
  normalMap,
  aoMap,
}: AvatarViewportProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const geometryRef = useRef<THREE.BufferGeometry | null>(null);
  const textureRef = useRef<THREE.DataTexture | null>(null);
  const normalMapRef = useRef<THREE.DataTexture | null>(null);
  const aoMapRef = useRef<THREE.DataTexture | null>(null);

  // Build geometry from flat arrays
  const geometry = useMemo(() => {
    // Dispose previous geometry
    if (geometryRef.current) {
      geometryRef.current.dispose();
    }

    const geo = new THREE.BufferGeometry();

    // Positions
    geo.setAttribute("position", new THREE.BufferAttribute(vertices, 3));

    // Faces — ensure Uint32Array (FLAME has 5023 verts so Uint16 works too,
    // but Uint32 is safe for any mesh)
    const faceIdx = faces instanceof Uint32Array
      ? faces
      : new Uint32Array(faces);
    geo.setIndex(new THREE.BufferAttribute(faceIdx, 1));

    // UVs
    if (uvs && uvs.length > 0) {
      geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    }

    // Compute normals from faces
    geo.computeVertexNormals();

    geometryRef.current = geo;
    return geo;
  }, [vertices, faces, uvs]);

  // Build texture from raw RGBA data
  const texMap = useMemo(() => {
    // Dispose previous texture
    if (textureRef.current) {
      textureRef.current.dispose();
    }

    if (!texture || !textureWidth || !textureHeight) {
      textureRef.current = null;
      return null;
    }

    const tex = new THREE.DataTexture(
      new Uint8Array(texture.buffer) as unknown as BufferSource,
      textureWidth,
      textureHeight,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 16;
    tex.needsUpdate = true;
    tex.flipY = true;
    tex.colorSpace = THREE.SRGBColorSpace;
    textureRef.current = tex;
    return tex;
  }, [texture, textureWidth, textureHeight]);

  // Build normal map texture from baked FLAME geometry normals (Task 1)
  const normalMapTex = useMemo(() => {
    if (normalMapRef.current) {
      normalMapRef.current.dispose();
    }

    if (!normalMap || !textureWidth || !textureHeight) {
      normalMapRef.current = null;
      return null;
    }

    const tex = new THREE.DataTexture(
      new Uint8Array(normalMap.buffer) as unknown as BufferSource,
      textureWidth,
      textureHeight,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 16;
    tex.needsUpdate = true;
    tex.flipY = true;
    // Normal maps should be in linear color space (not sRGB)
    tex.colorSpace = THREE.LinearSRGBColorSpace;
    normalMapRef.current = tex;
    return tex;
  }, [normalMap, textureWidth, textureHeight]);

  // Build ambient occlusion map texture (Task 2)
  const aoMapTex = useMemo(() => {
    if (aoMapRef.current) {
      aoMapRef.current.dispose();
    }

    if (!aoMap || !textureWidth || !textureHeight) {
      aoMapRef.current = null;
      return null;
    }

    const tex = new THREE.DataTexture(
      new Uint8Array(aoMap.buffer) as unknown as BufferSource,
      textureWidth,
      textureHeight,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 16;
    tex.needsUpdate = true;
    tex.flipY = true;
    tex.colorSpace = THREE.LinearSRGBColorSpace;
    aoMapRef.current = tex;
    return tex;
  }, [aoMap, textureWidth, textureHeight]);

  // Cleanup on unmount — dispose geometry, textures, and material to prevent GPU memory leaks
  useEffect(() => {
    return () => {
      if (geometryRef.current) {
        geometryRef.current.dispose();
      }
      if (textureRef.current) {
        textureRef.current.dispose();
      }
      if (normalMapRef.current) {
        normalMapRef.current.dispose();
      }
      if (aoMapRef.current) {
        aoMapRef.current.dispose();
      }
      // Dispose material on the mesh (meshPhysicalMaterial allocated by R3F declarative API)
      if (meshRef.current) {
        const mat = meshRef.current.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose());
        } else if (mat && typeof mat.dispose === "function") {
          mat.dispose();
        }
      }
    };
  }, []);

  // Subtle idle rotation
  useFrame((_, delta) => {
    if (meshRef.current) {
      meshRef.current.rotation.y += delta * 0.1;
    }
  });

  return (
    <mesh ref={meshRef} geometry={geometry} castShadow>
      <meshPhysicalMaterial
        color={texMap ? "#ffffff" : "#e8c4a0"}
        map={texMap}
        /* Normal map from FLAME geometry for wrinkle-level surface detail */
        normalMap={normalMapTex}
        normalScale={normalMapTex ? new THREE.Vector2(1.4, 1.4) : undefined}
        /* Baked ambient occlusion for cavity darkening (eye sockets, nostrils, chin) */
        aoMap={aoMapTex}
        aoMapIntensity={aoMapTex ? 1.2 : undefined}
        /* Environment lighting — boosted for eye region specular and skin reflections */
        envMapIntensity={1.2}
        /* --- SSS approximation via transmission (Team B: Material HD) --- */
        /* Subtle light transmission through thin skin areas (ears, nostrils, lips) */
        transmission={0.1}
        thickness={0.5}
        attenuationColor={new THREE.Color("#ff9977")}
        attenuationDistance={0.3}
        ior={1.4}
        /* --- Specular/roughness for realistic skin (Team B) --- */
        /* Slightly lower roughness for more specular response; real skin is ~0.5-0.7 */
        roughness={0.55}
        metalness={0.01}
        /* Skin oil layer — clearcoat simulates the thin sebum film on skin */
        clearcoat={0.2}
        clearcoatRoughness={0.25}
        /* Velvet-like skin sheen (subsurface scattering visual approximation) */
        sheen={0.35}
        sheenRoughness={0.4}
        sheenColor={new THREE.Color("#ffccaa")}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

/**
 * PostProcessingController — Adds bloom post-processing to the landing page viewport.
 * Dynamically imports PostProcessingPipeline from @morphaze/render to avoid
 * bundling the pipeline when not needed. Graceful fallback on import failure.
 */
function PostProcessingController() {
  const { gl, scene, camera } = useThree();
  const pipelineRef = useRef<any>(null);

  useEffect(() => {
    let disposed = false;

    import("@morphaze/render")
      .then(async ({ PostProcessingPipeline }) => {
        if (disposed) return;
        const pp = new PostProcessingPipeline(
          gl as unknown as THREE.WebGLRenderer,
          scene,
          camera as unknown as THREE.PerspectiveCamera,
        );
        await pp.initialize();
        await pp.enableBloom({ strength: 0.3, threshold: 0.85 });
        pipelineRef.current = pp;
      })
      .catch(() => {
        // PostProcessingPipeline not available — graceful fallback.
        console.debug("[AvatarViewport] PostProcessingPipeline not available, using default rendering");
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

/** Hook to pause rendering when the browser tab is hidden (Page Visibility API). */
function usePageVisibility() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const handleVisibility = () => {
      setVisible(!document.hidden);
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  return visible;
}

/** Ground contact shadow with proper disposal to prevent GPU memory leaks. */
function GroundShadow() {
  const meshRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    return () => {
      if (meshRef.current) {
        meshRef.current.geometry?.dispose();
        const material = meshRef.current.material;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else if (material && typeof (material as THREE.Material).dispose === "function") {
          (material as THREE.Material).dispose();
        }
      }
    };
  }, []);

  return (
    <mesh ref={meshRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.17, 0]} receiveShadow>
      <circleGeometry args={[0.15, 32]} />
      <meshStandardMaterial color="#060e20" opacity={0.5} transparent />
    </mesh>
  );
}

export default function AvatarViewport(props: AvatarViewportProps) {
  const pageVisible = usePageVisibility();

  return (
    <div style={{ width: "100%", height: "100%", borderRadius: "12px", overflow: "hidden" }}>
      <Canvas
        dpr={[1, 2]}
        frameloop={pageVisible ? "always" : "never"}
        shadows
        camera={{ position: [0, 0.08, 0.45], fov: 40, near: 0.01, far: 10 }}
        style={{ background: "linear-gradient(180deg, #0b1325 0%, #060e20 100%)" }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.1 }}
      >
        {/* Studio lighting setup (photo studio IBL approximation) */}
        <ambientLight intensity={0.4} color="#b1c4de" />
        <directionalLight
          position={[1, 2, 3]}
          intensity={1.5}
          color="#fff5ee"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-near={0.1}
          shadow-camera-far={10}
          shadow-camera-left={-1}
          shadow-camera-right={1}
          shadow-camera-top={1}
          shadow-camera-bottom={-1}
          shadow-bias={-0.001}
        />
        <directionalLight position={[-2, 1, 1]} intensity={0.6} color="#c4d4ff" />
        <directionalLight position={[0, -1, 2]} intensity={0.3} color="#ffd4b8" />
        {/* Task 3: Rim light for specular highlights on skin edges (bloom approximation) */}
        <directionalLight position={[-1, 0.5, -2]} intensity={0.4} color="#ffeedd" />
        <hemisphereLight args={["#b8c9e8", "#2d1f14", 0.5]} />
        {/* HDR IBL environment — unlocks PBR reflections on all materials.
             Custom studio HDR from public/; drei preset as fallback. */}
        <Environment files="/env/studio.hdr" preset="studio" />
        <PostProcessingController />
        <FLAMEMesh {...props} />
        <OrbitControls
          enablePan={false}
          minDistance={0.3}
          maxDistance={2.5}
          target={[0, 0.02, 0]}
          autoRotate
          autoRotateSpeed={0.8}
          enableDamping
          dampingFactor={0.08}
          zoomSpeed={0.6}
          minPolarAngle={Math.PI * 0.15}
          maxPolarAngle={Math.PI * 0.85}
        />
        {/* Ground contact shadow hint */}
        <GroundShadow />
      </Canvas>
    </div>
  );
}
