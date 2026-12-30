# NAILS & LASHES BY NEHA — DESIGN SYSTEM & COMPLETE PAGE SPECIFICATIONS

**Document Status:** Design & Specification Baseline (Prompt 04)  
**Date:** 30-12-2026  
**Architecture Reference:** `docs/FINAL_ARCHITECTURE_AND_IMPLEMENTATION_PLAN.md`  
**Brand Identity:** Nails & Lashes by Neha (`@nails_by_nehaaaaa`) | Primary Accent: `#E85D75`  
**Visual Merchandising Reference:** `https://nailin.it/` (structural inspiration only — zero copied brand assets, copy, or layouts)

---

## 1. Visual Reference Analysis (`nailin.it` → Nails & Lashes by Neha)

### Useful Merchandising & UX Principles Adapted
| Principle Observed | How Nails & Lashes by Neha Adapts It Distinctively |
|---|---|
| **Editorial White/Warm-Neutral Canvas** | Preserve our signature warm ivory (`#FAF7F5`) and soft blush (`#F8EEF0`) atelier palette rather than stark cold white, letting nail colours and macro gloss stand out naturally. |
| **Visual Shape, Length & Finish Discovery** | Introduce scannable horizontal visual filter pills (Almond, Coffin, Square, Oval, Stiletto; Glossy, Chrome, French, Matte) directly above product grids and on the homepage. |
| **High-Craft Product Cards** | Clean `3:4` portrait photography with hover secondary-angle image swap, subtle quick-add drawer trigger, shape/finish metadata chip, and clear ₹ pricing with sale strikethrough—no cluttered overlays. |
| **Confidence-Building Merchandising** | Surface "What's Included" (prep kit, adhesive tabs, glue, file), wear-time indicators, and an instant Size Guide modal right inside the purchase decision zone. |
| **Frictionless Mobile Shopping** | Sticky bottom CTA bar on Product Details and Booking pages, horizontal swipeable filter pills, and thumb-friendly drawers instead of cramped desktop sidebars. |
| **Unified Salon + Press-On Brand Identity** | Unlike press-on-only brands, seamlessly bridge **Handcrafted Press-On Sets**, **Bespoke Custom Requests**, **Studio Nail & Lash Appointments**, and our **Upload-First AI Nail Stylist**. |

---

## 2. Brand Design System & Tokens

### 2.1 Colour Palette & Semantic Tokens

| Token | Hex | Usage |
|---|---|---|
| `--color-brand-primary` | `#E85D75` | Primary brand accent, icons, borders, focus rings, large text (`3.36:1` with white — **large text / UI only**) |
| `--color-brand-primary-hover` | `#D14962` | Accent hover state (`4.34:1` with white — large text / UI only) |
| `--color-brand-primary-accessible` | `#C43B55` | Accessible filled buttons & normal-size white-on-brand text (**`5.12:1` — verified WCAG AA normal**) |
| `--color-brand-primary-active` | `#B83B52` | Pressed/active state (**`5.55:1` — verified WCAG AA normal**) |
| `--color-brand-secondary` | `#8E3A59` | Deep plum-rose accent (**`7.24:1` with white / `6.79:1` on `#FAF7F5` — WCAG AA/AAA verified**) |
| `--color-brand-softpink` | `#FADADD` | Text selection highlight, subtle pill fills, soft accents |
| `--color-bg-canvas` | `#FAF7F5` | Global page background (warm alabaster) |
| `--color-bg-surface` | `#FFFFFF` | Cards, modals, drawers, inputs, admin tables |
| `--color-bg-blush` | `#F8EEF0` | Editorial highlight bands, promo banners, selected radio cards |
| `--color-text-primary` | `#1E1A1D` | Primary headings, prices, dark primary buttons |
| `--color-text-secondary` | `#6E6368` | Body copy, descriptions, secondary labels (≥ 4.6:1 on `#FAF7F5`) |
| `--color-text-muted` | `#8B8086` | Captions, timestamps, helper text (large/bold or decorative only) |
| `--color-border-subtle` | `#EDE4E6` | Card borders, table dividers, input borders |
| `--color-border-strong` | `#D8C8CC` | Hover borders, active outline borders |
| `--color-status-success` | `#0F766E` / bg `#ECFDF5` | Confirmed order/booking, in-stock, verified payment |
| `--color-status-warning` | `#B45309` / bg `#FFFBEB` | Pending payment, hold countdown, low stock, quote sent |
| `--color-status-error` | `#BE123C` / bg `#FFF1F2` | Payment failed, validation error, out of stock, slot conflict |
| `--color-status-info` | `#4338CA` / bg `#EEF2FF` | In production, shipped, processing, informational banner |

