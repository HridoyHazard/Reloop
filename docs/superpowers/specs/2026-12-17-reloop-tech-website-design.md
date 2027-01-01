# ReLoop Tech Website — Design Specification

**Date:** 17 December 2026  
**Source brief:** `UP_ReLoop_Tech_Formative_Draft_GBMT3018_v2.docx`  
**Status:** Approved as the build brief by the user's direction to create the website.

## Intent

Turn the ReLoop Tech proposal into a credible, working repair-service website for London students. The site must make the offer obvious in the first screen, make prices feel transparent, make the student discount easy to understand, and carry a booking from "something is broken" to a saved, manageable reference.

The proposal describes the final outcome as an "online booking website mockup" with a repair price estimator, student discount check, pop-up or postal booking, warranty information and an optional impact counter. This build delivers those pieces as a working full-stack prototype rather than static screens.

## Goals

- Let a visitor estimate a phone or laptop repair in under a minute and see the 15% student discount immediately.
- Explain the three fulfilment routes: East London studio, campus pop-up and postal repair.
- Run a four-step booking flow with server-side validation, capacity checks, price recalculation and persistent bookings.
- Let a customer look up and cancel a booking using their reference and email.
- Explain the 6-month warranty, WEEE-partner recycling and Year 1 impact targets without inventing verified outcomes.
- Present a distinctive brand that matches the supplied green/navy ReLoop Tech logo and feels like a student-focused repair movement, not a generic template.
- Meet WCAG 2.2 AA expectations for keyboard use, focus, labels, error handling, contrast and reduced motion.

## Non-goals

- Real payment collection, real email delivery, courier label generation or a live WEEE recycler integration.
- A staff back-office, inventory system or customer accounts.
- Stating real testimonials, review scores or verified carbon savings. The proposal is a formative draft with planning estimates, so the site labels these clearly.
- A native mobile application.

## Anti-goals

- Making the site look like a generic corporate repair chain or a purple-gradient template.
- Hiding prices, warranty exclusions or the fact that prices are from-prices confirmed after assessment.
- Making a booking that appears to succeed without actually persisting or checking capacity.
- Using colour alone to signal errors or status.

## Constraints and assumptions

- **Runtime:** Node 26, npm 11, Windows development machine.
- **Stack:** React + TypeScript + Vite front end; Express API; JSON-file persistence; Zod shared validation; self-hosted variable fonts; plain CSS with design tokens.
- **Server data:** `server/data/bookings.json` by default, overridable with `RELOOP_DATA_FILE` for tests and e2e.
- **Brand palette (derived from the supplied logo):** forest `#0B4A3B`, deep green `#0D3D33`, teal `#149C80`, navy `#14213D`, lime accent `#D8F25A`, warm cream `#F6F2E8`, paper `#FCFAF5`, ink `#14201B`.
- **Typography:** Fraunces Variable for editorial display headings; Manrope Variable for body and controls. Both self-hosted via Fontsource.
- **Student discount:** 15% off the repair price. A `.ac.uk` email verifies instantly; otherwise the discount is applied as "student ID check at drop-off".
- **Price model:** common repairs priced from £45 to £85, stored in integer pence. Student discount is recalculated on the server.
- **Availability:** studio Monday–Saturday, six slots/day, capacity 2; campus pop-up Wednesdays, four slots/day, capacity 3; postal Monday–Friday, one tracked-post option. Dates are generated in Europe/London time for the next 21–28 days, excluding slots within the next hour.
- **Warranty:** 6 months on parts and labour, presented as planned terms.
- **Impact assumptions:** 0.2 kg of e-waste avoided and 12 kg CO2e avoided per repair, explicitly labelled as illustrative planning assumptions until validated.
- **Contact details:** `hello@relooptech.co.uk` as the concept contact address; full studio address is described as shared after booking rather than invented.

## Approaches considered

1. **Static landing page with a contact form (rejected).** Cheap and simple, but does not deliver the proposal's estimator, student check, capacity-aware booking or cancellation journey.
2. **Front-end-only SPA with localStorage bookings (rejected).** Good for a visual mockup, but pricing and availability would be client-trusted and bookings would vanish across browsers. It would not feel "fully functioning".
3. **Vite React SPA + Express JSON API (chosen).** Keeps a fast, polished client experience while putting validation, discount calculation, capacity checks, persistence and cancellation on the server. A single `npm start` serves both the API and built site, and Vite's dev proxy keeps development simple. JSON storage avoids native database build friction for a prototype while remaining replaceable later.

## Design direction

