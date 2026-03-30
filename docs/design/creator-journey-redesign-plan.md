# Creator Journey Redesign Plan

**Swarm**: Morphaze Creative Excellence
**Status**: Ready for Implementation
**Priority**: P0 — Core product experience

---

## 1. Journey Overview

The creator journey is the emotional core of Morphaze. Every step — from opening the camera to downloading the final avatar — should feel premium, confident, and rewarding. This plan covers the full flow:

```
Capture → Processing → Reveal → Editor → Material/Finishing → Export
```

Each phase has a distinct emotional tone:

| Phase | Emotion | Tempo |
|---|---|---|
| Capture | Confidence, guidance | Calm, steady |
| Processing | Anticipation, trust | Building energy |
| Reveal | Delight, wow | Dramatic peak |
| Editor | Control, creativity | Focused, precise |
| Material | Refinement, craft | Detailed, patient |
| Export | Accomplishment, next-steps | Satisfying close |

---

## 2. Capture Flow Improvements

### Current Problems

- Camera UX feels utilitarian (plain video feed, minimal guidance).
- No confidence indicators (is my lighting okay? is my face positioned correctly?).
- No progressive feedback during the capture moment.

### Redesigned Capture UX

**Component**: `apps/web/src/components/capture/CaptureView.tsx`

#### 2.1 Camera Viewport

```tsx
<div className="relative w-full max-w-lg mx-auto aspect-[3/4] rounded-2xl overflow-hidden bg-black">
  {/* Live camera feed */}
  <video ref={videoRef} className="w-full h-full object-cover" autoPlay playsInline muted />

  {/* Face guide overlay */}
  <FaceGuideOverlay
    faceDetected={faceDetected}
    facePosition={facePosition}
    lightingQuality={lightingQuality}
  />

  {/* Quality indicators — top bar */}
  <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
    <QualityBadge
      icon={<Sun />}
      label="Lighting"
      status={lightingQuality} // 'poor' | 'fair' | 'good' | 'excellent'
    />
    <QualityBadge
      icon={<Focus />}
      label="Focus"
      status={focusQuality}
    />
    <QualityBadge
      icon={<Move />}
      label="Position"
      status={positionQuality}
    />
  </div>

  {/* Capture button — bottom center */}
  <div className="absolute bottom-8 left-1/2 -translate-x-1/2">
    <CaptureButton
      ready={allQualityGood}
      onCapture={handleCapture}
    />
  </div>
</div>
```

#### 2.2 FaceGuideOverlay

An SVG overlay that guides face positioning.

```tsx
// apps/web/src/components/capture/FaceGuideOverlay.tsx
<svg className="absolute inset-0 w-full h-full pointer-events-none">
  {/* Oval guide */}
  <ellipse
    cx="50%" cy="45%" rx="28%" ry="38%"
    fill="none"
    stroke={faceDetected ? '#6366F1' : 'rgba(255,255,255,0.3)'}
    strokeWidth="2"
    strokeDasharray={faceDetected ? 'none' : '8 4'}
    className="transition-all duration-500"
  />

  {/* Corner brackets for cinematic framing */}
  <CornerBrackets color={faceDetected ? '#6366F1' : 'rgba(255,255,255,0.2)'} />

  {/* Instruction text */}
  <text
    x="50%" y="88%"
    textAnchor="middle"
    className="fill-white/60 text-sm font-medium"
  >
    {getInstruction(faceDetected, facePosition, lightingQuality)}
  </text>
</svg>
```

**Instruction messages** (progressive):
1. "Position your face within the oval" (no face detected)
2. "Move slightly left/right/up/down" (face off-center)
3. "Improve lighting — face a window or light source" (poor lighting)
4. "Hold still..." (all good, pre-capture)
5. "Perfect! Tap to capture" (ready state)

#### 2.3 QualityBadge Component

```tsx
// apps/web/src/components/capture/QualityBadge.tsx
const statusColors = {
  poor: 'bg-red-500/20 text-red-400 border-red-500/30',
  fair: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  good: 'bg-green-500/20 text-green-400 border-green-500/30',
  excellent: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
};

<div className={cn(
  "flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium backdrop-blur-sm transition-all duration-300",
  statusColors[status]
)}>
  {icon} {/* className="w-3.5 h-3.5" */}
  <span>{label}</span>
</div>
```

#### 2.4 CaptureButton

```tsx
// apps/web/src/components/capture/CaptureButton.tsx
<button
  onClick={onCapture}
  disabled={!ready}
  className={cn(
    "relative w-20 h-20 rounded-full transition-all duration-300",
    ready
      ? "bg-white shadow-lg shadow-white/20 hover:scale-105 active:scale-95"
      : "bg-white/20 cursor-not-allowed"
  )}
>
  {/* Inner ring — pulses when ready */}
  <div className={cn(
    "absolute inset-2 rounded-full border-2 transition-colors duration-300",
    ready ? "border-indigo-500 animate-pulse-slow" : "border-white/20"
  )} />

  {/* Capture flash animation (triggered on click) */}
  {capturing && (
    <div className="absolute inset-0 rounded-full bg-white animate-capture-flash" />
  )}
</button>
```