**Interactive States:**
- **Focus Ring:** `2px solid #E85D75` with `2px` offset (`focus-visible:outline-2 focus-visible:outline-[#E85D75] focus-visible:outline-offset-2`).
- **Disabled:** `opacity-50 cursor-not-allowed pointer-events-none`.
- **Dark Primary Button:** bg `#1E1A1D` → hover `#E85D75` → active `#B83B52`, text `#FFFFFF`.
- **Brand Primary Button:** bg `#E85D75` → hover `#D14962` → active `#B83B52`, text `#FFFFFF`.

### 2.2 Typography System

*Addresses Prompt 01 audit finding where `.font-serif` was previously aliased to `Plus Jakarta Sans`.*

- **Editorial Display Font:** `Cormorant Garamond` (weights `500`, `600`, `700`; italic `400/500`) — used for editorial hero headlines, section display titles, and luxury pull-quotes.
- **UI & Body Sans Font:** `Plus Jakarta Sans` (weights `300`, `400`, `500`, `600`, `700`, `800`) — used for navigation, product titles, prices, buttons, forms, and Management Portal tables.
- **Font Loading & Performance:** Load via Google Fonts with `display=swap`, `<link rel="preconnect">`, and fallback metric-matched system stacks (`Georgia, serif` / `system-ui, sans-serif`) to prevent layout shift (CLS).

| Style Token | Font | Desktop Size / Line Height | Mobile Size | Weight / Tracking |
|---|---|---|---|---|
| `display-hero` | Display Serif | `56px / 1.05` | `36px / 1.08` | `600` / `-0.02em` |
| `h1` | Display Serif | `42px / 1.12` | `30px / 1.15` | `600` / `-0.02em` |
| `h2` | Display Serif | `32px / 1.18` | `24px / 1.2` | `600` / `-0.015em` |
| `h3` | Plus Jakarta Sans | `20px / 1.3` | `18px / 1.3` | `600` / `-0.01em` |
| `body-md` | Plus Jakarta Sans | `15px / 1.6` | `14px / 1.6` | `400` / `0` |
| `body-sm` | Plus Jakarta Sans | `13px / 1.5` | `13px / 1.5` | `400` / `0` |
| `caption` | Plus Jakarta Sans | `11px / 1.4` | `11px / 1.4` | `500` / `0.04em` (uppercase eyebrows) |
| `button` | Plus Jakarta Sans | `13px / 1` | `13px / 1` | `600` / `0.02em` |
| `price` | Plus Jakarta Sans | `16px–24px / 1.1` | `15px–20px` | `700` / `tabular-nums` |

### 2.3 Visual Language Tokens

- **Spacing Scale (4px base):** `4, 8, 12, 16, 20, 24, 32, 48, 64, 80, 96px`. Section vertical rhythm: `56px` mobile, `80px–96px` desktop.
- **Container & Grid:** Max width `1280px` (`max-w-7xl`), horizontal gutter `16px` mobile / `24px` tablet / `32px` desktop. 12-column desktop grid; 2-column mobile product grid (`gap-3.5`), 3-column tablet, 4-column desktop (`gap-6`).
- **Border Radius:** Pills/CTAs `9999px` (`rounded-full`); Cards/Sections `20px–24px` (`rounded-2xl`/`rounded-3xl`); Inputs/Inner thumbnails `12px` (`rounded-xl`); Status chips `9999px`.
- **Elevation / Shadows:**
  - `shadow-xs`: `0 1px 2px rgba(30,26,29,0.05)` (cards, header)
  - `shadow-md`: `0 8px 24px rgba(30,26,29,0.08)` (hover cards, floating AI chat button)
  - `shadow-xl`: `0 20px 48px rgba(30,26,29,0.14)` (modals, slide-over drawers)
