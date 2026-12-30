-- ==============================================================================
-- NAILS & LASHES BY NEHA — PHASE 03 MIGRATION 0002
-- dhanish — 30-12-2026: Authoritative coupons, orders, and immutable order_items.
-- All monetary values stored in integer paise (1 INR = 100 paise).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. TABLE: public.coupons (Authoritative server-validated promotions)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL,
  description TEXT,
  discount_type TEXT NOT NULL
    CHECK (discount_type IN ('percent', 'fixed_paise', 'free_shipping')),
  discount_value INT NOT NULL CHECK (discount_value >= 0),
  min_order_paise INT NOT NULL DEFAULT 0 CHECK (min_order_paise >= 0),
  max_discount_paise INT CHECK (max_discount_paise IS NULL OR max_discount_paise >= 0),
  usage_limit INT CHECK (usage_limit IS NULL OR usage_limit > 0),
  used_count INT NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  per_user_limit INT NOT NULL DEFAULT 1 CHECK (per_user_limit > 0),
  valid_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  valid_until TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_coupons_percent_range
    CHECK (discount_type <> 'percent' OR (discount_value >= 1 AND discount_value <= 100)),
  CONSTRAINT chk_coupons_validity_window
    CHECK (valid_until IS NULL OR valid_until > valid_from),
  CONSTRAINT chk_coupons_usage_within_limit
    CHECK (usage_limit IS NULL OR used_count <= usage_limit)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_coupons_code_upper
  ON public.coupons(UPPER(code));
CREATE INDEX IF NOT EXISTS idx_coupons_active_window
  ON public.coupons(is_active, valid_from, valid_until);

DROP TRIGGER IF EXISTS trg_coupons_updated_at ON public.coupons;
CREATE TRIGGER trg_coupons_updated_at
  BEFORE UPDATE ON public.coupons
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 2. TABLE: public.orders (Standard press-on & custom orders)
-- Separates payment_status and fulfillment_status cleanly.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  order_type TEXT NOT NULL DEFAULT 'standard'
    CHECK (order_type IN ('standard', 'custom')),
  payment_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'processing', 'paid', 'failed', 'refund_pending', 'partially_refunded', 'refunded')),
  fulfillment_status TEXT NOT NULL DEFAULT 'pending_payment'
    CHECK (fulfillment_status IN ('pending_payment', 'confirmed', 'in_production', 'packed', 'shipped', 'delivered', 'cancelled')),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  subtotal_paise INT NOT NULL CHECK (subtotal_paise >= 0),
  discount_paise INT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  shipping_paise INT NOT NULL DEFAULT 0 CHECK (shipping_paise >= 0),
  total_paise INT NOT NULL CHECK (total_paise >= 0),
  coupon_id UUID REFERENCES public.coupons(id) ON DELETE SET NULL,
  coupon_code TEXT,
  shipping_address JSONB NOT NULL,
  carrier TEXT,
  tracking_number TEXT,
  customer_notes TEXT,
  internal_notes TEXT,
  confirmed_at TIMESTAMPTZ,
  shipped_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_orders_total_math
    CHECK (total_paise = GREATEST(0, subtotal_paise - discount_paise + shipping_paise))
);

CREATE INDEX IF NOT EXISTS idx_orders_user_created
  ON public.orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_fulfillment_status
  ON public.orders(fulfillment_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_payment_status
  ON public.orders(payment_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_coupon_user
  ON public.orders(coupon_id, user_id) WHERE coupon_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Audit log trigger for order status transitions
CREATE OR REPLACE FUNCTION public.audit_order_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (NEW.fulfillment_status IS DISTINCT FROM OLD.fulfillment_status)
     OR (NEW.payment_status IS DISTINCT FROM OLD.payment_status)
  THEN
    PERFORM public.write_audit_log(
      'order.status_updated',
      'orders',
      NEW.id::TEXT,
      jsonb_build_object('fulfillment_status', OLD.fulfillment_status, 'payment_status', OLD.payment_status),
      jsonb_build_object('fulfillment_status', NEW.fulfillment_status, 'payment_status', NEW.payment_status, 'tracking_number', NEW.tracking_number)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_audit_status ON public.orders;
CREATE TRIGGER trg_orders_audit_status
  AFTER UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.audit_order_status_change();

-- ------------------------------------------------------------------------------
-- 3. TABLE: public.order_items (Immutable product & variant snapshot)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  variant_name TEXT,
  sku TEXT,
  shape TEXT,
  length TEXT,
  finish TEXT,
  size TEXT,
  unit_price_paise INT NOT NULL CHECK (unit_price_paise >= 0),
  quantity INT NOT NULL CHECK (quantity > 0),
  line_total_paise INT NOT NULL CHECK (line_total_paise = unit_price_paise * quantity),
  image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order
  ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product
  ON public.order_items(product_id) WHERE product_id IS NOT NULL;