**Capture flash keyframe**:
```css
@keyframes capture-flash {
  0% { opacity: 1; transform: scale(1); }
  100% { opacity: 0; transform: scale(2.5); }
}
.animate-capture-flash {
  animation: capture-flash 400ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
```

#### 2.5 Quality Detection Logic

**Hook**: `apps/web/src/components/capture/hooks/useQualityDetection.ts`

```ts
interface QualityState {
  faceDetected: boolean;
  facePosition: { x: number; y: number; scale: number };
  lightingQuality: 'poor' | 'fair' | 'good' | 'excellent';
  focusQuality: 'poor' | 'fair' | 'good' | 'excellent';
  positionQuality: 'poor' | 'fair' | 'good' | 'excellent';
  allGood: boolean;
}
```

- Face detection: MediaPipe Face Detection (lightweight, runs at 30fps).
- Lighting assessment: analyze face region luminance histogram from canvas pixels.
  - Poor: mean luminance < 60 or > 220.
  - Fair: 60-90 or 180-220.
  - Good: 90-140 or 140-180.
  - Excellent: 110-170 (well-balanced).
- Focus: Laplacian variance on face region (blur detection).
- Position: face bounding box centroid vs. guide oval centroid (distance threshold).
- Polling: `requestAnimationFrame` loop, quality state debounced at 200ms.

---

## 3. Processing Choreography

### Current Problems

- Generic loading spinner with no context.
- User has no idea what's happening or how long it will take.
- No sense of progress or technical credibility.

### Cinematic Processing View

**Component**: `apps/web/src/components/capture/ProcessingView.tsx`

#### 3.1 5-Stage Pipeline Visualization

| Stage | Label | Icon | Duration (approx) |
|---|---|---|---|
| 1 | Face Detection | `ScanFace` | 3-5s |
| 2 | Parameter Estimation | `Brain` | 8-12s |
| 3 | Mesh Building | `Box` | 10-15s |
| 4 | Texture Synthesis | `Palette` | 12-18s |
| 5 | Quality Verification | `CheckCircle` | 2-3s |

#### 3.2 Layout

```tsx
<div className="min-h-screen bg-[#0A0E17] flex flex-col items-center justify-center px-6">
  {/* Captured photo — slowly zooming, with vignette */}
  <div className="relative w-48 h-48 rounded-2xl overflow-hidden mb-12">
    <img
      src={capturedImageUrl}
      className="w-full h-full object-cover animate-slow-zoom"
      alt="Captured photo"
    />
    <div className="absolute inset-0 bg-gradient-radial from-transparent to-[#0A0E17]/60" />

    {/* Scanning line overlay */}
    {currentStage <= 1 && (
      <div className="absolute inset-0">
        <div className="h-0.5 bg-gradient-to-r from-transparent via-indigo-400 to-transparent animate-scan-line" />
      </div>
    )}
  </div>

  {/* Stage progress */}
  <div className="w-full max-w-md">
    <ProcessingStages currentStage={currentStage} stages={stages} />
  </div>

  {/* Status text */}
  <p className="mt-8 text-sm text-slate-400 animate-pulse">
    {stages[currentStage].statusText}
  </p>

  {/* Overall progress bar */}
  <div className="mt-4 w-64 h-1 rounded-full bg-white/[0.06] overflow-hidden">
    <div
      className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-500 transition-all duration-1000 ease-out"
      style={{ width: `${overallProgress}%` }}
    />
  </div>
</div>
```

#### 3.3 ProcessingStages Component

```tsx
// apps/web/src/components/capture/ProcessingStages.tsx
<div className="space-y-4">
  {stages.map((stage, i) => (
    <div key={stage.label} className="flex items-center gap-4">
      {/* Stage icon */}
      <div className={cn(
        "w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-500",
        i < currentStage
          ? "bg-green-500/20 text-green-400"
          : i === currentStage
            ? "bg-indigo-500/20 text-indigo-400 animate-pulse"
            : "bg-white/[0.03] text-slate-600"
      )}>
        {i < currentStage ? <Check className="w-5 h-5" /> : <stage.icon className="w-5 h-5" />}
      </div>

      {/* Stage label + progress */}
      <div className="flex-1">
        <div className="flex items-center justify-between">
          <span className={cn(
            "text-sm font-medium transition-colors duration-300",
            i <= currentStage ? "text-white" : "text-slate-600"
          )}>
            {stage.label}
          </span>
          {i === currentStage && (
            <span className="text-xs text-indigo-400 tabular-nums">
              {stageProgress}%
            </span>
          )}
        </div>

        {/* Individual stage progress bar */}
        {i === currentStage && (
          <div className="mt-1.5 h-0.5 rounded-full bg-white/[0.06] overflow-hidden">
            <div
              className="h-full rounded-full bg-indigo-500 transition-all duration-300"
              style={{ width: `${stageProgress}%` }}
            />
          </div>
        )}
      </div>
    </div>
  ))}
</div>
```

