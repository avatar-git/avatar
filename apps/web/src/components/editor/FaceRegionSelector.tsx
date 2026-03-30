'use client';

import React, { useCallback, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export type FaceRegion =
  | 'forehead'
  | 'brow'
  | 'eyes'
  | 'nose'
  | 'cheeks'
  | 'mouth'
  | 'jaw'
  | 'chin'
  | 'ears';

export interface FaceRegionSelectorProps {
  /** Called when a face region is selected */
  onRegionSelect?: (region: FaceRegion) => void;
  /** Currently active region */
  activeRegion?: FaceRegion | null;
  /** Width of the component (default 240) */
  width?: number;
  className?: string;
}

/* ------------------------------------------------------------------ */
/*  Region definitions                                                 */
/* ------------------------------------------------------------------ */

interface RegionDef {
  id: FaceRegion;
  label: string;
  /** SVG path describing the clickable region (on a 200x280 viewBox) */
  path: string;
  /** Label anchor point */
  labelPos: { x: number; y: number };
}

// Simplified face outline regions on a 200x280 coordinate space.
// The face oval spans roughly x: 40-160, y: 20-260.
const REGIONS: RegionDef[] = [
  {
    id: 'forehead',
    label: 'Forehead',
    path: 'M60,55 Q100,20 140,55 L140,85 Q100,75 60,85 Z',
    labelPos: { x: 100, y: 65 },
  },
  {
    id: 'brow',
    label: 'Brows',
    path: 'M55,85 Q100,72 145,85 L145,100 Q100,90 55,100 Z',
    labelPos: { x: 100, y: 92 },
  },
  {
    id: 'eyes',
    label: 'Eyes',
    path: 'M52,100 Q100,88 148,100 L148,130 Q100,118 52,130 Z',
    labelPos: { x: 100, y: 114 },
  },
  {
    id: 'nose',
    label: 'Nose',
    path: 'M85,128 L115,128 L120,170 Q100,178 80,170 Z',
    labelPos: { x: 100, y: 152 },
  },
  {
    id: 'cheeks',
    label: 'Cheeks',
    // Two-part: left and right cheek combined into one region
    path: 'M48,115 L80,120 L78,175 Q60,185 45,170 Z M120,120 L152,115 Q155,170 140,185 L122,175 Z',
    labelPos: { x: 100, y: 148 },
  },
  {
    id: 'mouth',
    label: 'Mouth',
    path: 'M72,180 Q100,172 128,180 L130,210 Q100,220 70,210 Z',
    labelPos: { x: 100, y: 196 },
  },
  {
    id: 'jaw',
    label: 'Jaw',
    path: 'M45,175 L70,185 L68,218 Q55,225 45,210 Z M130,185 L155,175 L155,210 Q145,225 132,218 Z',
    labelPos: { x: 100, y: 218 },
  },
  {
    id: 'chin',
    label: 'Chin',
    path: 'M72,218 Q100,225 128,218 L125,245 Q100,260 75,245 Z',
    labelPos: { x: 100, y: 240 },
  },
  {
    id: 'ears',
    label: 'Ears',
    path: 'M38,95 L48,95 L48,150 L38,150 Q30,125 38,95 Z M152,95 L162,95 Q170,125 162,150 L152,150 Z',
    labelPos: { x: 100, y: 128 },
  },
];

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

const ACCENT_COLOR = '#6366f1';
const HOVER_COLOR = '#8b5cf6';

export const FaceRegionSelector: React.FC<FaceRegionSelectorProps> = ({
  onRegionSelect,
  activeRegion = null,
  width = 240,
  className,
}) => {
  const [hoveredRegion, setHoveredRegion] = useState<FaceRegion | null>(null);

  const viewBoxWidth = 200;
  const viewBoxHeight = 280;
  const scale = width / viewBoxWidth;
  const height = viewBoxHeight * scale;

  const handleClick = useCallback(
    (region: FaceRegion) => {
      onRegionSelect?.(region);
    },
    [onRegionSelect],
  );

  const activeOrHovered = hoveredRegion ?? activeRegion;
  const activeDef = activeOrHovered ? REGIONS.find((r) => r.id === activeOrHovered) : null;

  return (
    <div
      className={className}
      style={{
        width,
        position: 'relative',
        fontFamily: "'Inter', system-ui, sans-serif",
      }}
    >
      {/* Glass panel */}
      <div
        style={{
          position: 'relative',
          width,
          height: height + 48,
          borderRadius: 16,
          background: 'rgba(19, 27, 46, 0.4)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          border: '1px solid rgba(73, 68, 84, 0.2)',
          padding: 16,
          overflow: 'hidden',
        }}
      >
        {/* Heading */}
        <h3
          style={{
            margin: '0 0 8px 0',
            fontFamily: "'Manrope', 'Inter', sans-serif",
            fontSize: 13,
            fontWeight: 700,
            color: '#f8fafc',
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
          }}
        >
          Face Regions
        </h3>

        <svg
          width={width - 32}
          height={height - 16}
          viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
          style={{ display: 'block', margin: '0 auto' }}
        >
          {/* Face outline */}
          <ellipse
            cx={100}
            cy={150}
            rx={62}
            ry={100}
            fill="none"
            stroke="rgba(73, 68, 84, 0.35)"
            strokeWidth={1.5}
          />

          {/* Clickable regions */}
          {REGIONS.map((region) => {
            const isActive = activeRegion === region.id;
            const isHovered = hoveredRegion === region.id;
            const highlight = isActive || isHovered;

            return (
              <g key={region.id}>
                <motion.path
                  d={region.path}
                  fill={
                    highlight
                      ? isActive
                        ? `${ACCENT_COLOR}35`
                        : `${HOVER_COLOR}20`
                      : 'transparent'
                  }
                  stroke={highlight ? ACCENT_COLOR : 'rgba(73, 68, 84, 0.2)'}
                  strokeWidth={highlight ? 2 : 1}
                  style={{ cursor: 'pointer' }}
                  animate={{
                    fill: highlight
                      ? isActive
                        ? `${ACCENT_COLOR}35`
                        : `${HOVER_COLOR}20`
                      : 'rgba(0,0,0,0)',
                  }}
                  transition={{ duration: 0.15 }}
                  onPointerEnter={() => setHoveredRegion(region.id)}
                  onPointerLeave={() => setHoveredRegion(null)}
                  onClick={() => handleClick(region.id)}
                />
              </g>
            );
          })}

          {/* Simple face features for orientation */}
          {/* Eyes */}
          <ellipse cx={78} cy={115} rx={12} ry={7} fill="none" stroke="rgba(148,163,184,0.4)" strokeWidth={1} />
          <ellipse cx={122} cy={115} rx={12} ry={7} fill="none" stroke="rgba(148,163,184,0.4)" strokeWidth={1} />
          {/* Pupils */}
          <circle cx={78} cy={115} r={3} fill="rgba(148,163,184,0.35)" />
          <circle cx={122} cy={115} r={3} fill="rgba(148,163,184,0.35)" />
          {/* Brows */}
          <path d="M64,100 Q78,92 92,100" fill="none" stroke="rgba(148,163,184,0.35)" strokeWidth={1.5} />
          <path d="M108,100 Q122,92 136,100" fill="none" stroke="rgba(148,163,184,0.35)" strokeWidth={1.5} />
          {/* Nose */}
          <path d="M100,128 L95,165 Q100,170 105,165 Z" fill="none" stroke="rgba(148,163,184,0.3)" strokeWidth={1} />
          {/* Mouth */}
          <path d="M82,195 Q100,210 118,195" fill="none" stroke="rgba(148,163,184,0.4)" strokeWidth={1.5} />
        </svg>

        {/* Active region label tooltip */}
        <AnimatePresence>
          {activeDef && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              style={{
                position: 'absolute',
                bottom: 12,
                left: '50%',
                transform: 'translateX(-50%)',
                background: 'rgba(19, 27, 46, 0.85)',
                backdropFilter: 'blur(8px)',
                WebkitBackdropFilter: 'blur(8px)',
                border: `1px solid ${ACCENT_COLOR}40`,
                borderRadius: 6,
                padding: '3px 10px',
                fontSize: 11,
                fontWeight: 600,
                color: ACCENT_COLOR,
                whiteSpace: 'nowrap',
                boxShadow: `0 0 12px ${ACCENT_COLOR}30`,
              }}
            >
              {activeDef.label}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default FaceRegionSelector;
