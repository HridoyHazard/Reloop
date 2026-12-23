# ReLoop Tech — website & booking prototype

A complete, usable website and booking flow for **ReLoop Tech**, an East London
phone and laptop repair studio for students. It turns the "online booking mockup"
in the module proposal into a working product: transparent from-prices, a live
price estimator, the 15% student discount, a four-step booking flow with real
slot availability, a confirmation reference, booking lookup and two-step
cancellation, warranty information and an illustrative recycling impact counter.

> **Prototype status.** Prices, survey findings, repair volumes and impact
> figures are illustrative planning estimates, not verified trading data.
> Bookings are stored in a local JSON file — there are no payments, emails or
> SMS messages. See [Prototype boundaries](#prototype-boundaries).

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
| `*` | Friendly not-found page with routes back to home and booking |

Query prefill for `/book`: `?repair=<repair-id>&student=0|1&method=studio|popup|postal`.

The student discount is **15%**. Email addresses ending in `.ac.uk` are verified
instantly; students using other email addresses are marked **"pending an ID
check"** and told to bring their student ID to handover.

## Tech stack

- **Frontend:** Vite, React 19, TypeScript, React Router, Lucide icons, custom
  CSS with design tokens (no CSS framework), self-hosted Fraunces + Manrope via
  `@fontsource-variable`.
- **Backend:** Express 5, Zod validation, Helmet (CSP and security headers),
  `express-rate-limit`, and a small JSON-file store.
- **Shared domain:** `shared/catalog.json` (repairs, methods, discount, impact
  assumptions), `shared/pricing.js` (integer-pence quotes and student email
  check) and `shared/validation.js` (Zod schemas). The same code is imported by
  the React estimator, the API and the tests.
- **Testing:** Vitest + Testing Library + Supertest (unit/component/API),
  Playwright + axe-core (E2E, responsive checks and automated WCAG A/AA scans).

## Getting started

Requires Node.js 20 or newer (developed on Node 26) and npm.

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
| `MONGODB_URI` | unset | MongoDB Atlas connection string for the design-system store |
| `MONGODB_DB` | `design-system` | Database used by the design-system seed scripts |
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

Booking data still uses the JSON store described below; MongoDB is currently
used only for the design-system database. `.env` is git-ignored and must never
contain committed credentials.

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

### End-to-end tests

`npm run test:e2e` builds the app, starts `scripts/e2e-server.mjs` on port 8799
with a fresh `server/data/e2e-bookings.json`, and drives Microsoft Edge via
Playwright (`channel: 'msedge'`). The suite runs serially because all specs share
one booking store; running tests in parallel lets one worker fill a slot between
another worker's availability check and confirmation.

Coverage includes:

- `src/e2e/booking.spec.ts` — estimator recalculation and prefill, studio /
  pop-up / postal booking flows, student verification states, availability
  failure and retry, 409 slot-conflict recovery, validation error summaries,
  manage lookup and two-step cancellation, confirmation fallback, 404 route.
- `src/e2e/responsive.spec.ts` — horizontal-overflow and main-landmark checks at
  375, 768, 1024 and 1440 px across every page, mobile menu behaviour, skip link,
  active navigation state and home CTA routing.
- `src/e2e/accessibility.spec.ts` — axe-core WCAG A/AA scans on all pages and key
  booking states, visible keyboard focus, reduced-motion check.
- `src/e2e/api.spec.ts` — health, JSON 404 for unknown `/api` routes,
  availability contract, server-side pricing (client totals ignored), 422 field
  details, generic 404 lookup, security headers.

## Architecture

```
shared/                  Catalog, pricing, validation (used by web + server + tests)
server/
  index.js               Entry: PORT, RELOOP_DATA_FILE, serves dist/
  app.js                 Express app: Helmet CSP, JSON limit, rate limit, routes, SPA fallback
  availability.js        London-time day/slot generation, capacity and slot checks
  store.js               JSON-file booking store (loaded at start, written on change)
  mongo.js               Lazy MongoDB Atlas client, database lookup and ping helper
  data/                  bookings.json (runtime, git-ignored) and e2e-bookings.json
scripts/                 e2e-server.mjs, mongo-init.mjs, mongo-ping.mjs
src/
  pages/                 Home, Services, HowItWorks, Impact, Help, Book, Confirmation, Manage, NotFound
  components/            Layout, header/footer, cards, estimator, method cards, impact tracker, form fields, error summary
  lib/                   API client, formatting, session helpers, hooks
  data/                  Front-end catalog/FAQ views
  styles/                tokens.css, base.css, components.css, pages.css, booking.css
  e2e/                   Playwright specs
design-system/           Brand-adapted design system notes
docs/CREDITS.md          Stock-photo source, licence and attribution records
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
bodies are capped at 32 kB.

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
- **No payments:** the site confirms a booking request and saves the slot; it
  does not take payment. The quote is confirmed before work starts.
- **No real notifications:** confirmation and reminders are not emailed or
  texted. The confirmation page shows the reference and the studio email is
  `hello@relooptech.co.uk`. The exact studio address is shared after booking.
- **Single-process JSON storage:** suitable for a prototype and local demo. For
  production, replace `server/store.js` with a database, add authentication for
  staff, integrate email/SMS and a payment provider, and deploy behind HTTPS.
- **MongoDB scope:** MongoDB currently stores only the design-system database
  (`tokens`, `documents`, `meta`). Booking data has not been migrated.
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
- Automated axe-core scans cover all primary pages and the booking details step
  with an active error summary; responsive checks cover 375, 768, 1024 and
  1440 px.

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
