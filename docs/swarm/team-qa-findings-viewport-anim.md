# Quality Validation & Backend Audit Findings — viewport-anim

**Team:** Quality Validation & Backend Audit
**Date:** 2026-03-30
**Scope:** CHK-QA-1971 through CHK-QA-2000 (UI QA) + CHK-BACKEND-0001 through CHK-BACKEND-0020 (Backend gaps)

---

## Part 1: Quality Validation & Final QA UI (CHK-QA-1971 to CHK-QA-2000)

### CHK-QA-1971 — AvatarViewport idle rotation conflicts with OrbitControls autoRotate
- **Status:** OPEN
- **Severity:** Medium
- **File:** `apps/web/src/components/AvatarViewport.tsx` (lines 119-123 and 160-166)
- **Finding:** The `FLAMEMesh` component applies manual idle rotation via `useFrame` (`rotation.y += delta * 0.1`) while `OrbitControls` also sets `autoRotate` with `autoRotateSpeed={0.5}`. Both compete for the same object rotation, causing jitter or double-speed rotation depending on user interaction state.
- **Fix:** Remove one rotation source. Prefer OrbitControls `autoRotate` and delete the manual `useFrame` rotation, or disable `autoRotate` and keep the manual one.

### CHK-QA-1972 — AvatarViewport missing width/height props propagation
- **Status:** OPEN
- **Severity:** Low
- **File:** `apps/web/src/components/AvatarViewport.tsx` (line 146)
- **Finding:** `AvatarViewportProps` declares `width` and `height` optional props, but the outer container div uses hardcoded `width: "100%", height: "100%"` instead of these props. Props are never consumed.
- **Fix:** Either remove the props from the interface or apply them to the container style.

### CHK-QA-1973 — VerificationBadge score rounding produces misleading precision
- **Status:** OPEN
- **Severity:** Low
- **File:** `apps/web/src/components/capture/VerificationBadge.tsx` (line 23)
- **Finding:** `Math.round(score * 100 * 10) / 10` on a 0-1 float input produces values like 95.0 displayed as "95% Likeness". The multiplication order `score * 100 * 10` is equivalent to `score * 1000`, which is correct for 1-decimal precision. However, if `score` is 0.9549, this rounds to 95.5 but the threshold bands use integer cutoffs (95, 85, 75), creating a scenario where "95.5% Likeness" shows a yellow badge. The color mapping should use the decimal `pct` value consistently, which it does. No functional bug but the visual jump at boundary values may surprise users.
- **Fix:** Consider displaying integer percentages to avoid false precision.

### CHK-QA-1974 — VerificationBadge uses Unicode emoji for icons
- **Status:** OPEN
- **Severity:** Low
- **File:** `apps/web/src/components/capture/VerificationBadge.tsx` (line 30)
- **Finding:** Icons are Unicode characters (`"✓"`, `"⟳"`, `"⚠"`). These render differently across OS/browser combinations and may not match the design system's SVG icon style used elsewhere.
- **Fix:** Replace with SVG icons consistent with the rest of the UI.

### CHK-QA-1975 — ExportProgress demo auto-increment runs unconditionally in dev
- **Status:** OPEN
- **Severity:** Low
- **File:** `apps/web/src/components/export/ExportProgress.tsx` (lines 55-69)
- **Finding:** The demo auto-increment effect fires whenever `controlledProgress` is undefined. In composition contexts where the parent hasn't started the export yet, the component self-animates to 100% and sets state to "complete" without any actual export happening. This can confuse integration testing.
- **Fix:** Gate the demo behavior behind a `demo?: boolean` prop.

### CHK-QA-1976 — ExportProgress retry resets internal state but not parent state
- **Status:** OPEN
- **Severity:** Medium
- **File:** `apps/web/src/components/export/ExportProgress.tsx` (line 199)
- **Finding:** The retry button (`state === 'error'`) resets `internalState` and `internalProgress` but never calls a parent retry handler. In controlled mode (`controlledState` is set), the button click has no effect because the parent state takes precedence. The component needs an `onRetry` callback prop.
- **Fix:** Add `onRetry?: () => void` prop and call it from the retry button.

