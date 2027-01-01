# ReLoop Tech — Design System Master File

> **Logic:** when building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, follow the rules below. This file was adapted from the generated template
> on 2026-12-19 to match the approved ReLoop Tech brand in `src/styles/tokens.css`.

**Project:** ReLoop Tech — sustainable phone and laptop repair for London students
**Category:** Local repair service / student-focused booking site
**Visual direction:** Warm editorial repair-ticket — forest green, ink, cream paper, lime highlights
**Token source of truth:** `src/styles/tokens.css`

---

## Global Rules

### Color Palette

| Role | Hex | CSS Variable | Usage |
|------|-----|--------------|-------|
| Brand primary | `#0B4A3B` | `--forest` | Primary buttons, links, brand surfaces |
| Deep forest | `#0D3D33` | `--forest-deep` | Dark section backgrounds |
| Forest dark | `#082E26` | `--forest-dark` | Selected chips, footer, dark focus surround |
| Ink | `#14201B` | `--ink` | Body text on paper/cream |
| Ink soft | `#3C4A43` | `--ink-soft` | Secondary text |
| Muted | `#5B665F` | `--muted` | Hints, meta text (AA on paper/cream) |
| Accent lime | `#D8F25A` | `--lime` | Highlights, eyebrows on dark, focus ring on dark |
| Lime soft | `#EEF8BD` | `--lime-soft` | Soft highlight backgrounds |
| Teal | `#149C80` | `--teal` | Supporting accents |
| Teal deep | `#0A6E5B` | `--teal-deep` | Eyebrows, success text, focus ring |
| Teal soft | `#D9EFE8` | `--teal-soft` | Success / info callouts |
| Navy | `#14213D` | `--navy` | Contrast slab / editorial accents |
| Paper | `#FCFAF5` | `--paper` | Cards, surfaces, text on dark |
| Cream | `#F6F2E8` | `--cream` | Page and alternating section backgrounds |
| Cream deep | `#ECE5D6` | `--cream-deep` | Inset panels, dividers on cream |
| Line | `#D8D2C4` | `--line` | Standard borders |
| Line strong | `#B9B2A2` | `--line-strong` | Stronger control borders |
| Danger | `#A92B20` | `--danger` | Error text, destructive outline |
| Danger dark | `#7D1F17` | `--danger-dark` | Error hover / emphasis |
| Danger soft | `#FBE7E3` | `--danger-soft` | Error summary and alert background |
| Warning | `#8A5A06` | `--warning` | Pending / caution text |
| Warning soft | `#FDF1D6` | `--warning-soft` | Pending ID callouts |
| Success | `#0A6E5B` | `--success` | Confirmed states |

**Color notes:** Greens carry the brand; lime is an accent only (never body text
on light backgrounds). No decorative gradients. Text/background pairs must meet
WCAG AA (4.5:1 body text, 3:1 large text and UI boundaries).

### Typography

- **Display / headings:** `Fraunces Variable` (self-hosted via `@fontsource-variable/fraunces`), fallback Georgia, serif.
- **Body / UI:** `Manrope Variable` (self-hosted via `@fontsource-variable/manrope`), fallback Segoe UI, system-ui, sans-serif.
- **Mood:** editorial, warm, tactile repair-ticket; serif display with tight tracking against sturdy sans body.
- **No third-party font requests** (CSP is self-only and fonts are bundled by Vite).

| Token | Size | Usage |
|-------|------|-------|
| `--text-xs` | `0.78rem` | Labels, meta, chip captions |
| `--text-sm` | `0.875rem` | Hints, footnotes |
| `--text-base` | `1rem` | Body copy |
| `--text-md` | `1.0625rem` | Lead paragraphs |
| `--text-lg` | `clamp(1.15rem, 1.4vw, 1.3rem)` | Card titles |
| `--text-xl` | `clamp(1.4rem, 2vw, 1.7rem)` | Sub-headings |
| `--text-2xl` | `clamp(1.8rem, 2.6vw, 2.35rem)` | Section headings |
| `--text-3xl` | `clamp(2.2rem, 3.6vw, 3.2rem)` | Page hero headings |
| `--text-hero` | `clamp(2.7rem, 5.2vw, 4.6rem)` | Home hero headline |

