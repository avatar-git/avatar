# Swarm Config Schema — Persistent State (OpenClaw-Integrated)

This document defines the JSON config that serves as the **single source of truth** for swarm state. It merges OpenClaw's persistent task/agent tracking with the swarm's 27 primitives.

The config file is written to: `docs/swarm/swarm-config-[slug].json`

The master operator reads it at startup and writes it continuously during execution.

---

## Full Schema

```json
{
  "projectSlug": "avatar",
  "createdAt": "2026-03-30T00:00:00Z",
  "lastUpdated": "2026-03-30T04:30:00Z",

  "loop": {
    "iteration": 0,
    "maxIterations": 3,
    "auditMode": "FULL",
    "status": "executing",
    "phase": "execution-wave-2",
    "closureGate": {
      "noCriticals": false,
      "noProductTruthViolations": true,
      "noTenantFailures": true,
      "noBillingContradictions": true,
      "deploymentVerified": false,
      "docsSynced": true,
      "healthAboveBaseline": true,
      "fitnessAbove75": false,
      "allTodosResolved": false,
      "deadLetterQueueClear": true
    }
  },

  "fitness": {
    "current": 68,
    "baseline": 45,
    "history": [
      { "iteration": 0, "phase": "pre-audit", "score": 45 },
      { "iteration": 0, "phase": "post-audit", "score": 52 },
      { "iteration": 0, "phase": "wave-1-complete", "score": 68 }
    ],
    "components": {
      "healthScore": 85,
      "resolutionRate": 62,
      "testCoverageDelta": 40,
      "truthAlignment": 70,
      "deploymentReadiness": 30,
      "entropyScore": 80
    }
  },

  "health": {
    "baseline": { "typecheck": true, "tests": true, "smoke": true, "build": true, "boundaries": true, "secrets": true, "schemas": true, "score": 7 },
    "current": { "typecheck": true, "tests": true, "smoke": true, "build": true, "boundaries": true, "secrets": true, "schemas": true, "score": 7 },
    "lastChecked": "2026-03-30T04:25:00Z"
  },

  "agents": [
    {
      "id": "audit-auth",
      "name": "team-auth",
      "type": "audit",
      "domain": "AUTH",
      "model": "opus",
      "status": "completed",
      "skills": ["SKL-FE-003", "SKL-BE-001", "SKL-SAAS-001", "SKL-SAAS-003", "SKL-OPS-004"],
      "currentTask": null,
      "tasksCompleted": ["CHK-AUTH-0001-audit", "CHK-AUTH-0042-audit"],
      "findings": 23,
      "stoppedUnexpectedly": false
    },
    {
      "id": "exec-schema",
      "name": "exec-schema-team",
      "type": "execution",
      "domain": "SCHEMA",
      "model": "opus",
      "status": "in-progress",
      "skills": ["SKL-FE-003", "SKL-BE-002", "SKL-SAAS-004"],
      "currentTask": "REM-SCHEMA-003",
      "tasksCompleted": ["REM-SCHEMA-001", "REM-SCHEMA-002"],
      "worktreeBranch": "swarm/avatar/exec-schema",
      "stoppedUnexpectedly": false
    }
  ],

  "tasks": [
    {
      "id": "REM-AUTH-001",
      "title": "Fix session token exposure in config",
      "type": "remediation",
      "sourceChecklist": ["CHK-AUTH-0001", "CHK-SEC-0042"],
      "severity": "CRITICAL",
      "wave": 0,
      "status": "completed",
      "assignedTo": "exec-auth",
      "dependencies": [],
      "requiredSkills": ["SKL-SAAS-001", "SKL-OPS-005"],
      "healthGateResult": "PASS",
      "startedAt": "2026-03-30T03:00:00Z",
      "completedAt": "2026-03-30T03:45:00Z"
    },
    {
      "id": "REM-SCHEMA-003",
      "title": "Add tenant isolation RLS to avatar_exports",
      "type": "remediation",
      "sourceChecklist": ["CHK-TENANT-0018"],
      "severity": "CRITICAL",
      "wave": 1,
      "status": "in-progress",
      "assignedTo": "exec-schema",
      "dependencies": ["REM-SCHEMA-001", "REM-SCHEMA-002"],
      "requiredSkills": ["SKL-BE-002", "SKL-SAAS-004"],
      "healthGateResult": null,
      "startedAt": "2026-03-30T04:10:00Z",
      "completedAt": null
    },
    {
      "id": "REM-UX-005",
      "title": "Fix false claim on landing page",
      "type": "remediation",
      "sourceChecklist": ["CHK-UX-0022"],
      "severity": "HIGH",
      "wave": 2,
      "status": "pending",
      "assignedTo": null,
      "dependencies": ["REM-AUTH-001"],
      "requiredSkills": ["SKL-UX-001", "SKL-BIZ-001"],
      "healthGateResult": null,
      "startedAt": null,
      "completedAt": null
    }
  ],

  "lockedFiles": [
    {
      "filePath": "packages/server/src/middleware/auth.ts",
      "lockedBy": "exec-auth",
      "worktreeBranch": "swarm/avatar/exec-auth",
      "lockedAt": "2026-03-30T03:00:00Z",
      "released": true
    },
    {
      "filePath": "prisma/schema.prisma",
      "lockedBy": "exec-schema",
      "worktreeBranch": "swarm/avatar/exec-schema",
      "lockedAt": "2026-03-30T04:10:00Z",
      "released": false
    }
  ],

  "escalations": [
    {
      "id": "ESC-001",
      "taskId": "REM-DEPLOY-007",
      "agentId": "exec-deploy",
      "type": "NEEDS_HUMAN_DECISION",
      "description": "Deployment requires Vercel team token not in env vars",
      "status": "pending",
      "createdAt": "2026-03-30T04:20:00Z"
    }
  ],

  "deadLetterQueue": [],

  "graduatedItems": [
    {
      "checklistId": "CHK-AUTH-0001",
      "graduatedAt": "2026-03-30T03:50:00Z",
      "protectedFiles": ["packages/server/src/middleware/auth.ts"],
      "healthGateAtGraduation": 7
    }
  ],

  "skillCoverage": {
    "assigned": 42,
    "total": 61,
    "gaps": ["SKL-NAT-001", "SKL-NAT-002"],
    "escalations": [
      { "skill": "SKL-3D-012", "agent": "audit-render", "resolution": "spawned-sub-specialist" }
    ]
  },

  "checkpoints": [
    { "wave": 0, "tag": "swarm/avatar/wave-0", "commitSha": "abc1234", "healthScore": 7 },
    { "wave": 1, "tag": "swarm/avatar/wave-1", "commitSha": "def5678", "healthScore": 7 }
  ],

  "driftLog": [
    { "dimension": "schema_model", "type": "expected", "description": "Added RLS policies per REM-SCHEMA-001" }
  ]
}
```