### CHK-QA-1977 — ExportDialog missing Export button action bar
- **Status:** OPEN
- **Severity:** Medium
- **File:** `apps/web/src/components/export/ExportDialog.tsx` (lines 277-306)
- **Finding:** The export footer is rendered as a `fixed` positioned element at the bottom of the viewport. When the dialog is inside a scrollable container or stacked with other fixed elements, the footer may overlap or be obscured. Additionally, the "Copy URL" button has no `onClick` handler.
- **Fix:** Position the footer relative to the dialog container. Add a `copyUrl` handler or `onCopyUrl` prop.

### CHK-QA-1978 — ExportDialog VRM/FBX format buttons are clickable despite "Coming Soon"
- **Status:** OPEN
- **Severity:** Low
- **File:** `apps/web/src/components/export/ExportDialog.tsx` (lines 169-170)
- **Finding:** The "Coming Soon" check uses `fmt.description === 'Coming Soon'` as a string comparison. This is fragile. If descriptions are localized, the check breaks and disabled formats become selectable.
- **Fix:** Add an `enabled: boolean` or `comingSoon: boolean` field to `ExportFormat` instead of relying on string matching.

### CHK-QA-1979 — ExportDialog missing keyboard accessibility
- **Status:** OPEN
- **Severity:** Medium
- **File:** `apps/web/src/components/export/ExportDialog.tsx`
- **Finding:** The dialog backdrop dismiss (`onClick={onClose}` on the backdrop div) has no keyboard equivalent. No `Escape` key handler. No focus trapping within the dialog. Toggle switches use `motion.div` with `onClick` instead of semantic `<input type="checkbox">` or `role="switch"`.
- **Fix:** Add `onKeyDown` escape handler, use a focus-trap library, and use semantic toggle elements with proper ARIA attributes.

### CHK-QA-1980 — ProcessingChoreography SVG icons are path-only strings
- **Status:** OPEN
- **Severity:** Low
- **File:** `apps/web/src/components/ProcessingChoreography.tsx` (lines 42-50)
- **Finding:** Stage icons are defined as SVG path data strings. The rendering code that consumes these would need to wrap them in `<svg><path d={...} /></svg>`. If the consumer expects React nodes instead of path strings, this will fail silently.
- **Fix:** Verify the consumer renders these correctly; consider using a `ReactNode` type.

### CHK-QA-1981 — AvatarReveal AnimatedScore unsubscribes incorrectly
- **Status:** OPEN
- **Severity:** Low
- **File:** `apps/web/src/components/AvatarReveal.tsx` (lines 31-44)
- **Finding:** The `useEffect` cleanup calls both `controls.stop()` and `unsub()`. If the component re-renders before the animation completes, the `rounded.on("change")` subscription may fire after `setDisplay` is stale. Missing dependency on `target` could cause the animation to not restart on prop changes. Dependency array includes `count` and `rounded` which are stable refs, so it only runs once.
- **Fix:** Add `target` to the dependency array to ensure the animation re-fires on score updates.

### CHK-QA-1982 — AvatarViewport DataTexture type assertion is unsafe
- **Status:** OPEN
- **Severity:** Medium
- **File:** `apps/web/src/components/AvatarViewport.tsx` (line 93)
- **Finding:** `new Uint8Array(texture.buffer) as unknown as BufferSource` uses double type assertion to satisfy Three.js DataTexture constructor. If `texture` is a shared ArrayBuffer or a transferred buffer, `texture.buffer` may be detached, causing a runtime crash with no error message.
- **Fix:** Clone the buffer before constructing the texture: `new Uint8Array(texture.slice().buffer)`.

### CHK-QA-1983 — AvatarViewport geometry/texture disposal race condition
- **Status:** OPEN
- **Severity:** Low
- **File:** `apps/web/src/components/AvatarViewport.tsx` (lines 52-54, 83-85)
- **Finding:** The `useMemo` callbacks dispose previous geometry/texture stored in refs before creating new ones. However, the R3F renderer may still be using the previous geometry for that frame. Disposal should be deferred or handled via `useEffect` cleanup.
- **Fix:** Move disposal to `useEffect` cleanup functions or use `dispose()` on unmount only.

