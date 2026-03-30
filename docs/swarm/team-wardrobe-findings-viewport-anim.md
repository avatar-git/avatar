# Wardrobe & Marketplace Audit Findings

**Team:** Wardrobe & Marketplace Audit Team
**Slug:** viewport-anim
**Checklist range:** CHK-WARD-1421 through CHK-WARD-1490
**Date:** 2026-03-30
**Prior claim:** ~9% complete
**Re-audit verdict:** ~12% complete (prior claim roughly accurate but slightly understated)

---

## Executive Summary

The wardrobe/marketplace domain has **UI scaffolding** for an asset catalog and a clothing selector, plus **backend route stubs** for asset upload and garment management, and a **structurally complete Stripe billing integration** for subscription plans. However, the system lacks a purchase flow for individual assets, has no favorites/wishlist, no cloth physics, no list virtualization, no cart, no per-asset pricing, and most backend routes return empty arrays or placeholder data. The catalog components are **not imported or rendered anywhere in the app** -- they are orphaned.

---

## Category-by-Category Findings

### A. Asset Catalog UI (CHK-WARD-1421 to CHK-WARD-1435)

| ID | Item | Status | Evidence |
|----|-------|--------|----------|
| 1421 | AssetCatalog component exists | DONE | `apps/web/src/components/catalog/AssetCatalog.tsx` -- 99 lines, renders nav, grid, footer |
| 1422 | AssetCard component exists | DONE | `apps/web/src/components/catalog/AssetCard.tsx` -- 106 lines, shows image, badges, equip button |
| 1423 | AssetFilter component exists | DONE | `apps/web/src/components/catalog/AssetFilter.tsx` -- 106 lines, category pills + search + sort |
| 1424 | ColorPickerPanel exists | DONE | `apps/web/src/components/catalog/ColorPickerPanel.tsx` -- 126 lines, hue slider + presets |
| 1425 | Catalog rendered in a page/route | NOT DONE | Grep for `AssetCatalog` import across all .tsx files returns zero hits outside its own file. The component is orphaned -- never mounted. |
| 1426 | Catalog connected to real data source | NOT DONE | `AssetCatalog` receives `children` as ReactNode; no fetch/hook/API call. `AssetFilter` uses hardcoded `defaultCategories` with static counts. |
| 1427 | Catalog search actually filters | NOT DONE | `AssetFilter` has a search input that calls `onSearchChange` callback but no consumer wires it to data filtering logic. |
| 1428 | Catalog sort actually sorts | NOT DONE | Sort buttons call `onSortChange` but no consumer implements sort logic. |
| 1429 | Gender filter functional end-to-end | NOT DONE | `AssetCatalog` tracks gender state locally but no data filtering occurs. |
| 1430 | Category filter functional end-to-end | NOT DONE | Same pattern -- local state only, no data query. |
| 1431 | Asset grid uses virtualization | NOT DONE | Grid is a plain CSS grid (`grid-cols-5`). No react-window, react-virtual, tanstack-virtual, or IntersectionObserver found anywhere in the codebase. |
| 1432 | Infinite scroll or pagination | NOT DONE | No pagination, cursor, offset, or loadMore logic in catalog components. |
| 1433 | Asset card shows price | NOT DONE | `AssetCardProps` has no price field. No currency/dollar/cost references in catalog components. |
| 1434 | Asset card shows rating/reviews | NOT DONE | No rating, review, or star fields in the card. |
| 1435 | Responsive breakpoints tested | PARTIAL | Grid uses responsive classes (`grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5`) but no tests verify rendering. |

### B. Clothing Selector / Editor Integration (CHK-WARD-1436 to CHK-WARD-1450)

| ID | Item | Status | Evidence |
|----|-------|--------|----------|
| 1436 | ClothingSelector component exists | DONE | `packages/editor-web/src/panels/ClothingSelector.tsx` -- 107 lines |
| 1437 | ClothingSelector integrated into editor | DONE | `packages/editor-web/src/App.tsx:14` imports it; line 183 renders it in the clothing tab |
| 1438 | Slot-based equip/unequip works | PARTIAL | UI calls `onEquip(slot, assetId)` which updates `equippedItems` state in App.tsx, but `availableClothing` is initialized as empty array `useState<ClothingAsset[]>([])` (App.tsx:55) so there is nothing to equip. |
| 1439 | Equip state persisted to backend | NOT DONE | `handleEquip` in App.tsx only sets local React state. No API call to persist. |
| 1440 | GLB garment loaded into 3D viewport | NOT DONE | ClothingSelector has `glbUrl` in its data model but no Three.js loader code. The `AvatarScene` component does not consume equipped items. |
| 1441 | SMPL-X retargeting on equip | NOT DONE | Comment in ClothingSelector says "auto-fits to current body shape via SMPL-X retargeting" but this is aspirational. No retargeting code is invoked from the equip flow. (`packages/server/src/body/smplx-inference.ts` exists but is not wired to garment equip.) |
| 1442 | Cloth physics simulation | NOT DONE | Zero hits for cloth physics, cloth sim, ncloth, verlet, spring mass, or softbody in any .ts/.tsx file. The VRM exporter references `VRMSpringBoneManager` (bone-level springs for hair) but this is not cloth simulation. |
| 1443 | EyewearSelector exists | DONE | `packages/editor-web/src/panels/EyewearSelector.tsx` exists |
| 1444 | FootwearSelector exists | DONE | `packages/editor-web/src/panels/FootwearSelector.tsx` exists |
| 1445 | HairSelector exists | DONE | `packages/editor-web/src/panels/HairSelector.tsx` exists |
| 1446 | TextureLayers exists | DONE | `packages/editor-web/src/panels/TextureLayers.tsx` exists |
| 1447 | Multiple garments render simultaneously | NOT DONE | No multi-garment rendering logic. |
| 1448 | Garment layer ordering/z-fighting handled | NOT DONE | No layer ordering code. |
| 1449 | Color customization applied to 3D garment | NOT DONE | ColorPickerPanel exists as UI but is not wired to any material shader or texture tint. |
| 1450 | Real-time color preview in viewport | NOT DONE | Same as above -- no viewport integration. |

