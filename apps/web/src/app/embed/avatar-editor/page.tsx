"use client";

import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

/**
 * Embeddable Avatar Editor Page
 *
 * This page is loaded inside an iframe by SDK consumers.
 * Communication with parent window via postMessage protocol.
 *
 * URL: https://avatar.vercel.app/embed/avatar-editor
 * Query params:
 *   ?headless=true  — hide built-in UI (for custom SDK UI)
 */

type EditorState = "idle" | "loading" | "ready" | "error";

export default function EmbedAvatarEditor() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const modelRef = useRef<THREE.Group | null>(null);
  const frameIdRef = useRef<number>(0);

  const [state, setState] = useState<EditorState>("idle");
  const [errorMsg, setErrorMsg] = useState("");

  // ── Compute parent origin once for inbound message validation ────
  const parentOrigin = useMemo(() => {
    try {
      return document.referrer ? new URL(document.referrer).origin : null;
    } catch { return null; }
  }, []);

  // ── Notify parent ─────────────────────────────────────────────────
  const notifyParent = useCallback((eventName: string, data: unknown) => {
    const targetOrigin = document.referrer ? new URL(document.referrer).origin : "*";
    window.parent.postMessage(
      { source: "morphaze-avatar-sdk", eventName, data },
      targetOrigin
    );
  }, []);

  // ── Auto-frame camera to model bounding box ──────────────────────
  const frameCameraToModel = useCallback((object: THREE.Object3D) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    const box = new THREE.Box3().setFromObject(object);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    const fov = camera.fov * (Math.PI / 180);
    const distance = maxDim / (2 * Math.tan(fov / 2)) * 1.5;

    camera.position.set(center.x, center.y, center.z + distance);
    camera.lookAt(center);
    controls.target.copy(center);
    controls.update();
  }, []);

  // ── Load avatar GLB ───────────────────────────────────────────────
  const loadAvatar = useCallback(
    (glbUrl: string) => {
      const scene = sceneRef.current;
      if (!scene) return;

      // Remove previous model
      if (modelRef.current) {
        scene.remove(modelRef.current);
        modelRef.current = null;
      }

      setState("loading");
      notifyParent("avatar.loading", { url: glbUrl });

      const loader = new GLTFLoader();
      loader.load(
        glbUrl,
        (gltf) => {
          const model = gltf.scene;
          scene.add(model);
          modelRef.current = model;
          frameCameraToModel(model);
          setState("ready");
          notifyParent("avatar.loaded", { url: glbUrl });
        },
        undefined,
        (err) => {
          const msg = err instanceof Error ? err.message : "Failed to load GLB";
          setState("error");
          setErrorMsg(msg);
          notifyParent("avatar.error", { error: msg });
        }
      );
    },
    [frameCameraToModel, notifyParent]
  );

  // ── Export avatar ─────────────────────────────────────────────────
  const handleExport = useCallback(() => {
    const model = modelRef.current;
    if (!model) {
      notifyParent("avatar.exported", { url: "", avatarId: "", sizeBytes: 0 });
      return;
    }

    const exporter = new GLTFExporter();
    exporter.parse(
      model,
      (result) => {
        const blob = result instanceof ArrayBuffer
          ? new Blob([result], { type: "model/gltf-binary" })
          : new Blob([JSON.stringify(result)], { type: "application/json" });

        const reader = new FileReader();
        reader.onloadend = () => {
          notifyParent("avatar.exported", {
            url: reader.result as string,
            avatarId: crypto.randomUUID(),
            sizeBytes: blob.size,
          });
        };
        reader.readAsDataURL(blob);
      },
      (err) => {
        notifyParent("avatar.error", {
          error: err instanceof Error ? err.message : "Export failed",
        });
      },
      { binary: true }
    );
  }, [notifyParent]);

  // ── Initialize Three.js scene ─────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0a0a);
    sceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(
      45,
      canvas.clientWidth / canvas.clientHeight,
      0.01,
      100
    );
    camera.position.set(0, 1.5, 2.5);
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    rendererRef.current = renderer;

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(2, 3, 4);
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0xb0c4ff, 0.4);
    fillLight.position.set(-2, 1, -2);
    scene.add(fillLight);

    // Controls
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.5;
    controls.maxDistance = 10;
    controls.target.set(0, 1.2, 0);
    controls.update();
    controlsRef.current = controls;

    // Render loop
    const animate = () => {
      frameIdRef.current = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // Resize handler
    const onResize = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(frameIdRef.current);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // ── PostMessage listener ──────────────────────────────────────────
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      // Validate origin: only accept messages from the parent that loaded this iframe
      if (parentOrigin && event.origin !== parentOrigin) return;

      const data = event.data;
      if (data?.source !== "morphaze-avatar-sdk-parent") return;

      switch (data.type) {
        case "load-avatar":
          if (data.url) loadAvatar(data.url);
          break;
        case "trigger-export":
          handleExport();
          break;
        case "set-expression":
          // Future: apply morph targets
          break;
        case "set-hair-color":
          // Future: update hair shader
          break;
      }
    };
    window.addEventListener("message", handler);

    // Notify parent that editor is loaded
    notifyParent("editor.loaded", undefined);

    return () => window.removeEventListener("message", handler);
  }, [loadAvatar, handleExport, notifyParent]);

  // ── UI ────────────────────────────────────────────────────────────
  return (
    <div style={{ width: "100vw", height: "100vh", background: "#0a0a0a", overflow: "hidden", position: "relative" }}>
      <canvas
        ref={canvasRef}
        style={{ width: "100%", height: "100%", display: "block" }}
      />
      {state === "loading" && (
        <div style={overlayStyle}>
          <div style={spinnerStyle} />
          <span style={{ color: "#aaa", marginTop: 12 }}>Loading avatar...</span>
        </div>
      )}
      {state === "idle" && (
        <div style={overlayStyle}>
          <span style={{ color: "#666" }}>Waiting for avatar data...</span>
        </div>
      )}
      {state === "error" && (
        <div style={overlayStyle}>
          <span style={{ color: "#e55" }}>Error: {errorMsg}</span>
        </div>
      )}
    </div>
  );
}

const overlayStyle: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  pointerEvents: "none",
};

const spinnerStyle: React.CSSProperties = {
  width: 32,
  height: 32,
  border: "3px solid #333",
  borderTopColor: "#888",
  borderRadius: "50%",
  animation: "spin 0.8s linear infinite",
};
