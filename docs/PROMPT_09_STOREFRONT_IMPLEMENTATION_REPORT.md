# PROMPT 09 — Homepage, Navigation & Storefront Implementation Report

**Project:** Nails & Lashes by Neha  
**Phase:** 06 — Customer-Facing Storefront  
**Date:** 30-12-2026  
**Branch:** `main` (uncommitted working tree; no commits or pushes made)  
**Baseline Commit:** `6e448cacfb37f93e82b3236b260988f6deaa7d03`  
**Supabase Project:** `Nails-By-Neha` (`hsvewjvuflfhgqkpgvjs`, Frankfurt)  

---

## 1. Summary of Work

Implemented the customer-facing storefront for **Nails & Lashes by Neha** inspired by luxury editorial nail-art retail (Nailin.it visual quality and merchandising discipline, without copying source code, text, images, or brand identity):

- **Authoritative Supabase Catalogue Pipeline:** Removed silent fallback to hardcoded mock products and `localStorage` when Supabase is configured (`isSupabaseConfigured() === true`). Removed fabricated ratings (`4.9`), fabricated review counts (`120`), fabricated strikethrough discounts (`Math.round(price * 1.25)`), and fake demo product reviews.
- **Luxury Editorial Homepage & Design System:** Rebuilt `Home.jsx` with `Cormorant Garamond` display typography (`font-display`), verified WCAG 2.1 AA button/badge contrast (`#1E1A1D` and `#C43B55` for white text; `#E85D75` preserved for brand accents/icons), Nail Shape/Occasion/Finish discovery cards, live Supabase collection grid with graceful empty-catalogue UX, Custom Press-On Nails showcase, preserved AI Nail Stylist promotional section, honest Verified Reviews placeholder, and Editorial Mood Gallery.
- **Navigation & Zero Dead Links:** Added a desktop primary navigation bar in `Header.jsx`, made `AnnouncementBar.jsx` dismissible with truthful configurable messaging, replaced all 11 dead `/#...` footer and menu anchor links with real routes, removed hardcoded `"Bangalore, Karnataka"` and phone placeholders from `brand.js`, and ensured `Footer.jsx` hides unconfigured contact fields.
- **Complete Public Route Surface:** Added 5 lazy-loaded public pages (`/collections`, `/custom-order`, `/about`, `/contact`, and `/policies/:type` covering shipping, returns, privacy, terms, FAQ, sizing guide, and care guide).
- **Live Cloud Verification:** Executed ESLint (`oxlint`), Vite production build (`vite build`), and live read-only Supabase PostgREST queries against `Nails-By-Neha`. Discovered a critical missing PostgreSQL `GRANT` configuration on `public` tables for `anon`/`authenticated` roles (documented in Sections 7 and 12; database untouched per Prompt 09 rules).

---

## 2. Files Created

| File | Purpose |
|---|---|
| `src/pages/Collections.jsx` | Live Supabase collections showcase (`/collections`) with graceful empty state and curated style entry cards |
| `src/pages/CustomOrder.jsx` | Custom press-on nail bespoke overview (`/custom-order`) with workflow steps and sizing guidance (checkout/intake backend deferred to later phase) |
| `src/pages/About.jsx` | Brand story, craftsmanship standards, and studio overview (`/about`) without hardcoded city/address |
| `src/pages/Contact.jsx` | Contact & studio inquiries page (`/contact`) using configurable `BRAND_CONFIG` channels |
| `src/pages/PolicyPage.jsx` | Unified policy & guide page (`/policies/:type`) supporting `shipping`, `returns`, `privacy`, `terms`, `faq`, `sizing-guide`, and `care-guide` |
| `docs/PROMPT_09_STOREFRONT_IMPLEMENTATION_REPORT.md` | This completion report |

---

## 3. Files Modified

