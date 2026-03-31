# Production Implementation Blueprint: Sections 4 & 5

## MetaHuman Conform UI (Items 1111-1160) & Live Link Face (Items 1161-1210)

---

# SECTION 4: MetaHuman Conform UI (50 Items)

## 4.0 Backend Contract Summary

The server layer is complete. The UI consumes these contracts:

| Endpoint / Channel | Contract | Source File |
|---|---|---|
| `POST /conform/submit` | `{ jobId, orgId, packageUrl, templateId?, preConformEmbedding?, preConformLandmarks68? }` → `202 { conformJobId, status: 'QUEUED' }` | `packages/server/src/api/conform.ts:27-81` |
| `GET /conform/:id` | Full job status + validation result + state machine snapshot | `packages/server/src/api/conform.ts:88-137` |
| `POST /conform/:id/retry` | `{ templateId? }` → `202 { conformJobId, retryCount }` | `packages/server/src/api/conform.ts:144-199` |
| WebSocket `/v1/ws` | `job_progress` push: `{ jobId, progress, stage, timestamp }` | `packages/server/src/api/websocket.ts:145-154` |
| State Machine | 18 states, `CONFORM_SUBMITTED` through `DELIVERED`/`FAILED_FINAL` | `packages/server/src/mistral/state-machine.ts` |
| Likeness Evaluator | `ArcFaceSimilarity`, `LandmarkDrift`, `LikenessHeatmap`, `LikenessRecommendation` | `packages/server/src/pipeline/likeness-evaluator.ts` |
| Conform Validation | `ConformValidationResult` with renders, regionDrift, identitySimilarity, meshFitDiagnostics | `packages/server/src/pipeline/conform-validation.ts` |
| Blendshape Groups | `['jaw', 'mouth', 'eye', 'brow', 'cheek', 'nose', 'tongue']` — 52 ARKit critical shapes | `packages/server/src/mistral/tools/conform-qa.ts:66-68` |

ConformJobStatus lifecycle: `QUEUED → DOWNLOADING → CONFORMING → RENDERING → VALIDATING → COMPLETED | FAILED | RETRY_PENDING`

---

## 4.1 File Structure

All new files under `apps/web/src/components/conform/`:

```
apps/web/src/
├── components/conform/
│   ├── ConformButton.tsx              # 1111-1113: Tier-gated trigger button
│   ├── ConformInfoModal.tsx           # 1114-1116: Process explanation modal
│   ├── ConformPipelineTracker.tsx     # 1117-1125: 8-stage pipeline visualization
│   ├── ConformProgressSSE.tsx         # 1126-1128: SSE/WS progress bridge
│   ├── ConformComparisonSlider.tsx    # 1129-1134: Before/after slider
│   ├── WireframeOverlay.tsx           # 1135-1137: Topology overlay toggle
│   ├── MeshStatsPanel.tsx             # 1138-1140: Vertex/poly counts
│   ├── LikenessScoreDisplay.tsx       # 1141-1145: Score gauge + confidence
│   ├── ConformAcceptReject.tsx        # 1146-1150: Accept/reject flow
│   ├── BlendshapeExplorer.tsx         # 1151-1156: 669 morph target explorer
│   ├── ConformHistory.tsx             # 1157-1158: Job history list
│   ├── ConformCancelDialog.tsx        # 1159: Cancel confirmation
│   └── ConformCostDisplay.tsx         # 1160: Billing/cost estimate
├── hooks/
│   ├── useConformJob.ts               # Core conform job state management
│   ├── useConformWebSocket.ts         # WS subscription for progress
│   └── useBlendshapeExplorer.ts       # Blendshape state + Three.js morph targets
└── lib/
    └── conform-client.ts             # API client for conform endpoints
```

---

## 4.2 State Management Architecture

No external state library (zustand/jotai) is present in the codebase. The existing pattern uses React hooks with `useState`/`useRef`/`useCallback` (see `useAvatarPipeline.ts`). We follow the same pattern.

### `hooks/useConformJob.ts` — Central Conform State Hook

```typescript
// Types matching server ConformJobStatus + ConformResult
export type ConformStage =
  | 'idle'
  | 'submitting'
  | 'queued'
  | 'downloading'
  | 'conforming'
  | 'rendering'
  | 'validating'
  | 'review'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface ConformJobState {
  stage: ConformStage;
  conformJobId: string | null;
  jobId: string | null;
  progress: number;                    // 0-100 (from WS job_progress)
  stageProgress: Record<string, boolean>; // which stages completed
  result: ConformResultUI | null;
  error: string | null;
  retryCount: number;
  maxRetries: number;
  startedAt: number | null;
  elapsedMs: number;
}

export interface ConformResultUI {
  assetPath: string;
  identitySimilarity: { frontal: number; left45: number; right45: number; mean: number };
  regionDrift: { eyes: number; nose: number; mouth: number; jaw: number; brow: number; overall: number };
  likenessHeatmap: { regionsAboveThreshold: string[]; maxDriftRegion: string; maxDriftMm: number };
  meshDiagnostics: { meshVertexCount: number; degenerateFaces: number; uvCoverage: number; materialAssignmentSuccess: boolean };
  renders: Record<string, string>;     // keyed render URLs
  recommendation: 'APPROVE' | 'APPROVE_WITH_NOTES' | 'RETRY' | 'REJECT';
}

export function useConformJob(orgId: string, tier: 'free' | 'pro' | 'enterprise') {
  // Returns:
  // - state: ConformJobState
  // - submit(jobId, packageUrl, templateId?): Promise<void>
  // - retry(templateId?): Promise<void>
  // - cancel(): void
  // - accept(): Promise<void>
  // - reject(reason: string): Promise<void>
  // - reset(): void
  // - isLocked: boolean (tier === 'free')
}
```

The hook internally:
1. Calls `POST /conform/submit` on `submit()`
2. Opens WebSocket subscription (via `useConformWebSocket`) for real-time `job_progress` messages
3. Polls `GET /conform/:id` as fallback every 5s if WS disconnects
4. Maps server `ConformJobStatus` to `ConformStage` for UI
5. Stores `ConformResultUI` when status reaches `COMPLETED`

### `hooks/useConformWebSocket.ts` — WebSocket Progress Bridge

