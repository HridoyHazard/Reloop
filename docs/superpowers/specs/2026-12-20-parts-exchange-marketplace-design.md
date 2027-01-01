# ReLoop Tech — Parts Exchange and Used-Parts Marketplace

**Date:** 20 December 2026  
**Status:** Design approved in principle; awaiting user sign-off on the risks in "Open risks" before implementation.  
**Extends:** `2026-12-17-reloop-tech-website-design.md` (the repair booking site).  
**Supersedes:** nothing. The repair booking flow is untouched.

## Intent

Add two related but separate things to the existing East London repair site:

1. **Exchange Parts** — ReLoop-owned upgrade parts. A student submits their old part with real photos, an admin inspects it and sets a trade-in value, and the student pays only the difference against a ReLoop part. One seller, one fulfilment path, one price authority: ReLoop.
2. **Buy / Sell Used Parts** — a peer-to-peer marketplace where students list their own old or unused parts with their own photos and their own price, and buyers browse, filter, compare and buy.

The point is to keep working parts in circulation instead of in a drawer, and to make an upgrade affordable by crediting what the student already owns. It is a real subsystem, not a UI mock: prices, totals, ownership and status transitions are all decided on the server and stored in MongoDB.

## Confirmed decisions

These were settled explicitly with the user and are binding for this build.

| Decision | Choice |
|---|---|
| Market and currency | East London / UK, GBP, integer pence |
| Payments | Stripe **test mode** (Checkout + webhook); no real money moves |
| Exchange ownership | ReLoop-owned stock; the customer trades in against a ReLoop part |
| Accounts | Self-hosted email + password, `HttpOnly` session cookies |
| Photo storage | Self-hosted on the app server, metadata in MongoDB |
| Fulfilment | Studio collection or flat-rate tracked UK postage |
| Seller payout | ReLoop is merchant of record; seller is paid after buyer confirms receipt |

## Goals

- Let a student value an old part, see a ReLoop upgrade, and understand the exact difference they would pay before committing.
- Let a student list a used part with genuine photos in under five minutes, and edit or withdraw it later.
- Let a buyer find a part by category, brand, model, condition and price, inspect real photos at full size, and buy it.
- Give both sides a dashboard that answers "what is happening with my thing?" without emailing support.
- Give admins a queue to assess trade-ins, set values, moderate listings and resolve reports.
- Never show a stock photo or a generated image as if it were a real part.
- Keep every price, fee and total authoritative on the server.
- Meet WCAG 2.2 AA on every new page, at 320/375/390/768/820/1024/1280/1440 px.

## Non-goals

- Live payments, real payouts, KYC, Stripe Connect onboarding or dispute handling.
- Real email delivery (verification, password reset, notifications are in-app only).
- Courier label generation, tracking integration or returns logistics.
- Auction/bidding, offers/negotiation, saved searches, reviews or ratings.
- Native apps, push notifications, or real-time chat between buyer and seller.
- Migrating existing bookings from JSON to MongoDB. The booking store stays exactly as it is.

## Anti-goals

- Substituting stock or AI imagery for a seller's real photo, ever.
- Showing a client-supplied total, discount or trade-in value as authoritative.
- Letting a seller edit a listing after it is sold, or edit someone else's listing.
- Letting a trade-in skip from `pending` to `approved` without an admin assessment.
- Presenting the indicative valuation as a guaranteed offer.
- Making the marketplace look like a different website from the repair side.

## Constraints and assumptions

