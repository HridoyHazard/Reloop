# ReLoop Tech — website & booking prototype

[![CI](https://github.com/FardeenAz/Reloop/actions/workflows/ci.yml/badge.svg)](https://github.com/FardeenAz/Reloop/actions/workflows/ci.yml)
![React 19](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Express 5](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![MongoDB 7](https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-E2E-2EAD33?logo=playwright&logoColor=white)
![WCAG 2.2 AA](https://img.shields.io/badge/WCAG-2.2%20AA-1F6F55)

A complete, usable website and booking flow for **ReLoop Tech**, an East London
phone and laptop repair studio for students. It turns the "online booking mockup"
in the module proposal into a working product: transparent from-prices, a live
price estimator, the 15% student discount, a four-step booking flow with real
slot availability, a confirmation reference, booking lookup and two-step
cancellation, warranty information and an illustrative recycling impact counter.

The site also includes a **Parts Exchange** (trade in an old part against a
tested ReLoop part and pay only the difference) and a peer-to-peer **Used Parts
Marketplace** (list old or unused parts with real photos, buy collection or
tracked postage, and manage everything from account and admin dashboards).

> **Prototype status.** Prices, survey findings, repair volumes and impact
> figures are illustrative planning estimates, not verified trading data.
> Repair bookings are still stored in a local JSON file. Marketplace accounts,
> listings, orders, exchange requests and uploads live in MongoDB or an
> in-memory store. Payments run in Stripe **test mode**, or in a clearly
> labelled recorded-payment mode when Stripe is not configured. No real emails
> or SMS messages are sent. See [Prototype boundaries](#prototype-boundaries).

**Jump to:** [Screenshots](#screenshots) · [Highlights](#highlights) · [What is included](#what-is-included) · [Tech stack](#tech-stack) · [Getting started](#getting-started) · [Scripts](#scripts) · [Architecture](#architecture) · [API](#api) · [Prototype boundaries](#prototype-boundaries) · [Accessibility](#accessibility) · [Design system](#design-system)

[![ReLoop Tech home page with the live repair-ticket estimator](docs/screenshots/readme/home-1440.jpg)](docs/screenshots/readme/home-1440.jpg)

*Home — the live repair-ticket estimator, transparent from-prices and the 15% student discount.*

## Highlights

- **Repair booking that behaves like a real service** — transparent from-prices,
  a live estimator, automatic 15% student pricing, real slot capacity, booking
  lookup and two-step cancellation.
- **Parts Exchange** — trade in an old part against tested ReLoop stock, with an
  indicative valuation, admin assessment and clear recorded/Stripe test payment
  states.
- **Peer-to-peer used-parts marketplace** — real seller photos, filters, saved
  searches and in-app price alerts, disclosed defects, collection or tracked
  postage, buyer receipt confirmation and seller payouts.
- **Admin console** — trade-in queue, listing moderation, report resolution,
  order/payment tracking and account suspension with an audit trail.
- **Accessible and responsive by default** — WCAG 2.2 AA axe scans, keyboard
  and focus management, linked error summaries, reduced motion, and overflow
  checks from 320 px phones to 1440 px desktops (including short landscape).
- **Production-minded checks** — 650+ Vitest unit/component/API tests, 90+
  Playwright E2E checks, route-level code splitting and a GitHub Actions CI
  workflow.

## Screenshots

### Repairs and booking

| Repairs & prices | Book a repair |
|:---:|:---:|
| <a href="docs/screenshots/readme/services-1440.jpg"><img src="docs/screenshots/readme/services-1440.jpg" alt="Repairs and prices page with the student-price toggle" width="100%"></a> | <a href="docs/screenshots/readme/book-1440.jpg"><img src="docs/screenshots/readme/book-1440.jpg" alt="Four-step booking flow with a live price summary" width="100%"></a> |
| **Repairs & prices** — 12 phone and laptop repairs with a student-price toggle | **Book a repair** — four steps with real slot availability and server-priced totals |

### Parts Exchange and marketplace

| Parts Exchange | Used-parts marketplace |
|:---:|:---:|
| <a href="docs/screenshots/readme/exchange-1440.jpg"><img src="docs/screenshots/readme/exchange-1440.jpg" alt="Parts Exchange landing page with a worked example" width="100%"></a> | <a href="docs/screenshots/readme/market-1440.jpg"><img src="docs/screenshots/readme/market-1440.jpg" alt="Used-parts marketplace browse page" width="100%"></a> |
| **Parts Exchange** — trade in an old part against tested ReLoop stock and pay only the difference | **Used-parts marketplace** — real seller photos, filters, saved searches and price alerts |

| Listing detail | Your account |
|:---:|:---:|
| <a href="docs/screenshots/readme/listing-1440.jpg"><img src="docs/screenshots/readme/listing-1440.jpg" alt="Marketplace listing detail with photos and buy panel" width="100%"></a> | <a href="docs/screenshots/readme/account-1440.jpg"><img src="docs/screenshots/readme/account-1440.jpg" alt="Student account dashboard overview" width="100%"></a> |
| **Listing detail** — zoomable photos, disclosed defects and the buy panel | **Your account** — listings, purchases, sales, payments and notifications in one place |

### Admin console

| Admin console |
|:---:|
| <a href="docs/screenshots/readme/admin-1440.jpg"><img src="docs/screenshots/readme/admin-1440.jpg" alt="Admin console overview" width="100%"></a> |
| **Admin console** — trade-in queue, listing moderation, reports, orders, users and audit activity |

### Mobile (375 px)

| Home | Book a repair | Marketplace |
|:---:|:---:|:---:|
| <a href="docs/screenshots/readme/home-375.jpg"><img src="docs/screenshots/readme/home-375.jpg" alt="Mobile home page at 375 pixels" width="100%"></a> | <a href="docs/screenshots/readme/book-375.jpg"><img src="docs/screenshots/readme/book-375.jpg" alt="Mobile booking flow at 375 pixels" width="100%"></a> | <a href="docs/screenshots/readme/market-375.jpg"><img src="docs/screenshots/readme/market-375.jpg" alt="Mobile marketplace listing at 375 pixels" width="100%"></a> |

Full-page captures of every screen live in [`docs/screenshots/`](docs/screenshots/).
Refresh the README gallery and full-page set with:

```bash
# macOS / Linux
CAPTURE_SCREENSHOTS=1 npx playwright test src/e2e/screenshots.spec.ts

# Windows PowerShell
$env:CAPTURE_SCREENSHOTS='1'; npx playwright test src/e2e/screenshots.spec.ts
```

## What is included

| Route | Purpose |
|-------|---------|
| `/` | Home page: positioning, repair categories, price estimator, how it works, impact tracker, FAQs |
| `/services` | Full price list for 6 phone and 6 laptop repairs, student discount explanation, warranty and estimate disclaimers |
| `/how-it-works` | Handover methods (East London studio, campus pop-up, post it in), 6-month warranty, WEEE recycling, terms summary |
| `/impact` | Repair impact counter, WEEE recycling explanation and assumption notes |
| `/help` | Help topics, contact details and FAQ accordion |
| `/book` | Four-step booking flow (repair → handover → details → review) with live server pricing and slot availability |
| `/booking/:reference` | Confirmation page with reference, next steps, student verification status and a manage link |
| `/manage` | Look up a booking by reference + email, view it, cancel it with a two-step confirmation |
| `/exchange` | Exchange landing: how trade-in works, worked example, featured ReLoop parts |
| `/exchange/parts` | Browse ReLoop exchange stock with category and brand filters |
| `/exchange/parts/:slug` | Exchange part detail with indicative valuation widget and breakdown preview |
| `/exchange/new?part=` | Four-step trade-in request (signed in): old part → photos → handover and contact → review |
| `/market` | Browse used parts with filters, sort, result count, pagination, saved searches and price alerts |
| `/market/new` | Four-step listing flow (signed in): part details → public photos → condition/price/defects → review |
| `/market/:id` | Listing detail: gallery with zoom, defects, compatibility, seller card, collection/postage buy panel, report action |
| `/market/:id/edit` | Edit an owned listing; sold, reserved and removed listings are locked with an explanation |
| `/login`, `/register` | Self-hosted email + password account entry |
| `/account`, `/account/*` | Account dashboard shell with live counts: overview, exchanges, listings, purchases, sales, history, payments and notifications |
| `/account/exchanges/:id` | Exchange request detail, status timeline, confirmed valuation and recorded/card payment |
| `/admin`, `/admin/*` | Admin console: overview, trade-in queue, listing moderation, reports, orders/payments and account suspension |
| `/admin/trade-ins/:id` | Trade-in assessment: private photos, old-part details, indicative vs assessed value, approve/reject, mark paid, complete |
| `*` | Friendly not-found page with routes back to home and booking |

Query prefill for `/book`: `?repair=<repair-id>&student=0|1&method=studio|popup|postal`.

The student discount is **15%**. Email addresses ending in `.ac.uk` are verified
instantly; students using other email addresses are marked **"pending an ID
check"** and told to bring their student ID to handover.

## Tech stack

- **Frontend:** Vite, React 19, TypeScript, React Router, Lucide icons, custom
  CSS with design tokens (no CSS framework), self-hosted Fraunces + Manrope via
  `@fontsource-variable`.
- **Backend:** Express 5, Zod 4 validation, Helmet (CSP and security headers),
  `express-rate-limit`, MongoDB 7 behind a small store adapter (with an
  in-memory adapter for tests), `multer` + `image-size` for validated photo
  uploads, `@node-rs/argon2` for password hashing and `stripe` (test mode).
  Repair bookings stay in the original JSON-file store.
- **Shared domain:** `shared/catalog.json` (repairs, methods, discount, impact
  assumptions), `shared/pricing.js`, `shared/validation.js`, `shared/parts.json`
  and `shared/parts-validation.js`, plus pure pricing/valuation modules
  `shared/valuation.js`, `shared/parts-pricing.js`,
  `shared/marketplace-pricing.js`, `shared/saved-searches.js` and
  `shared/repair-replace.js`. The same code is imported by React, the API and
  the tests.
- **Testing:** Vitest + Testing Library + Supertest (unit/component/API),
  Playwright + axe-core (E2E journeys, responsive checks and automated WCAG
  A/AA scans).

## Getting started

Requires Node.js 22.22 or newer (developed on Node 24/26) and npm.

```bash
npm install

# Development: API on :8787, Vite dev server on :5173 (proxies /api to :8787)
npm run dev

# Production-style: build the SPA, then serve SPA + API from one server on :8787
npm run build
npm start
```

Open <http://localhost:8787> after `npm start` (or <http://localhost:5173> during
`npm run dev`).

### Environment variables

| Variable | Default | Used by |
|----------|---------|---------|
| `PORT` | `8787` | Production server (`server/index.js`) |
| `RELOOP_DATA_FILE` | `server/data/bookings.json` | Path of the JSON booking store |
| `MONGODB_URI` | unset | MongoDB Atlas connection string used by the app and design-system scripts |
| `MONGODB_APP_DB` | `reloop` | Database holding accounts, listings, orders, exchange requests and uploads metadata |
| `MONGODB_DB` | `design-system` | Database used by the design-system seed scripts |
| `STORAGE` | unset | Set to `memory` for local demos/tests without MongoDB |
| `SESSION_COOKIE_NAME` | `reloop_session` | Name of the HttpOnly session cookie |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | unset | Seeds or promotes one admin account idempotently at boot |
| `PUBLIC_BASE_URL` | `http://localhost:8787` | Origin allowlist and Stripe redirect base URL |
| `SECURE_COOKIES` | `false` | Set `true` behind HTTPS (also inferred from an `https://` base URL) |
| `TRUST_PROXY` | unset | Set to `1` behind one reverse proxy so rate limits see real IPs |
| `UPLOAD_DIR` | `server/uploads` | Directory for original uploaded photos (git-ignored, back up separately) |
| `POSTAGE_PENCE` | `349` | Flat tracked postage in integer pence for orders and postal exchange. Vite also injects it into client totals at build time, so rebuild after changing it |
| `STRIPE_SECRET_KEY` | unset | Enables Stripe test-mode Checkout; empty uses recorded-payment mode |
| `STRIPE_WEBHOOK_SECRET` | unset | Verifies `POST /api/stripe/webhook` signatures |
| `MONGODB_TEST_URI` | unset | Runs the MongoDB store contract tests (skipped when unset) |
| `E2E_PORT` | `8799` | Playwright server and `baseURL` |
| `E2E_SKIP_BUILD` | unset | Set to `1` to skip the Vite build before E2E when `dist/` is already current |

### MongoDB design-system store

The design system is mirrored into MongoDB so tokens and documentation can be
queried by other tools. Copy `.env.example` to `.env`, set `MONGODB_URI`, then:

```bash
npm run db:init   # create/update the design-system database
npm run db:ping   # verify the connection and list collections
```

`db:init` parses the CSS custom properties in `src/styles/tokens.css`, upserts
them into the `tokens` collection (grouped by their CSS comment, e.g. “Brand
colour”, “Typography”), stores `design-system/reloop-tech/MASTER.md` in
`documents`, and records a seed summary in `meta`. It is idempotent: rerunning it
updates values, removes tokens deleted from the CSS, and leaves the same
collection structure. The database name defaults to `design-system`; override it
with `MONGODB_DB`.

Booking data still uses the JSON store described below. The marketplace app
uses its own `reloop` database (`MONGODB_APP_DB`) with UUID string `_id`s across
collections: `users`, `sessions`, `parts`, `tradeIns`, `listings`, `orders`,
`images`, `reports`, `notifications`, `savedSearches`, `payments`, `auditLog`
and `webhookEvents`. `npm run db:init` seeds the separate `design-system`
database only. `.env` is git-ignored and must never contain committed
credentials.

### Admin seeding

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (at least 12 characters, not on the
common-password list) before starting the server; the account is created or
promoted to `admin` idempotently at boot. To create additional admins later:

```bash
npm run admin:create -- --email admin@example.ac.uk --password "a long unique passphrase"
```

### Stripe test mode and recorded payments

- Leave `STRIPE_SECRET_KEY` empty (the default for local demos, tests and CI)
  and checkout returns `payments.mode: "recorded"`. The UI shows an explicit
  **“Pay on collection — an admin will mark this paid.”** panel, and an admin
  records the payment from `/admin/orders` or `/admin/trade-ins/:id`. Nothing
  pretends a card was charged.
- To use Stripe **test mode**, set `STRIPE_SECRET_KEY=sk_test_…` and
  `STRIPE_WEBHOOK_SECRET=whsec_…`, then forward webhooks locally:

  ```bash
  stripe listen --forward-to http://localhost:8787/api/stripe/webhook
  ```

  Checkout uses server-computed amounts and full-page redirects
  (`success_url` returns to the purchases/exchange dashboard; cancelling returns
  to the listing). `POST /api/stripe/webhook` is mounted before `express.json()`
  with a raw body; signatures are verified and replay is idempotent through
  `webhookEvents`. Live payments, payouts and Connect onboarding are out of
  scope.

### Uploads

Uploaded photos are validated in memory by magic bytes (JPEG, PNG or WebP only,
8 MB per file, 1–6 public photos per listing, 1–8 private trade-in photos),
written byte-identically under `UPLOAD_DIR/<first-2-of-uuid>/<uuid>.<ext>` and
served through access-checked routes with `X-Content-Type-Options: nosniff`.
The bytes are never re-encoded or resized, so EXIF/GPS metadata in seller
photos is preserved and published with public listing images — a documented
prototype risk. `server/uploads/` is git-ignored; back it up separately from
the database.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Run API (`node --watch`) and Vite together |
| `npm run build` | `tsc --noEmit` type check, then Vite production build to `dist/` |
| `npm start` | Serve `dist/` and the API from Express |
| `npm test` | Vitest unit, component and API tests |
| `npm run test:coverage` | Vitest with V8 coverage report |
| `npm run test:e2e` | Playwright E2E suite against an isolated server on port 8799 |
| `npm run lint` | ESLint over app, server, shared, scripts and configs |
| `npm run db:init` | Seed the MongoDB `design-system` database from tokens.css + MASTER.md |
| `npm run db:ping` | Verify the MongoDB connection and list collections |
| `npm run admin:create` | Create or promote an admin account from CLI flags |

### End-to-end tests

`npm run test:e2e` builds the app, starts `scripts/e2e-server.mjs` on port 8799
with a fresh in-memory database, an isolated upload directory
(`server/uploads/e2e/`), rate limits disabled, recorded payments, and a seeded
admin (`admin@reloop.test` / `reloop-e2e-admin-password` from the Playwright
config), then drives Microsoft Edge via Playwright (`channel: 'msedge'`). When
`CI` is set (for example on GitHub Actions), the config switches to
Playwright's bundled Chromium (`channel: 'chromium'`) so Linux runners do not
need Edge installed. The suite runs serially because specs share the in-memory
server, and `E2E_SKIP_BUILD=1` reuses an existing `dist/` build.

Coverage includes:

- `src/e2e/booking.spec.ts` — estimator recalculation and prefill, studio /
  pop-up / postal booking flows, student verification states, availability
  failure and retry, 409 slot-conflict recovery, validation error summaries,
  manage lookup and two-step cancellation, confirmation fallback, 404 route.
- `src/e2e/exchange.spec.ts` — register → submit a trade-in with a real fixture
  photo → admin assesses and approves → student starts recorded payment → admin
  marks paid and completes → history and payment ledger show the completed
  exchange.
- `src/e2e/marketplace.spec.ts` — register → publish a listing with a real
  fixture photo (byte-identical original check) → signed-out browse → admin
  verifies in moderation → second buyer buys → admin records payment → buyer
  confirms receipt → both dashboards show the completed order and released
  payout; plus report → admin removal with reason → public 404 and seller
  reason in listings/notifications.
- `src/e2e/responsive.spec.ts` — horizontal-overflow and main-landmark checks at
  320, 375, 390, 768, 820, 1024, 1280 and 1440 px across public pages, signed-in
  account/listing/exchange pages and admin pages, compact-header/dashboard-tab/
  account-menu checks, short-landscape (667×375 and 844×390) booking-flow and
  photo-zoom dialog checks, mobile menu behaviour, skip link, active navigation
  state and home CTA routing.
- `src/e2e/accessibility.spec.ts` — axe-core WCAG A/AA scans on public pages,
  booking states, account pages, listing/exchange forms and detail pages, and
  every admin page, plus visible keyboard focus and reduced-motion checks.
- `src/e2e/api.spec.ts` — health, JSON 404 for unknown `/api` routes,
  availability contract, server-side pricing (client totals ignored), 422 field
  details, generic 404 lookup, security headers.
- `src/e2e/screenshots.spec.ts` — opt-in documentation screenshot capture
  (`CAPTURE_SCREENSHOTS=1`) that refreshes full-page images under
  `docs/screenshots/` and the desktop/mobile README gallery in
  `docs/screenshots/readme/`.

### Continuous integration

`.github/workflows/ci.yml` runs on pushes to `main` and pull requests on
`ubuntu-latest` with Node 22: `npm ci`, lint, type-check and production build,
unit/component/API tests with coverage, then the Playwright suite against
bundled Chromium (`CI=true` switches the Playwright project from Edge to
Chromium). Playwright reports and test results upload as artifacts on failure.

## Architecture

```
shared/                  Catalog, parts, pricing, valuation and validation rules
server/
  index.js               Entry: PORT, app DB, admin seed, parts seed, serves dist/
  app.js                 Express app: Helmet CSP, raw webhook, JSON limit, routes, SPA fallback
  availability.js        London-time day/slot generation, capacity and slot checks
  store.js               JSON-file booking store (loaded at start, written on change)
  mongo.js               Lazy MongoDB Atlas client, database accessors and ping helper
  db/                    Store adapter (memory + Mongo), repositories, indexes, tests
  auth/                  Argon2id hashing, sessions, CSRF, auth middleware, admin seed
  domain/                Trade-ins, listings, orders, images, saved searches, accounts, admin
  routes/                Auth, images, exchange, orders, stripe webhook, market, account, admin
  payments/              Stripe test-mode Checkout + recorded-payment fallback
  images/                Magic-byte sniffing, dimensions, sharded byte-identical storage
  uploads/               Runtime originals (git-ignored; e2e/ is the isolated test dir)
  data/                  bookings.json (runtime, git-ignored) and e2e-bookings.json
scripts/                 e2e-server.mjs, create-admin.mjs, mongo-init.mjs, mongo-ping.mjs
src/
  pages/
    exchange/            Exchange landing, parts browser, detail, trade-in form, request detail
    market/              Marketplace browse, listing detail, create/edit flow, saved searches
    account/             Account shell, overview, exchanges, listings, orders, payments, alerts
    admin/               Admin shell, trade-in queue/assessment, moderation, orders, users
    ...                  Home, Services, HowItWorks, Impact, Help, Book, Manage, Auth
  components/            Layout, header/footer, cards, fields, error summary, parts/* UI
  lib/                   API clients, auth context, formatting, URL/form and dashboard hooks
  styles/                tokens, base, components, pages, booking, marketplace, responsive CSS
  e2e/                   Playwright journeys, accessibility/responsive checks and helpers
  App.tsx                Routes; home is eager, every other page is lazy-loaded with Suspense
.github/workflows/       GitHub Actions CI: lint, build, unit/API tests, Playwright E2E
design-system/           Brand-adapted design notes (MASTER.md + gallery/marketplace rules)
docs/CREDITS.md          Stock-photo source, licence and attribution records
docs/screenshots/        Full-page docs screenshots plus the README gallery in readme/
docs/superpowers/        Approved design spec and implementation plan
```

### API

All responses use a `{ data }` envelope on success and `{ error: { code, message, details? } }` on failure.

| Method & path | Behaviour |
|---------------|-----------|
| `GET /api/health` | `{ data: { status: 'ok' } }` |
| `GET /api/availability?method=studio\|popup\|postal` | Bookable days and slot capacity for the next 14–28 days (`400 invalid_method`) |
| `POST /api/bookings` | Validates input, recalculates the quote server-side, checks slot capacity, stores and returns the booking (`201`; `422 validation_error`; `409 slot_unavailable`) |
| `POST /api/bookings/lookup` | Requires matching reference + email; generic `404 not_found` otherwise |
| `POST /api/bookings/:reference/cancel` | Requires reference + email; sets status to `cancelled` (`409 already_cancelled` if repeated) |
| `GET /api/stats` | Active repair count and illustrative e-waste / CO₂e totals |

Any other `/api/*` path returns a JSON `404`. Non-API GET requests fall back to
the SPA. Client-submitted totals (`totalPence`, `quote`) are ignored. Requests
to `/api/bookings*` are rate limited to 200 per 15 minutes per IP, and JSON
bodies are capped at 32 kB (uploads are multipart with an 8 MB file cap).

#### Accounts and auth

Self-hosted email + password with Argon2id hashing (`@node-rs/argon2`, scrypt
fallback), opaque 7-day session tokens stored as SHA-256 hashes in an
`HttpOnly`, `SameSite=Lax` cookie, and double-submit CSRF protection
(`reloop_csrf` cookie echoed in `X-CSRF-Token`) plus an `Origin` allowlist.
`.ac.uk` emails are verified instantly; other student emails show
**“pending ID check”**. Login failures are generic.

| Method & path | Behaviour |
|---|---|
| `POST /api/auth/register` | Creates a student account and session; `409 email_taken`, `422` validation, rate limited |
| `POST /api/auth/login` | Authenticates and sets session; generic `401 invalid_credentials`; suspended accounts refused |
| `POST /api/auth/logout` | Revokes the current session and clears the cookie |
| `GET /api/auth/me` | Returns the signed-in user or `401` |
| `POST /api/auth/password` | Changes password after verifying the current one |

#### Parts Exchange

| Method & path | Behaviour |
|---|---|
| `GET /api/exchange/parts`, `GET /api/exchange/parts/:slug` | Public ReLoop exchange stock |
| `POST /api/exchange/estimates` | Indicative valuation preview (server recomputes on submission) |
| `POST /api/exchange/requests` | Creates a trade-in with 1–8 private photos (`201`) |
| `GET /api/exchange/requests`, `GET /api/exchange/requests/:id` | Owner's requests; cross-user reads return `404` |
| `POST /api/exchange/requests/:id/cancel` | Withdraws a pending request |
| `POST /api/exchange/requests/:id/checkout` | Returns recorded mode or a Stripe Checkout URL for an approved balance |

#### Used-parts marketplace and orders

| Method & path | Behaviour |
|---|---|
| `GET /api/market/listings` | Public browse: `category`, `brand`, `model`, `condition`, `minPrice`, `maxPrice`, `q`, `sort`, `page`; returns `meta` |
| `GET /api/market/filters` | Facets: categories, conditions, brands, models, price range |
| `GET /api/market/listings/:id` | Public detail for active/reserved/sold; removed/draft return `404`; increments views |
| `GET /api/market/listings/mine` | Seller's own listings including sold/reserved/removed |
| `POST /api/market/listings` | Publishes an owned listing with 1–6 owned public photos (`201`) |
| `PATCH /api/market/listings/:id`, `DELETE /api/market/listings/:id` | Owner edit/remove; sold/reserved/removed locked (`409`), cross-user `404` |
| `POST /api/market/listings/:id/report` | Signed-in non-owner report (`201`) |
| `POST /api/orders` | Reserves an active listing and recomputes total server-side (`201`); returns recorded mode or Stripe URL; `409 own_listing` / `invalid_transition` |
| `GET /api/orders?role=buyer\|seller`, `GET /api/orders/:id` | User-scoped orders (cross-user `404`) |
| `POST /api/orders/:id/received` | Buyer confirms receipt → `completed`, releases payout, writes ledger entry |
| `POST /api/orders/:id/cancel` | Buyer cancels an unpaid order and releases the listing |
| `POST /api/stripe/webhook` | Raw-body Stripe webhook; signature checked, event id deduped, updates order/trade-in |

#### Images

| Method & path | Behaviour |
|---|---|
| `POST /api/images` | Authenticated multipart upload (`purpose=listing\|tradein`); magic-byte validation; `201` |
| `GET /api/images/:id` | Serves original bytes with `nosniff`; public listing photos or private trade-in photos (owner/admin only, else `404`) |
| `DELETE /api/images/:id` | Owner delete while unreferenced |

#### Account, saved searches and notifications

| Method & path | Behaviour |
|---|---|
| `GET /api/account/summary` | Counts for dashboard tabs (`exchanges`, `activeListings`, `purchases`, `sales`, `history`, `payments`, `unreadNotifications`) |
| `GET /api/account/payments` | User-scoped payment/payout ledger entries |
| `GET/POST /api/saved-searches`, `DELETE /api/saved-searches/:id` | Saved searches and price alerts (up to 20 per user) |
| `GET /api/notifications`, `POST /api/notifications/:id/read`, `POST /api/notifications/read-all` | User-scoped in-app notifications and read state |

#### Admin

All admin routes require `role === 'admin'` and write audit entries for
changes. Counts are enforced by shared state machines in `server/domain/`.

| Method & path | Behaviour |
|---|---|
| `GET /api/admin/trade-ins`, `GET /api/admin/trade-ins/:id` | Assessment queue and detail (opening a pending request moves it to `under_review`) |
| `POST /api/admin/trade-ins/:id/assess\|reject\|complete\|mark-paid` | Approve with pence value and recomputed pricing, reject with reason, mark recorded payment, complete handover |
| `GET /api/admin/listings`, `POST /api/admin/listings/:id/remove\|restore` | Moderation with seller-visible reason and notifications |
| `GET /api/admin/reports`, `POST /api/admin/reports/:id/resolve` | Resolve/dismiss reports, optionally removing the listing |
| `GET /api/admin/orders`, `POST /api/admin/orders/:id/mark-paid` | Monitor payment/payout state and record a payment |
| `GET /api/admin/audit` | Recent admin audit entries |
| `GET /api/admin/users`, `POST /api/admin/users/:id/suspend\|restore` | List accounts; suspend (invalidates sessions) or restore students; admin accounts protected |

Rate limits cover auth (login/register/password), uploads (60/hour/user),
orders/checkout, saved searches, notifications, account and admin APIs; adjust
`TRUST_PROXY` behind a reverse proxy.

#### Data model and transitions

- **Trade-in statuses:** `pending → under_review → approved → completed`, or
  `under_review → rejected`; payment is a sub-state of approved
  (`unpaid → pending → paid`). Approval recomputes the pricing snapshot from
  the stored part price and never trusts client totals.
- **Order statuses:** `pending_payment → paid → received → completed`, with
  `pending_payment → cancelled`; payout moves `held → released` on receipt
  confirmation and is written to the `payments` ledger.
- **Listing statuses:** created `active`, then `reserved → sold`, or `removed`
  by owner/admin; `restore` re-publishes a removed listing and alerts matching
  saved searches.
- **Verification:** server recomputes all prices, fees and totals from stored
  records; every collection uses UUID string `_id`s; indexes are created
  idempotently at boot (`ensureIndexes`).

### Pricing and availability rules

- All money is handled in integer pence. From-prices: phone repairs £25–£65,
  laptop repairs £25–£85. Student discount is 15% off the repair price, rounded
  to the nearest penny. The final quote is confirmed by the studio before work
  begins.
- Studio: Monday–Saturday, six slots per day, capacity 2 per slot, 21-day horizon.
- Campus pop-up: Wednesdays only, four slots per day, capacity 3, 28-day horizon.
- Post it in: Monday–Friday, one "Tracked 48" slot per day, unlimited capacity,
  14-day horizon, return address and postcode required.
- Dates and times are computed in `Europe/London` time; past or near-past slots
  are skipped for studio and pop-up.
- Impact assumptions: **0.2 kg e-waste avoided** and **12 kg CO₂e saved per
  repair**, against a planned **220 repairs**. These are illustrative planning
  assumptions only.

### Security and privacy notes

- Helmet sets a self-only CSP (`default-src 'self'`), `frame-ancestors 'none'`,
  `nosniff`, HSTS and a same-origin `X-Frame-Options`; `x-powered-by` is disabled.
- Inline scripts and inline event handlers are blocked by CSP (`script-src 'self'`,
  `script-src-attr 'none'`). Inline styles are allowed for React style attributes.
- Errors returned to clients are generic; unknown lookups do not reveal whether
  a reference exists or whether an email matches.
- Booking references are random (`RL-` + 8 hex characters) and generated on the
  server.
- The site references no third-party scripts, fonts or trackers; fonts are
  bundled locally.

## Prototype boundaries

This is a coursework prototype, not a live trading system:

- **Illustrative figures:** prices, survey results (e.g. willingness-to-pay
  findings), the 15% discount economics, planned repair volumes, and e-waste /
  CO₂e impact figures are planning estimates. They are labelled as estimates in
  the UI and on the impact page and must not be presented as verified facts.
- **Payments:** repair bookings do not take payment; the quote is confirmed
  before work starts. Marketplace and exchange payments use Stripe **test mode**
  only (no real money moves), or the explicit recorded-payment mode where an
  admin marks an order/trade-in paid after taking payment in person. Live
  payments, real payouts, Connect onboarding, KYC and disputes are out of scope.
- **No real emails or SMS:** confirmation and reminders are not emailed or
  texted. The booking confirmation page shows the reference; marketplace and
  exchange updates are **in-app notifications** only (saved-search price alerts
  appear in the marketplace panel and notifications tab). The studio email is
  `hello@relooptech.co.uk`; the exact studio address is shared after booking.
- **Storage split:** repair bookings remain in the single-process JSON store
  (`server/store.js`). Accounts, parts, trade-ins, listings, orders, reports,
  notifications, saved searches, payments, audit entries and image metadata use
  the Mongo-backed `reloop` database (or the in-memory adapter for tests and
  E2E). Uploaded originals live on local disk (`UPLOAD_DIR`), which is
  single-server and must be backed up separately; a multi-instance deployment
  would need shared storage or S3.
- **EXIF/GPS metadata is preserved:** originals are stored byte-for-byte as
  uploaded, including embedded location data in public listing photos. A future
  opt-in to publish a stripped copy is recommended before any real launch.
- **Auth prototype limits:** email verification and self-service password reset
  are absent; recovery is admin-assisted. Admin console account management is
  intentionally minimal (view accounts, suspend/restore students; admin
  accounts are protected).
- **Illustrative exchange and marketplace prices:** ReLoop exchange stock
  prices and trade-in valuation rules are planning figures, labelled as
  indicative in the UI. Final trade-in value is confirmed by an admin after
  photo review and can be £0 (still requiring assessment before any payable
  figure appears).
- **Saved searches and repair-or-replace helper:** saved-search matching runs
  on listing publish/restore and sends in-app notifications only; the
  repair-or-replace advice is a deterministic planning aid based on repair
  threshold/age/condition rules, not a guaranteed offer.
- **MongoDB design-system database:** `npm run db:init`/`db:ping` still manage
  the separate `design-system` database (`tokens`, `documents`, `meta`); that is
  independent from the app's `reloop` database.
- **Confirmation page session model:** the confirmation page only displays a
  booking created in the same browser session; otherwise it directs the visitor
  to `/manage` to look it up with reference + email.
- **Popup schedule:** the campus pop-up is represented as a single generic
  Wednesday slot pattern. Real term dates, campus location and capacity would
  need to be confirmed with the university.

## Accessibility

- Semantic landmarks, a skip link, one `h1` per page and logical heading order.
- Four-step booking progress indicator with `aria-current="step"`; focus moves to
  the new step heading on advance.
- Validation errors render in a focusable error summary at the top of the form
  with links to each invalid field; fields use `aria-invalid` and
  `aria-describedby` for linked inline errors and hints.
- Loading states announce politely; availability failures show a recoverable
  alert with a **Try again** button.
- Visible `:focus-visible` rings; contrast targets 4.5:1 for body text; selected
  date chips and repair cards do not rely on colour alone.
- `prefers-reduced-motion: reduce` disables marquee animation and long
  transitions.
- Marketplace, exchange and dashboard pages reuse `ErrorSummary` + `Field`
  linked errors, visible focus rings, 44px touch targets, text-plus-icon status
  badges (condition is never colour alone), skip links and reduced-motion
  handling. The photo gallery uses real buttons with `aria-pressed`, arrow-key
  navigation and a `<dialog>` zoom view that traps and restores focus; broken
  or missing photos render “No real product photo available.”
- Automated axe-core scans cover all primary pages, booking states, exchange
  and marketplace public pages, signed-in forms/account pages and every admin
  page; responsive checks cover 320, 375, 390, 768, 820, 1024, 1280 and 1440 px
  (plus 667×375 and 844×390 short-landscape booking and photo-zoom flows) with
  no horizontal overflow. New UI keeps the cream/paper/forest/lime palette and Fraunces +
  Manrope typography; marketplace component rules live in
  `design-system/reloop-tech/MASTER.md`.

## Design system

Brand palette, typography and component tokens are documented in
[`design-system/reloop-tech/MASTER.md`](design-system/reloop-tech/MASTER.md) and
implemented in [`src/styles/tokens.css`](src/styles/tokens.css). In short: forest
green, ink, cream/paper and lime accents, with Fraunces for display type and
Manrope for body/UI text. The visual direction is a warm, editorial
repair-ticket aesthetic: flat colour, thin borders and one licensed stock photo
in the home hero (no gradients or emoji icons).

### Photography

The home hero uses a licensed Pexels photo by Tima Miroshnichenko, self-hosted
as resized JPEGs in `public/images/repair-bench-1200.jpg` (1200×800) and
`public/images/repair-bench-800.jpg` (800×533). The hero serves responsive
`srcset`/`sizes` with descriptive alt text and shows the credit in the caption.
The same 1200×800 image is referenced by `og:image` in `index.html`; replace
that relative path with an absolute URL once the production domain is fixed.
Source, licence and attribution details are in [`docs/CREDITS.md`](docs/CREDITS.md).

## Contact

hello@relooptech.co.uk