#### 3.4 Status Text per Stage

```ts
const stageStatusTexts: Record<number, string[]> = {
  0: ["Detecting facial landmarks...", "Mapping 468 face points...", "Analyzing facial geometry..."],
  1: ["Estimating shape parameters...", "Extracting 300 shape coefficients...", "Fitting FLAME model..."],
  2: ["Constructing 3D mesh topology...", "Generating vertex positions...", "Building quad mesh..."],
  3: ["Synthesizing PBR textures...", "Generating diffuse map...", "Computing normal map...", "Building roughness map..."],
  4: ["Running quality checks...", "Verifying mesh integrity...", "Validating blendshape compatibility..."],
};
```

Cycle through sub-messages within each stage every 3 seconds with a crossfade (opacity 0 → 1, 300ms).

#### 3.5 Animation Specs

| Element | Animation | Details |
|---|---|---|
| Captured photo | Slow zoom | `scale(1)` to `scale(1.1)` over 40s, `ease-in-out` |
| Scanning line | Vertical sweep | `translateY(-100%)` to `translateY(400%)` over 2s, repeat |
| Completed stage icon | Morph to checkmark | Scale 0.8 → 1.0 + rotate 0 → 360deg, 400ms, spring |
| Current stage | Pulse glow | `box-shadow` pulse on icon, 2s loop |
| Progress bar | Smooth fill | `transition-all duration-300 ease-out` |
| Status text | Crossfade | `opacity` 0 → 1, 300ms |

**Slow zoom keyframe**:
```css
@keyframes slow-zoom {
  0% { transform: scale(1); }
  100% { transform: scale(1.1); }
}
.animate-slow-zoom {
  animation: slow-zoom 40s ease-in-out infinite alternate;
}
```

**Scanning line keyframe**:
```css
@keyframes scan-line {
  0% { transform: translateY(-10px); }
  100% { transform: translateY(200px); }
}
.animate-scan-line {
  animation: scan-line 2s ease-in-out infinite;
}
```

---

## 4. Reveal Moment

### Design Intent

The reveal is the emotional climax. It should feel like an unveiling — dramatic, personal, and celebration-worthy. The user should feel "wow, that looks like me."

### Reveal Sequence (Timeline)

| Time | Event | Duration |
|---|---|---|
| 0ms | Screen fades to black | 300ms |
| 300ms | "Your avatar is ready" text fades in | 500ms |
| 800ms | Text fades out | 300ms |
| 1100ms | Avatar spins in from behind (Y-rotation from 180deg to 0deg) | 1200ms |
| 1100ms | Rim light intensifies during spin | 1200ms |
| 2300ms | Camera settles at 3/4 view | 500ms |
| 2800ms | Likeness score counter animates (0% → actual) | 800ms |
| 3600ms | Confetti burst (if score > 90%) or particle shimmer (if < 90%) | 1000ms |
| 4600ms | Action buttons fade in | 400ms |

### Component

**File**: `apps/web/src/components/capture/RevealView.tsx`

```tsx
<div className="min-h-screen bg-[#0A0E17] flex flex-col items-center justify-center relative overflow-hidden">
  {/* Ambient background glow */}
  <div className="absolute inset-0 bg-gradient-radial from-indigo-900/10 via-transparent to-transparent" />

  {/* 3D Viewport — avatar reveal */}
  <div className="relative w-[400px] h-[500px]">
    <Canvas camera={{ position: [0, 0, 2.5], fov: 35 }}>
      <RevealLighting phase={revealPhase} />
      <RevealAvatar
        glbUrl={glbUrl}
        phase={revealPhase}
        onSpinComplete={() => setRevealPhase('settled')}
      />
      <OrbitControls
        enabled={revealPhase === 'settled' || revealPhase === 'interactive'}
        enableZoom={false}
        autoRotate={revealPhase === 'settled'}
        autoRotateSpeed={1.5}
      />
    </Canvas>
  </div>

  {/* Likeness score */}
  {revealPhase === 'settled' && (
    <div className="mt-8 text-center animate-fade-up">
      <div className="text-4xl font-bold font-[Manrope] bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent">
        <CountUp end={likenessScore} duration={800} suffix="%" />
      </div>
      <p className="mt-1 text-sm text-slate-400">Likeness Score</p>
    </div>
  )}

  {/* Confetti layer */}
  {showConfetti && (
    <ConfettiCanvas
      colors={['#6366F1', '#06B6D4', '#8B5CF6', '#22D3EE']}
      particleCount={80}
      spread={120}
      origin={{ x: 0.5, y: 0.4 }}
    />
  )}

  {/* Action buttons */}
  {revealPhase === 'interactive' && (
    <div className="mt-10 flex gap-4 animate-fade-up" style={{ animationDelay: '200ms' }}>
      <button
        onClick={() => navigate('/editor')}
        className="px-6 py-3 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-white font-semibold shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 transition-all duration-300 hover:scale-[1.02]"
      >
        Customize in Editor
      </button>
      <button
        onClick={handleQuickExport}
        className="px-6 py-3 rounded-xl border border-slate-700 text-slate-300 font-medium hover:bg-white/5 transition-all duration-300"
      >
        Quick Export
      </button>
    </div>
  )}
</div>
```