- **Runtime:** Node 26, npm 11, Windows development machine. Existing Vite 8 / React 19 / Express 5 / MongoDB 7 stack.
- **Zod stays on 3.x.** New schemas use the existing `errorMap` / `required_error` style. The open `zod <4.6.6` advisory is not fixed by this work and must not be "fixed" with a breaking 4.x jump.
- **Database:** a new database `reloop` (override with `MONGODB_APP_DB`), separate from the existing `design-system` database. `server/mongo.js` keeps its current default and gains a second accessor.
- **Storage:** `server/uploads/` by default, override with `UPLOAD_DIR`. Must be git-ignored and backed up separately from the database.
- **Money:** all amounts are integer pence. `formatGBP` from `shared/pricing.js` is reused for display.
- **Flat postage:** £3.49 (349 pence) tracked, applied to marketplace orders and postal exchange returns.
- **Exchange service fee:** £0.00 by default, defined as a server constant so the breakdown line exists and a business decision is a one-line change.
- **Listing price bounds:** £1.00–£2,000.00. **Exchange part price bounds:** £5.00–£2,000.00.
- **Images:** JPEG, PNG or WebP only; 8 MB per file; 6 per listing; 8 per trade-in. Originals are stored byte-identical.
- **Existing behaviour is frozen:** booking routes, `bookings.json`, pricing for repairs, the home hero photo and all current copy stay as they are.

## Approaches considered

1. **Extend the JSON booking store to hold parts, listings and orders (rejected).** The store reads everything into memory at boot and rewrites the whole file on each mutation. That is fine for a few dozen bookings; it is wrong for listings with filters, image references, order state and concurrent buyer/seller writes.
2. **Reuse the `design-system` database for marketplace collections (rejected).** Design tokens are a published artifact with their own seeding script. Mixing transactional user data into it couples a design pipeline to a marketplace and makes both harder to reset.
3. **Separate `reloop` database, generic store adapter, repository layer (chosen).** One adapter interface with a Mongo implementation and an in-memory implementation lets the whole API be tested without a database, while production uses MongoDB. The same API contract tests run against both.
4. **Third-party auth or image hosting (rejected).** Both add a dependency, a CSP change and an external account for a prototype that already has Express, MongoDB and a filesystem.

## Domain model

Database `reloop`. Every `_id` is a UUID string in both backends, so the memory and Mongo implementations behave identically and no ObjectId conversion leaks into domain code.

### `users`
| Field | Type | Notes |
|---|---|---|
| `_id` | string | UUID |
| `email` | string | lowercase, unique index |
| `passwordHash` | string | encoded hash + params |
| `displayName` | string | 2–60 chars |
| `role` | `student` \| `admin` | default `student` |
| `status` | `active` \| `suspended` | default `active` |
| `studentStatus` | `not-student` \| `verified` \| `pending-id-check` | `.ac.uk` → `verified` |
| `phone` | string \| null | optional, needed for postage |
| `createdAt`, `updatedAt`, `lastLoginAt` | ISO string | |

### `sessions`
| Field | Type | Notes |
|---|---|---|
| `_id` | string | UUID |
| `tokenHash` | string | SHA-256 of the cookie value; unique index |
| `userId` | string | |
| `createdAt`, `expiresAt`, `lastSeenAt` | ISO string | TTL index on `expiresAt`, 7-day lifetime |

### `parts` (ReLoop-owned exchange stock)
`_id`, `slug` (unique), `category` (`phone` \| `laptop` \| `tablet` \| `other`), `brand`, `model`, `title`, `condition` (`new` \| `refurbished`), `spec`, `pricePence`, `stock`, `active`, `imageIds[]`, `createdAt`, `updatedAt`.

Seeded from `shared/parts.json` on first boot, idempotent by `slug`.

### `tradeIns` (exchange requests)
| Field | Type | Notes |
|---|---|---|
| `_id`, `reference` | string | `EX-XXXXXXXX`, unique |
| `userId` | string | owner |
| `partId`, `partSlug` | string | target ReLoop part |
| `oldPart` | object | `category`, `brand`, `model`, `condition`, `ageMonths`, `specs`, `defects` |
| `imageIds[]` | string[] | 1–8, private |
| `contact` | object | `name`, `email`, `phone` |
| `fulfilment` | `collection` \| `postage` | |
| `address` | object \| null | required when `postage` |
| `estimatePence` | number | indicative only, stored at submission |
| `valuation` | object \| null | `assessedValuePence`, `assessedBy`, `assessedAt`, `notes`, `rejectionReason` |
| `pricing` | object | snapshot: `partPricePence`, `appliedCreditPence`, `serviceFeePence`, `postagePence`, `payablePence`, `currency`, `unusedCreditPence` |
| `status` | `pending` \| `under_review` \| `approved` \| `rejected` \| `completed` | |
| `payment` | object | `status`, `provider`, `sessionId`, `paidAt` |
| `history[]` | array | `{ status, at, by, note }` |
| `createdAt`, `updatedAt` | ISO string | |