| File | Summary of Changes |
|---|---|
| `src/services/productService.js` | Updated `mapDbProductToStorefront()` to remove fabricated ratings/reviews/discounts and map real `inventory` + `product_variants`; removed mock/localStorage fallbacks in `getProducts()`, `getProductBySlug()`, `getCategories()` when Supabase is configured; added `getCollections()` |
| `src/context/ProductContext.jsx` | Initialized empty catalogue arrays when Supabase is configured; fetches `products`, `categories`, and `collections` from Supabase; fetches `allAdminProducts` only when `isAdminAuthenticated`; exposes `collections` and `error` |
| `src/components/products/ProductCard.jsx` | Updated discount badge to WCAG AA `bg-[#C43B55] text-white`; added honest `out of stock` badge and disabled Quick Add when `stock === 0` |
| `src/pages/Shop.jsx` | Added loading skeletons, Supabase error state with Retry button, distinct luxury Empty Catalogue state (`PRODUCTS.length === 0`), and aligned Nail Shape/Occasion/Finish filter arrays |
| `src/pages/Category.jsx` | Switched to live `dbCategories` and `products` from `ProductContext`; removed static `getProductsByCategory` fallback |
| `src/pages/ProductDetails.jsx` | Removed hardcoded demonstration reviews and fake stock text; displays real `Available` / `Currently Out of Stock` status and conditionally renders ratings only when `rating !== null && reviewCount > 0` |
| `src/config/brand.js` | Removed hardcoded `"Bangalore, Karnataka"`, placeholder phone number, and invented `NEHA10` discount announcement; kept studio location configurable |
| `src/data/navigation.js` | Replaced all 11 dead `/#...` footer anchors with real storefront routes |
| `src/components/common/AnnouncementBar.jsx` | Made dismissible (`X` button) using truthful configurable announcements |
| `src/components/layout/Header.jsx` | Added desktop primary navigation bar (`Home`, `Shop`, `Collections`, `Custom Nails`, `About`, `Contact`) with active states while preserving AI Stylist pill, Search, Account, Wishlist, and Bag |
| `src/components/layout/LuxuryMenuOverlay.jsx` | Updated `ESSENTIAL_NAV_LINKS` to valid routes only |
| `src/components/layout/Footer.jsx` | Conditionally renders address, email, and phone rows only when non-empty in `BRAND_CONFIG`; updated button hover contrast to `#C43B55` |
| `src/pages/Home.jsx` | Rebuilt homepage with luxury editorial hierarchy, WCAG AA contrast, discovery sections, live Supabase product grid + empty state, custom nails section, preserved AI Stylist promo, honest reviews placeholder, and editorial mood gallery |
| `src/routes/AppRoutes.jsx` | Registered lazy-loaded routes for `/collections`, `/custom-order`, `/about`, `/contact`, and `/policies/:type` |

---

## 4. Homepage Sections Implemented

1. **Announcement Bar** — Dismissible top bar displaying truthful, configurable announcements.
2. **Hero Section** — Editorial `Cormorant Garamond` headline, dual high-contrast CTAs (`Shop Nails` -> `/shop`, `Explore Collections` -> `/collections`), and studio photography framing.
3. **Shop by Nail Shape** — 7 interactive shape discovery cards (`Almond`, `Oval`, `Square`, `Squoval`, `Coffin`, `Round`, `Stiletto`) routing to `/shop?shape=...`.
4. **Shop by Occasion** — 4 occasion cards (`Everyday`, `Party`, `Wedding`, `Date Night`) routing to `/shop?occasion=...`.
5. **Shop by Finish & Style** — 7 finish/style pills (`Chrome`, `Cat Eye`, `French`, `Ombre`, `3D`, `Minimal`, `Glitter`) routing to `/shop?finish=...`.
6. **Explore Our Collection (Live Supabase Catalogue)** — Renders active products from `ProductContext` with loading skeletons, error handling, and a refined empty-catalogue state when 0 products exist (zero fake bestsellers).
7. **Custom Press-On Nails Feature** — Highlights bespoke sizing/design service with CTA to `/custom-order`.
8. **AI Nail Stylist Promo** — Preserves the existing `AiStylistPromo` component linking to `/ai-stylist`.
9. **Verified Customer Reviews Placeholder** — Transparently states that verified customer reviews will appear once orders and reviews are published (zero fabricated testimonials or ratings).
10. **Editorial Mood Gallery (`InstagramSlider`)** — Explicitly labeled as editorial inspiration linking to `@nails_by_nehaaaaa`.

---

## 5. Routes Implemented

### Newly Added Public Routes (Lazy-Loaded)
- `/collections` -> `Collections.jsx`
- `/custom-order` -> `CustomOrder.jsx`
- `/about` -> `About.jsx`
- `/contact` -> `Contact.jsx`
- `/policies/:type` -> `PolicyPage.jsx` (`shipping`, `returns`, `privacy`, `terms`, `faq`, `sizing-guide`, `care-guide`)

