# Swarm State Taxonomy

Every entity in the swarm system has a defined state. This document is the canonical reference for all states, their transitions, and their visual treatments.

---

## Entity: Agent

```
SPAWNING → ACTIVE → COMPLETED
                ↓
           BLOCKED → RESCUED
                ↓
           STUCK → TERMINATED → RE-SPAWNED
                ↓
           ESCALATING → RESOLVED
```

| State | Visual | Meaning |
| ----- | ------ | ------- |
| SPAWNING | `◌` Dim cyan | Agent is being created |
| ACTIVE | `◉` Bright cyan | Agent is working on assigned tasks |
| IMPLEMENTING | `▸` Indigo | Agent is writing code |
| VALIDATING | `◇` Purple | Agent is running checks |
| REVIEWING | `◈` Blue | Agent is reviewing others' work |
| DEPLOYING | `▲` Amber | Agent is deploying changes |
| BLOCKED | `⊘` Red | Agent cannot proceed — dependency or lock |
| STUCK | `⊗` Bright red | Agent hasn't responded — heartbeat missed |
| ESCALATING | `◆` Orange | Agent needs human or specialist help |
| COMPLETED | `✔` Green | Agent finished all assigned work |
| TERMINATED | `✖` Dim red | Agent was killed (stuck/failed) |
| RE-SPAWNED | `↻` Cyan | Replacement agent spawned |

---

## Entity: Task (REM/CHK/PDL)

```
PENDING → IN_PROGRESS → COMPLETED → GRADUATED
              ↓              ↓
         BLOCKED         PARTIAL → DEFERRED
              ↓
         DECISION_NEEDED → APPROVED → IN_PROGRESS
              ↓
         FAILED → RETRYING → IN_PROGRESS
              ↓
         DEAD_LETTER → RESCUE → IN_PROGRESS
```

| State | Visual | Meaning |
| ----- | ------ | ------- |
| PENDING | `○` Gray | Not started, waiting for dependencies |
| IN_PROGRESS | `◉` Cyan | Being worked on by an agent |
| BLOCKED | `⊘` Red | Cannot proceed — dependency, lock, or skill gap |
| DECISION_NEEDED | `◆` Orange | Requires human or master decision |
| IMPLEMENTING | `▸` Indigo | Code is being written |
| VALIDATING | `◇` Purple | Being tested/checked |
| DEPLOYING | `▲` Amber | Being deployed |
| RETRYING | `↻` Orange | Previous attempt failed, trying again |
| WARNING | `⚠` Yellow | Completed with caveats |
| ERROR | `✖` Red | Failed — needs attention |
| COMPLETED | `✔` Green | Done and verified |
| PARTIAL | `◐` Yellow-green | Partially done, rest deferred |
| DEFERRED | `▷` Gray | Moved to backlog intentionally |
| GRADUATED | `◈` Bright green | Protected — immune to regression |
| DEAD_LETTER | `☠` Dim red | Failed repeatedly, in rescue queue |

---

## Entity: Wave

```
PLANNED → EXECUTING → HEALTH_GATE → PASSED → CHECKPOINTED
                          ↓
                     FAILED → SELF_HEALING → PASSED
                                   ↓
                              ROLLBACK → REPLANNED
```

| State | Visual | Meaning |
| ----- | ------ | ------- |
| PLANNED | `░` Gray | Wave defined but not started |
| EXECUTING | `▓` Cyan | Agents working in this wave |
| HEALTH_GATE | `█` Amber | Running health checks |
| PASSED | `█` Green | Health gate passed |
| FAILED | `█` Red | Health regression detected |
| SELF_HEALING | `█` Orange | Auto-fix attempting |
| ROLLBACK | `█` Bright red | Reverting to checkpoint |
| CHECKPOINTED | `█` Bright green | Git tag created, safe |

---

## Entity: Escalation

| State | Visual | Meaning |
| ----- | ------ | ------- |
| PENDING | `◆` Bright orange | Waiting for human decision |
| APPROVED | `✔` Green | Human approved |
| REJECTED | `✖` Red | Human rejected |
| DEFERRED | `▷` Gray | Decision postponed |
| AUTO_RESOLVED | `▸` Cyan | Master resolved without human |

---

## Entity: Swarm Mode

| Mode | Visual | When Active |
| ---- | ------ | ----------- |
| SWARM_ACTIVE | `◈` Indigo pulse | Master operator running |
| OPENCLAW_ROUTING | `⬡` Cyan | Config-driven task routing |
| APPROVAL_GATES | `◆` Orange | Escalations enabled |
| TRACE_CAPTURE | `◉` Purple | Replay log recording |
| HEALTH_GATES | `●` Green/Red | Regression firewall active |
| MISSION_CONTROL | `◈` All indicators | Full visualization active |

---

## Entity: Skill Coverage

| State | Visual | Meaning |
| ----- | ------ | ------- |
| COVERED | `●` Green | Skill assigned and sufficient |
| GAP | `○` Red | Skill needed but not assigned |
| ACQUIRING | `◐` Amber | Agent is learning the skill |
| SHARED | `⇄` Cyan | Skill shared between teams |
| ESCALATED | `◆` Orange | Skill gap blocking work |

---

## Entity: File Lock

| State | Visual | Meaning |
| ----- | ------ | ------- |
| LOCKED | `🔒` Red | File locked by a worktree agent |
| RELEASED | `🔓` Green | Lock released after merge |
| CONTESTED | `⚡` Orange | Multiple agents want the same file |

---

## Entity: Health Check

| State | Visual | Meaning |
| ----- | ------ | ------- |
| PASS | `✔` Green | Check passed |
| FAIL | `✖` Red | Check failed |
| SKIP | `─` Gray | Check not applicable |
| HEALING | `↻` Orange | Self-healing in progress |
