# Swarm CLI Visualization Plan

## Implemented

### `./scripts/swarm-status.sh` — Mission Control Dashboard

Full colorized terminal dashboard reading from `swarm-config-[slug].json`:

**Header**: Swarm mode banner with project, iteration, status, phase, active subsystems
**Fitness**: Color-coded progress bar (red <50, amber 50-74, green 75+)
**Health**: Per-check status line with symbols (7 checks, pass/fail per check)
**Agents**: Count by state (active/done/idle/stuck) with active agent detail
**Tasks**: Count by state with CRITICAL unresolved callout
**File Locks**: Active locks with file path and owning agent
**Escalations**: Pending decisions requiring human input
**Dead Letter Queue**: Failed items needing rescue
**Coverage**: Graduated items + skill assignment with gap listing
**Checkpoints**: Latest git tag and health at checkpoint
**Closure Gate**: Two-column checklist with pass/fail per condition

### Color System (ANSI)

| Element | Color Code | Usage |
| ------- | ---------- | ----- |
| Headers | `\033[1m` (bold) | Section dividers |
| Active state | `\033[36m` (cyan) | Active agents, in-progress tasks |
| Success | `\033[32m` (green) | Completed, passed, graduated |
| Error | `\033[31m` (red) | Failed, stuck, blocked |
| Critical | `\033[1;31m` (bold red) | Critical findings, regressions |
| Warning | `\033[33m` (amber) | Deploying, health gate, medium severity |
| Escalation | `\033[91m` (bright red/orange) | Pending approvals |
| Dimmed | `\033[90m` (gray) | Idle, pending, metadata |
| Dimmed frame | `\033[2m` (dim) | Box borders, secondary text |

## Future Enhancements

### `./scripts/swarm-watch.sh` — Live Dashboard

Watch mode that refreshes every 5 seconds during swarm execution:

```bash
watch -n 5 -c ./scripts/swarm-status.sh avatar
```

### `./scripts/swarm-log.sh` — Replay Log Viewer

Colorized reader for `replay-log-[slug].md` showing agent actions chronologically.

### `./scripts/swarm-diff.sh` — Iteration Comparison

Compare two iterations side-by-side showing what improved/regressed.