Line heights: `--leading-tight: 1.05` (display), `--leading-snug: 1.2`, `--leading-body: 1.65`.

### Spacing Variables

| Token | Value | Usage |
|-------|-------|-------|
| `--space-1` | `0.25rem` / 4px | Tight gaps |
| `--space-2` | `0.5rem` / 8px | Icon gaps, inline spacing |
| `--space-3` | `0.75rem` / 12px | Control padding |
| `--space-4` | `1rem` / 16px | Standard gaps |
| `--space-5` | `1.5rem` / 24px | Card padding |
| `--space-6` | `2rem` / 32px | Section inner spacing |
| `--space-7` | `3rem` / 48px | Large gaps |
| `--space-8` | `4rem` / 64px | Section blocks |
| `--space-9` | `6rem` / 96px | Hero spacing |

Layout tokens: `--container: 1200px`, `--container-narrow: 1040px`,
`--gutter: clamp(1.15rem, 4vw, 2.5rem)`, `--section-y: clamp(3.5rem, 7vw, 6.5rem)`.

### Radius, Elevation and Motion

| Token | Value | Usage |
|-------|-------|-------|
| `--radius-xs` / `--radius-sm` | `6px` / `10px` | Chips, inputs |
| `--radius-md` / `--radius-lg` | `16px` / `24px` | Cards, panels |
| `--radius-xl` / `--radius-pill` | `34px` / `999px` | Feature panels, pills |
| `--shadow-sm` | `0 1px 2px rgba(20,32,27,.06), 0 2px 6px rgba(20,32,27,.05)` | Subtle lift |
| `--shadow-md` | `0 10px 30px -18px rgba(11,74,59,.4), 0 2px 8px rgba(20,32,27,.06)` | Cards, buttons |
| `--shadow-lg` | `0 30px 60px -30px rgba(8,46,38,.45), 0 10px 24px -16px rgba(8,46,38,.3)` | Hero tickets, overlays |
| `--dur-fast` / `--dur-mid` | `140ms` / `240ms` | Hover / state transitions |
| `--ease-out` | `cubic-bezier(0.22, 0.61, 0.36, 1)` | Standard easing |

Motion rules: transitions stay in the 140–240 ms band; no layout-shifting hover
transforms. All looping/marquee motion stops under
`@media (prefers-reduced-motion: reduce)` (in `base.css`). Focus rings:
`--focus-ring` (light surfaces) and `--focus-ring-dark` (forest surfaces), 3px
offset rings in `--teal-deep` / `--lime`.

---

## Component Specs

### Buttons (`.btn`)

- Base: inline-flex, pill-ish radius, Manrope 700, min height 44px, `cursor: pointer`,
  transition on background/colour/transform, `:active` press, disabled reduced opacity.
- Variants: `.btn--primary` (lime on forest-dark ink), `.btn--dark` (forest/paper),
  `.btn--outline` (bordered on light), `.btn--ghost`, `.btn--ghost-light` (on dark
  sections), `.btn--danger`, `.btn--danger-outline`.
- Focus: `:focus-visible` uses the shared focus-ring variables; never remove
  outlines without a replacement of at least equal visibility.
- Icons: Lucide SVGs sized 18–20px with `aria-hidden="true"`; trailing arrows nudge
  on hover only.

### Cards and tickets

- Repair cards, estimate card, method cards and “ticket” panels use `--paper` or
  `--cream` surfaces, 1.5px `--line` borders and `--radius-md`/`--radius-lg`.
- Selected radio cards (repair choice, method choice, date chips, slots) use a
  forest-dark fill with paper text and a lime indicator — never colour alone.
- Hover lift is shadow/colour only (no scale transforms that reflow neighbours).

### Inputs and fields (`.input`, `.select`, `.textarea`)

- 1.5px `--line-strong` border, `--paper` background, 16px minimum font size on
  mobile to prevent zoom, 44px minimum height.
- Labels are always visible; hints and errors are wired through
  `aria-describedby`; invalid fields set `aria-invalid="true"` and use
  `--danger` border/text.
- Focus uses the visible teal focus ring; placeholders are hints only, never labels.

### Error summary and alerts

- `.error-summary` is a focusable group (`role="group"`, `tabIndex={-1}`) rendered
  at the top of the form after a failed continue/confirm action, with an `h2`
  and a list of in-page links to `#field-*` containers.
