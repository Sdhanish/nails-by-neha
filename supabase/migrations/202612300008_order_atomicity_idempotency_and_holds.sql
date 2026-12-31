-- ==============================================================================
-- NAILS & LASHES BY NEHA — MIGRATION 0008
-- dhanish — 30-12-2026: Hardened DB-backed order idempotency, request payload
-- hash verification, time-limited inventory holds, atomic coupon enforcement,
-- and transactional pending-order creation RPC.
--
-- Additive & safe for existing records. Does not drop/rename existing tables
-- or weaken existing RLS/GRANT policies.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. DATABASE-BACKED ORDER IDEMPOTENCY (CROSS-INSTANCE SAFE)
-- ------------------------------------------------------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS request_hash TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_user_idempotency_key
  ON public.orders(user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 2. INVENTORY RESERVATION INTEGRITY CONSTRAINT & HOLDS TABLE
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_inventory_reserved_lte_stock'
      AND conrelid = 'public.inventory'::regclass
  ) THEN
    ALTER TABLE public.inventory
      ADD CONSTRAINT chk_inventory_reserved_lte_stock
      CHECK (reserved_quantity <= stock_quantity);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.inventory_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  inventory_id UUID NOT NULL REFERENCES public.inventory(id) ON DELETE RESTRICT,
  quantity INT NOT NULL CHECK (quantity > 0),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'converted', 'released', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  released_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_inventory_reservations_order_inv UNIQUE (order_id, inventory_id)
);

CREATE INDEX IF NOT EXISTS idx_inventory_reservations_active_expiry
  ON public.inventory_reservations(expires_at)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_inventory_reservations_order
  ON public.inventory_reservations(order_id);

DROP TRIGGER IF EXISTS trg_inventory_reservations_updated_at ON public.inventory_reservations;
CREATE TRIGGER trg_inventory_reservations_updated_at
  BEFORE UPDATE ON public.inventory_reservations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.inventory_reservations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "inventory_reservations_admin_select" ON public.inventory_reservations;
CREATE POLICY "inventory_reservations_admin_select"
  ON public.inventory_reservations
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

REVOKE ALL PRIVILEGES ON TABLE public.inventory_reservations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.inventory_reservations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.inventory_reservations TO service_role;

-- ------------------------------------------------------------------------------
-- 3. CONCURRENCY-SAFE STALE HOLD EXPIRATION (MIRRORS expire_stale_booking_holds)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.expire_stale_inventory_reservations()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_expired_count INT := 0;
  v_rec RECORD;
BEGIN
  -- Lock and expire due holds safely under concurrency (SKIP LOCKED avoids blocking)
  FOR v_rec IN
    SELECT r.id, r.order_id, r.inventory_id, r.quantity
    FROM public.inventory_reservations r
    WHERE r.status = 'active'
      AND r.expires_at <= NOW()
    ORDER BY r.inventory_id
    FOR UPDATE OF r SKIP LOCKED
  LOOP
    UPDATE public.inventory
    SET reserved_quantity = GREATEST(0, reserved_quantity - v_rec.quantity),
        updated_at = NOW()
    WHERE id = v_rec.inventory_id;

    UPDATE public.inventory_reservations
    SET status = 'expired',
        released_at = NOW(),
        updated_at = NOW()
    WHERE id = v_rec.id;

    v_expired_count := v_expired_count + 1;

    -- Transition unpaid pending order (with no captured/processing payment) to cancelled
    UPDATE public.orders o
    SET payment_status = 'failed',
        fulfillment_status = 'cancelled',
        cancelled_at = COALESCE(o.cancelled_at, NOW()),
        internal_notes = COALESCE(o.internal_notes, 'inventory_hold_expired'),
        updated_at = NOW()
    WHERE o.id = v_rec.order_id
      AND o.payment_status = 'pending'
      AND o.fulfillment_status = 'pending_payment'
      AND NOT EXISTS (
        SELECT 1 FROM public.payments p
        WHERE p.entity_type = 'order'
          AND p.entity_id = o.id
          AND p.status IN ('processing', 'captured')
      );

    -- Release coupon usage slot if the order just transitioned to cancelled
    IF FOUND THEN
      UPDATE public.coupons c
      SET used_count = GREATEST(0, c.used_count - 1),
          updated_at = NOW()
      FROM public.orders o
      WHERE o.id = v_rec.order_id
        AND o.coupon_id = c.id;
    END IF;
  END LOOP;

  RETURN v_expired_count;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_stale_inventory_reservations() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_stale_inventory_reservations() TO service_role;

