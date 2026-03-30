"use client";

/**
 * AudioVisualizer — Waveform + VU meter for voice-driven animation
 *
 * Shows a real-time audio waveform/spectrum and volume meter
 * during voice recording. Designed to be used alongside LiveCameraCapture
 * for voice-driven avatar animation.
 */

import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface Props {
  /** Whether the visualizer should be actively listening. */
  active?: boolean;
  /** Called with current volume level each frame (0-1). */
  onVolumeChange?: (volume: number) => void;
  /** Number of frequency bars to display. */
  barCount?: number;
  /** Height of the visualizer in pixels. */
  height?: number;
}

/** Map a value from [0, 255] to [0, 1]. */
function normalize(value: number): number {
  return value / 255;
}

export default function AudioVisualizer({
  active = true,
  onVolumeChange,
  barCount = 32,
  height = 120,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const dataArrayRef = useRef<Uint8Array | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [volume, setVolume] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [frequencies, setFrequencies] = useState<number[]>(new Array(barCount).fill(0));

  // Initialize audio stream and analyser
  const startListening = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.7;
      source.connect(analyser);
      analyserRef.current = analyser;

      dataArrayRef.current = new Uint8Array(analyser.frequencyBinCount);
      setIsListening(true);
    } catch {
      setError("Microphone access required for audio visualization.");
    }
  }, []);

  // Stop listening
  const stopListening = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    audioCtxRef.current?.close();
    analyserRef.current = null;
    streamRef.current = null;
    audioCtxRef.current = null;
    dataArrayRef.current = null;
    setIsListening(false);
    setVolume(0);
    setFrequencies(new Array(barCount).fill(0));
  }, [barCount]);

  // Auto-start/stop based on active prop
  useEffect(() => {
    if (active && !isListening) {
      startListening();
    } else if (!active && isListening) {
      stopListening();
    }
    return () => {
      if (isListening) stopListening();
    };
  }, [active]);

  // Animation loop for visualizer
  useEffect(() => {
    if (!isListening || !analyserRef.current || !dataArrayRef.current) return;

    const draw = () => {
      const analyser = analyserRef.current;
      const dataArray = dataArrayRef.current;
      if (!analyser || !dataArray) return;

      analyser.getByteFrequencyData(dataArray as Uint8Array<ArrayBuffer>);

      // Compute RMS volume
      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i] * dataArray[i];
      }
      const rms = Math.sqrt(sum / dataArray.length) / 255;
      setVolume(rms);
      onVolumeChange?.(rms);

      // Down-sample frequency data to barCount bins
      const binSize = Math.floor(dataArray.length / barCount);
      const bars: number[] = [];
      for (let i = 0; i < barCount; i++) {
        let avg = 0;
        const start = i * binSize;
        for (let j = start; j < start + binSize && j < dataArray.length; j++) {
          avg += normalize(dataArray[j]);
        }
        bars.push(avg / binSize);
      }
      setFrequencies(bars);

      // Draw to canvas for a smooth waveform overlay
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          // Waveform line
          analyser.getByteTimeDomainData(dataArray as Uint8Array<ArrayBuffer>);
          ctx.beginPath();
          ctx.strokeStyle = "rgba(129, 140, 248, 0.5)"; // indigo-400
          ctx.lineWidth = 1.5;
          const sliceWidth = w / dataArray.length;
          let x = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const v = dataArray[i] / 128.0;
            const y = (v * h) / 2;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
            x += sliceWidth;
          }
          ctx.stroke();
        }
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isListening, barCount, onVolumeChange]);

  // VU meter color
  const vuColor =
    volume >= 0.7
      ? "bg-red-500"
      : volume >= 0.4
        ? "bg-yellow-500"
        : "bg-green-500";

  const vuGlow =
    volume >= 0.7
      ? "shadow-red-500/30"
      : volume >= 0.4
        ? "shadow-yellow-500/30"
        : "shadow-green-500/30";

  if (error) {
    return (
      <div className="glass-panel px-4 py-3 rounded-xl text-amber-400 text-xs text-center">
        {error}
      </div>
    );
  }

  return (
    <div className="glass-panel p-4 rounded-xl space-y-3">
      {/* Header with VU meter */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-widest">
            Audio
          </h3>
          {isListening && (
            <motion.div
              animate={{ opacity: [1, 0.4, 1] }}
              transition={{ repeat: Infinity, duration: 1.5 }}
              className="w-1.5 h-1.5 rounded-full bg-green-500"
            />
          )}
        </div>

        {/* VU meter */}
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-slate-500 font-mono">
            {Math.round(volume * 100)}%
          </span>
          <div className="w-20 h-2 rounded-full bg-white/10 overflow-hidden">
            <motion.div
              className={`h-full rounded-full ${vuColor} shadow-sm ${vuGlow}`}
              animate={{ width: `${Math.min(100, volume * 100)}%` }}
              transition={{ duration: 0.05 }}
            />
          </div>
        </div>
      </div>

      {/* Frequency bars */}
      <div
        className="flex items-end gap-[2px] justify-center"
        style={{ height }}
      >
        <AnimatePresence>
          {frequencies.map((val, i) => (
            <motion.div
              key={i}
              className="flex-1 rounded-t-sm bg-gradient-to-t from-indigo-500/60 to-violet-500/60"
              animate={{ height: `${Math.max(2, val * 100)}%` }}
              transition={{ duration: 0.05 }}
            />
          ))}
        </AnimatePresence>
      </div>

      {/* Hidden canvas for waveform drawing (could be displayed if needed) */}
      <canvas
        ref={canvasRef}
        width={320}
        height={40}
        className="w-full h-10 rounded-lg opacity-70"
      />

      {/* Toggle button */}
      <button
        onClick={() => {
          if (isListening) stopListening();
          else startListening();
        }}
        className={`
          w-full py-2 rounded-lg text-xs font-medium
          border transition-all duration-200
          ${isListening
            ? "text-red-400 border-red-500/30 bg-red-500/10 hover:bg-red-500/15"
            : "text-slate-400 border-white/10 bg-white/5 hover:bg-white/8"
          }
        `}
      >
        {isListening ? "Stop Listening" : "Start Listening"}
      </button>
    </div>
  );
}
