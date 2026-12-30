-- ==============================================================================
-- NAILS & LASHES BY NEHA — PHASE 03 MIGRATION 0004
-- dhanish — 30-12-2026: Nail & lash services, staff schedules/time-off,
-- appointments with PostgreSQL btree_gist double-booking exclusion constraint,
-- and concurrency-safe 10-minute booking hold expiry & creation RPCs.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. TABLE: public.services (Nail & Lash studio service menu)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL
    CHECK (category IN ('nail_extensions', 'nail_art', 'manicure', 'lash_extensions', 'lash_lift', 'removal', 'combo')),
  short_description TEXT,
  description TEXT,
  duration_minutes INT NOT NULL CHECK (duration_minutes > 0),
  buffer_minutes INT NOT NULL DEFAULT 15 CHECK (buffer_minutes >= 0),
  price_paise INT NOT NULL CHECK (price_paise >= 0),
  advance_paise INT NOT NULL DEFAULT 0 CHECK (advance_paise >= 0 AND advance_paise <= price_paise),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_services_active_category_order
  ON public.services(is_active, category, display_order);

DROP TRIGGER IF EXISTS trg_services_updated_at ON public.services;
CREATE TRIGGER trg_services_updated_at
  BEFORE UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 2. TABLE: public.staff_members
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL,
  specialty TEXT,
  bio TEXT,
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_members_active
  ON public.staff_members(is_active);

DROP TRIGGER IF EXISTS trg_staff_members_updated_at ON public.staff_members;
CREATE TRIGGER trg_staff_members_updated_at
  BEFORE UPDATE ON public.staff_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 3. TABLE: public.staff_schedules (Weekly working hours per artist)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), -- 0=Sunday .. 6=Saturday
  start_time TIME NOT NULL,
  end_time TIME NOT NULL CHECK (end_time > start_time),
  is_working BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_staff_schedules_day UNIQUE (staff_id, day_of_week)
);

DROP TRIGGER IF EXISTS trg_staff_schedules_updated_at ON public.staff_schedules;
CREATE TRIGGER trg_staff_schedules_updated_at
  BEFORE UPDATE ON public.staff_schedules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 4. TABLE: public.staff_time_off (Holidays, breaks, manual blocks)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_time_off (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL CHECK (end_at > start_at),
  reason TEXT,
  created_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_time_off_range
  ON public.staff_time_off(staff_id, start_at, end_at);

-- ------------------------------------------------------------------------------
-- 5. TABLE: public.appointments (With DB-level btree_gist double-booking lock)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_number TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
  staff_id UUID NOT NULL REFERENCES public.staff_members(id) ON DELETE RESTRICT,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL CHECK (end_at > start_at),
  buffer_end_at TIMESTAMPTZ NOT NULL CHECK (buffer_end_at >= end_at),
  blocked_range TSTZRANGE GENERATED ALWAYS AS (tstzrange(start_at, buffer_end_at, '[)')) STORED,
  status TEXT NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'confirmed', 'rescheduled', 'completed', 'cancelled', 'no_show', 'expired')),
  payment_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'processing', 'advance_paid', 'fully_paid', 'failed', 'refund_pending', 'refunded')),
  hold_expires_at TIMESTAMPTZ,
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  total_paise INT NOT NULL CHECK (total_paise >= 0),
  advance_paid_paise INT NOT NULL DEFAULT 0 CHECK (advance_paid_paise >= 0),
  balance_due_paise INT NOT NULL CHECK (balance_due_paise >= 0),
  customer_notes TEXT,
  cancellation_reason TEXT,
  rescheduled_from_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  confirmed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- CRITICAL: Prevents any two concurrent pending_payment or confirmed appointments
  -- from overlapping for the same staff member (including buffer time).
  CONSTRAINT no_overlapping_active_appointments
    EXCLUDE USING gist (staff_id WITH =, blocked_range WITH &&)
    WHERE (status IN ('pending_payment', 'confirmed'))
);

CREATE INDEX IF NOT EXISTS idx_appointments_user_start
  ON public.appointments(user_id, start_at DESC);
CREATE INDEX IF NOT EXISTS idx_appointments_staff_start
  ON public.appointments(staff_id, start_at);
CREATE INDEX IF NOT EXISTS idx_appointments_pending_expiry
  ON public.appointments(hold_expires_at)
  WHERE status = 'pending_payment';

