# FinanceAI — Design Direction & Apple Design System

## Reading & Dials

> Reading this as: **B2B/SMB WhatsApp Commerce & Bookkeeping Platform** for **Indonesian business owners and individuals**, in an **Apple-inspired tactile & high-clarity financial interface** style, dial **ENERGY 2 / RHYTHM 2 / MOTION 2**.

- **ENERGY 2 (Balanced):** Confident typographic hierarchy, high-contrast surfaces, and real product mockups without decorative noise.
- **RHYTHM 2 (Consistent with purposeful breaks):** Alternating split-showcase for core features, 3-column workflow cards for WhatsApp automation steps, and focused CTA banner.
- **MOTION 2 (Fluid, spring-driven & interruptible):** Critically damped springs (`damping: 1.0`, `response: 0.35s–0.45s` / `type: "spring", bounce: 0, duration: 0.4`) for entrances and layout shifts, instant `:active` press feedback (`scale(0.97)`, `100ms ease-out`), and trigger-anchored `transform-origin` on popovers, dropdowns, and selects.

---

## Core Palette (R-29: 2 Core + 1 Brand Accent + Semantic Status)

1. **Surface Neutrals (Core 1 & 2):** Warm-cool Zinc/Slate (`--background`, `--card`, `--muted`, `--border`) providing 4.5:1+ WCAG AA contrast in both Light and Dark themes.
2. **Brand Accent (1 Accent):** Royal Blue (`#2563eb` / `blue-600`, `dark:blue-400`) used deliberately for primary CTAs, active navigation indicators, and key focus highlights.
3. **Financial Semantics:**
   - **Income / Paid / Healthy:** Emerald (`#10b981` / `emerald-600`)
   - **Expense / Alert / Danger:** Rose/Red (`#f43f5e` / `rose-600`)
   - **Pending / Warning:** Amber (`#f59e0b` / `amber-600`)

---

## Typography & Hierarchy (Apple §15)

- **Typeface:** `Inter` with `font-optical-sizing: auto` and platform system fallbacks.
  - *Reason:* High x-height and open counters keep dense financial tables, Indonesian currency strings (`Rp 3.500.000`), and WhatsApp chat previews legible at 12px–16px on mobile screens.
- **Tracking & Leading:**
  - Display & H1 (`2.25rem–3.75rem`): `letter-spacing: -0.025em`, `line-height: 1.12`.
  - H2 & Section Titles (`1.5rem–2.25rem`): `letter-spacing: -0.02em`, `line-height: 1.2`.
  - H3 & Card Titles (`1.125rem–1.25rem`): `letter-spacing: -0.01em`, `line-height: 1.3`.
  - Body Copy (`1rem`): `letter-spacing: 0`, `line-height: 1.6`.
  - Form Controls: `16px` (`text-base`) on mobile viewports to prevent iOS Safari focus auto-zoom, `14px` (`md:text-sm`) on desktop.
  - Numeric Values: `font-variant-numeric: tabular-nums` so currency columns align vertically.

---

## One-Line Reasons for Major Decisions (R-31)

- **Color:** Royal Blue (`blue-600`) signals financial trust and pairs with Emerald (income) and Rose (expense) without visual clutter.
- **Layout:** Split hero with live WhatsApp mockup followed by alternating feature showcases proves the product workflow before asking for signup.
- **Typography:** `Inter` with optical sizing, negative heading tracking, and `tabular-nums` keeps financial numbers and chat bubbles crisp at every breakpoint.
- **Spacing:** `4rem–7rem` vertical section rhythm on landing pages and compact `1rem–1.5rem` grid gaps in the dashboard separate marketing narrative from dense operational tools.
- **Cards:** Bordered cards (`rounded-2xl`) group related financial metrics and mobile transaction rows into scannable, touch-friendly units.
- **Materials (R-10):** Translucent blur (`backdrop-filter: blur(20px) saturate(180%)`) is restricted strictly to floating navigation chrome (`LandingNavbar` and `Topbar`) so scrolling content remains anchored underneath.
- **Motion (R-19 & Apple §1–§14):** Critically damped springs (`bounce: 0, duration: 0.4`), `:active` press scaling (`0.97`), and trigger-anchored popovers provide immediate physical feedback while honoring `prefers-reduced-motion`.

