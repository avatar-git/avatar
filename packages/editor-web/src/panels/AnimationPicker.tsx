/**
 * Animation Picker — Browse and preview Mixamo animations.
 *
 * Animations are GLB files stored on R2 CDN, loaded on-demand.
 * Uses AnimationController.playBody() for preview with crossfade.
 *
 * Categories: Idle, Walk, Dance, Gesture, Custom
 */

import type { AnimationCategory } from '@morphaze/render';

export interface AnimationClip {
  id: string;
  name: string;
  category: AnimationCategory;
  duration: number;      // seconds
  loopable: boolean;
  glbUrl: string;        // R2 CDN URL to animation GLB (empty for procedural)
  thumbnail?: string;
  /** Whether this animation is procedural (works without GLB files) */
  procedural?: boolean;
  /** Procedural animation type key */
  proceduralType?: 'idle' | 'nod' | 'shake' | 'blink' | 'look-around' | 'thinking';
}

/**
 * Procedural animations work without GLB files by driving FLAME expression
 * params over time (breathing, head nod, blink cycle). These are marked
 * with `procedural: true` and have empty glbUrl.
 *
 * Mixamo animations require CDN-hosted GLB files that are not yet uploaded;
 * they are marked `procedural: false` with empty glbUrl until available.
 */
export const DEFAULT_ANIMATIONS: AnimationClip[] = [
  // -- Procedural animations (work immediately) --
  { id: 'proc_idle_breathing', name: 'Idle Breathing', category: 'standing-idle', duration: 4.0, loopable: true, glbUrl: '', procedural: true, proceduralType: 'idle' },
  { id: 'proc_head_nod', name: 'Head Nod', category: 'talking-gestures', duration: 1.5, loopable: false, glbUrl: '', procedural: true, proceduralType: 'nod' },
  { id: 'proc_blink_cycle', name: 'Blink Cycle', category: 'expression', duration: 3.0, loopable: true, glbUrl: '', procedural: true, proceduralType: 'blink' },
  { id: 'proc_head_shake', name: 'Head Shake', category: 'talking-gestures', duration: 1.8, loopable: false, glbUrl: '', procedural: true, proceduralType: 'shake' },
  { id: 'proc_look_around', name: 'Look Around', category: 'standing-idle', duration: 4.0, loopable: true, glbUrl: '', procedural: true, proceduralType: 'look-around' },
  // -- Mixamo animations (require CDN GLB, not yet uploaded) --
  { id: 'idle_shift', name: 'Weight Shift', category: 'standing-idle', duration: 3.5, loopable: true, glbUrl: '' },
  { id: 'walk_casual', name: 'Casual Walk', category: 'walking', duration: 1.2, loopable: true, glbUrl: '' },
  { id: 'walk_confident', name: 'Confident Walk', category: 'walking', duration: 1.0, loopable: true, glbUrl: '' },
  { id: 'dance_hip_hop', name: 'Hip Hop', category: 'dance-hiphop', duration: 4.0, loopable: true, glbUrl: '' },
  { id: 'dance_salsa', name: 'Salsa', category: 'dance-other', duration: 5.0, loopable: true, glbUrl: '' },
  { id: 'gesture_wave', name: 'Wave', category: 'waving-greeting', duration: 2.0, loopable: false, glbUrl: '' },
  { id: 'gesture_thumbsup', name: 'Thumbs Up', category: 'talking-gestures', duration: 1.5, loopable: false, glbUrl: '' },
  { id: 'gesture_talk', name: 'Talking', category: 'talking-gestures', duration: 3.0, loopable: true, glbUrl: '' },
];

const CATEGORIES = [
  'standing-idle', 'sitting-idle',
  'walking', 'running',
  'sneaking-crouching', 'jumping-falling', 'turning-strafing',
  'dance-hiphop', 'dance-breakdance', 'dance-capoeira', 'dance-other',
  'waving-greeting', 'talking-gestures', 'clapping-reactions',
  'bowing-kneeling', 'looking-head',
  'sword-shield', 'rifle-pistol', 'boxing-martial-arts', 'melee-unarmed',
  'hit-reactions-death', 'zombie',
  'soccer', 'sports-exercise', 'climbing-parkour',
  'magic-fantasy', 'object-interaction',
  'female-specific', 'transitions', 'miscellaneous',
  'expression', 'custom',
] as const;

interface AnimationPickerProps {
  currentAnimId: string | null;
  animations: AnimationClip[];
  onSelectAnimation: (animId: string | null) => void;
}

export function AnimationPicker({ currentAnimId, animations, onSelectAnimation }: AnimationPickerProps) {
  return (
    <div style={styles.container}>
      <h3 style={styles.sectionTitle}>Animations</h3>

      {CATEGORIES.map((cat) => {
        const clips = animations.filter((a) => a.category === cat);
        if (clips.length === 0) return null;
        return (
          <div key={cat}>
            <h4 style={styles.catTitle}>{cat.charAt(0).toUpperCase() + cat.slice(1)}</h4>
            <div style={styles.list}>
              {clips.map((clip) => {
                const isAvailable = clip.procedural || !!clip.glbUrl;
                return (
                  <button
                    key={clip.id}
                    style={{
                      ...styles.clipBtn,
                      ...(currentAnimId === clip.id ? styles.clipActive : {}),
                      ...(!isAvailable ? styles.clipUnavailable : {}),
                    }}
                    onClick={() => isAvailable ? onSelectAnimation(currentAnimId === clip.id ? null : clip.id) : undefined}
                    disabled={!isAvailable}
                    title={isAvailable ? clip.name : `${clip.name} (requires Mixamo GLB upload)`}
                  >
                    {clip.procedural && <span style={styles.proceduralBadge}>P</span>}
                    <span style={styles.clipName}>{clip.name}</span>
                    <span style={styles.clipDuration}>{clip.duration.toFixed(1)}s</span>
                    {clip.loopable && <span style={styles.loopBadge}>↻</span>}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      <button
        style={styles.stopBtn}
        onClick={() => onSelectAnimation(null)}
      >
        ⏹ Stop Animation
      </button>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: { padding: 12 },
  sectionTitle: { fontSize: 13, fontWeight: 600, color: '#999', textTransform: 'uppercase' as const, letterSpacing: 1, marginBottom: 8 },
  catTitle: { fontSize: 11, color: '#666', marginTop: 12, marginBottom: 4, textTransform: 'uppercase' as const },
  list: { display: 'flex', flexDirection: 'column', gap: 4 },
  clipBtn: {
    display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px',
    borderRadius: 6, border: '1px solid #222', background: '#111',
    color: '#ccc', cursor: 'pointer', fontSize: 12, textAlign: 'left' as const,
  },
  clipActive: { borderColor: '#7c3aed', background: '#1a0f2e' },
  clipUnavailable: { opacity: 0.4, cursor: 'not-allowed' },
  proceduralBadge: {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    width: 16, height: 16, borderRadius: 3,
    background: '#1e3a2e', color: '#4ade80', fontSize: 8, fontWeight: 700,
    flexShrink: 0,
  },
  clipName: { flex: 1 },
  clipDuration: { color: '#555', fontSize: 10 },
  loopBadge: { color: '#555', fontSize: 12 },
  stopBtn: {
    marginTop: 12, width: '100%', padding: '8px 0', borderRadius: 6,
    border: '1px solid #333', background: 'transparent', color: '#888',
    cursor: 'pointer', fontSize: 12,
  },
};
