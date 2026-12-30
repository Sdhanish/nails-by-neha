# NAILS & LASHES BY NEHA — FINAL ARCHITECTURE & IMPLEMENTATION PLAN

**Document Status:** Approved Planning Blueprint (Prompt 03)  
**Date:** 30-12-2026  
**Baseline Commit:** `6e448cacfb37f93e82b3236b260988f6deaa7d03` (`main`)  
**Verified Backup:** `C:\Users\ASUS\Desktop\nail-art-backups\2026-12-30\`  
**Brand Identity:** Nails & Lashes by Neha | Primary Accent: `#E85D75` | Merchandising Reference: `nailin.it` (concept only)

---

## 1. Executive Summary & Existing Project Reuse Assessment

This blueprint defines the production architecture and incremental roadmap to transform the existing **Nails & Lashes by Neha** React + Vite application into a unified commercial platform covering:
- **Public Storefront & Brand Showcase** (Homepage, Shop, Collections, Services, Portfolio Gallery, About, Contact)
- **Press-On Nail E-Commerce** (Catalogue, Variants, Cart, Server-Validated Checkout, Order Tracking)
- **Custom Press-On Orders** (Inspiration Uploads, Specifications, Admin Quotations, Customer Approval & Payment)
- **Nail & Lash Appointment Booking** (Services, Staff Schedules, Real-Time Slot Availability, Double-Booking Prevention, Reschedule/Cancel/Refund)
- **Customer Portal** (Supabase Auth, Profile, Saved Addresses, Orders, Bookings, Payments, Notifications)
- **Management Portal** (Role-based Administrator & Manager Dashboards for Products, Services, Inventory, Orders, Custom Requests, Appointments, Customers, Payments/Refunds, Reports, Audit Logs)
- **Advanced Features** (Nail Discovery Quiz, Bundle Builder, Upload-First AI Nail Stylist)

### Existing Foundation Audit Validation

| Category | Existing Assets | Disposition | Notes |
|---|---|---|---|
| **Core Stack** | React `19.3.1`, Vite `8.3.6`, Tailwind CSS `4.3.5`, React Router `7.18.6` | **Preserve** | Clean production build (`2.68s`); no framework migration needed. |
| **Storefront UI** | `StorefrontLayout`, `Header`, `LuxuryMenuOverlay`, `SearchOverlay`, `Footer`, `ProductCard`, `QuickViewModal`, `CartDrawer`, Sliders/Marquees | **Preserve & Enhance** | Fix 11 dead footer hash links; refine typography/merchandising; replace Unsplash stock with Cloudinary assets. |
| **Buggy Pages** | `Checkout.jsx` (6 hook errors), `Category.jsx` (7 hook errors) | **Fix in Phase 02** | Move all hooks above early returns to pass `oxlint` with 0 errors. |
| **AI Nail Stylist** | `AiStylist.jsx`, `GuidedHandUpload`, `HandAlignmentWorkspace`, `FingerAlignmentWorkspace`, `PhotoNailTryOn`, `HandCustomizer3D`, `nail3DRenderer.js`, `handLandmarker.js`, `AriaAssistantCompact` | **Preserve & Productionize** | Migrate `/api/ai-*` from `vite.config.js` dev middleware to Vercel `api/` serverless functions; wire to `ProductContext`. |
| **Admin UI** | `AdminLayout`, `ProtectedAdminRoute`, `AdminOverview`, `AdminProductList`, `AdminProductForm`, `AdminInventory`, `ImageGalleryUploader` | **Preserve & Extend** | Lazy-load `/admin/*`; remove hardcoded demo password; add Manager RBAC and remaining operational modules. |
| **Database Schema** | `supabase/migrations/20261128_initial_phase2_schema.sql` (8 tables + RLS + `adjust_inventory`) | **Preserve & Harden** | Add `public.is_admin()` guard inside `adjust_inventory`; extend via incremental migrations (never drop existing tables). |
| **Demo-Only Modules** | `AuthContext.jsx` (`localStorage` mock user/orders), `Checkout.jsx` (mock payment) | **Replace Logic, Preserve UI** | Migrate to Supabase Auth + server-validated orders + Razorpay. |
| **Unused Legacy Files** | 9 unreferenced files (`AriaChat.jsx`, `AriaConsultation.jsx`, `StylistAvatar3D.jsx`, `MobileNav.jsx`, `EditorialLogoMarquee.jsx`, `ServicesMarquee.jsx`, `CircularCategoryShortcuts.jsx`, `NailLashStylingFeature.jsx`, `productMatcher.js`) | **Retire in Phase 02** | Confirm zero runtime references and archive/remove cleanly during foundation cleanup. |
| **Dependencies** | `autoprefixer`, `postcss` (potentially redundant with `@tailwindcss/vite`) | **Review in Phase 02** | Keep all active runtime deps (`three`, `@mediapipe/tasks-vision`, `@supabase/supabase-js`, `framer-motion`, `swiper`, `lucide-react`). |

---

## 2. System Architecture & Technology Stack

### High-Level Architecture Diagram

```mermaid
flowchart TB
  subgraph Client["Browser Client (React 19 + Vite 8 + Tailwind 4)"]
    PUB["Public Storefront\n(Home, Shop, Services, Gallery)"]
    CUST["Customer Portal\n(Account, Orders, Bookings)"]
    MGMT["Management Portal\n(Admin & Manager Dashboards)"]
    AIUI["AI Nail Stylist\n(MediaPipe + Three.js 3D)"]
  end

  subgraph Vercel["Vercel Edge & Serverless APIs (/api/*)"]
    API_AI["/api/ai/*\n(Gemini Vision & Chat)"]
    API_PAY["/api/payments/*\n(Razorpay Create, Verify, Refund, Webhook)"]
    API_BOOK["/api/bookings/*\n(Slot Hold, Confirm, Reschedule, Cancel)"]
    API_ORD["/api/orders/*\n(Server-Validated Checkout & Custom Quotes)"]
    API_MEDIA["/api/media/*\n(Signed Cloudinary Upload / Delete)"]
    API_EMAIL["/api/notifications/*\n(Resend Transactional Dispatch)"]
  end

  subgraph External["Managed Cloud Services"]
    SB[("Supabase\nPostgreSQL + Auth + RLS")]
    CLD["Cloudinary\nMedia Storage & CDN"]
    RZP["Razorpay\nPayments, Webhooks & Refunds"]
    RSD["Resend\nTransactional Email"]
    GEM["Google Gemini API\nMultimodal Vision & Stylist"]
  end

  Client -->|"Anon JWT + RLS Read/Write"| SB
  Client -->|"HTTPS JSON + Bearer JWT"| Vercel
  Client -->|"Direct Upload (Signed/Preset)"| CLD
  Client -->|"Razorpay Checkout Modal"| RZP

  API_AI --> GEM
  API_PAY --> RZP
  RZP -->|"Signed Webhook POST"| API_PAY
  API_PAY -->|"Service Role Key"| SB
  API_BOOK -->|"Service Role Key"| SB
  API_ORD -->|"Service Role Key"| SB
  API_MEDIA --> CLD
  API_EMAIL --> RSD
  API_EMAIL -->|"Log Notification"| SB
```