### `listings` (peer-to-peer)
| Field | Type | Notes |
|---|---|---|
| `_id`, `sellerId` | string | |
| `title`, `description`, `defects`, `compatibility` | string | plain text, never HTML |
| `category`, `brand`, `model` | string | |
| `condition` | `like-new` \| `good` \| `fair` \| `for-parts` | |
| `pricePence` | number | seller-set, validated bounds |
| `imageIds[]` | string[] | 1–6, public |
| `status` | `draft` \| `active` \| `reserved` \| `sold` \| `removed` | |
| `moderation` | object | `state` (`none` \| `flagged` \| `removed`), `reason`, `by`, `at` |
| `views` | number | incremented on detail view |
| `createdAt`, `updatedAt`, `publishedAt` | ISO string | |

A listing cannot reach `active` without at least one image. Editing a `sold` listing is rejected.

### `orders`
| Field | Type | Notes |
|---|---|---|
| `_id`, `reference` | string | `OR-XXXXXXXX`, unique |
| `listingId`, `buyerId`, `sellerId` | string | |
| `item` | object | snapshot: `title`, `pricePence`, `condition`, `imageId` |
| `amount` | object | `itemPence`, `postagePence`, `totalPence`, `currency` |
| `fulfilment` | `collection` \| `postage` | |
| `address` | object \| null | required for postage |
| `status` | `pending_payment` \| `paid` \| `dispatched` \| `received` \| `completed` \| `cancelled` \| `refunded` \| `disputed` | |
| `payment` | object | `provider`, `sessionId`, `paymentIntentId`, `status`, `paidAt` |
| `payout` | object | `status` (`held` \| `released` \| `void`), `amountPence`, `releasedAt` |
| `history[]` | array | status transitions |
| `createdAt`, `updatedAt` | ISO string | |

### Supporting collections
- `images` — `_id`, `ownerId`, `purpose` (`listing` \| `tradein`), `visibility` (`public` \| `private`), `filename`, `mime`, `bytes`, `sha256`, `width`, `height`, `createdAt`.
- `reports` — `_id`, `targetType` (`listing` \| `user`), `targetId`, `reporterId`, `reason`, `details`, `status` (`open` \| `actioned` \| `dismissed`), `createdAt`, `resolvedBy`, `resolvedAt`, `resolution`.
- `notifications` — `_id`, `userId`, `type`, `title`, `body`, `link`, `readAt`, `createdAt`.
- `payments` — append-only ledger: `_id`, `subjectType` (`order` \| `tradeIn`), `subjectId`, `provider`, `sessionId`, `eventId`, `amountPence`, `currency`, `status`, `createdAt`.
- `auditLog` — `_id`, `actorId`, `action`, `targetType`, `targetId`, `summary`, `at`.
- `webhookEvents` — `_id`, `eventId` (unique), `type`, `receivedAt`. Used for idempotency.

### Indexes
`users.email` unique; `sessions.tokenHash` unique; `sessions.expiresAt` TTL; `parts.slug` unique; `tradeIns.reference` unique + `tradeIns.userId`; `tradeIns.status`; `listings` compound `{ status, category, pricePence }` plus `{ sellerId, createdAt }` and a text index on `title`/`description`/`brand`/`model`; `orders.reference` unique + `{ buyerId, createdAt }` + `{ sellerId, createdAt }`; `reports.status`; `notifications.{ userId, createdAt }`; `webhookEvents.eventId` unique.

## Money and pricing authority

Two pure modules in `shared/`, tested directly, imported by both client and server.

**`shared/valuation.js`** — indicative trade-in estimate:

```
base        = { phone: 6000, tablet: 4500, laptop: 9000, other: 3000 }[category]
condition   = { 'like-new': 1.0, good: 0.75, fair: 0.45, 'for-parts': 0.15 }[condition]
age         = ageMonths <= 12 ? 1.0 : ageMonths <= 24 ? 0.8 : ageMonths <= 36 ? 0.6 : 0.4
brand       = { apple: 1.15, samsung: 1.0, google: 1.0 }[brand] ?? 0.9
estimate    = round100(base * condition * age * brand)
```