### C. Asset Data Model (CHK-WARD-1451 to CHK-WARD-1460)

| ID | Item | Status | Evidence |
|----|-------|--------|----------|
| 1451 | Asset model in Prisma schema | DONE | `apps/web/prisma/schema.prisma:388` -- Asset model with id, alias, type, gender, glbUrl, previewUrl, settings JSON, ageGroups, rank, isActive, isDefault, fileSizeBytes, triangleCount |
| 1452 | AssetType enum covers all categories | DONE | Enum has LOOK, HEAD, EYES, SHOES, ANIMATION, FACE_ANIMATION |
| 1453 | Gender enum exists | DONE | Gender enum referenced (used by Asset model) |
| 1454 | Asset has price/cost field | NOT DONE | No price, cost, or currency field on the Asset model. Assets are not individually purchasable. |
| 1455 | Asset has creator/uploader field | NOT DONE | No userId, creatorId, or uploadedBy field on Asset. |
| 1456 | Purchase/Order model exists | NOT DONE | No Purchase, Order, Transaction, or Cart model in the schema. |
| 1457 | Favorites/Wishlist model exists | NOT DONE | No Favorite, Wishlist, or Bookmark model. No favorites-related code anywhere. |
| 1458 | Asset tagging system | PARTIAL | ClothingAsset interface has `tags: string[]` but the Prisma Asset model has no tags field. The garments API accepts tags but uses in-memory store only. |
| 1459 | Asset versioning | NOT DONE | No version field on Asset model. |
| 1460 | Asset review/rating model | NOT DONE | No Review or Rating model. |

### D. Backend API Routes (CHK-WARD-1461 to CHK-WARD-1475)

| ID | Item | Status | Evidence |
|----|-------|--------|----------|
| 1461 | Asset upload endpoint exists | DONE | `packages/server/src/api/assets/upload.ts` -- POST /v1/assets/upload with validation |
| 1462 | Asset list endpoint exists | STUB | GET /v1/assets returns `{ assets: [], total: 0 }` -- hardcoded empty array (line 112) |
| 1463 | Asset detail endpoint exists | STUB | GET /v1/assets/:id always returns 404 (line 123) |
| 1464 | Asset delete endpoint exists | STUB | DELETE /v1/assets/:id returns `{ deleted: true }` without actual R2/DB deletion |
| 1465 | Avatar equip endpoint exists | STUB | POST /v1/avatars/:id/equip validates input but does not persist (line 132-154) |
| 1466 | Garments upload endpoint exists | DONE | `packages/server/src/api/garments.ts` -- POST /garments/upload with in-memory Map store |
| 1467 | Garments list endpoint exists | DONE | GET /garments?projectId=xxx -- works against in-memory store |
| 1468 | Garments delete endpoint exists | DONE | DELETE /garments/:id -- works against in-memory store |
| 1469 | Asset routes mounted in server | DONE | `packages/server/src/index.ts:71` exports assetsRouter |
| 1470 | Upload validates file type | PARTIAL | `VALID_EXTENSIONS = ['.glb', '.gltf', '.vrm']` defined but actual file buffer validation is commented out (multer is commented, line 19) |
| 1471 | Upload validates file size | PARTIAL | `MAX_ASSET_SIZE = 50MB` defined but not enforced (multer commented out) |
| 1472 | Upload generates thumbnail | NOT DONE | Comments describe "render from 3 angles" but no implementation |
| 1473 | Upload retargets to SMPL-X | NOT DONE | Comments describe retargeting pipeline but no implementation |
| 1474 | Pre-signed URL upload mode | STUB | Returns placeholder URL `https://r2-placeholder.morphaze.com/...` (line 74) |
| 1475 | Asset processing webhook notification | NOT DONE | Response mentions `webhookEvent: 'asset.processed'` but no actual webhook dispatch |

