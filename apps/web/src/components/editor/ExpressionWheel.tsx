'use client';

import React, { useCallback, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export type EmotionName =
  | 'Happy'
  | 'Sad'
  | 'Surprised'
  | 'Angry'
  | 'Disgusted'
  | 'Fearful'
  | 'Excited'
  | 'Wink';

export interface EmotionWeights {
  [blendshape: string]: number;
}

export interface ExpressionWheelProps {
  /** Size of the wheel in px (default 300) */
  size?: number;
  /** Called whenever the blended expression weights change */
  onExpressionChange?: (weights: EmotionWeights) => void;
  className?: string;
}

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

interface EmotionDef {
  name: EmotionName;
  angle: number; // degrees, 0 = top (12-o'clock), clockwise
  color: string;
  emoji: string;
  blendshapes: Record<string, number>;
}

const EMOTIONS: EmotionDef[] = [
  {
    name: 'Happy',
    angle: 0,
    color: '#4cd7f6',
    emoji: '😊',
    blendshapes: { jawOpen: 0.1, mouthSmileLeft: 0.8, mouthSmileRight: 0.8, cheekPuff: 0.3 },
  },
  {
    name: 'Excited',
    angle: 45,
    color: '#ff9ecd',
    emoji: '🤩',
    blendshapes: {
      jawOpen: 0.3,
      mouthSmileLeft: 1.0,
      mouthSmileRight: 1.0,
      eyeWideLeft: 0.3,
      cheekPuff: 0.4,
    },
  },
  {
    name: 'Surprised',
    angle: 90,
    color: '#ffb95f',
    emoji: '😲',
    blendshapes: { browInnerUp: 0.8, eyeWideLeft: 0.7, eyeWideRight: 0.7, jawOpen: 0.5 },
  },
  {
    name: 'Angry',
    angle: 135,
    color: '#ff6b6b',
    emoji: '😠',
    blendshapes: {
      browDownLeft: 0.8,
      browDownRight: 0.8,
      mouthFrownLeft: 0.5,
      noseSneerLeft: 0.6,
    },
  },
  {
    name: 'Disgusted',
    angle: 180,
    color: '#6bff8a',
    emoji: '🤢',
    blendshapes: {
      noseSneerLeft: 0.8,
      noseSneerRight: 0.8,
      mouthUpperUpLeft: 0.5,
      browDownLeft: 0.3,
    },
  },
  {
    name: 'Sad',
    angle: 225,
    color: '#A89DB4',
    emoji: '😢',
    blendshapes: {
      browInnerUp: 0.6,
      mouthFrownLeft: 0.7,
      mouthFrownRight: 0.7,
      jawOpen: 0.05,
    },
  },
  {
    name: 'Fearful',
    angle: 270,
    color: '#d0bcff',
    emoji: '😨',
    blendshapes: {
      browInnerUp: 0.9,
      eyeWideLeft: 0.6,
      eyeWideRight: 0.6,
      mouthFrownLeft: 0.4,
    },
  },
  {
    name: 'Wink',
    angle: 315,
    color: '#ffd700',
    emoji: '😉',
    blendshapes: { eyeBlinkRight: 0.9, mouthSmileLeft: 0.5, mouthSmileRight: 0.3 },
  },
];

const DEAD_ZONE = 0.12; // fraction of radius below which we stay neutral

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

/** Convert degrees to radians */
function deg2rad(deg: number) {
  return (deg * Math.PI) / 180;
}

/** Normalize angle to [0, 360) */
function normAngle(a: number) {
  return ((a % 360) + 360) % 360;
}

/**
 * Given a pointer angle (0 = top, CW) and distance [0,1],
 * compute per-emotion blend weights.
 * Neighbouring emotions share weight when dragging between them.
 */
function computeBlend(
  angleDeg: number,
  intensity: number,
): { emotionWeights: Record<EmotionName, number>; blendshapes: EmotionWeights } {
  const emotionWeights: Record<string, number> = {};
  const blendshapes: EmotionWeights = {};

  if (intensity <= 0) return { emotionWeights: emotionWeights as Record<EmotionName, number>, blendshapes };

  // Find the two closest emotions by angular distance
  let sorted = EMOTIONS.map((e) => {
    let diff = normAngle(angleDeg - e.angle);
    if (diff > 180) diff = 360 - diff;
    return { emotion: e, diff };
  }).sort((a, b) => a.diff - b.diff);

  const closest = sorted[0];
  const secondClosest = sorted[1];

  // Angular span between adjacent emotions = 45 deg
  const span = 45;
  const half = span / 2;

  if (closest.diff <= 1) {
    // Almost exactly on one emotion
    emotionWeights[closest.emotion.name] = intensity;
  } else if (closest.diff < half && secondClosest.diff < half) {
    // Between two emotions: linear interpolation
    const total = closest.diff + secondClosest.diff;
    const w1 = 1 - closest.diff / total;
    const w2 = 1 - secondClosest.diff / total;
    emotionWeights[closest.emotion.name] = w1 * intensity;
    emotionWeights[secondClosest.emotion.name] = w2 * intensity;
  } else {
    // Lean toward the dominant one, fade the secondary
    const ratio = Math.max(0, 1 - closest.diff / half);
    emotionWeights[closest.emotion.name] = intensity;
    if (secondClosest.diff < span) {
      const secondRatio = Math.max(0, 1 - secondClosest.diff / span);
      emotionWeights[secondClosest.emotion.name] = secondRatio * intensity * 0.5;
    }
    void ratio; // used implicitly via primary weight
  }

  // Merge blendshapes
  for (const [name, weight] of Object.entries(emotionWeights)) {
    const emotion = EMOTIONS.find((e) => e.name === name);
    if (!emotion) continue;
    for (const [bs, val] of Object.entries(emotion.blendshapes)) {
      blendshapes[bs] = Math.min(1, (blendshapes[bs] ?? 0) + val * weight);
    }
  }

  return { emotionWeights: emotionWeights as Record<EmotionName, number>, blendshapes };
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export const ExpressionWheel: React.FC<ExpressionWheelProps> = ({
  size = 300,
  onExpressionChange,
  className,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const [activeWeights, setActiveWeights] = useState<Record<EmotionName, number>>({} as any);
  const [intensity, setIntensity] = useState(0);

  const center = size / 2;
  const outerRadius = size / 2 - 20;
  const nodeRadius = 18;

  // Convert SVG-relative pointer pos to angle (0=top, CW) and normalised distance
  const processPointer = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const x = clientX - rect.left - center;
      const y = clientY - rect.top - center;

      // distance normalised to [0, 1]
      const dist = Math.min(1, Math.sqrt(x * x + y * y) / outerRadius);

      // angle: atan2 gives 0=right, CCW. Convert to 0=top, CW.
      let angleDeg = (Math.atan2(x, -y) * 180) / Math.PI;
      angleDeg = normAngle(angleDeg);

      const effectiveIntensity = dist < DEAD_ZONE ? 0 : (dist - DEAD_ZONE) / (1 - DEAD_ZONE);

      setPointerPos({ x: x + center, y: y + center });
      setIntensity(effectiveIntensity);

      const { emotionWeights, blendshapes } = computeBlend(angleDeg, effectiveIntensity);
      setActiveWeights(emotionWeights);
      onExpressionChange?.(blendshapes);
    },
    [center, outerRadius, onExpressionChange],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      setIsDragging(true);
      (e.target as Element).setPointerCapture?.(e.pointerId);
      processPointer(e.clientX, e.clientY);
    },
    [processPointer],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!isDragging) return;
      processPointer(e.clientX, e.clientY);
    },
    [isDragging, processPointer],
  );

  const handlePointerUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleEmotionClick = useCallback(
    (emotion: EmotionDef) => {
      const weights: Record<string, number> = { [emotion.name]: 1 };
      setActiveWeights(weights as Record<EmotionName, number>);
      setIntensity(1);

      // Place pointer at the emotion node for visual feedback
      const rad = deg2rad(emotion.angle - 90);
      setPointerPos({
        x: center + Math.cos(rad) * outerRadius,
        y: center + Math.sin(rad) * outerRadius,
      });

      const blendshapes: EmotionWeights = {};
      for (const [bs, val] of Object.entries(emotion.blendshapes)) {
        blendshapes[bs] = val;
      }
      onExpressionChange?.(blendshapes);
    },
    [center, outerRadius, onExpressionChange],
  );

  // Determine dominant emotion for label display
  const dominantEmotion = Object.entries(activeWeights).sort(
    ([, a], [, b]) => b - a,
  )[0] as [EmotionName, number] | undefined;

  const dominantDef = dominantEmotion
    ? EMOTIONS.find((e) => e.name === dominantEmotion[0])
    : undefined;

  return (
    <div
      className={className}
      style={{
        width: size,
        height: size,
        position: 'relative',
        fontFamily: "'Inter', system-ui, sans-serif",
      }}
    >
      {/* Glass panel backdrop */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: '50%',
          background: 'rgba(19, 27, 46, 0.4)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          border: '1px solid rgba(73, 68, 84, 0.2)',
        }}
      />

      <svg
        ref={svgRef}
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{
          position: 'relative',
          zIndex: 1,
          cursor: isDragging ? 'grabbing' : 'grab',
          touchAction: 'none',
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <defs>
          {/* Gradient glow for active direction */}
          {dominantDef && intensity > 0 && (
            <radialGradient id="activeGlow" cx="50%" cy="50%" r="50%">
              <stop
                offset="0%"
                stopColor={dominantDef.color}
                stopOpacity={0.3 * intensity}
              />
              <stop offset="100%" stopColor={dominantDef.color} stopOpacity={0} />
            </radialGradient>
          )}
        </defs>

        {/* Active glow background */}
        {dominantDef && intensity > 0 && (
          <circle cx={center} cy={center} r={outerRadius} fill="url(#activeGlow)" />
        )}

        {/* Connection lines from center to each emotion node */}
        {EMOTIONS.map((emotion) => {
          const rad = deg2rad(emotion.angle - 90);
          const ex = center + Math.cos(rad) * outerRadius;
          const ey = center + Math.sin(rad) * outerRadius;
          const isActive = (activeWeights[emotion.name] ?? 0) > 0.01;

          return (
            <line
              key={`line-${emotion.name}`}
              x1={center}
              y1={center}
              x2={ex}
              y2={ey}
              stroke={isActive ? emotion.color : 'rgba(73, 68, 84, 0.3)'}
              strokeWidth={isActive ? 2 : 1}
              strokeDasharray={isActive ? undefined : '4 4'}
              opacity={isActive ? 0.8 : 0.4}
            />
          );
        })}

        {/* Emotion nodes */}
        {EMOTIONS.map((emotion) => {
          const rad = deg2rad(emotion.angle - 90);
          const ex = center + Math.cos(rad) * outerRadius;
          const ey = center + Math.sin(rad) * outerRadius;
          const w = activeWeights[emotion.name] ?? 0;
          const isActive = w > 0.01;

          return (
            <g
              key={emotion.name}
              onClick={(e) => {
                e.stopPropagation();
                handleEmotionClick(emotion);
              }}
              style={{ cursor: 'pointer' }}
            >
              {/* Active pulse glow */}
              {isActive && (
                <circle
                  cx={ex}
                  cy={ey}
                  r={nodeRadius + 8}
                  fill="none"
                  stroke={emotion.color}
                  strokeWidth={2}
                  opacity={0.4 * w}
                >
                  <animate
                    attributeName="r"
                    values={`${nodeRadius + 4};${nodeRadius + 12};${nodeRadius + 4}`}
                    dur="1.5s"
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="opacity"
                    values={`${0.5 * w};${0.15 * w};${0.5 * w}`}
                    dur="1.5s"
                    repeatCount="indefinite"
                  />
                </circle>
              )}

              {/* Node background */}
              <circle
                cx={ex}
                cy={ey}
                r={nodeRadius}
                fill={isActive ? emotion.color : 'rgba(19, 27, 46, 0.7)'}
                stroke={emotion.color}
                strokeWidth={isActive ? 2.5 : 1.5}
                opacity={isActive ? 1 : 0.6}
                style={{
                  filter: isActive
                    ? `drop-shadow(0 0 10px ${emotion.color})`
                    : undefined,
                }}
              />

              {/* Emoji */}
              <text
                x={ex}
                y={ey}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={14}
                style={{ pointerEvents: 'none' }}
              >
                {emotion.emoji}
              </text>

              {/* Label */}
              <text
                x={ex}
                y={ey + nodeRadius + 14}
                textAnchor="middle"
                fill={isActive ? emotion.color : '#A89DB4'}
                fontSize={10}
                fontFamily="'Inter', sans-serif"
                fontWeight={isActive ? 600 : 400}
                style={{ pointerEvents: 'none' }}
              >
                {emotion.name}
              </text>
            </g>
          );
        })}

        {/* Center neutral node */}
        <circle
          cx={center}
          cy={center}
          r={22}
          fill={intensity < 0.01 ? 'rgba(99, 102, 241, 0.3)' : 'rgba(19, 27, 46, 0.6)'}
          stroke={intensity < 0.01 ? '#6366f1' : 'rgba(73, 68, 84, 0.4)'}
          strokeWidth={2}
          style={{
            filter: intensity < 0.01 ? 'drop-shadow(0 0 8px rgba(99, 102, 241, 0.4))' : undefined,
          }}
        />
        <text
          x={center}
          y={center}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={16}
          style={{ pointerEvents: 'none' }}
        >
          😐
        </text>

        {/* Drag indicator line */}
        {isDragging && pointerPos && intensity > 0.01 && (
          <line
            x1={center}
            y1={center}
            x2={pointerPos.x}
            y2={pointerPos.y}
            stroke={dominantDef?.color ?? '#6366f1'}
            strokeWidth={3}
            strokeLinecap="round"
            opacity={0.7}
          />
        )}
      </svg>

      {/* Floating intensity label */}
      <AnimatePresence>
        {dominantEmotion && intensity > 0.01 && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            style={{
              position: 'absolute',
              bottom: -32,
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'rgba(19, 27, 46, 0.8)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              border: `1px solid ${dominantDef?.color ?? '#494454'}40`,
              borderRadius: 8,
              padding: '4px 12px',
              whiteSpace: 'nowrap',
              fontFamily: "'Inter', sans-serif",
              fontSize: 12,
              fontWeight: 600,
              color: dominantDef?.color ?? '#f8fafc',
              boxShadow: `0 0 15px ${dominantDef?.color ?? '#6366f1'}60`,
            }}
          >
            {dominantEmotion[0]} — {Math.round(dominantEmotion[1] * 100)}%
            {Object.entries(activeWeights)
              .filter(([name, w]) => name !== dominantEmotion[0] && w > 0.05)
              .map(([name, w]) => ` + ${name} ${Math.round(w * 100)}%`)
              .join('')}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ExpressionWheel;