- Availability failures use a `role="alert"` panel with a **Try again** button.
- Success confirmation uses a polite status region and a reference box.

### Navigation

- Sticky header with compact brand lockup (mark + “ReLoop Tech” wordmark), primary
  nav on ≥ 1024px and an accessible mobile disclosure menu below that.
- The mobile toggle exposes `aria-expanded` and `aria-controls`; Escape closes the
  menu and returns focus to the toggle; following a link closes it.
- Active links set `aria-current="page"`.
- Skip link is the first focusable element and targets `#main-content`.

---

## Style Guidelines

**Style:** Warm editorial / repair-ticket craft

**Keywords:** forest green, cream paper, lime highlighter, serif display, ticket
stubs, dashed rules, stamp-like labels, generous whitespace, tactile borders,
honest disclaimers.

**Key effects:** soft paper shadows, dashed ticket perforations, sticker-like
eyebrows, gentle underline/arrow nudges, honouring reduced motion.

### Photography

- One real, licensed editorial photo is used in the home hero: a technician
  repairing a phone board under a microscope (Tima Miroshnichenko / Pexels,
  Pexels License), self-hosted under `public/images/`.
- Present the photo as a slightly rotated print with a paper border and a small
  caption/credit so it reads as part of the repair-ticket collage.
- Keep descriptive alt text, responsive `srcset`, and visible attribution in the
  hero caption. Full provenance lives in `docs/CREDITS.md`.
- Do not introduce generic AI-generated or unlicensed stock imagery elsewhere.

### Marketplace, gallery and exchange components

The Parts Exchange and Used Parts Marketplace extend the same editorial
repair-ticket system in `src/styles/marketplace.css`; they do not introduce a
new palette or typography.

- **Authentic photos only:** listing photos are the seller's real uploaded
  originals (1–6 public); trade-in photos are private (1–8, owner/admin only).
  Never substitute stock, placeholder or AI imagery for a real part photo.
  Missing or broken images show the drawn placeholder
  **“No real product photo available.”** Listing cards show the real photo at a
  4:3 ratio, condition text badge, price, brand/model and seller name.
- **Upload UI states publicly:** the listing photo step includes an explicit
  statement that listing photos are public; the trade-in step states photos stay
  private. Uploads accept JPEG/PNG/WebP only via magic-byte validation, 8 MB
  max, with previews and removable thumbnails.
- **Gallery (`PhotoGallery`):** main image plus real button thumbnails with
  `aria-pressed`, arrow-key navigation, a polite photo counter (`Photo X of Y`),
  and a zoom view in a modal dialog (`.photo-zoom`) with focus trap, Escape to
  close and focus restored to the opening control. Works with one image, a
  broken image and extreme aspect ratios.
- **Listing cards (`.mp-card`):** paper surface, 1.5px line border, 4:3 media
  box, condition badge in text (never colour alone), dashed/ticket price
  styling, hover lift via shadow only. Grid is responsive with no horizontal
  overflow at 375 px.
- **Filter bar (`FilterBar`):** collapsible disclosure on small screens,
  removable active-filter chips, clear-all, search/price forms with pound
  inputs converted to integer pence; result count announced via
  `aria-live="polite"`. Active filters and pagination stay in the URL.
- **Itemised tickets (`ExchangeSummary`):** dashed-stub rows for part price,
  trade-in credit (`−`), fee, postage and payable total; payable total in large
  Fraunces; values come from server/authoritative props and are never
  recomputed by the component.
- **Buttons and lime:** one primary lime action per view (for example Buy,
  Publish listing, Continue). Secondary actions are outline/ghost buttons.
- **Status badges (`.mp-badge`):** text + optional icon, never colour alone;
  tones map to the existing success/warning/danger/info/lime/dark tokens.
- **Forms:** every marketplace/exchange/admin form reuses `ErrorSummary`
  (focusable group linking to `#field-*` targets) and `Field` components with
  visible labels, hints, inline errors and `aria-describedby`. Multi-step flows
  show labelled step progress with `aria-current="step"`, move focus to the new
  step heading on advance and keep text labels (not dots alone).
- **Recorded payment state:** when card payments are unavailable, checkout is
  replaced by an explicit warning panel headed **“Pay on collection — an admin
  will mark this paid.”** with the reference and a dashboard link; never pretend
  a card was charged.