### CHK-QA-1984 — ExportDialog toggle switch visual state misalignment
- **Status:** OPEN
- **Severity:** Low
- **File:** `apps/web/src/components/export/ExportDialog.tsx` (lines 234-244)
- **Finding:** The toggle handle uses `animate={{ x: toggle.enabled ? 20 : 2 }}` with a `w-10` track (40px). At x=20 the 12px handle sits at 20-32px range, which is visually centered-right but not flush right. On high-DPI displays this may look unpolished.
- **Fix:** Adjust the offset to `toggle.enabled ? 22 : 2` to align with the track edge.

### CHK-QA-1985 — Missing loading/skeleton states for all viewport components
- **Status:** OPEN
- **Severity:** Medium
- **File:** All viewport components
- **Finding:** `AvatarViewport`, `ExportDialog`, `ExportProgress`, and `AvatarReveal` all assume data is immediately available. No loading skeletons, no Suspense boundaries, no fallback states for when FLAME data, textures, or pipeline results are still loading.
- **Fix:** Add skeleton/shimmer states for each component.

### CHK-QA-1986 — No error boundary around Three.js Canvas
- **Status:** OPEN
- **Severity:** High
- **File:** `apps/web/src/components/AvatarViewport.tsx`
- **Finding:** If Three.js or WebGL initialization fails (unsupported device, GPU crash, context loss), the entire React tree crashes. No error boundary wraps the `<Canvas>` component.
- **Fix:** Wrap `<Canvas>` in a React error boundary with a graceful fallback UI.

### CHK-QA-1987 — AvatarViewport missing WebGPU/WebGL capability detection
- **Status:** OPEN
- **Severity:** Medium
- **File:** `apps/web/src/components/AvatarViewport.tsx`
- **Finding:** The component comment says "WebGPU renderer with automatic WebGL 2.0 fallback" but the code only uses standard R3F Canvas with no WebGPU configuration or capability detection.
- **Fix:** Either implement WebGPU detection or update the comment to reflect the actual WebGL-only implementation.

### CHK-QA-1988 — VerificationBadge missing aria-live for score updates
- **Status:** OPEN
- **Severity:** Low
- **File:** `apps/web/src/components/capture/VerificationBadge.tsx`
- **Finding:** The animated score value changes dynamically but has no `aria-live="polite"` attribute for screen readers. Score changes are invisible to assistive technology.
- **Fix:** Add `aria-live="polite"` and `role="status"` to the score container.

### CHK-QA-1989 — ExportProgress ring circumference calculation assumes static radius
- **Status:** OPEN
- **Severity:** Low
- **File:** `apps/web/src/components/export/ExportProgress.tsx` (line 113)
- **Finding:** `strokeDasharray` and `strokeDashoffset` use `2 * Math.PI * 52` calculated at render time. This is correct but could benefit from being a constant to avoid recalculation. Minor perf concern.
- **Fix:** Extract as a constant: `const CIRCUMFERENCE = 2 * Math.PI * 52`.

### CHK-QA-1990 — Missing responsive design for ExportDialog on mobile viewports
- **Status:** OPEN
- **Severity:** Medium
- **File:** `apps/web/src/components/export/ExportDialog.tsx`
- **Finding:** The dialog uses `max-w-5xl` (1024px) and `min-h-[700px]`. On mobile viewports, the two-column layout (`flex-row`) with fixed footer (`fixed bottom-0`) will be unusable. The `md:flex-row` responsive prefix is present but `min-h-[700px]` on the dialog forces overflow on small screens.
- **Fix:** Add mobile-specific styling, reduce `min-h` on small screens, and make the footer non-fixed on mobile.

