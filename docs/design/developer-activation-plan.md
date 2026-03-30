# Developer Activation Plan

> Team 11 (Developer Onboarding) + Team 18 (Docs, Templates, Developer Delight)

## Objective

Reduce time-to-first-working-integration to under 5 minutes. Make developer onboarding feel effortless, premium, and confidence-inspiring.

---

## Current State Assessment

| Metric | Current | Target |
|--------|---------|--------|
| Time to first integration | ~15-20 min | < 5 min |
| SDK install experience | Good (npm) | Excellent (+ copy buttons, instant sandbox) |
| Interactive tutorials | None | Step-by-step live editor |
| API documentation | Strong text-only | Interactive API explorer |
| Quickstart guides | 1 (text) | 4 (React, Next.js, Unity, REST) |
| Video tutorials | None | 3 core walkthroughs |
| Error message quality | Codes defined | Actionable with recovery hints |

---

## Activation Funnel

```
Discover → Signup → Create Project → Get API Key → First Integration → First Avatar → Scale
   ↑          ↑          ↑                ↑               ↑                ↑            ↑
Landing    Dashboard  Dashboard       Dashboard     SDK + Docs        App Flow     Pricing
```

### Stage 1: Discovery (Landing Page)

**Already implemented:**
- Developer section with SDK code preview
- Platform badges (TypeScript, React, Unity, Unreal, iOS, Android)
- "Read the Docs" CTA

**Improvements needed:**
- Add "Get Started in 5 Minutes" link from hero
- Interactive demo embed on developer section
- Live avatar preview in browser (no sign-up)

### Stage 2: Signup & Project Creation (Dashboard)

**Already implemented:**
- Project creation with auto-generated API keys
- Premium dashboard UI with sidebar navigation

**Improvements needed:**
- Guided onboarding wizard on first visit
- Automatic sandbox API key on project creation
- "Copy to clipboard" for all keys/URLs
- Quick setup checklist (create project → get key → install SDK → first call)

### Stage 3: First Integration

**SDK Installation:**
```bash
# npm
npm install @morphaze/avatar-sdk

# yarn
yarn add @morphaze/avatar-sdk

# pnpm
pnpm add @morphaze/avatar-sdk
```

**Quickstart Code (React):**
```tsx
import { AvatarClient } from '@morphaze/avatar-sdk'

const client = new AvatarClient({ apiKey: 'ak_test_...' })

// Create session
const session = await client.createSession({ mode: 'quick' })

// Upload photo
await client.uploadFrame(session.id, photoFile)

// Start reconstruction
const job = await client.startReconstruction(session.id)

// Wait for result
const result = await client.waitForCompletion(job.id)

// Download GLB
const asset = await client.getAssets(session.id)
```

**Template Projects:**
1. `create-morphaze-app --template react` — Vite + React + Three.js viewer
2. `create-morphaze-app --template nextjs` — Next.js with server-side SDK
3. Unity package with sample scene
4. REST-only curl examples for backend integrations

### Stage 4: First Avatar Success

**Success celebration:**
- Dashboard shows first avatar with celebration animation
- "Your first avatar!" badge in project card
- Suggested next steps: "Try Ultra mode", "Customize in editor", "Deploy to production"

---

## Documentation Architecture

### Navigation Structure
```
Docs
├── Getting Started
│   ├── Quickstart (5-min guide)
│   ├── Installation
│   ├── Authentication
│   └── Your First Avatar
├── SDK Reference
│   ├── AvatarClient
│   ├── Sessions
│   ├── Reconstruction
│   ├── Assets
│   └── Webhooks
├── Guides
│   ├── React Integration
│   ├── Next.js Integration
│   ├── Unity Integration
│   ├── Unreal Integration
│   ├── White-Label Setup
│   └── Error Handling
├── API Reference
│   ├── REST Endpoints
│   ├── Error Codes
│   └── Rate Limits
└── Resources
    ├── Examples Gallery
    ├── Troubleshooting FAQ
    ├── Changelog
    └── Migration Guide
```

### Documentation UX Principles
- Every code block has a copy button
- Every API endpoint has a "Try it" button
- Examples use realistic data, not `foo`/`bar`
- Error messages link to relevant troubleshooting
- Search works across all docs
- Dark theme matching dashboard

---

## Troubleshooting FAQ (Top 10)

1. **"WebGPU not available"** → Ensure Chrome 113+ or Safari 17.4+. Enable `chrome://flags/#enable-webgpu` if needed.
2. **"Face not detected"** → Ensure photo has clear frontal face, good lighting, no occlusion.
3. **"API key invalid"** → Check key prefix (ak_live_ for production, ak_test_ for sandbox).
4. **"Rate limit exceeded"** → Free tier: 30 req/min. Upgrade to Pro for 120 req/min.
5. **"CORS error"** → Add your domain to project allowed origins in dashboard.
6. **"Session expired"** → Sessions expire after 1 hour. Create a new session.
7. **"Export format not available"** → VRM and FBX require Pro plan. GLB is available on Free.
8. **"Model loading slow"** → First load downloads ~200MB of ONNX models. Subsequent loads use IndexedDB cache.
9. **"Low likeness score"** → Try Standard or Ultra mode for higher accuracy. Ensure good lighting and frontal pose.
10. **"Webhook not firing"** → Verify endpoint URL is HTTPS. Check webhook secret matches.

---

## Implementation Priority

### P0 — Launch Blockers
- [ ] Interactive quickstart page at `/docs/quickstart`
- [ ] Copy buttons on all code snippets
- [ ] Sandbox API key auto-generation
- [ ] First-visit onboarding wizard in dashboard

### P1 — Week 1
- [ ] 4 template projects (React, Next.js, Unity, REST)
- [ ] Troubleshooting FAQ page
- [ ] Error code documentation with recovery steps
- [ ] API reference with "Try it" buttons

### P2 — Week 2
- [ ] Video walkthroughs (3 core tutorials)
- [ ] Interactive API explorer
- [ ] Community examples gallery
- [ ] Webhook integration guide with testing tools

### P3 — Ongoing
- [ ] Changelog automation
- [ ] SDK version migration guides
- [ ] Performance optimization guide
- [ ] Community contributions workflow

---

## Success Metrics

| Metric | Target |
|--------|--------|
| Time to first API call | < 3 minutes |
| Time to first avatar | < 5 minutes |
| Quickstart completion rate | > 80% |
| Support ticket rate (first 24h) | < 5% |
| SDK adoption (vs raw API) | > 70% |
| Developer NPS | > 50 |
