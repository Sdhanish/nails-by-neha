-- ==============================================================================
-- NAILS & LASHES BY NEHA — MIGRATION 0010
-- dhanish — 31-12-2026: Appointment booking database foundation & hardening:
--   1. public.staff_services (staff-to-service qualification join table)
--   2. public.studio_holidays (full-day & partial-day studio closures)
--   3. public.appointments hardening (admin internal_notes + durable idempotency_key)
--   4. Hardened public.create_appointment_hold(...) with explicit Asia/Kolkata
--      working-hours, lead-time, staff_services, studio_holidays & idempotency checks
--   5. Atomic public.reschedule_appointment_atomic(...) RPC
--
-- Additive & backward-compatible. Preserves all existing tables, constraints,
-- RLS policies, RBAC permissions, and Razorpay payment/order infrastructure.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. TABLE: public.staff_services (Staff-to-service assignments)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_services (
  staff_id UUID NOT NULL REFERENCES public.staff_members(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (staff_id, service_id)
);

CREATE INDEX IF NOT EXISTS idx_staff_services_service
  ON public.staff_services(service_id, staff_id);

ALTER TABLE public.staff_services ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public view staff service assignments" ON public.staff_services;
CREATE POLICY "Public view staff service assignments"
  ON public.staff_services
  FOR SELECT
  TO public
  USING (TRUE);

DROP POLICY IF EXISTS "Authorized admins manage staff service assignments" ON public.staff_services;
CREATE POLICY "Authorized admins manage staff service assignments"
  ON public.staff_services
  FOR ALL
  TO authenticated
  USING (public.is_admin() OR public.has_permission('manage_services'))
  WITH CHECK (public.is_admin() OR public.has_permission('manage_services'));

REVOKE ALL PRIVILEGES ON TABLE public.staff_services FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.staff_services TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.staff_services TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.staff_services TO service_role;

-- ------------------------------------------------------------------------------
-- 2. TABLE: public.studio_holidays (Full-day & partial-day studio closures)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.studio_holidays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  holiday_date DATE NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK (LENGTH(TRIM(name)) >= 2),
  is_full_day BOOLEAN NOT NULL DEFAULT TRUE,
  start_time TIME,
  end_time TIME,
  created_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_studio_holidays_time_window CHECK (
    (is_full_day = TRUE AND start_time IS NULL AND end_time IS NULL)
    OR (is_full_day = FALSE AND start_time IS NOT NULL AND end_time IS NOT NULL AND end_time > start_time)
  )
);

CREATE INDEX IF NOT EXISTS idx_studio_holidays_date
  ON public.studio_holidays(holiday_date);

DROP TRIGGER IF EXISTS trg_studio_holidays_updated_at ON public.studio_holidays;
CREATE TRIGGER trg_studio_holidays_updated_at
  BEFORE UPDATE ON public.studio_holidays
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.studio_holidays ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authorized staff manage studio holidays" ON public.studio_holidays;
CREATE POLICY "Authorized staff manage studio holidays"
  ON public.studio_holidays
  FOR ALL
  TO authenticated
  USING (public.is_admin() OR public.has_permission('manage_staff_schedules'))
  WITH CHECK (public.is_admin() OR public.has_permission('manage_staff_schedules'));

-- Zero direct anon access to internal studio calendar; availability API reads via service_role
REVOKE ALL PRIVILEGES ON TABLE public.studio_holidays FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.studio_holidays TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.studio_holidays TO service_role;