#### 4.1 RevealAvatar Component

```tsx
// apps/web/src/components/capture/RevealAvatar.tsx
function RevealAvatar({ glbUrl, phase, onSpinComplete }) {
  const groupRef = useRef<THREE.Group>(null);
  const { scene } = useGLTF(glbUrl);
  const spinProgress = useRef(0);

  useFrame((_, delta) => {
    if (!groupRef.current) return;

    if (phase === 'spinning') {
      // Spin from 180deg to 0deg with deceleration
      spinProgress.current = Math.min(spinProgress.current + delta / 1.2, 1);
      const eased = 1 - Math.pow(1 - spinProgress.current, 3); // ease-out cubic
      groupRef.current.rotation.y = Math.PI * (1 - eased);

      if (spinProgress.current >= 1) {
        onSpinComplete();
      }
    }
  });

  return (
    <group ref={groupRef} rotation={[0, Math.PI, 0]}>
      <primitive object={scene} scale={1.2} position={[0, -0.8, 0]} />
    </group>
  );
}
```

#### 4.2 RevealLighting

```tsx
// 3-point studio lighting that intensifies during reveal
function RevealLighting({ phase }) {
  const keyIntensity = phase === 'spinning' ? 2.5 : 1.5;
  const rimIntensity = phase === 'spinning' ? 3.0 : 1.0;

  return (
    <>
      {/* Key light — warm white, upper right */}
      <directionalLight
        position={[2, 3, 2]}
        intensity={keyIntensity}
        color="#FFF5E6"
      />
      {/* Fill light — cool, left side */}
      <directionalLight
        position={[-2, 1, 1]}
        intensity={0.5}
        color="#B4C6E7"
      />
      {/* Rim light — indigo accent, behind */}
      <pointLight
        position={[0, 1, -2]}
        intensity={rimIntensity}
        color="#6366F1"
        distance={5}
      />
      {/* Ambient */}
      <ambientLight intensity={0.15} />
    </>
  );
}
```

#### 4.3 ConfettiCanvas

Use `canvas-confetti` library or a custom canvas-based particle system.

```tsx
// apps/web/src/components/capture/ConfettiCanvas.tsx
import confetti from 'canvas-confetti';

function ConfettiCanvas({ colors, particleCount, spread, origin }) {
  useEffect(() => {
    const burst = () => {
      confetti({
        particleCount,
        spread,
        origin,
        colors,
        ticks: 120,
        gravity: 0.8,
        scalar: 1.2,
        shapes: ['circle', 'square'],
        disableForReducedMotion: true,
      });
    };

    burst();
    const timer = setTimeout(burst, 300); // second burst
    return () => clearTimeout(timer);
  }, []);

  return null; // canvas-confetti creates its own canvas
}
```

#### 4.4 Particle Shimmer (for scores < 90%)

For scores below the confetti threshold, use a subtler shimmer effect:

```tsx
// Floating particles around the avatar
<Points count={40} positions={randomSpherePositions(40, 1.5)}>
  <PointMaterial
    size={0.02}
    color="#6366F1"
    transparent
    opacity={0.6}
    sizeAttenuation
    depthWrite={false}
  />
</Points>
```

Particles drift slowly upward with a sine-wave horizontal oscillation.

---

## 5. Editor Polish

### Current State

The editor (`packages/editor-web/src/App.tsx`) has functional panels (Face, Body, Hair, Clothing, etc.) but needs motion polish and UX refinement.

### 5.1 Panel Entrance Animations

When switching tabs, the new panel content should enter with a staggered animation.

**Hook**: `packages/editor-web/src/hooks/useStaggeredEntrance.ts`

```ts
function useStaggeredEntrance(itemCount: number, options?: {
  baseDelay?: number;  // default: 50ms
  duration?: number;   // default: 400ms
  stagger?: number;    // default: 60ms
}) {
  // Returns array of { style, ref } for each item
  // Each item gets: opacity 0→1, translateY 12px→0
  // Triggered on mount
}
```

Apply to each panel's content items:

```tsx
// In FaceSliders.tsx, BodySliders.tsx, etc.
const entrances = useStaggeredEntrance(sliders.length, { stagger: 40 });

{sliders.map((slider, i) => (
  <div key={slider.id} style={entrances[i].style} ref={entrances[i].ref}>
    <SliderControl {...slider} />
  </div>
))}
```

### 5.2 Camera Preset Buttons

Add quick camera position buttons above the 3D viewport.