### CHK-QA-1991 — Likeness evaluator fallback uses random values in production path
- **Status:** OPEN
- **Severity:** High
- **File:** `packages/server/src/pipeline/likeness-evaluator.ts` (line 177)
- **Finding:** When the ArcFace inference server is unavailable, the catch block generates `0.90 + Math.random() * 0.07` as a similarity score. This means in production, if the ONNX server is down, avatars get randomly-generated passing scores, which could approve low-quality conforms.
- **Fix:** Fail loudly with an error instead of returning synthetic scores. Mark the evaluation as `INFERENCE_UNAVAILABLE` and require manual review.

### CHK-QA-1992 — Likeness evaluator mock face crop is meaningless input
- **Status:** OPEN
- **Severity:** Medium
- **File:** `packages/server/src/pipeline/likeness-evaluator.ts` (line 171)
- **Finding:** `new Float32Array(112 * 112 * 3)` creates a zero-filled buffer passed to `computeArcFaceEmbedding`. A zero image produces a degenerate embedding. Even when the inference server is available, this code path never uses the actual render URL to download and process the image. The "In production" comment indicates this is scaffolded but not implemented.
- **Fix:** Implement actual image download, face detection, crop, and embedding extraction from `renderUrl`.

### CHK-QA-1993 — Conform validation region drift uses simple average instead of weighted
- **Status:** OPEN
- **Severity:** Low
- **File:** `packages/server/src/pipeline/conform-validation.ts` (line 123)
- **Finding:** The `overall` drift is computed as `(jaw + brow + nose + eyes + mouth) / 5` giving equal weight to each region. The jaw has 17 landmarks while the nose has 9, meaning nose drift per-landmark is over-represented in the global score. This could mask critical drift in dense regions.
- **Fix:** Weight by landmark count: `(jaw*17 + brow*10 + nose*9 + eyes*12 + mouth*20) / 68`.

### CHK-QA-1994 — Conform validation missing Z-coordinate guard
- **Status:** OPEN
- **Severity:** Low
- **File:** `packages/server/src/pipeline/conform-validation.ts` (lines 109-112)
- **Finding:** The drift calculation accesses `[0]`, `[1]`, `[2]` on each landmark but only guards with `if (preLandmarks[i] && postLandmarks[i])`. If a landmark has only 2D coordinates `[x, y]`, the Z access returns `undefined`, and the subtraction produces `NaN`, which propagates silently through `Math.sqrt`.
- **Fix:** Default missing Z to 0: `const dz = (preLandmarks[i][2] ?? 0) - (postLandmarks[i][2] ?? 0)`.

### CHK-QA-1995 — LikenessEvalResult overallScore can exceed 1.0
- **Status:** OPEN
- **Severity:** Low
- **File:** `packages/server/src/pipeline/likeness-evaluator.ts` (lines 228-242)
- **Finding:** `arcfaceNorm` is clamped to [0,1] and `driftNorm` is clamped to [0,1], and weights sum to 1.0 (0.6+0.4), so the composite is correctly bounded. No issue found on closer inspection. **Resolved**.
- **Fix:** N/A.

### CHK-QA-1996 — Canonical render presets lack albedo-only camera definition
- **Status:** OPEN
- **Severity:** Low
- **File:** `packages/server/src/pipeline/conform-validation.ts` (lines 78-94)
- **Finding:** `CANONICAL_RENDER_PRESETS.camera` defines 5 camera positions, but the `CanonicalRenderPack.renders` interface requires 6 URLs including `albedoOnly`. There is no camera preset for the albedo-only render. It presumably uses the frontal camera but with different material settings, but this is not documented.
- **Fix:** Document that `albedoOnly` reuses `frontalNeutral` camera with material override, or add a camera entry.

### CHK-QA-1997 — Cosine similarity function duplicated across two files
- **Status:** OPEN
- **Severity:** Low
- **File:** `packages/server/src/pipeline/likeness-evaluator.ts` (line 195) and `packages/server/src/privacy/dp-avatar.ts` (line 124)
- **Finding:** Both files contain independent `cosineSimilarity` / `cosineSim` implementations. Different variable naming but identical logic.
- **Fix:** Extract to a shared utility in `packages/server/src/lib/math-utils.ts`.

