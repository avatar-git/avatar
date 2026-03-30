# Swarm Prompt Pack — Toolkit Guide

**One command. Real agents. Production outcomes.**

---

## How to Use

Paste `master_swarm.md` into Claude Code and say:

> Use the swarm master operator for this repo. Project name: Avatar. Full coverage.

That's it. The master spawns real concurrent agents, coordinates them, enforces code health, and drives to production.

---

## Files

| File | What It Does |
| ---- | ------------ |
| `master_swarm.md` | **Start here.** Orchestrates everything. Spawns agents, manages loop, enforces health. |
| `audit_swarm.md` | Audit engine. Spawned per-domain by master. Generates checklist, findings, remediation. |
| `execution_swarm.md` | Implementation engine. Spawned with worktree isolation. Implements fixes with health gates. |
| `product_swarm.md` | Idea-to-ship. Business case + product spec + implementation + deployment. |
| `swarm-toolkit-guide.md` | This file. Human reference. |

---

## The 28 Primitives

| # | Primitive | What It Actually Does |
| - | --------- | --------------------- |
| 1 | **Real Agent Spawning** | Teams are real Agent() sub-processes, not roleplay. 12-20 concurrent agents. |
| 2 | **Worktree Isolation** | Each execution agent gets its own git branch. No file conflicts between agents. |
| 3 | **Agent-to-Agent Messaging** | SendMessage() for urgent alerts between running agents. Live coordination. |
| 4 | **Hierarchical Spawning** | Agents spawn sub-specialist agents when they hit something beyond their scope. |
| 5 | **Adaptive Resource Allocation** | More agents for domains with more findings. Don't waste agents on clean areas. |
| 6 | **Memory Persistence** | Save learnings to Claude Code memory. Next conversation starts smarter. |
| 7 | **Meta-Optimization** | After each cycle, evaluate the process itself and recommend improvements. |
| 8 | **Opus-Only Policy** | Every agent runs Opus. No downgrading. Maximum reasoning everywhere. |
| 9 | **MCP Tool Injection** | Agents use GitHub, TypeScript LSP, Stitch, shadcn-ui, tailwindcss, MongoDB/Neon MCPs. |
| 10 | **Speculative Execution** | For critical fixes: 2-3 competing agents try different approaches. Pick best result. |
| 11 | **Canary Agent** | Lightweight scout runs first. Identifies top risks. Guides team allocation. |
| 12 | **Shadow Validator** | Independent agent re-validates WITHOUT seeing swarm conclusions. Double-blind. |
| 13 | **Red Team Agent** | Adversarial agent tries to break everything the swarm built. |
| 14 | **Cross-Pollination Agent** | Reads all team outputs. Finds patterns individual teams miss. |
| 15 | **Dead Letter Queue** | Failed/stuck items route to a rescue agent with a different approach. |
| 16 | **Circuit Breaker** | 3 failures on same task → stop retrying → reroute to rescue agent. |
| 17 | **Consistency Reconciler** | After each wave, dedicated agent checks cross-file consistency. |
| 18 | **Rollback Checkpoints** | Git commit + tag at every wave boundary. Safe rollback to any point. |
| 19 | **PR-Driven Waves** | Each wave can create a branch + PR. Health checks as PR validation. |
| 20 | **Opus-Everywhere Optimization** | All Opus, but prompts are scoped tight to optimize token spend. |
| 21 | **Agent Heartbeat Monitor** | Detect silent/stuck background agents. Restart or replace. |
| 22 | **Design-Code Sync** | Stitch MCP verifies UI implementation matches design system. |
| 23 | **Type Contract Enforcement** | TypeScript LSP validates cross-package type contracts at compile time. |
| 24 | **Progressive Disclosure** | Canary guides depth. Skip zero-risk dimensions. Deep-dive where warranted. |
| 25 | **Swarm Replay Log** | Full interaction recording. Every spawn, message, artifact write logged. |
| 26 | **Dependency Impact Graph** | Maps which files affect which others. Agents know blast radius before editing. |
| 27 | **Graduation Protocol** | Items passing all checks become protected. Future changes cannot regress them. |
| 28 | **OpenClaw State Persistence** | JSON config (`swarm-config-[slug].json`) persists across sessions. File locks, task deps, escalations, agent health. CLI: `./scripts/swarm-status.sh` |

---

## Skill System (61 Skills, 4 Tiers, 10 Domains)

The swarm has a formal skill architecture. Skills are not vague labels — each has an ID, tier, domain, and description.

### Canonical docs

- `docs/swarm/skill-taxonomy.md` — all 61 skills organized by domain
- `docs/swarm/skill-assignment-rules.md` — how skills are assigned to teams
- `docs/swarm/skill-escalation-protocol.md` — what happens when a skill gap is found

### Skill tiers

| Tier | Count | Rule |
| ---- | ----- | ---- |
| **CORE** | 11 | Every agent, always. TypeScript, React 19, Next.js, UI/UX, Tailwind, API design, Prisma, observability, prompt engineering, product truth. |
| **CORE-3D** | 8 | Auto-attached to avatar/render/editor/ML teams. Three.js, R3F, GLTF/GLB, lookdev, blendshapes, motion polish, ONNX Web, MediaPipe. |
| **SPECIALIST** | 37 | Attached by team type. WebGPU for rendering teams. Stripe for billing teams. Supabase for auth teams. Etc. |
| **LEARNABLE** | 5 | Discovered during execution. i18n, model quantization, Mistral mesh, internal AI prompts, dev docs. |

