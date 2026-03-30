# Swarm Skill Assignment Rules

This document defines HOW skills from `skill-taxonomy.md` are assigned to teams. It is referenced by all swarm prompts during team generation.

---

## Rule 1 — CORE Skills: Always Attached

Every agent in the swarm — regardless of domain — receives these skills automatically. They are the baseline for any serious engineering work.

| ID | Skill |
| -- | ----- |
| SKL-FE-003 | TypeScript systems design |
| SKL-FE-002 | Next.js App Router production patterns |
| SKL-FE-001 | React 19 interaction architecture |
| SKL-UX-001 | UI/UX systems |
| SKL-UX-004 | Tailwind design systems engineering |
| SKL-BE-001 | API contract and route design |
| SKL-BE-002 | Prisma schema architecture |
| SKL-BIZ-007 | Observability and product telemetry |
| SKL-BIZ-002 | Prompt engineering |
| SKL-BIZ-001 | Enterprise product truth and packaging governance |

**Assignment rule**: The master operator (or self-orchestrating lead) includes these skill IDs in every agent's spawn prompt. No opt-out.

---

## Rule 2 — CORE-3D Skills: Attached to 3D-Facing Teams

Any team whose scope touches avatar, rendering, editor, runtime, ML inference, or export receives these automatically IN ADDITION to CORE.

| ID | Skill |
| -- | ----- |
| SKL-3D-001 | Three.js |
| SKL-3D-002 | React Three Fiber architecture |
| SKL-3D-003 | Drei utilities mastery |
| SKL-3D-004 | GLTF/GLB pipeline engineering |
| SKL-3D-005 | Digital human lookdev |
| SKL-3D-006 | Blendshape pipeline engineering |
| SKL-3D-007 | Motion cleanup and animation polish |
| SKL-ML-001 | ONNX Runtime Web optimization |
| SKL-ML-002 | MediaPipe face geometry integration |

**How to determine "3D-facing"**: A team is 3D-facing if its scope includes ANY of:
- `packages/render/`
- `packages/flame/`
- `packages/avatar/`
- `packages/editor-web/`
- `packages/ml-browser/`
- `packages/ml-core/`
- `packages/embed/`
- Any file path containing: `shader`, `mesh`, `morph`, `blend`, `onnx`, `gltf`, `glb`, `three`, `r3f`, `scene`, `material`, `texture`, `animation`

---

## Rule 3 — SPECIALIST Skills: Attached By Team Type

When the master generates teams, it matches team scope to specialist skills:

### Security / Auth Teams

| ID | Skill |
| -- | ----- |
| SKL-SAAS-001 | Supabase Auth and tenancy patterns |
| SKL-SAAS-003 | RBAC and permission scoping |
| SKL-SAAS-004 | Tenant isolation verification |
| SKL-OPS-004 | Security / abuse / webhook hardening |
| SKL-OPS-005 | Secret management and rotation |

### Billing / SaaS Teams

| ID | Skill |
| -- | ----- |
| SKL-SAAS-002 | Stripe billing and entitlement logic |
| SKL-SAAS-001 | Supabase Auth and tenancy patterns |
| SKL-SAAS-003 | RBAC and permission scoping |

### Rendering / Shader Teams

| ID | Skill |
| -- | ----- |
| SKL-3D-010 | PBR character material authoring |
| SKL-3D-011 | WebGPU shader systems |
| SKL-3D-012 | WGSL shader authoring |
| SKL-3D-014 | KTX2/Basis texture compression |

### Animation / Rigging Teams

| ID | Skill |
| -- | ----- |
| SKL-3D-008 | Facial rigging systems |
| SKL-3D-009 | Retargeting systems design |
| SKL-3D-015 | Avatar animation (Mixamo) |
| SKL-3D-016 | Blender pipeline |

### ML / Vision Teams

| ID | Skill |
| -- | ----- |
| SKL-ML-003 | DECA/FLAME model architecture |
| SKL-ML-004 | Tensor transfer and GPU residency |
| SKL-FE-005 | Web Worker orchestration |

### Export / Delivery Teams

| ID | Skill |
| -- | ----- |
| SKL-3D-004 | GLTF/GLB pipeline engineering |
| SKL-3D-013 | Draco and mesh compression |
| SKL-NAT-004 | VRM export standards |
| SKL-NAT-005 | USDZ / Apple AR delivery |
| SKL-OPS-001 | R2 asset delivery and CDN strategy |

### Deployment / Ops Teams

