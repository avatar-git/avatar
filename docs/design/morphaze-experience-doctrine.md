# Morphaze Experience Doctrine

This document defines the design philosophy and principles that govern every surface of Morphaze.

---

## 1. Product Identity

Morphaze is a browser-native high-fidelity avatar creation system. It is premium, fast, intelligent, and technically capable. It serves creators who want detailed, identity-preserving digital avatars and developers who need reliable avatar infrastructure.

---

## 2. Visual Principles

- **Premium Dark**: Deep navy (`#0A0E17`) base, glassmorphic surfaces, indigo (`#6366F1`) + cyan (`#06B6D4`) accents
- **Cinematic Lighting**: 3-point studio setup mentality applies to both 3D viewport and UI surfaces
- **Restrained Glow**: Glow effects only on active/interactive elements, never decorative
- **Strong Typography**: Inter for body, Manrope for headlines, uppercase tracking for labels
- **Intentional Whitespace**: Every element breathes, no cramped layouts
- **High-End Surfaces**: Glass panels with backdrop blur, subtle borders, depth through opacity

---

## 3. UX Principles

- **Instant Gratification**: Users should see value within 30 seconds
- **Progressive Disclosure**: Start simple, reveal power as users explore
- **Confident Navigation**: Always clear where you are and what's next
- **Zero Confusion**: No jargon without context, no dead ends, no ambiguous states
- **Emotionally Rewarding**: Every milestone (capture, reveal, export) should feel satisfying
- **Fast by Default**: Perception of speed through animation, progressive loading, and immediate feedback

---

## 4. Creator UX Principles

- Creation should feel like a premium experience, not a form to fill
- The avatar reveal is the emotional peak — choreograph it
- Controls should feel precise and responsive
- Default settings should produce good results; advanced users can fine-tune

---

## 5. Developer UX Principles

- Time to first working integration < 5 minutes
- Documentation should be self-serve, not support-dependent
- Error messages should be actionable
- SDKs should feel native to each platform

---

## 6. Dashboard UX Principles

- Operational, not decorative — every element serves a purpose
- Data-forward: usage, quotas, performance visible at a glance
- Enterprise-credible but not enterprise-ugly
- Beautiful simplicity over feature bloat

---

## 7. Motion Principles

- Motion communicates state change, not decoration
- Entrance animations: 200-500ms, staggered by 100ms
- Spring physics for interactive elements (stiffness: 300-500, damping: 25-35)
- Exit animations: faster than entrances (150-300ms)
- No animation for animation's sake

---

## 8. Brand Voice

- Confident but not arrogant
- Technical but not jargon-heavy
- Premium but not exclusive
- Precise: say exactly what the product does, no handwaving
- Future-facing: this is the future of digital identity

---

## 9. Competitive Positioning

- More premium than Avaturn
- More modern than traditional SaaS dashboards
- More elegant than raw Unreal tooling
- More accessible than MetaHuman Creator
- Browser-native advantage over GPU-dependent competitors

---

## 10. Quality Thresholds

- No screen may ship with placeholder/Lorem ipsum content
- Every interactive element must have hover, active, and focus states
- Every loading state must have visual feedback (skeleton, spinner, or progress)
- Every error must have a recovery path
- Typography hierarchy must be consistent across all surfaces