Capped at 60% of the target part price, floored at 0. Always labelled "indicative — confirmed after inspection". The client may call this to show a live estimate; the server calls it again and stores its own result. A client-supplied estimate is never trusted.

**`shared/parts-pricing.js`** — exchange breakdown:

```
appliedCreditPence = min(tradeInValuePence, partPricePence)
unusedCreditPence  = max(0, tradeInValuePence - partPricePence)
payablePence       = max(0, partPricePence - appliedCreditPence) + serviceFeePence + postagePence
```

**`shared/marketplace-pricing.js`** — order total:

```
totalPence = listing.pricePence + (fulfilment === 'postage' ? POSTAGE_PENCE : 0)
```

Server recomputes from the stored listing, never from the request body. The client displays the server's numbers after each mutation; optimistic local totals are display-only.

## Authentication and authorization

- **Password hashing:** Argon2id (`m=19456, t=2, p=1`) via `@node-rs/argon2`, which ships prebuilt Windows binaries. Wrapped in `server/auth/password.js` behind `hashPassword` / `verifyPassword` so a fallback to `node:crypto` scrypt is a one-file change if the native module fails to install.
- **Sessions:** opaque 32-byte token in a `reloop_session` cookie (`HttpOnly`, `Secure` in production, `SameSite=Lax`, `Path=/`). Only the SHA-256 hash is stored. 7-day absolute lifetime; no sliding renewal.
- **CSRF:** double-submit. A `reloop_csrf` cookie readable by JS is echoed in an `X-CSRF-Token` header on every mutating request, plus an `Origin` allowlist check. `SameSite=Lax` is the second layer.
- **Roles:** `student` and `admin`. Browsing is public. Creating a listing, submitting a trade-in, buying, and every dashboard page requires a session. Admin routes require `role === 'admin'` and are additionally rate-limited.
- **Admin seeding:** `ADMIN_EMAIL` + `ADMIN_PASSWORD` create or promote one admin idempotently at boot. A `npm run admin:create` script covers later additions.
- **Password policy:** 12–200 characters, no composition rules, rejected against a small embedded common-password list.
- **Enumeration:** login returns one generic message for wrong email and wrong password. Registration necessarily reveals that an email is taken; this is documented rather than hidden.
- **Suspension:** `status: 'suspended'` blocks login and invalidates existing sessions on next request.

## Image pipeline

1. `POST /api/images` (authenticated, `multipart/form-data`) accepts one file per request.
2. `multer` memory storage with an 8 MB cap; the buffer is never written before validation.
3. Type is decided by **magic bytes**, not the declared MIME or filename: JPEG `FF D8 FF`, PNG `89 50 4E 47`, WebP `RIFF....WEBP`. SVG, GIF and HEIC are rejected with a specific message.
4. Dimensions are read from the header (`image-size`) and stored so the UI can reserve aspect-ratio space and avoid layout shift.
5. The file is written to `UPLOAD_DIR/<first-2-of-uuid>/<uuid>.<ext>` and the bytes are left **byte-identical** — no re-encode, no metadata stripping, no resize.
6. `GET /api/images/:id` serves the file with the stored MIME, `X-Content-Type-Options: nosniff`, `Content-Disposition: inline`, and `Cache-Control: public, max-age=31536000, immutable` for public images or `private, no-store` for trade-in images. Private images are served only to the owner or an admin.
7. Listing images are `public` from upload; the upload UI states that plainly. Trade-in images are `private`.
8. Deleting an image is allowed only for the owner and only while no listing or trade-in references it.

**EXIF and location data:** because the brief requires originals to be preserved unaltered, GPS metadata is *not* stripped. This is a deliberate, documented trade-off and is raised in "Open risks".

## Payments