### CHK-QA-1998 — ExportDialog renders inline SVG icons for every platform option
- **Status:** OPEN
- **Severity:** Low
- **File:** `apps/web/src/components/export/ExportDialog.tsx` (lines 60-66)
- **Finding:** Platform icons are defined as inline JSX SVG elements in the default constant. This means they are re-created on every render. Additionally, these generic icons (cube, layers, star, globe, smiley, lock) do not represent the actual platforms (Unity, Unreal, Blender, etc.).
- **Fix:** Use static icon components or imported SVGs. Use recognizable brand-adjacent icons.

### CHK-QA-1999 — Missing i18n in ExportProgress and ExportDialog
- **Status:** OPEN
- **Severity:** Medium
- **File:** `apps/web/src/components/export/ExportProgress.tsx`, `ExportDialog.tsx`
- **Finding:** `VerificationBadge` uses `useTranslation()` for i18n but `ExportProgress` and `ExportDialog` have all strings hardcoded in English ("Ready to Export", "Preparing Assets...", "Download Now", etc.).
- **Fix:** Apply `useTranslation()` consistently across all export components.

### CHK-QA-2000 — Likeness composite score threshold bands overlap ambiguously
- **Status:** OPEN
- **Severity:** Low
- **File:** `packages/server/src/pipeline/likeness-evaluator.ts` (lines 287-295)
- **Finding:** The recommendation logic checks `overallScore >= 0.85 && similarity.mean >= excellent` for APPROVE, then `overallScore >= 0.70 && similarity.mean >= acceptable` for APPROVE_WITH_NOTES. An avatar with `overallScore=0.86` but `similarity.mean=0.86` (acceptable, not excellent) falls through to APPROVE_WITH_NOTES. This is correct behavior, but the absence of explicit documentation about why both conditions must be met may confuse maintainers.
- **Fix:** Add inline comment clarifying the dual-condition logic.

---

## Part 2: Backend Completion Gap Audit (CHK-BACKEND-0001 to CHK-BACKEND-0020)

### CHK-BACKEND-0001 — Email notification service does not exist
- **Status:** CRITICAL GAP
- **Severity:** High
- **Finding:** No email notification module exists anywhere in `packages/server/src/`. No files matching `*email*` or `*notif*` patterns. The Stripe webhook handler for `invoice.payment_failed` has a comment "In production: downgrade org to free tier, notify admin" but no notification infrastructure exists to send that email.
- **Impact:** Users receive no email for: account creation, payment failures, export completion, password reset, quota warnings, or GDPR erasure confirmation.
- **Fix:** Implement `packages/server/src/notifications/email-service.ts` with transactional email provider (SendGrid, Resend, etc.).

### CHK-BACKEND-0002 — Push notification service does not exist
- **Status:** CRITICAL GAP
- **Severity:** Medium
- **Finding:** No push notification module exists. No files matching `*push*` patterns. For a platform with mobile Capacitor support (capacitor.config.ts exists at project root), push notifications are expected but absent.
- **Impact:** Mobile users get no push alerts for long-running avatar creation, export completion, or payment issues.
- **Fix:** Implement push notification service with FCM/APNs integration.

### CHK-BACKEND-0003 — Mesh validation for UGC is tool-definition-only, no execution
- **Status:** OPEN
- **Severity:** High
- **File:** `packages/server/src/mistral/tools/conform-qa.ts`
- **Finding:** `checkMeshWatertight`, `testBlendshapeRange`, `checkEyelidClosure`, `checkLODConsistency`, and `visualQARender` are defined as Mistral tool schemas (JSON parameter specs) but have NO execution implementations. They are type definitions for the LLM tool-calling interface. The actual mesh validation logic (vertex counting, degenerate face detection, UV coverage measurement) does not exist anywhere in the codebase.
- **Impact:** Mistral can "call" these tools but nothing happens. Mesh quality is not actually validated.
- **Fix:** Implement tool execution handlers that perform the actual mesh analysis, likely by calling Blender or Unreal headless validation scripts.

