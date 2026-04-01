"use client";

import { useState, useRef, Suspense, lazy } from "react";
import { motion, useInView } from "framer-motion";
import TiltCard from "@/components/ui/TiltCard";

const HeroViewport = lazy(() => import("@/components/three/HeroViewport"));

/* ─── Scroll-animated section ─── */
function ScrollReveal({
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
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 40 }}
      animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 40 }}
      transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/* ─── Customization slider ─── */
function MorphSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col gap-2 flex-1 min-w-[140px]">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#6E6E73]">
          {label}
        </span>
        <span className="text-[11px] font-mono text-[#86868B]">
          {value.toFixed(2)}
        </span>
      </div>
      <input
        type="range"
        min={-1}
        max={1}
        step={0.01}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full h-1 appearance-none bg-[rgba(0,0,0,0.08)] rounded-full cursor-pointer
          [&::-webkit-slider-thumb]:appearance-none
          [&::-webkit-slider-thumb]:w-3
          [&::-webkit-slider-thumb]:h-3
          [&::-webkit-slider-thumb]:rounded-full
          [&::-webkit-slider-thumb]:bg-[#1D1D1F]
          [&::-webkit-slider-thumb]:cursor-pointer
          [&::-webkit-slider-thumb]:transition-transform
          [&::-webkit-slider-thumb]:hover:scale-125"
      />
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   MARKETING HOMEPAGE — Physical Digitalism
   ═══════════════════════════════════════════════════ */

export default function HomePage() {
  const [jaw, setJaw] = useState(0);
  const [cheeks, setCheeks] = useState(0);
  const [brow, setBrow] = useState(0);
  const [morphActive, setMorphActive] = useState(true);

  return (
    <div className="bg-[#F5F5F7]">
      {/* ──────────────────────────────────────────
          HERO SECTION
          ────────────────────────────────────────── */}
      <section className="relative min-h-screen flex flex-col items-center justify-center px-4 sm:px-6 overflow-hidden">
        <div className="relative z-10 flex flex-col items-center gap-6 max-w-5xl mx-auto text-center pt-24 pb-8">
          {/* Eyebrow */}
          <motion.span
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#86868B]"
          >
            Identity Engine
          </motion.span>

          {/* Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            className="text-[clamp(3rem,8vw,5rem)] font-bold text-[#1D1D1F] leading-[0.95] tracking-[-0.03em]"
          >
            Morphaze.
            <br />
            <span className="text-[#6E6E73]">You, rendered.</span>
          </motion.h1>

          {/* Subtitle */}
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25, duration: 0.7 }}
            className="text-[20px] text-[#6E6E73] max-w-xl leading-relaxed"
          >
            Photo-to-avatar in under 3 seconds. Browser-native 3D reconstruction
            powered by FLAME, shipped as a single API call.
          </motion.p>

          {/* CTA */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="mt-2"
          >
            <a
              href="/studio"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-[20px] bg-[#1D1D1F] text-white font-semibold text-[15px] hover:bg-[#333336] transition-all shadow-[0_4px_16px_rgba(0,0,0,0.12)] hover:shadow-[0_8px_24px_rgba(0,0,0,0.18)] hover:-translate-y-0.5"
            >
              Create Your Identity
              <span className="text-[18px]">&rarr;</span>
            </a>
          </motion.div>
        </div>

        {/* ──── 3D Viewport ──── */}
        <motion.div
          initial={{ opacity: 0, y: 40, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.5, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full max-w-[1200px] mx-auto"
        >
          <div
            className="relative w-full bg-white rounded-[32px] overflow-hidden"
            style={{
              height: "clamp(400px, 50vw, 700px)",
              boxShadow: "0 20px 80px rgba(0,0,0,0.06)",
            }}
          >
            <Suspense
              fallback={
                <div className="w-full h-full flex items-center justify-center">
                  <div className="w-8 h-8 rounded-full border-2 border-[#1D1D1F] border-t-transparent animate-spin" />
                </div>
              }
            >
              <HeroViewport
                jaw={morphActive ? jaw : 0}
                cheeks={morphActive ? cheeks : 0}
                brow={morphActive ? brow : 0}
              />
            </Suspense>

            {/* Floating glass HUD — top right */}
            <div className="absolute top-5 right-5 bg-[rgba(255,255,255,0.85)] backdrop-blur-[20px] border border-[rgba(0,0,0,0.06)] rounded-[16px] px-4 py-3 pointer-events-none">
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-[#34C759]" />
                <span className="text-[11px] font-mono text-[#6E6E73] tracking-wide">
                  LIVE PREVIEW
                </span>
              </div>
            </div>

            {/* Morph toggle pill — bottom right */}
            <button
              onClick={() => setMorphActive(!morphActive)}
              className={`absolute bottom-5 right-5 px-4 py-2 rounded-full text-[11px] font-mono uppercase tracking-[0.08em] transition-all ${
                morphActive
                  ? "bg-[#CEFF00] text-[#1D1D1F] shadow-[0_0_16px_rgba(206,255,0,0.3)]"
                  : "bg-[rgba(0,0,0,0.06)] text-[#6E6E73]"
              }`}
            >
              {morphActive ? "Morph Active" : "Morph Off"}
            </button>
          </div>

          {/* ──── Live Customization Strip ──── */}
          <div className="mt-5 flex flex-wrap gap-6 px-4 sm:px-8">
            <MorphSlider label="Jaw" value={jaw} onChange={setJaw} />
            <MorphSlider label="Cheeks" value={cheeks} onChange={setCheeks} />
            <MorphSlider label="Brow" value={brow} onChange={setBrow} />
          </div>

          {/* Glass metric pill */}
          <div className="mt-5 flex justify-center">
            <div className="inline-flex items-center gap-3 px-5 py-2.5 bg-[rgba(255,255,255,0.85)] backdrop-blur-[20px] border border-[rgba(0,0,0,0.06)] rounded-full">
              <span className="text-[11px] font-mono text-[#86868B] tracking-wide">
                5,023 VERTICES
              </span>
              <span className="w-px h-3 bg-[rgba(0,0,0,0.1)]" />
              <span className="text-[11px] font-mono text-[#86868B] tracking-wide">
                UE5.7
              </span>
              <span className="w-px h-3 bg-[rgba(0,0,0,0.1)]" />
              <span className="text-[11px] font-mono text-[#86868B] tracking-wide">
                &lt;3s
              </span>
            </div>
          </div>
        </motion.div>

        {/* Bottom breathing room */}
        <div className="h-24" />
      </section>

      {/* ──────────────────────────────────────────
          FEATURE CARDS — Mixed materials
          ────────────────────────────────────────── */}
      <section className="py-24 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto">
          <ScrollReveal className="text-center mb-16">
            <span className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#86868B] block mb-3">
              Capabilities
            </span>
            <h2 className="text-[clamp(2rem,5vw,3.5rem)] font-bold text-[#1D1D1F] tracking-[-0.02em]">
              Built different.
            </h2>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Card 1: UE5.7 Power — DARK CHARCOAL */}
            <ScrollReveal delay={0}>
              <TiltCard variant="charcoal" className="min-h-[420px] p-10 flex flex-col justify-between">
                <div>
                  <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center mb-8">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                      <path d="M12 2L2 7l10 5 10-5-10-5z" stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
                      <path d="M2 17l10 5 10-5" stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
                      <path d="M2 12l10 5 10-5" stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <h3 className="text-2xl font-bold mb-3 tracking-[-0.01em]">
                    UE5.7 Power
                  </h3>
                  <p className="text-[15px] text-white/60 leading-relaxed">
                    MetaHuman-compatible output. Nanite-ready meshes with 52 ARKit
                    blendshapes, auto-rigged skeleton, and Lumen-optimized materials.
                  </p>
                </div>
                <div className="flex items-center gap-2 mt-8">
                  <div className="w-2 h-2 rounded-full bg-[#CEFF00]" />
                  <span className="text-[11px] font-mono text-white/40 tracking-wide">
                    PRODUCTION READY
                  </span>
                </div>
              </TiltCard>
            </ScrollReveal>

            {/* Card 2: Zero Latency — DIAMOND GLASS */}
            <ScrollReveal delay={0.1}>
              <TiltCard variant="diamond" className="min-h-[420px] p-10 flex flex-col justify-between">
                <div>
                  <div className="w-12 h-12 rounded-2xl bg-[rgba(0,0,0,0.04)] flex items-center justify-center mb-8">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                      <circle cx="12" cy="12" r="9" stroke="#1D1D1F" strokeWidth="1.5" />
                      <path d="M12 7v5l3 3" stroke="#1D1D1F" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                  <h3 className="text-2xl font-bold text-[#1D1D1F] mb-3 tracking-[-0.01em]">
                    Zero Latency
                  </h3>
                  <p className="text-[15px] text-[#6E6E73] leading-relaxed">
                    Everything runs in your browser. ONNX Runtime Web + WebGPU
                    acceleration. No server round-trips, no cold starts, no queue.
                  </p>
                </div>
                <div className="flex items-center gap-2 mt-8">
                  <div className="w-2 h-2 rounded-full bg-[#34C759]" />
                  <span className="text-[11px] font-mono text-[#86868B] tracking-wide">
                    BROWSER NATIVE
                  </span>
                </div>
              </TiltCard>
            </ScrollReveal>

            {/* Card 3: Universal Export — WHITE */}
            <ScrollReveal delay={0.2}>
              <TiltCard variant="white" className="min-h-[420px] p-10 flex flex-col justify-between">
                <div>
                  <div className="w-12 h-12 rounded-2xl bg-[#F5F5F7] flex items-center justify-center mb-8">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" stroke="#1D1D1F" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      <polyline points="7,10 12,15 17,10" stroke="#1D1D1F" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      <line x1="12" y1="15" x2="12" y2="3" stroke="#1D1D1F" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </div>
                  <h3 className="text-2xl font-bold text-[#1D1D1F] mb-3 tracking-[-0.01em]">
                    Universal Export
                  </h3>
                  <p className="text-[15px] text-[#6E6E73] leading-relaxed">
                    GLB, VRM, FBX, USD. One avatar, every platform. Draco-compressed
                    meshes ready for Unity, Unreal, web, and mobile.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 mt-8">
                  {["GLB", "VRM", "FBX", "USD"].map((fmt) => (
                    <span
                      key={fmt}
                      className="px-2.5 py-1 rounded-full text-[10px] font-mono tracking-wide text-[#6E6E73] bg-[#F5F5F7] border border-[rgba(0,0,0,0.06)]"
                    >
                      {fmt}
                    </span>
                  ))}
                </div>
              </TiltCard>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────
          MORPHISM SECTION — Full-width dark band
          ────────────────────────────────────────── */}
      <section className="bg-[#1D1D1F] py-32 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto">
          <ScrollReveal>
            <span className="text-[11px] font-mono uppercase tracking-[0.15em] text-white/30 block mb-4">
              Reconstruction
            </span>
            <h2 className="text-[clamp(2.5rem,6vw,4rem)] font-bold text-white tracking-[-0.03em] leading-[1.05] mb-6">
              The DNA
              <br />
              of Identity.
            </h2>
            <p className="text-[18px] text-white/50 max-w-2xl leading-relaxed mb-16">
              FLAME-based 3D morphable model reconstructs facial geometry from a single
              photograph. 300 shape parameters. 100 expression coefficients. Sub-millimeter
              fidelity on every face.
            </p>
          </ScrollReveal>

          {/* Visual panel */}
          <ScrollReveal delay={0.15}>
            <div className="relative w-full rounded-[28px] overflow-hidden bg-white/[0.04] border border-white/[0.06]"
              style={{ minHeight: "360px" }}
            >
              <div className="absolute inset-0 flex items-center justify-center">
                {/* Abstract representation of FLAME topology */}
                <div className="relative">
                  <svg
                    width="320"
                    height="320"
                    viewBox="0 0 320 320"
                    fill="none"
                    className="opacity-40"
                  >
                    {/* Wireframe face outline */}
                    <ellipse cx="160" cy="150" rx="90" ry="110" stroke="white" strokeWidth="0.5" />
                    <ellipse cx="160" cy="150" rx="70" ry="90" stroke="white" strokeWidth="0.3" />
                    <ellipse cx="160" cy="150" rx="50" ry="70" stroke="white" strokeWidth="0.3" />
                    {/* Horizontal topology lines */}
                    {[80, 110, 140, 170, 200, 230].map((y) => (
                      <line key={y} x1="70" y1={y} x2="250" y2={y} stroke="white" strokeWidth="0.2" />
                    ))}
                    {/* Vertical topology lines */}
                    {[100, 130, 160, 190, 220].map((x) => (
                      <line key={x} x1={x} y1="40" x2={x} y2="260" stroke="white" strokeWidth="0.2" />
                    ))}
                    {/* Feature points */}
                    {[
                      [125, 120], [195, 120], // Eyes
                      [160, 160], // Nose
                      [140, 195], [160, 200], [180, 195], // Mouth
                    ].map(([cx, cy], i) => (
                      <circle key={i} cx={cx} cy={cy} r="2" fill="#CEFF00" opacity="0.6" />
                    ))}
                  </svg>
                  {/* Stat overlays */}
                  <div className="absolute top-4 left-4 text-left">
                    <div className="text-[32px] font-bold text-white/80 leading-none">300</div>
                    <div className="text-[10px] font-mono text-white/30 tracking-wide mt-1">SHAPE PARAMS</div>
                  </div>
                  <div className="absolute top-4 right-4 text-right">
                    <div className="text-[32px] font-bold text-white/80 leading-none">100</div>
                    <div className="text-[10px] font-mono text-white/30 tracking-wide mt-1">EXPRESSIONS</div>
                  </div>
                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-center">
                    <div className="text-[32px] font-bold text-white/80 leading-none">5,023</div>
                    <div className="text-[10px] font-mono text-white/30 tracking-wide mt-1">VERTICES</div>
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* ──────────────────────────────────────────
          TRUST / STATS STRIP
          ────────────────────────────────────────── */}
      <section className="py-24 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto">
          <ScrollReveal className="text-center mb-16">
            <h2 className="text-[clamp(1.5rem,4vw,2.5rem)] font-bold text-[#1D1D1F] tracking-[-0.02em]">
              Privacy-first. Always.
            </h2>
            <p className="text-[17px] text-[#6E6E73] max-w-lg mx-auto mt-4 leading-relaxed">
              Your photos never leave your device. All ML inference runs locally
              in your browser with ONNX Runtime Web.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            {[
              { stat: "0", label: "Server uploads", sub: "Everything local" },
              { stat: "52", label: "ARKit blendshapes", sub: "Full expression range" },
              { stat: "<3s", label: "Generation time", sub: "Photo to avatar" },
            ].map((item, i) => (
              <ScrollReveal key={item.label} delay={i * 0.08}>
                <div className="text-center p-8 rounded-[24px] bg-white shadow-[var(--shadow-card)]">
                  <div className="text-[40px] font-bold text-[#1D1D1F] tracking-[-0.03em] leading-none">
                    {item.stat}
                  </div>
                  <div className="text-[14px] font-semibold text-[#1D1D1F] mt-2">
                    {item.label}
                  </div>
                  <div className="text-[12px] text-[#86868B] mt-1">
                    {item.sub}
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* ──────────────────────────────────────────
          FINAL CTA
          ────────────────────────────────────────── */}
      <section className="py-24 px-4 sm:px-6">
        <ScrollReveal>
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="text-[clamp(2rem,5vw,3rem)] font-bold text-[#1D1D1F] tracking-[-0.02em] mb-4">
              Your face. Your avatar.
              <br />
              <span className="text-[#6E6E73]">Your rules.</span>
            </h2>
            <p className="text-[17px] text-[#6E6E73] mb-8 max-w-md mx-auto">
              Free forever. No account required. Start creating in seconds.
            </p>
            <a
              href="/studio"
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-[20px] bg-[#1D1D1F] text-white font-semibold text-[15px] hover:bg-[#333336] transition-all shadow-[0_4px_16px_rgba(0,0,0,0.12)] hover:shadow-[0_8px_24px_rgba(0,0,0,0.18)] hover:-translate-y-0.5"
            >
              Create Your Identity
              <span className="text-[18px]">&rarr;</span>
            </a>
          </div>
        </ScrollReveal>
      </section>

      {/* Bottom spacer for footer breathing room */}
      <div className="h-8" />
    </div>
  );
}