```tsx
// packages/editor-web/src/components/CameraPresets.tsx
const PRESETS = [
  { id: 'front', label: 'Front', icon: <User />, position: [0, 0, 2.5], target: [0, 0, 0] },
  { id: 'quarter', label: '3/4', icon: <RotateCcw />, position: [1.5, 0.3, 2], target: [0, 0, 0] },
  { id: 'side', label: 'Side', icon: <ArrowRight />, position: [2.5, 0, 0], target: [0, 0, 0] },
  { id: 'closeup', label: 'Close-up', icon: <ZoomIn />, position: [0, 0.2, 1.2], target: [0, 0.2, 0] },
  { id: 'full', label: 'Full Body', icon: <Maximize />, position: [0, 0, 4.5], target: [0, -0.5, 0] },
];

<div className="absolute top-4 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
  {PRESETS.map(preset => (
    <button
      key={preset.id}
      onClick={() => animateCameraTo(preset.position, preset.target)}
      className={cn(
        "px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all duration-200",
        activePreset === preset.id
          ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30"
          : "bg-white/[0.03] text-slate-400 border border-white/[0.06] hover:bg-white/[0.06]"
      )}
    >
      {preset.icon}
      {preset.label}
    </button>
  ))}
</div>
```

Camera transitions: use `gsap.to` or a spring-based `useSpring` to animate camera position/target over 600ms with `ease: "power2.inOut"`.

### 5.3 Animated Value Transitions

When slider values change, the 3D model parameters should interpolate smoothly rather than snap.

```ts
// packages/editor-web/src/hooks/useSmoothedValue.ts
function useSmoothedValue(target: number, options?: {
  stiffness?: number; // default: 200
  damping?: number;   // default: 25
}): number {
  // Spring-based interpolation using requestAnimationFrame
  // Returns the current interpolated value
}
```

Apply to FLAME shape/expression params before sending to the viewport:

```ts
const smoothedShapeParams = shapeParams.map((p, i) =>
  useSmoothedValue(p, { stiffness: 300, damping: 30 })
);
```

### 5.4 Improved Slider Feel

Current sliders are basic `<input type="range">`. Replace with custom sliders.

```tsx
// packages/editor-web/src/components/ui/PremiumSlider.tsx
<div className="group flex items-center gap-3">
  <label className="w-24 text-xs text-slate-400 font-medium truncate">
    {label}
  </label>
  <div className="relative flex-1 h-8 flex items-center">
    {/* Track */}
    <div className="absolute inset-x-0 h-1 rounded-full bg-white/[0.06]">
      {/* Filled portion */}
      <div
        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-indigo-400 transition-all duration-75"
        style={{ width: `${normalizedValue}%` }}
      />
    </div>
    {/* Thumb */}
    <div
      className={cn(
        "absolute w-4 h-4 rounded-full bg-white shadow-md shadow-black/30",
        "border-2 border-indigo-500",
        "transform -translate-x-1/2 cursor-grab active:cursor-grabbing",
        "hover:scale-110 active:scale-95 transition-transform duration-150",
        "group-hover:ring-4 group-hover:ring-indigo-500/10"
      )}
      style={{ left: `${normalizedValue}%` }}
    />
    {/* Hidden native input for accessibility */}
    <input
      type="range"
      min={min} max={max} step={step} value={value}
      onChange={onChange}
      className="absolute inset-0 w-full opacity-0 cursor-pointer"
      aria-label={label}
    />
  </div>
  <span className="w-10 text-right text-xs text-slate-500 tabular-nums">
    {displayValue}
  </span>
</div>
```

### 5.5 Tab Transition

When switching editor tabs, add a crossfade:

```tsx
// In App.tsx tab panel area
<div className="relative">
  <AnimatePresence mode="wait">
    <motion.div
      key={activeTab}
      initial={{ opacity: 0, x: 8 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -8 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
    >
      {renderPanel(activeTab)}
    </motion.div>
  </AnimatePresence>
</div>
```

If not using Framer Motion, achieve with CSS:

```css
.panel-enter { opacity: 0; transform: translateX(8px); }
.panel-enter-active {
  opacity: 1;
  transform: translateX(0);
  transition: all 200ms cubic-bezier(0.16, 1, 0.3, 1);
}
```

---

## 6. Material and Finishing Improvements

### 6.1 Skin Tone UX

**Current**: Plain slider for skin tone.
**Redesigned**: A curated palette + fine-tune slider.

```tsx
// packages/editor-web/src/panels/SkinTonePicker.tsx
<div>
  <h4 className="text-xs uppercase tracking-widest text-slate-500 font-semibold mb-3">
    Skin Tone
  </h4>

  {/* Preset palette — 12 curated tones */}
  <div className="grid grid-cols-6 gap-2 mb-4">
    {SKIN_PRESETS.map(preset => (
      <button
        key={preset.id}
        onClick={() => setSkinTone(preset.values)}
        className={cn(
          "w-8 h-8 rounded-lg border-2 transition-all duration-200",
          activeSkin === preset.id
            ? "border-indigo-500 scale-110 ring-2 ring-indigo-500/20"
            : "border-transparent hover:border-white/20"
        )}
        style={{ backgroundColor: preset.previewColor }}
        aria-label={preset.name}
      />
    ))}
  </div>

  {/* Fine-tune sliders (shown when a preset is selected) */}
  <div className="space-y-2">
    <PremiumSlider label="Warmth" min={-1} max={1} step={0.01} value={warmth} onChange={setWarmth} />
    <PremiumSlider label="Saturation" min={0} max={1} step={0.01} value={saturation} onChange={setSaturation} />
    <PremiumSlider label="Brightness" min={-0.5} max={0.5} step={0.01} value={brightness} onChange={setBrightness} />
  </div>
</div>
```