### Technology Evaluation Matrix

| Technology | Responsibility | Why Needed | Reuse Existing Code? | Required Env Vars (Names Only) | Security Considerations | Cost / Free-Tier Notes *(verify before purchase)* |
|---|---|---|---|---|---|---|
| **React 19 + Vite 8** | SPA storefront, customer portal, admin portal, browser-side MediaPipe & Three.js | Already built, fast builds, zero migration cost | **Yes (100%)** | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_RAZORPAY_KEY_ID` (public key only) | Never place secrets in `VITE_*` vars; lazy-load Admin & AI chunks | Free (open source) |
| **Vercel Hosting + Serverless `/api/*`** | Static CDN hosting + Node serverless API routes | Eliminates dev-only `vite.config.js` middleware; keeps secrets server-side; handles webhooks | **Partial** (port logic from `vite.config.js`) | All server-only secrets configured in Vercel Project Env Vars | Update `vercel.json` so `/api/*` is never rewritten to `/`; verify JWT & rate-limit every route | Hobby tier free for non-commercial/dev; Pro tier (~₹1,700/mo) recommended for commercial SLAs & longer timeouts *(verify current Vercel terms)* |
| **Supabase (PostgreSQL + Auth + RLS)** | System of record, Auth (Email/Google/Phone), Row Level Security, atomic SQL RPCs | Relational integrity for inventory, booking locks, payment audit trails | **Yes** (`supabase.js`, `productService.js`, `inventoryService.js`, 8-table migration) | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server-only) | `SUPABASE_SERVICE_ROLE_KEY` strictly in Vercel `/api/*`; enforce RLS on all tables; guard all `SECURITY DEFINER` RPCs | Free tier: 500 MB DB, 50k MAU (pauses after 7d inactivity). Pro (~₹2,100/mo) removes pausing & adds daily backups *(verify)* |
| **Cloudinary** | Product galleries, custom-order inspiration uploads, service/portfolio images, responsive CDN | Automatic `f_auto,q_auto` optimization, resizing, fast mobile image delivery | **Yes** (`cloudinaryService.js`, `ImageGalleryUploader.jsx`) | `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET`, `CLOUDINARY_API_KEY` (server), `CLOUDINARY_API_SECRET` (server) | Restrict MIME/size; use signed server endpoints for deletions and private inspiration uploads | Free tier (~25 credits/mo); sufficient for early-stage store *(verify)* |
| **Razorpay** | Press-on checkout, custom quote payments, appointment advance/full payments, refunds, webhooks | Standard Indian payment gateway (UPI, Cards, NetBanking) with strong webhook/refund APIs | **New** | `VITE_RAZORPAY_KEY_ID` (public), `RAZORPAY_KEY_SECRET` (server), `RAZORPAY_WEBHOOK_SECRET` (server) | Server-side amount computation, HMAC-SHA256 verification on callback & webhook, idempotency table | ₹0 monthly fee; ~2% + GST per domestic transaction *(verify current Razorpay tariff)* |
| **Resend** | Order confirmations, booking confirmations/reminders, custom quote alerts, refund receipts | Reliable deliverability, clean API, React/HTML email templates | **New** | `RESEND_API_KEY` (server), `EMAIL_FROM_ADDRESS` (server) | Server-side dispatch only; log every send attempt in `notifications` table | Free tier (~3,000 emails/mo, 100/day) with verified custom domain *(verify)* |
| **Google Gemini API** | Hand/nail semantic analysis & Aria styling consultation | Powers upload-first AI Stylist without expensive GPU servers | **Yes** (port `vite.config.js` Gemini client to `api/ai/*`) | `GEMINI_API_KEY` (server-only) | Server-only key; strict payload size cap (5 MB), MIME validation, IP/user rate limiting | Free tier / low pay-as-you-go Flash pricing; keep MediaPipe & Three.js free in browser *(verify)* |

---

## 3. Database Architecture (Supabase PostgreSQL + RLS)

### Entity-Relationship Overview

```mermaid
erDiagram
  USER_PROFILES ||--o{ CUSTOMER_ADDRESSES : has
  USER_PROFILES ||--o{ ORDERS : places
  USER_PROFILES ||--o{ CUSTOM_NAIL_REQUESTS : submits
  USER_PROFILES ||--o{ APPOINTMENTS : books
  USER_PROFILES ||--o{ NOTIFICATIONS : receives

  CATEGORIES ||--o{ PRODUCTS : contains
  COLLECTIONS ||--o{ PRODUCTS : groups
  PRODUCTS ||--o{ PRODUCT_IMAGES : has
  PRODUCTS ||--o{ PRODUCT_VARIANTS : has
  PRODUCTS ||--o{ INVENTORY : tracks
  INVENTORY ||--o{ INVENTORY_MOVEMENTS : logs

  ORDERS ||--|{ ORDER_ITEMS : contains
  PRODUCTS ||--o{ ORDER_ITEMS : referenced_by
  CUSTOM_NAIL_REQUESTS ||--o{ CUSTOM_QUOTATIONS : receives

  SERVICES ||--o{ APPOINTMENTS : booked_for
  STAFF_MEMBERS ||--o{ STAFF_SCHEDULES : defines
  STAFF_MEMBERS ||--o{ STAFF_TIME_OFF : blocks
  STAFF_MEMBERS ||--o{ APPOINTMENTS : performs

  ORDERS ||--o{ PAYMENTS : paid_via
  APPOINTMENTS ||--o{ PAYMENTS : paid_via
  CUSTOM_QUOTATIONS ||--o{ PAYMENTS : paid_via
  PAYMENTS ||--o{ REFUNDS : may_have
  WEBHOOK_EVENTS }o--o| PAYMENTS : reconciles
```

### A. Existing 8 Tables (Preserved & Hardened)

All 8 tables from `supabase/migrations/20261128_initial_phase2_schema.sql` are **preserved without dropping columns or data**:
1. `public.admin_profiles` — **Legacy compatibility table.** Unified into the single canonical role model on `public.user_profiles` (`customer`, `manager`, `admin`, `super_admin`). Specialized operational scopes previously modeled as `product_manager` / `inventory_manager` are represented as granular permission flags in `user_profiles.permissions JSONB` under the `manager` role (see Section 5).
2. `public.categories` — Preserved. Public `SELECT` where `is_active = TRUE`; Admin/Manager `ALL`.
3. `public.collections` — Preserved. Public `SELECT` where `is_active = TRUE`; Admin/Manager `ALL`.
4. `public.products` — Preserved. Public `SELECT` where `status = 'Active'`; Admin/Manager `ALL`.
5. `public.product_images` — Preserved. Public `SELECT` for active products; Admin/Manager `ALL`.
6. `public.product_variants` — Preserved. Public `SELECT` for active variants; Admin/Manager `ALL`.
7. `public.inventory` — Preserved (`stock_quantity >= 0`, `reserved_quantity >= 0`, `available_quantity` generated, `UNIQUE NULLS NOT DISTINCT (product_id, variant_id)`).
8. `public.inventory_movements` — Preserved. **Critical Hardening:** Update `public.adjust_inventory(...)` (`SECURITY DEFINER`) to require `IF NOT public.is_manager_or_admin() THEN RAISE EXCEPTION 'Unauthorized'; END IF;` and revoke `EXECUTE` from `anon`.

### B. Proposed New Tables (17 New Tables via Incremental Migrations — 25 Total)

*(Corrected from earlier summary: 16 core platform tables + 1 authoritative `public.coupons` table = **17 new tables**.)*

| Table | Purpose | Key Columns & Types | FKs / Constraints / Indexes | RLS Policies |
|---|---|---|---|---|
| `public.user_profiles` | Unified customer & staff profile + canonical RBAC role | `id UUID PK`, `email TEXT UNIQUE`, `full_name TEXT`, `phone TEXT`, `avatar_url TEXT`, `role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','manager','admin','super_admin'))`, `permissions JSONB NOT NULL DEFAULT '[]'::jsonb`, `is_active BOOLEAN DEFAULT TRUE`, `created_at`, `updated_at` | FK `id -> auth.users(id) ON DELETE CASCADE`; Index on `(role, is_active)` | Users `SELECT`/`UPDATE` own row **excluding `role`, `permissions` & `is_active`** (enforced via trigger/column check); Admins `SELECT`/`UPDATE` all; Managers `SELECT` customers. |
| `public.customer_addresses` | Saved delivery addresses | `id UUID PK`, `user_id UUID NOT NULL`, `label TEXT`, `recipient_name TEXT NOT NULL`, `phone TEXT NOT NULL`, `line1 TEXT NOT NULL`, `line2 TEXT`, `city TEXT NOT NULL`, `state TEXT NOT NULL`, `postal_code TEXT NOT NULL`, `country TEXT DEFAULT 'India'`, `is_default BOOLEAN DEFAULT FALSE`, `created_at`, `updated_at` | FK `user_id -> user_profiles(id) ON DELETE CASCADE`; Partial unique index `(user_id) WHERE is_default = TRUE` | Customer `ALL` where `user_id = auth.uid()`; Admin/Manager `SELECT`. |
| `public.orders` | Press-on & custom e-commerce orders | `id UUID PK`, `order_number TEXT UNIQUE NOT NULL`, `user_id UUID NOT NULL`, `order_type TEXT DEFAULT 'standard' CHECK (order_type IN ('standard','custom'))`, `status TEXT NOT NULL CHECK (status IN ('pending_payment','confirmed','in_production','packed','shipped','delivered','cancelled','refund_pending','refunded'))`, `subtotal_paise INT NOT NULL`, `discount_paise INT DEFAULT 0`, `shipping_paise INT DEFAULT 0`, `total_paise INT NOT NULL CHECK (total_paise >= 0)`, `coupon_code TEXT`, `shipping_address JSONB NOT NULL`, `carrier TEXT`, `tracking_number TEXT`, `notes TEXT`, `created_at`, `updated_at` | FK `user_id -> user_profiles(id)`; Indexes on `(user_id, created_at DESC)`, `(status, created_at DESC)`, `order_number` | Customer `SELECT` own orders; **writes only via server-side API (service role)** to prevent client price/status tampering; Admin/Manager `SELECT`/`UPDATE` fulfillment fields. |
| `public.order_items` | Immutable line items per order | `id UUID PK`, `order_id UUID NOT NULL`, `product_id UUID`, `variant_id UUID`, `product_name TEXT NOT NULL`, `sku TEXT`, `shape TEXT`, `length TEXT`, `finish TEXT`, `size TEXT`, `unit_price_paise INT NOT NULL`, `quantity INT NOT NULL CHECK (quantity > 0)`, `line_total_paise INT NOT NULL`, `image_url TEXT` | FK `order_id -> orders(id) ON DELETE CASCADE`, `product_id -> products(id) ON DELETE SET NULL`, `variant_id -> product_variants(id) ON DELETE SET NULL`; Index on `order_id` | Customer `SELECT` via parent order ownership; Admin/Manager `SELECT`; inserts server-only. |
| `public.custom_nail_requests` | Customer bespoke nail submissions | `id UUID PK`, `request_number TEXT UNIQUE NOT NULL`, `user_id UUID NOT NULL`, `shape TEXT`, `length TEXT`, `finish TEXT`, `size_profile JSONB`, `occasion TEXT`, `needed_by_date DATE`, `notes TEXT`, `inspiration_images JSONB DEFAULT '[]'`, `status TEXT NOT NULL CHECK (status IN ('submitted','under_review','quoted','approved','payment_pending','in_production','completed','rejected','cancelled'))`, `created_at`, `updated_at` | FK `user_id -> user_profiles(id)`; Indexes on `(user_id, created_at DESC)`, `(status)` | Customer `SELECT`/`INSERT` own requests; Admin/Manager `SELECT`/`UPDATE`. |
| `public.custom_quotations` | Admin price quotes for custom requests | `id UUID PK`, `request_id UUID NOT NULL`, `quoted_by UUID NOT NULL`, `quoted_price_paise INT NOT NULL CHECK (quoted_price_paise > 0)`, `estimated_days INT NOT NULL`, `admin_notes TEXT`, `valid_until TIMESTAMPTZ NOT NULL`, `status TEXT NOT NULL CHECK (status IN ('sent','accepted','declined','expired','paid'))`, `order_id UUID`, `created_at`, `updated_at` | FK `request_id -> custom_nail_requests(id) ON DELETE CASCADE`, `quoted_by -> user_profiles(id)`, `order_id -> orders(id) ON DELETE SET NULL`; Index on `request_id` | Customer `SELECT` quotes for own requests; Admin/Manager `ALL`; acceptance/payment transitions via server API. |
| `public.services` | Nail & lash studio service catalogue | `id UUID PK`, `name TEXT NOT NULL`, `slug TEXT UNIQUE NOT NULL`, `category TEXT NOT NULL CHECK (category IN ('nail_extensions','nail_art','manicure','lash_extensions','lash_lift','removal','combo'))`, `short_description TEXT`, `description TEXT`, `duration_minutes INT NOT NULL CHECK (duration_minutes > 0)`, `buffer_minutes INT NOT NULL DEFAULT 15`, `price_paise INT NOT NULL CHECK (price_paise >= 0)`, `advance_paise INT NOT NULL DEFAULT 0 CHECK (advance_paise <= price_paise)`, `image_url TEXT`, `is_active BOOLEAN DEFAULT TRUE`, `display_order INT DEFAULT 0`, `created_at`, `updated_at` | Indexes on `(category, is_active, display_order)`, `slug` | Public `SELECT` where `is_active = TRUE`; Admin/Manager `ALL`. |
| `public.staff_members` | Nail & lash artists performing bookings | `id UUID PK`, `user_id UUID`, `display_name TEXT NOT NULL`, `specialty TEXT`, `bio TEXT`, `avatar_url TEXT`, `is_active BOOLEAN DEFAULT TRUE`, `created_at`, `updated_at` | FK `user_id -> user_profiles(id) ON DELETE SET NULL` | Public `SELECT` where `is_active = TRUE`; Admin `ALL`; Manager `SELECT`. |
| `public.staff_schedules` | Weekly working hours per artist | `id UUID PK`, `staff_id UUID NOT NULL`, `day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6)`, `start_time TIME NOT NULL`, `end_time TIME NOT NULL CHECK (end_time > start_time)`, `is_working BOOLEAN DEFAULT TRUE` | FK `staff_id -> staff_members(id) ON DELETE CASCADE`; Unique `(staff_id, day_of_week)` | Public `SELECT`; Admin/Manager `ALL`. |
| `public.staff_time_off` | Holidays, breaks, and manual slot blocks | `id UUID PK`, `staff_id UUID NOT NULL`, `start_at TIMESTAMPTZ NOT NULL`, `end_at TIMESTAMPTZ NOT NULL CHECK (end_at > start_at)`, `reason TEXT`, `created_by UUID`, `created_at` | FK `staff_id -> staff_members(id) ON DELETE CASCADE`; Index on `(staff_id, start_at, end_at)` | Public `SELECT` (availability calc); Admin/Manager `ALL`. |
| `public.appointments` | Studio bookings with concurrency protection | `id UUID PK`, `booking_number TEXT UNIQUE NOT NULL`, `user_id UUID NOT NULL`, `service_id UUID NOT NULL`, `staff_id UUID NOT NULL`, `start_at TIMESTAMPTZ NOT NULL`, `end_at TIMESTAMPTZ NOT NULL CHECK (end_at > start_at)`, `time_range TSTZRANGE GENERATED ALWAYS AS (tstzrange(start_at, end_at, '[)')) STORED`, `status TEXT NOT NULL CHECK (status IN ('pending_payment','confirmed','rescheduled','completed','cancelled','no_show','expired'))`, `hold_expires_at TIMESTAMPTZ`, `total_paise INT NOT NULL`, `advance_paid_paise INT DEFAULT 0`, `balance_due_paise INT NOT NULL`, `customer_notes TEXT`, `cancellation_reason TEXT`, `created_at`, `updated_at` | FKs to `user_profiles`, `services`, `staff_members`; **PostgreSQL `btree_gist` Exclusion Constraint:** `EXCLUDE USING gist (staff_id WITH =, time_range WITH &&) WHERE (status IN ('pending_payment','confirmed'))` | Customer `SELECT` own appointments; **all create/reschedule/cancel writes via server API**; Admin/Manager `SELECT`/`UPDATE`. |
| `public.payments` | Authoritative Razorpay transaction ledger | `id UUID PK`, `user_id UUID NOT NULL`, `entity_type TEXT NOT NULL CHECK (entity_type IN ('order','appointment','custom_quote'))`, `entity_id UUID NOT NULL`, `provider TEXT NOT NULL DEFAULT 'razorpay'`, `razorpay_order_id TEXT UNIQUE NOT NULL`, `razorpay_payment_id TEXT UNIQUE`, `razorpay_signature TEXT`, `amount_paise INT NOT NULL CHECK (amount_paise > 0)`, `currency TEXT NOT NULL DEFAULT 'INR'`, `status TEXT NOT NULL CHECK (status IN ('created','authorized','captured','failed','refund_pending','partially_refunded','refunded','reconciliation_required'))`, `method TEXT`, `failure_reason TEXT`, `raw_response JSONB`, `created_at`, `updated_at` | FK `user_id -> user_profiles(id)`; Indexes on `(entity_type, entity_id)`, `(user_id, created_at DESC)`, `status` | Customer `SELECT` own payment summaries (excluding sensitive raw payloads via view/column selection); Admin/Manager `SELECT`; **writes strictly server-side (service role)**. |
| `public.refunds` | Refund tracking & reconciliation | `id UUID PK`, `payment_id UUID NOT NULL`, `razorpay_refund_id TEXT UNIQUE`, `amount_paise INT NOT NULL CHECK (amount_paise > 0)`, `reason TEXT NOT NULL`, `status TEXT NOT NULL CHECK (status IN ('initiated','processed','failed'))`, `initiated_by UUID`, `created_at`, `updated_at` | FK `payment_id -> payments(id)`, `initiated_by -> user_profiles(id)`; Index on `payment_id` | Customer `SELECT` own refunds; Admin `SELECT`/initiate via server API; Manager `SELECT`. |
| `public.webhook_events` | Idempotency & replay guard for Razorpay webhooks | `id UUID PK`, `provider TEXT NOT NULL DEFAULT 'razorpay'`, `event_id TEXT UNIQUE NOT NULL`, `event_type TEXT NOT NULL`, `payload JSONB NOT NULL`, `processed_at TIMESTAMPTZ`, `processing_status TEXT NOT NULL CHECK (processing_status IN ('received','processed','ignored','failed'))`, `error_message TEXT`, `created_at` | Unique on `event_id` | **No public/customer/manager access**; service-role only (Admin read-only for troubleshooting). |
| `public.notifications` | In-app & email notification log | `id UUID PK`, `user_id UUID NOT NULL`, `channel TEXT NOT NULL CHECK (channel IN ('in_app','email'))`, `type TEXT NOT NULL`, `title TEXT NOT NULL`, `body TEXT NOT NULL`, `metadata JSONB DEFAULT '{}'`, `is_read BOOLEAN DEFAULT FALSE`, `email_provider_id TEXT`, `sent_at TIMESTAMPTZ`, `created_at` | FK `user_id -> user_profiles(id) ON DELETE CASCADE`; Index on `(user_id, is_read, created_at DESC)` | Customer `SELECT` & `UPDATE (is_read)` own notifications; inserts server-only. |
| `public.coupons` | Authoritative server-validated promotional coupons (replaces client `BRAND_CONFIG.coupons`) | `id UUID PK`, `code TEXT UNIQUE NOT NULL`, `description TEXT`, `discount_type TEXT NOT NULL CHECK (discount_type IN ('percent','fixed_paise','free_shipping'))`, `discount_value INT NOT NULL CHECK (discount_value >= 0)`, `min_order_paise INT NOT NULL DEFAULT 0`, `max_discount_paise INT`, `usage_limit INT`, `used_count INT NOT NULL DEFAULT 0 CHECK (used_count >= 0)`, `per_user_limit INT DEFAULT 1`, `valid_from TIMESTAMPTZ NOT NULL DEFAULT NOW()`, `valid_until TIMESTAMPTZ`, `is_active BOOLEAN NOT NULL DEFAULT TRUE`, `created_at`, `updated_at` | Unique `UPPER(code)`; Index on `(is_active, valid_from, valid_until)` | Admin/Manager `ALL`; **No direct public table read of hidden coupons**—customers validate codes strictly via `POST /api/orders/validate-coupon` and server-side checkout recalculation; `used_count` incremented atomically on confirmed payment. |
| `public.audit_logs` | Immutable operational & security trail | `id UUID PK`, `actor_id UUID`, `actor_role TEXT`, `action TEXT NOT NULL`, `entity_type TEXT NOT NULL`, `entity_id TEXT`, `before_state JSONB`, `after_state JSONB`, `ip_address TEXT`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()` | Indexes on `(entity_type, entity_id)`, `(actor_id, created_at DESC)` | Admin `SELECT` only; **append-only via server-side service role**. |

> **Money Representation Rule:** All new financial columns use integer **`paise`** (`1 INR = 100 paise`) to prevent IEEE-754 floating-point rounding drift during discounts, partial refunds, and Razorpay API calls (Razorpay natively operates in paise).

---

## 4. Payment & Booking Reliability Architecture

### Razorpay Payment Lifecycle Sequence

```mermaid
sequenceDiagram
  autonumber
  participant C as Customer Browser
  participant API as Vercel Server API
  participant DB as Supabase PostgreSQL
  participant RZP as Razorpay API & Webhook

  C->>API: POST /api/orders/create-checkout (cart items, address, coupon)
  API->>DB: Read authoritative prices, validate stock/slot, reserve inventory/slot hold (10 min)
  API->>RZP: Create Razorpay Order (server-calculated amount_paise)
  RZP-->>API: razorpay_order_id
  API->>DB: Insert order/appointment (pending_payment) + payments (created)
  API-->>C: { razorpay_order_id, amount_paise, public key_id }

  C->>RZP: Customer completes UPI / Card payment in Razorpay modal
  RZP-->>C: { razorpay_payment_id, razorpay_order_id, razorpay_signature }
  C->>API: POST /api/payments/verify (callback payload)
  API->>API: Verify HMAC-SHA256(order_id + "|" + payment_id, RAZORPAY_KEY_SECRET)
  API->>RZP: Server-to-server fetch payment status (confirm captured)
  API->>DB: Atomic TX: payments=captured, order/appointment=confirmed, finalize stock deduction
  API-->>C: Confirmed receipt + trigger Resend email

  RZP->>API: POST /api/payments/webhook (payment.captured / payment.failed / refund.processed)
  API->>API: Verify X-Razorpay-Signature header with RAZORPAY_WEBHOOK_SECRET
  API->>DB: Insert webhook_events (ON CONFLICT event_id DO NOTHING -> idempotent)
  API->>DB: Reconcile order/booking if browser dropped before /verify
  API-->>RZP: HTTP 200 OK
```

### Failure, Timeout, Concurrency & Refund Safeguards

| Scenario | System Behavior |
|---|---|
| **Client-side price/coupon tampering** | Ignored. Server recomputes subtotal, coupon validity, shipping, or service advance strictly from PostgreSQL rows. |
| **Frontend claims success without signature** | Rejected. Order/booking stays `pending_payment` until HMAC-SHA256 signature + Razorpay server status or signed webhook confirms `captured`. |
| **Payment fails (`payment.failed`)** | Order/booking is never confirmed; temporary stock reservation or appointment slot hold is immediately released; customer sees actionable retry message. |
| **Browser closes / network drops after money is debited** | Razorpay `payment.captured` webhook reconciles the transaction server-side. If the slot/stock hold is still valid (or still available), order/booking is automatically confirmed and confirmation email is sent. |
| **Money captured AFTER slot/stock hold expired and was taken by someone else (Race Condition)** | **Critical Safeguard:** During `/api/payments/verify` or `payment.captured` webhook, the server locks the appointment row (`SELECT ... FOR UPDATE`) and attempts to confirm it inside a transaction guarded by the PostgreSQL `EXCLUDE USING gist` constraint. If the hold expired and another customer already acquired the slot, PostgreSQL raises `exclusion_violation` (SQLSTATE `23P01`)—**guaranteeing a captured payment can NEVER confirm an already-occupied slot**. The handler catches `23P01`, leaves the other customer's booking untouched, sets `payments.status = 'reconciliation_required'`, automatically initiates a Razorpay full refund (`refunds` table), and logs an urgent Admin alert + customer notification. |
| **Duplicate webhook deliveries** | `webhook_events.event_id` has a `UNIQUE` constraint. Duplicate events short-circuit safely and return `200 OK` without double-confirming or double-deducting inventory. |
| **Two customers book the exact same time slot simultaneously** | PostgreSQL `btree_gist` `EXCLUDE USING gist (staff_id WITH =, time_range WITH &&) WHERE (status IN ('pending_payment','confirmed'))` guarantees at the database engine level that at most one transaction succeeds; the second receives HTTP `409 Conflict` and refreshed available slots. |
| **Abandoned checkout holding a slot & cleanup reliability** | Temporary `pending_payment` holds carry `hold_expires_at = NOW() + INTERVAL '10 minutes'`. Expiry is enforced via a **dual-layer mechanism**: (1) **On-demand transactional expiry (`expire_stale_booking_holds`)** executed at the start of every slot-availability query and inside the booking-creation RPC using `SELECT id FROM appointments WHERE status = 'pending_payment' AND hold_expires_at <= NOW() FOR UPDATE SKIP LOCKED` before updating those rows to `status = 'expired'`; this is concurrency-safe and works even if background jobs fail. (2) **Scheduled cleanup fallback** (Vercel Cron / `pg_cron` every 5 minutes) to expire abandoned holds during quiet periods. |
| **Customer reschedules or cancels** | Server checks cutoff policy (e.g., ≥ 12 hours before `start_at`). Rescheduling atomically updates `time_range` under the exclusion constraint; eligible cancellations trigger Razorpay refund and log in `refunds` + `audit_logs`. |

---

## 5. Security & Role-Based Access Control (RBAC)

### Unified Role & Permission Model
The platform enforces **one canonical role model** stored in `public.user_profiles.role`:
- **`customer`**: Standard shopper & booking client (access restricted to own records via `auth.uid()`).
- **`manager`**: Studio operations staff. Specialized responsibilities previously listed in `admin_profiles` (`product_manager`, `inventory_manager`) are **not separate top-level roles**; instead they are granular permission flags stored in `user_profiles.permissions JSONB` (e.g., `["manage_products", "manage_inventory", "manage_orders", "manage_appointments", "manage_custom_quotes"]`) evaluated server-side and in UI nav.
- **`admin`**: Full business administrator (all operational capabilities + refunds + full financial reports).
- **`super_admin`**: Owner-level administrator (`admin` capabilities + staff role/permission management + system settings + `audit_logs` & `webhook_events` inspection).
  - *Recorded Initial Owner / Super Admin Email (Provisioning Pending Explicit Approval):* `sdhanish92@gmail.com` (single `super_admin` account with full Admin + Role Management access; separate Admin and Manager accounts will be assigned later via `/admin/role-management`).

Database helper functions (`public.is_admin()`, `public.is_manager_or_admin()`, `public.has_permission(TEXT)`) read exclusively from `public.user_profiles` (`is_active = TRUE`) so RLS and Vercel API middleware share a single source of truth.

### Role Permission Matrix

| Capability | Customer | Manager | Administrator (`admin` / `super_admin`) |
|---|:---:|:---:|:---:|
| Browse public storefront, products, services, availability | Yes | Yes | Yes |
| Manage own profile, addresses, orders, bookings, custom requests | Yes | Yes (own) | Yes (own) |
| View/manage products, categories, collections, services | No | Yes | Yes |
| View/adjust inventory (`adjust_inventory` RPC) | No | Yes | Yes |
| View/update order fulfillment, custom quotations, appointments | No | Yes | Yes |
| View customer list & order/booking history | No | Yes (read) | Yes |
| Initiate Razorpay refunds & view payment reconciliation | No | Read-only | **Yes** |
| View financial & booking reports | No | Limited (ops) | **Yes (full)** |
| Manage staff accounts, roles & permissions | No | No | **Yes (`super_admin`)** |
| View security `audit_logs` & `webhook_events` | No | No | **Yes** |

### Explicit Remediation of Existing Security Issues
1. **Hardcoded Demo Admin Credentials (`src/context/AdminAuthContext.jsx:118-130`):** Remove hardcoded email/password completely during Phase 04. All admin/manager authentication must flow strictly through Supabase Auth + verified `user_profiles.role` (and `is_active = true`).
2. **Unguarded `SECURITY DEFINER` RPC (`public.adjust_inventory`):** Add an explicit role check (`IF NOT public.is_manager_or_admin() THEN RAISE EXCEPTION 'Forbidden'; END IF;`) inside the function and `REVOKE EXECUTE ON FUNCTION public.adjust_inventory FROM anon;` in Phase 03.
3. **Zero Client-Side Secret Exposure:** `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `GEMINI_API_KEY`, `RESEND_API_KEY`, and `CLOUDINARY_API_SECRET` live exclusively in Vercel server-side environment variables.
4. **Server-Side Authorization Middleware:** Every `/api/*` route validates the Supabase Bearer JWT via `supabaseAdmin.auth.getUser(token)`, queries `user_profiles.role`, validates request payloads (strict schema validation), enforces rate limits (especially on `/api/ai/*`, `/api/payments/*`, `/api/bookings/*`), and writes mutations to `audit_logs`.
5. **Image Upload Security:** Enforce MIME whitelist (`image/jpeg`, `image/png`, `image/webp`), file-size caps (5 MB for AI, 10 MB for custom orders/admin), and server-signed deletion so orphaned Cloudinary assets cannot be abused.

---

## 6. Frontend Architecture

### Target Modular Structure (Extending Existing `src/`)

- **Public Pages (`src/pages/`):** `Home`, `Shop`, `Category`, `ProductDetails`, `Search`, `FindYourMatch`, `AiStylist`, **+ new:** `Services`, `Booking`, `CustomOrder`, `Gallery`, `BundleBuilder`, `About`, `Contact`, `PolicyPage` (Shipping/Returns/Privacy/FAQ).
- **Customer Pages (`src/pages/account/` or `src/pages/`):** `Login`, `Register`, `Account` (Profile + Addresses), `Orders`, `OrderDetails`, **+ new:** `Bookings`, `CustomRequests`, `Payments`, `Notifications` — all wrapped in a new `ProtectedCustomerRoute`.
- **Management Pages (`src/pages/admin/` — lazy-loaded):** Existing `AdminLogin`, `AdminOverview`, `AdminProductList`, `AdminProductForm`, `AdminInventory`, **+ new:** `AdminOrders`, `AdminCustomRequests`, `AdminServices`, `AdminAppointments`, `AdminStaff`, `AdminCustomers`, `AdminPayments`, `AdminReports`, `AdminPermissions`, `AdminSettings` — guarded by `ProtectedRoleRoute` (`allowedRoles={['admin','super_admin','manager']}`).
- **Serverless API (`api/` at repo root):** `api/_lib/` (shared `supabaseAdmin`, `auth`, `rateLimit`, `razorpay`, `resend`, `validation`), `api/ai/`, `api/orders/`, `api/custom-orders/`, `api/bookings/`, `api/payments/`, `api/media/`, `api/notifications/`, `api/admin/`.
- **Performance & Bundle Strategy:**
  - Keep `AiStylist` lazy-loaded (`React.lazy`) and add lazy-loading for `/admin/*`, `Booking`, and `Gallery` routes to bring the main entry chunk well below 500 kB.
  - Consolidate `AuthContext` and `AdminAuthContext` around a single Supabase Auth session source of truth so session refresh and logout stay synchronized.
  - Update `AiStylist.jsx` to read live products from `ProductContext` instead of static `src/data/products.js`.

---

## 7. 18-Phase Implementation Roadmap (`00` – `17`)

> **Critical Dependency Chain:** `00 (Done) → 01 (Specs) → 02 (Foundation & Vercel APIs) → 03 (Supabase DB & RLS) → 04 (Auth) → 05 (RBAC)` must complete in strict order before commercial modules (`08–15`) can safely persist real data or process payments.

| Phase | Objective | Dependencies | Expected Files / Modules | DB Changes | Integrations | Acceptance Criteria & Testing | Main Risks |
|---|---|---|---|---|---|---|---|
| **00** | Repository audit, backup & baseline | None | *(Completed in Prompts 01–02)* | None | None | Verified Git bundle + source ZIP + checksums | Completed |
| **01** | Design system & storefront specifications | 00 | `docs/DESIGN_SYSTEM_AND_SPECS.md` (planning) | None | None | Brand tokens (`#E85D75`), typography (display serif + sans), card/layout specs approved | Scope creep into code prematurely |
| **02** | App architecture & production foundation | 01 | Fix 13 hook errors in `Checkout.jsx` & `Category.jsx`; update `vercel.json`; create `api/_lib/*` & port `api/ai/*`; lazy-load `/admin/*`; remove 9 unused files & `window.__*` debug globals | None | Vercel Serverless | `oxlint` 0 errors; `vite build` passes with reduced main chunk; `/api/ai-status` works on Vercel | `vercel.json` rewrite breaking `/api/*` |
| **03** | Supabase database, migrations & RLS | 02 | `supabase/migrations/20261230_*.sql`, harden `adjust_inventory`, update `src/services/supabase.js` | Add 17 new tables (including `coupons`) + `btree_gist` exclusion constraint + `expire_stale_booking_holds` + unified RBAC RLS policies | Supabase PostgreSQL | All migrations apply cleanly; RLS verified for anon/customer/manager/admin | Missing RLS policy or overly permissive RPC |
| **04** | Authentication (Supabase Auth) | 03 | Refactor `AuthContext.jsx` & `AdminAuthContext.jsx` (remove hardcoded password); `Login.jsx`, `Register.jsx`, `ProtectedCustomerRoute.jsx` | Profile sync trigger on `auth.users` insert | Supabase Auth (Email, Google, Phone where enabled) | Real login/signup/logout/session persistence; expired session handled cleanly | OAuth redirect URL mismatch between local & Vercel |
| **05** | Roles & permissions (RBAC) | 04 | `api/_lib/auth.js`, `ProtectedRoleRoute.jsx`, `AdminLayout.jsx` role-filtered nav | Role escalation prevention trigger on `user_profiles` | Supabase Auth + RLS | Customers blocked from admin APIs & DB; Managers blocked from refunds/staff management | Client-only checks bypassing server enforcement |
| **06** | Homepage, navigation & storefront | 01, 02 | `Home.jsx`, `Header.jsx`, `Footer.jsx`, `navigation.js`, `index.html`, new `About.jsx`, `Contact.jsx`, `Gallery.jsx`, `PolicyPage.jsx` | Optional `gallery_items` or Cloudinary folder | Cloudinary | Zero dead footer links; real SEO meta/OG tags; Nailin-inspired merchandising & mobile polish | Stock photo replacement pending studio assets |
| **07** | Product catalogue & product details | 03, 06 | `Shop.jsx`, `Category.jsx`, `ProductDetails.jsx`, `ProductContext.jsx`, `productService.js` | None (uses hardened Phase 2 tables) | Supabase + Cloudinary | Live DB products, variants, gallery, search, filters & stock badges match Admin changes | Stale local cache vs live DB state |
| **08** | Cart, checkout & product orders | 04, 07 | `CartContext.jsx`, `Checkout.jsx`, `OrderConfirmation.jsx`, `api/orders/*`, address manager | Uses `customer_addresses`, `orders`, `order_items` | Supabase | Server-validated order totals, saved addresses, atomic stock reservation | Cart price drift if admin updates price mid-checkout |
| **09** | Custom press-on requests & quotations | 04, 08 | `CustomOrder.jsx`, `AdminCustomRequests.jsx`, `api/custom-orders/*` | Uses `custom_nail_requests`, `custom_quotations` | Supabase + Cloudinary | Customer uploads inspiration images; admin sends quote; customer approves into payable order | Oversized/unvalidated image uploads |
| **10** | Nail & lash services & booking engine | 03, 04, 05 | `Services.jsx`, `Booking.jsx`, `api/bookings/*` | Uses `services`, `staff_members`, `staff_schedules`, `staff_time_off`, `appointments` | Supabase | Real-time slot generation; DB exclusion constraint blocks concurrent double-booking; 10-min hold expiry | Timezone bugs (enforce `Asia/Kolkata` consistently) |
| **11** | Razorpay integration & payment verification | 08, 09, 10 | `api/payments/create-order.js`, `verify.js`, `webhook.js`, `refund.js`, frontend checkout hook | Uses `payments`, `refunds`, `webhook_events` | Razorpay (Test → Live) | Sandbox tests pass for success, failure, interrupted capture reconciliation, duplicate webhook idempotency & refund | Webhook signature mismatch or unrecovered captured payment |
| **12** | Booking & order processing dashboards | 08, 10, 11 | `AdminOrders.jsx`, `AdminAppointments.jsx`, `AdminServices.jsx` | None | Supabase + Razorpay | Status transitions (production → shipped → delivered; confirmed → completed/rescheduled/cancelled) + audit logs | State-machine transition inconsistencies |
| **13** | Email notifications & customer account | 11, 12 | `api/notifications/*`, `Account.jsx`, `Orders.jsx`, `OrderDetails.jsx`, `Bookings.jsx`, `Payments.jsx`, `Notifications.jsx` | Uses `notifications` | Resend | Automated emails on order, booking, quote, cancellation & refund; customer portal shows live history | Unverified sender domain causing spam/failures |
| **14** | Inventory, production & availability mgmt | 12 | `AdminInventory.jsx`, `AdminStaff.jsx`, `inventoryService.js` | Uses `inventory`, `inventory_movements`, `staff_schedules`, `staff_time_off` | Supabase | Stock auto-deducts on paid orders, restores on cancel/refund, blocks negative stock; staff time-off blocks slots | Race conditions during concurrent orders |
| **15** | Admin & Manager management tools | 05, 12, 14 | `AdminCustomers.jsx`, `AdminPayments.jsx`, `AdminReports.jsx`, `AdminPermissions.jsx`, `AdminSettings.jsx` | Uses `audit_logs` + reporting views | Supabase + Razorpay | Real sales & booking reports (no mock metrics); Admin-only refunds & role management | Heavy unindexed report queries |
| **16** | Nail quiz, bundle builder & AI Stylist | 07, 14 | `FindYourMatch.jsx`, `BundleBuilder.jsx`, `AiStylist.jsx`, `api/ai/*` | None | Gemini API + Supabase | AI Stylist uses live DB products, server-side Vercel Gemini API with rate limits, and real cart add | Vercel function timeout on large images |
| **17** | Domain, deployment, security & final QA | All | `vercel.json`, `robots.txt`, `sitemap.xml`, security checklist | Production backup & RLS audit | Vercel, Custom Domain, Live Keys | Zero lint/console errors, live desktop+mobile QA, Razorpay live-mode smoke test, HTTPS domain live | Misconfigured live vs test env vars |

---

## 8. Cost & Deployment Assessment (INR)

> **Disclaimer:** Vendor pricing and free-tier limits change periodically. Figures below are realistic initial estimates in INR (`1 USD ≈ ₹85`) and **must be verified on official vendor pricing pages** before committing funds.

### A. Required Initial Expenses (Launch within ₹10,000 Budget)
| Item | Estimated Cost (INR) | Notes |
|---|---|---|
| **Custom Domain (`.in` or `.com`)** | ₹600 – ₹1,200 / year | Required for brand credibility, Vercel HTTPS, and Resend email domain verification. |
| **Vercel Hosting (Hobby)** | ₹0 | Suitable for initial launch & staging *(verify commercial usage terms; Pro is ~₹1,700/mo if needed)*. |
| **Supabase (Free Tier)** | ₹0 | 500 MB DB, 50k MAU. *Limitation: free projects pause after 7 days of inactivity.* |
| **Cloudinary (Free Tier)** | ₹0 | ~25 monthly credits; sufficient for initial product & portfolio catalog. |
| **Resend (Free Tier)** | ₹0 | ~3,000 transactional emails/month (100/day) once domain DNS is verified. |
| **Razorpay Account Setup** | ₹0 | No setup or monthly fee; KYC verification required before live mode. |
| **Estimated Launch Total** | **₹600 – ₹1,200** | Well within the ₹10,000 initial budget. |

### B. Usage-Based Expenses
- **Razorpay Transaction Fees:** ~`2% + 18% GST` per successful domestic UPI/Card transaction (deducted per sale; verify current UPI/card fee structure with Razorpay).
- **Gemini API:** Free tier available for low volume; pay-as-you-go Flash pricing is very low per image analysis (~₹0.05–₹0.20/request estimated; enforce rate limits to prevent abuse).

### C. Optional / Growth-Stage Expenses (Upgrade Only When Traffic Justifies It)
- **Supabase Pro (~₹2,100/mo):** Recommended once live commercial bookings/orders begin to eliminate free-tier inactivity pausing and enable automated daily backups.
- **Vercel Pro (~₹1,700/mo):** Needed if commercial SLA, team seats, or >10s serverless execution timeouts are required.
- **SMS / WhatsApp OTP Provider (MSG91 / Twilio):** Only if phone OTP login or WhatsApp booking reminders are enabled beyond email (pay-per-message, ~₹0.20–₹0.90/message).
- **Cloudinary Plus / Resend Pro:** Only if media bandwidth or monthly emails exceed free-tier quotas.

---

## 9. Important Risks & Unresolved Business Decisions

Before entering implementation phases (`03–11`), please confirm these business rules:
1. **Appointment Advance Payment Policy:** Fixed booking advance (e.g., ₹299) vs. percentage (e.g., 30%–50%) vs. full upfront payment?
2. **Cancellation & Rescheduling Cutoff:** How many hours before an appointment is a customer eligible for a free reschedule or full/partial refund (e.g., 12h or 24h)?
3. **Authentication Methods at Launch:** Email + Password + Google OAuth first, or is Phone OTP required on Day 1 (which incurs SMS costs)?
4. **Shipping & Tax (GST):** Flat shipping above/below ₹799 with manual courier tracking entry in Admin (recommended for v1), and are prices GST-inclusive?
5. **Studio Photography:** Plan for replacing Unsplash stock imagery with real `@nails_by_nehaaaaa` product and lash photos via Cloudinary in Phase 06/07.
6. **Hosting Tier Decision:** Launch on Free tiers (Supabase Free + Vercel Hobby) for validation, or budget ~₹2,100/mo for Supabase Pro at go-live to prevent 7-day DB auto-pausing?