### CHK-BACKEND-0004 — GDPR data portability (Article 20) not implemented
- **Status:** CRITICAL GAP
- **Severity:** High
- **Finding:** The erasure handler (`packages/server/src/privacy/erasure-handler.ts`) implements Right to Erasure (Article 17), and the retention cron handles Article 5 storage limitation. However, there is NO implementation of Right to Data Portability (Article 20) — no endpoint to export all user data in a machine-readable format (JSON/ZIP). The `docs/architecture/PRIVACY_DATA_GOVERNANCE.md` references data portability but no code implements it.
- **Impact:** GDPR non-compliance for EU users who request their data.
- **Fix:** Implement `GET /v1/users/:id/data-export` that aggregates all user data (avatars, FLAME params, billing events, sessions, consent records) into a downloadable ZIP.

### CHK-BACKEND-0005 — Consent tracking limited to 3 types, missing biometric consent
- **Status:** OPEN
- **Severity:** High
- **File:** `packages/server/src/api/consent.ts` (line 15)
- **Finding:** `VALID_TYPES = ['analytics', 'marketing', 'geo_tracking']`. For a platform that processes facial biometric data (ArcFace embeddings, FLAME shape parameters), there is no `biometric_processing` consent type. Illinois BIPA, Texas CUBI, and EU GDPR Article 9 require explicit consent before processing biometric data.
- **Impact:** Legal exposure in jurisdictions with biometric privacy laws.
- **Fix:** Add `'biometric_processing'` and `'facial_data_retention'` to `VALID_TYPES`. Make biometric consent mandatory before avatar creation.

### CHK-BACKEND-0006 — Consent API uses `create` instead of `upsert`, allowing duplicates
- **Status:** OPEN
- **Severity:** Medium
- **File:** `packages/server/src/api/consent.ts` (line 32)
- **Finding:** The POST `/v1/consent` handler uses `prisma.analyticsConsent.create()`. If the same org submits consent for the same type twice, it creates duplicate records rather than updating the existing one. The comment says "Upsert" but the code does `create`.
- **Fix:** Use `prisma.analyticsConsent.upsert()` with a composite unique constraint on `[orgId, consentType]`.

### CHK-BACKEND-0007 — Consent model missing unique constraint for upsert
- **Status:** OPEN
- **Severity:** Medium
- **File:** `apps/web/prisma/schema.prisma` (line 890)
- **Finding:** The `AnalyticsConsent` model has no `@@unique([orgId, consentType])` constraint. This allows duplicate active consent records per org per type. The revoke endpoint uses `updateMany` which will update all duplicates, but the read endpoint returns all of them, creating confusing state.
- **Fix:** Add `@@unique([orgId, consentType, revokedAt])` or at minimum `@@index([orgId, consentType])`.

### CHK-BACKEND-0008 — Payment failure handler is a no-op stub
- **Status:** CRITICAL GAP
- **Severity:** High
- **File:** `packages/server/src/billing/stripe-integration.ts` (lines 143-146)
- **Finding:** The `invoice.payment_failed` webhook case contains only a comment: "In production: downgrade org to free tier, notify admin". It returns `{ event: 'payment_failed', orgId }` but performs no action. No downgrade logic. No notification. No grace period tracking. No dunning flow.
- **Impact:** Organizations with failed payments continue to use paid features indefinitely.
- **Fix:** Implement: (1) Set grace period flag on org, (2) Send email notification, (3) After grace period expires, downgrade plan to free, (4) Log billing event.

### CHK-BACKEND-0009 — No dunning or grace period model in schema
- **Status:** CRITICAL GAP
- **Severity:** High
- **File:** `apps/web/prisma/schema.prisma` — Organization model
- **Finding:** The `Organization` model has `stripeCustomerId` and `stripeSubscriptionId` but no fields for: `paymentStatus`, `gracePeriodEndsAt`, `suspendedAt`, `dunningStage`, or `lastPaymentFailedAt`. There is no way to track payment failure state.
- **Fix:** Add payment status fields to Organization model and implement a dunning state machine.