**Skin preset data**:
```ts
const SKIN_PRESETS = [
  { id: 'porcelain', name: 'Porcelain', previewColor: '#FDEBD0', values: { warmth: -0.3, sat: 0.2, bright: 0.3 } },
  { id: 'fair', name: 'Fair', previewColor: '#F5CBA7', values: { warmth: -0.1, sat: 0.3, bright: 0.2 } },
  { id: 'light', name: 'Light', previewColor: '#E8B98D', values: { warmth: 0.1, sat: 0.35, bright: 0.1 } },
  { id: 'medium', name: 'Medium', previewColor: '#C68E5B', values: { warmth: 0.2, sat: 0.4, bright: 0.0 } },
  { id: 'olive', name: 'Olive', previewColor: '#B08D57', values: { warmth: 0.15, sat: 0.35, bright: -0.05 } },
  { id: 'tan', name: 'Tan', previewColor: '#A0764A', values: { warmth: 0.25, sat: 0.45, bright: -0.1 } },
  { id: 'caramel', name: 'Caramel', previewColor: '#8B6914', values: { warmth: 0.3, sat: 0.5, bright: -0.15 } },
  { id: 'brown', name: 'Brown', previewColor: '#6B4226', values: { warmth: 0.2, sat: 0.4, bright: -0.25 } },
  { id: 'dark-brown', name: 'Dark Brown', previewColor: '#4A2C17', values: { warmth: 0.15, sat: 0.35, bright: -0.35 } },
  { id: 'deep', name: 'Deep', previewColor: '#3B1F0B', values: { warmth: 0.1, sat: 0.3, bright: -0.4 } },
  { id: 'ebony', name: 'Ebony', previewColor: '#2C1608', values: { warmth: 0.05, sat: 0.25, bright: -0.45 } },
  { id: 'midnight', name: 'Midnight', previewColor: '#1E0F06', values: { warmth: 0.0, sat: 0.2, bright: -0.5 } },
];
```

### 6.2 Eye Color Picker Redesign

**Current**: Basic color picker.
**Redesigned**: Iris-shaped picker with presets and heterochromia support.

```tsx
// packages/editor-web/src/panels/EyeColorPicker.tsx
<div>
  <h4 className="text-xs uppercase tracking-widest text-slate-500 font-semibold mb-3">
    Eye Color
  </h4>

  {/* Iris preview — circular gradient showing current color */}
  <div className="w-20 h-20 mx-auto mb-4 rounded-full overflow-hidden border-2 border-white/10">
    <IrisPreview
      irisColor={irisColor}
      limbusColor={limbusColor}
      pupilSize={pupilSize}
    />
  </div>

  {/* Quick presets */}
  <div className="flex gap-2 justify-center mb-4">
    {EYE_PRESETS.map(preset => (
      <button
        key={preset.id}
        onClick={() => setEyeColor(preset)}
        className={cn(
          "w-6 h-6 rounded-full border-2 transition-all duration-200",
          activeEye === preset.id
            ? "border-white scale-125"
            : "border-transparent hover:border-white/30"
        )}
        style={{
          background: `radial-gradient(circle, ${preset.iris} 40%, ${preset.limbus} 100%)`
        }}
        aria-label={preset.name}
      />
    ))}
  </div>

  {/* Fine controls */}
  <PremiumSlider label="Iris Hue" min={0} max={360} step={1} value={hue} onChange={setHue} />
  <PremiumSlider label="Saturation" min={0} max={1} step={0.01} value={sat} onChange={setSat} />
  <PremiumSlider label="Brightness" min={0} max={1} step={0.01} value={bright} onChange={setBright} />
  <PremiumSlider label="Pupil Size" min={0.2} max={0.6} step={0.01} value={pupilSize} onChange={setPupilSize} />
</div>
```

**Eye presets**:
```ts
const EYE_PRESETS = [
  { id: 'brown', name: 'Brown', iris: '#6B3A1F', limbus: '#3D1F0D' },
  { id: 'hazel', name: 'Hazel', iris: '#8B7D3C', limbus: '#4A3F18' },
  { id: 'green', name: 'Green', iris: '#2E8B57', limbus: '#1A5032' },
  { id: 'blue', name: 'Blue', iris: '#4682B4', limbus: '#1E3A5F' },
  { id: 'gray', name: 'Gray', iris: '#708090', limbus: '#3E4A54' },
  { id: 'amber', name: 'Amber', iris: '#C07020', limbus: '#6B3E12' },
];
```

---

## 7. Export Flow

### Current Problems

- Export is a modal with format selection and a download button.
- No confirmation that the export succeeded.
- No guidance on what to do next.
- No format comparison to help users choose.

### 7.1 Redesigned ExportDialog

**File**: `packages/editor-web/src/export/ExportDialog.tsx`