### Highest-priority skills (Morphaze-style work)

These 10 are the most impactful and must always be covered:

1. **SKL-3D-005** — Digital human lookdev
2. **SKL-3D-006** — Blendshape pipeline engineering
3. **SKL-3D-009** — Retargeting systems design
4. **SKL-FE-005** — Web Worker orchestration
5. **SKL-ML-001** — ONNX Runtime Web optimization
6. **SKL-BE-002** — Prisma schema architecture
7. **SKL-SAAS-002** — Stripe billing and entitlement logic
8. **SKL-OPS-001** — R2 asset delivery and CDN strategy
9. **SKL-BIZ-007** — Observability and product telemetry
10. **SKL-BIZ-001** — Enterprise product truth governance

### How skills are used

- Master reads taxonomy → assigns skills to agents at spawn time
- Agent spawn prompts include specific SKL-xxx IDs
- Agents verify they have required skills before starting work
- If gap found: escalation protocol (acquire, request, or spawn sub-specialist)
- After work: agents post SKILL-REPORT to blackboard with sufficiency ratings
- Meta-optimization uses skill reports to improve future team allocation

---

## How It Flows

```text
USER pastes master_swarm.md
  |
  v
1. CANARY AGENT scouts the repo (quick risk scan)
2. IMPACT GRAPH AGENT maps file dependencies
3. Master reads canary report, allocates teams
  |
  v
4. 12-20 AUDIT AGENTS spawned in parallel (one per domain)
   Each agent: reads code, generates checklist, audits with evidence
   Agents communicate via blackboard + SendMessage
  |
  v
5. CROSS-POLLINATOR reads all team outputs, finds patterns
6. Master aggregates: unified findings + remediation plan
  |
  v
7. EXECUTION AGENTS spawned per wave (worktree-isolated)
   For critical items: SPECULATIVE EXECUTION (competing agents)
   After each wave: RECONCILER + HEALTH GATE + CHECKPOINT
  |
  v
8. SHADOW VALIDATOR (double-blind re-check)
9. RED TEAM (adversarial break attempt)
  |
  v
10. GRADUATION (protect passing items)
11. DEPLOY (if in scope, PR-driven)
12. MEMORY SAVE + META-OPTIMIZATION
```

---

## Loop Mechanics

**Hard cap: 3 iterations.** Each narrower than the last.

| Iter | Audit | Execution | Special Agents |
| ---- | ----- | --------- | -------------- |
| 0 | Full (1000 items, 12-20 agents) | All waves | Canary + Shadow + Red Team + Cross-Pollinator |
| 1 | Targeted (200-400, 6-10 agents) | Waves 0-2 | Shadow + Reconciler |
| 2 | Critical-only (50-100, 3-5 agents) | Wave 0 | Red Team only |

### Exits when

- No CRITICALs remain + health >= baseline + fitness >= 75
- OR stable state (nothing changed)
- OR diminishing returns (<10% improvement)
- OR iteration cap reached (force exit with deferred backlogs)

### Drift

- Expected changes (planned) → not drift
- Unexpected changes → drift → re-audit if cap allows

---

## Patterns

| Situation | Entry Point |
| --------- | ----------- |
| New project, unknown quality | `master_swarm.md` → audit → execute |
| Audit exists, ready to build | `master_swarm.md` → execute |
| Major changes happened | `master_swarm.md` → targeted re-audit → execute |
| Minor polish | `master_swarm.md` → execute (optimization) |
| New idea/feature | `product_swarm.md` → (may invoke audit/execute) |

---

## Code Health Sentinel

Runs between every wave. Non-negotiable.

```text
pnpm typecheck → pnpm test:run → pnpm test:smoke → pnpm build
+ boundary check + secret scan + schema validation
```

If health drops → HALT → self-heal (2 tries) → rollback if fails → NEVER proceed degraded.

---

## Artifacts Created

**Swarm intelligence**: loop-state, blackboard, replay-log, graduated-items, dead-letter-queue, impact-graph, canary-report, shadow-validation, red-team-report, cross-pollination, swarm-fitness, meta-optimization

**Audit family**: scope-definition, audit-method, swarm-charter, checklists, findings-ledger, remediation-plan

**Execution family**: implementation-readiness, implementation-plan, validation-plan, deployment-plan, simulation-report, change-log, deploy-report, verification-report, backlogs

**Product family**: idea-intake, market-intelligence, business-spec, product-spec, delivery-strategy, architecture-plan, final-delivery-report

All in `docs/swarm/[artifact]-[project-slug].md`.

---

## What Makes This Different

| Traditional | This System |
| ----------- | ----------- |
| One agent pretending to be 20 | 20 real concurrent agents |
| Sequential phases | Parallel execution with live messaging |
| Static team allocation | Adaptive based on findings density |
| File conflicts by luck | Worktree isolation + merge |
| Manual review | Shadow validator + Red Team (double-blind + adversarial) |
| Starts fresh every time | Memory persists across conversations |
| Fixed process | Self-evolving via meta-optimization |
| Hope it works | Health gates + regression firewall + rollback checkpoints |
| Everything audited equally | Progressive disclosure — deep where risky, skip where clean |
| One approach per fix | Speculative execution — competing agents, best wins |

**Start with `master_swarm.md`. It orchestrates everything.**