- `stripe` npm package, `STRIPE_SECRET_KEY=sk_test_…`, `STRIPE_WEBHOOK_SECRET`.
- `POST /api/orders` and `POST /api/exchange/requests/:id/checkout` create a Checkout Session with server-computed amounts, then return the redirect URL.
- `POST /api/stripe/webhook` is mounted with `express.raw({ type: 'application/json' })` **before** `express.json()`. The signature is verified, the event id is recorded in `webhookEvents` for idempotency, and the order or trade-in is updated in one logical step.
- Checkout is a full-page redirect, so no CSP change is needed (`img-src` and `connect-src` stay `'self'`).
- **Fallback mode:** if `STRIPE_SECRET_KEY` is absent, the server returns `payments: { mode: 'recorded' }` and exposes an admin "mark as paid" action. The UI labels this state clearly instead of pretending a card was charged. This keeps tests, offline demos and CI working.
- Payout is a record, not a transfer: `payout.status` moves `held` → `released` when the buyer confirms receipt, and the amount is written to the `payments` ledger.

## Status machines

**Trade-in**

```
pending ──(admin opens)──▶ under_review ──(admin approves + sets value)──▶ approved ──(handover)──▶ completed
                                     └──(admin rejects + reason)──▶ rejected
```

Payment is a sub-state of `approved`: `unpaid` → `pending` → `paid`. `rejected` and `completed` are terminal.

**Order**

```
pending_payment ──▶ paid ──▶ dispatched ──▶ received ──▶ completed
        └──▶ cancelled          └──▶ disputed ──▶ refunded
```

**Listing**

```
draft ──▶ active ──▶ reserved ──▶ sold
  └──▶ removed (owner or admin)
active ──▶ flagged ──▶ removed (admin) | active (restored)
```

Every transition writes a `history` entry with actor, timestamp and optional note, and emits a `notification` for the affected user.

## Pages and routes

### Public
| Route | Purpose |
|---|---|
| `/exchange` | Landing: how exchange works, worked example, featured ReLoop parts, CTA |
| `/exchange/parts` | Browse ReLoop stock with category/brand filters |
| `/exchange/parts/:slug` | Part detail, indicative valuation widget, full breakdown preview |
| `/market` | Browse used listings with filters, sort and pagination |
| `/market/:id` | Listing detail with photo gallery, seller info, buy panel |
| `/login`, `/register` | Account entry |

### Authenticated
| Route | Purpose |
|---|---|
| `/exchange/new?part=` | Four-step trade-in: old part → photos → handover & contact → review |
| `/market/new` | Four-step listing: part details → photos → price & condition → review |
| `/market/:id/edit` | Edit an owned listing |
| `/account` | Dashboard overview |
| `/account/exchanges` | My exchange requests |
| `/account/exchanges/:id` | Request detail, timeline, payment |
| `/account/listings` | My listings with status |
| `/account/purchases` | Orders as buyer |
| `/account/sales` | Orders as seller, payout state |
| `/account/history` | Exchange history (completed/rejected) |
| `/account/payments` | Payment ledger for this user |
| `/account/notifications` | Notifications, mark read |

### Admin
| Route | Purpose |
|---|---|
| `/admin` | Overview counts |
| `/admin/trade-ins` | Assessment queue with status filter |
| `/admin/trade-ins/:id` | Photos, old-part detail, valuation form, approve/reject |
| `/admin/listings` | Moderation table, remove/restore |
| `/admin/reports` | Reported listings and users |
| `/admin/orders` | Orders, payment and payout state |

Navigation gains **Exchange** and **Used parts** between "Repairs & prices" and "How it works", plus an account button (sign in, or a menu with dashboard and sign out). The existing "Repairs & prices" label is unchanged so the current E2E selectors keep working. The mobile-menu breakpoint rises from 920 px to 1100 px to fit six items, and the 1024 px overflow check is re-run.

## API contract

All responses use the existing envelope: `{ data }` on success, `{ error: { code, message, details? } }` on failure. Validation failures are `422`, unauthenticated `401`, unauthorised `403`, not found `404`, state conflicts `409`, rate limits `429`.

**Auth** — `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/password`.

**Exchange** — `GET /api/exchange/parts`, `GET /api/exchange/parts/:slug`, `POST /api/exchange/estimates`, `POST /api/exchange/requests`, `GET /api/exchange/requests`, `GET /api/exchange/requests/:id`, `POST /api/exchange/requests/:id/cancel`, `POST /api/exchange/requests/:id/checkout`.