- **Purpose:** turn a broken-device problem into a booked repair with minimal anxiety.
- **Audience:** London students who are price-sensitive, time-poor and wary of hidden repair costs.
- **Tone:** warm, direct, quietly optimistic, editorially confident. Short sentences. No corporate jargon.
- **Memorable detail:** a repair-ticket estimator with dashed stub, circular cut-outs and a large editorial serif price, sitting on a deep forest panel with a loop motif. The "loop" idea recurs in circular badge shapes, ticketing and progress bars.
- **Visual system:** flat colour blocks, thin warm borders, generous type scale, lime accents used sparingly, real brand mark from the supplied logo. No gradients, stock photography or emoji icons. Icons come from Lucide.
- **Responsive contract:** 320px, 375px, 390px, 768px, 820px, 1024px, 1280px and 1440px, plus short-landscape 667×375 and 844×390. Navigation collapses to an accessible mobile menu under 920px; booking summary stacks below the form below 980px; all touch targets at least 44px.

## Pages and content

1. **Home (`/`)**
   - Hero: "Your device isn't done yet." + live repair-ticket estimator + primary/secondary CTAs.
   - Promise strip: upfront prices, 6-month warranty, 15% student discount, WEEE recycling.
   - Popular repairs: four highest-intent repair cards.
   - How it works: four steps + "quote first, work second" promise.
   - Student discount band: 15% explanation with worked example and verification rules.
   - Impact section: live bookings counter + Year 1 target + labelled planning estimates.
   - Ways to repair: studio, campus pop-up, postal cards linking into prefilled booking.
   - Closing CTA band.

2. **Repairs & prices (`/services`)**
   - Category filter (all / phones / laptops), student-price toggle, full repair cards with standard/student prices, duration and inclusions.
   - "What's included" strip and transparent "from-price" explanation.

3. **How it works (`/how-it-works`)**
   - Four-step process, three handover methods, 6-month warranty coverage/exclusions, what happens to replaced parts.

4. **Impact (`/impact`)**
   - Live tracker, SDG 12/13 framing, measurement assumptions, studio practices and CTA.

5. **Help (`/help`)**
   - Search-free FAQ accordion using native `<details>`, contact card and manage-booking link.

6. **Book a repair (`/book`)**
   - Four steps: repair & student status → method, date & time (API availability) → contact/device/address details → review & confirm.
   - Sticky order summary with server-verified totals after confirmation.
   - Error summary focus management, inline errors, loading/error/empty states for availability, API conflict recovery.
   - Supports `?repair=`, `?student=1` and `?method=` prefill.

7. **Booking confirmed (`/booking/:reference`)**
   - Reads the booking from router state or session storage; success message, reference, full summary, next steps and student-ID reminder if needed.

8. **Manage booking (`/manage`)**
   - Reference + email lookup, booking details, two-step cancellation confirmation, cancelled state.

9. **Not found page** for unknown routes.

## API contract

- `GET /api/health` → health status.
- `GET /api/availability?method=studio|popup|postal` → days and slots with remaining capacity.
- `POST /api/bookings` → validates payload, recalculates price, enforces slot capacity, creates booking; `201 { data: booking }`.
- `POST /api/bookings/lookup` → `{ reference, email }` → booking or generic `404`.
- `POST /api/bookings/:reference/cancel` → `{ email }` → cancelled booking; `409` if already cancelled.
- `GET /api/stats` → active booking count, planned target and labelled impact estimates.

Errors use `{ error: { code, message, details? } }`. Validation failures return `422`; capacity conflicts return `409`; not found returns `404`.

## Content states

- **Loading:** availability and stats show stable skeleton/placeholder text and `aria-busy`; submit buttons show in-progress text and disable.
- **Empty:** unavailable days show a recovery message and email link; no booking lookup results use a generic not-found message.
- **Error:** API/network failures show a clear recovery action (retry, choose another slot, or email the studio).
- **Partial:** stats failure leaves static Year 1 target visible and marks the live counter unavailable.
- **Success:** confirmation page shows reference, summary and next steps; cancellation updates status in place.
- **Permission:** no user account exists. Booking lookup is gated by matching reference and email, returning a generic failure when either is wrong.

## Review focus

- Duplicate or tampered client prices must never override server-side quote calculation.
- Slot capacity must be enforced on the server, including after cancellations free a place.
- A non-`.ac.uk` student email must clearly show "ID check at drop-off" rather than claiming instant verification.
- A failed fetch or exhausted availability must never leave the booking flow stuck without a recovery action.
- Long names, notes, brand names and error messages must wrap cleanly at 375px without horizontal scrolling.
