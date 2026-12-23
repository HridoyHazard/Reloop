# ReLoop Tech Parts Exchange and Marketplace — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a working ReLoop-owned parts exchange and a peer-to-peer used-parts marketplace to the existing repair site, with accounts, real photo uploads, server-authoritative pricing, Stripe test-mode payments and admin moderation.

**Architecture:** The existing Vite + React + TypeScript client and Express API are extended, not replaced. New MongoDB collections live in a separate `reloop` database behind a generic store adapter that has a Mongo implementation and an in-memory implementation, so the whole API is testable without a database. Pure pricing and valuation rules live in `shared/` and are imported by both sides. Uploads are validated in memory, then written byte-identically to a git-ignored directory and served through an access-checked route.

**Tech Stack:** Existing Node 26 / React 19 / Vite 8 / Express 5 / Zod 3 / MongoDB 7 stack, plus `@node-rs/argon2`, `multer`, `stripe`, `image-size`. Tests use Vitest, Supertest, Testing Library and Playwright with installed Edge.

**Spec:** `docs/superpowers/specs/2026-12-20-parts-exchange-marketplace-design.md`

**Execution note:** The user approved the design decisions in conversation (GBP, Stripe test mode, ReLoop-owned exchange, self-hosted auth, local photo storage, collection + flat postage, ReLoop-held funds). Implementation proceeds on that basis; the risks in the spec's "Open risks" section are accepted unless the user objects.

## Global Constraints

- All money is integer pence, GBP. The server recomputes every total; client-supplied totals are ignored.
- Zod stays on 3.x and uses the existing `errorMap` / `required_error` style. Do not upgrade to 4.x.
- Every `_id` is a UUID string in both storage backends. No ObjectId conversion in domain code.
- `server/data/bookings.json`, the booking routes, repair pricing and the home hero must not change behaviour.
- Uploads accept JPEG, PNG or WebP only, validated by magic bytes; 8 MB per file; 6 per listing; 8 per trade-in; originals stored byte-identical.
- Descriptions render as text, never HTML. No `dangerouslySetInnerHTML` in new code.
- Target viewports 375, 768, 1024, 1440 px. No horizontal scroll. Visible focus. 44 px targets. 4.5:1 body contrast. `prefers-reduced-motion` respected.
- Every error state offers a recovery action; every empty state offers a next step.
- New environment variables are documented in `.env.example` with empty values and added to `.env` locally. `server/uploads/` is git-ignored.
- Existing tests must stay green. The "Repairs & prices" nav label is unchanged.

## Review Focus

- Tampered `pricePence`, `totalPence`, `payablePence`, `appliedCreditPence` or `status` in a request must not change stored state.
- A trade-in cannot be approved without an admin assessment, and cannot be paid twice.
- A listing cannot publish without an image; a sold listing cannot be edited.
- Cross-user access to trade-ins, private images, orders, notifications and draft listings returns `404`.
- Stripe webhook replay is idempotent; unsigned payloads are rejected.
- Gallery works with one image, a broken image and an extreme aspect ratio.
- 375 px with long title, long brand and five condition chips does not overflow.

---

### Task 1: Shared domain rules — valuation and pricing

**Files:** `shared/valuation.js`, `shared/valuation.test.js`, `shared/parts-pricing.js`, `shared/parts-pricing.test.js`, `shared/marketplace-pricing.js`, `shared/marketplace-pricing.test.js`, `shared/parts.json`, `shared/parts-validation.js`

- [ ] Write failing tests for `estimateTradeInValue`: each category base, each condition multiplier, each age band boundary (12/13, 24/25, 36/37 months), brand factors, rounding to whole pounds, the 60%-of-part-price cap, and the zero floor.
- [ ] Write failing tests for `calculateExchange`: credit capped at part price, unused credit reported, zero payable when credit exceeds price, service fee and postage added, and rejection of negative or non-integer inputs.
- [ ] Write failing tests for `calculateOrderTotal`: collection total equals item price, postage adds 349, currency is GBP, and non-integer input throws.
- [ ] Run `npm test -- shared/` and confirm RED.
- [ ] Implement the three modules as pure functions with no I/O, using integer pence throughout.
- [ ] Add `shared/parts.json` with 12–16 ReLoop parts across phones, laptops and tablets, priced £25–£420, each with slug, brand, model, condition, spec and stock.
- [ ] Add `shared/parts-validation.js` with Zod schemas for part, trade-in and listing payloads, reusing the existing message style.
- [ ] Re-run `npm test -- shared/` and confirm GREEN.

