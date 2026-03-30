# Scope Definition — Morphaze Avatar Studio

> **Slug:** morphaze | **Iteration:** 1 (TARGETED) | **Date:** 2026-03-30

---

## Product Identity

Browser-native 3D avatar creation platform using FLAME topology. Photo capture, mesh generation, real-time editing, GLB export. Zero server GPU in default path. Optional premium server tiers.

## Audit Scope

### In Scope (12 Domains)

| Domain | ID | Risk Level | Checklist Budget |
|--------|----|-----------|-----------------|
| Product Truth & Claims | TRUTH | CRITICAL | 40 items |
| Security & Auth | AUTH | CRITICAL | 35 items |
| FLAME Pipeline & ML | ML | CRITICAL | 35 items |
| Export & Output | EXPORT | CRITICAL | 30 items |
| 3D Rendering | RENDER | HIGH | 25 items |
| Design System & UX | UX | HIGH | 30 items |
| Build & Deployment | DEPLOY | HIGH | 25 items |
| SDK & Developer Platform | SDK | HIGH | 25 items |
| Database & Schema | SCHEMA | MEDIUM | 20 items |
| i18n & Localization | I18N | MEDIUM | 20 items |
| Testing & QA | TEST | MEDIUM | 20 items |
| Licensing & Legal | LEGAL | MEDIUM | 15 items |

**Total: ~320 checklist items across 12 domains**

### Out of Scope
- Mobile SDKs (confirmed stubs, not blocking MVP)
- MetaHuman conform pipeline (premium tier, deferred)
- Unreal worker integration (premium tier, deferred)
- Chat/video/live pipelines (P2-P6, not implemented)

## Prior Iteration Context

Iteration 0 completed with 20 informal teams. Key findings already remediated in 6 implementation waves (28 code changes). This iteration formalizes remaining findings and validates fixes.