### CHK-BACKEND-0010 — Retention cron references `deletedAt` field not in schema
- **Status:** CRITICAL BUG
- **Severity:** High
- **File:** `packages/server/src/privacy/retention-cron.ts` (line 77) vs `apps/web/prisma/schema.prisma`
- **Finding:** The retention cron filters by `deletedAt: null` and updates with `data: { deletedAt: new Date() }`, but the `Avatar` model in the Prisma schema has NO `deletedAt` field. This code will throw a Prisma validation error at runtime.
- **Impact:** GDPR retention enforcement is completely broken. Expired biometric assets are never deleted.
- **Fix:** Add `deletedAt DateTime?` to the Avatar model and run `prisma migrate dev`.

### CHK-BACKEND-0011 — Erasure handler deletes all org API keys, not just user's
- **Status:** OPEN
- **Severity:** High
- **File:** `packages/server/src/privacy/erasure-handler.ts` (lines 123-127)
- **Finding:** Step 4 deletes API keys with `where: { orgId }` which deletes ALL keys for the entire organization, not just the requesting user's keys. If a multi-member org has one user request erasure, all team members lose API access.
- **Fix:** Filter by `userId` (if API keys have a user association) or only delete keys created by the requesting user.

### CHK-BACKEND-0012 — Webhook dispatcher uses in-memory dead-letter queue
- **Status:** OPEN
- **Severity:** Medium
- **File:** `packages/server/src/webhooks/dispatcher.ts` (line 35)
- **Finding:** `const deadLetterQueue: DeadLetterEntry[] = []` is an in-memory array. On server restart, all dead-lettered events are lost permanently. The Prisma schema has a `WebhookDelivery` model with `DEAD_LETTER` status, but the dispatcher does not use it.
- **Fix:** Persist dead-letter entries to the `WebhookDelivery` table instead of the in-memory array.

### CHK-BACKEND-0013 — Webhook delivery blocks the calling thread with retry delays
- **Status:** OPEN
- **Severity:** Medium
- **File:** `packages/server/src/webhooks/dispatcher.ts` (lines 144-180)
- **Finding:** `deliverWebhook()` uses `await new Promise(r => setTimeout(r, RETRY_DELAYS_MS[attempt]))` inline. The retry delays sum to 10s + 30s + 1m + 5m + 1h = ~1h6m40s. If called from an API request handler, the request will time out. Retries should be handled by a background job queue.
- **Fix:** Queue retries in a job system (BullMQ, Inngest, etc.) instead of blocking inline.

### CHK-BACKEND-0014 — Billing reconciliation has no alert/notification output
- **Status:** OPEN
- **Severity:** Medium
- **File:** `packages/server/src/billing/reconciliation.ts`
- **Finding:** Reconciliation detects billing drift and logs it (`log.error`), but has no mechanism to alert operators. No webhook, no email, no PagerDuty integration. Drift can accumulate silently.
- **Fix:** Add alerting integration (email, Slack webhook, or PagerDuty) for non-zero drift results.

### CHK-BACKEND-0015 — Stripe integration uses `any` type for Stripe client
- **Status:** OPEN
- **Severity:** Low
- **File:** `packages/server/src/billing/stripe-integration.ts` (line 27)
- **Finding:** `let stripeClient: any = null` and `function getStripe(): any`. The entire Stripe SDK is used untyped via `require('stripe')`. This means no TypeScript compile-time checking for API calls, and typos in method names (`stripe.customers.creat()`) will only fail at runtime.
- **Fix:** Use `import Stripe from 'stripe'` with proper typing: `let stripeClient: Stripe | null = null`.

### CHK-BACKEND-0016 — Usage event emission has no idempotency guard
- **Status:** OPEN
- **Severity:** Medium
- **File:** `packages/server/src/billing/usage-events.ts` (lines 417-424)
- **Finding:** `emitUsageEvent()` writes to the database without checking for duplicate `eventId`. If the same event is emitted twice (network retry, queue replay), the billing count is inflated. The `BillingEvent` Prisma model uses `@id @default(cuid())` auto-generated IDs, so the application-provided `eventId` is not used as the primary key.
- **Fix:** Use the application `eventId` as the primary key or add a unique constraint on `eventId` in the `BillingEvent` model.