```typescript
export function useConformWebSocket(
  sessionId: string,
  token: string,
  onProgress: (jobId: string, progress: number, stage: string) => void,
  onFaceUpdate?: (weights: Record<string, number>) => void,
) {
  // Connects to /v1/ws?token={token}&sessionId={sessionId}
  // Listens for type: 'job_progress' messages
  // Auto-reconnect with exponential backoff (1s, 2s, 4s, 8s, max 30s)
  // Ping/pong heartbeat matching server 30s interval
  // Returns: { connected: boolean, latencyMs: number, disconnect: () => void }
}
```

This hook wraps the existing WebSocket server at `/v1/ws` (see `websocket.ts:30-99`). The server already pushes `job_progress` via `pushJobProgress()` (line 145). The hook just subscribes.

---

## 4.3 Component Specifications

### 4.3.1 ConformButton (Items 1111-1113)

**Purpose**: Tier-gated button in the editor that triggers MetaHuman conform.

```
┌─────────────────────────────────┐
│  ◆ MetaHuman Conform            │   ← Pro/Enterprise: active gradient button
│  Generate Unreal-ready asset    │
└─────────────────────────────────┘

┌─────────────────────────────────┐
│  🔒 MetaHuman Conform          │   ← Free: locked, shows upgrade tooltip
│  Requires Pro Plan              │
└─────────────────────────────────┘
```

**Props**:
```typescript
interface ConformButtonProps {
  tier: 'free' | 'pro' | 'enterprise';
  jobId: string;
  packageUrl: string;
  onConformStart: () => void;
  disabled?: boolean;  // e.g., pipeline not complete
}
```

**Behavior**:
- `tier === 'free'`: Renders locked state with lock icon, `cursor-not-allowed`, tooltip "Upgrade to Pro to generate MetaHuman assets"
- `tier === 'pro' | 'enterprise'`: Active gradient button (matching existing `bg-gradient-to-br from-[#d0bcff] to-[#a078ff]` from EditorLayout)
- Click opens `ConformInfoModal` first (if first time), then submits
- Uses `localStorage` flag `morphaze-conform-info-seen` to skip modal on repeat

**Placement**: Rendered inside `EditorLayout`'s right properties panel (`<motion.aside>` at line 106 of EditorLayout.tsx), below existing property controls.

### 4.3.2 ConformInfoModal (Items 1114-1116)

**Purpose**: Explains what MetaHuman conform does before user commits.

**Content**:
1. "What happens next" — 8-step pipeline summary with icons
2. Estimated time: "2-5 minutes depending on complexity"
3. Cost display: "This will use 1 conform credit" (for metered plans)
4. "Your avatar will be converted to an Unreal Engine MetaHuman with 669 blendshapes"
5. Cancel / Proceed buttons

**Implementation**: Framer Motion `AnimatePresence` overlay (matching existing framer-motion usage in EditorLayout). Portal to document body. Escape key dismisses.

### 4.3.3 ConformPipelineTracker (Items 1117-1125)

**Purpose**: Real-time 8-stage pipeline visualization.

**Pipeline stages** (mapped from `ConformJobStatus` in `unreal-worker.ts:30-38`):

```
Stage 0: QUEUED        → "Queued"           → ⏳ Clock
Stage 1: DOWNLOADING   → "Downloading"      → ↓  Arrow down
Stage 2: CONFORMING    → "Conforming Mesh"  → 🔲 Cube
Stage 3: RENDERING     → "Rendering"        → 📷 Camera
Stage 4: VALIDATING    → "Validating"       → ✓  Checkmark
Stage 5: REVIEW        → "AI Review"        → 🤖 Brain
Stage 6: COMPLETED     → "Complete"         → ✅ Success
Stage 7: FAILED        → "Failed"           → ❌ Error (only shown on failure)
```

**Layout**: Horizontal step bar with connecting lines. Each stage:
- Gray circle + gray line = pending
- Pulsing violet circle + animated line = active (uses `animate={{ scale: [1, 1.2, 1] }}` framer pulse)
- Green checkmark circle + solid line = completed
- Red X circle = failed

**State source**: `useConformJob.state.stageProgress` populated from WebSocket `job_progress.stage` values.

**Progress within stage**: The numeric `progress` from WebSocket drives a thin progress bar beneath the active stage icon. The server sends `progress: 0-100` per stage via `pushJobProgress()`.

### 4.3.4 ConformComparisonSlider (Items 1129-1134)

**Purpose**: Before/after comparison between original FLAME mesh render and MetaHuman conform result.

**Dependency**: `react-compare-image` (to add to `apps/web/package.json`) OR custom implementation using a draggable divider. Given the project uses `framer-motion` + `@react-three/fiber`, a custom Three.js-based approach is more appropriate.

**Custom implementation approach** (preferred over react-compare-image because we compare 3D renders, not 2D photos):

```typescript
interface ComparisonSliderProps {
  beforeImageUrl: string;  // Pre-conform canonical render (from reconstruction phase)
  afterImageUrl: string;   // Post-conform render from ConformValidationResult.renders.frontalNeutral
  beforeLabel?: string;    // "FLAME Reconstruction"
  afterLabel?: string;     // "MetaHuman Conform"
}
```