DROP TRIGGER IF EXISTS trg_appointments_updated_at ON public.appointments;
CREATE TRIGGER trg_appointments_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Audit log trigger for cancellations and rescheduling
CREATE OR REPLACE FUNCTION public.audit_appointment_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('cancelled', 'rescheduled', 'no_show', 'completed'))
     OR (NEW.start_at IS DISTINCT FROM OLD.start_at)
  THEN
    PERFORM public.write_audit_log(
      'appointment.updated',
      'appointments',
      NEW.id::TEXT,
      jsonb_build_object('status', OLD.status, 'start_at', OLD.start_at, 'staff_id', OLD.staff_id),
      jsonb_build_object('status', NEW.status, 'start_at', NEW.start_at, 'staff_id', NEW.staff_id, 'cancellation_reason', NEW.cancellation_reason)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_appointments_audit ON public.appointments;
CREATE TRIGGER trg_appointments_audit
  AFTER UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.audit_appointment_changes();

-- ------------------------------------------------------------------------------
-- 6. CONCURRENCY-SAFE BOOKING HOLD EXPIRY & ATOMIC HOLD CREATION FUNCTIONS
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.expire_stale_booking_holds()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count INT;
BEGIN
  WITH expired AS (
    SELECT id
    FROM public.appointments
    WHERE status = 'pending_payment'
      AND hold_expires_at IS NOT NULL
      AND hold_expires_at <= NOW()
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.appointments a
  SET status = 'expired',
      updated_at = NOW()
  FROM expired e
  WHERE a.id = e.id;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_stale_booking_holds() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_stale_booking_holds() TO service_role;

-- Atomic server-side slot hold creation (10-minute default hold)
CREATE OR REPLACE FUNCTION public.create_appointment_hold(
  p_booking_number TEXT,
  p_user_id UUID,
  p_service_id UUID,
  p_staff_id UUID,
  p_start_at TIMESTAMPTZ,
  p_customer_notes TEXT DEFAULT NULL,
  p_hold_minutes INT DEFAULT 10
)
RETURNS public.appointments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_service public.services%ROWTYPE;
  v_end_at TIMESTAMPTZ;
  v_buffer_end_at TIMESTAMPTZ;
  v_created public.appointments%ROWTYPE;
BEGIN
  -- 1. Expire stale holds first (safe under concurrency via SKIP LOCKED)
  PERFORM public.expire_stale_booking_holds();

  -- 2. Validate active service
  SELECT * INTO v_service
  FROM public.services
  WHERE id = p_service_id AND is_active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Service not found or inactive';
  END IF;

  -- 3. Validate active staff member
  IF NOT EXISTS (SELECT 1 FROM public.staff_members WHERE id = p_staff_id AND is_active = TRUE) THEN
    RAISE EXCEPTION 'Selected artist is not available';
  END IF;

  v_end_at := p_start_at + make_interval(mins => v_service.duration_minutes);
  v_buffer_end_at := v_end_at + make_interval(mins => v_service.buffer_minutes);

  -- 4. Reject if overlapping staff_time_off
  IF EXISTS (
    SELECT 1 FROM public.staff_time_off
    WHERE staff_id = p_staff_id
      AND tstzrange(start_at, end_at, '[)') && tstzrange(p_start_at, v_buffer_end_at, '[)')
  ) THEN
    RAISE EXCEPTION 'Selected time overlaps artist time off';
  END IF;

  -- 5. Insert hold; btree_gist exclusion constraint atomically rejects concurrent overlaps (SQLSTATE 23P01)
  INSERT INTO public.appointments (
    booking_number,
    user_id,
    service_id,
    staff_id,
    start_at,
    end_at,
    buffer_end_at,
    status,
    payment_status,
    hold_expires_at,
    currency,
    total_paise,
    advance_paid_paise,
    balance_due_paise,
    customer_notes
  ) VALUES (
    p_booking_number,
    p_user_id,
    p_service_id,
    p_staff_id,
    p_start_at,
    v_end_at,
    v_buffer_end_at,
    'pending_payment',
    'pending',
    NOW() + make_interval(mins => GREATEST(5, LEAST(p_hold_minutes, 15))),
    v_service.currency,
    v_service.price_paise,
    0,
    v_service.price_paise,
    p_customer_notes
  ) RETURNING * INTO v_created;

  RETURN v_created;
END;
$$;

REVOKE ALL ON FUNCTION public.create_appointment_hold(TEXT, UUID, UUID, UUID, TIMESTAMPTZ, TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_appointment_hold(TEXT, UUID, UUID, UUID, TIMESTAMPTZ, TEXT, INT) TO service_role;
