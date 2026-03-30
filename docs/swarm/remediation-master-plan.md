# Morphaze Remediation Master Plan — VIEWPORT-ANIM SWARM UPDATE

> **Updated:** 2026-03-30 | **Based on:** Canary + 15 Domain Agents + Cross-Pollinator + Red Team
> **Prior version:** 16/20 team diagnoses | **This version:** Full swarm with falsifiable evidence
> **Overall completion:** 17.5% (revised down from 22.5%)

---

## EMERGENCY (Day 1) — BLOCKS EVERYTHING

| # | ID | Title | Effort | Type |
|---|-----|-------|--------|------|
| 1 | REM-SEC-001 | Rotate ALL leaked credentials (.env, .env.r2, .env.local) | 1h | Security |
| 2 | REM-SEC-002 | Replace `eval()` in video/ingest.ts:75 with safe parser | 15m | Security |
| 3 | REM-SEC-003 | Fix Python string interpolation injection in deep-stack.ts:270 | 30m | Security |
| 4 | REM-BUILD-001 | Fix broken build (add server tsconfig.json, exclude root src/) | 2h | Build |

## WIRING (Days 2-3) — HIGHEST LEVERAGE (~200 items unlocked for ~12h work)

| # | ID | Title | Effort | Unlocks |
|---|-----|-------|--------|---------|
| 5 | REM-WIRE-001 | Pass exprParams/shapeParams/bodyParams App.tsx→AvatarScene | 4h | ~85 items |
| 6 | REM-WIRE-002 | Instantiate IdleAnimator + LookAtController + PersonalityEngine | 1h | ~20 items |
| 7 | REM-WIRE-003 | Call PostProcessingPipeline in renderer | 30m | ~8 items |
| 8 | REM-WIRE-004 | Mount conformRouter in Express app | 15m | ~15 items |
| 9 | REM-WIRE-005 | Populate asset GLB URLs from R2/Prisma | 2h | ~30 items |
| 10 | REM-WIRE-006 | Connect AnimationPicker to playBody() | 1h | ~10 items |
| 11 | REM-WIRE-007 | Connect SceneSelector to viewport | 1h | ~8 items |
| 12 | REM-I18N-001 | Wrap app tree in I18nProvider | 15m | All i18n |

## Full plan continues in findings-ledger-viewport-anim.md and MASTER-IMPLEMENTATION-BLUEPRINT.md

---

## Remediation Strategy

### Principle: Ship What's Real, Fix What's Fake, Remove What's Misleading

Rather than building everything the docs promise, we will:
1. **Make the browser-native path genuinely work** (photo → personalized avatar → export)
2. **Remove all false claims** from the landing page
3. **Fix security blockers** (secrets, auth bypass)
4. **Fix deployment blocker** (Vercel filter)
5. **Polish the rendering** (env map, font, contrast)
6. **Ship honestly** as a privacy-first, free, browser-native avatar creator

### What We Will NOT Do (Out of Scope for MVP)
- Build auth UI (defer — product works without login)
- Complete 10 language translations (defer — en + ar sufficient)
- Build dashboard with real API integration (defer)
- Implement VRM/FBX export (defer — GLB is sufficient)
- Build pricing page / Stripe checkout (defer — free tier only)
- Wire all editor panels (defer — face shape sliders are sufficient)

---

## Implementation Waves

### WAVE 0: Security & Deployment Unblock (30 minutes)

**Priority:** DO FIRST. Nothing else matters if secrets are leaked and builds fail.

| Task | File | Change | Owner |
|------|------|--------|-------|
| W0-1: Fix Vercel build filter | `vercel.json` | `@prodya/avatar-web` → `@morphaze/avatar-web` | build-team |
| W0-2: Add .env to .gitignore | `.gitignore` | Ensure `.env`, `.env.local`, `.env.r2` are ignored | security-team |
| W0-3: Fix auth middleware fail-open | `packages/server/src/middleware/auth.ts` | Return 503 instead of proceeding on DB failure | security-team |
| W0-4: Remove dev secret fallback | `packages/server/src/lib/security/token-service.ts:23` | Remove `?? 'dev-secret-change-in-production'` | security-team |

### WAVE 1: Product Truth — Landing Page (1 hour)

**Priority:** Remove all false claims. Make the landing page honest and impressive.

| Task | File | Change |
|------|------|--------|
| W1-1: Fix feature badges | `page.tsx:215-228` | Replace "ARKit 52 Blendshapes" → "Expression-Ready Animation". Remove "WebGPU Accelerated" or clarify as "WebGPU Rendering" |
| W1-2: Fix export dialog claims | `ExportDialog.tsx` | Remove "669 Blendshapes" → "ARKit 52 Weights". Remove "713 Joints" → "Basic Mesh". Mark VRM/FBX as "Coming Soon" not just "Premium" |
| W1-3: Fix verification display | `page.tsx:372-376` | Remove hardcoded % scores from UI. Show "Processing complete" instead of fake percentages |
| W1-4: Fix file size estimates | `ExportDialog.tsx` | Compute actual blob.size instead of hardcoded "~45 MB" |
| W1-5: Remove decorative toggles | `ExportDialog.tsx` | Remove Draco toggle (does nothing) or wire it. Remove non-functional format options |
| W1-6: Update footer | `page.tsx:475-478` | Clarify what's included: "Browser-native GLB with mesh + texture + expression weights" |

