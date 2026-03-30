# Swarm Blackboard — Avatar

> Live coordination surface for inter-agent communication

## Active Agents

| Agent | Status | Current Task | Last Update |
|-------|--------|--------------|-------------|
| canary | **DONE** | Health baseline + risk assessment | complete |
| impact-mapper | **DONE** | Dependency graph analysis | 4 boundary violations found |
| exec-wave0-security | **DONE** | Security + deploy unblock | 3/4 already fixed, .gitignore hardened |
| exec-wave1-truth | **DONE** | Landing page false claims fixed | merged |
| exec-wave2-detection | **DONE** | Real MediaPipe detection wired | merged |
| exec-wave34-render | **DONE** | Rendering + export honesty | merged |
| team-face-align | running | Face alignment + bilinear resize | worktree |
| team-texture-pose | running | Texture resolution 2048 + DECA pose | worktree |
| team-render-quality | running | Normal map + AO + SSS + env lighting | worktree |
| team-mistral-qa | running | Browser-side quality verification | worktree |

## Urgent Notices

- **S0-1 UNRESOLVED**: Production secrets may still be committed to git. Wave 0 security tasks must run FIRST.
- **P0 infrastructure work completed**: Job persistence, health probes, metrics, model integrity, schema validation, CI boundaries — all implemented in prior session.

## Cross-Team Dependencies

```
Wave 0 (Security) → blocks → Wave 5 (Deploy)
Wave 1 (Truth)    → blocks → Wave 5 (Deploy)
Wave 2 (Detection) → blocks → Wave 5 (Deploy)
Wave 3 (Rendering) → blocks → Wave 5 (Deploy)
Wave 4 (Export)   → blocks → Wave 5 (Deploy)
Wave 6 (Docs)     → independent
```

## Knowledge Sharing

- The `useAvatarPipeline.ts` hook uses pseudo-random shape params (S1-1) — this is the core product truth issue
- MediaPipe code exists in `packages/ml-core/src/mediapipe/face-detector.ts` but is NOT wired to capture UI
- GLB export in `page.tsx` creates plain `THREE.Mesh` without morph targets or skeleton
- Auth middleware at `packages/server/src/middleware/auth.ts` has fail-open bypass