- **Dashboards and admin (`.dash*`):** cream page background, paper panels,
  sticky-free shell with horizontal-scroll tab navigation on mobile (tabs are
  real links with `aria-current="page"`), stat cards with large Fraunces values,
  status/text-plus-icon badges, confirm dialogs before destructive actions
  (remove listing, cancel order, suspend account, reject trade-in).
- **Tables:** wrap every table in `.mp-table-wrap` (`overflow-x: auto`,
  `min-width: 0`) so wide admin/ledger tables scroll inside their panel instead
  of overflowing the page at 375 px; captions are provided for screen readers.
- **Empty, loading and error states:** skeletons for card lists, `aria-busy`
  loading text, page-specific empty copy with a next action (clear filters,
  browse used parts/exchange parts, list a part) and retry buttons on failure
  that preserve entered form data. Success notices include a reference and a
  link back to the relevant dashboard tab.
- **Plain text copy:** descriptions, defects and rejection reasons render with
  `white-space: pre-wrap` (`.mp-prose`) and no `dangerouslySetInnerHTML`.
- **Accessibility checks:** every new page is scanned by axe-core with no
  serious/critical violations, and overflow-checked at 320, 375, 390, 768, 820,
  1024, 1280 and 1440 px, plus short-landscape 667×375 and 844×390 (see
  `src/e2e/accessibility.spec.ts` and `responsive.spec.ts`).

### Page Pattern

**Pattern Name:** Transparent pricing → low-friction booking → reassurance

- **Conversion strategy:** show real from-prices and the 15% student discount
  before asking for details; persistent “Book a repair” CTA in the header; the
  price estimator links into `/book` with `repair` and `student` prefilled.
- **CTA placement:** header primary CTA + hero primary CTA + estimator “Book
  this repair” + repeating page CTAs below the fold.
- **Section order:** Hero (clear promise + from-price + CTA) → popular repairs /
  estimator → how it works & warranty → student discount → impact tracker
  (illustrative) → FAQs → final CTA.
- **Trust cues:** 6-month parts and labour warranty, WEEE recycling, transparent
  “final price confirmed before work starts” note, prototype/estimate labels.

---

## Anti-Patterns (Do NOT Use)

- ❌ Hidden pricing or “contact us for a quote” as the only price signal
- ❌ Presenting illustrative prices, survey stats or impact figures as verified facts
- ❌ Emojis as icons — use Lucide SVG icons only
- ❌ Missing `cursor: pointer` on clickable controls
- ❌ Low-contrast text or lime text on light backgrounds
- ❌ Relying on colour alone for selection or errors
- ❌ Invisible focus states or removed outlines
- ❌ Animations that ignore `prefers-reduced-motion`
- ❌ Generic AI-stock imagery, gradients or purple SaaS styling
- ❌ Stock, AI-generated or placeholder photos presented as a seller's actual part
- ❌ Silently modifying or re-encoding original uploaded photos
- ❌ Presenting illustrative trade-in/listing prices as guaranteed offers
- ❌ Content hidden behind fixed navbars; horizontal scrolling on mobile
- ❌ Wide tables or long titles breaking the 375 px viewport (use scroll wrappers and `overflow-wrap: anywhere`)

---

## Pre-Delivery Checklist

Before delivering UI code, verify:

- [x] No emojis used as icons (Lucide SVG set used throughout)
- [x] All interactive controls have visible focus states
- [x] `prefers-reduced-motion` respected (marquee and long animations disabled)
- [x] Text contrast meets 4.5:1 (axe-core scans pass on all pages)
- [x] Responsive at 320, 375, 390, 768, 820, 1024, 1280 and 1440 px (plus short-landscape 667×375 and 844×390) with no horizontal overflow
- [x] Touch targets ≥ 44px for primary controls
- [x] Active nav state announced with `aria-current="page"`
- [x] Mobile menu closes on link click and Escape, restoring focus
- [x] Illustrative figures are clearly labelled as planning estimates
- [x] No content hidden behind the sticky header

_Last verified against the implementation on 2026-12-24 via the Vitest and
Playwright/axe suites described in `README.md` (including the exchange,
marketplace, account and admin surfaces)._