-- ------------------------------------------------------------------------------
-- 3. HARDEN public.appointments (Admin internal_notes + durable idempotency_key)
-- ------------------------------------------------------------------------------
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS internal_notes TEXT,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_appointments_user_idempotency_key
  ON public.appointments(user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- ------------------------------------------------------------------------------
-- 4. HARDENED public.create_appointment_hold(...) (Asia/Kolkata + full validation)
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.create_appointment_hold(TEXT, UUID, UUID, UUID, TIMESTAMPTZ, TEXT, INT);

CREATE OR REPLACE FUNCTION public.create_appointment_hold(
  p_booking_number TEXT,
  p_user_id UUID,
  p_service_id UUID,
  p_staff_id UUID,
  p_start_at TIMESTAMPTZ,
  p_customer_notes TEXT DEFAULT NULL,
  p_hold_minutes INT DEFAULT 10,
  p_idempotency_key TEXT DEFAULT NULL,
  p_lead_time_minutes INT DEFAULT 30
)
RETURNS public.appointments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_existing public.appointments%ROWTYPE;
  v_service public.services%ROWTYPE;
  v_schedule public.staff_schedules%ROWTYPE;
  v_holiday public.studio_holidays%ROWTYPE;
  v_end_at TIMESTAMPTZ;
  v_buffer_end_at TIMESTAMPTZ;
  v_ist_start TIMESTAMP;
  v_ist_end TIMESTAMP;
  v_dow SMALLINT;
  v_created public.appointments%ROWTYPE;
BEGIN
  -- 1. Expire stale holds first (safe under concurrency via SKIP LOCKED)
  PERFORM public.expire_stale_booking_holds();

  -- 2. Durable customer-scoped idempotency check
  IF p_idempotency_key IS NOT NULL AND LENGTH(TRIM(p_idempotency_key)) > 0 THEN
    PERFORM pg_advisory_xact_lock(hashtext(p_user_id::TEXT || ':appt:' || TRIM(p_idempotency_key)));

    SELECT * INTO v_existing
    FROM public.appointments
    WHERE user_id = p_user_id
      AND idempotency_key = TRIM(p_idempotency_key);

    IF FOUND THEN
      RETURN v_existing;
    END IF;
  END IF;

  -- 3. Reject past appointments or slots violating minimum booking lead time
  IF p_start_at IS NULL OR p_start_at <= NOW() + make_interval(mins => GREATEST(0, COALESCE(p_lead_time_minutes, 30))) THEN
    RAISE EXCEPTION 'APPOINTMENT_IN_PAST_OR_TOO_SOON';
  END IF;

  -- 4. Validate active service
  SELECT * INTO v_service
  FROM public.services
  WHERE id = p_service_id AND is_active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SERVICE_UNAVAILABLE';
  END IF;

  -- 5. Validate active staff member
  IF NOT EXISTS (SELECT 1 FROM public.staff_members WHERE id = p_staff_id AND is_active = TRUE) THEN
    RAISE EXCEPTION 'STAFF_UNAVAILABLE';
  END IF;

  -- 6. Validate staff is assigned to the selected service
  IF NOT EXISTS (
    SELECT 1 FROM public.staff_services
    WHERE staff_id = p_staff_id AND service_id = p_service_id
  ) THEN
    RAISE EXCEPTION 'STAFF_NOT_ASSIGNED_TO_SERVICE';
  END IF;

  v_end_at := p_start_at + make_interval(mins => v_service.duration_minutes);
  v_buffer_end_at := v_end_at + make_interval(mins => v_service.buffer_minutes);

  -- 7. Enforce staff working hours explicitly in Asia/Kolkata (IST)
  v_ist_start := p_start_at AT TIME ZONE 'Asia/Kolkata';
  v_ist_end := v_end_at AT TIME ZONE 'Asia/Kolkata';

  -- Appointments must start and finish on the same IST business day
  IF v_ist_start::DATE <> v_ist_end::DATE THEN
    RAISE EXCEPTION 'APPOINTMENT_OUTSIDE_WORKING_HOURS';
  END IF;

  v_dow := EXTRACT(DOW FROM v_ist_start)::SMALLINT;

  SELECT * INTO v_schedule
  FROM public.staff_schedules
  WHERE staff_id = p_staff_id
    AND day_of_week = v_dow
    AND is_working = TRUE;

  IF NOT FOUND OR v_ist_start::TIME < v_schedule.start_time OR v_ist_end::TIME > v_schedule.end_time THEN
    RAISE EXCEPTION 'APPOINTMENT_OUTSIDE_WORKING_HOURS';
  END IF;

  -- 8. Reject studio-wide full-day or partial-day holiday closures (IST date & time)
  SELECT * INTO v_holiday
  FROM public.studio_holidays
  WHERE holiday_date = v_ist_start::DATE;

  IF FOUND THEN
    IF v_holiday.is_full_day = TRUE THEN
      RAISE EXCEPTION 'STUDIO_HOLIDAY_CLOSURE:%', v_holiday.name;
    ELSIF v_ist_start::TIME < v_holiday.end_time AND v_ist_end::TIME > v_holiday.start_time THEN
      RAISE EXCEPTION 'STUDIO_PARTIAL_CLOSURE:%', v_holiday.name;
    END IF;
  END IF;

  -- 9. Reject staff time-off conflicts (including service buffer)
  IF EXISTS (
    SELECT 1 FROM public.staff_time_off
    WHERE staff_id = p_staff_id
      AND tstzrange(start_at, end_at, '[)') && tstzrange(p_start_at, v_buffer_end_at, '[)')
  ) THEN
    RAISE EXCEPTION 'STAFF_TIME_OFF_CONFLICT';
  END IF;

  -- 10. Insert hold; btree_gist exclusion constraint (no_overlapping_active_appointments)
  -- atomically rejects any concurrent overlapping booking for this staff member (SQLSTATE 23P01)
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
    customer_notes,
    idempotency_key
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
    NOW() + make_interval(mins => GREATEST(5, LEAST(COALESCE(p_hold_minutes, 10), 15))),
    v_service.currency,
    v_service.price_paise,
    0,
    v_service.price_paise,
    p_customer_notes,
    NULLIF(TRIM(COALESCE(p_idempotency_key, '')), '')
  ) RETURNING * INTO v_created;

  RETURN v_created;
