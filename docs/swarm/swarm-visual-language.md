# Swarm Visual Language

The canonical visual system for all swarm output — CLI, chat, markdown artifacts, and dashboard surfaces.

---

## Design Foundation

Built on the existing Avatar design system:
- **Base**: #0A0E17 (near-black)
- **Glass**: rgba(255,255,255,0.05) with 16px blur
- **Typography**: Inter (body), Manrope (display)
- **Primary accent**: #6366F1 (indigo)
- **Secondary accent**: #06B6D4 (cyan)

---

## State Color System

### Agent & Team States

| State | Color | Hex | CLI Code | Badge Text |
| ----- | ----- | --- | -------- | ---------- |
| ACTIVE | Cyan | #06B6D4 | `\033[36m` | `[ACTIVE]` |
| IMPLEMENTING | Indigo | #6366F1 | `\033[34m` | `[IMPL]` |
| VALIDATING | Purple | #8B5CF6 | `\033[35m` | `[VALID]` |
| DEPLOYING | Amber | #F59E0B | `\033[33m` | `[DEPLOY]` |
| REVIEWING | Blue | #3B82F6 | `\033[94m` | `[REVIEW]` |
| WAITING | Gray | #64748B | `\033[90m` | `[WAIT]` |
| BLOCKED | Red | #EF4444 | `\033[31m` | `[BLOCKED]` |
| ESCALATING | Orange | #F97316 | `\033[91m` | `[ESCALATE]` |
| COMPLETED | Green | #22C55E | `\033[32m` | `[DONE]` |
| STUCK | Red flash | #DC2626 | `\033[1;31m` | `[STUCK]` |

### Task States

| State | Color | Symbol | CLI Format |
| ----- | ----- | ------ | ---------- |
| TODO | Gray | `○` | `○ TODO` |
| IN_PROGRESS | Cyan | `◉` | `◉ IN PROGRESS` |
| BLOCKED | Red | `⊘` | `⊘ BLOCKED` |
| DECISION_NEEDED | Orange | `◆` | `◆ DECISION NEEDED` |
| IMPLEMENTING | Indigo | `▸` | `▸ IMPLEMENTING` |
| VALIDATING | Purple | `◇` | `◇ VALIDATING` |
| DEPLOYING | Amber | `▲` | `▲ DEPLOYING` |
| WARNING | Yellow | `⚠` | `⚠ WARNING` |
| ERROR | Red | `✖` | `✖ ERROR` |
| DONE | Green | `✔` | `✔ DONE` |
| PARTIAL | Yellow-green | `◐` | `◐ PARTIAL` |
| DEFERRED | Gray | `▷` | `▷ DEFERRED` |
| RETRYING | Orange | `↻` | `↻ RETRYING` |

### Severity

| Level | Color | Hex | Symbol | CLI |
| ----- | ----- | --- | ------ | --- |
| CRITICAL | Red | #EF4444 | `●` | `\033[1;31m● CRITICAL\033[0m` |
| HIGH | Orange | #F97316 | `●` | `\033[91m● HIGH\033[0m` |
| MEDIUM | Yellow | #EAB308 | `●` | `\033[33m● MEDIUM\033[0m` |
| LOW | Gray | #94A3B8 | `●` | `\033[90m● LOW\033[0m` |

---

## Mode Indicators

### Swarm Mode Banner (CLI)

```
┌─────────────────────────────────────────────────────────────┐
│  ◈ SWARM MODE ACTIVE                                        │
│  Project: avatar  │  Iter: 0/3  │  Fitness: 82  │  ●●●●●●● │
│  ◉ Orchestration  ◉ Approvals  ◉ Tracing  ◉ Health Gates   │
└─────────────────────────────────────────────────────────────┘
```

### OpenClaw Activation Banner (CLI)

```
╔═══════════════════════════════════════════════════════════════╗
║  ⬡ OPENCLAW ROUTING ACTIVE                                   ║
║  Config: swarm-config-avatar.json                             ║
║  Agents: 14  │  Tasks: 47  │  Locks: 3  │  Escalations: 1   ║
║  ◉ Task Graph  ◉ File Locks  ◉ Cross-Session  ◉ Escalations ║
╚═══════════════════════════════════════════════════════════════╝
```

### Phase Header (CLI/Chat)

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  PHASE 3/12 ─ EXECUTION WAVE 1                    [ACTIVE]
  Teams: 6 active  │  Health: 7/7  │  Fitness: 72 → 78
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

## Decision Visualization Blocks

### Auto-Decision (taken by swarm)

