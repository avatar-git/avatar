# Red Team Report — P1 Swarm Audit

**Auditor:** Red Team (adversarial review of Wave 0/1/2/3 swarm changes)
**Date:** 2026-03-30
**Scope:** All code added or modified by the swarm across packages/ml-core, packages/sdk, packages/server, apps/web, and configs/

---

## Severity Scale

| Rating | Meaning |
|--------|---------|
| **CRITICAL** | Data loss, security exploit, or production crash |
| **HIGH** | Incorrect runtime behavior, user-facing lie, or silent data corruption |
| **MEDIUM** | Fragile code that will break under real-world edge cases |
| **LOW** | Code quality, dead code, maintainability debt |

---

## Finding 1 — `crypto.subtle` unavailable on HTTP origins (CRITICAL)

**File:** `packages/sdk/src/model-store.ts:35`, `packages/sdk/src/client.ts:606`

`crypto.subtle` is **undefined** on non-secure origins (plain HTTP, file://, some WebView contexts). The `computeSHA256()` function calls `crypto.subtle.digest()` with no availability check. This will throw an unhandled `TypeError: Cannot read properties of undefined (reading 'digest')` in:

- Local development on `http://localhost` without HTTPS (some browsers)
- Capacitor/Cordova WebViews that do not expose SubtleCrypto
- Embedded iframes on HTTP pages

The `verifyModelIntegrity()` wrapper will propagate this crash, corrupting the entire model-loading pipeline. The `preload()` catch block will silently swallow it, but `storeModel` callers outside preload have no protection.

**Fix:** Guard with `if (typeof crypto !== 'undefined' && crypto.subtle)` or provide a fallback (e.g., skip integrity check with a warning, or use a JS SHA-256 polyfill).

---

## Finding 2 — `extractEulerAngles` lacks `Math.asin` clamping (MEDIUM)

**File:** `packages/ml-core/src/mediapipe/face-detector.ts:314`

```typescript
const pitch = Math.asin(-r12);
```

`Math.asin()` returns `NaN` if its argument is outside [-1, 1]. Floating-point arithmetic on the transformation matrix can produce values like -1.0000001 due to rounding. This causes `pitch` to become `NaN`, which propagates into `headRotation` in every detection result for extreme head poses (looking straight up/down).

**Fix:** Clamp: `Math.asin(Math.max(-1, Math.min(1, -r12)))`.

---

## Finding 3 — Product truth violations remain in 4 locations (HIGH)

The swarm's product-truth cleanup missed these hardcoded marketing claims:

| Location | Violation | Detail |
|----------|-----------|--------|
| `apps/web/public/manifest.json:4` | "photorealistic" | PWA manifest visible to app stores and browser UI |
| `apps/web/prisma/schema.prisma:9` | "98.5%" | Comment in schema, but schema files get committed to migrations and are visible to developers as source of truth |
| `apps/web/prisma/schema.prisma:165` | ">=98.5% target" | Enum comment implies a quality guarantee |
| `apps/web/src/components/stitch-designs/character-editor.html:202` | "Ultra Mode -- 98.5% Likeness" | Stitch design template displayed in editor |
| `apps/web/src/app/dashboard/page.tsx:204` | "99.2%" Success Rate | Hardcoded fake stat card on the dashboard |
| `apps/web/src/app/dashboard/page.tsx:216` | "98.9%" progress bar width | Hardcoded fake quota usage |
| `packages/server/src/pipeline/text-to-image.ts:48` | "photorealistic" prompt engineering | Instructs LLM to add "photorealistic" quality tags |

The dashboard page (lines 201-204) uses entirely fabricated statistics ("2,573 Avatars Created", "18.4K API Calls", "99.2% Success Rate") as placeholder data with no indication they are mocks. If this ships, it is a false representation to users.

---

## Finding 4 — SDK does not export `ModelIntegrityError` or `ManifestVersionError` (HIGH)

**File:** `packages/sdk/src/index.ts:6`

The SDK barrel export only re-exports `ModelStore`, `selectVariant`, and `detectCapabilities` from `model-store.ts`. The error classes `ModelIntegrityError` and `ManifestVersionError`, plus utility functions `computeSHA256`, `verifyModelIntegrity`, and `validateManifest`, are NOT exported.

Consumers cannot:
- `catch (e) { if (e instanceof ModelIntegrityError) { ... } }` -- the type is unreachable
- Validate manifests before passing them to the store
- Compute hashes for their own integrity checks

The swarm's own findings ledger (CHK-SDK-0019) identified this but it was never fixed.

---

## Finding 5 — MediaPipe WASM loaded from `@latest` tag (MEDIUM)

**File:** `packages/ml-core/src/mediapipe/face-detector.ts:43`

```typescript
"https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
```

Using `@latest` means any jsDelivr CDN update to the MediaPipe package can silently break the face detector in production. A breaking API change, a WASM ABI change, or even a temporary CDN outage for the latest version will crash the pipeline at runtime with no way to roll back without a code change.

**Fix:** Pin to a specific version (e.g., `@0.10.8`).

---

## Finding 6 — `dangerouslySetInnerHTML` in layout.tsx injects unescaped inline script (LOW)

**File:** `apps/web/src/app/layout.tsx:67`

The inline script uses `dangerouslySetInnerHTML` for service worker registration and locale detection. The content is a static string literal (not user-controlled), so there is no XSS vector today. However, this pattern is fragile -- any future edit that interpolates a variable (e.g., a config value or user preference) into this string would create an XSS hole. This should use Next.js `<Script>` component with `strategy="beforeInteractive"` instead.

---

## Finding 7 — Alert definitions claim instrumentation that may be inaccurate (MEDIUM)

**File:** `configs/ops/alert_definitions.json`

Three alerts are marked `"instrumented": true`:
1. `high_failure_rate` -- emitted by `reconstruct.ts` -- **VERIFIED**: `reconstruction_failed` counter exists.
2. `conform_timeout_rate` -- emitted by `unreal-worker.ts` -- **VERIFIED**: `conform_failed` counter exists.
3. `high_latency_reconstruction` -- emitted by `reconstruct.ts` -- **VERIFIED**: `reconstruction_duration_ms` histogram exists.

However, the alert definition for `high_failure_rate` uses `condition: "rate > 10%"` but the metric `reconstruction_failed` is a raw counter, not a rate. Computing a rate requires dividing by `reconstruction_started` (or total). If the alerting backend (Prometheus/Datadog) is not configured with the correct rate expression (`rate(reconstruction_failed) / rate(reconstruction_started)`), the alert will either never fire or fire on absolute count, not percentage. The config gives no indication of the denominator.

---

## Finding 8 — Confidence calculation is a dubious proxy (LOW)

**File:** `packages/ml-core/src/mediapipe/face-detector.ts:111-123`

The confidence score uses mean blendshape score as a "reliable proxy for detection confidence" (line 109). This is not a detection confidence -- blendshape scores represent expression intensity (e.g., how much the mouth is open), not how confident the detector is that a face exists. A neutral expression will produce low blendshape scores, yielding a low confidence value (~0.5-0.6) even for a perfect frontal detection. The comment and variable name are misleading. The fallback (line 120-122) divides landmark count by 468, which will always be 1.0 since MediaPipe returns exactly 468 landmarks or nothing.

This is documented as a known approximation, but downstream consumers may treat `confidence` as a real detection quality metric and make gating decisions on it.

---

## Finding 9 — `evaluation_modes.json` default change is safe but undocumented in migration path (LOW)

**File:** `configs/qa/evaluation_modes.json`

The default mode was changed from `shadow` to `hard_rules_only`. The `_note` field explains the rationale. This is correct -- `hard_rules_only` avoids the Mistral API dependency. However, any deployment that was previously running in `shadow` mode and relying on Mistral soft review logs for analytics will silently lose that data stream after this config update. There is no migration guide or deprecation warning.

---

## Finding 10 — `AvatarReveal` will crash if `result.processingTimeMs` is 0 or missing (LOW)

**File:** `apps/web/src/components/AvatarReveal.tsx:229`

```tsx
{(result.processingTimeMs / 1000).toFixed(1)}s
```

The `AvatarResult` type declares `processingTimeMs: number` (non-nullable), and the pipeline does set it. However, there are at least two code paths in `useAvatarPipeline.ts` (lines 1188, 1194) that set `processingTimeMs: 0`, which would display "0.0s" -- technically correct but a poor UX for mock/fallback paths. Not a crash, but a confusing display.

---

## Summary

| Severity | Count | Key Findings |
|----------|-------|--------------|
| CRITICAL | 1 | `crypto.subtle` unavailable on HTTP/WebView |
| HIGH | 2 | SDK missing error exports; product truth violations remain (4+ locations) |
| MEDIUM | 3 | `Math.asin` NaN; `@latest` CDN tag; alert rate denominator ambiguity |
| LOW | 4 | dangerouslySetInnerHTML fragility; dubious confidence proxy; config migration gap; 0ms display |

**Total: 10 findings, 1 critical, 2 high, 3 medium, 4 low.**

The swarm's product-truth sweep was incomplete. The dashboard page is shipping fabricated statistics. The SDK's error export gap was identified in the swarm's own findings but never remediated. The `crypto.subtle` issue is a real production crash on non-HTTPS contexts that the capacitor config in this repo suggests are in scope.