### Task 2: Store adapter and repositories

**Files:** `server/db/store.js`, `server/db/memory.js`, `server/db/mongo.js`, `server/db/index.js`, `server/db/indexes.js`, `server/db/store.contract.test.js`

- [ ] Write one contract test suite covering `insert`, `findById`, `findOne`, `findMany` with filter/sort/limit/skip, `update`, `delete`, `count`, and generated UUID ids.
- [ ] Run it against the memory adapter and confirm RED.
- [ ] Implement the memory adapter over `Map` instances with filter matching for equality, `$in`, `$gte`, `$lte`, `$ne` and text substring.
- [ ] Implement the Mongo adapter over the same interface, mapping each collection name to a `db.collection()` handle.
- [ ] Run the same contract suite against Mongo when `MONGODB_TEST_URI` is set; skip with a clear message otherwise.
- [ ] Add `ensureIndexes(db)` creating every index listed in the spec, idempotently.
- [ ] Add `createRepositories({ db })` returning named collections (`users`, `sessions`, `parts`, `tradeIns`, `listings`, `orders`, `images`, `reports`, `notifications`, `payments`, `auditLog`, `webhookEvents`).
- [ ] Re-run and confirm GREEN for both backends.

### Task 3: Authentication core

**Files:** `server/auth/password.js`, `server/auth/password.test.js`, `server/auth/sessions.js`, `server/auth/sessions.test.js`, `server/auth/csrf.js`, `server/auth/middleware.js`, `server/auth/middleware.test.js`

- [ ] Write failing tests for `hashPassword`/`verifyPassword`: round-trip success, wrong password failure, unique salt per hash, malformed hash returns false rather than throwing, and the 12-character minimum is enforced by the schema not the hasher.
- [ ] Write failing tests for session creation, lookup by token hash, expiry rejection, revocation on logout, and suspension invalidation.
- [ ] Write failing tests for CSRF: matching cookie and header pass, mismatch fails, missing header on a mutating request fails, safe methods are exempt, and a foreign `Origin` fails.
- [ ] Run `npm test -- server/auth` and confirm RED.
- [ ] Implement Argon2id hashing via `@node-rs/argon2` behind a single interface; if the native install fails, fall back to `node:crypto` scrypt with documented parameters and keep the same exported API.
- [ ] Implement opaque session tokens, SHA-256 storage, cookie helpers and 7-day expiry.
- [ ] Implement `requireAuth`, `requireAdmin`, `optionalAuth` and `csrfProtection` middleware.
- [ ] Re-run and confirm GREEN.

### Task 4: Auth API, rate limits and admin seeding

**Files:** `server/routes/auth.js`, `server/routes/auth.test.js`, `server/auth/seed-admin.js`, `scripts/create-admin.mjs`, `shared/auth-validation.js`

- [ ] Write failing integration tests for register (creates user, sets session cookie, `.ac.uk` marks `verified`, duplicate email returns `409`, weak password returns `422`), login (success, generic failure for wrong email and wrong password, suspended account refused), logout, `GET /api/auth/me` with and without a cookie, and password change requiring the current password.
- [ ] Write failing tests for rate limiting on login and register, and for CSRF rejection on `POST` without a token.
- [ ] Run `npm test -- server/routes/auth.test.js` and confirm RED.
- [ ] Implement the routes with explicit field allowlists and generic auth errors.
- [ ] Implement idempotent admin seeding from `ADMIN_EMAIL` / `ADMIN_PASSWORD`, plus `npm run admin:create`.
- [ ] Re-run and confirm GREEN.

### Task 5: Image upload pipeline

**Files:** `server/images/storage.js`, `server/images/storage.test.js`, `server/images/sniff.js`, `server/images/sniff.test.js`, `server/routes/images.js`, `server/routes/images.test.js`, `.gitignore`

