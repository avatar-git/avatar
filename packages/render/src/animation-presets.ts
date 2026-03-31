/**
 * Animation Presets — Manifest of available avatar animations.
 *
 * Defines 20 animations across categories:
 *   - 5 procedural animations (work immediately, no external files)
 *   - 15 Mixamo-sourced animations (placeholder URLs, to be populated)
 *
 * Procedural animations generate THREE.AnimationClip instances at runtime.
 * Mixamo animations require GLB files hosted on CDN.
 */

export interface AnimationPreset {
  id: string;
  name: string;
  category: 'idle' | 'walk' | 'dance' | 'gesture' | 'expression' | 'custom';
  /** Duration in seconds */
  duration: number;
  /** Whether animation loops */
  loop: boolean;
  /** GLB URL containing the animation clip */
  glbUrl: string;
  /** Preview thumbnail */
  thumbnailUrl?: string;
  /** Skeleton type required */
  skeletonType: 'mixamo' | 'flame' | 'custom';
  /** Tags for search */
  tags: string[];
  /** Whether this animation is currently available (has working implementation or CDN asset) */
  available: boolean;
  /** Whether this is a procedural animation (generated at runtime) */
  procedural?: boolean;
  /** Procedural animation type key (used with createProceduralAnimation) */
  proceduralType?: 'idle' | 'nod' | 'shake' | 'look-around' | 'thinking';
}

/**
 * Mixamo GLB animations require CDN-hosted .glb files that have not been
 * uploaded yet.  Until the files are exported from Mixamo, converted to
 * GLB, and uploaded to the CDN / R2, these entries remain unavailable.
 */
const REQUIRES_CDN_UPLOAD = '';