### Updated Existing Storefront Routes
- `/` -> `Home.jsx`
- `/shop` -> `Shop.jsx`
- `/category/:slug` -> `Category.jsx`
- `/product/:slug` -> `ProductDetails.jsx`

### Preserved Routes (Unchanged)
- `/search`, `/find-your-match`, `/ai-stylist`, `/cart`, `/checkout`, `/order-confirmation`, `/login`, `/register`, `/reset-password`, `/account`, `/account/orders`, `/account/orders/:orderId`, `/admin/*`.

---

## 6. Supabase Integration Details

- **Client:** Reuses existing `src/services/supabase.js` (`isSupabaseConfigured()` + singleton `supabase` client). No service-role keys exposed.
- **Storefront Queries (`src/services/productService.js`):**
  - `getProducts()`: Queries `public.products` joined with `product_images(*)`, `product_variants(*)`, `inventory(*)`, `categories(id, name, slug)`, and `collections(id, name, slug)` filtered by `status = 'active'`, ordered by `created_at DESC`.
  - `getProductBySlug(slug)`: Queries a single active product with the same relational joins.
  - `getCategories()`: Queries `public.categories` ordered by `display_order ASC`.
  - `getCollections()`: Queries `public.collections` ordered by `display_order ASC`.
- **State Synchronization (`src/context/ProductContext.jsx`):** Loads live catalogue data on mount; isolates admin-only `getAllProductsAdmin()` behind `isAdminAuthenticated`; propagates fetch errors cleanly to UI components without substituting mock products.

---

## 7. Database Limitations

1. **CRITICAL — Missing PostgreSQL `GRANT` Privileges for `anon` / `authenticated` Roles (Verified Live):**
   - Live read-only PostgREST verification against `Nails-By-Neha` returned:
     - `products`: `permission denied for table products`
     - `categories`: `permission denied for table categories`
     - `collections`: `permission denied for table collections`
   - Confirmed via `npx supabase db query --remote --read-only` against `information_schema.role_table_grants`: `0` rows exist for `anon` or `authenticated` on `products`, `categories`, `collections`, `product_images`, `product_variants`, and `inventory`.
   - **Cause:** While RLS policies (`FOR SELECT USING (true)`) are deployed on all 25 tables, PostgreSQL requires explicit table-level `GRANT SELECT` (and appropriate DML grants for authenticated/admin paths) for `anon` and `authenticated` roles.
   - **Status:** Intentionally NOT modified in Prompt 09 per strict rule #6 (*do not modify Supabase migrations or database schema without explicit approval*). Requires an approved targeted `GRANT` migration before public storefront reads succeed on Supabase Cloud.
2. **Zero Seeded Products:** `public.products` currently contains `0` rows (`seed.sql` was skipped by owner decision). The storefront displays intentional luxury empty states until real products are added via `/admin/products/new`.
3. **Single-Value `occasion` and `finish` Columns:** `public.products.occasion` and `public.products.finish` are single `TEXT` columns; multi-occasion/multi-finish filtering relies on combining these fields with product tags.
4. **No `reviews` Table Yet:** There is currently no `public.reviews` table in the deployed 25-table schema; verified customer reviews are deferred until a dedicated reviews table and submission workflow are approved.

---

## 8. Responsive Testing Results

- **Code-Level Responsive Audit:** Verified responsive Tailwind breakpoints across all modified and new pages (`grid-cols-1`, `sm:`, `md:`, `lg:`):
  - `Header.jsx`: Desktop inline navigation (`hidden lg:flex`) transitions cleanly to mobile drawer (`LuxuryMenuOverlay.jsx`) below `lg`.
  - `Home.jsx`: Responsive grids for Nail Shapes (`grid-cols-2 sm:grid-cols-4 lg:grid-cols-7`), Occasions (`grid-cols-2 lg:grid-cols-4`), Products (`grid-cols-2 md:grid-cols-3 lg:grid-cols-4`), and Footer (`grid-cols-2 md:grid-cols-4 lg:grid-cols-5`).
  - `Shop.jsx`, `Collections.jsx`, `CustomOrder.jsx`, `About.jsx`, `Contact.jsx`, `PolicyPage.jsx`: Responsive padding, touch-friendly targets, and mobile filter drawers preserved.
- **Interactive Viewport Rendering:** Live browser viewport rendering could not be executed in this session (see Section 11).