**Implementation**:
- Container div with `overflow-hidden`, both images stacked absolutely
- Left image (`before`) clipped with `clip-path: inset(0 ${100 - sliderPos}% 0 0)`
- Right image (`after`) clipped with `clip-path: inset(0 0 0 ${sliderPos}%)`
- Center vertical divider line (2px white, 50% opacity) with drag handle (circle, 24px)
- `onPointerDown/Move/Up` for drag interaction (NOT react-compare-image's wheel approach)
- Framer Motion `useMotionValue` + `useTransform` for smooth dragging
- Labels positioned at top-left ("Before") and top-right ("After") with `text-xs uppercase tracking-widest` matching existing typography

**Render sources**:
- `before`: Stored during reconstruction phase, or fetched from the pre-conform package URL
- `after`: `ConformValidationResult.renders.frontalNeutral` (and other angles via dropdown selector)

**Angle selector** (dropdown above the slider):
```
[ Frontal Neutral ▼ ]  ←  Options: frontalNeutral, left45, right45, closeupEyes, closeupMouth, albedoOnly
```
These map 1:1 to `CanonicalRenderPack.renders` keys from `conform-validation.ts:22-35`.

### 4.3.5 WireframeOverlay (Items 1135-1137)

**Purpose**: Toggle wireframe topology overlay on the 3D viewport.

**Implementation**: Extends the existing `@react-three/fiber` scene in the editor viewport.

```typescript
interface WireframeOverlayProps {
  enabled: boolean;
  meshRef: React.RefObject<THREE.Mesh>;
  color?: string;       // default: '#a078ff' (matching violet theme)
  opacity?: number;     // default: 0.3
}
```

Uses Three.js `WireframeGeometry` + `LineSegments` with `LineBasicMaterial`:
```typescript
// Inside the R3F scene:
{wireframeEnabled && meshRef.current && (
  <lineSegments>
    <wireframeGeometry args={[meshRef.current.geometry]} />
    <lineBasicMaterial color="#a078ff" opacity={0.3} transparent />
  </lineSegments>
)}
```

**Toggle**: Checkbox in `MeshStatsPanel` — "Show Wireframe"

### 4.3.6 MeshStatsPanel (Items 1138-1140)

**Purpose**: Display vertex/polygon count comparison between pre and post conform.

**Data source**: `ConformResult.conformDiagnostics` from `unreal-worker.ts:65-73`:
- `meshVertexCount`: Post-conform vertex count (MetaHuman standard: ~28,147)
- `degenerateFaces`: Should be 0
- `uvCoverage`: 0-1 (should be >0.95)
- `materialAssignmentSuccess`: boolean

**Layout** (styled card matching `bg-[#131b2e]/80` existing panel):
```
┌──────────────────────────────────┐
│  Mesh Statistics                 │
│                                  │
│  Vertices    5,023  →  28,147    │
│  Polygons    9,976  →  56,XXX    │
│  UV Coverage         97%         │
│  Materials           ✓ Assigned  │
│  Degenerate Faces    0           │
│                                  │
│  ☐ Show Wireframe                │
└──────────────────────────────────┘
```

Pre-conform values: FLAME standard is 5,023 vertices / 9,976 faces (from `useAvatarPipeline.ts` — `NUM_VERTS = 5023`).

### 4.3.7 LikenessScoreDisplay (Items 1141-1145)

**Purpose**: Visual gauge showing likeness preservation score with confidence interval.

**Data source**: `LikenessEvalResult` from `likeness-evaluator.ts`:
- `overallScore`: 0-1 composite (weighted arcface 0.6 + drift 0.4)
- `arcfaceSimilarity`: `{ frontal, left45, right45, mean }`
- `landmarkDrift`: `{ global, eyes, nose, mouth, jaw, brow }`
- `recommendation`: `APPROVE | APPROVE_WITH_NOTES | RETRY | REJECT`

**Thresholds** (from `likeness-evaluator.ts:71-91`):
- Excellent: ArcFace >= 0.92, drift <= 0.8mm
- Acceptable: ArcFace >= 0.85, drift <= 1.5mm
- Poor: ArcFace >= 0.75, drift <= 2.5mm

**Layout**:
```
┌─────────────────────────────────────┐
│  Likeness Score                     │
│                                     │
│        ┌──────────┐                 │
│        │   0.91   │  ← Large       │
│        │ APPROVE  │    circular     │
│        └──────────┘    gauge        │
│                                     │
│  ArcFace Similarity                 │
│  ├── Frontal   0.94  ████████░░ │
│  ├── Left 45°  0.89  ███████░░░ │
│  └── Right 45° 0.90  ███████░░░ │
│                                     │
│  Landmark Drift (mm)                │
│  ├── Eyes    0.6  ✓                 │
│  ├── Nose    0.8  ✓                 │
│  ├── Mouth   1.2  ⚠                │
│  ├── Jaw     0.9  ✓                 │
│  └── Brow    0.5  ✓                 │
│                                     │
│  Confidence: ±0.03 (95% CI)        │
└─────────────────────────────────────┘
```

**Circular gauge**: SVG `<circle>` with `stroke-dasharray`/`stroke-dashoffset` animation. Color:
- Green (#22c55e): score >= 0.85
- Amber (#f59e0b): score 0.70-0.85
- Red (#ef4444): score < 0.70

**Confidence interval**: Computed client-side as `mean ± 1.96 * stddev(frontal, left45, right45)` — a simple statistical spread across the three viewing angles. This is NOT a model uncertainty; it represents measurement variance across render angles.

### 4.3.8 ConformAcceptReject (Items 1146-1150)

**Purpose**: User decision flow after reviewing conform results.

**Accept flow**:
1. Click "Accept" button
2. Confirmation toast: "MetaHuman asset accepted. Generating export..."
3. Calls internal endpoint to transition state machine to DELIVERED
4. Triggers asset packaging for download/SDK delivery

**Reject flow**:
1. Click "Reject" button
2. Opens reason selection panel:
   - "Likeness does not match" (maps to LIKENESS_DRIFT_HIGH)
   - "Mesh quality issues" (maps to NEEDS_MANUAL_REVIEW)
   - "Wrong expression/pose" (maps to RETRY_CONFORM)
   - "Other" + free-text textarea
3. Based on reason, either:
   - Auto-retry with different template (`POST /conform/:id/retry`)
   - Escalate to manual review
   - Request re-capture

**Retry sub-flow**: When reject reason is retriable AND `retryCount < maxRetries` (3, from `unreal-worker.ts:213`):
- Show template selector dropdown (available MetaHuman templates)
- "Retry with different template" button
- Pipeline tracker resets and restarts

```typescript
interface AcceptRejectProps {
  conformJobId: string;
  result: ConformResultUI;
  retryCount: number;
  maxRetries: number;     // 3 (from server)
  onAccept: () => Promise<void>;
  onReject: (reason: string, details?: string) => Promise<void>;
  onRetry: (templateId?: string) => Promise<void>;
}
```

### 4.3.9 BlendshapeExplorer (Items 1151-1156)

**Purpose**: Browse and test all 669 MetaHuman morph targets with real-time sliders.

**Architecture**: The MetaHuman has 669 blendshapes total. The 52 ARKit-critical shapes are defined in `flame-blendshape.ts:13-28`. The remaining ~617 are MetaHuman-specific corrective shapes.

**Grouping** (matching `conform-qa.ts:66` enum):
```
Group         Count   Source
─────────────────────────────────
Jaw           4       ARKit (jawForward, jawLeft, jawRight, jawOpen)
Mouth         24      ARKit (mouthClose through mouthPressRight)
Eye           14      ARKit (eyeBlinkLeft through eyeWideRight)
Brow          5       ARKit (browDownLeft through browOuterUpRight)
Cheek         3       ARKit (cheekPuff, cheekSquintLeft, cheekSquintRight)
Nose          2       ARKit (noseSneerLeft, noseSneerRight)
Tongue        1       ARKit (tongueOut)
─────────────────────────────────
ARKit Total   52      (critical — validated by QA tools)
Correctives   ~617    MetaHuman-specific (combo shapes, tweaks)
─────────────────────────────────
Grand Total   669
```

**Layout**:
```
┌───────────────────────────────────────────────┐
│  Blendshape Explorer               [Search 🔍]│
│                                                │
│  ▸ Jaw (4)                    [Reset All]      │
│  ▾ Mouth (24)                                  │
│    mouthSmileLeft    ──●──────── 0.70          │
│    mouthSmileRight   ──●──────── 0.70          │
│    mouthFrownLeft    ────────●── 0.00          │
│    mouthFrownRight   ────────●── 0.00          │
│    ...                                         │
│  ▸ Eye (14)                                    │
│  ▸ Brow (5)                                    │
│  ▸ Cheek (3)                                   │
│  ▸ Nose (2)                                    │
│  ▸ Tongue (1)                                  │
│  ▸ Correctives (617)          [Advanced ▼]     │
│                                                │
│  Presets: [Neutral] [Smile] [Surprise] [Anger] │
└───────────────────────────────────────────────┘
```

**Hook — `useBlendshapeExplorer.ts`**:

```typescript
interface BlendshapeGroup {
  name: string;
  shapes: { name: string; value: number; default: number }[];
  collapsed: boolean;
}

export function useBlendshapeExplorer(meshRef: React.RefObject<THREE.Mesh>) {
  // State: Map<string, number> for all 669 blendshape weights
  // Methods:
  //   setWeight(name: string, value: number): void  — updates single shape + THREE morph target
  //   setPreset(preset: 'neutral' | 'smile' | 'surprise' | 'anger'): void
  //   resetAll(): void
  //   resetGroup(groupName: string): void
  //   getGroups(): BlendshapeGroup[]
  //   search(query: string): BlendshapeGroup[]
  //
  // Three.js integration:
  //   meshRef.current.morphTargetInfluences[index] = value
  //   Uses meshRef.current.morphTargetDictionary to map name → index
  //
  // Performance: requestAnimationFrame batching — collects all slider
  // changes within a frame and applies once. Slider onChange fires rapidly
  // but THREE morph target updates are batched to 60fps max.
}
```

**Expression presets** (common test poses):
- Neutral: all weights 0
- Smile: mouthSmileLeft=0.8, mouthSmileRight=0.8, cheekSquintLeft=0.3, cheekSquintRight=0.3
- Surprise: browInnerUp=0.9, eyeWideLeft=0.7, eyeWideRight=0.7, jawOpen=0.5
- Anger: browDownLeft=0.8, browDownRight=0.8, noseSneerLeft=0.5, noseSneerRight=0.5, jawForward=0.3

### 4.3.10 ConformHistory (Items 1157-1158)

**Purpose**: List of previous conform attempts for this job.

**Data**: Array of conform job summaries from repeated `GET /conform/:id` calls (or cached from state).

```
┌─────────────────────────────────────┐
│  Conform History                    │
│                                     │
│  #3 ✓ metahuman_v2    0.93  2m 14s │
│  #2 ✗ metahuman_v1    0.78  1m 58s │
│  #1 ✗ metahuman_v1    0.71  2m 30s │
└─────────────────────────────────────┘
```

Each row shows: attempt number, pass/fail, template ID, likeness score, duration. Click to view that attempt's comparison/results.

### 4.3.11 ConformCancelDialog (Item 1159)

Confirmation dialog before cancelling an in-progress conform job. "Cancel will terminate the Unreal worker process. Any partial results will be lost. Continue?"

### 4.3.12 ConformCostDisplay (Item 1160)

**Data**: From billing/plan context (existing concept in codebase).

```
┌──────────────────────────┐
│  Conform Cost            │
│  Template: metahuman_v2  │
│  Estimated: 1 credit     │
│  Remaining: 47 credits   │
│  Plan: Pro               │
└──────────────────────────┘
```

---

## 4.4 SSE vs WebSocket Decision

The server already has WebSocket infrastructure (`websocket.ts`). The `pushJobProgress()` function at line 145 sends `job_progress` events over WS. **Use WebSocket, not SSE.** SSE would duplicate infrastructure with no benefit.

However, provide SSE as a fallback for environments where WebSocket is blocked (corporate proxies). Implementation:

```typescript
// In useConformWebSocket.ts:
// 1. Try WebSocket first
// 2. If WS fails to connect after 3 attempts, fall back to SSE
// 3. SSE endpoint: GET /conform/:id/stream (to be added as a thin wrapper)
//    - Server-sent events pushing same { progress, stage } payload
//    - Uses Express res.writeHead('text/event-stream') pattern
```

The fallback SSE endpoint is a ~20-line Express handler that wraps polling of `workerQueue.getStatus()`.

---

## 4.5 Integration Points with Existing Code

### EditorLayout.tsx Integration

The conform UI plugs into the existing three-panel layout:

- **Right panel** (`properties` slot): `ConformButton`, `ConformCostDisplay`, `LikenessScoreDisplay`, `MeshStatsPanel`, `ConformAcceptReject`
- **Center viewport** (`viewport` slot): `ConformComparisonSlider` overlays the viewport when results are ready, `WireframeOverlay` on the Three.js scene
- **Left sidebar** (`sidebar` slot): `BlendshapeExplorer` (as a new tab/section), `ConformHistory`
- **Modal layer** (portal): `ConformInfoModal`, `ConformCancelDialog`

### Pipeline Tracker Placement

`ConformPipelineTracker` renders as a horizontal bar ABOVE the center viewport, within the `<section className="flex-1">` container. It appears only when a conform job is active.

---

# SECTION 5: Live Link Face (50 Items)

## 5.0 Backend Contract Summary

| Resource | Status | Source |
|---|---|---|
| ARKit 52 blendshape names | DONE | `packages/flame/src/flame-blendshape.ts:13-28` (ARKIT_BLENDSHAPES) |
| `mapToARKit52()` | DONE | `flame-blendshape.ts:51-70` — FLAME PCA → ARKit 52 |
| `mapToVisemes15()` | DONE | `flame-blendshape.ts:236-265` — ARKit → Oculus visemes |
| Provisional mapping matrix | DONE | `flame-blendshape.ts:91-222` — 2600-entry Float32Array |
| WebSocket `livelink_face` handler | DONE | `websocket.ts:103-109` — broadcasts to session |
| WebSocket `face_update` broadcast | DONE | `websocket.ts:106-109` |
| Architecture doc | DONE | `docs/architecture/LIVE_LINK_FACE_ROLE.md` |

### Protocol Contract (from websocket.ts)

**Client → Server**:
```json
{ "type": "livelink_face", "data": { "weights": { "eyeBlinkLeft": 0.3, ... }, "timestamp": 1711800000000 } }
```

**Server → All Session Clients**:
```json
{ "type": "face_update", "data": { "weights": { "eyeBlinkLeft": 0.3, ... }, "timestamp": 1711800000000 } }
```

### SDK Tier Gating (from LIVE_LINK_FACE_ROLE.md)

| Tier | Live Link Support |
|---|---|
| Standard | No (static avatar only) |
| Premium | Audio-driven animation only (Audio2Face) |
| Enterprise | Full Live Link Face integration |

---

## 5.1 File Structure

```
apps/web/src/
├── components/livelink/
│   ├── LiveLinkPanel.tsx              # 1161-1165: Main panel container
│   ├── SetupWizard.tsx                # 1166-1170: Connection setup flow
│   ├── ConnectionStatus.tsx           # 1171-1175: Status + latency display
│   ├── BlendshapeVisualizer.tsx       # 1176-1180: Real-time 52-shape display
│   ├── ExpressionControls.tsx         # 1181-1185: Intensity/smoothing/damping
│   ├── CalibrationPanel.tsx           # 1186-1188: Neutral pose calibration
│   ├── RecordingControls.tsx          # 1189-1195: Record/stop/trim/export
│   ├── ClipManager.tsx                # 1196-1200: Clip list + timeline
│   ├── CameraFeedPiP.tsx             # 1201-1205: PiP camera preview
│   └── ConnectionManager.tsx          # 1206-1210: Auto-retry, disconnect
├── hooks/
│   ├── useLiveLinkFace.ts            # Core face tracking state
│   ├── useLiveLinkRecording.ts       # Recording buffer with IndexedDB
│   └── useLiveLinkCalibration.ts     # Calibration state
└── lib/
    ├── livelink-client.ts            # WebSocket client for face data
    ├── livelink-smoothing.ts         # Exponential smoothing filter
    ├── livelink-recording.ts         # IndexedDB recording buffer
    └── livelink-export.ts            # JSON/FBX/BVH export
```

---

## 5.2 State Management Architecture

### `hooks/useLiveLinkFace.ts` — Core Hook

```typescript
export interface LiveLinkState {
  connected: boolean;
  deviceName: string | null;        // "iPhone 14 Pro" etc.
  fps: number;                       // Current frame rate
  latencyMs: number;                 // Round-trip latency
  calibrated: boolean;
  weights: Record<string, number>;   // All 52 ARKit blendshape weights, live
  smoothedWeights: Record<string, number>; // After smoothing filter applied
  lastFrameTimestamp: number;
  droppedFrames: number;
  totalFrames: number;
}

export interface LiveLinkConfig {
  intensity: number;          // Global multiplier 0-2 (default 1.0)
  smoothingAlpha: number;     // Exponential smoothing factor 0-1 (default 0.3, per architecture doc)
  dampingFactor: number;      // Damping for rapid motion 0-1 (default 0.85)
  mirrorMode: boolean;        // Mirror left/right (default true for webcam)
  perShapeOverrides: Map<string, { intensity: number; smoothing: number }>;
}

export function useLiveLinkFace(
  sessionId: string,
  token: string,
  meshRef: React.RefObject<THREE.Mesh>,
) {
  // Returns:
  // - state: LiveLinkState
  // - config: LiveLinkConfig
  // - setConfig(partial: Partial<LiveLinkConfig>): void
  // - calibrate(): void              — captures current weights as neutral offset
  // - resetCalibration(): void
  // - connect(): void
  // - disconnect(): void
}
```

**Frame processing pipeline** (per incoming `face_update` message):

```
Raw weights (52 floats from device)
  → Apply calibration offset (subtract neutral pose)
  → Apply per-shape intensity multiplier
  → Apply exponential smoothing: smoothed[i] = α * raw[i] + (1-α) * smoothed[i-1]
  → Apply damping for sudden movements
  → Apply global intensity multiplier
  → Clamp all to [0, 1]
  → Write to meshRef.current.morphTargetInfluences[]
```

**Performance**: The WebSocket delivers at 60fps. React state updates at 60fps would cause excessive re-renders. Solution:
- Store `weights` in a `useRef` (NOT useState) — no re-renders per frame
- Use `requestAnimationFrame` loop to apply weights to Three.js morph targets
- Only update React state (useState) at 10fps for the UI display (FPS counter, latency, etc.)
- The Three.js scene updates at display refresh rate via R3F's render loop

### `hooks/useLiveLinkRecording.ts` — Recording Buffer

```typescript
export interface RecordingClip {
  id: string;
  name: string;
  startTime: number;
  endTime: number;
  fps: number;
  frames: RecordingFrame[];    // In-memory during recording
  idbKey?: string;             // IndexedDB key for persisted clips
  sizeBytes: number;
}

export interface RecordingFrame {
  timestamp: number;
  weights: Float32Array;       // 52 values, compact
  // At 60fps, 52 × 4 bytes × 60fps = 12.48 KB/s = 748 KB/min
  // 10-minute clip = ~7.5 MB — fits comfortably in IndexedDB
}

export function useLiveLinkRecording() {
  // Returns:
  // - isRecording: boolean
  // - clips: RecordingClip[]
  // - currentClipDuration: number (seconds)
  // - startRecording(name?: string): void
  // - stopRecording(): Promise<RecordingClip>
  // - deleteClip(id: string): Promise<void>
  // - trimClip(id: string, startMs: number, endMs: number): Promise<RecordingClip>
  // - exportClip(id: string, format: 'json' | 'fbx' | 'bvh'): Promise<Blob>
  // - loadClipFromIDB(id: string): Promise<RecordingClip>
}
```

**IndexedDB Storage Strategy**:

Database: `morphaze-livelink-recordings`, version 1.

Object stores:
- `clips`: Metadata (id, name, startTime, endTime, fps, frameCount, sizeBytes)
- `frames`: Binary frame data, keyed by `{clipId}_{frameIndex}`, stored as `ArrayBuffer`

**Why IndexedDB (not localStorage)**:
- localStorage limit: 5-10MB. A 10-minute clip is ~7.5MB in Float32Array form
- IndexedDB: typically 50MB-unlimited with user permission
- IndexedDB supports binary data natively (ArrayBuffer) — no JSON serialization overhead
- Survives page refresh and browser restart

**Chunked storage**: Frames written in chunks of 60 (1 second at 60fps) to avoid IDB transaction overhead per frame. A `recordingBuffer` accumulates in memory; every 60 frames, flush to IDB.

### Recording Buffer Memory Model

```
During recording:
  Memory: rolling buffer of last 120 frames (~25KB) for trim-preview
  IndexedDB: all frames flushed in 1-second chunks

After stopRecording():
  Memory: clip metadata only
  IndexedDB: full frame data persisted

On playback:
  Read from IDB in 1-second chunks, apply to morph targets via RAF loop
```

---

## 5.3 Component Specifications

### 5.3.1 LiveLinkPanel (Items 1161-1165)

**Purpose**: Main container panel, docked in the left sidebar of EditorLayout.

**States**:
1. **Disconnected**: Shows `SetupWizard`
2. **Connected**: Shows `BlendshapeVisualizer` + `ExpressionControls` + `RecordingControls`
3. **Recording**: Shows recording indicator + `ClipManager`

**Tier gate**: Only visible for Enterprise tier (per `LIVE_LINK_FACE_ROLE.md:79-84`). For Standard/Premium, shows a locked state with "Enterprise feature" badge.

### 5.3.2 SetupWizard (Items 1166-1170)

**Purpose**: Guide user through connecting Live Link Face app to the browser.

**Steps**:

**Step 1: Device Selection**
```
┌─────────────────────────────────┐
│  Connect Your Device            │
│                                 │
│  ○ iPhone / iPad (recommended)  │
│  ○ Android (limited)            │
│  ○ Webcam (MediaPipe fallback)  │
└─────────────────────────────────┘
```

**Step 2: Connection Method** (for iPhone/iPad)
```
┌─────────────────────────────────┐
│  Connect Live Link Face         │
│                                 │
│  ┌─────────┐                    │
│  │ QR Code │  Scan with Live    │
│  │         │  Link Face app     │
│  └─────────┘                    │
│                                 │
│  — or —                         │
│                                 │
│  IP Address: [192.168.1.___]    │
│  Port:       [11111         ]   │
│                                 │
│  — or —                         │
│                                 │
│  [Auto-Discover on Network]     │
└─────────────────────────────────┘
```

**QR Code**: Encodes `ws://{serverIP}:{port}/v1/ws?token={token}&sessionId={sessionId}`. Generated client-side using a lightweight QR library (e.g., `qrcode` npm package, ~15KB).

**Auto-discovery**: The server broadcasts UDP on port 11111 (Live Link standard). The web client cannot do UDP, so auto-discovery works by:
1. Client calls `GET /livelink/discover` (new endpoint)
2. Server runs mDNS/Bonjour scan for `_livelinkface._tcp` services on local network
3. Returns list of `{ deviceName, ip, port }` found
4. User selects from list

**Step 3: Webcam Fallback** (for non-iOS users)
- Uses `navigator.mediaDevices.getUserMedia({ video: true })`
- Runs MediaPipe Face Landmarker (`@mediapipe/tasks-vision`, already in `apps/web/package.json`)
- Converts MediaPipe 478 landmarks → approximate ARKit 52 weights
- Lower quality but works everywhere

### 5.3.3 ConnectionStatus (Items 1171-1175)

```
┌──────────────────────────────┐
│  ● Connected                 │
│  iPhone 14 Pro               │
│  60 fps  │  Latency: 12ms   │
│  Dropped: 0 / 18,432        │
│  Session: 5m 07s             │
│                              │
│  [Disconnect]  [Recalibrate] │
└──────────────────────────────┘
```

- Green dot: connected, pulsing
- Amber dot: connected with >50ms latency or >1% dropped frames
- Red dot: disconnected
- Latency: computed from `Date.now() - msg.data.timestamp` on each `face_update`
- FPS: rolling average over last 60 frames

### 5.3.4 BlendshapeVisualizer (Items 1176-1180)

**Purpose**: Real-time display of all 52 ARKit blendshape weights.

**Layout**: 52 horizontal bars grouped by facial region (same groups as BlendshapeExplorer):

```
┌───────────────────────────────────┐
│  Live Blendshapes                 │
│                                   │
│  Eye                              │
│  eyeBlinkLeft   ████████░░  0.82  │
│  eyeBlinkRight  ████████░░  0.80  │
│  eyeSquintLeft  ███░░░░░░░  0.31  │
│  ...                              │
│                                   │
│  Mouth                            │
│  mouthSmileL    ██████░░░░  0.62  │
│  ...                              │
└───────────────────────────────────┘
```

**Performance**: These bars must update at 60fps without React re-renders. Implementation:
- Render 52 `<div>` elements once
- On each RAF tick, update `element.style.width` directly via refs (bypass React)
- Update numeric labels via `textContent` on refs
- This is the same pattern used by audio visualizers — direct DOM manipulation for hot paths

```typescript
// Pattern:
const barRefs = useRef<(HTMLDivElement | null)[]>(new Array(52).fill(null));
const labelRefs = useRef<(HTMLSpanElement | null)[]>(new Array(52).fill(null));

useEffect(() => {
  let animFrame: number;
  const update = () => {
    const w = weightsRef.current; // useRef, not useState
    for (let i = 0; i < 52; i++) {
      if (barRefs.current[i]) {
        barRefs.current[i]!.style.width = `${w[ARKIT_BLENDSHAPES[i]] * 100}%`;
      }
      if (labelRefs.current[i]) {
        labelRefs.current[i]!.textContent = w[ARKIT_BLENDSHAPES[i]].toFixed(2);
      }
    }
    animFrame = requestAnimationFrame(update);
  };
  animFrame = requestAnimationFrame(update);
  return () => cancelAnimationFrame(animFrame);
}, []);
```

### 5.3.5 ExpressionControls (Items 1181-1185)

**Purpose**: Global and per-shape tuning of the live face data.

```
┌──────────────────────────────────┐
│  Expression Controls             │
│                                  │
│  Intensity    ──────●──── 1.0    │
│  Smoothing    ────●────── 0.30   │
│  Damping      ──────●──── 0.85   │
│                                  │
│  ☐ Mirror Mode (webcam)          │
│                                  │
│  Per-Shape Overrides        [+]  │
│  ├─ mouthSmileLeft  I:1.2 S:0.2 │
│  └─ eyeBlinkLeft    I:0.8 S:0.4 │
└──────────────────────────────────┘
```

**Smoothing algorithm** (`lib/livelink-smoothing.ts`):

```typescript
// Exponential moving average (per architecture doc: default alpha=0.3)
export function smoothWeights(
  current: Record<string, number>,
  previous: Record<string, number>,
  alpha: number,
  perShapeAlpha?: Map<string, number>,
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const key of Object.keys(current)) {
    const a = perShapeAlpha?.get(key) ?? alpha;
    result[key] = a * current[key] + (1 - a) * (previous[key] ?? 0);
  }
  return result;
}
```

### 5.3.6 CalibrationPanel (Items 1186-1188)

**Purpose**: Capture neutral pose to use as zero-offset.

**Flow**:
1. User faces camera with neutral expression
2. Click "Calibrate"
3. System captures 30 frames (0.5s at 60fps) and averages
4. Average becomes `neutralOffset: Record<string, number>`
5. All subsequent frames subtract neutralOffset before processing

**Storage**: `neutralOffset` persisted to `localStorage` keyed by device name. Restored on reconnect.

### 5.3.7 RecordingControls (Items 1189-1195)

```
┌──────────────────────────────┐
│  Recording                   │
│                              │
│  ● REC  00:05.23   [STOP]   │
│                              │
│  — or —                      │
│                              │
│  [● Record]  [▶ Play Last]  │
└──────────────────────────────┘
```

**Record**: Starts `useLiveLinkRecording.startRecording()`. Red pulsing indicator. Duration counter.

**Stop**: Calls `stopRecording()`, flushes remaining buffer to IDB, generates clip metadata.

**Trim UI**: After stopping, show a simple waveform-style timeline of the clip:
```
┌────────────────────────────────────┐
│  Trim Clip: "Take 3"              │
│                                    │
│  ┌──[═══════════════════]──┐      │
│  0s        5s        10s   12.3s   │
│        ▲ start     ▲ end          │
│                                    │
│  [Apply Trim]  [Cancel]           │
└────────────────────────────────────┘
```

The "waveform" is actually a visualization of `jawOpen` blendshape value over time (gives a rough speech activity indicator). Rendered as a `<canvas>` element.

**Export formats** (`lib/livelink-export.ts`):

| Format | Description | Implementation |
|---|---|---|
| JSON | `{ fps, frames: [{ t, weights: {...} }] }` | Direct serialization, smallest code |
| FBX | Binary FBX with morph target animation curves | Use `@gltf-transform/core` (already in deps) to generate glTF, then convert. Or: generate ASCII FBX directly (simpler, larger file) |
| BVH | Blendshape animation in BVH-like text format | Custom text serializer — header + frame data. BVH is traditionally skeleton-only, so this is a Morphaze-specific extension with blendshape channels |

### 5.3.8 ClipManager (Items 1196-1200)

**Purpose**: Manage multiple recorded clips.

```
┌─────────────────────────────────────┐
│  Clips                              │
│                                     │
│  ▸ Take 1   00:12.3  142KB  [▶][✕] │
│  ▸ Take 2   00:08.7  103KB  [▶][✕] │
│  ▸ Take 3   00:15.1  180KB  [▶][✕] │
│                                     │
│  Timeline (Sequencer)               │
│  ┌──────────────────────────────┐   │
│  │ [T1  ] [  T2  ] [   T3   ]  │   │
│  └──────────────────────────────┘   │
│  0s     12s    21s         36s      │
│                                     │
│  [Export Selection]  [Clear All]    │
└─────────────────────────────────────┘
```

**Timeline strip**: Horizontal draggable blocks representing clips. Clips can be reordered by drag-and-drop. Playback plays them sequentially. Uses framer-motion `Reorder` component for drag interaction.

**Export Selection**: Concatenates selected clips in timeline order and exports as a single file.

### 5.3.9 CameraFeedPiP (Items 1201-1205)

**Purpose**: Picture-in-picture overlay showing the camera feed with face tracking landmarks.

**Implementation**:
- `<video>` element positioned `fixed bottom-4 right-4` with `z-50`
- Canvas overlay draws face tracking landmarks on top of video
- Draggable (framer-motion `drag` prop) to reposition
- Resizable: small (160x120), medium (240x180), large (320x240) toggle
- Toggle button in LiveLinkPanel header

**For iPhone/iPad**: The PiP shows nothing (camera is on the phone, not the browser). Instead, show a placeholder with the Live Link Face app icon and "Camera active on device".

**For webcam fallback**: Uses `getUserMedia` stream. MediaPipe draws 478 face landmarks. Canvas overlay renders:
- Green dots for tracked landmarks
- Red outline for face bounding box
- Blue lines connecting face mesh triangles (subset of 478 for performance)

### 5.3.10 ConnectionManager (Items 1206-1210)

**Purpose**: Handle connection lifecycle robustly.

**Auto-retry logic**:
```typescript
// Exponential backoff: 1s, 2s, 4s, 8s, 16s, max 30s
// After 10 failed attempts, stop and show "Connection lost" with manual retry button
// On successful reconnect: re-send calibration data, resume recording if active
```

**Disconnect handling**:
```
Frame gap detection (from architecture doc: flag if gap > 100ms):
  - If no frame received for >100ms: interpolate from last 2 frames
  - If no frame received for >2s: show "Connection unstable" warning
  - If no frame received for >10s: auto-disconnect, show reconnect UI
```

**Frame interpolation** (`lib/livelink-smoothing.ts`):
```typescript
export function interpolateFrame(
  frame1: Record<string, number>,
  frame2: Record<string, number>,
  t: number, // 0-1 interpolation factor
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const key of Object.keys(frame1)) {
    result[key] = frame1[key] + (frame2[key] - (frame1[key] ?? 0)) * t;
  }
  return result;
}
```

---

## 5.4 WebSocket Message Flow

```
┌──────────┐     ┌───────────┐     ┌──────────────┐
│  iPhone   │     │  Server   │     │   Browser    │
│  LLF App  │     │  /v1/ws   │     │   React UI   │
└────┬─────┘     └─────┬─────┘     └──────┬───────┘
     │                  │                   │
     │ UDP frames       │                   │
     │ (60fps)          │                   │
     │                  │                   │
     │  ──livelink_face──►                  │
     │  {weights, ts}   │                   │
     │                  │──face_update──────►
     │                  │  {weights, ts}    │
     │                  │                   │
     │                  │                   ├─ Apply calibration offset
     │                  │                   ├─ Apply smoothing
     │                  │                   ├─ Apply intensity
     │                  │                   ├─ Write to morph targets (RAF)
     │                  │                   ├─ Buffer to recording (if active)
     │                  │                   └─ Update UI bars (RAF, direct DOM)
```

Note: For webcam fallback, the flow is simpler — MediaPipe runs in-browser, no server round-trip:

```
┌──────────┐     ┌──────────────┐
│  Webcam   │     │   Browser    │
│ MediaPipe │     │   React UI   │
└────┬─────┘     └──────┬───────┘
     │                   │
     ├─ 478 landmarks ──►
     │                   ├─ Convert to 52 ARKit weights
     │                   ├─ Apply smoothing etc.
     │                   └─ Same pipeline as above
```

---

## 5.5 New Dependencies Required

| Package | Purpose | Size | Added to |
|---|---|---|---|
| `qrcode` | QR code generation for setup wizard | ~15KB gzip | `apps/web/package.json` |

No other new dependencies needed. The existing stack covers everything:
- `@react-three/fiber` + `three` for 3D rendering and morph targets
- `@mediapipe/tasks-vision` for webcam face tracking
- `framer-motion` for animations, drag, Reorder
- WebSocket is native browser API
- IndexedDB is native browser API
- Canvas API for PiP landmark overlay

---

## 5.6 IndexedDB Schema for Live Link Recordings

```typescript
// Database: 'morphaze-livelink-recordings'
// Version: 1

// Store: 'clips'
// Key path: 'id'
interface ClipRecord {
  id: string;               // UUID
  name: string;
  startTime: number;        // epoch ms
  endTime: number;
  fps: number;
  frameCount: number;
  sizeBytes: number;
  createdAt: string;        // ISO
}

// Store: 'frame_chunks'
// Key path: 'key' (composite: clipId_chunkIndex)
interface FrameChunkRecord {
  key: string;              // `${clipId}_${chunkIndex}`
  clipId: string;
  chunkIndex: number;
  data: ArrayBuffer;        // 60 frames × 52 × 4 bytes = 12,480 bytes per chunk
}
```

**Read pattern for playback**: Sequential chunk reads:
```typescript
for (let i = 0; i < Math.ceil(clip.frameCount / 60); i++) {
  const chunk = await idb.get('frame_chunks', `${clipId}_${i}`);
  // Decode and apply frames at original fps
}
```

---

## Cross-Section Integration

Both sections share:
1. **WebSocket hook foundation**: `useConformWebSocket` and `useLiveLinkFace` both connect to `/v1/ws`. They should share the connection via a `WebSocketProvider` context at the app root to avoid duplicate connections.
2. **Three.js morph targets**: Both `BlendshapeExplorer` (conform) and `BlendshapeVisualizer` (live link) write to `mesh.morphTargetInfluences`. They must not conflict — only one should be active at a time. The EditorLayout should have a mode switch: "Conform Review" vs "Live Performance".
3. **ARKit 52 constant**: Both import from `@morphaze/flame` (`ARKIT_BLENDSHAPES`). Use the workspace package directly.
4. **IndexedDB**: Recording database is separate from the FLAME cache database (`morphaze-flame-cache` in `useAvatarPipeline.ts`). No collision.

### Shared WebSocket Provider

```typescript
// apps/web/src/providers/WebSocketProvider.tsx
//
// Single WebSocket connection shared across all features.
// Dispatches messages to registered handlers by type.
//
// Usage:
//   const { send, subscribe, connected, latencyMs } = useWebSocket();
//   subscribe('face_update', handler);
//   subscribe('job_progress', handler);
```

This replaces per-feature WebSocket connections and ensures the server sees one client per browser tab (matching `websocket.ts` client tracking at line 28).

---

## Implementation Priority Order

### Phase 1 — Foundation (Week 1)
1. `lib/conform-client.ts` — API client
2. `hooks/useConformJob.ts` — Core state hook
3. `hooks/useConformWebSocket.ts` → evolve to shared `WebSocketProvider`
4. `ConformButton.tsx` with tier gating
5. `ConformPipelineTracker.tsx`
6. `ConformInfoModal.tsx`

### Phase 2 — Results Display (Week 2)
7. `ConformComparisonSlider.tsx`
8. `LikenessScoreDisplay.tsx`
9. `MeshStatsPanel.tsx`
10. `WireframeOverlay.tsx`
11. `ConformAcceptReject.tsx`
12. `ConformHistory.tsx`
13. `ConformCancelDialog.tsx` + `ConformCostDisplay.tsx`

### Phase 3 — Blendshape Explorer (Week 2-3)
14. `hooks/useBlendshapeExplorer.ts`
15. `BlendshapeExplorer.tsx` with grouped sliders + presets + search

### Phase 4 — Live Link Foundation (Week 3)
16. `lib/livelink-smoothing.ts`
17. `lib/livelink-client.ts`
18. `hooks/useLiveLinkFace.ts`
19. `LiveLinkPanel.tsx`
20. `SetupWizard.tsx` (QR, IP, auto-discover)
21. `ConnectionStatus.tsx` + `ConnectionManager.tsx`

### Phase 5 — Live Link Display (Week 3-4)
22. `BlendshapeVisualizer.tsx` (60fps direct DOM)
23. `ExpressionControls.tsx` + `CalibrationPanel.tsx`
24. `CameraFeedPiP.tsx`

### Phase 6 — Recording System (Week 4)
25. `lib/livelink-recording.ts` (IndexedDB buffer)
26. `hooks/useLiveLinkRecording.ts`
27. `RecordingControls.tsx` (record/stop/trim)
28. `ClipManager.tsx` (timeline sequencer)
29. `lib/livelink-export.ts` (JSON/FBX/BVH)