```
┌ AUTO-DECISION ────────────────────────────────────────────┐
│  ▸ Re-routed REM-SCHEMA-003 from exec-auth to exec-schema │
│  Reason: Task requires SKL-BE-002 (Prisma architecture)   │
│  Confidence: HIGH  │  Reversible: YES                      │
└───────────────────────────────────────────────────────────┘
```

### Approval Needed

```
┌ ◆ APPROVAL NEEDED ───────────────────────────────────────┐
│  Deploy Wave 2 to production?                             │
│  Changes: 12 files  │  Risk: MEDIUM  │  Rollback: Tagged  │
│                                                           │
│  [APPROVE]  [DEFER]  [REVIEW CHANGES]                     │
└───────────────────────────────────────────────────────────┘
```

### Contradiction Detected

```
┌ ⚠ CONTRADICTION ─────────────────────────────────────────┐
│  Product claims 713 joints. Implementation has 52.         │
│  Source: CHK-UX-0022  │  Severity: HIGH                    │
│  Action: Fix claim or fix implementation                   │
└───────────────────────────────────────────────────────────┘
```

---

## Event Formatting

### Team Event (chat/log)

```
[06:42:31] [AUDIT-AUTH] ◉ Started  │  23 items  │  Skills: SKL-SAAS-001, SKL-OPS-004
[06:43:15] [AUDIT-AUTH] ⚠ Found: exposed session tokens in config.ts:42
[06:43:15] [AUDIT-AUTH] → SendMessage to [EXEC-DEPLOY]: HALT deployment
[06:44:02] [AUDIT-AUTH] ✔ Complete │  23 items  │  17 PASS  4 FAIL  2 PARTIAL
```

### Wave Summary (after health gate)

```
━━━ WAVE 1 COMPLETE ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Tasks:     8 done  │  2 deferred  │  0 failed
  Health:    7/7 ✔ (no regression)
  Fitness:   68 → 74 (+6)
  Graduated: CHK-AUTH-0001, CHK-AUTH-0015, CHK-SEC-0042
  Checkpoint: swarm/avatar/wave-1 @ abc1234
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

### Error/Failure Block

```
┌ ✖ HEALTH REGRESSION ─────────────────────────────────────┐
│  TypeScript compilation FAILED after wave 2                │
│  Error: packages/server/src/middleware/auth.ts:42           │
│         Type 'string' is not assignable to type 'Token'    │
│                                                            │
│  Agent: exec-auth  │  Wave: 2  │  Self-heal attempt: 1/2  │
│  Blast radius: packages/server, packages/sdk               │
│  Action: Self-healing → fix type mismatch                  │
└───────────────────────────────────────────────────────────┘
```

---

## Progress Visualization

### Fitness Bar

```
  Fitness: ████████████████░░░░ 78/100  [GOOD — close if no CRITICALs]
```

### Health Checks

```
  Health: [✔ types] [✔ tests] [✔ smoke] [✔ build] [✔ bounds] [✔ secrets] [✔ schema]  7/7
```

### Closure Gate

```
  Closure Gate:
    [✔] No CRITICALs          [✔] Health ≥ baseline
    [✔] Product truth          [○] Fitness ≥ 75
    [✔] Tenant isolation       [✔] TODOs resolved
    [✔] Billing correct        [✔] Dead letters clear
    [○] Deploy verified        [✔] Docs synced
```

---

## Markdown Artifact Formatting

### Status Legend (top of every swarm doc)

```markdown
> **Swarm Status** │ Iter 0/3 │ Phase: execution-wave-2 │ Fitness: 74 │ Health: 7/7
> **Mode**: ◈ Swarm Active │ ⬡ OpenClaw Routing │ ◉ Approval Gates │ ◉ Tracing
```

### Finding Block (in findings ledger)

```markdown
### FND-012 │ ● CRITICAL │ Tenant Data Leak
**CHK**: CHK-TENANT-0018 │ **Team**: audit-schema │ **Blast**: packages/server, packages/sdk

Session tokens stored without orgId scoping. Any authenticated user can read
other tenants' avatar exports via `/api/exports?projectId=*`.

**Evidence**: `packages/server/src/routes/exports.ts:45-62` — no RLS filter applied
**Skill Required**: SKL-SAAS-004 (Tenant isolation verification)
**Remediation**: REM-SCHEMA-003
```

### Decision Block (in change-log)

```markdown
### ◆ DECISION: Schema Migration Strategy
**Type**: Architecture │ **Decided by**: master-operator │ **Status**: AUTO-APPROVED

**Options considered**:
1. In-place ALTER TABLE (fast, risky)
2. New table + backfill (safe, slow)

**Chosen**: Option 2 — new table + backfill
**Reason**: Production data at risk. Rollback impossible with ALTER.
**Speculative execution**: Both approaches tested. Option 2 had better health score.
```
