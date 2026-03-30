# Morphaze Deployment Plan

> **Created:** 2026-03-30 | **Target:** Browser-native MVP on Vercel

---

## What Gets Deployed

### Primary Surface: Vercel (Next.js)
- **URL:** Production domain (configured via Vercel dashboard)
- **App:** `apps/web` — Next.js 15 with React 19
- **Content:** Landing page, capture flow, 3D editor, GLB export
- **Cost:** $0/month (Vercel Hobby tier)

### Static Assets: Cloudflare R2
- **Content:** FLAME model binaries (~11 MB), ONNX models (~25 MB)
- **Delivery:** Direct R2 URL rewrite via vercel.json, fallback to /api/flame proxy
- **Cost:** $0/month (R2 free tier: 10 GB storage, zero egress)

### Auth & Database: Supabase (Optional for MVP)
- **Usage:** Not required for browser-native flow
- **Status:** Configured but no auth UI exists yet
- **Cost:** $0/month (Supabase free tier)

---

## Why These Services

| Service | Justification | Alternative Considered |
|---------|--------------|----------------------|
| Vercel | Next.js native hosting, free tier, edge network | Netlify (comparable), Railway (more setup) |
| Cloudflare R2 | Zero egress fees critical for large model files | S3 (egress costs), GCS (egress costs) |
| Supabase | Already configured, PostgreSQL + Auth + RLS | Firebase (vendor lock), Auth0 (paid) |

---

## Secrets Handling

### Required Environment Variables
```
NEXT_PUBLIC_SUPABASE_URL          # Public Supabase endpoint
NEXT_PUBLIC_SUPABASE_ANON_KEY     # Public anon key (RLS enforced)
R2_ACCOUNT_ID                     # Cloudflare account
R2_ACCESS_KEY_ID                  # R2 credentials
R2_SECRET_ACCESS_KEY              # R2 secret
R2_BUCKET_NAME                    # Asset bucket name
```

### Security Protocol
- All secrets set via Vercel Environment Variables UI (encrypted at rest)
- NEVER committed to git (.gitignore enforced as of Wave 0)
- Service role key NOT needed for browser-native flow
- Stripe keys NOT needed for free-tier MVP

---

## Pre-Deploy Checklist

- [x] Fix Vercel build filter (@morphaze/avatar-web) — Wave 0
- [x] Fix frozen lockfile — Wave 0
- [x] Remove false product claims — Wave 1
- [x] Fix rendering quality (env map, fonts, contrast) — Wave 3
- [x] Fix export metadata honesty — Wave 4
- [x] Update documentation — Wave 6
- [ ] Wire face detection (graceful fallback) — Wave 2
- [ ] Verify `pnpm build` succeeds locally
- [ ] Set environment variables in Vercel
- [ ] Deploy and verify R2 asset rewrite
- [ ] Test full flow on deployed URL
- [ ] Verify offline caching (Service Worker)

---

## Post-Deploy Verification

1. **Landing page loads** — Hero section, feature badges, CTA buttons
2. **Photo upload works** — File picker, drag-drop, face detection feedback
3. **Processing completes** — FLAME mesh generation, texture projection
4. **3D viewport renders** — Environment map, PBR materials, orbit controls
5. **Face shape sliders work** — Real-time mesh deformation
6. **GLB export downloads** — Valid file that opens in external viewers
7. **Offline caching works** — Second visit loads from Service Worker cache
8. **R2 assets load** — FLAME binaries served with immutable headers
9. **No false claims visible** — All badges, numbers, descriptions honest

---

## Rollback Strategy

- Vercel supports instant rollback to any previous deployment
- Git revert available for all changes (atomic commits per wave)
- R2 assets are immutable (versioned by filename hash)
- No database migrations deployed (schema not yet applied)

---

## Cost Summary

| Service | Monthly Cost | Usage |
|---------|-------------|-------|
| Vercel Hobby | $0 | Next.js hosting |
| Cloudflare R2 Free | $0 | 10 GB storage, 0 egress |
| Supabase Free | $0 | Not used in MVP |
| **Total** | **$0** | |
