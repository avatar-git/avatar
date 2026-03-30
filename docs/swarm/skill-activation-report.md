# Skill System Activation Report

This document records the structural upgrade from an implicit, under-specified skill model to a formal, taxonomy-driven, escalation-aware skill architecture integrated into every swarm prompt.

---

## Files Changed

### Prompt files updated (4)

| File | What Changed |
| ---- | ------------ |
| `PROMPTS/NEW/master_swarm.md` | Replaced generic skill enforcement section with full Skill System section: taxonomy references, skill-aware team generation rules, skill verification before execution, skill coverage tracking in fitness function, highest-priority skills list |
| `PROMPTS/NEW/audit_swarm.md` | Replaced skill enforcement with taxonomy-driven system: skill IDs in spawn prompts, MCP-to-skill mapping, skill-aware checklist generation (each item annotated with `skill_required: SKL-xxx`), SKILL-REPORT protocol |
| `PROMPTS/NEW/execution_swarm.md` | Replaced skill enforcement with taxonomy-driven system: reads audit skill recommendations from blackboard, verifies REM.required_skills before implementing, escalation protocol integration, SKILL-REPORT after implementation |
| `PROMPTS/NEW/product_swarm.md` | Replaced skill enforcement with taxonomy-driven system: team-type to specialist-skill mapping table, skill-aware spawn prompts, highest-priority skills for Morphaze-style work |

### Guide updated (1)

| File | What Changed |
| ---- | ------------ |
| `PROMPTS/NEW/swarm-toolkit-guide.md` | Added Skill System section with tier summary, highest-priority skills, and how skills flow through the swarm |

### New docs created (3)

| File | Purpose |
| ---- | ------- |
| `docs/swarm/skill-taxonomy.md` | Canonical registry of 61 skills across 10 domains with IDs, tiers, descriptions, MCP mappings |
| `docs/swarm/skill-assignment-rules.md` | 7 formal rules: CORE always, CORE-3D for 3D-facing, SPECIALIST by team type, LEARNABLE discovered at runtime, spawn prompt format, sufficiency verification, cross-team sharing |
| `docs/swarm/skill-escalation-protocol.md` | 3-level escalation: L1 (in taxonomy, acquire/request), L2 (not in taxonomy, propose), L3 (critical blocker, spawn specialist). Plus detection methods and anti-patterns |

---

## Skill Taxonomy Summary

### By domain (10 domains)

| Domain | Skill Count | Key Skills |
| ------ | ----------- | ---------- |
| Product & Business | 7 | Product truth governance, observability, competitive teardown, A/B testing |
| UX & Design | 7 | UI/UX systems, CTA design, Framer Motion, capture UX, accessibility |
| Frontend | 6 | React 19, Next.js, TypeScript systems, Web Workers, feature flags |
| 3D / Avatar / Runtime | 17 | Three.js, R3F, GLTF/GLB, lookdev, blendshapes, rigging, retargeting, PBR, WebGPU, WGSL, Draco, KTX2, Mixamo, Blender |
| ML / Vision | 5 | ONNX Web, MediaPipe, DECA/FLAME, tensor transfer, quantization |
| Backend / Platform | 5 | API design, Prisma, OpenAPI/SDK gen, job orchestration, AI agent prompts |
| SaaS / Billing / Auth | 4 | Supabase auth, Stripe billing, RBAC, tenant isolation |
| Deployment / Ops | 5 | R2/CDN, CI/CD, SaaS release engineering, security hardening, secrets |
| Docs / Support | 3 | Support docs IA, API reference, developer onboarding |
| Native / Engine | 6 | iOS bridge, Android bridge, Unity SDK, VRM, USDZ, MetaHuman |

### By tier

