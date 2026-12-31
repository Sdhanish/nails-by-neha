-- ==============================================================================
-- NAILS & LASHES BY NEHA — MIGRATION 0009
-- dhanish — 30-12-2026: Transaction-safe, idempotent payment capture finalization
-- RPC that marks payment captured, confirms order, converts active inventory
-- reservations (deducting stock_quantity & reserved_quantity exactly once),
-- records inventory_movements, and handles late-capture oversell safely.
--
-- Additive & safe for existing records. service_role-only execution.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.finalize_order_payment_capture(
  p_razorpay_order_id TEXT,
  p_razorpay_payment_id TEXT,
  p_razorpay_signature TEXT,
  p_amount_paise INT,
  p_currency TEXT,
  p_method TEXT DEFAULT NULL,
  p_raw_response JSONB DEFAULT NULL,
  p_expected_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_payment public.payments%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_item RECORD;
  v_inv public.inventory%ROWTYPE;
  v_resv public.inventory_reservations%ROWTYPE;
  v_old_stock INT;
  v_new_stock INT;
  v_insufficient BOOLEAN := FALSE;
  v_insufficient_detail TEXT := '';
BEGIN
  IF p_razorpay_order_id IS NULL OR LENGTH(TRIM(p_razorpay_order_id)) = 0 THEN
    RAISE EXCEPTION 'INVALID_RAZORPAY_ORDER_ID';
  END IF;
  IF p_razorpay_payment_id IS NULL OR LENGTH(TRIM(p_razorpay_payment_id)) = 0 THEN
    RAISE EXCEPTION 'INVALID_RAZORPAY_PAYMENT_ID';
  END IF;

  -- 1. Lock authoritative payment row
  SELECT * INTO v_payment
  FROM public.payments
  WHERE razorpay_order_id = TRIM(p_razorpay_order_id)
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PAYMENT_NOT_FOUND';
  END IF;

  IF v_payment.entity_type <> 'order' THEN
    RAISE EXCEPTION 'UNSUPPORTED_PAYMENT_ENTITY';
  END IF;

  -- Enforce ownership when invoked from authenticated customer verify endpoint
  IF p_expected_user_id IS NOT NULL AND v_payment.user_id <> p_expected_user_id THEN
    RAISE EXCEPTION 'FORBIDDEN_PAYMENT_OWNER';
  END IF;

  -- Lock parent order row
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_payment.entity_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND';
  END IF;

  IF p_expected_user_id IS NOT NULL AND v_order.user_id <> p_expected_user_id THEN
    RAISE EXCEPTION 'FORBIDDEN_PAYMENT_OWNER';
  END IF;

  -- Verify authoritative amount & currency match
  IF v_payment.amount_paise <> p_amount_paise OR v_order.total_paise <> p_amount_paise THEN
    RAISE EXCEPTION 'PAYMENT_AMOUNT_MISMATCH';
  END IF;

  IF UPPER(v_payment.currency) <> UPPER(COALESCE(p_currency, '')) THEN
    RAISE EXCEPTION 'PAYMENT_CURRENCY_MISMATCH';
  END IF;

  -- 2. Idempotent replay: already captured with the same Razorpay payment ID
  IF v_payment.status = 'captured' THEN
    IF v_payment.razorpay_payment_id = TRIM(p_razorpay_payment_id) THEN
      RETURN jsonb_build_object(
        'already_captured', TRUE,
        'reconciliation_required', FALSE,
        'order_id', v_order.id,
        'order_number', v_order.order_number,
        'payment_id', v_payment.id,
        'razorpay_order_id', v_payment.razorpay_order_id,
        'razorpay_payment_id', v_payment.razorpay_payment_id,
        'payment_status', v_order.payment_status,
        'fulfillment_status', v_order.fulfillment_status,
        'amount_paise', v_payment.amount_paise,
        'currency', v_payment.currency,
        'method', v_payment.method
      );
    ELSE
      RAISE EXCEPTION 'PAYMENT_ALREADY_CAPTURED_DIFFERENT_ID';
    END IF;
  END IF;

  -- 3. Verify & lock all inventory rows in deterministic order before deducting
  FOR v_item IN
    SELECT
      oi.product_id,
      oi.variant_id,
      oi.product_name,
      oi.quantity
    FROM public.order_items oi
    WHERE oi.order_id = v_order.id
    ORDER BY oi.product_id, COALESCE(oi.variant_id, '00000000-0000-0000-0000-000000000000'::UUID)
  LOOP
    SELECT * INTO v_inv
    FROM public.inventory
    WHERE product_id = v_item.product_id
      AND variant_id IS NOT DISTINCT FROM v_item.variant_id
    FOR UPDATE;

    IF NOT FOUND THEN
      v_insufficient := TRUE;
      v_insufficient_detail := CONCAT('Missing inventory row for ', v_item.product_name);
      EXIT;
    END IF;

    SELECT * INTO v_resv
    FROM public.inventory_reservations
    WHERE order_id = v_order.id
      AND inventory_id = v_inv.id
      AND status = 'active'
    FOR UPDATE;

    IF FOUND THEN
      -- Active hold exists: verify stock_quantity >= qty and reserved_quantity >= qty
      IF v_inv.stock_quantity < v_item.quantity OR v_inv.reserved_quantity < v_item.quantity THEN
        v_insufficient := TRUE;
        v_insufficient_detail := CONCAT('Hold integrity mismatch for ', v_item.product_name);
        EXIT;
      END IF;
    ELSE
      -- Late capture after hold expired: check free available stock without going negative
      IF (v_inv.stock_quantity - v_inv.reserved_quantity) < v_item.quantity THEN
        v_insufficient := TRUE;
        v_insufficient_detail := CONCAT('Late capture oversell for ', v_item.product_name);
        EXIT;
      END IF;
    END IF;
  END LOOP;

  -- If captured on Razorpay after hold expired and stock is gone, flag for controlled refund/reconciliation
  IF v_insufficient THEN
    UPDATE public.payments
    SET status = 'reconciliation_required',
        razorpay_payment_id = TRIM(p_razorpay_payment_id),
        razorpay_signature = COALESCE(p_razorpay_signature, razorpay_signature),
        method = COALESCE(p_method, method),
        reconciliation_notes = v_insufficient_detail,
        raw_response = COALESCE(p_raw_response, raw_response),
        updated_at = NOW()
    WHERE id = v_payment.id;

    UPDATE public.orders
    SET internal_notes = COALESCE(internal_notes || ' | ', '') || 'reconciliation_required:' || v_insufficient_detail,
        updated_at = NOW()
    WHERE id = v_order.id;

    PERFORM public.write_audit_log(
      'payment.reconciliation_required',
      'payments',
      v_payment.id::TEXT,
      jsonb_build_object('status', v_payment.status),
      jsonb_build_object('status', 'reconciliation_required', 'razorpay_payment_id', TRIM(p_razorpay_payment_id), 'reason', v_insufficient_detail)
    );

    RETURN jsonb_build_object(
      'already_captured', FALSE,
      'reconciliation_required', TRUE,
      'order_id', v_order.id,
      'order_number', v_order.order_number,
      'payment_id', v_payment.id,
      'razorpay_order_id', v_payment.razorpay_order_id,
      'razorpay_payment_id', TRIM(p_razorpay_payment_id),
      'payment_status', v_order.payment_status,
      'fulfillment_status', v_order.fulfillment_status,
      'amount_paise', v_payment.amount_paise,
      'currency', v_payment.currency,
      'method', p_method,
      'reason', v_insufficient_detail
    );
  END IF;

  -- 4. Deduct stock_quantity exactly once, release/convert active reservation, and record inventory_movements
  FOR v_item IN
    SELECT
      oi.product_id,
      oi.variant_id,
      oi.product_name,
      oi.quantity
    FROM public.order_items oi
    WHERE oi.order_id = v_order.id
    ORDER BY oi.product_id, COALESCE(oi.variant_id, '00000000-0000-0000-0000-000000000000'::UUID)
  LOOP
    SELECT * INTO v_inv
    FROM public.inventory
    WHERE product_id = v_item.product_id
      AND variant_id IS NOT DISTINCT FROM v_item.variant_id
    FOR UPDATE;

    v_old_stock := v_inv.stock_quantity;
    v_new_stock := v_old_stock - v_item.quantity;

    SELECT * INTO v_resv
    FROM public.inventory_reservations
    WHERE order_id = v_order.id
      AND inventory_id = v_inv.id
      AND status = 'active'
    FOR UPDATE;

    IF FOUND THEN
      UPDATE public.inventory
      SET stock_quantity = v_new_stock,
          reserved_quantity = GREATEST(0, reserved_quantity - v_item.quantity),
          updated_at = NOW()
      WHERE id = v_inv.id;

      UPDATE public.inventory_reservations
      SET status = 'converted',
          released_at = NOW(),
          updated_at = NOW()
      WHERE id = v_resv.id;
    ELSE
      UPDATE public.inventory
      SET stock_quantity = v_new_stock,
          updated_at = NOW()
      WHERE id = v_inv.id;
    END IF;

    INSERT INTO public.inventory_movements (
      inventory_id,
      product_id,
      variant_id,
      previous_quantity,
      change_quantity,
      new_quantity,
      movement_type,
      reason,
      admin_id
    ) VALUES (
      v_inv.id,
      v_item.product_id,
      v_item.variant_id,
      v_old_stock,
      -v_item.quantity,
      v_new_stock,
      'order_fulfillment',
      'Payment captured for order ' || v_order.order_number,
      NULL
    );
  END LOOP;

  -- 5. Mark payment captured & confirm order atomically
  UPDATE public.payments
  SET status = 'captured',
      razorpay_payment_id = TRIM(p_razorpay_payment_id),
      razorpay_signature = COALESCE(p_razorpay_signature, razorpay_signature),
      method = COALESCE(p_method, method),
      verified_at = NOW(),
      raw_response = COALESCE(p_raw_response, raw_response),
      updated_at = NOW()
  WHERE id = v_payment.id;

  UPDATE public.orders
  SET payment_status = 'paid',
      fulfillment_status = CASE
        WHEN fulfillment_status IN ('pending_payment', 'cancelled') THEN 'confirmed'
        ELSE fulfillment_status
      END,
      confirmed_at = COALESCE(confirmed_at, NOW()),
      updated_at = NOW()
  WHERE id = v_order.id
  RETURNING * INTO v_order;

  PERFORM public.write_audit_log(
    'payment.captured',
    'payments',
    v_payment.id::TEXT,
    jsonb_build_object('status', v_payment.status, 'order_id', v_order.id),
    jsonb_build_object(
      'status', 'captured',
      'order_id', v_order.id,
      'order_number', v_order.order_number,
      'razorpay_payment_id', TRIM(p_razorpay_payment_id),
      'amount_paise', v_payment.amount_paise,
      'method', p_method
    )
  );

  RETURN jsonb_build_object(
    'already_captured', FALSE,
    'reconciliation_required', FALSE,
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'payment_id', v_payment.id,
    'razorpay_order_id', v_payment.razorpay_order_id,
    'razorpay_payment_id', TRIM(p_razorpay_payment_id),
    'payment_status', v_order.payment_status,
    'fulfillment_status', v_order.fulfillment_status,
    'amount_paise', v_payment.amount_paise,
    'currency', v_payment.currency,
    'method', p_method
  );
END;
$$;

REVOKE ALL ON FUNCTION public.finalize_order_payment_capture(TEXT, TEXT, TEXT, INT, TEXT, TEXT, JSONB, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_order_payment_capture(TEXT, TEXT, TEXT, INT, TEXT, TEXT, JSONB, UUID) TO service_role;