END;
$$;

REVOKE ALL ON FUNCTION public.create_appointment_hold(TEXT, UUID, UUID, UUID, TIMESTAMPTZ, TEXT, INT, TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_appointment_hold(TEXT, UUID, UUID, UUID, TIMESTAMPTZ, TEXT, INT, TEXT, INT) TO service_role;

-- ------------------------------------------------------------------------------
-- 5. ATOMIC RESCHEDULING RPC: public.reschedule_appointment_atomic(...)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reschedule_appointment_atomic(
  p_appointment_id UUID,
  p_new_booking_number TEXT,
  p_new_staff_id UUID,
  p_new_start_at TIMESTAMPTZ,
  p_reason TEXT DEFAULT 'Rescheduled',
  p_lead_time_minutes INT DEFAULT 30
)
RETURNS public.appointments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_old public.appointments%ROWTYPE;
  v_service public.services%ROWTYPE;
  v_schedule public.staff_schedules%ROWTYPE;
  v_holiday public.studio_holidays%ROWTYPE;
  v_end_at TIMESTAMPTZ;
  v_buffer_end_at TIMESTAMPTZ;
  v_ist_start TIMESTAMP;
  v_ist_end TIMESTAMP;
  v_dow SMALLINT;
  v_replacement public.appointments%ROWTYPE;
BEGIN
  -- 1. Expire stale holds first
  PERFORM public.expire_stale_booking_holds();

  -- 2. Lock original appointment row
  SELECT * INTO v_old
  FROM public.appointments
  WHERE id = p_appointment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'APPOINTMENT_NOT_FOUND';
  END IF;

  IF v_old.status NOT IN ('pending_payment', 'confirmed') THEN
    RAISE EXCEPTION 'APPOINTMENT_NOT_RESCHEDULABLE';
  END IF;

  -- 3. Reject past slots or insufficient lead time
  IF p_new_start_at IS NULL OR p_new_start_at <= NOW() + make_interval(mins => GREATEST(0, COALESCE(p_lead_time_minutes, 30))) THEN
    RAISE EXCEPTION 'APPOINTMENT_IN_PAST_OR_TOO_SOON';
  END IF;

  -- 4. Validate active service, active staff, and staff_services assignment
  SELECT * INTO v_service
  FROM public.services
  WHERE id = v_old.service_id AND is_active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SERVICE_UNAVAILABLE';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.staff_members WHERE id = p_new_staff_id AND is_active = TRUE) THEN
    RAISE EXCEPTION 'STAFF_UNAVAILABLE';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.staff_services
    WHERE staff_id = p_new_staff_id AND service_id = v_old.service_id
  ) THEN
    RAISE EXCEPTION 'STAFF_NOT_ASSIGNED_TO_SERVICE';
  END IF;

  v_end_at := p_new_start_at + make_interval(mins => v_service.duration_minutes);
  v_buffer_end_at := v_end_at + make_interval(mins => v_service.buffer_minutes);

  -- 5. Enforce staff working hours in Asia/Kolkata
  v_ist_start := p_new_start_at AT TIME ZONE 'Asia/Kolkata';
  v_ist_end := v_end_at AT TIME ZONE 'Asia/Kolkata';

  IF v_ist_start::DATE <> v_ist_end::DATE THEN
    RAISE EXCEPTION 'APPOINTMENT_OUTSIDE_WORKING_HOURS';
  END IF;

  v_dow := EXTRACT(DOW FROM v_ist_start)::SMALLINT;

  SELECT * INTO v_schedule
  FROM public.staff_schedules
  WHERE staff_id = p_new_staff_id
    AND day_of_week = v_dow
    AND is_working = TRUE;

  IF NOT FOUND OR v_ist_start::TIME < v_schedule.start_time OR v_ist_end::TIME > v_schedule.end_time THEN
    RAISE EXCEPTION 'APPOINTMENT_OUTSIDE_WORKING_HOURS';
  END IF;

  -- 6. Reject studio holiday / partial closure conflicts
  SELECT * INTO v_holiday
  FROM public.studio_holidays
  WHERE holiday_date = v_ist_start::DATE;

  IF FOUND THEN
    IF v_holiday.is_full_day = TRUE THEN
      RAISE EXCEPTION 'STUDIO_HOLIDAY_CLOSURE:%', v_holiday.name;
    ELSIF v_ist_start::TIME < v_holiday.end_time AND v_ist_end::TIME > v_holiday.start_time THEN
      RAISE EXCEPTION 'STUDIO_PARTIAL_CLOSURE:%', v_holiday.name;
    END IF;
  END IF;

  -- 7. Reject staff time-off conflicts
  IF EXISTS (
    SELECT 1 FROM public.staff_time_off
    WHERE staff_id = p_new_staff_id
      AND tstzrange(start_at, end_at, '[)') && tstzrange(p_new_start_at, v_buffer_end_at, '[)')
  ) THEN
    RAISE EXCEPTION 'STAFF_TIME_OFF_CONFLICT';
  END IF;

  -- 8. Atomically mark old appointment 'rescheduled' and insert replacement.
  -- If the replacement INSERT fails (e.g., exclusion constraint 23P01), PostgreSQL
  -- rolls back the entire transaction so the original appointment is preserved intact.
  UPDATE public.appointments
  SET status = 'rescheduled',
      cancellation_reason = COALESCE(NULLIF(TRIM(p_reason), ''), 'Rescheduled'),
      updated_at = NOW()
  WHERE id = v_old.id;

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
    customer_notes,
    internal_notes,
    rescheduled_from_id,
    confirmed_at
  ) VALUES (
    p_new_booking_number,
    v_old.user_id,
    v_old.service_id,
    p_new_staff_id,
    p_new_start_at,
    v_end_at,
    v_buffer_end_at,
    v_old.status,
    v_old.payment_status,
    v_old.hold_expires_at,
    v_old.currency,
    v_old.total_paise,
    v_old.advance_paid_paise,
    v_old.balance_due_paise,
    v_old.customer_notes,
    v_old.internal_notes,
    v_old.id,
    v_old.confirmed_at
  ) RETURNING * INTO v_replacement;

  RETURN v_replacement;
END;
$$;

REVOKE ALL ON FUNCTION public.reschedule_appointment_atomic(UUID, TEXT, UUID, TIMESTAMPTZ, TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reschedule_appointment_atomic(UUID, TEXT, UUID, TIMESTAMPTZ, TEXT, INT) TO service_role;
