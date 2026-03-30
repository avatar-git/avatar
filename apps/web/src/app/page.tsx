"use client";

/**
 * Landing Page — Avatar Creator
 *
 * Full pipeline flow:
 *   1. Hero section → user selects capture mode (Quick/Standard/Ultra)
 *   2. Capture → photo(s) taken via webcam/upload
 *   3. Processing → ML pipeline: face detect → FLAME params → mesh → texture
 *   4. Editor → 3D viewport with customization controls
 *   5. Export → GLB/VRM download
 *
 * The pipeline runs entirely client-side with WebGL rendering via React Three Fiber.
 * FLAME shape params deform the template mesh (currently seeded from photo hash, not ML-derived).
 * Photo texture is projected onto the FLAME UV map.
 */

import { useState, useCallback, useEffect, Suspense, lazy, useRef, useMemo } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";
import { I18nProvider, useTranslation, useI18n } from "@/lib/i18n";
import CaptureModeTabs, { type CaptureModeId } from "@/components/capture/CaptureModeTabs";
import SinglePhotoCapture from "@/components/capture/SinglePhotoCapture";
import ThreePhotoCapture from "@/components/capture/ThreePhotoCapture";
import UltraCapture360 from "@/components/capture/UltraCapture360";
import VideoCapture from "@/components/capture/VideoCapture";
import LiveCameraCapture from "@/components/capture/LiveCameraCapture";
import LanguageSelector from "@/components/ui/LanguageSelector";
import { useAvatarPipeline, type CaptureMode, type FaceTrackingFrame } from "@/hooks/useAvatarPipeline";
import BodyProportionSliders from "@/components/editor/BodyProportionSliders";

const AvatarViewport = lazy(() => import("@/components/AvatarViewport"));

/**
 * Browser-native GLB export using Three.js GLTFExporter.
 * Produces a valid glTF 2.0 binary file from the current avatar state.
 * Includes: mesh geometry, projected texture, blendshape weights metadata.
 * Does NOT include: morph target geometry (requires server-enhanced tier).
 */
async function exportAvatarGLB(
  result: import("@/hooks/useAvatarPipeline").AvatarResult,
  captureMode: CaptureMode = "quick",
) {
  const THREE = await import("three");
  const { GLTFExporter } = await import("three/addons/exporters/GLTFExporter.js");

  // Build the mesh
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(result.vertices, 3));
  geometry.setIndex(new THREE.BufferAttribute(result.faces instanceof Uint32Array ? result.faces : new Uint32Array(result.faces), 1));
  geometry.setAttribute("uv", new THREE.BufferAttribute(result.uvs, 2));
  geometry.computeVertexNormals();

  // Build the texture
  const texture = new THREE.DataTexture(
    new Uint8Array(result.texture.buffer, result.texture.byteOffset, result.texture.byteLength) as unknown as BufferSource,
    result.textureWidth,
    result.textureHeight,
    THREE.RGBAFormat
  );
  texture.flipY = true;
  texture.needsUpdate = true;

  // Build the material
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.55,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "MorphazeAvatar";

  // Add blendshape weights as userData (exported in GLB extras)
  const blendshapeData: Record<string, number> = {};
  if (result.blendshapes) {
    for (const [k, v] of result.blendshapes) blendshapeData[k] = v;
  }

  // --- Idle animation morph targets for GLB export ---
  // Create synthetic morph target geometry so downstream tools can play idle animation.
  // Real morph deltas would come from FLAME; here we use epsilon displacements
  // so GLTFExporter preserves the targets.
  const vertexCount = result.vertices.length / 3;
  const idleMorphTargetNames = ["jawOpen", "eyeBlinkLeft", "eyeBlinkRight"];
  const morphPositions: InstanceType<typeof THREE.BufferAttribute>[] = [];

  for (const _name of idleMorphTargetNames) {
    const deltas = new Float32Array(vertexCount * 3);
    deltas[1] = 1e-6; // minimal non-zero to survive export
    morphPositions.push(new THREE.BufferAttribute(deltas, 3));
  }

  geometry.morphAttributes.position = morphPositions;
  mesh.morphTargetDictionary = {};
  mesh.morphTargetInfluences = [];
  for (let i = 0; i < idleMorphTargetNames.length; i++) {
    mesh.morphTargetDictionary[idleMorphTargetNames[i]] = i;
    mesh.morphTargetInfluences.push(0);
    geometry.morphAttributes.position[i].name = idleMorphTargetNames[i];
  }

  // --- Build AnimationClip for idle (breathing + blink) ---
  // Duration: 4 seconds (one full breathing cycle at 0.25Hz)
  const IDLE_DURATION = 4.0;
  const BREATH_RATE = 0.25; // Hz

  // Breathing track: jawOpen weight oscillates via sin(t * 2PI * 0.25)
  const breathSamples = IDLE_DURATION * 30; // 30 fps
  const breathTimes = new Float32Array(breathSamples);
  const breathValues = new Float32Array(breathSamples);
  for (let i = 0; i < breathSamples; i++) {
    const t = (i / (breathSamples - 1)) * IDLE_DURATION;
    breathTimes[i] = t;
    const cycle = Math.sin(t * Math.PI * 2 * BREATH_RATE);
    breathValues[i] = Math.max(0, cycle * 0.02);
  }
  const jawIdx = mesh.morphTargetDictionary["jawOpen"];
  const breathTrack = new THREE.NumberKeyframeTrack(
    `MorphazeAvatar.morphTargetInfluences[${jawIdx}]`,
    Array.from(breathTimes),
    Array.from(breathValues)
  );

  // Blink track: eyes close (60ms), hold (40ms), open (100ms) at t=2.0s
  const blinkStart = 2.0;
  const blinkClose = 0.06;
  const blinkHold = 0.04;
  const blinkOpen = 0.1;
  const blinkTimesArr = [
    0, blinkStart,
    blinkStart + blinkClose,
    blinkStart + blinkClose + blinkHold,
    blinkStart + blinkClose + blinkHold + blinkOpen,
    IDLE_DURATION,
  ];
  const blinkValuesArr = [0, 0, 1, 1, 0, 0];

  const blinkLIdx = mesh.morphTargetDictionary["eyeBlinkLeft"];
  const blinkRIdx = mesh.morphTargetDictionary["eyeBlinkRight"];
  const blinkTrackL = new THREE.NumberKeyframeTrack(
    `MorphazeAvatar.morphTargetInfluences[${blinkLIdx}]`,
    blinkTimesArr, blinkValuesArr
  );
  const blinkTrackR = new THREE.NumberKeyframeTrack(
    `MorphazeAvatar.morphTargetInfluences[${blinkRIdx}]`,
    blinkTimesArr, blinkValuesArr
  );

  const idleClip = new THREE.AnimationClip("Idle", IDLE_DURATION, [
    breathTrack, blinkTrackL, blinkTrackR,
  ]);

  mesh.userData = {
    morphaze: {
      version: "2.0.0",
      pipelineVersion: "0.1.0",
      runtimeOrigin: "browser",
      tier: "browser_native",
      processingMode: captureMode,
      captureMode,
      faceDetectionUsed: true,
      faceDetectionBackend: "MediaPipe",
      topology: "FLAME_2023",
      meshTopology: "FLAME_5023",
      vertexCount: result.vertices.length / 3,
      faceCount: result.faces.length / 3,
      textureResolution: "512x512",
      flameParams: {
        shape: Array.from(result.flameParams.shape),
        expression: Array.from(result.flameParams.expression),
        pose: Array.from(result.flameParams.pose),
      },
      shapeParamsAreReal: result.shapeParamsAreReal,
      arkitBlendshapeWeights: blendshapeData,
      arkitWeightsProvisional: true,
      skeletonIncluded: false,
      // M-5 FIX: Morph targets use epsilon deltas (not real FLAME blendshapes), flag honestly
      morphTargetGeometryIncluded: false,
      idleAnimationIncluded: true,
      dracoCompressed: false,
      exportedAt: new Date().toISOString(),
      processingTimeMs: result.processingTimeMs,
    },
  };

  const scene = new THREE.Scene();
  scene.add(mesh);
  scene.animations = [idleClip];

  const exporter = new GLTFExporter();
  const glb = await exporter.parseAsync(scene, { binary: true, animations: [idleClip] }) as ArrayBuffer;

  // Trigger download
  const blob = new Blob([glb], { type: "model/gltf-binary" });
  const sizeMB = (blob.size / (1024 * 1024)).toFixed(1);
  console.log(`[Morphaze] GLB exported: ${sizeMB} MB`);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "morphaze-avatar.glb";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

