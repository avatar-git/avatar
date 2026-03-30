# Swarm Decision UX Specification

How decisions appear across all swarm output surfaces.

---

## Decision Types

| Type | Visual | Who Decides | Reversible |
| ---- | ------ | ----------- | ---------- |
| AUTO_DECISION | `▸` Cyan border | Master operator or agent | Usually yes |
| APPROVAL_NEEDED | `◆` Orange border | Human operator | N/A until decided |
| ARCHITECTURE_DECISION | `◈` Indigo border | Master + human | Expensive to reverse |
| PRODUCT_TRUTH | `●` Red border | Human operator | Must fix if wrong |
| DEPLOY_GO_NOGO | `▲` Amber border | Human operator | Can rollback |
| SKILL_ROUTING | `⇄` Cyan border | Master operator | Yes |
| CONTRADICTION_RESOLUTION | `⚠` Orange border | Master + human | Depends on fix |
| REVERSED_DECISION | `↩` Red border | System (after failure) | Was already reversed |
| DEFERRED_DECISION | `▷` Gray border | Human | Revisit later |

---

## Decision Block Format

### In CLI / Chat Output

```
┌ {TYPE} ─────────────────────────────────────────────┐
│  {Description}                                       │
│                                                      │
│  Context: {why this decision exists}                 │
│  Options: {what was considered}                      │
│  Chosen:  {what was decided}                         │
│  Reason:  {why}                                      │
│  Impact:  {what changes}                             │
│  Risk:    {severity}  │  Reversible: {yes/no}        │
│                                                      │
│  {action buttons if approval needed}                 │
└──────────────────────────────────────────────────────┘
```

### In Markdown Artifacts

```markdown
### {SYMBOL} {TYPE}: {Title}
**Status**: {AUTO-APPROVED | PENDING | APPROVED | REJECTED | DEFERRED | REVERSED}
**Decided by**: {agent-name | human | master-operator}
**Timestamp**: {ISO}

**Context**: {why}
**Options considered**:
1. {option A} — {tradeoff}
2. {option B} — {tradeoff}

**Chosen**: {option N}
**Reason**: {why this option}
**Impact**: {what changes as a result}
**Risk**: {severity} │ **Reversible**: {yes/no}
```

---

## Decision Trail

Every significant decision is recorded in the change-log with full context. The trail enables:
- Understanding WHY the system is in its current state
- Reviewing auto-decisions after the fact
- Auditing the decision history for correctness
- Reversing decisions that turned out wrong

### Decision Trail Entry

```markdown
### DEC-{sequence} │ {TYPE} │ {Title}
- **Status**: {status}
- **Context**: {why this came up}
- **Options**: {what was considered}
- **Chosen**: {decision}
- **Reason**: {rationale}
- **Task**: {REM-xxx or CHK-xxx if applicable}
- **Health impact**: {did health change?}
- **Fitness impact**: {did fitness change?}
```

---

## Approval Flow Visualization

### Step 1 — Escalation created

```
◆ APPROVAL NEEDED ─── Deploy Wave 2 to production
  Risk: MEDIUM  │  Changes: 12 files  │  Rollback: wave-1 tag
  Waiting for operator...
```

### Step 2 — Operator reviews

The CLI shows:
```
  ◆ 1 pending escalation — run ./scripts/swarm-status.sh for details
```

### Step 3 — Operator decides

```
◆ APPROVED ─── Deploy Wave 2 to production
  Approved by: operator  │  Proceeding with deployment
```

### Step 4 — If reversed after failure

```
↩ REVERSED ─── Deploy Wave 2 to production
  Reason: Health regression after deploy  │  Rolled back to wave-1
  Original decision: APPROVED  │  Now: REVERSED
```

---

## Contradiction Resolution

When the swarm detects contradictions between implementation and product truth:

```
┌ ⚠ CONTRADICTION ─────────────────────────────────────────┐
│  Product landing page claims: "713 joints"                 │
│  Implementation reality: 52 joints                         │
│                                                            │
│  Source: CHK-UX-0022 → FND-012                             │
│  Options:                                                  │
│    1. Fix the claim (remove "713 joints")                  │
│    2. Fix the implementation (add more joints)             │
│    3. Reframe the claim (use different metric)             │
│                                                            │
│  ▸ AUTO-DECISION: Option 1 — fix the claim                │
│  Reason: Adding joints requires mesh pipeline changes      │
│          beyond current scope. Truth > momentum.           │
└───────────────────────────────────────────────────────────┘
```

---

## Risk Escalation Visualization

### Severity-driven treatment

| Severity | Border | Background | Urgency |
| -------- | ------ | ---------- | ------- |
| CRITICAL | Red double line | Red tint | Immediate — blocks everything |
| HIGH | Orange single line | Orange tint | Soon — blocks current wave |
| MEDIUM | Yellow single line | No tint | This iteration |
| LOW | Gray dashed line | No tint | Next wave or backlog |

### CRITICAL escalation in CLI

```
╔══ ● CRITICAL ESCALATION ═════════════════════════════════════╗
║                                                              ║
║  Tenant isolation failure in avatar_exports table            ║
║  Any authenticated user can read other tenants' data         ║
║                                                              ║
║  Source: CHK-TENANT-0018 → FND-014                           ║
║  Agent: audit-schema  │  Blast: packages/server, packages/sdk║
║                                                              ║
║  ALL EXECUTION HALTED until resolved.                        ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
```
