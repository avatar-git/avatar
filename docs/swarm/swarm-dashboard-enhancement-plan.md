# Swarm Dashboard Enhancement Plan

## Overview

A web-based mission control dashboard for swarm visibility, built on the existing Avatar design system (dark theme, glassmorphism, indigo/cyan accents).

**Status**: Design spec complete. Implementation ready when dashboard package is prioritized.

---

## Architecture

**Reads from**: `docs/swarm/swarm-config-[slug].json` (same source as CLI)
**Built with**: React 19 + Vite + Tailwind (matching packages/dashboard/)
**Design tokens**: Inherit from existing system (#0A0E17 base, indigo/cyan accents, glass panels)

---

## Page Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  ◈ SWARM MISSION CONTROL        [avatar]  Iter 0/3  Fitness 78 │
├────────────────────┬────────────────────────────────────────────┤
│                    │                                            │
│  AGENT GRID        │  TASK FLOW                                 │
│  ┌──┐ ┌──┐ ┌──┐   │  Wave 0: ████████████ 100%                 │
│  │◉ │ │◉ │ │✔ │   │  Wave 1: ██████░░░░░░  58%                 │
│  └──┘ └──┘ └──┘   │  Wave 2: ░░░░░░░░░░░░   0%                 │
│  ┌──┐ ┌──┐ ┌──┐   │                                            │
│  │⊘ │ │◉ │ │○ │   │  CRITICAL: 2 unresolved                    │
│  └──┘ └──┘ └──┘   │  BLOCKED: 1 task                           │
│                    │                                            │
├────────────────────┴────────────────────────────────────────────┤
│  HEALTH   [✔ types] [✔ tests] [✔ smoke] [✔ build] 7/7         │
│  FITNESS  ████████████████░░░░ 78/100                           │
├─────────────────────────────────────────────────────────────────┤
│  DECISIONS          │  ESCALATIONS         │  ACTIVITY          │
│  DEC-001 ▸ auto     │  ESC-001 ◆ pending   │  [06:42] auth ✔   │
│  DEC-002 ▸ auto     │                      │  [06:43] schema ◉  │
│  DEC-003 ◆ pending  │                      │  [06:43] ⚠ warn   │
└─────────────────────────────────────────────────────────────────┘
```

---

## Components Needed

### SwarmHeader
- Project name, iteration, fitness score, swarm mode indicators
- Glass panel with gradient border
- Pulsing dot when executing

### AgentGrid
- Card per agent showing: name, domain, state badge, current task, skill count
- Color-coded by state (from swarm-visual-language.md)
- Click to expand: full task list, skill inventory, pheromone trails

### TaskFlow
- Wave-based progress bars
- Per-wave: completed/total, color gradient by progress
- CRITICAL callout with red indicator
- Dependency arrows between tasks

### HealthBar
- 7 check indicators in a row
- Green/red per check
- Last-checked timestamp

### FitnessGauge
- Animated progress bar with color zones
- History sparkline showing trend

### DecisionPanel
- List of decisions with type badges
- Auto-decisions: cyan left border
- Approval-needed: orange left border, action buttons
- Architecture decisions: indigo left border
- Click to expand: full context, options, reason

### EscalationPanel
- Pending escalations with orange pulse
- Type badge, description, waiting-since
- Action buttons: Approve / Reject / Defer

### ActivityFeed
- Chronological event stream from replay-log
- Color-coded by event type
- Filterable by team/severity

### ClosureGate
- Checklist with pass/fail states
- Overall progress percentage
- What's blocking closure highlighted

### SkillCoverage
- Donut chart: assigned vs total
- Gap list with red indicators
- Escalation history

---

## Design Tokens (extending existing system)

```css
/* Swarm-specific additions to globals.css */
--swarm-active: #06B6D4;       /* cyan — active state */
--swarm-implementing: #6366F1;  /* indigo — implementation */
--swarm-validating: #8B5CF6;    /* purple — validation */
--swarm-deploying: #F59E0B;     /* amber — deployment */
--swarm-blocked: #EF4444;       /* red — blocked/error */
--swarm-escalation: #F97316;    /* orange — needs attention */
--swarm-graduated: #22C55E;     /* green — protected */
--swarm-pending: #64748B;       /* gray — waiting */

/* Mode indicator backgrounds */
--swarm-mode-bg: rgba(6, 182, 212, 0.08);
--swarm-mode-border: rgba(6, 182, 212, 0.2);
--openclaw-mode-bg: rgba(99, 102, 241, 0.08);
--openclaw-mode-border: rgba(99, 102, 241, 0.2);
```

---

## Implementation Priority

1. **SwarmHeader + HealthBar + FitnessGauge** — core status at a glance
2. **AgentGrid + TaskFlow** — operational visibility
3. **DecisionPanel + EscalationPanel** — decision tracking
4. **ActivityFeed** — detailed trace
5. **ClosureGate + SkillCoverage** — completion tracking

Route: `/dashboard/swarm` in the existing dashboard package.
