# Swarm Skill Taxonomy

This is the canonical skill registry for the swarm system. Every skill has an ID, domain, tier, and description. Agents reference skills by ID. The master operator uses this taxonomy to assign, verify, and escalate skills.

---

## Skill Tiers

| Tier | Meaning | Assignment Rule |
| ---- | ------- | --------------- |
| **CORE** | Attached to ALL teams by default | Automatic — every agent gets these |
| **CORE-3D** | Attached to avatar/rendering/editor/runtime teams by default | Automatic for 3D-facing teams |
| **SPECIALIST** | Attached on-demand when task requires it | Manual or detected by skill gap analysis |
| **LEARNABLE** | Discovered and acquired during execution | Dynamic — agent detects need, acquires, records |

---

## Domain: Product & Business

| ID | Skill | Tier | Description |
| -- | ----- | ---- | ----------- |
| SKL-BIZ-001 | Enterprise product truth and packaging governance | CORE | Aligning what is sold, shown, documented, and actually implemented |
| SKL-BIZ-002 | Prompt engineering | CORE | Designing effective prompts for internal AI agents and LLM workflows |
| SKL-BIZ-003 | Competitive teardown analysis | SPECIALIST | Systematic competitor feature/pricing/positioning analysis |
| SKL-BIZ-004 | Product marketing page architecture | SPECIALIST | Landing pages, CTAs, conversion-oriented page structure |
| SKL-BIZ-005 | Creator onboarding psychology | SPECIALIST | Guided flows, progressive disclosure, activation patterns |
| SKL-BIZ-006 | A/B experimentation and funnel instrumentation | SPECIALIST | Measuring CTA performance, onboarding conversion, feature adoption |
| SKL-BIZ-007 | Observability and product telemetry | CORE | Tracing user flows, rendering events, billing events, runtime health |

## Domain: UX & Design

| ID | Skill | Tier | Description |
| -- | ----- | ---- | ----------- |
| SKL-UX-001 | UI/UX systems | CORE | Interaction design, flow coherence, usability, accessibility |
| SKL-UX-002 | CTA design | SPECIALIST | Call-to-action placement, copywriting, conversion optimization |
| SKL-UX-003 | Framer Motion | SPECIALIST | Animation, transitions, gesture-driven interactions in React |
| SKL-UX-004 | Tailwind design systems engineering | CORE | Scalable tokens, variants, layouts, premium UI consistency |
| SKL-UX-005 | Accessibility for creative tools | SPECIALIST | WCAG compliance for editors, 3D viewers, capture flows |
| SKL-UX-006 | Localization / RTL UI | LEARNABLE | i18n, right-to-left layout, translation management |
| SKL-UX-007 | Webcam / camera capture UX engineering | SPECIALIST | Guided capture, quality feedback, low-friction creator flows |

## Domain: Frontend

| ID | Skill | Tier | Description |
| -- | ----- | ---- | ----------- |
| SKL-FE-001 | React 19 interaction architecture | CORE | Complex editor state, control panels, high-frequency UI updates |
| SKL-FE-002 | Next.js App Router production patterns | CORE | Route design, server/client boundaries, edge behavior, deployment-safe structure |
| SKL-FE-003 | TypeScript systems design | CORE | End-to-end type safety across SDKs, APIs, workers, schemas |
| SKL-FE-004 | Shadcn/UI component integration | SPECIALIST | Component discovery, installation, customization, theming |
| SKL-FE-005 | Web Worker orchestration | SPECIALIST | Non-blocking ML, mesh, texture, and export pipelines |
| SKL-FE-006 | Feature flagging and rollout control | SPECIALIST | Progressive feature rollout, A/B, kill switches |

## Domain: 3D / Avatar / Runtime

| ID | Skill | Tier | Description |
| -- | ----- | ---- | ----------- |
| SKL-3D-001 | Three.js | CORE-3D | Scene graph, materials, lights, cameras, post-processing |
| SKL-3D-002 | React Three Fiber architecture | CORE-3D | Componentized 3D scenes, reusable controls, editor-grade composition |
| SKL-3D-003 | Drei utilities mastery | CORE-3D | Controls, helpers, staging, loaders, faster 3D feature delivery |
| SKL-3D-004 | GLTF/GLB pipeline engineering | CORE-3D | Import/export, morph targets, materials, compression, portability |
| SKL-3D-005 | Digital human lookdev | CORE-3D | Translating raw mesh outputs into believable high-end avatars |
| SKL-3D-006 | Blendshape pipeline engineering | CORE-3D | Generation, remapping, validation, export of animation-ready shapes |
| SKL-3D-007 | Motion cleanup and animation polish | CORE-3D | Idle loops, micro-movements, breathing, believable avatar presence |
| SKL-3D-008 | Facial rigging systems | SPECIALIST | ARKit-ready, viseme-ready, custom facial control structures |
| SKL-3D-009 | Retargeting systems design | SPECIALIST | Mixamo, MetaHuman, Unity, VRM, engine compatibility |
| SKL-3D-010 | PBR character material authoring | SPECIALIST | Premium skin, eyes, lips, teeth, clothing realism |
| SKL-3D-011 | WebGPU shader systems | SPECIALIST | Custom material pipelines, skin/eye/hair realism, performance tuning |
| SKL-3D-012 | WGSL shader authoring | SPECIALIST | Lower-level GPU control beyond abstractions |
| SKL-3D-013 | Draco and mesh compression optimization | SPECIALIST | Delivery efficiency, faster avatar loading |
| SKL-3D-014 | KTX2/Basis texture compression | SPECIALIST | GPU texture optimization across browsers and devices |
| SKL-3D-015 | Avatar animation (Mixamo) | SPECIALIST | Animation retargeting, clip management, avatar embodiment |
| SKL-3D-016 | Blender pipeline | SPECIALIST | Blender automation, export scripts, DCC interop |
| SKL-3D-017 | Mistral for avatar mesh enhancement | LEARNABLE | AI-driven mesh refinement, topology cleanup |