-- ------------------------------------------------------------------------------
-- 4. SAFE ORDER HOLD RELEASE & FAILURE RECORDING (NEVER SILENTLY DELETES)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.release_order_holds(
  p_order_id UUID,
  p_reason TEXT DEFAULT 'order_failed',
  p_mark_failed BOOLEAN DEFAULT TRUE
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_rec RECORD;
  v_coupon_id UUID;
BEGIN
  -- Release active inventory holds in deterministic order to avoid deadlocks
  FOR v_rec IN
    SELECT r.id, r.inventory_id, r.quantity
    FROM public.inventory_reservations r
    WHERE r.order_id = p_order_id
      AND r.status = 'active'
    ORDER BY r.inventory_id
    FOR UPDATE
  LOOP
    UPDATE public.inventory
    SET reserved_quantity = GREATEST(0, reserved_quantity - v_rec.quantity),
        updated_at = NOW()
    WHERE id = v_rec.inventory_id;

    UPDATE public.inventory_reservations
    SET status = 'released',
        released_at = NOW(),
        updated_at = NOW()
    WHERE id = v_rec.id;
  END LOOP;

  IF p_mark_failed THEN
    UPDATE public.orders
    SET payment_status = 'failed',
        fulfillment_status = 'cancelled',
        cancelled_at = COALESCE(cancelled_at, NOW()),
        internal_notes = p_reason,
        updated_at = NOW()
    WHERE id = p_order_id
      AND payment_status = 'pending'
    RETURNING coupon_id INTO v_coupon_id;

    IF v_coupon_id IS NOT NULL THEN
      UPDATE public.coupons
      SET used_count = GREATEST(0, used_count - 1),
          updated_at = NOW()
      WHERE id = v_coupon_id;
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.release_order_holds(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_order_holds(UUID, TEXT, BOOLEAN) TO service_role;

-- ------------------------------------------------------------------------------
-- 5. ATOMIC PENDING ORDER + ORDER_ITEMS + INVENTORY HOLD + COUPON LOCK RPC
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_pending_order_atomic(
  p_user_id UUID,
  p_order_number TEXT,
  p_idempotency_key TEXT,
  p_request_hash TEXT,
  p_items JSONB,
  p_shipping_address JSONB,
  p_shipping_method TEXT DEFAULT 'standard',
  p_coupon_code TEXT DEFAULT NULL,
  p_customer_notes TEXT DEFAULT NULL,
  p_hold_minutes INT DEFAULT 15
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing_order public.orders%ROWTYPE;
  v_existing_payment public.payments%ROWTYPE;
  v_item RECORD;
  v_product public.products%ROWTYPE;
  v_variant public.product_variants%ROWTYPE;
  v_inv public.inventory%ROWTYPE;
  v_image_url TEXT;
  v_unit_price_paise INT;
  v_regular_paise INT;
  v_sale_paise INT;
  v_line_total_paise INT;
  v_subtotal_paise INT := 0;
  v_shipping_paise INT := 0;
  v_discount_paise INT := 0;
  v_total_paise INT := 0;
  v_coupon public.coupons%ROWTYPE;
  v_user_coupon_count INT := 0;
  v_order_id UUID;
  v_hold_expires_at TIMESTAMPTZ;
  v_resolved_items JSONB := '[]'::jsonb;
  v_resolved_item JSONB;
BEGIN
  -- 1. Expire stale inventory holds before checking availability
  PERFORM public.expire_stale_inventory_reservations();

  -- 2. Cross-instance durable idempotency check (serialized per user+key)
  IF p_idempotency_key IS NOT NULL AND LENGTH(TRIM(p_idempotency_key)) > 0 THEN
    PERFORM pg_advisory_xact_lock(hashtext(p_user_id::TEXT || ':' || TRIM(p_idempotency_key)));

    SELECT * INTO v_existing_order
    FROM public.orders
    WHERE user_id = p_user_id
      AND idempotency_key = TRIM(p_idempotency_key);

    IF FOUND THEN
      IF v_existing_order.request_hash IS DISTINCT FROM p_request_hash THEN
        RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD';
      END IF;

      SELECT * INTO v_existing_payment
      FROM public.payments
      WHERE entity_type = 'order'
        AND entity_id = v_existing_order.id
      ORDER BY created_at DESC
      LIMIT 1;

      RETURN jsonb_build_object(
        'idempotent_replay', TRUE,
        'order_id', v_existing_order.id,
        'order_number', v_existing_order.order_number,
        'payment_status', v_existing_order.payment_status,
        'fulfillment_status', v_existing_order.fulfillment_status,
        'subtotal_paise', v_existing_order.subtotal_paise,
        'discount_paise', v_existing_order.discount_paise,
        'shipping_paise', v_existing_order.shipping_paise,
        'total_paise', v_existing_order.total_paise,
        'existing_razorpay_order_id', v_existing_payment.razorpay_order_id,
        'existing_payment_status', v_existing_payment.status
      );
    END IF;
  END IF;

  -- 3. Validate items, lock inventory rows deterministically, and compute authoritative paise
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'EMPTY_CART';
  END IF;

  FOR v_item IN
    SELECT
      (elem->>'productId')::UUID AS product_id,
      NULLIF(elem->>'variantId', '')::UUID AS variant_id,
      (elem->>'quantity')::INT AS quantity
    FROM jsonb_array_elements(p_items) AS elem
    ORDER BY (elem->>'productId')::UUID, COALESCE(NULLIF(elem->>'variantId', ''), '00000000-0000-0000-0000-000000000000')
  LOOP
    SELECT * INTO v_product
    FROM public.products
    WHERE id = v_item.product_id AND status = 'Active';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'PRODUCT_UNAVAILABLE';
    END IF;

    v_variant := NULL;
    IF v_item.variant_id IS NOT NULL THEN
      SELECT * INTO v_variant
      FROM public.product_variants
      WHERE id = v_item.variant_id
        AND product_id = v_product.id
        AND is_active = TRUE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'VARIANT_UNAVAILABLE:%', v_product.name;
      END IF;
    END IF;

    -- Row-level lock on inventory prevents concurrent overselling
    SELECT * INTO v_inv
    FROM public.inventory
    WHERE product_id = v_product.id
      AND variant_id IS NOT DISTINCT FROM v_item.variant_id
    FOR UPDATE;

    IF NOT FOUND OR (v_inv.stock_quantity - v_inv.reserved_quantity) < v_item.quantity THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK:%:%',
        v_product.name,
        COALESCE(GREATEST(0, v_inv.stock_quantity - v_inv.reserved_quantity), 0);
    END IF;

    -- Authoritative integer paise calculation
    IF v_variant.id IS NOT NULL AND v_variant.price_override IS NOT NULL THEN
      v_unit_price_paise := ROUND(v_variant.price_override * 100)::INT;
    ELSE
      v_regular_paise := ROUND(v_product.regular_price * 100)::INT;
      IF v_product.sale_price IS NOT NULL AND v_product.sale_price > 0 THEN
        v_sale_paise := ROUND(v_product.sale_price * 100)::INT;
        v_unit_price_paise := LEAST(v_regular_paise, v_sale_paise);
      ELSE
        v_unit_price_paise := v_regular_paise;
      END IF;
    END IF;

    IF v_unit_price_paise IS NULL OR v_unit_price_paise <= 0 THEN
      RAISE EXCEPTION 'INVALID_PRODUCT_PRICE:%', v_product.name;
    END IF;

    v_line_total_paise := v_unit_price_paise * v_item.quantity;
    v_subtotal_paise := v_subtotal_paise + v_line_total_paise;

    SELECT image_url INTO v_image_url
    FROM public.product_images
    WHERE product_id = v_product.id
    ORDER BY is_primary DESC, display_order ASC
    LIMIT 1;

    v_resolved_items := v_resolved_items || jsonb_build_array(jsonb_build_object(
      'inventory_id', v_inv.id,
      'product_id', v_product.id,
      'variant_id', v_variant.id,
      'product_name', v_product.name,
      'variant_name', v_variant.variant_name,
      'sku', COALESCE(v_variant.sku, v_product.sku),
      'shape', COALESCE(v_variant.shape, v_product.shape),
      'length', COALESCE(v_variant.length, v_product.length),
      'finish', v_product.finish,
      'size', v_variant.size,
      'unit_price_paise', v_unit_price_paise,
      'quantity', v_item.quantity,
      'line_total_paise', v_line_total_paise,
      'image_url', v_image_url
    ));
  END LOOP;

  -- 4. Shipping calculation (matches BRAND_CONFIG.shipping)
  IF p_shipping_method = 'express' THEN
    v_shipping_paise := 14900;
  ELSIF v_subtotal_paise >= 79900 THEN
    v_shipping_paise := 0;
  ELSE
    v_shipping_paise := 9900;
  END IF;

  -- 5. Atomic coupon lock & validation (case-insensitive via UPPER(code))
  IF p_coupon_code IS NOT NULL AND LENGTH(TRIM(p_coupon_code)) > 0 THEN
    SELECT * INTO v_coupon
    FROM public.coupons
    WHERE UPPER(code) = UPPER(TRIM(p_coupon_code))
    FOR UPDATE;

    IF NOT FOUND OR v_coupon.is_active IS NOT TRUE THEN
      RAISE EXCEPTION 'COUPON_INVALID';
    END IF;

    IF v_coupon.valid_from IS NOT NULL AND v_coupon.valid_from > NOW() THEN
      RAISE EXCEPTION 'COUPON_NOT_ACTIVE';
    END IF;

    IF v_coupon.valid_until IS NOT NULL AND v_coupon.valid_until < NOW() THEN
      RAISE EXCEPTION 'COUPON_EXPIRED';
    END IF;

    IF v_coupon.min_order_paise > 0 AND v_subtotal_paise < v_coupon.min_order_paise THEN
      RAISE EXCEPTION 'COUPON_MIN_ORDER_NOT_MET:%', CEIL(v_coupon.min_order_paise / 100.0)::INT;
    END IF;

    IF v_coupon.usage_limit IS NOT NULL AND v_coupon.used_count >= v_coupon.usage_limit THEN
      RAISE EXCEPTION 'COUPON_USAGE_LIMIT_REACHED';
    END IF;

    SELECT COUNT(*)::INT INTO v_user_coupon_count
    FROM public.orders
    WHERE user_id = p_user_id
      AND coupon_id = v_coupon.id
      AND payment_status <> 'failed'
      AND fulfillment_status <> 'cancelled';

    IF v_user_coupon_count >= v_coupon.per_user_limit THEN
      RAISE EXCEPTION 'COUPON_USER_LIMIT_REACHED';
    END IF;

    IF v_coupon.discount_type = 'percent' THEN
      v_discount_paise := FLOOR((v_subtotal_paise * v_coupon.discount_value) / 100.0)::INT;
      IF v_coupon.max_discount_paise IS NOT NULL THEN
        v_discount_paise := LEAST(v_discount_paise, v_coupon.max_discount_paise);
      END IF;
      v_discount_paise := LEAST(v_discount_paise, v_subtotal_paise);
    ELSIF v_coupon.discount_type = 'fixed_paise' THEN
      v_discount_paise := LEAST(v_coupon.discount_value, v_subtotal_paise);
    ELSIF v_coupon.discount_type = 'free_shipping' THEN
      v_shipping_paise := 0;
      v_discount_paise := 0;
    ELSE
      RAISE EXCEPTION 'COUPON_INVALID';
    END IF;

    UPDATE public.coupons
    SET used_count = used_count + 1,
        updated_at = NOW()
    WHERE id = v_coupon.id;
  END IF;

  v_total_paise := GREATEST(0, v_subtotal_paise - v_discount_paise + v_shipping_paise);
  IF v_total_paise <= 0 THEN
    RAISE EXCEPTION 'INVALID_ORDER_TOTAL';
  END IF;

  -- 6. Insert order + order_items + inventory reservations atomically
  INSERT INTO public.orders (
    order_number,
    user_id,
    order_type,
    payment_status,
    fulfillment_status,
    currency,
    subtotal_paise,
    discount_paise,
    shipping_paise,
    total_paise,
    coupon_id,
    coupon_code,
    shipping_address,
    customer_notes,
    idempotency_key,
    request_hash
  ) VALUES (
    p_order_number,
    p_user_id,
    'standard',
    'pending',
    'pending_payment',
    'INR',
    v_subtotal_paise,
    v_discount_paise,
    v_shipping_paise,
    v_total_paise,
    v_coupon.id,
    v_coupon.code,
    p_shipping_address,
    p_customer_notes,
    NULLIF(TRIM(COALESCE(p_idempotency_key, '')), ''),
    p_request_hash
  ) RETURNING id INTO v_order_id;

  v_hold_expires_at := NOW() + make_interval(mins => GREATEST(5, LEAST(COALESCE(p_hold_minutes, 15), 30)));

  FOR v_resolved_item IN SELECT * FROM jsonb_array_elements(v_resolved_items)
  LOOP
    INSERT INTO public.order_items (
      order_id,
      product_id,
      variant_id,
      product_name,
      variant_name,
      sku,
      shape,
      length,
      finish,
      size,
      unit_price_paise,
      quantity,
      line_total_paise,
      image_url
    ) VALUES (
      v_order_id,
      (v_resolved_item->>'product_id')::UUID,
      NULLIF(v_resolved_item->>'variant_id', '')::UUID,
      v_resolved_item->>'product_name',
      v_resolved_item->>'variant_name',
      v_resolved_item->>'sku',
      v_resolved_item->>'shape',
      v_resolved_item->>'length',
      v_resolved_item->>'finish',
      v_resolved_item->>'size',
      (v_resolved_item->>'unit_price_paise')::INT,
      (v_resolved_item->>'quantity')::INT,
      (v_resolved_item->>'line_total_paise')::INT,
      v_resolved_item->>'image_url'
    );

    UPDATE public.inventory
    SET reserved_quantity = reserved_quantity + (v_resolved_item->>'quantity')::INT,
        updated_at = NOW()
    WHERE id = (v_resolved_item->>'inventory_id')::UUID;

    INSERT INTO public.inventory_reservations (
      order_id,
      inventory_id,
      quantity,
      status,
      expires_at
    ) VALUES (
      v_order_id,
      (v_resolved_item->>'inventory_id')::UUID,
      (v_resolved_item->>'quantity')::INT,
      'active',
      v_hold_expires_at
    );
  END LOOP;

  RETURN jsonb_build_object(
    'idempotent_replay', FALSE,
    'order_id', v_order_id,
    'order_number', p_order_number,
    'payment_status', 'pending',
    'fulfillment_status', 'pending_payment',
    'subtotal_paise', v_subtotal_paise,
    'discount_paise', v_discount_paise,
    'shipping_paise', v_shipping_paise,
    'total_paise', v_total_paise,
    'existing_razorpay_order_id', NULL,
    'existing_payment_status', NULL
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_pending_order_atomic(UUID, TEXT, TEXT, TEXT, JSONB, JSONB, TEXT, TEXT, TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_pending_order_atomic(UUID, TEXT, TEXT, TEXT, JSONB, JSONB, TEXT, TEXT, TEXT, INT) TO service_role;