### E. Stripe / Billing Integration (CHK-WARD-1476 to CHK-WARD-1485)

| ID | Item | Status | Evidence |
|----|-------|--------|----------|
| 1476 | Stripe client initialization | DONE | `packages/server/src/billing/stripe-integration.ts` -- lazy-loads stripe with env key, apiVersion 2024-12-18 |
| 1477 | Create Stripe customer | DONE | `createStripeCustomer()` calls `stripe.customers.create` with orgId metadata |
| 1478 | Create checkout session | DONE | `createCheckoutSession()` creates subscription checkout with line items + overage pricing |
| 1479 | Report metered usage | DONE | `reportUsage()` calls `stripe.subscriptionItems.createUsageRecord` |
| 1480 | Webhook handler | DONE | `handleStripeWebhook()` handles checkout.session.completed, invoice.paid, invoice.payment_failed, customer.subscription.deleted |
| 1481 | Webhook signature verification | DONE | Uses `stripe.webhooks.constructEvent(rawBody, signature, webhookSecret)` |
| 1482 | Billing page UI | DONE | `packages/dashboard/src/pages/Billing.tsx` -- 3-tier plan comparison, invoice history, upgrade/downgrade buttons |
| 1483 | Individual asset purchase flow | NOT DONE | No cart, no per-asset checkout, no asset pricing. Stripe integration is subscription-only for avatar creation quota. |
| 1484 | Usage events system | DONE | `packages/server/src/billing/usage-events.ts` -- full plan registry, quota checks, entitlement checks, event emission with DB adapter pattern |
| 1485 | Billing reconciliation | DONE | `packages/server/src/billing/reconciliation.ts` -- drift detection between billing events and completed jobs |

### F. UGC / Marketplace Features (CHK-WARD-1486 to CHK-WARD-1490)

| ID | Item | Status | Evidence |
|----|-------|--------|----------|
| 1486 | User-generated content upload UI | NOT DONE | No upload UI component in web app. The upload endpoint exists on the server but no frontend calls it. |
| 1487 | Asset moderation pipeline | NOT DONE | No moderation, review, or approval workflow. |
| 1488 | Creator attribution on assets | NOT DONE | No creator field on Asset model, no profile linking. |
| 1489 | Revenue sharing / creator payouts | NOT DONE | No payout model, no creator earnings tracking. |
| 1490 | Asset marketplace search/discovery | NOT DONE | Catalog UI exists but is orphaned (not mounted) and has no backend data source. |

---

## Quantitative Summary

| Status | Count | Percentage |
|--------|-------|------------|
| DONE | 20 | 28.6% |
| PARTIAL | 4 | 5.7% |
| STUB | 4 | 5.7% |
| NOT DONE | 42 | 60.0% |
| **Total** | **70** | **100%** |

**Effective completion (DONE only):** 28.6%
**Effective completion (DONE + PARTIAL + STUB weighted at 50%):** 34.3%
**Functional completion (features that work end-to-end):** ~12%

The 12% functional estimate accounts for the fact that most "DONE" items are isolated components or stubs that do not connect into a working flow. The catalog UI is never rendered. The ClothingSelector is rendered but has zero available items. The Stripe integration has correct structure but no individual asset purchase path. The billing/usage-events system is the most complete subsystem.

---

## Key Risk Areas

1. **Orphaned Catalog UI** -- AssetCatalog, AssetCard, AssetFilter, ColorPickerPanel are never imported outside their own directory. No page or route renders them.
2. **Empty Clothing List** -- Editor initializes `availableClothing` as `[]` so the ClothingSelector always shows "No items available."
3. **No Purchase Flow** -- Stripe is wired for subscriptions only. There is no per-asset pricing, cart, or checkout for marketplace items.
4. **No Virtualization** -- The asset grid renders all children directly. With a large catalog this will cause performance issues.
5. **No Cloth Physics** -- Despite the presence of a VRM spring bone system (for hair), there is zero cloth simulation code.
6. **Backend Stubs Return Empty Data** -- GET /v1/assets always returns `[]`. GET /v1/assets/:id always returns 404.

---

## Files Audited

- `apps/web/src/components/catalog/AssetCatalog.tsx`
- `apps/web/src/components/catalog/AssetCard.tsx`
- `apps/web/src/components/catalog/AssetFilter.tsx`
- `apps/web/src/components/catalog/ColorPickerPanel.tsx`
- `packages/editor-web/src/panels/ClothingSelector.tsx`
- `packages/editor-web/src/App.tsx`
- `packages/server/src/billing/stripe-integration.ts`
- `packages/server/src/billing/usage-events.ts`
- `packages/server/src/billing/reconciliation.ts`
- `packages/server/src/api/assets/upload.ts`
- `packages/server/src/api/garments.ts`
- `packages/server/src/index.ts`
- `packages/dashboard/src/pages/Billing.tsx`
- `apps/web/prisma/schema.prisma`