## Domain: ML / Vision

| ID | Skill | Tier | Description |
| -- | ----- | ---- | ----------- |
| SKL-ML-001 | ONNX Runtime Web optimization | CORE-3D | Model loading, provider routing, worker partitioning, browser perf |
| SKL-ML-002 | MediaPipe face geometry integration | CORE-3D | Browser-first landmarks, face tracking, runtime bootstrap |
| SKL-ML-003 | DECA/FLAME model architecture | SPECIALIST | 3D morphable face models, shape/expression parameters |
| SKL-ML-004 | Tensor transfer and GPU residency | SPECIALIST | Minimizing CPU-GPU transfers, keeping tensors on device |
| SKL-ML-005 | Model quantization and optimization | LEARNABLE | INT8/FP16, operator fusion, graph optimization |

## Domain: Backend / Platform

| ID | Skill | Tier | Description |
| -- | ----- | ---- | ----------- |
| SKL-BE-001 | API contract and route design | CORE | Resource modeling, versioning, mutation safety, predictable behavior |
| SKL-BE-002 | Prisma schema architecture | CORE | Multi-tenant SaaS models, avatar states, plans, billing, auditability |
| SKL-BE-003 | OpenAPI / SDK contract generation | SPECIALIST | Consistent API surfaces across web, iOS, Android, Unity, internal |
| SKL-BE-004 | Job orchestration and queue design | SPECIALIST | Background processing, retry logic, dead letter handling |
| SKL-BE-005 | Prompt systems for internal AI agents | LEARNABLE | Designing agent prompts for automated internal workflows |

## Domain: SaaS / Billing / Auth

| ID | Skill | Tier | Description |
| -- | ----- | ---- | ----------- |
| SKL-SAAS-001 | Supabase Auth and tenancy patterns | SPECIALIST | Org/project/user isolation, session flows, production-safe tenancy |
| SKL-SAAS-002 | Stripe billing and entitlement logic | SPECIALIST | Plans, quotas, overages, upgrades, usage-based monetization |
| SKL-SAAS-003 | RBAC and permission scoping | SPECIALIST | Role hierarchies, resource-level permissions, API key scoping |
| SKL-SAAS-004 | Tenant isolation verification | SPECIALIST | RLS policies, cross-tenant data leak prevention |

## Domain: Deployment / Ops

| ID | Skill | Tier | Description |
| -- | ----- | ---- | ----------- |
| SKL-OPS-001 | R2 asset delivery and CDN strategy | SPECIALIST | Models, textures, exports, low-cost scalable distribution |
| SKL-OPS-002 | CI/CD and release engineering | SPECIALIST | GitHub Actions, deployment automation, preview/staging/prod |
| SKL-OPS-003 | SaaS release engineering | SPECIALIST | Rollout strategy, canary, blue-green, rollback |
| SKL-OPS-004 | Security / abuse / webhook hardening | SPECIALIST | Input validation, rate limiting, webhook verification, CSP |
| SKL-OPS-005 | Secret management and rotation | SPECIALIST | Env-var handling, vault patterns, rotation procedures |

## Domain: Docs / Support

| ID | Skill | Tier | Description |
| -- | ----- | ---- | ----------- |
| SKL-DOC-001 | Support docs and troubleshooting IA | SPECIALIST | Information architecture for help content, runbooks |
| SKL-DOC-002 | API reference documentation | SPECIALIST | Generated and handwritten API docs, SDK guides |
| SKL-DOC-003 | Developer onboarding documentation | LEARNABLE | Getting started guides, architecture overviews |

## Domain: Native / Engine

| ID | Skill | Tier | Description |
| -- | ----- | ---- | ----------- |
| SKL-NAT-001 | iOS WKWebView bridge design | SPECIALIST | Native-web communication, performance, capability bridging |
| SKL-NAT-002 | Android WebView bridge design | SPECIALIST | Native-web communication, lifecycle, deep linking |
| SKL-NAT-003 | Unity SDK packaging | SPECIALIST | C# wrappers, asset bundles, engine integration |
| SKL-NAT-004 | VRM export standards | SPECIALIST | VRM 0.x/1.0 spec compliance, metadata, spring bones |
| SKL-NAT-005 | USDZ / Apple AR delivery | SPECIALIST | AR Quick Look, spatial computing, Apple ecosystem |
| SKL-NAT-006 | MetaHuman pipeline literacy | SPECIALIST | Epic MetaHuman workflows, LOD, retargeting compatibility |

---

## Skill Counts Summary

| Tier | Count |
| ---- | ----- |
| CORE (all teams) | 11 |
| CORE-3D (3D-facing teams) | 8 |
| SPECIALIST (on-demand) | 37 |
| LEARNABLE (discovered during run) | 5 |
| **Total** | **61** |

---

## MCP Tool to Skill Mapping

| MCP Server | Enables Skills |
| ---------- | -------------- |
| `typescript-lsp` | SKL-FE-003 (TypeScript systems design) |
| `github` | SKL-OPS-002 (CI/CD), SKL-BE-001 (API contracts) |
| `stitch` | SKL-UX-001 (UI/UX), SKL-UX-004 (Tailwind design) |
| `shadcn-ui` | SKL-FE-004 (Shadcn integration) |
| `tailwindcss` | SKL-UX-004 (Tailwind design systems) |
| `mongodb` / `neon` | SKL-BE-002 (Prisma schema), SKL-SAAS-004 (Tenant isolation) |
