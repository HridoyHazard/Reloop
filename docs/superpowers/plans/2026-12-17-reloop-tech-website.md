# ReLoop Tech Website Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a working, polished, full-stack repair-booking website for ReLoop Tech from the supplied proposal.

**Architecture:** A Vite + React + TypeScript single-page client talks to an Express API that shares Zod validation and pricing rules with the client. Bookings, slot capacity, cancellations and stats live in a small JSON-file store behind the API. The production server serves both the API and the built SPA.

**Tech Stack:** Node 26, React 19, TypeScript, Vite, React Router, Express 4, Zod 3, Helmet, express-rate-limit, Fontsource variable fonts, Lucide icons, plain CSS tokens, Vitest, Testing Library, Supertest, Playwright with installed Edge, axe-core.

**Spec:** `docs/superpowers/specs/2026-12-17-reloop-tech-website-design.md`

**Execution note:** The user asked for the finished website in this session, so this plan is executed natively rather than waiting for a separate plan-review round.

## Global Constraints

- Prices are stored in integer pence; student discount is 15% and always recalculated on the server.
- Booking API returns `422` for validation errors, `409` for slot conflicts/already-cancelled, and `404` for generic lookup misses.
- The UI must label prices, warranty terms and impact figures as planning estimates where they are not live verified facts.
- Target viewports: 375x812, 768x1024, 1440x900. No horizontal scroll at 375px.
- No emoji icons; use Lucide icons. Respect `prefers-reduced-motion`. All interactive controls have visible focus and >=44px touch targets.
- Every error state must offer a recovery action.

## Review Focus

- Client-tampered prices or discount flags: server must ignore any client total and recompute from catalog.
- Slot capacity race/cancellation: two bookings fill a slot, third is rejected; cancelling frees the slot.
- Student verification honesty: non-`.ac.uk` email applies discount but displays "bring student ID" and persists that status.
- Network/API failure during availability loading: user sees retry/email recovery instead of an empty stuck step.
- 375px layout with long email, model name and server error text: must wrap without overflow.

---

### Task 1: Project scaffold and shared domain rules

**Files:** `package.json`, configs, `shared/catalog.json`, `shared/pricing.js`, `shared/validation.js`, `shared/pricing.test.js`

- [ ] Create `package.json` and install runtime/dev dependencies.
- [ ] Write `shared/pricing.test.js` covering non-student quote, student quote (15%), invalid repair returning `null`, `.ac.uk` email verification, formatting, and non-student email.
- [ ] Run `npm test -- shared/pricing.test.js` and confirm RED for missing module.
- [ ] Implement `shared/pricing.js`, `shared/catalog.json` and `shared/validation.js`.
- [ ] Re-run test and confirm GREEN.

### Task 2: Express API, availability, persistence and integration tests

**Files:** `server/store.js`, `server/availability.js`, `server/app.js`, `server/index.js`, `server/app.test.js`

- [ ] Write Supertest integration tests for health, availability shape (no Sundays for studio; pop-up Wednesdays only; postal weekdays only), booking creation with server-side quote, validation failure, capacity conflict, lookup generic failure, cancellation and stats.
- [ ] Run `npm test -- server/app.test.js` and confirm RED.
- [ ] Implement JSON store with atomic-ish writes and temp-file injection, availability windows/capacity, Express routes, Helmet, rate limiting and error handler.
- [ ] Re-run tests and confirm GREEN.

### Task 3: Front-end foundation, design tokens and shared components

**Files:** `index.html`, `src/main.tsx`, `src/App.tsx`, `src/types.ts`, styles, `src/lib/*`, `src/components/{Layout,SiteHeader,SiteFooter,Logo,PageCta,RepairCard,EstimateCard,FaqList,ErrorSummary,Field}.tsx`

- [ ] Write `EstimateCard.test.tsx` for category switch, student price, and booking link prefill.
- [ ] Confirm RED, implement shared UI and confirm GREEN.
- [ ] Update `design-system/reloop-tech/MASTER.md` with the brand-adapted palette and typography.

### Task 4: Home, Services, How it works, Impact and Help pages

**Files:** `src/pages/{HomePage,ServicesPage,HowItWorksPage,ImpactPage,HelpPage,NotFoundPage}.tsx`, `src/data/faqs.ts`, page styles

- [ ] Implement all content pages, API-driven stats, category/student filters and FAQ accordions.
- [ ] Update metadata titles per route.

### Task 5: Booking flow (four steps, availability, validation, confirmation)

**Files:** `src/pages/BookPage.tsx`, `src/pages/BookingConfirmedPage.tsx`, `src/components/booking/*`, `src/lib/booking.ts`, `src/lib/session.ts`, `src/lib/api.ts`

- [ ] Implement step components, query prefill, availability hook, error summary focus, server submit, conflict recovery, confirmation route and session storage.
- [ ] Add component tests for validation-to-error mapping and student status helper.

### Task 6: Manage booking and cancellation

**Files:** `src/pages/ManageBookingPage.tsx`

- [ ] Implement lookup, details display, two-step cancel confirmation, status update and recovery messages.

### Task 7: End-to-end verification, visual QA and accessibility

**Files:** `playwright.config.ts`, `src/e2e/reloop.spec.ts`, `docs/verification/*`, `README.md`

- [ ] Write Playwright tests for estimator → prefilled booking → confirmation → manage → cancel, validation error summary, mobile nav/no horizontal overflow and axe checks.
- [ ] Run `npm run build`, `npm run lint`, `npm test -- --coverage`, `npm run test:e2e`.
- [ ] Capture desktop and 375px mobile screenshots; inspect visually and fix issues.
- [ ] Run production server smoke test with `npm start` + health/booking requests.
- [ ] Write verification report with command outputs and known limits.