| Tier | Count | Assignment |
| ---- | ----- | ---------- |
| CORE | 11 | Every agent, automatically, no opt-out |
| CORE-3D | 8 | Any team touching avatar/render/editor/ML packages |
| SPECIALIST | 37 | Matched by team type per assignment rules |
| LEARNABLE | 5 | Discovered and acquired dynamically during execution |
| **Total** | **61** | |

---

## Core Default Skills (11 — every agent)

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

---

## Core 3D/Avatar Default Skills (8 — 3D-facing teams)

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

---

## Specialist Skills (37 — attached by team type)

Security/Auth: Supabase auth, RBAC, tenant isolation, abuse hardening, secrets
Billing/SaaS: Stripe billing, entitlement logic
Rendering: PBR materials, WebGPU, WGSL, KTX2
Animation: Facial rigging, retargeting, Mixamo, Blender
ML: DECA/FLAME, tensor transfer, Web Workers
Export: GLTF/GLB, Draco compression, VRM, USDZ
Deployment: R2/CDN, CI/CD, SaaS release, feature flags
Product: Competitive teardown, marketing pages, onboarding psychology, A/B
UX: CTA design, Framer Motion, accessibility, capture UX, shadcn
Native: iOS bridge, Android bridge, Unity SDK, MetaHuman
Docs: Support IA, API reference
API: OpenAPI/SDK gen, job orchestration

---

## Learnable Skills (5 — discovered during run)

| ID | Skill | Discovery Trigger |
| -- | ----- | ----------------- |
| SKL-UX-006 | Localization / RTL UI | i18n stubs, locale files, RTL CSS |
| SKL-ML-005 | Model quantization | Model size/speed issues |
| SKL-3D-017 | Mistral mesh enhancement | Mesh quality beyond standard tools |
| SKL-BE-005 | Internal AI agent prompts | Internal LLM workflows |
| SKL-DOC-003 | Developer onboarding docs | Missing getting-started content |

---

## Biggest Capability Upgrades

### Before this upgrade

- Skills were mentioned in prose ("add security skills") but never defined
- No skill IDs, no taxonomy, no tiers
- Team generation had no skill assignment logic
- No verification that teams had adequate skills before working
- No escalation when skills were missing
- Avatar/3D/runtime expertise was completely absent from team definitions
- Audit checklist items didn't specify what skill was needed to audit them
- Execution teams couldn't verify they had skills for each REM item

### After this upgrade

1. **61 skills** with formal IDs (SKL-xxx), organized across 10 domains
2. **4-tier model**: CORE (always), CORE-3D (auto for 3D teams), SPECIALIST (by team type), LEARNABLE (runtime discovery)
3. **Skill-aware team generation**: master reads assignment rules, assigns specific SKL-xxx IDs to each agent's spawn prompt
4. **Skill verification gate**: before execution waves, master checks REM.required_skills against team skills — no gaps allowed
5. **3-level escalation protocol**: acquire (LEARNABLE) → request/spawn specialist (SPECIALIST) → blocker/escalate (CRITICAL)
6. **Avatar/3D expertise built in**: 17 skills in the 3D domain alone (lookdev, blendshapes, rigging, retargeting, PBR, WebGPU, WGSL, etc.)
7. **Checklist items annotated with skill_required**: execution teams know exactly what expertise each fix needs
8. **SKILL-REPORT protocol**: agents post sufficiency ratings to blackboard after work, feeding meta-optimization
9. **Skill coverage in fitness function**: swarm with uncovered skill gaps cannot score above 75
10. **Cross-team skill sharing**: blackboard SKILL-REQUEST/SKILL-OFFER protocol, master routes or pairs agents

### Result

The swarm now operates like a real multi-disciplinary engineering organization where:
- Every role has defined competencies
- Gaps are detected before they cause damage
- Specialist knowledge is available on demand
- The system gets smarter about skill allocation with each iteration
- Avatar/3D/runtime work gets the deep expertise it requires
- Business/product/billing work gets its own dedicated skill set
- No agent ever works "under-skilled" again