| ID | Skill |
| -- | ----- |
| SKL-OPS-001 | R2 asset delivery and CDN strategy |
| SKL-OPS-002 | CI/CD and release engineering |
| SKL-OPS-003 | SaaS release engineering |
| SKL-FE-006 | Feature flagging and rollout control |

### Product / Business Teams

| ID | Skill |
| -- | ----- |
| SKL-BIZ-003 | Competitive teardown analysis |
| SKL-BIZ-004 | Product marketing page architecture |
| SKL-BIZ-005 | Creator onboarding psychology |
| SKL-BIZ-006 | A/B experimentation and funnel instrumentation |

### UX / Design Teams

| ID | Skill |
| -- | ----- |
| SKL-UX-002 | CTA design |
| SKL-UX-003 | Framer Motion |
| SKL-UX-005 | Accessibility for creative tools |
| SKL-UX-007 | Webcam / camera capture UX engineering |
| SKL-FE-004 | Shadcn/UI component integration |

### Native / SDK Teams

| ID | Skill |
| -- | ----- |
| SKL-NAT-001 | iOS WKWebView bridge design |
| SKL-NAT-002 | Android WebView bridge design |
| SKL-NAT-003 | Unity SDK packaging |
| SKL-NAT-006 | MetaHuman pipeline literacy |

### Docs / Support Teams

| ID | Skill |
| -- | ----- |
| SKL-DOC-001 | Support docs and troubleshooting IA |
| SKL-DOC-002 | API reference documentation |

### API / SDK Contract Teams

| ID | Skill |
| -- | ----- |
| SKL-BE-003 | OpenAPI / SDK contract generation |
| SKL-BE-004 | Job orchestration and queue design |

---

## Rule 4 — LEARNABLE Skills: Discovered During Run

These skills are NOT pre-assigned. Agents discover the need during execution and acquire them dynamically.

| ID | Skill | Discovery Trigger |
| -- | ----- | ----------------- |
| SKL-UX-006 | Localization / RTL UI | Agent encounters i18n stubs, locale files, or RTL CSS |
| SKL-ML-005 | Model quantization and optimization | Agent encounters model size/speed issues |
| SKL-3D-017 | Mistral for avatar mesh enhancement | Agent encounters mesh quality issues beyond standard tools |
| SKL-BE-005 | Prompt systems for internal AI agents | Agent encounters internal LLM workflows |
| SKL-DOC-003 | Developer onboarding documentation | Agent encounters missing getting-started content |

**Discovery protocol**: When an agent encounters a task requiring a LEARNABLE skill:
1. Post skill gap to blackboard: `"SKILL-GAP: [agent] needs [SKL-xxx] for [task]"`
2. If the skill exists in taxonomy, acquire it (read docs, study code, research)
3. If the skill doesn't exist, propose adding it to the taxonomy
4. Record the acquisition in `skill-activation-report-[slug].md`

---

## Rule 5 — Skill Assignment in Agent Spawn Prompts

When the master (or lead) spawns an agent, the prompt MUST include:

```text
## Your Skills
CORE: SKL-FE-003, SKL-FE-002, SKL-FE-001, SKL-UX-001, SKL-UX-004, SKL-BE-001,
      SKL-BE-002, SKL-BIZ-007, SKL-BIZ-002, SKL-BIZ-001
[IF 3D-FACING] CORE-3D: SKL-3D-001 through SKL-3D-007, SKL-ML-001, SKL-ML-002
SPECIALIST: [list from team-type matching above]

You MUST use these skills actively. Read the skill taxonomy at
docs/swarm/skill-taxonomy.md for full descriptions. If you encounter a task
requiring a skill you don't have, post a SKILL-GAP signal to the blackboard
and either acquire it or spawn a sub-specialist.
```

---

## Rule 6 — Skill Sufficiency Verification

Before a team begins work, the master verifies:

```text
For each REM item assigned to this team:
  required_skills = REM.required_skills
  team_skills = team.core + team.core_3d + team.specialist

  IF required_skills NOT SUBSET OF team_skills:
    missing = required_skills - team_skills
    → Add missing skills to team (if in taxonomy)
    → Or spawn sub-specialist (if specialist knowledge needed)
    → Or flag as skill gap (if not in taxonomy)
```

---

## Rule 7 — Cross-Team Skill Sharing

When a team has a skill that another team needs:
1. The needing team posts `SKILL-REQUEST: [SKL-xxx]` to blackboard
2. The having team posts `SKILL-OFFER: [SKL-xxx] available from [team]`
3. The master routes the task to the skilled team OR pairs them via SendMessage
4. Skill sharing events are logged in `skill-activation-report-[slug].md`
