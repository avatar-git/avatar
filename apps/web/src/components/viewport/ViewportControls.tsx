import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export type CameraPreset = 'face-closeup' | 'full-body' | 'three-quarter' | 'profile';

export interface ViewportControlsProps {
  autoRotate: boolean;
  isFullscreen: boolean;
  onAutoRotateToggle: () => void;
  onScreenshot: () => void;
  onFullscreen: () => void;
  onResetCamera: () => void;
  onCameraPreset: (preset: CameraPreset) => void;
}

/* ------------------------------------------------------------------ */
/*  Inline SVG icons                                                   */
/* ------------------------------------------------------------------ */

const iconProps = {
  width: 18,
  height: 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function RotateIcon() {
  return (
    <svg {...iconProps}>
      <path d="M21.5 2v6h-6" />
      <path d="M21.34 13.02A9 9 0 1 1 18.57 4.6L21.5 8" />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg {...iconProps}>
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

function FullscreenIcon() {
  return (
    <svg {...iconProps}>
      <polyline points="15 3 21 3 21 9" />
      <polyline points="9 21 3 21 3 15" />
      <line x1="21" y1="3" x2="14" y2="10" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}

function ExitFullscreenIcon() {
  return (
    <svg {...iconProps}>
      <polyline points="4 14 10 14 10 20" />
      <polyline points="20 10 14 10 14 4" />
      <line x1="14" y1="10" x2="21" y2="3" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}

function ResetIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}

function FaceIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="10" r="7" />
      <circle cx="9.5" cy="9" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="9" r="0.8" fill="currentColor" stroke="none" />
      <path d="M9.5 12.5a3.5 3.5 0 0 0 5 0" />
    </svg>
  );
}

function BodyIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="5" r="2.5" />
      <path d="M8 10h8" />
      <path d="M12 7.5v8" />
      <path d="M9 22l3-6.5 3 6.5" />
    </svg>
  );
}

function ThreeQuarterIcon() {
  return (
    <svg {...iconProps}>
      <path d="M12 3c-5 0-9 4-9 9s4 9 9 9" />
      <path d="M12 3v18" />
      <ellipse cx="12" cy="12" rx="9" ry="9" strokeDasharray="4 3" />
    </svg>
  );
}

function ProfileIcon() {
  return (
    <svg {...iconProps}>
      <path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  Reusable button                                                    */
/* ------------------------------------------------------------------ */

interface ControlButtonProps {
  onClick: () => void;
  active?: boolean;
  title: string;
  children: React.ReactNode;
}

function ControlButton({ onClick, active = false, title, children }: ControlButtonProps) {
  return (
    <motion.button
      onClick={onClick}
      title={title}
      whileHover={{ scale: 1.12, backgroundColor: 'rgba(208,188,255,0.15)' }}
      whileTap={{ scale: 0.92 }}
      className="relative flex items-center justify-center w-9 h-9 rounded-[0.25rem] transition-colors"
      style={{
        color: active ? '#d0bcff' : '#dae2fc',
        backgroundColor: active ? 'rgba(208,188,255,0.12)' : 'transparent',
      }}
    >
      {children}
    </motion.button>
  );
}

/* ------------------------------------------------------------------ */
/*  Divider                                                            */
/* ------------------------------------------------------------------ */

function Divider() {
  return (
    <div
      className="w-px h-5 mx-1"
      style={{ backgroundColor: 'rgba(73,68,84,0.4)' }}
    />
  );
}

/* ------------------------------------------------------------------ */
/*  Camera preset data                                                 */
/* ------------------------------------------------------------------ */

const PRESET_CONFIG: { key: CameraPreset; label: string; Icon: React.FC }[] = [
  { key: 'face-closeup', label: 'Face Close-up', Icon: FaceIcon },
  { key: 'full-body', label: 'Full Body', Icon: BodyIcon },
  { key: 'three-quarter', label: '3/4 View', Icon: ThreeQuarterIcon },
  { key: 'profile', label: 'Profile', Icon: ProfileIcon },
];

/* ------------------------------------------------------------------ */
/*  Main component                                                     */
/* ------------------------------------------------------------------ */

export const ViewportControls: React.FC<ViewportControlsProps> = ({
  autoRotate,
  isFullscreen,
  onAutoRotateToggle,
  onScreenshot,
  onFullscreen,
  onResetCamera,
  onCameraPreset,
}) => {
  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 20 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 px-3 py-2 rounded-[0.25rem]"
        style={{
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          backgroundColor: 'rgba(19,27,46,0.40)',
          border: '1px solid rgba(73,68,84,0.20)',
          boxShadow: '0 8px 32px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.04)',
        }}
      >
        {/* Action buttons */}
        <ControlButton
          onClick={onAutoRotateToggle}
          active={autoRotate}
          title={autoRotate ? 'Stop rotation' : 'Auto-rotate'}
        >
          <RotateIcon />
        </ControlButton>

        <ControlButton onClick={onScreenshot} title="Take screenshot">
          <CameraIcon />
        </ControlButton>

        <ControlButton onClick={onFullscreen} title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
          {isFullscreen ? <ExitFullscreenIcon /> : <FullscreenIcon />}
        </ControlButton>

        <ControlButton onClick={onResetCamera} title="Reset camera">
          <ResetIcon />
        </ControlButton>

        <Divider />

        {/* Camera presets */}
        {PRESET_CONFIG.map(({ key, label, Icon }) => (
          <ControlButton key={key} onClick={() => onCameraPreset(key)} title={label}>
            <Icon />
          </ControlButton>
        ))}
      </motion.div>
    </AnimatePresence>
  );
};

export default ViewportControls;