- [ ] Write failing tests for magic-byte detection: valid JPEG, PNG and WebP buffers; a renamed `.png` that is really a JPEG; an SVG rejected; a GIF rejected; a HEIC rejected; a truncated buffer rejected.
- [ ] Write failing tests for storage: file written under a sharded UUID path, bytes identical to the input, metadata recorded, and the returned path never escaping the upload root.
- [ ] Write failing integration tests for `POST /api/images`: unauthenticated `401`, oversized `413`, too many files `422`, bad type `422`, success `201` with id and dimensions; `GET /api/images/:id` public vs private access; owner delete; delete refused while referenced.
- [ ] Run `npm test -- server/images server/routes/images.test.js` and confirm RED.
- [ ] Implement sniffing, `image-size` dimension reads, sharded writes, metadata insert and the serving route with correct `Cache-Control` and `nosniff`.
- [ ] Add `server/uploads/` to `.gitignore` and a `.gitkeep` note in the README.
- [ ] Re-run and confirm GREEN.

### Task 6: Exchange domain and API

**Files:** `server/domain/tradeins.js`, `server/domain/tradeins.test.js`, `server/routes/exchange.js`, `server/routes/exchange.test.js`

- [ ] Write failing tests for the trade-in state machine: `pending → under_review → approved → completed`, `under_review → rejected`, illegal jumps rejected, terminal states immutable, and every transition appending history and a notification.
- [ ] Write failing tests for assessment: approving without a value fails, approving recomputes the pricing snapshot from the stored part price, and a second approval is refused.
- [ ] Write failing integration tests for the exchange routes: public parts list and detail, estimate endpoint, authenticated create with 1–8 private images, owner-only read, cancel only while `pending`, checkout only when `approved` and `unpaid`, and admin-only assess/reject/complete.
- [ ] Write a tampering test proving a client-supplied `payablePence` is ignored.
- [ ] Run `npm test -- server/domain/tradeins server/routes/exchange.test.js` and confirm RED.
- [ ] Implement the domain module and routes; seed `parts` from `shared/parts.json` idempotently at boot.
- [ ] Re-run and confirm GREEN.

### Task 7: Marketplace domain and API

**Files:** `server/domain/listings.js`, `server/domain/listings.test.js`, `server/routes/market.js`, `server/routes/market.test.js`

- [ ] Write failing tests for listing rules: publish requires at least one image, price bounds enforced, sold listings are immutable, only the owner may edit or remove, and a removed listing disappears from public results.
- [ ] Write failing tests for filtering: category, brand, model, condition, min/max price, text query, three sort orders, and pagination metadata.
- [ ] Write failing integration tests for the market routes including cross-user `404`, report creation, and admin removal with a reason plus an audit entry.
- [ ] Run `npm test -- server/domain/listings server/routes/market.test.js` and confirm RED.
- [ ] Implement the domain module, filters and routes, including the facets endpoint.
- [ ] Re-run and confirm GREEN.

### Task 8: Orders, checkout and webhook

**Files:** `server/domain/orders.js`, `server/domain/orders.test.js`, `server/routes/orders.js`, `server/routes/orders.test.js`, `server/routes/stripe.js`, `server/routes/stripe.test.js`, `server/payments/stripe.js`

- [ ] Write failing tests for order creation: total recomputed from the stored listing, postage address required for postage, seller cannot buy their own listing, a reserved listing cannot be bought twice, and the listing becomes `reserved` atomically.
- [ ] Write failing tests for receipt confirmation: buyer-only, moves `paid → received → completed`, releases the payout, and writes a payment ledger entry.
- [ ] Write failing tests for the webhook: valid signature updates the order to `paid`, replayed event is a no-op, invalid signature returns `400`, and unknown event types are acknowledged without mutation.
- [ ] Write failing tests for recorded-payment fallback when `STRIPE_SECRET_KEY` is absent.
- [ ] Run `npm test -- server/domain/orders server/routes/orders.test.js server/routes/stripe.test.js` and confirm RED.
- [ ] Implement order domain, checkout session creation with a stubbed Stripe client in tests, the raw-body webhook route mounted before `express.json()`, and the fallback mode.
- [ ] Re-run and confirm GREEN.

