-- ==============================================================================
-- NAILS & LASHES BY NEHA — PHASE 03 MIGRATION 0001
-- dhanish — 30-12-2026: Unified user_profiles, customer_addresses, audit_logs,
-- RBAC helpers, privilege escalation prevention, and adjust_inventory hardening.
-- Preserves all 8 existing Phase 2 tables without dropping or renaming them.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ------------------------------------------------------------------------------
-- 1. SHARED UPDATED_AT TRIGGER FUNCTION
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. MANAGER PERMISSIONS VALIDATOR
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_manager_permissions(p_perms JSONB)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_elem TEXT;
  v_allowed TEXT[] := ARRAY[
    'manage_products',
    'manage_categories',
    'manage_inventory',
    'manage_orders',
    'manage_custom_requests',
    'manage_services',
    'manage_appointments',
    'manage_staff_schedules',
    'view_customers',
    'view_payments',
    'view_reports'
  ];
BEGIN
  IF p_perms IS NULL OR jsonb_typeof(p_perms) <> 'array' THEN
    RETURN FALSE;
  END IF;

  FOR v_elem IN SELECT jsonb_array_elements_text(p_perms)
  LOOP
    IF NOT (v_elem = ANY(v_allowed)) THEN
      RETURN FALSE;
    END IF;
  END LOOP;

  RETURN TRUE;
END;
$$;

-- ------------------------------------------------------------------------------
-- 3. TABLE: public.user_profiles (Unified Customer, Manager, Admin, Super Admin)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT,
  phone TEXT,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'customer'
    CHECK (role IN ('customer', 'manager', 'admin', 'super_admin')),
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (public.validate_manager_permissions(permissions)),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_profiles_role_active
  ON public.user_profiles(role, is_active);
CREATE INDEX IF NOT EXISTS idx_user_profiles_email
  ON public.user_profiles(LOWER(email));

