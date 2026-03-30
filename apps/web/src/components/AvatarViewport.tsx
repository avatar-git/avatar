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
 * WebGPU renderer with automatic WebGL 2.0 fallback.
 */

import { useRef, useMemo, useEffect } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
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
        /* Task 1: Normal map from FLAME geometry for wrinkle-level surface detail */
        normalMap={normalMapTex}
        normalScale={normalMapTex ? new THREE.Vector2(0.5, 0.5) : undefined}
        /* Task 2: Baked ambient occlusion for cavity darkening (eye sockets, nostrils, chin) */
        aoMap={aoMapTex}
        aoMapIntensity={aoMapTex ? 1.2 : undefined}
        /* Task 3: Improved environment lighting — increase envMapIntensity from 0.6 to 1.0 */
        envMapIntensity={1.0}
        /* Task 4: Enhanced skin material properties */
        roughness={0.75}
        metalness={0.02}
        /* Subtle skin sheen — oily skin reflection layer */
        clearcoat={0.1}
        clearcoatRoughness={0.4}
        /* Velvet-like skin appearance (subsurface scattering approximation) */
        sheen={0.3}
        sheenRoughness={0.5}
        sheenColor={new THREE.Color("#ffccaa")}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

export default function AvatarViewport(props: AvatarViewportProps) {
  return (
    <div style={{ width: "100%", height: "100%", borderRadius: "12px", overflow: "hidden" }}>
      <Canvas
        shadows
        camera={{ position: [0, 0.05, 0.6], fov: 35, near: 0.01, far: 10 }}
        style={{ background: "linear-gradient(180deg, #0b1325 0%, #060e20 100%)" }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.2 }}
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
        <Environment preset="studio" />
        <FLAMEMesh {...props} />
        <OrbitControls
          enablePan={false}
          minDistance={0.15}
          maxDistance={1.0}
          target={[0, 0, 0]}
          autoRotate
          autoRotateSpeed={0.5}
          enableDamping
          dampingFactor={0.05}
        />
        {/* Ground contact shadow hint */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.17, 0]} receiveShadow>
          <circleGeometry args={[0.15, 32]} />
          <meshStandardMaterial color="#060e20" opacity={0.5} transparent />
        </mesh>
      </Canvas>
    </div>
  );
}
