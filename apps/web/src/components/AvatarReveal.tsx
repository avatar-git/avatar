"use client";

/**
 * Avatar Reveal — Dramatic Cinematic Reveal Sequence
 *
 * A 2.5-second choreographed reveal when the avatar is first generated:
 *   0.0 - 0.5s: Dark screen with building glow
 *   0.5 - 1.5s: Avatar fades in with scale animation
 *   1.5 - 2.0s: Likeness score counter animates up
 *   2.0 - 2.5s: "Your avatar is ready" text + continue button
 *
 * Used between the processing and editor states.
 */

import { useState, useEffect, useCallback, lazy, Suspense } from "react";
import { motion, AnimatePresence, useMotionValue, useTransform, animate } from "framer-motion";
import type { AvatarResult } from "@/hooks/useAvatarPipeline";

const AvatarViewport = lazy(() => import("@/components/AvatarViewport"));

interface AvatarRevealProps {
  result: AvatarResult;
  /** Real verification score from pipeline, or null if not yet computed */
  verificationScore: number | null;
  onComplete: () => void;
}

/** Animated counter that counts from 0 to a target value */
function AnimatedScore({ target, color }: { target: number; color: string }) {
  const count = useMotionValue(0);
  const rounded = useTransform(count, (v) => Math.round(v * 10) / 10);
  const [display, setDisplay] = useState("0.0");

  useEffect(() => {
    const controls = animate(count, target, {
      duration: 0.8,
      ease: "easeOut",
    });

    const unsub = rounded.on("change", (v) => {
      setDisplay(v.toFixed(1));
    });

    return () => {
      controls.stop();
      unsub();
    };
  }, [count, rounded, target]);

  return (
    <span className="tabular-nums font-bold" style={{ color }}>
      {display}%
    </span>
  );
}

/** Burst particles for the score reveal */
function ScoreBurst({ color }: { color: string }) {
  const particles = Array.from({ length: 12 }, (_, i) => {
    const angle = (i / 12) * 360;
    const distance = 40 + Math.random() * 30;
    return {
      id: i,
      x: Math.cos((angle * Math.PI) / 180) * distance,
      y: Math.sin((angle * Math.PI) / 180) * distance,
    };
  });

  return (
    <div className="absolute inset-0 pointer-events-none">
      {particles.map((p) => (
        <motion.div
          key={p.id}
          className="absolute top-1/2 left-1/2 rounded-full"
          style={{
            width: 3 + (p.id % 3),
            height: 3 + (p.id % 3),
            backgroundColor: color,
          }}
          initial={{ x: 0, y: 0, opacity: 1 }}
          animate={{ x: p.x, y: p.y, opacity: 0 }}
          transition={{ duration: 0.8, ease: "easeOut", delay: 0.1 }}
        />
      ))}
    </div>
  );
}

function getScoreColor(score: number): string {
  if (score >= 85) return "#10B981";
  if (score >= 75) return "#F59E0B";
  return "#EF4444";
}

function getScoreLabel(score: number): string {
  if (score >= 95) return "Exceptional";
  if (score >= 85) return "Excellent";
  if (score >= 75) return "Good";
  return "Fair";
}

export default function AvatarReveal({ result, verificationScore, onComplete }: AvatarRevealProps) {
  const [phase, setPhase] = useState<"glow" | "reveal" | "score" | "ready">("glow");

  // Use real verification score if available; skip score phase if not computed
  const likenessScore = verificationScore;
  const hasScore = likenessScore !== null && likenessScore !== undefined;

  const scoreColor = hasScore ? getScoreColor(likenessScore) : "#a0a0a0";

  // Choreograph the phases
  useEffect(() => {
    const timers = [
      setTimeout(() => setPhase("reveal"), 500),
      setTimeout(() => setPhase("score"), 1500),
      setTimeout(() => setPhase("ready"), 2000),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  const handleContinue = useCallback(() => {
    onComplete();
  }, [onComplete]);

  return (
    <motion.div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0a0e1a]"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
    >
      {/* Phase 1: Building glow */}
      <motion.div
        className="absolute inset-0 pointer-events-none"
        animate={{
          background:
            phase === "glow"
              ? "radial-gradient(400px circle at 50% 50%, rgba(99,102,241,0.08), transparent 70%)"
              : "radial-gradient(600px circle at 50% 50%, rgba(99,102,241,0.15), transparent 70%)",
        }}
        transition={{ duration: 1, ease: "easeInOut" }}
      />

      {/* Avatar container */}
      <div className="relative">
        <AnimatePresence>
          {(phase === "reveal" || phase === "score" || phase === "ready") && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
              className="relative"
            >
              {/* Avatar preview container — renders real FLAME mesh via AvatarViewport */}
              <div
                className="w-64 h-64 sm:w-80 sm:h-80 rounded-2xl overflow-hidden border border-white/10 bg-slate-900/80 backdrop-blur-sm"
                style={{
                  boxShadow: `0 0 80px ${scoreColor}15, 0 0 160px rgba(99,102,241,0.08)`,
                }}
              >
                {result.vertices && result.faces ? (
                  <Suspense
                    fallback={
                      <div className="w-full h-full flex items-center justify-center">
                        <div className="w-8 h-8 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
                      </div>
                    }
                  >
                    <AvatarViewport
                      vertices={result.vertices}
                      faces={result.faces}
                      uvs={result.uvs}
                      texture={result.texture}
                      textureWidth={result.textureWidth}
                      textureHeight={result.textureHeight}
                      normalMap={result.normalMap}
                      aoMap={result.aoMap}
                    />
                  </Suspense>
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <div className="w-8 h-8 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
                  </div>
                )}
              </div>

              {/* Score badge */}
              <AnimatePresence>
                {(phase === "score" || phase === "ready") && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.4, ease: "easeOut" }}
                    className="absolute -bottom-6 left-1/2 -translate-x-1/2"
                  >
                    <div
                      className="relative px-6 py-3 rounded-full backdrop-blur-xl border flex items-center gap-3"
                      style={{
                        backgroundColor: `${scoreColor}10`,
                        borderColor: `${scoreColor}30`,
                      }}
                    >
                      <ScoreBurst color={scoreColor} />
                      <div className="text-2xl">
                        {hasScore ? (
                          <AnimatedScore target={likenessScore} color={scoreColor} />
                        ) : (
                          <span className="text-slate-300">Ready</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">
                        {hasScore ? (
                          <>Identity Match<br /><span style={{ color: scoreColor }}>{getScoreLabel(likenessScore)}</span></>
                        ) : (
                          "Avatar generated"
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Processing time badge */}
      <AnimatePresence>
        {(phase === "score" || phase === "ready") && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="mt-12 px-4 py-1.5 rounded-full bg-white/5 border border-white/10"
          >
            <span className="text-xs text-slate-400">
              Processed in{" "}
              <span className="text-white font-medium">
                {(result.processingTimeMs / 1000).toFixed(1)}s
              </span>
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* "Your avatar is ready" + continue button */}
      <AnimatePresence>
        {phase === "ready" && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="mt-8 flex flex-col items-center gap-5"
          >
            <p className="text-lg font-medium text-white">Your avatar is ready</p>
            <button
              type="button"
              onClick={handleContinue}
              className="px-8 py-3 rounded-full font-medium text-white bg-indigo-500 hover:bg-indigo-400 shadow-lg shadow-indigo-500/30 transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:ring-offset-2 focus:ring-offset-[#0a0e1a]"
              aria-label="Continue to the avatar editor"
            >
              Continue to Editor
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