DROP TRIGGER IF EXISTS trg_user_profiles_updated_at ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 4. TABLE: public.customer_addresses
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  label TEXT DEFAULT 'Home',
  recipient_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  line1 TEXT NOT NULL,
  line2 TEXT,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'India',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_addresses_user
  ON public.customer_addresses(user_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_addresses_one_default
  ON public.customer_addresses(user_id)
  WHERE is_default = TRUE;

DROP TRIGGER IF EXISTS trg_customer_addresses_updated_at ON public.customer_addresses;
CREATE TRIGGER trg_customer_addresses_updated_at
  BEFORE UPDATE ON public.customer_addresses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 5. TABLE: public.audit_logs (Append-only sensitive action trail)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_role TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  before_state JSONB,
  after_state JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
  ON public.audit_logs(entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor
  ON public.audit_logs(actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created
  ON public.audit_logs(created_at DESC);

-- ------------------------------------------------------------------------------
-- 6. UNIFIED RBAC HELPER FUNCTIONS (SECURITY DEFINER, SAFE search_path)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid()
      AND role = 'super_admin'
      AND is_active = TRUE
  ) OR EXISTS (
    SELECT 1 FROM public.admin_profiles
    WHERE id = auth.uid()
      AND role = 'super_admin'
      AND is_active = TRUE
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid()
      AND role IN ('admin', 'super_admin')
      AND is_active = TRUE
  ) OR EXISTS (
    SELECT 1 FROM public.admin_profiles
    WHERE id = auth.uid()
      AND role IN ('admin', 'super_admin')
      AND is_active = TRUE
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.is_manager_or_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid()
      AND role IN ('manager', 'admin', 'super_admin')
      AND is_active = TRUE
  ) OR EXISTS (
    SELECT 1 FROM public.admin_profiles
    WHERE id = auth.uid()
      AND is_active = TRUE
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.has_permission(p_permission TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF public.is_admin() THEN
    RETURN TRUE;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid()
      AND role = 'manager'
      AND is_active = TRUE
      AND permissions ? p_permission
  );
END;
$$;

-- Helper for structured audit writes from triggers/RPCs
CREATE OR REPLACE FUNCTION public.write_audit_log(
  p_action TEXT,
  p_entity_type TEXT,
  p_entity_id TEXT,
  p_before JSONB DEFAULT NULL,
  p_after JSONB DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_role TEXT;
BEGIN
  SELECT role INTO v_role FROM public.user_profiles WHERE id = auth.uid();

  INSERT INTO public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, before_state, after_state
  ) VALUES (
    auth.uid(),
    COALESCE(v_role, current_setting('role', TRUE)),
    p_action,
    p_entity_type,
    p_entity_id,
    p_before,
    p_after
  );
END;
$$;

REVOKE ALL ON FUNCTION public.write_audit_log(TEXT, TEXT, TEXT, JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.write_audit_log(TEXT, TEXT, TEXT, JSONB, JSONB) TO service_role;

-- ------------------------------------------------------------------------------
-- 7. AUTH.USERS -> USER_PROFILES AUTO-PROVISIONING TRIGGER
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, email, full_name, phone, role, permissions, is_active)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, CONCAT('user-', NEW.id::text, '@placeholder.local')),
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''),
    NEW.phone,
    'customer',
    '[]'::jsonb,
    TRUE
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ------------------------------------------------------------------------------
-- 8. PRIVILEGE ESCALATION PREVENTION & ROLE AUDIT TRIGGER
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_user_profile_privilege_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_is_service BOOLEAN := (current_setting('role', TRUE) = 'service_role');
  v_is_super BOOLEAN := public.is_super_admin();
BEGIN
  IF (NEW.role IS DISTINCT FROM OLD.role)
     OR (NEW.permissions IS DISTINCT FROM OLD.permissions)
     OR (NEW.is_active IS DISTINCT FROM OLD.is_active)
  THEN
    IF NOT v_is_service AND NOT v_is_super THEN
      RAISE EXCEPTION 'Forbidden: only an active super_admin may modify role, permissions, or account status';
    END IF;

    -- Prevent a super_admin from accidentally demoting/deactivating themselves
    IF NOT v_is_service AND OLD.id = auth.uid() AND (NEW.role <> 'super_admin' OR NEW.is_active = FALSE) THEN
      RAISE EXCEPTION 'Forbidden: cannot demote or deactivate your own super_admin account';
    END IF;

    PERFORM public.write_audit_log(
      'user_profile.privilege_updated',
      'user_profiles',
      NEW.id::TEXT,
      jsonb_build_object('role', OLD.role, 'permissions', OLD.permissions, 'is_active', OLD.is_active),
      jsonb_build_object('role', NEW.role, 'permissions', NEW.permissions, 'is_active', NEW.is_active)
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_user_profile_privileges ON public.user_profiles;
CREATE TRIGGER trg_guard_user_profile_privileges
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_user_profile_privilege_changes();

-- ------------------------------------------------------------------------------
-- 9. SECURITY FIX: HARDEN EXISTING public.adjust_inventory(...) RPC
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.adjust_inventory(
  p_inventory_id UUID,
  p_quantity_change INT,
  p_movement_type TEXT,
  p_reason TEXT DEFAULT NULL,
  p_admin_id UUID DEFAULT NULL
)
RETURNS TABLE (
  inventory_id UUID,
  old_stock INT,
  new_stock INT,
  movement_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_old_stock INT;
  v_new_stock INT;
  v_prod_id UUID;
  v_var_id UUID;
  v_mov_id UUID;
  v_actor UUID;
BEGIN
  -- dhanish — 30-12-2026: Enforce server-side authorization inside SECURITY DEFINER RPC
  IF current_setting('role', TRUE) <> 'service_role' AND NOT public.has_permission('manage_inventory') THEN
    RAISE EXCEPTION 'Forbidden: manage_inventory permission required to adjust inventory';
  END IF;

  IF p_quantity_change IS NULL OR p_quantity_change = 0 THEN
    RAISE EXCEPTION 'Quantity change must be a non-zero integer';
  END IF;

  -- Lock row for update
  SELECT stock_quantity, product_id, variant_id
  INTO v_old_stock, v_prod_id, v_var_id
  FROM public.inventory
  WHERE id = p_inventory_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inventory record % not found', p_inventory_id;
  END IF;

  v_new_stock := v_old_stock + p_quantity_change;

  IF v_new_stock < 0 THEN
    RAISE EXCEPTION 'Stock adjustment cannot result in negative inventory (Current: %, Change: %)', v_old_stock, p_quantity_change;
  END IF;

  v_actor := COALESCE(auth.uid(), p_admin_id);

  -- Update inventory
  UPDATE public.inventory
  SET stock_quantity = v_new_stock,
      updated_at = NOW()
  WHERE id = p_inventory_id;

  -- Record audit movement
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
    p_inventory_id,
    v_prod_id,
    v_var_id,
    v_old_stock,
    p_quantity_change,
    v_new_stock,
    p_movement_type,
    p_reason,
    v_actor
  ) RETURNING id INTO v_mov_id;

  -- Also write to unified audit_logs
  PERFORM public.write_audit_log(
    'inventory.adjusted',
    'inventory',
    p_inventory_id::TEXT,
    jsonb_build_object('stock_quantity', v_old_stock, 'product_id', v_prod_id),
    jsonb_build_object('stock_quantity', v_new_stock, 'change', p_quantity_change, 'movement_type', p_movement_type, 'reason', p_reason)
  );

  RETURN QUERY SELECT p_inventory_id, v_old_stock, v_new_stock, v_mov_id;
END;
$$;

REVOKE ALL ON FUNCTION public.adjust_inventory(UUID, INT, TEXT, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_inventory(UUID, INT, TEXT, TEXT, UUID) TO authenticated, service_role;
