-- ==============================================================================
-- NAILS & LASHES BY NEHA — MIGRATION 0007
-- dhanish — 30-12-2026: Least-privilege PostgreSQL table & column GRANTs
-- aligned with existing RLS policies across all 25 public tables.
--
-- Security hardening:
--   1. Revokes unintended TRUNCATE, REFERENCES, TRIGGER, MAINTAIN privileges
--      from PUBLIC, anon, and authenticated on all 25 public tables.
--   2. Restores DML privileges for service_role so server-side APIs function.
--   3. Grants anon SELECT only on the 8 public storefront/service tables,
--      using column-level grants to hide staff_members.user_id,
--      product_images.cloudinary_public_id, and services.buffer_minutes.
--   4. Excludes staff_schedules and staff_time_off from anon entirely.
--   5. Restricts payments, refunds, order_items, audit_logs, and webhook_events
--      to SELECT-only for authenticated (all writes strictly server-side).
-- ==============================================================================

-- 1. Strip all existing table privileges from PUBLIC, anon, and authenticated
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;

-- 2. Restore server-side DML privileges for service_role (bypasses RLS)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;

-- 3. Public storefront catalogue tables (anon: table-level SELECT — zero sensitive columns)
GRANT SELECT ON TABLE
  public.categories,
  public.collections,
  public.products,
  public.product_variants,
  public.inventory
TO anon;

-- 4. Public tables with column-level anon SELECT (hides internal IDs & studio buffers)
GRANT SELECT (
  id, product_id, image_url, alt_text, display_order, is_primary, created_at
) ON TABLE public.product_images TO anon;

GRANT SELECT (
  id, name, slug, category, short_description, description,
  duration_minutes, price_paise, advance_paise, currency,
  image_url, is_active, display_order, created_at, updated_at
) ON TABLE public.services TO anon;

GRANT SELECT (
  id, display_name, specialty, bio, avatar_url, is_active, created_at, updated_at
) ON TABLE public.staff_members TO anon;

-- 5. Authenticated read-only tables (all writes strictly server-side / triggers)
GRANT SELECT ON TABLE
  public.audit_logs,
  public.order_items,
  public.payments,
  public.refunds,
  public.webhook_events
TO authenticated;

-- 6. Authenticated append-only ledger (SELECT + INSERT; RLS gates INSERT to is_admin())
GRANT SELECT, INSERT ON TABLE
  public.inventory_movements
TO authenticated;

-- 7. Authenticated read + update tables (INSERT/DELETE strictly server-side / trigger)
GRANT SELECT, UPDATE ON TABLE
  public.user_profiles,
  public.orders,
  public.appointments,
  public.notifications
TO authenticated;

-- 8. Authenticated read + insert + update (no browser DELETE)
GRANT SELECT, INSERT, UPDATE ON TABLE
  public.custom_nail_requests
TO authenticated;

-- 9. Authenticated full DML tables (each operation strictly gated by existing RLS)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.admin_profiles,
  public.categories,
  public.collections,
  public.coupons,
  public.custom_quotations,
  public.customer_addresses,
  public.inventory,
  public.product_images,
  public.product_variants,
  public.products,
  public.services,
  public.staff_members,
  public.staff_schedules,
  public.staff_time_off
TO authenticated;