```tsx
<Dialog open={open} onOpenChange={onClose}>
  <div className="bg-[#0D1220] border border-white/[0.06] rounded-2xl w-full max-w-lg overflow-hidden">
    {/* Header */}
    <div className="p-6 border-b border-white/[0.06]">
      <h2 className="text-lg font-semibold text-white font-[Manrope]">Export Avatar</h2>
      <p className="mt-1 text-sm text-slate-400">Choose a format and resolution for your avatar.</p>
    </div>

    {/* Format selection */}
    <div className="p-6 space-y-3">
      {EXPORT_FORMATS.map(format => (
        <FormatOption
          key={format.id}
          {...format}
          selected={selectedFormat === format.id}
          onSelect={() => setSelectedFormat(format.id)}
          locked={format.requiresPro && !isPro}
        />
      ))}
    </div>

    {/* Format comparison helper */}
    <button
      onClick={() => setShowComparison(true)}
      className="mx-6 mb-4 text-xs text-indigo-400 hover:text-indigo-300 transition-colors"
    >
      Not sure which format? Compare formats →
    </button>

    {/* Resolution picker */}
    <div className="px-6 pb-6">
      <label className="text-xs uppercase tracking-widest text-slate-500 font-semibold mb-2 block">
        Texture Resolution
      </label>
      <div className="flex gap-2">
        {RESOLUTIONS.map(res => (
          <button
            key={res.value}
            onClick={() => setResolution(res.value)}
            className={cn(
              "flex-1 py-2 rounded-lg text-sm font-medium transition-all duration-200 border",
              resolution === res.value
                ? "bg-indigo-500/20 border-indigo-500/40 text-indigo-300"
                : "bg-white/[0.03] border-white/[0.06] text-slate-400 hover:bg-white/[0.06]"
            )}
          >
            {res.label}
          </button>
        ))}
      </div>
    </div>

    {/* Actions */}
    <div className="p-6 border-t border-white/[0.06] flex justify-end gap-3">
      <button
        onClick={onClose}
        className="px-4 py-2 rounded-lg text-sm text-slate-400 hover:text-white transition-colors"
      >
        Cancel
      </button>
      <button
        onClick={handleExport}
        disabled={exporting}
        className="px-6 py-2 rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 text-white text-sm font-semibold shadow-lg shadow-indigo-500/20 hover:shadow-indigo-500/35 transition-all duration-300 disabled:opacity-50"
      >
        {exporting ? 'Exporting...' : 'Export Avatar'}
      </button>
    </div>
  </div>
</Dialog>
```

### 7.2 FormatOption Component

```tsx
// packages/editor-web/src/export/FormatOption.tsx
<button
  onClick={locked ? undefined : onSelect}
  className={cn(
    "w-full flex items-center gap-4 p-4 rounded-xl border transition-all duration-200 text-left",
    selected
      ? "bg-indigo-500/10 border-indigo-500/40"
      : locked
        ? "bg-white/[0.01] border-white/[0.04] opacity-50 cursor-not-allowed"
        : "bg-white/[0.03] border-white/[0.06] hover:bg-white/[0.05]"
  )}
>
  <div className={cn(
    "w-10 h-10 rounded-lg flex items-center justify-center text-lg font-bold font-mono",
    selected ? "bg-indigo-500/20 text-indigo-400" : "bg-white/[0.05] text-slate-500"
  )}>
    {format.extension}
  </div>
  <div className="flex-1">
    <div className="flex items-center gap-2">
      <span className="text-sm font-medium text-white">{format.name}</span>
      {locked && (
        <span className="px-2 py-0.5 rounded text-[10px] uppercase tracking-wider bg-indigo-500/20 text-indigo-400 font-semibold">
          Pro
        </span>
      )}
    </div>
    <p className="text-xs text-slate-500 mt-0.5">{format.description}</p>
  </div>
  {selected && <Check className="w-5 h-5 text-indigo-400" />}
</button>
```

**Format data**:
```ts
const EXPORT_FORMATS = [
  { id: 'glb', extension: 'GLB', name: 'glTF Binary', description: 'Best for web, Three.js, Babylon.js', requiresPro: false },
  { id: 'fbx', extension: 'FBX', name: 'FBX', description: 'Best for Unity, Unreal Engine, Maya', requiresPro: true },
  { id: 'usd', extension: 'USD', name: 'Universal Scene Description', description: 'Best for Apple Vision Pro, Pixar pipeline', requiresPro: true },
  { id: 'vrm', extension: 'VRM', name: 'VRM', description: 'Best for VTubing, VRChat, social VR', requiresPro: true },
];

const RESOLUTIONS = [
  { value: '1k', label: '1K' },
  { value: '2k', label: '2K' },
  { value: '4k', label: '4K' },
];
```

### 7.3 Export Success Confirmation

After export completes, show a success state instead of just closing the dialog.