- **Image Ratios:** Product cards & lookbook `3:4`; Service cards `4:3`; Hero banners `16:9` desktop / `4:5` mobile; Gallery tiles `4:5` or `1:1`; AI hand workspace dynamic natural aspect ratio (no cropping/letterboxing).
- **Motion & Animation Principles:**
  - Fast, tactile transitions (`150ms–250ms cubic-bezier(0.22, 1, 0.36, 1)`); modal/drawer entrances `250ms–320ms`.
  - Respect `prefers-reduced-motion: reduce` (disable marquee auto-scroll and Framer Motion parallax/transforms).
  - Never block user input during animations.

---

## 3. Core UI Component Specifications

1. **Buttons & Links:** Variants: `Primary Dark` (`#1E1A1D`), `Primary Brand` (`#E85D75`), `Secondary Outline` (`border-[#EDE4E6] bg-white`), `Ghost`, `Destructive` (`#BE123C`). Sizes: `sm` (`36px`), `md` (`44px` min mobile tap target), `lg` (`50px`). Loading state embeds inline spinner + preserves button width + `disabled`.
2. **Product Cards:** `3:4` image container with hover second-image crossfade, top-left badge (`Bestseller` / `New` / `Low Stock` / `Sold Out`), top-right Wishlist heart (`40px` touch target), bottom hover `Quick View` + `Quick Add` pill (always visible as compact icon/button on touch devices), below-image Shape/Finish eyebrow, 1-line truncated Title, and `tabular-nums` ₹ price + strikethrough original price.
3. **Service Cards:** `4:3` studio photo, category pill (`Nail Extensions` / `Lash Lift` etc.), title, concise 2-line description, duration chip (`60 mins`), full price + advance booking amount (`₹299 advance`), and `Book Now` primary CTA.
4. **Image Galleries:** Main high-res viewer (`Cloudinary f_auto,q_auto`) + thumbnail rail (desktop left/bottom, mobile swipeable dots) + fullscreen pinch-zoom lightbox.
5. **Navigation & Dropdowns:** Fixed `AnnouncementBar` + `Header` (left luxury menu button, centered wordmark `nails & lashes by neha`, right `AI Stylist` pill + Search + Account + Wishlist + Bag with live counts). Desktop mega-menu / slide-over `LuxuryMenuOverlay` grouping Shop, Services & Booking, Custom Orders, AI Stylist, Gallery, About/Contact.
6. **Search Interface:** Full-screen `SearchOverlay` with debounced query, instant live results split into *Press-On Sets* and *Studio Services*, recent searches, and popular filter shortcuts.
7. **Forms & Validation:** Floating/top labels, `44px` input height, inline client validation on blur + server error mapping below field (`role="alert"`), clear required indicators (`*`), disabled submit during in-flight requests.
8. **Modals & Drawers:** Accessible focus trap, `Escape` to close, backdrop blur, body scroll lock. Slide-over drawers for Cart, Mobile Filters, and Admin Detail Panels; centered modals for Quick View, Size Guide, and Destructive Confirmations.
9. **Badges & Status Indicators:** Semantic pill tokens for Order (`Pending Payment`, `Confirmed`, `In Production`, `Shipped`, `Delivered`, `Cancelled`, `Refunded`), Booking (`Hold Active`, `Confirmed`, `Completed`, `Rescheduled`, `Cancelled`, `Expired`), Payment (`Processing`, `Captured`, `Failed`, `Reconciliation Required`, `Refunded`), and Stock (`In Stock`, `Low Stock`, `Out of Stock`).
10. **Toast Notifications:** Top-right desktop / bottom-above-CTA mobile stack, max 3 visible, auto-dismiss `4s` (`aria-live="polite"`), manual dismiss button.
11. **Loading, Empty & Error States:** Shimmer skeletons matching exact card/table geometry; friendly empty states with clear illustration/icon + primary recovery CTA; inline error banners with Retry button (never blank white screens).
12. **Pagination & Filters:** Desktop sticky filter sidebar / top sort bar; mobile horizontal quick-filter chips + "All Filters" bottom drawer; URL query-string synced; numbered pagination or "Load More" for >24 items.