---

## 9. Lint Results

Command: `npm run lint` (`oxlint`)

- **Exit Code:** `0`
- **Errors:** `0`
- **Warnings:** `196` (pre-existing non-blocking warnings across 114 files; down from 203 baseline warnings)
- **Duration:** `188ms`

---

## 10. Build Results

Command: `npm run build` (`vite build`, Vite `8.3.8`)

- **Exit Code:** `0`
- **Build Time:** `1.18s`
- **Modules Transformed:** `2738`
- **Key Bundle Sizes:**
  - `dist/assets/index-C5WxrwR1.js`: `477.51 kB` (`145.22 kB` gzip)
  - `dist/assets/index-DjZTpYbv.css`: `106.20 kB` (`17.19 kB` gzip)
  - `dist/assets/AuthContext-CDVRMOkJ.js`: `226.49 kB` (`59.40 kB` gzip)
  - `dist/assets/ProductDetails-D-C9kQA6.js`: `108.66 kB` (`32.15 kB` gzip)
  - `dist/assets/Shop-CfwKqa-k.js`: `19.62 kB` (`4.38 kB` gzip)
  - `dist/assets/Collections-CPpfDoQS.js`: `5.23 kB` (`1.73 kB` gzip)
  - `dist/assets/PolicyPage-BKP8ANQb.js`: `4.01 kB` (`1.90 kB` gzip)
  - `dist/assets/CustomOrder-AqjFogc8.js`: `3.69 kB` (`1.48 kB` gzip)
  - `dist/assets/About-BKyEwiR9.js`: `3.16 kB` (`1.18 kB` gzip)
  - `dist/assets/Contact-CPp5UtCY.js`: `2.63 kB` (`0.88 kB` gzip)
  - `dist/assets/AiStylist-DurLzmZ0.js`: `887.06 kB` (`238.18 kB` gzip — pre-existing Three.js/MediaPipe lazy chunk, unchanged)

---

## 11. Browser Testing Results

- **Status:** **Not executed in live Chrome.**
- **Reason:** The Chrome DevTools remote debugging endpoint (`DevToolsActivePort`) is not active in this environment, so automated browser rendering/screenshots could not be run.
- **What WAS Verified at Runtime:**
  - Production bundle compilation (`vite build` succeeded cleanly).
  - Live read-only Supabase Cloud PostgREST queries using the exact `productService.js` select statements (which surfaced the missing `GRANT` issue documented in Section 7).

---

## 12. Remaining Issues

1. **Blocking for Live Storefront Data — Missing PostgreSQL Role `GRANT`s on Supabase Cloud:** Needs an approved follow-up SQL migration granting `SELECT` (and RLS-gated `INSERT`/`UPDATE`/`DELETE` where appropriate) to `anon` and `authenticated` roles across the 25 `public` tables so PostgREST queries succeed instead of returning `permission denied for table ...`.
2. **Configurable Studio Contact Info:** `BRAND_CONFIG.contact.phone` is empty and `BRAND_CONFIG.contact.address` uses a configurable placeholder until the owner confirms the studio city/address and phone number.
3. **Owner Super Admin Provisioning Pending:** `sdhanish92@gmail.com` is recorded as the intended `super_admin`, awaiting explicit approval to provision in Supabase Cloud.
4. **Live Browser Visual QA Pending:** Once the `GRANT` migration is approved and applied, perform a manual desktop + mobile visual walkthrough on `http://localhost:5173`.
5. **Pre-existing `WishlistContext.jsx` Default Seed:** `WishlistContext.jsx` still seeds `['prod-1', 'prod-7']` in `localStorage` when empty; can be cleaned up in the Cart/Wishlist/Checkout phase.

---

## 13. Recommended Next Phase

1. **Immediate Quick Prerequisite (Approval-Gated):** Approve a small SQL migration (`202612300007_role_table_grants.sql`) to add explicit PostgreSQL `GRANT` permissions for `anon` and `authenticated` roles on the 25 deployed tables so live storefront and authenticated queries pass PostgREST authorization.
2. **Next Feature Phase (Prompt 10):** Proceed to **Press-On Product Management, Cart, Checkout & Order Pipeline** (or **Services & Appointment Booking Engine** per your preferred phase sequence in `docs/FINAL_ARCHITECTURE_AND_IMPLEMENTATION_PLAN.md`).