```tsx
// ExportSuccess — replaces dialog content on completion
<div className="p-8 text-center">
  {/* Animated checkmark */}
  <div className="w-16 h-16 mx-auto rounded-full bg-green-500/20 flex items-center justify-center mb-4">
    <Check className="w-8 h-8 text-green-400 animate-scale-in" />
  </div>

  <h3 className="text-lg font-semibold text-white font-[Manrope]">
    Avatar Exported!
  </h3>
  <p className="mt-2 text-sm text-slate-400">
    Your {formatName} file has been downloaded.
  </p>

  {/* File info */}
  <div className="mt-4 p-3 rounded-lg bg-white/[0.03] border border-white/[0.06] inline-flex items-center gap-3">
    <FileDown className="w-5 h-5 text-indigo-400" />
    <div className="text-left">
      <p className="text-sm text-white">{fileName}</p>
      <p className="text-xs text-slate-500">{fileSize}</p>
    </div>
  </div>

  {/* Next steps */}
  <div className="mt-6 space-y-2">
    <h4 className="text-xs uppercase tracking-widest text-slate-500 font-semibold">
      What's Next?
    </h4>
    <div className="flex flex-col gap-2">
      <NextStepLink icon={<Code />} label="Embed in your app" href="/docs/embed" />
      <NextStepLink icon={<Share2 />} label="Share your avatar" href="/share" />
      <NextStepLink icon={<Wand2 />} label="Create another avatar" href="/capture" />
    </div>
  </div>

  <button
    onClick={onClose}
    className="mt-6 px-6 py-2 rounded-lg bg-white/[0.05] text-slate-300 text-sm hover:bg-white/[0.08] transition-colors"
  >
    Done
  </button>
</div>
```

### 7.4 Format Comparison Helper

A slide-up panel showing a comparison table.

```tsx
// packages/editor-web/src/export/FormatComparison.tsx
const COMPARISON_DATA = [
  { feature: 'File Size (typical)', glb: '~5MB', fbx: '~8MB', usd: '~12MB', vrm: '~6MB' },
  { feature: 'Web Support', glb: 'Native', fbx: 'Plugin', usd: 'Limited', vrm: 'Plugin' },
  { feature: 'Unity', glb: 'Good', fbx: 'Excellent', usd: 'Good', vrm: 'Plugin' },
  { feature: 'Unreal Engine', glb: 'Good', fbx: 'Excellent', usd: 'Good', vrm: 'Limited' },
  { feature: 'Blendshapes', glb: '52', fbx: '52', usd: '52', vrm: '52' },
  { feature: 'PBR Textures', glb: 'Yes', fbx: 'Yes', usd: 'Yes', vrm: 'Yes' },
  { feature: 'Animation', glb: 'Yes', fbx: 'Yes', usd: 'Yes', vrm: 'Yes (VRM spec)' },
  { feature: 'Best For', glb: 'Web apps', fbx: 'Game engines', usd: 'Film/AR', vrm: 'Social VR' },
];
```

Table styled with `text-xs text-slate-400` body, `text-slate-500 uppercase tracking-widest` headers, `border-white/[0.06]` dividers.

---

## 8. Animation Summary

All animations respect `prefers-reduced-motion`:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

### Custom Keyframes Needed

| Name | Description | CSS |
|---|---|---|
| `capture-flash` | White circle expanding + fading on capture | scale 1→2.5, opacity 1→0, 400ms |
| `slow-zoom` | Subtle zoom on captured photo during processing | scale 1→1.1, 40s alternate |
| `scan-line` | Horizontal line sweeping vertically | translateY -10px→200px, 2s loop |
| `scale-in` | Element pops in | scale 0→1, 300ms spring |
| `pulse-slow` | Gentle opacity pulse | opacity 1→0.6→1, 3s loop |
| `fade-up` | Standard reveal animation | opacity 0→1, translateY 24px→0, 600ms |

---

## 9. Implementation Priority

| Phase | Work Item | Effort |
|---|---|---|
| P0 (Week 1) | Capture quality indicators + face guide overlay | 2 days |
| P0 (Week 1) | Processing choreography (5-stage visualization) | 2 days |
| P1 (Week 1-2) | Reveal sequence (spin, lighting, confetti) | 3 days |
| P1 (Week 2) | Editor panel entrance animations | 1 day |
| P2 (Week 2) | Premium slider component | 1 day |
| P2 (Week 2) | Camera preset buttons | 0.5 day |
| P2 (Week 2-3) | Skin tone picker redesign | 1 day |
| P2 (Week 3) | Eye color picker redesign | 1 day |
| P3 (Week 3) | Export flow redesign + success state | 1.5 days |
| P3 (Week 3) | Format comparison helper | 0.5 day |
| P4 (Week 3-4) | Smoothed value transitions | 1 day |
| P4 (Week 4) | Tab crossfade animations | 0.5 day |

---

## 10. Dependencies

| Dependency | Package | Purpose |
|---|---|---|
| `canvas-confetti` | `^1.9.0` | Reveal confetti effect |
| `@mediapipe/face_detection` | `^0.4.0` | Capture quality face detection |
| `framer-motion` (optional) | `^11.0.0` | Panel entrance animations (can be done with CSS) |
| `gsap` (optional) | `^3.12.0` | Camera preset transitions (can use spring math) |