---

## How the Master Operator Uses This Config

### At startup

```text
1. Look for docs/swarm/swarm-config-[slug].json
2. IF EXISTS: read it, resume from current state
   - Check loop.status, loop.iteration, loop.phase
   - Check which agents are active/stuck/completed
   - Check which tasks are pending/in-progress/completed
   - Check health and fitness
   - Resume from where the previous session left off
3. IF NOT EXISTS: create it with empty state, start from iteration 0
```

### During execution

```text
After every significant action, update the config:
- Agent spawned → add to agents[]
- Agent completed → update status, tasksCompleted
- Task started → update status, assignedTo, startedAt
- Task completed → update status, completedAt, healthGateResult
- File locked → add to lockedFiles[]
- File released → set released: true
- Health check → update health.current
- Fitness calculated → update fitness.current, fitness.history
- Checkpoint created → add to checkpoints[]
- Escalation needed → add to escalations[]
- Item graduated → add to graduatedItems[]
- Drift detected → add to driftLog[]
- Skill gap found → update skillCoverage
```

### At session end

```text
Write final config state. Next session reads it and continues.
This is the cross-session continuity that OpenClaw provides.
```

---

## Relationship to Existing Artifacts

The config does NOT replace markdown artifacts. It supplements them:

| Config (JSON) | Markdown Artifacts |
| ------------- | ------------------ |
| Machine-readable state | Human-readable analysis |
| Task status tracking | Detailed findings with evidence |
| Agent registry | Swarm charter with missions and skills |
| Health scores | Full health sentinel reports |
| Fitness numbers | Fitness calculation breakdown |

The config is the **control plane**. The markdown files are the **content plane**.