### Task 9: Client foundation — API client, auth context, routes and navigation

**Files:** `src/lib/api.ts`, `src/lib/api-auth.ts`, `src/lib/auth.tsx`, `src/lib/money.ts`, `src/types.ts`, `src/App.tsx`, `src/components/SiteHeader.tsx`, `src/components/AccountMenu.tsx`, `src/components/SiteFooter.tsx`, `src/styles/marketplace.css`

- [ ] Extend `request()` with `credentials: 'include'`, CSRF header injection, and `ApiError` passthrough; keep existing booking functions untouched.
- [ ] Write failing tests for the auth context (loads `/api/auth/me`, exposes `user`, `isAdmin`, `signIn`, `signOut`, handles `401` as signed-out) and for `formatMoney`.
- [ ] Confirm RED, implement, confirm GREEN.
- [ ] Add routes for every page in the spec with lazy-loaded page components, and an `AdminRoute` guard that redirects non-admins.
- [ ] Update `SiteHeader` with **Exchange**, **Used parts** and an account button; raise the mobile breakpoint to 1100 px; update the footer links.
- [ ] Add `marketplace.css` with card, badge, gallery, filter and dashboard styles built from existing tokens.
- [ ] Run `npx tsc --noEmit` and `npm run lint`.

### Task 10: Shared marketplace components

**Files:** `src/components/parts/PhotoGallery.tsx`, `PhotoGallery.test.tsx`, `UploadField.tsx`, `UploadField.test.tsx`, `ConditionBadge.tsx`, `ListingCard.tsx`, `FilterBar.tsx`, `FilterBar.test.tsx`, `ExchangeSummary.tsx`, `ExchangeSummary.test.tsx`, `StatusTimeline.tsx`, `EmptyState.tsx`, `SkeletonCards.tsx`, `ConfirmDialog.tsx`

- [ ] Write failing tests for `PhotoGallery`: renders thumbnails, switches main image on click, arrow keys move selection, `aria-pressed` reflects the active thumbnail, a broken image falls back to the placeholder text "No real product photo available.", and the zoom dialog traps and restores focus.
- [ ] Write failing tests for `UploadField`: rejects oversize and wrong-type files with a specific message, shows previews, removes a file, and enforces the max count.
- [ ] Write failing tests for `FilterBar` (chips reflect state, clearing resets, result count announced) and `ExchangeSummary` (rows render part price, credit, fee, postage and total from props, never recomputes).
- [ ] Confirm RED, implement, confirm GREEN.
- [ ] Verify keyboard operation and 44 px targets manually.

### Task 11: Exchange pages

**Files:** `src/pages/exchange/ExchangeLandingPage.tsx`, `ExchangePartsPage.tsx`, `ExchangePartPage.tsx`, `ExchangeNewPage.tsx`, `ExchangeRequestPage.tsx`, `src/lib/exchange.ts`

- [ ] Build the landing page: how it works in four steps, a worked example with real numbers from the pricing module, featured parts, and the distinction from the used marketplace.
- [ ] Build the parts browser with category and brand filters, loading skeletons, empty state and error retry.
- [ ] Build the part detail page with the indicative valuation widget, full breakdown preview, and "Start exchange" that carries the part slug.
- [ ] Build the four-step trade-in form: old part details → photo upload (1–8, private) → handover, contact and address when postal → review with server-verified breakdown. Reuse `ErrorSummary` and `Field`; focus the error summary on failed submit.
- [ ] Build the request detail page with `StatusTimeline`, assessment outcome, rejection reason when rejected, and a pay-difference action when approved and unpaid.
- [ ] Confirm the flow works at 375 px with a long model name and a rejected request.

### Task 12: Marketplace pages

**Files:** `src/pages/market/MarketPage.tsx`, `ListingPage.tsx`, `ListingNewPage.tsx`, `ListingEditPage.tsx`, `src/lib/market.ts`