---

## 4. Public Website Page Specifications (15 Pages)

### Navigation Architecture Diagram

```mermaid
flowchart LR
  HOME["/ Homepage"] --> SHOP["/shop Press-On Store"]
  HOME --> CAT["/category/:slug"]
  HOME --> COL["/collections"]
  HOME --> SRV["/services Nail & Lash Services"]
  HOME --> BOOK["/book Appointment Booking"]
  HOME --> CUST["/custom-order Custom Press-Ons"]
  HOME --> AI["/ai-stylist AI Nail Stylist"]
  HOME --> GAL["/gallery Portfolio"]
  HOME --> QUIZ["/find-your-match Nail Quiz"]
  HOME --> BUND["/bundles Bundle Builder"]
  HOME --> INFO["/about, /contact, /policies/*"]
  SHOP --> PDP["/product/:slug"]
  PDP --> CART["/cart -> /checkout -> /order-confirmation"]
  SRV --> BOOK
```

| # | Page & Route | Main Purpose | Section Order & Content | Primary CTAs | Mobile Behaviour & States | SEO Requirements |
|---|---|---|---|---|---|---|
| **1** | **Homepage** (`/`) | Brand story, dual discovery (Press-Ons + Studio Services) | 1. Editorial Hero Slider → 2. Visual Shape/Finish Discovery Strip → 3. Featured Collections → 4. Best Sellers → 5. Studio Services Spotlight (Nails & Lashes) → 6. Upload-First AI Stylist Promo → 7. Atelier Story & Prep Kit Promise → 8. Verified Reviews → 9. Instagram/Portfolio Marquee → 10. Newsletter + Footer | `Shop Press-Ons`, `Book Appointment`, `Try AI Stylist` | 4:5 hero, 2-col sliders, touch-draggable marquees; skeleton cards while `ProductContext` loads | Title, meta description, OG/Twitter image, LocalBusiness + Organization JSON-LD |
| **2** | **Shop** (`/shop`) | Full press-on catalogue discovery | Breadcrumbs → Header + Search → Active Filter Chips → Left Filter Sidebar (Category, Shape, Length, Finish, Occasion, Price, Stock) + Product Grid + Sort + Pagination | `Quick Add`, `Quick View`, `Clear Filters` | Horizontal quick-shape pills + "Filters" bottom sheet; 2-col product grid; empty state with reset CTA | Canonical `/shop`, dynamic title when filtered, noindex on deep multi-filter combos |
| **3** | **Product Category** (`/category/:slug`) | Focused category landing (Press-On Nails, Nail Care, Accessories, Bundles) | Category Hero Banner → Sub-filters (Shape, Finish, Sort) → Product Grid → Category Care Tips | `Quick Add`, `Explore All` | Compact banner, 2-col grid; 404/Not-Found fallback for invalid slug | Dynamic `<title>` & description per category slug |
| **4** | **Product Details** (`/product/:slug`) | Conversion-focused product showcase | Breadcrumbs → 2-Col Split (Left: Zoomable Cloudinary Gallery; Right: Title, Rating, Price, Stock Badge, Shape/Length/Size Selector + Size Guide Modal, Qty, Add to Bag, Try on AI Stylist) → Accordion (What's Included, Application, Removal, Shipping) → Related Products | `Add to Bag`, `Try in AI Stylist`, `Size Guide` | Swipeable gallery + sticky bottom Add-to-Bag bar; OOS state disables CTA & offers waitlist/similar sets | Product JSON-LD (`Offer`, `price`, `availability`), OG product image |
| **5** | **Collections** (`/collections` & `/collections/:slug`) | Curated editorial lookbooks (Bridal, Everyday, Festive, Chrome) | Editorial Intro → Collection Cards Grid (with item counts & mood descriptions) → Filtered Product Grid | `Explore Collection` | Full-width editorial cards with `4:5` imagery; skeleton loading | Collection title & description |
| **6** | **Services** (`/services`) | Studio nail & lash service menu & pricing | Studio Hero → Category Tabs (`All`, `Nail Extensions`, `Nail Art`, `Lash Extensions`, `Lash Lift`, `Removal & Care`) → Service Cards Grid (duration, full price, advance fee) → Studio Hygiene & Policy Strip → FAQ | `Book Appointment`, `Ask on Contact` | Horizontally scrollable category tabs, stacked service cards with direct `Book` CTA | Service/BeautySalon JSON-LD, local Bengaluru/studio keywords |
| **7** | **Appointment Booking** (`/book`) | End-to-end salon slot reservation | 5-Step Progress Bar → Step 1 Service → Step 2 Artist (or "Any Available") → Step 3 Date & Live Slot Picker → Step 4 Customer Details + Hold Countdown → Step 5 Razorpay Payment & Confirmation | `Continue`, `Hold Slot & Pay Advance` | Full-width step cards, horizontal date strip, 3-col time slot pills, sticky bottom summary bar | `noindex` on confirmation/step query states; clean `/book` title |
| **8** | **Custom Press-On Orders** (`/custom-order`) | Bespoke nail design request & quotation intake | Hero + How It Works (Request → Quote → Approve & Pay → Handcrafted) → Interactive Request Form (Shape, Length, Finish, Nail Size Profile, Occasion, Needed-By Date, Notes, Multi-Image Inspiration Upload via Cloudinary) → Submit Confirmation | `Submit Custom Request` | Stacked form steps, camera/gallery upload preview cards; upload progress + MIME/size error handling | Targeted custom press-on nails meta tags |
| **9** | **Portfolio / Gallery** (`/gallery`) | Authentic visual proof of Neha's studio nail & lash artistry | Header → Category Filter Pills (`All`, `Bridal`, `Chrome`, `French`, `Lashes`, `Custom`) → Masonry/4:5 Cloudinary Grid → Fullscreen Lightbox (with "Book Similar Look" / "Request Custom Set" CTA) | `Book Similar`, `Request Custom Set` | 2-col mobile grid, swipeable lightbox; lazy-loaded Cloudinary thumbnails | Image alt texts, Gallery title & OG image |
| **10** | **About** (`/about`) | Brand story, Neha's craftsmanship, hygiene & cruelty-free promise | Editorial Hero → Founder Story → Atelier Craftsmanship Pillars → Studio Location & Hours → CTA Banner | `Explore Shop`, `Book Studio Visit` | Single-column editorial flow with balanced imagery | Brand story meta description |
| **11** | **Contact** (`/contact`) | Customer support & studio enquiries | Studio Info Cards (Address, Hours, Email, Phone, Instagram `@nails_by_nehaaaaa`) → Validated Enquiry Form → Map/Directions | `Send Message` | Stacked info cards + full-width form; inline validation & submission toast | ContactPage schema |
| **12** | **Search** (`/search`) | Dedicated search results page | Search Input → Result Tabs (`Products`, `Services`) → Grid + Filter Reset | `View Product`, `Book Service` | Mobile 2-col grid; friendly zero-results suggestions | `noindex, follow` |
| **13** | **Nail Discovery Quiz** (`/find-your-match`) | Guided 4-step style & fit recommender | Progress Bar → Step Cards (Lifestyle, Length, Aesthetic, Occasion) → Personalized Live DB Recommendations + Direct Add-to-Bag / Try in AI Stylist | `Next`, `Add Recommended Set` | Large touchable option cards, sticky bottom nav | Interactive quiz meta tags |
| **14** | **Bundle Builder** (`/bundles`) | Build-your-own multi-set bundle with tiered savings | Bundle Tier Banner (e.g., Pick 2 Save 10%, Pick 3 Save 15%) → Eligible Press-On Grid → Live Bundle Tray (slots filled, savings calculated) | `Add Bundle to Bag` | Sticky collapsible bottom bundle tray on mobile | Bundle promo meta tags |
| **15** | **Policies & FAQ** (`/policies/:type`: `shipping`, `returns`, `privacy`, `terms`, `faq`, `sizing-guide`, `care-guide`) | Authoritative store policies & guides (fixes all 11 broken footer links) | Clean Editorial Header → Anchor Sidebar (desktop) → Accordion FAQ / Structured Policy Sections → Support CTA | `Contact Concierge` | Full-width accordion, readable `65ch` measure | Clean indexable policy titles |

---

## 5. E-Commerce Customer Journey Specification

```mermaid
flowchart LR
  A["Homepage / Shop"] --> B["Product Details\n(Gallery + Shape/Size/Qty)"]
  B --> C["Cart Drawer / Cart Page\n(Live Stock + Promo Input)"]
  C --> D["Checkout\n(Saved/New Address + Server Totals)"]
  D --> E["Razorpay Modal\n(Processing State)"]
  E -->|"Verified Captured"| F["Order Confirmed\n(Receipt + Email + Tracking)"]
  E -->|"Failed / Cancelled"| G["Payment Failed State\n(Preserve Cart + Retry CTA)"]
  E -->|"Dropped After Debit"| H["Webhook Reconciliation\n(Auto-Confirm or Auto-Refund)"]
```

- **Variant & Stock Selection:** Clearly show available sizes (`XS`, `S`, `M`, `L`, `Custom` with Size Guide modal), remaining low-stock urgency (`Only 3 left`), and disable `Add to Bag` for `0` stock.
- **Cart Drawer & Cart Page:** Show free-shipping progress bar (₹799 threshold), quantity steppers with stock ceiling, coupon input validated via `POST /api/orders/validate-coupon` (showing server-verified discount description or exact error reason), and itemized subtotal/discount/shipping/total.
- **Checkout & Payment States (Strictly Distinguished):**
  - **Reviewing:** Address selector (saved `customer_addresses` or new address form) + server-verified order summary.
  - **Processing Payment:** Non-dismissible subtle overlay ("Securing your payment with Razorpay… Do not close this window") + button disabled to prevent double-submit.
  - **Verifying Signature:** Brief confirmation spinner ("Verifying transaction…") while `POST /api/payments/verify` runs server-side.
  - **Confirmed (`confirmed`):** Order number, itemized receipt, estimated dispatch, link to `/account/orders/:id`.
  - **Failed / Cancelled (`failed`):** Clear rose alert banner explaining no order was confirmed, cart remains intact, and one-click **"Retry Payment"** button.
  - **Reconciliation Pending (`reconciliation_required`):** Transparent status notice if a payment was captured after stock/session expiry, confirming automatic refund initiation and support reference ID.

---

## 6. Appointment Booking Journey Specification

```mermaid
flowchart LR
  S1["1. Select Service\n(Duration + Price + Advance)"] --> S2["2. Select Artist\n(Specific or Any Available)"]
  S2 --> S3["3. Select Date & Slot\n(Real-Time IST Availability)"]
  S3 --> S4["4. Reserve Slot (10-Min Hold)\n(Customer Details + Countdown)"]
  S4 --> S5["5. Razorpay Payment\n(Advance or Full)"]
  S5 -->|"Server Verified"| S6["Booking Confirmed\n(Calendar Summary + Email)"]
  S5 -->|"Hold Expired / 409 Conflict"| S7["Hold Expired Notice\n(Refresh Available Slots)"]
```

- **Calendar & Slot States:**
  - Monthly/weekly calendar disables past dates and artist non-working/time-off days.
  - Time slots (`Asia/Kolkata` IST) display clear visual states: **Available** (white outline, hover `#E85D75`), **Selected** (`#1E1A1D` fill), **Unavailable / Booked** (muted strikethrough, `disabled`).
- **Temporary Reservation Countdown & Expiry:**
  - Upon proceeding to payment, the server creates a `pending_payment` hold (`hold_expires_at = NOW() + 10 min`).
  - UI renders a prominent amber countdown pill (`Slot reserved for 09:42 — complete payment to confirm`).
  - **Strict Backend Confirmation Rule:** The UI **never** displays "Confirmed" until `POST /api/payments/verify` (or reconciled webhook) returns `status: 'confirmed'` from PostgreSQL.
  - If the countdown reaches `00:00`, payment CTA locks and displays *"Your temporary slot hold expired. Refresh slots to pick a new time."*
- **Rescheduling & Cancellation:** Accessible from `/account/bookings` when within the studio cutoff window; displays refund eligibility clearly before confirmation modal.

---

## 7. Customer & Management Portal Specifications

### 7.1 Customer Portal (`/account/*` — `ProtectedCustomerRoute`)
| Screen | Route | Core Capabilities & States |
|---|---|---|
| **Dashboard** | `/account` | Welcome header, active order status card, upcoming appointment card, pending custom quotation badge, quick links |
| **Profile** | `/account/profile` | Edit name, phone, avatar; view linked auth providers (Email/Google/Phone); sign out |
| **Addresses** | `/account/addresses` | CRUD saved shipping addresses, set default address (synced with `customer_addresses`) |
| **Orders** | `/account/orders` | Filterable list of standard & custom orders with status badges and totals |
| **Order Details & Tracking** | `/account/orders/:id` | Visual 5-step fulfillment timeline (`Confirmed → In Production → Packed → Shipped → Delivered`), courier & tracking number, itemized breakdown |
| **Appointments** | `/account/bookings` | Upcoming & past bookings, studio address, balance due, Reschedule / Cancel modals with policy notice |
| **Custom Requests** | `/account/custom-requests` | Submitted inspiration photos, specifications, live status (`Submitted → Under Review → Quoted → In Production`) |
| **Quotations** | `/account/custom-requests/:id` | View admin quote (price, turnaround days, expiry), `Approve & Pay` (triggers Razorpay) or `Decline` |
| **Payments** | `/account/payments` | Transaction ledger (Razorpay Payment ID, entity reference, status, refund receipts) |
| **Notifications** | `/account/notifications` | Unread badge counter, mark-as-read toggles for order, booking, quote, and refund alerts |

### 7.2 Management Portal (`/admin/*` — `ProtectedRoleRoute`, Lazy-Loaded)
**Role-Specific Sidebar Navigation:**
- **`manager`:** Overview, Products, Categories/Collections, Inventory, Orders, Custom Requests, Services, Appointments, Customers (read-only) — filtered dynamically by `user_profiles.permissions`.
- **`admin`:** All Manager modules + Payments & Refunds + Full Sales/Booking Reports.
- **`super_admin`:** All Admin modules + Staff & Permissions + System Settings + Audit Logs.

| Screen | Route | Key Operational Features |
|---|---|---|
| **Dashboard** | `/admin` | Real DB KPIs (Active Products, Low Stock, Pending Orders, Today's Bookings, Pending Custom Quotes, Reconciliation Alerts) — **zero mock metrics** |
| **Products** | `/admin/products`, `/new`, `/edit/:id` | Search, status/category filters, pagination, CRUD form, Cloudinary multi-image drag-order uploader, variants |
| **Categories & Collections** | `/admin/categories` | CRUD categories & collections, display order, active/inactive toggles |
| **Inventory** | `/admin/inventory` | Stock levels, low/out-of-stock filters, atomic add/reduce/manual adjustments via `adjust_inventory` RPC, movement audit log |
| **Orders** | `/admin/orders` | Filter by status, view shipping address/items, update fulfillment status + carrier/tracking number (triggers customer email) |
| **Custom Requests & Quotes** | `/admin/custom-requests` | Inspect inspiration photos & size profile, send priced `custom_quotations` with validity date, track approval/production |
| **Services** | `/admin/services` | CRUD nail & lash services, duration, buffer time, full price, advance amount, active toggle |
| **Appointments & Calendar** | `/admin/appointments` | Day/Week agenda & list view, filter by artist/status, mark completed/no-show, manual reschedule/cancel |
| **Staff** | `/admin/staff` | Artist profiles, weekly `staff_schedules`, and `staff_time_off` block manager |
| **Customers** | `/admin/customers` | Searchable directory, order count, booking history, total spend |
| **Payments & Refunds** | `/admin/payments` | Authoritative Razorpay ledger, `reconciliation_required` alert filter, Admin-only refund initiation modal |
| **Reports** | `/admin/reports` | Date-range revenue (press-ons vs. custom vs. appointments), top products, booking utilization, CSV export |
| **Permissions** | `/admin/permissions` | `super_admin` only: assign `manager`/`admin` roles, toggle granular `permissions` flags, deactivate staff, view `audit_logs` |
| **Settings** | `/admin/settings` | Studio hours, booking advance/cancellation policy parameters, shipping threshold, coupon management (`public.coupons`) |

---

## 8. Upload-First AI Nail Stylist Experience (`/ai-stylist`)

Preserves the existing upload-first architecture (never redesigned as a generic chatbot):
1. **Upload & Validation:** Compact centered upload card (`JPG/PNG/WebP`, ≤ 15 MB client-compressed to `1024px` JPEG ≤ 5 MB) + 1-click Sample Hand option + clear lighting/flat-hand guidance.
2. **Hand Positioning Guide (`HandAlignmentWorkspace`):** Interactive drag, zoom (mouse-wheel + pinch), rotate, and MediaPipe auto-suggestion under a semi-transparent hand outline.
3. **Hybrid Detection:** Parallel MediaPipe 21-landmark detection + server-side `/api/ai/nail-analysis` (Vercel Gemini API with rate limiting). Honest failure/low-confidence banners—never silent fabricated coordinates.
4. **5-Finger Manual Adjustment (`FingerAlignmentWorkspace`):** Drag, resize, and rotate individual nail plates on desktop mouse and mobile touch.
5. **Real-Time 3D Styling (`PhotoNailTryOn` + `HandCustomizer3D`):** Authentic Three.js PBR 3D nails (Glossy, Matte, Chrome, French Tip, Glitter, Cat Eye) overlaid onto the real hand photograph with Before/After split slider, plus toggleable 360° Sample Hand Studio.
6. **Live Product Recommendations & Cart:** Sizing profile + progressive product matches pulled dynamically from `ProductContext` (Supabase) with 1-click **"Try on My Hand"** and **"Add to Bag"**.
7. **Compact Floating Aria Assistant:** Subtle bottom-right circular button opening a compact consultation panel (strictly secondary to the upload-first workflow).

---

## 9. Responsive Design & Accessibility Requirements

### Breakpoint Rules
- **Mobile (`360px – 639px`):** Zero horizontal overflow (`scrollWidth <= innerWidth`), single-column forms, 2-column product/gallery grids, bottom-sheet filter drawers, sticky bottom CTA bars on PDP & Booking, card-stacked Admin tables (never squished 9-column desktop tables), touch-friendly `44×44px` minimum tap targets, custom cursor hidden via `@media (hover: none)`.
- **Tablet (`640px – 1023px`):** 3-column product grids, collapsible Admin drawer sidebar, 2-column Checkout/Booking summary below form.
- **Desktop (`1024px – 1440px+`):** 12-column editorial grids, 4-column product grids, fixed `256px` Admin sidebar, sticky Checkout/Booking summary rail, side-by-side AI Stylist preview + compact controls.

### Accessibility (WCAG 2.1 AA — Verified Contrast Ratios)
- **Contrast (Computed via WCAG 2.1 Relative Luminance):**
  - `#FFFFFF` on `#E85D75` = `3.36:1` (**fails AA normal `4.5:1`**; use `#E85D75` only for icons, borders, focus rings, or large text `≥ 18pt / 24px` or `18.67px bold`).
  - `#FFFFFF` on `#D14962` = `4.34:1` (**fails AA normal `4.5:1`**; large text / UI only).
  - `#FFFFFF` on `#C43B55` (`--color-brand-primary-accessible`) = **`5.12:1` (passes AA normal)**; `#FFFFFF` on `#B83B52` = **`5.55:1` (passes AA normal)**; `#FFFFFF` on `#8E3A59` = **`7.24:1` (passes AAA)**; `#FFFFFF` on `#1E1A1D` = **`17.20:1` (passes AAA)**.
  - `#1E1A1D` on `#FAF7F5` = **`16.13:1`**; `#6E6368` on `#FAF7F5` = **`5.40:1`**; `#1E1A1D` on `#FADADD` = **`13.22:1`** (all pass AA normal).
- **Keyboard & Focus:** Full keyboard navigation across menus, modals, carousels, calendar dates, and time slots; visible focus rings; skip-to-main-content link.
- **Screen Readers:** Semantic landmarks (`<header>`, `<nav>`, `<main>`, `<footer>`), `aria-live` regions for toasts, countdown timers, and payment status updates; descriptive `alt` attributes on all product/gallery images.
- **Reduced Motion:** Honor `prefers-reduced-motion: reduce`.