### CHK-BACKEND-0017 — DP-Avatar Laplace noise can produce zero denominator
- **Status:** OPEN
- **Severity:** Low
- **File:** `packages/server/src/privacy/dp-avatar.ts` (line 83)
- **Finding:** `const u = rng() - 0.5; const noise = -scale * Math.sign(u) * Math.log(1 - 2 * Math.abs(u))`. If `rng()` returns exactly 0.5, then `u = 0`, `Math.abs(u) = 0`, `1 - 2*0 = 1`, `Math.log(1) = 0`, noise = 0. This is fine. If `rng()` returns exactly 0 or 1, then `|u| = 0.5`, `1 - 2*0.5 = 0`, `Math.log(0) = -Infinity`, noise = Infinity. xorshift32 can produce 0, which triggers this.
- **Fix:** Clamp `u` to prevent the degenerate case: `const u = Math.max(-0.4999, Math.min(0.4999, rng() - 0.5))`.

### CHK-BACKEND-0018 — Consent GET endpoint returns all historical consents, not latest
- **Status:** OPEN
- **Severity:** Low
- **File:** `packages/server/src/api/consent.ts` (lines 49-61)
- **Finding:** The GET endpoint returns `findMany` with `orderBy: { grantedAt: 'desc' }` and filters `revokedAt: null`. If duplicate un-revoked records exist (see CHK-BACKEND-0006), this returns multiple entries per consent type, which is confusing for API consumers.
- **Fix:** After fixing the duplicate issue, add `distinct: ['consentType']` to return only the latest per type.

### CHK-BACKEND-0019 — No rate limiting on consent API endpoints
- **Status:** OPEN
- **Severity:** Low
- **File:** `packages/server/src/api/consent.ts`
- **Finding:** The consent endpoints have no rate limiting. An attacker could spam POST/DELETE to create millions of consent records (audit trail bloat) or rapidly toggle consent to create confusing audit trails.
- **Fix:** Apply the existing `rate-limit` middleware from `packages/server/src/middleware/rate-limit.ts`.

### CHK-BACKEND-0020 — Subscription cancellation webhook is a no-op
- **Status:** OPEN
- **Severity:** Medium
- **File:** `packages/server/src/billing/stripe-integration.ts` (lines 149-152)
- **Finding:** The `customer.subscription.deleted` webhook case returns `{ event: 'subscription_cancelled', orgId }` but performs no action. The organization is not downgraded, no email is sent, and no billing event is logged. The org retains its current plan indefinitely after cancellation.
- **Fix:** Implement plan downgrade to free tier, send confirmation email, and emit a billing event.

---

## Summary

| Category | Total | Critical | High | Medium | Low |
|----------|-------|----------|------|--------|-----|
| QA UI (1971-2000) | 30 | 0 | 2 | 8 | 19 |
| Backend (0001-0020) | 20 | 5 | 3 | 7 | 5 |
| **Total** | **50** | **5** | **5** | **15** | **24** |

### Critical Items Requiring Immediate Action
1. **CHK-BACKEND-0010** — `deletedAt` field missing from Prisma schema breaks retention cron entirely
2. **CHK-BACKEND-0001** — No email notification service exists
3. **CHK-BACKEND-0004** — No GDPR data portability implementation
4. **CHK-BACKEND-0008** — Payment failure is a no-op (revenue leakage)
5. **CHK-BACKEND-0009** — No dunning/grace period model

### High-Priority Items
1. **CHK-QA-1991** — Likeness evaluator silently returns random scores when inference is down
2. **CHK-QA-1986** — No error boundary around Three.js Canvas
3. **CHK-BACKEND-0003** — Mesh validation tools are schema-only, no execution code
4. **CHK-BACKEND-0005** — No biometric consent type for facial data processing
5. **CHK-BACKEND-0011** — Erasure handler deletes entire org's API keys