**Marketplace** — `GET /api/market/listings`, `GET /api/market/listings/:id`, `GET /api/market/listings/mine`, `GET /api/market/filters`, `POST /api/market/listings`, `PATCH /api/market/listings/:id`, `DELETE /api/market/listings/:id`, `POST /api/market/listings/:id/report`.

**Orders** — `POST /api/orders`, `GET /api/orders?role=buyer|seller`, `GET /api/orders/:id`, `POST /api/orders/:id/received`, `POST /api/orders/:id/cancel`, `POST /api/stripe/webhook`.

**Images** — `POST /api/images`, `GET /api/images/:id`, `DELETE /api/images/:id`.

**Account** — `GET /api/account/summary`, `GET /api/notifications`, `POST /api/notifications/:id/read`, `POST /api/notifications/read-all`.

**Admin** — `GET /api/admin/trade-ins`, `POST /api/admin/trade-ins/:id/assess`, `POST /api/admin/trade-ins/:id/reject`, `POST /api/admin/trade-ins/:id/complete`, `GET /api/admin/listings`, `POST /api/admin/listings/:id/remove`, `POST /api/admin/listings/:id/restore`, `GET /api/admin/reports`, `POST /api/admin/reports/:id/resolve`, `GET /api/admin/orders`, `GET /api/admin/audit`.

`GET /api/market/listings` accepts `category`, `brand`, `model`, `condition`, `minPrice`, `maxPrice`, `q`, `sort` (`newest` \| `price-asc` \| `price-desc`), `page` (1-based) and returns `meta: { total, page, perPage, totalPages }`.

## UI and UX direction

The marketplace must feel like the same site, not a bolted-on shop.

- **Same system:** cream `#F6F2E8` and paper `#FCFAF5` surfaces, forest `#0B4A3B` panels, lime `#D8F25A` reserved for a single primary action per view, Fraunces for headings and prices, Manrope for everything else. No new palette.
- **Ticket language continues:** the itemised breakdown is a dashed-stub ticket like the existing estimate card, with part price, credit, fee, postage and total as rows and the payable figure in large Fraunces.
- **Two clear entry points:** the header separates **Exchange** (trade in, upgrade) from **Used parts** (buy and sell). The home page gains one band that explains the difference in two sentences and links to both.
- **Cards:** listing cards show the real photo at a fixed 4:3 ratio, condition badge, price, brand/model and seller display name. Condition is a text badge, never colour alone.
- **Gallery:** main image plus thumbnail strip, arrow-key navigation, counter, and a zoom view in a `<dialog>` with focus trap and restore. Broken or missing images fall back to a drawn placeholder reading "No real product photo available."
- **Filters:** a sticky filter bar on desktop, a collapsible filter panel with an accessible disclosure button on mobile. Active filters appear as removable chips and the result count is announced via `aria-live="polite"`.
- **Empty, loading, error:** skeletons for cards and gallery; a specific empty state per filter ("No used parts match those filters — clear filters"); retry actions on network failure; a confirmation dialog before deleting a listing or cancelling an exchange.
- **Motion:** 180–240 ms fades and lifts, disabled under `prefers-reduced-motion`.

## Accessibility

- Every new form reuses `ErrorSummary` (focusable, links to fields) and `Field` (label, hint, inline error, `aria-describedby`).
- Multi-step flows announce step changes and keep a visible step indicator with text labels, not dots alone.
- Gallery thumbnails are real buttons with `aria-pressed`; the zoom dialog traps focus and restores it on close.
- Status is always text plus icon; `ConditionBadge` and order status never rely on colour.
- Focus rings are visible on every interactive element; touch targets are at least 44 px.
- Contrast meets 4.5:1 for body text and 3:1 for large text and UI borders. Lime is only used as a background behind ink text.
- Axe scans run on every new page in the existing Playwright suite; overflow checks run at 320, 375, 390, 768, 820, 1024, 1280 and 1440 px (later responsive hardening also covers short-landscape 667×375 and 844×390 booking and photo-zoom flows).