### WAVE 2: Connect Face Detection (2 hours)

**Priority:** Make the product actually detect faces in photos. MediaPipe code exists but isn't called.

| Task | File | Change |
|------|------|--------|
| W2-1: Wire MediaPipe face detection | `SinglePhotoCapture.tsx` | Import FaceLandmarkDetector from ml-core, call detect() on uploaded image, replace `setFaceDetected(true)` stub |
| W2-2: Show real face detection result | `SinglePhotoCapture.tsx` | Display bounding box overlay on detected face, show "No face detected" error if detection fails |
| W2-3: Wire CaptureQualityIndicator | `SinglePhotoCapture.tsx` | Import and render the existing CaptureQualityIndicator component with detection confidence |

### WAVE 3: Rendering Quality Boost (1 hour)

**Priority:** Biggest visual impact for least effort.

| Task | File | Change |
|------|------|--------|
| W3-1: Load environment map | `AvatarViewport.tsx` | Add `<Environment preset="studio" />` from @react-three/drei |
| W3-2: Fix memory leaks | `AvatarViewport.tsx` | Add useEffect cleanup for geometry.dispose() and texture.dispose() |
| W3-3: Load Manrope font | `layout.tsx` | Import Manrope from next/font/google, add to className |
| W3-4: Fix muted text contrast | `globals.css` | Change `--color-text-muted` from `#64748B` to `#7C8CA2` |
| W3-5: Add focus-visible styles | `globals.css` | Add `*:focus-visible { outline: 2px solid var(--color-accent-primary); outline-offset: 2px; }` |

### WAVE 4: Export Honesty (1 hour)

**Priority:** Make the GLB export truthful about what it contains.

| Task | File | Change |
|------|------|--------|
| W4-1: Compute real file size | `page.tsx:exportAvatarGLB` | After blob creation, show actual `blob.size` formatted as MB |
| W4-2: Add export metadata | `page.tsx:exportAvatarGLB` | Include processing mode, capture date, pipeline version in userData |
| W4-3: Wire Draco compression OR remove toggle | `ExportDialog.tsx` | Either pass `{ includeCustomExtensions: true }` to GLTFExporter with DRACOExporter, or remove the toggle |

### WAVE 5: Deploy to Vercel (30 minutes)

**Priority:** Get the product live.

| Task | Action |
|------|--------|
| W5-1: Verify build | Run `pnpm build` locally, fix any type errors |
| W5-2: Deploy to Vercel | `vercel deploy --prod` using env var credentials |
| W5-3: Verify R2 rewrites | Confirm `/models/flame/*` resolves to R2 bucket |
| W5-4: Test full flow | Upload photo → process → edit → export GLB on deployed URL |
| W5-5: Verify offline caching | Second visit loads from cache, works without network |

### WAVE 6: Documentation Cleanup (1 hour)

**Priority:** Make docs match reality.

| Task | File | Change |
|------|------|--------|
| W6-1: Update README | `README.md` | Fix branding to @morphaze, add actual project description and setup instructions |
| W6-2: Add WIP banners to aspirational docs | `docs/architecture/*.md` | Add "WORK IN PROGRESS — Not yet implemented" banners to conform, deep stack, billing docs |
| W6-3: Create DEVELOPMENT.md | `docs/DEVELOPMENT.md` | Setup instructions: pnpm install, env vars, local dev, testing |
| W6-4: Write honest CAPABILITIES.md | `docs/CAPABILITIES.md` | What actually works today vs what's planned |

---

## Dependency Graph

```
WAVE 0 (Security/Deploy Unblock)
  ├── W0-1: Fix Vercel filter       ──→ WAVE 5 (Deploy)
  ├── W0-2: Gitignore .env          ──→ WAVE 5 (Deploy)
  ├── W0-3: Fix auth middleware      (independent)
  └── W0-4: Fix dev secret          (independent)

WAVE 1 (Landing Truth)             ──→ WAVE 5 (Deploy)
WAVE 2 (Face Detection)            ──→ WAVE 5 (Deploy)
WAVE 3 (Rendering Quality)         ──→ WAVE 5 (Deploy)
WAVE 4 (Export Honesty)            ──→ WAVE 5 (Deploy)

WAVE 5 (Deploy) depends on WAVES 0-4
WAVE 6 (Docs) independent, can parallel
```

---

## Free-Tier Infrastructure Map

| Service | Usage | Tier | Cost |
|---------|-------|------|------|
| Vercel | Next.js hosting | Free (Hobby) | $0 |
| Supabase | Auth + DB (if needed later) | Free | $0 |
| Cloudflare R2 | FLAME models, ONNX models | Free (10GB, 0 egress) | $0 |
| GitHub | Source control, CI | Free | $0 |
| **Total** | | | **$0/month** |

---

## Success Criteria

After all waves complete, verify:

1. **Product truth:** Every claim on the landing page matches implementation
2. **Face detection works:** Uploading a photo shows real face detection result
3. **Rendering quality:** Environment map loaded, materials look professional
4. **Export works:** GLB download produces valid file that opens in external viewer
5. **No secrets in git:** `.env` files properly gitignored
6. **Build succeeds:** `pnpm build` completes without errors
7. **Deployment works:** Vercel deployment serves the app
8. **Offline works:** Second visit loads from cache
9. **Font loads:** Manrope renders in headings, Inter in body text
10. **Contrast passes:** Muted text meets WCAG AA 4.5:1 ratio