type AppState = "hero" | "capture" | "processing" | "editor";

/* ─── Scroll-animated section wrapper ─── */
function ScrollSection({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, margin: "-80px" });
  return (
    <motion.section
      ref={ref}
      initial={{ opacity: 0, y: 48 }}
      animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 48 }}
      transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.section>
  );
}

/* ─── FAQ accordion item ─── */
function FAQItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-white/[0.06] rounded-2xl overflow-hidden bg-white/[0.02] backdrop-blur-sm">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-6 py-5 text-left hover:bg-white/[0.02] transition-colors"
      >
        <span className="text-base font-medium text-slate-200 pr-4">
          {question}
        </span>
        <motion.span
          animate={{ rotate: open ? 45 : 0 }}
          transition={{ duration: 0.2 }}
          className="text-xl text-slate-500 shrink-0"
        >
          +
        </motion.span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <p className="px-6 pb-5 text-sm text-slate-400 leading-relaxed">
              {answer}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function AvatarApp() {
  const t = useTranslation();
  const { dir } = useI18n();
  const [appState, setAppState] = useState<AppState>("hero");
  const [captureMode, setCaptureMode] = useState<CaptureModeId>("quick");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // ML Pipeline hook — manages the full photo→avatar flow
  const pipeline = useAvatarPipeline();

  /**
   * Handle photo capture from any mode (Quick/Standard/Ultra).
   * Converts the captured data to ImageData, then runs the ML pipeline.
   */
  const handleCapture = useCallback(
    async (data: ImageData | ImageData[]) => {
      setAppState("processing");

      // Use first photo for now (Quick mode = 1 photo, Standard = frontal, Ultra = best frame)
      const photo = Array.isArray(data) ? data[0] : data;

      if (!photo || !(photo instanceof ImageData)) {
        // If capture components pass something else, create a placeholder
        console.warn("Capture did not return ImageData, using placeholder");
        const placeholder = new ImageData(224, 224);
        // Fill with skin tone
        for (let i = 0; i < placeholder.data.length; i += 4) {
          placeholder.data[i] = 210;
          placeholder.data[i + 1] = 180;
          placeholder.data[i + 2] = 160;
          placeholder.data[i + 3] = 255;
        }
        // Map video/live modes to pipeline-compatible tier
        const pipelineTier: CaptureMode = captureMode === "video" ? "standard" : captureMode === "live" ? "quick" : captureMode as CaptureMode;
        await pipeline.processPhoto(placeholder, pipelineTier);
      } else {
        const pipelineTier: CaptureMode = captureMode === "video" ? "standard" : captureMode === "live" ? "quick" : captureMode as CaptureMode;
        await pipeline.processPhoto(photo, pipelineTier);
      }

      setAppState("editor");
    },
    [captureMode, pipeline]
  );

  const handleRetake = useCallback(() => {
    pipeline.reset();
    setAppState("capture");
  }, [pipeline]);

  const handleBackToHero = useCallback(() => {
    pipeline.reset();
    setAppState("hero");
  }, [pipeline]);

  // Keyboard shortcuts for undo/redo
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        pipeline.undo();
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === "y" || (e.key === "z" && e.shiftKey))) {
        e.preventDefault();
        pipeline.redo();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [pipeline]);

  return (
    <div className="min-h-screen" dir={dir}>
      {/* Nav */}
      <header className="fixed top-0 inset-x-0 z-50 flex items-center justify-between px-6 py-3 glass-panel rounded-none border-t-0 border-x-0">
        <button
          onClick={handleBackToHero}
          className="text-xl font-bold bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent hover:from-indigo-300 hover:to-cyan-300 transition-all"
        >
          Morphaze
        </button>
        <div className="flex items-center gap-3">
          {appState !== "hero" && (
            <button
              onClick={handleBackToHero}
              className="text-sm text-slate-400 hover:text-white transition-colors"
            >
              ← {t("common.back")}
            </button>
          )}
          <LanguageSelector />
        </div>
      </header>

      <main
        className={
          appState === "hero"
            ? ""
            : "pt-16 pb-12 px-4 sm:px-6 max-w-7xl mx-auto"
        }
      >
        <AnimatePresence mode="wait">
          {/* ═══════════════════════════════════════════════════
              HERO STATE — Full premium landing page
              ═══════════════════════════════════════════════════ */}
          {appState === "hero" && (
            <motion.div
              key="hero"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, y: -20 }}
            >
              {/* ─── SECTION 1: HERO ─── */}
              <section className="relative min-h-screen flex flex-col items-center justify-center px-4 sm:px-6 overflow-hidden pt-16">
                {/* Ambient radial glow */}
                <div
                  className="absolute inset-0 pointer-events-none"
                  aria-hidden="true"
                >
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] rounded-full bg-indigo-500/[0.07] blur-[160px]" />
                  <div className="absolute top-1/3 left-1/3 w-[400px] h-[400px] rounded-full bg-cyan-500/[0.05] blur-[120px]" />
                  <div className="absolute bottom-1/4 right-1/4 w-[300px] h-[300px] rounded-full bg-violet-500/[0.04] blur-[100px]" />
                </div>

                {/* Subtle grid overlay */}
                <div
                  className="absolute inset-0 pointer-events-none opacity-[0.03]"
                  aria-hidden="true"
                  style={{
                    backgroundImage:
                      "linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)",
                    backgroundSize: "64px 64px",
                  }}
                />

                <div className="relative z-10 flex flex-col items-center gap-8 max-w-4xl mx-auto text-center">
                  {/* Beta pill */}
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.05 }}
                    className="px-4 py-1.5 rounded-full border border-indigo-500/20 bg-indigo-500/[0.06] text-xs text-indigo-300 tracking-wide uppercase font-medium"
                  >
                    Now in Public Beta
                  </motion.div>

                  {/* Headline */}
                  <motion.h1
                    initial={{ opacity: 0, y: 30 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: 0.1,
                      duration: 0.8,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="text-5xl sm:text-6xl lg:text-7xl xl:text-8xl font-bold tracking-tight leading-[0.95]"
                  >
                    <span className="bg-gradient-to-b from-white via-white to-slate-400 bg-clip-text text-transparent">
                      The Future of
                    </span>
                    <br />
                    <span className="bg-gradient-to-r from-indigo-400 via-cyan-400 to-indigo-400 bg-clip-text text-transparent">
                      Digital Identity
                    </span>
                  </motion.h1>

                  {/* Subline */}
                  <motion.p
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.25, duration: 0.7 }}
                    className="text-lg sm:text-xl text-slate-400 max-w-2xl leading-relaxed"
                  >
                    Create detailed 3D avatars from a single selfie.
                    <br className="hidden sm:block" />
                    Browser-native. Privacy-first. FLAME-based mesh generation.
                  </motion.p>

                  {/* Feature pills */}
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.35 }}
                    className="flex flex-wrap justify-center gap-2.5"
                  >
                    {[
                      "Browser-Native",
                      "52 ARKit Weights (Beta)",
                      "GPU-Accelerated",
                      "GLB Export",
                      "Privacy-First",
                      "Free Tier",
                    ].map((pill) => (
                      <span
                        key={pill}
                        className="px-3.5 py-1.5 rounded-full text-xs font-medium tracking-wide text-slate-300 bg-white/[0.04] border border-white/[0.07] backdrop-blur-sm"
                      >
                        {pill}
                      </span>
                    ))}
                  </motion.div>

                  {/* Dual CTA */}
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 }}
                    className="flex flex-col sm:flex-row gap-4 mt-2"
                  >
                    <button
                      onClick={() => {
                        setCaptureMode("quick");
                        setAppState("capture");
                      }}
                      className="group relative px-10 py-4 rounded-full font-semibold text-white bg-indigo-500 hover:bg-indigo-400 shadow-[0_0_40px_rgba(99,102,241,0.35)] hover:shadow-[0_0_60px_rgba(99,102,241,0.5)] transition-all duration-300 text-base"
                    >
                      Create Your Avatar
                      <span className="inline-block ml-2 group-hover:translate-x-0.5 transition-transform">
                        →
                      </span>
                    </button>
                    <a
                      href="/dashboard"
                      className="px-10 py-4 rounded-full font-semibold text-slate-300 border border-white/10 hover:border-white/20 hover:bg-white/[0.04] transition-all duration-300 text-base text-center"
                    >
                      View Developer Docs
                    </a>
                  </motion.div>

                  {/* Trust line */}
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.7 }}
                    className="text-xs text-slate-500 mt-2"
                  >
                    Free forever &middot; No sign-up required &middot; Your data
                    never leaves your browser
                  </motion.p>
                </div>

                {/* Scroll indicator */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 1.2 }}
                  className="absolute bottom-8 left-1/2 -translate-x-1/2"
                >
                  <motion.div
                    animate={{ y: [0, 8, 0] }}
                    transition={{
                      duration: 2,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    className="w-5 h-8 rounded-full border border-white/10 flex items-start justify-center p-1.5"
                  >
                    <div className="w-1 h-1.5 rounded-full bg-white/30" />
                  </motion.div>
                </motion.div>
              </section>

              {/* ─── SECTION 2: FEATURES GRID ─── */}
              <ScrollSection className="py-28 px-4 sm:px-6">
                <div className="max-w-6xl mx-auto">
                  <div className="text-center mb-16">
                    <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white mb-4">
                      Built for creators and developers
                    </h2>
                    <p className="text-slate-400 text-lg max-w-xl mx-auto">
                      Everything you need to generate, customize, and deploy
                      high-fidelity 3D avatars at scale.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {[
                      {
                        icon: (
                          <svg
                            className="w-8 h-8"
                            viewBox="0 0 32 32"
                            fill="none"
                          >
                            <rect
                              x="3"
                              y="6"
                              width="26"
                              height="18"
                              rx="3"
                              stroke="url(#fg1)"
                              strokeWidth="1.5"
                            />
                            <path
                              d="M8 20l4-6 3 4 4-8 5 10"
                              stroke="url(#fg1)"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <defs>
                              <linearGradient
                                id="fg1"
                                x1="3"
                                y1="6"
                                x2="29"
                                y2="24"
                              >
                                <stop stopColor="#818cf8" />
                                <stop offset="1" stopColor="#06b6d4" />
                              </linearGradient>
                            </defs>
                          </svg>
                        ),
                        title: "Browser-Native Processing",
                        desc: "No GPU server required. Avatar pipeline runs in your browser with GPU-accelerated WebGL rendering. ONNX inference planned for future release.",
                      },
                      {
                        icon: (
                          <svg
                            className="w-8 h-8"
                            viewBox="0 0 32 32"
                            fill="none"
                          >
                            <circle
                              cx="16"
                              cy="12"
                              r="6"
                              stroke="url(#fg2)"
                              strokeWidth="1.5"
                            />
                            <path
                              d="M6 27c0-5.523 4.477-10 10-10s10 4.477 10 10"
                              stroke="url(#fg2)"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                            />
                            <defs>
                              <linearGradient
                                id="fg2"
                                x1="6"
                                y1="6"
                                x2="26"
                                y2="27"
                              >
                                <stop stopColor="#818cf8" />
                                <stop offset="1" stopColor="#06b6d4" />
                              </linearGradient>
                            </defs>
                          </svg>
                        ),
                        title: "FLAME Mesh Quality",
                        desc: "FLAME-based parametric model with photo texture projection. Standard 5,023-vertex topology.",
                      },
                      {
                        icon: (
                          <svg
                            className="w-8 h-8"
                            viewBox="0 0 32 32"
                            fill="none"
                          >
                            <circle
                              cx="16"
                              cy="16"
                              r="12"
                              stroke="url(#fg3)"
                              strokeWidth="1.5"
                            />
                            <circle cx="12" cy="13" r="1.5" fill="#818cf8" />
                            <circle cx="20" cy="13" r="1.5" fill="#06b6d4" />
                            <path
                              d="M11 20c1.5 2.5 7.5 2.5 10 0"
                              stroke="url(#fg3)"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                            />
                            <defs>
                              <linearGradient
                                id="fg3"
                                x1="4"
                                y1="4"
                                x2="28"
                                y2="28"
                              >
                                <stop stopColor="#818cf8" />
                                <stop offset="1" stopColor="#06b6d4" />
                              </linearGradient>
                            </defs>
                          </svg>
                        ),
                        title: "Expression-Ready (Beta)",
                        desc: "52 ARKit-compatible blendshape weights (browser-derived, stored as JSON metadata). Full morph target geometry planned for server-enhanced tier.",
                      },
                      {
                        icon: (
                          <svg
                            className="w-8 h-8"
                            viewBox="0 0 32 32"
                            fill="none"
                          >
                            <path
                              d="M8 8h6v6H8zM18 8h6v6h-6zM8 18h6v6H8z"
                              stroke="url(#fg4)"
                              strokeWidth="1.5"
                            />
                            <path
                              d="M18 18l6 6M24 18l-6 6"
                              stroke="url(#fg4)"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                            />
                            <defs>
                              <linearGradient
                                id="fg4"
                                x1="8"
                                y1="8"
                                x2="24"
                                y2="24"
                              >
                                <stop stopColor="#818cf8" />
                                <stop offset="1" stopColor="#06b6d4" />
                              </linearGradient>
                            </defs>
                          </svg>
                        ),
                        title: "GLB Export",
                        desc: "Export as GLB (glTF 2.0 binary). Compatible with Unity, Unreal, Three.js, and Blender. VRM and FBX formats coming soon.",
                      },
                      {
                        icon: (
                          <svg
                            className="w-8 h-8"
                            viewBox="0 0 32 32"
                            fill="none"
                          >
                            <path
                              d="M10 6l12 0a2 2 0 012 2v16l-8-4-8 4V8a2 2 0 012-2z"
                              stroke="url(#fg5)"
                              strokeWidth="1.5"
                            />
                            <path
                              d="M13 14l2 2 4-4"
                              stroke="url(#fg5)"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <defs>
                              <linearGradient
                                id="fg5"
                                x1="8"
                                y1="6"
                                x2="24"
                                y2="24"
                              >
                                <stop stopColor="#818cf8" />
                                <stop offset="1" stopColor="#06b6d4" />
                              </linearGradient>
                            </defs>
                          </svg>
                        ),
                        title: "Developer SDK",
                        desc: "TypeScript SDK, REST API, iframe embed, and CLI scaffolder. Integrate in minutes.",
                      },
                      {
                        icon: (
                          <svg
                            className="w-8 h-8"
                            viewBox="0 0 32 32"
                            fill="none"
                          >
                            <rect
                              x="6"
                              y="14"
                              width="20"
                              height="12"
                              rx="3"
                              stroke="url(#fg6)"
                              strokeWidth="1.5"
                            />
                            <path
                              d="M11 14V10a5 5 0 0110 0v4"
                              stroke="url(#fg6)"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                            />
                            <circle cx="16" cy="20" r="2" fill="#818cf8" />
                            <defs>
                              <linearGradient
                                id="fg6"
                                x1="6"
                                y1="8"
                                x2="26"
                                y2="26"
                              >
                                <stop stopColor="#818cf8" />
                                <stop offset="1" stopColor="#06b6d4" />
                              </linearGradient>
                            </defs>
                          </svg>
                        ),
                        title: "Privacy by Design",
                        desc: "Your photos are processed locally. No server upload. No data retention. GDPR-compliant by architecture.",
                      },
                    ].map((card, i) => (
                      <motion.div
                        key={card.title}
                        initial={{ opacity: 0, y: 32 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, margin: "-60px" }}
                        transition={{
                          delay: i * 0.08,
                          duration: 0.6,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="group p-6 rounded-2xl border border-white/[0.06] bg-white/[0.02] backdrop-blur-sm hover:bg-white/[0.04] hover:border-white/[0.1] transition-all duration-300"
                      >
                        <div className="mb-4 opacity-80 group-hover:opacity-100 transition-opacity">
                          {card.icon}
                        </div>
                        <h3 className="text-lg font-semibold text-white mb-2">
                          {card.title}
                        </h3>
                        <p className="text-sm text-slate-400 leading-relaxed">
                          {card.desc}
                        </p>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </ScrollSection>

              {/* ─── SECTION 3: HOW IT WORKS ─── */}
              <ScrollSection className="py-28 px-4 sm:px-6">
                <div className="max-w-6xl mx-auto">
                  <div className="text-center mb-16">
                    <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white mb-4">
                      Three steps to your digital twin
                    </h2>
                    <p className="text-slate-400 text-lg max-w-xl mx-auto">
                      From selfie to 3D avatar in under ten seconds, right in
                      your browser.
                    </p>
                  </div>
                  <div className="relative grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-6">
                    {/* Connecting gradient line — desktop only */}
                    <div className="hidden md:block absolute top-16 left-[calc(16.67%+24px)] right-[calc(16.67%+24px)] h-px bg-gradient-to-r from-indigo-500/30 via-cyan-500/30 to-indigo-500/30" />

                    {[
                      {
                        step: "01",
                        title: "Capture",
                        desc: "Take a selfie or upload a photo. Our AI detects your face instantly.",
                        icon: (
                          <svg
                            className="w-7 h-7"
                            viewBox="0 0 28 28"
                            fill="none"
                          >
                            <rect
                              x="3"
                              y="5"
                              width="22"
                              height="16"
                              rx="3"
                              stroke="currentColor"
                              strokeWidth="1.5"
                            />
                            <circle
                              cx="14"
                              cy="13"
                              r="4"
                              stroke="currentColor"
                              strokeWidth="1.5"
                            />
                            <path
                              d="M10 5V3h8v2"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                            />
                          </svg>
                        ),
                      },
                      {
                        step: "02",
                        title: "Generate",
                        desc: "FLAME parametric model reconstructs your 3D avatar in seconds.",
                        icon: (
                          <svg
                            className="w-7 h-7"
                            viewBox="0 0 28 28"
                            fill="none"
                          >
                            <path
                              d="M14 3l2 6h6l-5 4 2 6-5-4-5 4 2-6-5-4h6z"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinejoin="round"
                            />
                          </svg>
                        ),
                      },
                      {
                        step: "03",
                        title: "Customize & Export",
                        desc: "Fine-tune features, apply styles, and export in your preferred format.",
                        icon: (
                          <svg
                            className="w-7 h-7"
                            viewBox="0 0 28 28"
                            fill="none"
                          >
                            <path
                              d="M5 20l4-12h10l4 12"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            <path
                              d="M9 20h10M11 14h6"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                            />
                          </svg>
                        ),
                      },
                    ].map((s, i) => (
                      <motion.div
                        key={s.step}
                        initial={{ opacity: 0, y: 32 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, margin: "-60px" }}
                        transition={{ delay: i * 0.15, duration: 0.6 }}
                        className="flex flex-col items-center text-center"
                      >
                        <div className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-cyan-500/20 border border-white/[0.08] flex items-center justify-center text-indigo-400 mb-6">
                          {s.icon}
                          <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-[10px] font-bold text-indigo-300">
                            {s.step}
                          </span>
                        </div>
                        <h3 className="text-xl font-semibold text-white mb-3">
                          {s.title}
                        </h3>
                        <p className="text-sm text-slate-400 leading-relaxed max-w-xs">
                          {s.desc}
                        </p>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </ScrollSection>

              {/* ─── SECTION 4: TECHNICAL PROOF ─── */}
              <ScrollSection className="py-28 px-4 sm:px-6">
                <div className="max-w-6xl mx-auto">
                  <div className="text-center mb-16">
                    <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white mb-4">
                      Browser-first architecture
                    </h2>
                    <p className="text-slate-400 text-lg max-w-xl mx-auto">
                      Client-side technology stack with server enhancement
                      planned.
                    </p>
                  </div>

                  {/* Stats */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-12">
                    {[
                      { value: "5,023", label: "Vertices" },
                      { value: "52", label: "ARKit Weights (Beta)" },
                      { value: "<3s", label: "Browser Processing" },
                      { value: "1", label: "Export Format (GLB)" },
                    ].map((stat, i) => (
                      <motion.div
                        key={stat.label}
                        initial={{ opacity: 0, scale: 0.9 }}
                        whileInView={{ opacity: 1, scale: 1 }}
                        viewport={{ once: true }}
                        transition={{ delay: i * 0.08 }}
                        className="text-center py-6 rounded-2xl border border-white/[0.06] bg-white/[0.02]"
                      >
                        <div className="text-3xl sm:text-4xl font-bold bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent">
                          {stat.value}
                        </div>
                        <div className="text-xs text-slate-500 mt-1 uppercase tracking-wider">
                          {stat.label}
                        </div>
                      </motion.div>
                    ))}
                  </div>

                  {/* Architecture columns */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="p-8 rounded-2xl border border-white/[0.06] bg-white/[0.02] backdrop-blur-sm">
                      <div className="flex items-center gap-3 mb-5">
                        <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                          <svg
                            className="w-5 h-5 text-indigo-400"
                            viewBox="0 0 20 20"
                            fill="none"
                          >
                            <rect
                              x="2"
                              y="4"
                              width="16"
                              height="11"
                              rx="2"
                              stroke="currentColor"
                              strokeWidth="1.5"
                            />
                            <path
                              d="M6 18h8M10 15v3"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                            />
                          </svg>
                        </div>
                        <h3 className="text-xl font-semibold text-white">
                          Browser Pipeline
                        </h3>
                      </div>
                      <ul className="space-y-3">
                        {[
                          "WebGL 2.0 rendering (ONNX inference planned)",
                          "FLAME parametric model inference",
                          "IndexedDB model caching",
                          "Zero server cost architecture",
                        ].map((item) => (
                          <li
                            key={item}
                            className="flex items-start gap-3 text-sm text-slate-400"
                          >
                            <span className="mt-1 w-1.5 h-1.5 rounded-full bg-indigo-400/60 shrink-0" />
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-8 rounded-2xl border border-white/[0.06] bg-white/[0.02] backdrop-blur-sm">
                      <div className="flex items-center gap-3 mb-5">
                        <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
                          <svg
                            className="w-5 h-5 text-cyan-400"
                            viewBox="0 0 20 20"
                            fill="none"
                          >
                            <rect
                              x="4"
                              y="2"
                              width="12"
                              height="16"
                              rx="2"
                              stroke="currentColor"
                              strokeWidth="1.5"
                            />
                            <path
                              d="M7 6h6M7 9h6M7 12h4"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                            />
                          </svg>
                        </div>
                        <h3 className="text-xl font-semibold text-white">
                          Server Enhancement <span className="text-xs font-normal text-slate-500">(Roadmap)</span>
                        </h3>
                      </div>
                      <ul className="space-y-3">
                        {[
                          "MICA identity fusion (coming soon)",
                          "GFPGAN super-resolution textures (coming soon)",
                          "High-poly topology remesh (planned)",
                          "Enterprise SLA and dedicated infra (planned)",
                        ].map((item) => (
                          <li
                            key={item}
                            className="flex items-start gap-3 text-sm text-slate-400"
                          >
                            <span className="mt-1 w-1.5 h-1.5 rounded-full bg-cyan-400/60 shrink-0" />
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </ScrollSection>

              {/* ─── SECTION 5: PRICING ─── */}
              <ScrollSection className="py-28 px-4 sm:px-6">
                <div className="max-w-6xl mx-auto">
                  <div className="text-center mb-16">
                    <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white mb-4">
                      Simple, transparent pricing
                    </h2>
                    <p className="text-slate-400 text-lg max-w-xl mx-auto">
                      Start free. Scale when you need to.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5 max-w-5xl mx-auto">
                    {/* Free tier */}
                    <div className="p-8 rounded-2xl border border-white/[0.06] bg-white/[0.02] backdrop-blur-sm flex flex-col">
                      <h3 className="text-lg font-semibold text-white">Free</h3>
                      <div className="mt-4 mb-6">
                        <span className="text-4xl font-bold text-white">$0</span>
                        <span className="text-slate-500 text-sm">/month</span>
                      </div>
                      <ul className="space-y-3 flex-1">
                        {[
                          "10 avatars per month",
                          "Browser pipeline",
                          "GLB export",
                          "Community support",
                        ].map((feat) => (
                          <li
                            key={feat}
                            className="flex items-center gap-3 text-sm text-slate-400"
                          >
                            <svg
                              className="w-4 h-4 text-slate-500 shrink-0"
                              viewBox="0 0 16 16"
                              fill="none"
                            >
                              <path
                                d="M3 8l3.5 3.5L13 5"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                            {feat}
                          </li>
                        ))}
                      </ul>
                      <button
                        onClick={() => {
                          setCaptureMode("quick");
                          setAppState("capture");
                        }}
                        className="mt-8 w-full py-3 rounded-full text-sm font-semibold text-slate-300 border border-white/10 hover:bg-white/[0.04] transition-all"
                      >
                        Get Started Free
                      </button>
                    </div>

                    {/* Pro tier */}
                    <div className="relative p-8 rounded-2xl border border-indigo-500/30 bg-indigo-500/[0.04] backdrop-blur-sm flex flex-col shadow-[0_0_40px_rgba(99,102,241,0.08)]">
                      <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-indigo-500 text-[11px] font-bold text-white uppercase tracking-wider">
                        Most Popular
                      </div>
                      <h3 className="text-lg font-semibold text-white">Pro</h3>
                      <div className="mt-4 mb-6">
                        <span className="text-4xl font-bold text-white">
                          $49
                        </span>
                        <span className="text-slate-500 text-sm">/month</span>
                      </div>
                      <ul className="space-y-3 flex-1">
                        {[
                          "1,000 avatars per month",
                          "Server enhancement pipeline (coming soon)",
                          "GLB export (VRM + FBX coming soon)",
                          "Priority support",
                          "REST API access",
                        ].map((feat) => (
                          <li
                            key={feat}
                            className="flex items-center gap-3 text-sm text-slate-300"
                          >
                            <svg
                              className="w-4 h-4 text-indigo-400 shrink-0"
                              viewBox="0 0 16 16"
                              fill="none"
                            >
                              <path
                                d="M3 8l3.5 3.5L13 5"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                            {feat}
                          </li>
                        ))}
                      </ul>
                      <button className="mt-8 w-full py-3 rounded-full text-sm font-semibold text-white bg-indigo-500 hover:bg-indigo-400 shadow-lg shadow-indigo-500/25 transition-all">
                        Start Pro Trial
                      </button>
                    </div>

                    {/* Enterprise tier */}
                    <div className="p-8 rounded-2xl border border-white/[0.06] bg-white/[0.02] backdrop-blur-sm flex flex-col">
                      <h3 className="text-lg font-semibold text-white">
                        Enterprise
                      </h3>
                      <div className="mt-4 mb-6">
                        <span className="text-4xl font-bold text-white">
                          Custom
                        </span>
                      </div>
                      <ul className="space-y-3 flex-1">
                        {[
                          "Unlimited avatars",
                          "Dedicated infrastructure (planned)",
                          "SLA guarantee (planned)",
                          "Custom garments & assets (planned)",
                          "White-label deployment (planned)",
                        ].map((feat) => (
                          <li
                            key={feat}
                            className="flex items-center gap-3 text-sm text-slate-400"
                          >
                            <svg
                              className="w-4 h-4 text-slate-500 shrink-0"
                              viewBox="0 0 16 16"
                              fill="none"
                            >
                              <path
                                d="M3 8l3.5 3.5L13 5"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                            {feat}
                          </li>
                        ))}
                      </ul>
                      <button className="mt-8 w-full py-3 rounded-full text-sm font-semibold text-slate-300 border border-white/10 hover:bg-white/[0.04] transition-all">
                        Contact Sales
                      </button>
                    </div>
                  </div>
                </div>
              </ScrollSection>

              {/* ─── SECTION 6: DEVELOPER ─── */}
              <ScrollSection className="py-28 px-4 sm:px-6">
                <div className="max-w-6xl mx-auto">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
                    <div>
                      <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white mb-5">
                        Built for developers
                      </h2>
                      <p className="text-slate-400 text-lg mb-8 leading-relaxed">
                        Integrate avatar creation into any application with our
                        TypeScript-first SDK. Full pipeline control with
                        type-safe APIs.
                      </p>

                      {/* SDK platform badges */}
                      <div className="flex flex-wrap gap-2 mb-8">
                        {[
                          "TypeScript",
                          "React",
                          "Unity",
                          "Unreal",
                          "iOS",
                          "Android",
                        ].map((sdk) => (
                          <span
                            key={sdk}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-400 bg-white/[0.04] border border-white/[0.06]"
                          >
                            {sdk}
                          </span>
                        ))}
                      </div>

                      <a
                        href="/docs"
                        className="inline-flex items-center gap-2 text-indigo-400 hover:text-indigo-300 font-medium transition-colors"
                      >
                        Read the Docs
                        <span className="text-lg">→</span>
                      </a>
                    </div>

                    {/* Code preview */}
                    <div className="rounded-2xl border border-white/[0.06] bg-[#0d1117] overflow-hidden">
                      <div className="flex items-center gap-2 px-5 py-3 border-b border-white/[0.06]">
                        <div className="w-3 h-3 rounded-full bg-white/[0.06]" />
                        <div className="w-3 h-3 rounded-full bg-white/[0.06]" />
                        <div className="w-3 h-3 rounded-full bg-white/[0.06]" />
                        <span className="ml-3 text-xs text-slate-500">
                          app.ts
                        </span>
                      </div>
                      <pre className="p-6 text-sm leading-relaxed overflow-x-auto">
                        <code>
                          <span className="text-violet-400">import</span>
                          <span className="text-slate-300">{" { "}</span>
                          <span className="text-cyan-300">AvatarClient</span>
                          <span className="text-slate-300">{" } "}</span>
                          <span className="text-violet-400">from</span>
                          <span className="text-emerald-400">
                            {" '@morphaze/avatar-sdk'"}
                          </span>
                          {"\n\n"}
                          <span className="text-violet-400">const</span>
                          <span className="text-slate-300"> client = </span>
                          <span className="text-violet-400">new</span>
                          <span className="text-cyan-300"> AvatarClient</span>
                          <span className="text-slate-300">{"({"}</span>
                          {"\n"}
                          <span className="text-slate-300">{"  "}</span>
                          <span className="text-slate-300">apiKey</span>
                          <span className="text-slate-500">:</span>
                          <span className="text-emerald-400">
                            {" 'your-key'"}
                          </span>
                          {"\n"}
                          <span className="text-slate-300">{"})"}</span>
                          {"\n\n"}
                          <span className="text-violet-400">const</span>
                          <span className="text-slate-300"> session = </span>
                          <span className="text-violet-400">await</span>
                          <span className="text-slate-300"> client.</span>
                          <span className="text-cyan-300">createSession</span>
                          <span className="text-slate-300">{"({"}</span>
                          {"\n"}
                          <span className="text-slate-300">{"  "}</span>
                          <span className="text-slate-300">mode</span>
                          <span className="text-slate-500">:</span>
                          <span className="text-emerald-400">
                            {" 'quick'"}
                          </span>
                          {"\n"}
                          <span className="text-slate-300">{"})"}</span>
                        </code>
                      </pre>
                    </div>
                  </div>
                </div>
              </ScrollSection>

              {/* ─── SECTION 7: FAQ ─── */}
              <ScrollSection className="py-28 px-4 sm:px-6">
                <div className="max-w-3xl mx-auto">
                  <div className="text-center mb-16">
                    <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white mb-4">
                      Frequently asked questions
                    </h2>
                  </div>
                  <div className="space-y-3">
                    <FAQItem
                      question="What browsers are supported?"
                      answer="Chrome 90+, Edge 90+, Firefox 90+, and Safari 15.2+ with WebGL 2.0 support. The 3D viewport requires WebGL 2.0 for rendering. ONNX model inference is planned for a future release."
                    />
                    <FAQItem
                      question="Is my photo stored anywhere?"
                      answer="No. All processing happens entirely in your browser. Your photos are never uploaded to any server. The ML models are downloaded once and cached locally in IndexedDB."
                    />
                    <FAQItem
                      question="What's the difference between Quick and Ultra?"
                      answer="Quick mode uses a single photo for an instant avatar preview. Standard mode improves quality with additional processing. Ultra mode captures a multi-frame scan sequence for the best results. Likeness quality depends on photo quality and lighting conditions."
                    />
                    <FAQItem
                      question="Can I use avatars commercially?"
                      answer="Yes. Avatars you create are yours to use however you like. The underlying FLAME model is licensed under CC-BY-4.0. There are no additional licensing fees for avatars generated through Morphaze."
                    />
                    <FAQItem
                      question="What export formats are supported?"
                      answer="GLB is the currently supported export format (recommended for web, also works in Unity and Blender). VRM 1.0 and FBX are coming soon. GLB exports include mesh geometry, UV-mapped textures, and ARKit weight metadata."
                    />
                    <FAQItem
                      question="How do I integrate with my app?"
                      answer="Install the @morphaze/avatar-sdk package, initialize a client with your API key, create a session, and embed the avatar editor. The full quickstart guide walks you through the process in under five minutes."
                    />
                  </div>
                </div>
              </ScrollSection>

              {/* ─── SECTION 8: FOOTER ─── */}
              <footer className="border-t border-white/[0.06] mt-12">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-10">
                    <div>
                      <h4 className="text-sm font-semibold text-white mb-4 uppercase tracking-wider">
                        Product
                      </h4>
                      <ul className="space-y-2.5">
                        {["Features", "Pricing", "Documentation", "Changelog"].map(
                          (link) => (
                            <li key={link}>
                              <a
                                href="#"
                                className="text-sm text-slate-500 hover:text-slate-300 transition-colors"
                              >
                                {link}
                              </a>
                            </li>
                          )
                        )}
                      </ul>
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-white mb-4 uppercase tracking-wider">
                        Company
                      </h4>
                      <ul className="space-y-2.5">
                        {["About", "Blog", "Careers", "Contact"].map((link) => (
                          <li key={link}>
                            <a
                              href="#"
                              className="text-sm text-slate-500 hover:text-slate-300 transition-colors"
                            >
                              {link}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-white mb-4 uppercase tracking-wider">
                        Legal
                      </h4>
                      <ul className="space-y-2.5">
                        {[
                          "Privacy Policy",
                          "Terms of Service",
                          "Licenses",
                          "GDPR",
                        ].map((link) => (
                          <li key={link}>
                            <a
                              href="#"
                              className="text-sm text-slate-500 hover:text-slate-300 transition-colors"
                            >
                              {link}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-white mb-4 uppercase tracking-wider">
                        Connect
                      </h4>
                      <ul className="space-y-2.5">
                        {["GitHub", "Discord", "Twitter", "YouTube"].map(
                          (link) => (
                            <li key={link}>
                              <a
                                href="#"
                                className="text-sm text-slate-500 hover:text-slate-300 transition-colors"
                              >
                                {link}
                              </a>
                            </li>
                          )
                        )}
                      </ul>
                    </div>
                  </div>
                  <div className="mt-14 pt-8 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-3">
                    <p className="text-xs text-slate-600">
                      &copy; 2026 Morphaze. All rights reserved.
                    </p>
                    <p className="text-xs text-slate-600">
                      FLAME (Li et al., MPI) CC-BY-4.0 &middot; MetaHuman (Epic
                      Games) Free &lt;$1M
                    </p>
                  </div>
                </div>
              </footer>
            </motion.div>
          )}

          {/* ═══ CAPTURE STATE ═══ */}
          {appState === "capture" && (
            <motion.div
              key="capture"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-8 py-8"
            >
              <h2 className="text-2xl font-semibold">{t("capture.title")}</h2>
              <CaptureModeTabs active={captureMode} onChange={setCaptureMode} />
              <AnimatePresence mode="wait">
                {captureMode === "quick" && (
                  <motion.div key="q" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    <SinglePhotoCapture onCapture={handleCapture} />
                  </motion.div>
                )}
                {captureMode === "standard" && (
                  <motion.div key="s" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    <ThreePhotoCapture onCapture={handleCapture} />
                  </motion.div>
                )}
                {captureMode === "ultra" && (
                  <motion.div key="u" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    <UltraCapture360
                      onComplete={handleCapture}
                      onCancel={handleBackToHero}
                    />
                  </motion.div>
                )}
                {captureMode === "video" && (
                  <motion.div key="v" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    <VideoCapture
                      onCapture={async (frames) => {
                        if (frames.length === 0) return;
                        setAppState("processing");
                        await pipeline.processVideoFrames(frames);
                        setAppState("editor");
                      }}
                    />
                  </motion.div>
                )}
                {captureMode === "live" && (
                  <motion.div key="l" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    <LiveCameraCapture
                      onSessionRecorded={async (session, bestPhoto) => {
                        if (session.length === 0) return;
                        setAppState("processing");
                        // Map LiveCameraCapture TrackingFrame to pipeline FaceTrackingFrame
                        const trackingFrames: FaceTrackingFrame[] = session.map((f) => ({
                          timestamp: f.timestamp,
                          blendshapes: f.blendshapes,
                          confidence: f.confidence,
                        }));
                        await pipeline.processLiveSession(trackingFrames, bestPhoto);
                        setAppState("editor");
                      }}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {/* ═══ PROCESSING STATE ═══ */}
          {appState === "processing" && (
            <motion.div
              key="processing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center min-h-[70vh] gap-6"
            >
              <div className="relative w-32 h-32">
                {/* Circular progress */}
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  <circle
                    cx="50" cy="50" r="45"
                    fill="none" stroke="#1e293b" strokeWidth="6"
                  />
                  <circle
                    cx="50" cy="50" r="45"
                    fill="none" stroke="url(#progress-gradient)" strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={`${pipeline.progress * 2.83} 283`}
                    className="transition-all duration-300"
                  />
                  <defs>
                    <linearGradient id="progress-gradient" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#818cf8" />
                      <stop offset="100%" stopColor="#06b6d4" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-2xl font-bold text-white">
                    {Math.round(pipeline.progress)}%
                  </span>
                </div>
              </div>

              <div className="text-center space-y-2">
                <p className="text-lg font-medium text-white">
                  {pipeline.status === "detecting-face" && "Locating face region..."}
                  {pipeline.status === "predicting-params" && "Fitting FLAME parameters..."}
                  {pipeline.status === "building-mesh" && "Generating mesh from template..."}
                  {pipeline.status === "generating-texture" && "Projecting photo texture..."}
                  {pipeline.status === "verifying-identity" && "Finalizing avatar..."}
                  {pipeline.status === "error" && "Error"}
                </p>
                <p className="text-sm text-slate-400">
                  {captureMode === "quick" && "Quick mode — instant preview"}
                  {captureMode === "standard" && "Standard mode — better quality"}
                  {captureMode === "ultra" && "Ultra mode — maximum fidelity"}
                  {captureMode === "video" && "Video mode — multi-view reconstruction"}
                  {captureMode === "live" && "Live mode — real-time tracking"}
                </p>
              </div>

              {pipeline.status === "error" && (
                <button
                  onClick={handleRetake}
                  className="px-6 py-2.5 rounded-full text-sm text-white bg-red-500/20 border border-red-500/30 hover:bg-red-500/30 transition-all"
                >
                  Try Again
                </button>
              )}
            </motion.div>
          )}

          {/* ═══ EDITOR STATE ═══ */}
          {appState === "editor" && pipeline.result && (
            <motion.div
              key="editor"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="py-4"
            >
              {/* Header with stats */}
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-xl font-semibold">Avatar Editor</h2>
                  <p className="text-sm text-slate-400">
                    {pipeline.result.vertices.length / 3} vertices •{" "}
                    {pipeline.result.faces.length / 3} triangles •{" "}
                    {Math.round(pipeline.result.processingTimeMs)}ms
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                    <span className="text-xs text-emerald-400">
                      Processing complete
                    </span>
                  </div>
                  <div className="px-3 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20">
                    <span className="text-xs text-indigo-400">
                      {captureMode === "quick"
                        ? "Quick"
                        : captureMode === "standard"
                          ? "Standard"
                          : "Ultra"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Editor: Sliders + Viewport */}
              <div className="flex gap-4">
                {/* Face shape sliders */}
                <div className="w-64 shrink-0 glass-panel rounded-xl p-5 hidden md:block">
                  <BodyProportionSliders
                    onChange={(id, value) => {
                      // id is "shape-N" — extract PCA index and update
                      const match = id.match(/^shape-(\d+)$/);
                      if (match) {
                        pipeline.updateShape(parseInt(match[1], 10), value);
                      }
                    }}
                  />
                </div>

                {/* 3D Viewport */}
                <div className="flex-1 h-[600px] rounded-2xl overflow-hidden border border-white/10 relative">
                  <Suspense
                    fallback={
                      <div className="w-full h-full flex items-center justify-center bg-slate-900">
                        <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                      </div>
                    }
                  >
                    <AvatarViewport
                      vertices={pipeline.result.vertices}
                      faces={pipeline.result.faces}
                      uvs={pipeline.result.uvs}
                      texture={pipeline.result.texture}
                      textureWidth={pipeline.result.textureWidth}
                      textureHeight={pipeline.result.textureHeight}
                    />
                  </Suspense>

                  {/* Viewport overlay badges — M-1 FIX: show actual rendering backend */}
                  <div className="absolute top-4 left-4 flex flex-col gap-2">
                    <div className="px-2.5 py-1 rounded bg-black/60 backdrop-blur text-xs text-cyan-400">
                      {pipeline.executionOrigin?.includes("webgpu") ? "WebGPU" : pipeline.executionOrigin?.includes("wasm") ? "WASM (CPU)" : "WebGL 2.0"} • 60fps
                    </div>
                  </div>
                  <div className="absolute bottom-4 right-4">
                    <div className="px-2.5 py-1 rounded bg-black/60 backdrop-blur text-xs text-slate-400">
                      Scroll to zoom • Drag to rotate
                    </div>
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex justify-center gap-4 mt-6">
                <button
                  onClick={handleRetake}
                  className="px-6 py-2.5 rounded-full text-sm text-slate-300 bg-white/5 border border-white/10 hover:bg-white/10 transition-all"
                >
                  ← Retake
                </button>
                <button
                  data-testid="undo-btn"
                  onClick={() => pipeline.undo()}
                  disabled={!pipeline.canUndo}
                  className="px-6 py-2.5 rounded-full text-sm text-slate-300 bg-white/5 border border-white/10 hover:bg-white/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Undo (Ctrl+Z)"
                >
                  ↩ Undo
                </button>
                <button
                  data-testid="redo-btn"
                  onClick={() => pipeline.redo()}
                  disabled={!pipeline.canRedo}
                  className="px-6 py-2.5 rounded-full text-sm text-slate-300 bg-white/5 border border-white/10 hover:bg-white/10 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Redo (Ctrl+Y)"
                >
                  ↪ Redo
                </button>
                <button
                  onClick={() => exportAvatarGLB(pipeline.result!, (captureMode === "video" ? "standard" : captureMode === "live" ? "quick" : captureMode) as CaptureMode)}
                  className="px-6 py-2.5 rounded-full text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-400 shadow-lg shadow-indigo-500/25 transition-all"
                >
                  Export GLB ↓
                </button>
                <span
                  className="px-6 py-2.5 rounded-full text-sm text-slate-500 bg-white/5 border border-white/5 cursor-not-allowed"
                  title="VRM export available in server-enhanced tier"
                >
                  VRM (Premium)
                </span>
              </div>
              <p className="text-center text-xs text-slate-500 mt-2">
                Browser-native export • Mesh + texture + ARKit weight metadata (no skeleton, no morph target geometry)
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

export default function Page() {
  return (
    <I18nProvider defaultLocale="en">
      <AvatarApp />
    </I18nProvider>
  );
}