## Security

- Server recomputes every amount; request bodies carrying totals are ignored or rejected.
- Ownership is checked on every read and write of a trade-in, listing, order, image and notification — not inferred from the UI.
- Uploads are validated by magic bytes, size, count and purpose, written outside the static root, and served with `nosniff`.
- Descriptions and defects are stored and rendered as plain text with `white-space: pre-wrap`; no `dangerouslySetInnerHTML` anywhere in the new code.
- Rate limits: login 10 per 15 min per IP and 5 per 15 min per email; register 5 per hour per IP; uploads 60 per hour per user; checkout 20 per hour per user; admin 300 per 15 min.
- Admin actions write to `auditLog`.
- `server/uploads/` is git-ignored; `.env` remains git-ignored and `.env.example` documents every new variable without values.
- Error responses never include stack traces, Mongo errors or Stripe error bodies.

## Content states

- **Loading:** skeleton cards, skeleton gallery, disabled submit with in-progress text, `aria-busy` on the region.
- **Empty:** distinct copy for "no listings yet", "no results for these filters", "no exchange requests", "no sales yet", each with a next action.
- **Error:** network and server failures show a retry action and preserve entered form data.
- **Partial:** if payment mode is `recorded`, checkout is replaced by an explicit "pay on collection — an admin will mark this paid" panel.
- **Success:** confirmation screens for listing published, trade-in submitted, order paid, value approved, each with a reference and a link to the relevant dashboard tab.
- **Permission:** signed-out users see the page with a sign-in prompt instead of a blank or a redirect loop; non-owners see `404`, not `403`, for other people's listings in edit mode.

## Review focus

1. Tampering with `pricePence`, `totalPence`, `payablePence`, `appliedCreditPence` or `status` in a request must never change what is stored or charged.
2. A trade-in cannot reach `approved` without an admin assessment, and cannot be paid twice.
3. A listing cannot be published without an image, and a sold listing cannot be edited or re-listed.
4. A user cannot read or mutate another user's trade-in, private image, order, notification or draft listing.
5. Stripe webhook replay must be idempotent, and an unsigned or wrongly signed payload must be rejected.
6. The gallery must still work with one image, a broken image, and an image with an unusual aspect ratio.
7. 375 px layout with a long listing title, long brand, and five condition chips must not overflow.
8. Existing booking tests, the hero-photo test and the repair flow must remain green.

## Open risks

These are called out because they are real and the user should accept them explicitly.

1. **EXIF location data is preserved.** The brief requires unaltered originals, so GPS coordinates in a seller's photo are published with it. A future "remove location data" opt-in that stores a second, cleaned copy is the recommended fix; it is not in this build.
2. **Argon2id needs a native module.** `@node-rs/argon2` ships prebuilt binaries, but if installation fails on this machine the fallback is scrypt from `node:crypto`. The interface is identical; the security properties differ.
3. **No email verification or self-service password reset.** Accounts are usable immediately and recovery is admin-assisted. Acceptable for a prototype, not for launch.
4. **ReLoop is merchant of record in test mode.** That is the right model for the prototype but carries real obligations (refunds, disputes, seller tax) once live.
5. **Local disk storage is single-server.** Redeploys and multiple instances need a shared volume or the S3 migration described in the rejected approaches.
6. **Seed part prices are illustrative.** Exchange stock prices are admin-set planning figures, consistent with how repair prices are already labelled.

## Verification

- `npm run build`, `npx tsc --noEmit`, `npm run lint` clean.
- Unit tests for `shared/valuation.js`, `shared/parts-pricing.js`, `shared/marketplace-pricing.js`.
- API integration tests against the in-memory store covering auth, ownership, transitions, uploads, webhook idempotency and rate limits; the same contract suite runs against MongoDB when `MONGODB_TEST_URI` is set.
- Component tests for `PhotoGallery`, `UploadField`, `FilterBar`, `ExchangeSummary`.
- Playwright journeys: register → list → buy → both dashboards; trade-in → admin assess → pay; moderation removal; axe on every new page; overflow at four widths.
- Manual check that the repair booking flow and the home hero are unchanged.
