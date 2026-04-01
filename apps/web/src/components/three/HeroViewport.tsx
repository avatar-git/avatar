"use client";

import { useRef, useMemo } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, ContactShadows } from "@react-three/drei";
import * as THREE from "three";

/* ────────────────────────────────────────────
   Stylized head mesh — placeholder geometry
   until a real GLB model is loaded.
   Uses a sphere + subtle vertex displacement
   to suggest facial topology.
   ──────────────────────────────────────────── */

interface HeadMeshProps {
  jaw: number;
  cheeks: number;
  brow: number;
}

function HeadMesh({ jaw, cheeks, brow }: HeadMeshProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const baseGeo = useMemo(() => {
    const geo = new THREE.SphereGeometry(1, 64, 64);
    // Slight oval stretch for head proportions
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const x = pos.getX(i);
      const z = pos.getZ(i);
      // Elongate vertically
      pos.setY(i, y * 1.25);
      // Narrow chin area
      if (y < -0.3) {
        const chinFactor = 1 - Math.abs(y + 0.3) * 0.3;
        pos.setX(i, x * Math.max(0.6, chinFactor));
        pos.setZ(i, z * Math.max(0.7, chinFactor));
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }, []);

  // Apply morph sliders to geometry each frame
  useFrame(() => {
    if (!meshRef.current) return;
    const geo = meshRef.current.geometry as THREE.SphereGeometry;
    const pos = geo.attributes.position;
    const basePos = baseGeo.attributes.position;

    for (let i = 0; i < pos.count; i++) {
      let x = basePos.getX(i);
      let y = basePos.getY(i);
      let z = basePos.getZ(i);

      // Jaw: open lower face
      if (y < -0.5) {
        y -= jaw * 0.15 * Math.abs(y + 0.5);
      }

      // Cheeks: widen mid-face
      if (y > -0.3 && y < 0.3) {
        const chk = cheeks * 0.08;
        x *= 1 + chk;
        z *= 1 + chk * 0.5;
      }

      // Brow: raise upper region
      if (y > 0.6) {
        y += brow * 0.1 * (y - 0.6);
      }

      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  });

  return (
    <mesh ref={meshRef} geometry={baseGeo.clone()} castShadow position={[0, 0.1, 0]}>
      <meshStandardMaterial
        color="#e8e4df"
        roughness={0.45}
        metalness={0.02}
        envMapIntensity={0.8}
      />
    </mesh>
  );
}

/* ────────────────────────────────────────────
   Pointer-following rotation wrapper
   ──────────────────────────────────────────── */

function PointerRotation({ children }: { children: React.ReactNode }) {
  const groupRef = useRef<THREE.Group>(null);
  const { pointer } = useThree();

  useFrame(() => {
    if (!groupRef.current) return;
    const targetY = pointer.x * 0.3;
    const targetX = -pointer.y * 0.15;
    groupRef.current.rotation.y = THREE.MathUtils.lerp(
      groupRef.current.rotation.y,
      targetY,
      0.05
    );
    groupRef.current.rotation.x = THREE.MathUtils.lerp(
      groupRef.current.rotation.x,
      targetX,
      0.05
    );
  });

  return <group ref={groupRef}>{children}</group>;
}

/* ────────────────────────────────────────────
   Slow auto-rotate when idle
   ──────────────────────────────────────────── */

function AutoRotate({ children }: { children: React.ReactNode }) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    groupRef.current.rotation.y += 0.001;
  });

  return <group ref={groupRef}>{children}</group>;
}

/* ────────────────────────────────────────────
   Exported Canvas component
   ──────────────────────────────────────────── */

interface HeroViewportProps {
  jaw?: number;
  cheeks?: number;
  brow?: number;
}

export default function HeroViewport({
  jaw = 0,
  cheeks = 0,
  brow = 0,
}: HeroViewportProps) {
  return (
    <Canvas
      camera={{ position: [0, 0.2, 3.2], fov: 35 }}
      gl={{ antialias: true, alpha: false }}
      style={{ background: "#FFFFFF" }}
      dpr={[1, 2]}
    >
      {/* 3-point studio lighting */}
      {/* Key light */}
      <directionalLight position={[3, 4, 5]} intensity={1.2} color="#ffffff" />
      {/* Fill light */}
      <directionalLight
        position={[-3, 2, 3]}
        intensity={0.5}
        color="#f0f0ff"
      />
      {/* Rim light */}
      <directionalLight
        position={[0, 3, -4]}
        intensity={0.8}
        color="#ffffff"
      />
      <ambientLight intensity={0.3} />

      <PointerRotation>
        <AutoRotate>
          <HeadMesh jaw={jaw} cheeks={cheeks} brow={brow} />
        </AutoRotate>
      </PointerRotation>

      <ContactShadows
        position={[0, -1.15, 0]}
        opacity={0.15}
        scale={5}
        blur={2.5}
        far={4}
      />

      <Environment files="/env/studio.hdr" />
    </Canvas>
  );
}