export const ANIMATION_PRESETS: AnimationPreset[] = [
  // ── Procedural Animations (work immediately) ─────────────────────────
  {
    id: 'proc_idle_breathing',
    name: 'Idle Breathing',
    category: 'idle',
    duration: 4.0,
    loop: true,
    glbUrl: '',
    skeletonType: 'custom',
    tags: ['idle', 'breathing', 'subtle', 'procedural', 'default'],
    available: true,
    procedural: true,
    proceduralType: 'idle',
  },
  {
    id: 'proc_head_nod',
    name: 'Head Nod',
    category: 'gesture',
    duration: 1.5,
    loop: false,
    glbUrl: '',
    skeletonType: 'custom',
    tags: ['nod', 'yes', 'agree', 'procedural', 'head'],
    available: true,
    procedural: true,
    proceduralType: 'nod',
  },
  {
    id: 'proc_head_shake',
    name: 'Head Shake',
    category: 'gesture',
    duration: 1.8,
    loop: false,
    glbUrl: '',
    skeletonType: 'custom',
    tags: ['shake', 'no', 'disagree', 'procedural', 'head'],
    available: true,
    procedural: true,
    proceduralType: 'shake',
  },
  {
    id: 'proc_look_around',
    name: 'Look Around',
    category: 'idle',
    duration: 4.0,
    loop: true,
    glbUrl: '',
    skeletonType: 'custom',
    tags: ['look', 'saccade', 'eyes', 'procedural', 'idle'],
    available: true,
    procedural: true,
    proceduralType: 'look-around',
  },
  {
    id: 'proc_thinking',
    name: 'Thinking',
    category: 'expression',
    duration: 3.0,
    loop: true,
    glbUrl: '',
    skeletonType: 'custom',
    tags: ['think', 'ponder', 'head-tilt', 'procedural', 'expression'],
    available: true,
    procedural: true,
    proceduralType: 'thinking',
  },

  // ── Mixamo Idle Animations ────────────────────────────────────────────
  {
    id: 'mixamo_idle_relaxed',
    name: 'Relaxed Idle',
    category: 'idle',
    duration: 6.0,
    loop: true,
    glbUrl: REQUIRES_CDN_UPLOAD,
    skeletonType: 'mixamo',
    tags: ['idle', 'relaxed', 'standing', 'casual'],
    available: false,
  },
  {
    id: 'mixamo_idle_weight_shift',
    name: 'Weight Shift',
    category: 'idle',
    duration: 3.5,
    loop: true,
    glbUrl: REQUIRES_CDN_UPLOAD,
    skeletonType: 'mixamo',
    tags: ['idle', 'weight', 'shift', 'standing'],
    available: false,
  },
  {
    id: 'mixamo_idle_happy',
    name: 'Happy Idle',
    category: 'idle',
    duration: 5.0,
    loop: true,
    glbUrl: REQUIRES_CDN_UPLOAD,
    skeletonType: 'mixamo',
    tags: ['idle', 'happy', 'cheerful', 'standing'],
    available: false,
  },

  // ── Mixamo Walk Animations ────────────────────────────────────────────
  {
    id: 'mixamo_walk_casual',
    name: 'Casual Walk',
    category: 'walk',
    duration: 1.2,
    loop: true,
    glbUrl: REQUIRES_CDN_UPLOAD,
    skeletonType: 'mixamo',
    tags: ['walk', 'casual', 'locomotion'],
    available: false,
  },
  {
    id: 'mixamo_walk_confident',
    name: 'Confident Walk',
    category: 'walk',
    duration: 1.0,
    loop: true,
    glbUrl: REQUIRES_CDN_UPLOAD,
    skeletonType: 'mixamo',
    tags: ['walk', 'confident', 'strut', 'locomotion'],
    available: false,
  },
  {
    id: 'mixamo_walk_sneak',
    name: 'Sneaking Walk',
    category: 'walk',
    duration: 2.0,
    loop: true,
    glbUrl: REQUIRES_CDN_UPLOAD,
    skeletonType: 'mixamo',
    tags: ['walk', 'sneak', 'stealth', 'locomotion'],
    available: false,
  },

  // ── Mixamo Dance Animations ───────────────────────────────────────────
  {
    id: 'mixamo_dance_hip_hop',
    name: 'Hip Hop',
    category: 'dance',
    duration: 4.0,
    loop: true,
    glbUrl: REQUIRES_CDN_UPLOAD,
    skeletonType: 'mixamo',
    tags: ['dance', 'hip-hop', 'urban', 'energetic'],
    available: false,
  },
  {
    id: 'mixamo_dance_salsa',
    name: 'Salsa',
    category: 'dance',
    duration: 5.0,
    loop: true,
    glbUrl: REQUIRES_CDN_UPLOAD,
    skeletonType: 'mixamo',
    tags: ['dance', 'salsa', 'latin', 'partner'],
    available: false,
  },
  {
    id: 'mixamo_dance_macarena',
    name: 'Macarena',
    category: 'dance',
    duration: 4.5,
    loop: true,
    glbUrl: REQUIRES_CDN_UPLOAD,
    skeletonType: 'mixamo',
    tags: ['dance', 'macarena', 'party', 'fun'],
    available: false,
  },

  // ── Mixamo Gesture Animations ─────────────────────────────────────────
  {
    id: 'mixamo_gesture_wave',
    name: 'Wave',
    category: 'gesture',
    duration: 2.0,
    loop: false,
    glbUrl: REQUIRES_CDN_UPLOAD,
    skeletonType: 'mixamo',
    tags: ['gesture', 'wave', 'greeting', 'hello'],
    available: false,
  },
  {
    id: 'mixamo_gesture_thumbsup',
    name: 'Thumbs Up',
    category: 'gesture',
    duration: 1.5,
    loop: false,
    glbUrl: REQUIRES_CDN_UPLOAD,
    skeletonType: 'mixamo',
    tags: ['gesture', 'thumbs-up', 'approval', 'positive'],
    available: false,
  },
  {
    id: 'mixamo_gesture_clap',
    name: 'Clapping',
    category: 'gesture',
    duration: 2.5,
    loop: true,
    glbUrl: REQUIRES_CDN_UPLOAD,
    skeletonType: 'mixamo',
    tags: ['gesture', 'clap', 'applause', 'celebration'],
    available: false,
  },
  {
    id: 'mixamo_gesture_bow',
    name: 'Bow',
    category: 'gesture',
    duration: 2.0,
    loop: false,
    glbUrl: REQUIRES_CDN_UPLOAD,
    skeletonType: 'mixamo',
    tags: ['gesture', 'bow', 'greeting', 'formal'],
    available: false,
  },
  {
    id: 'mixamo_gesture_talking',
    name: 'Talking Gesture',
    category: 'gesture',
    duration: 3.0,
    loop: true,
    glbUrl: REQUIRES_CDN_UPLOAD,
    skeletonType: 'mixamo',
    tags: ['gesture', 'talk', 'speaking', 'conversation'],
    available: false,
  },
];

/** Look up an animation preset by ID. */
export function getAnimationPreset(id: string): AnimationPreset | undefined {
  return ANIMATION_PRESETS.find((p) => p.id === id);
}

/** Get all presets for a given category. */
export function getAnimationsByCategory(
  category: AnimationPreset['category'],
): AnimationPreset[] {
  return ANIMATION_PRESETS.filter((p) => p.category === category);
}

/** Get only procedural animations (those that work without external files). */
export function getProceduralAnimations(): AnimationPreset[] {
  return ANIMATION_PRESETS.filter((p) => p.procedural === true);
}

/** Get only Mixamo animations (those requiring GLB files — currently all unavailable). */
export function getMixamoAnimations(): AnimationPreset[] {
  return ANIMATION_PRESETS.filter((p) => p.skeletonType === 'mixamo');
}

/** Get only animations that are currently available and usable. */
export function getAvailableAnimations(): AnimationPreset[] {
  return ANIMATION_PRESETS.filter((p) => p.available);
}

/** Search presets by tag. */
export function searchAnimationsByTag(tag: string): AnimationPreset[] {
  const lower = tag.toLowerCase();
  return ANIMATION_PRESETS.filter((p) =>
    p.tags.some((t) => t.includes(lower)),
  );
}