- [ ] Build the browse page with the filter bar, sort control, result count, pagination and a specific empty state.
- [ ] Build the listing detail page: gallery with zoom, condition, disclosed defects, compatibility, seller card, price panel with collection/postage choice, buy action, and report action.
- [ ] Build the create flow in four steps: part details → photos (1–6, public, with a plain statement that photos are public) → condition, price and defects → review and publish.
- [ ] Build the edit page reusing the same steps, blocked for sold listings with an explanation.
- [ ] Handle the Stripe redirect return page and the recorded-payment fallback panel.

### Task 13: Dashboard and admin console

**Files:** `src/pages/account/AccountLayout.tsx`, `AccountOverviewPage.tsx`, `AccountExchangesPage.tsx`, `AccountListingsPage.tsx`, `AccountPurchasesPage.tsx`, `AccountSalesPage.tsx`, `AccountHistoryPage.tsx`, `AccountPaymentsPage.tsx`, `AccountNotificationsPage.tsx`, `src/pages/admin/AdminLayout.tsx`, `AdminOverviewPage.tsx`, `AdminTradeInsPage.tsx`, `AdminTradeInPage.tsx`, `AdminListingsPage.tsx`, `AdminReportsPage.tsx`, `AdminOrdersPage.tsx`

- [ ] Build the account shell with tab navigation, counts from `/api/account/summary`, and signed-out handling.
- [ ] Build each dashboard tab with real data, empty states and status badges.
- [ ] Build the admin shell and the trade-in assessment page: photo review, old-part detail, indicative vs assessed value, notes, approve/reject with confirmation, and audit feedback.
- [ ] Build listing moderation with remove/restore plus reason, reports queue with resolve/dismiss, and an orders table showing payment and payout state.
- [ ] Verify non-admins cannot reach `/admin` and are redirected with a clear message.

### Task 14: Documentation, E2E and full verification

**Files:** `README.md`, `.env.example`, `docs/CREDITS.md` (unchanged), `design-system/reloop-tech/MASTER.md`, `src/e2e/marketplace.spec.ts`, `src/e2e/exchange.spec.ts`, `src/e2e/accessibility.spec.ts`, `src/e2e/responsive.spec.ts`, `docs/screenshots/*`

- [ ] Write a Playwright journey: register → publish a listing with a real fixture photo → sign in as admin → verify it appears → sign in as a second buyer → buy → confirm receipt → both dashboards show the order.
- [ ] Write a Playwright journey: submit a trade-in → admin assesses and approves → user pays the difference in recorded mode → request shows `completed`.
- [ ] Write a moderation journey: report a listing → admin removes it → public page 404s and the seller sees the reason.
- [ ] Extend the axe scan and the overflow checks to every new page at 375, 768, 1024 and 1440 px.
- [ ] Update `README.md` with the new architecture, collections, API surface, env vars, upload directory, Stripe test setup, admin seeding and prototype boundaries.
- [ ] Update `.env.example` with `MONGODB_APP_DB`, `SESSION_COOKIE_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PUBLIC_BASE_URL`, `UPLOAD_DIR` and `POSTAGE_PENCE`, all empty or safe defaults.
- [ ] Update `design-system/reloop-tech/MASTER.md` with the marketplace components and gallery rules.
- [ ] Capture refreshed screenshots of the exchange landing, marketplace browse, listing detail, trade-in form and dashboards.
- [ ] Run `npm run build`, `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run test:coverage` and `npm run test:e2e`; record pass counts and coverage.
- [ ] Confirm the repair booking flow, the manage-booking page and the hero photo test still pass unchanged.

## Manual verification checklist

- [ ] Signed-out visit to `/market` browses freely; "List a part" prompts sign-in and returns to the form after login.
- [ ] Uploading a renamed `.png` that is really a JPEG is accepted correctly; uploading an SVG is refused with a readable message.
- [ ] A trade-in submitted with a £0 estimate still requires admin assessment before any payable figure appears.
- [ ] Buying with postage requires an address; buying with collection does not.
- [ ] Removing a listing removes it from browse and returns `404` on direct navigation.
- [ ] The gallery zoom is fully keyboard-operable and returns focus to the thumbnail that opened it.
- [ ] Every new page passes axe with no serious or critical violations.
- [ ] No horizontal scroll at 375 px on any new page.
