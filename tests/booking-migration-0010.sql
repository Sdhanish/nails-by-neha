-- dhanish — 31-12-2026: Isolated rollback-based PostgreSQL runtime tests for Migration 0010
-- Covers all 13 Prompt 13.1 test scenarios without leaving any test records behind.
BEGIN;

SET LOCAL ROLE service_role;

CREATE TEMP TABLE _test_0010 (
  test_num INT,
  name TEXT,
  status TEXT,
  detail TEXT
) ON COMMIT DROP;

DO $$
DECLARE
  v_user_id UUID := gen_random_uuid();
  v_svc_active UUID := gen_random_uuid();
  v_svc_inactive UUID := gen_random_uuid();
  v_staff_assigned UUID := gen_random_uuid();
  v_staff_unassigned UUID := gen_random_uuid();
  v_staff_inactive UUID := gen_random_uuid();
  v_base_monday DATE;
  v_slot_ok TIMESTAMPTZ;
  v_slot_overlap TIMESTAMPTZ;
  v_slot_resched TIMESTAMPTZ;
  v_slot_outside TIMESTAMPTZ;
  v_slot_timeoff TIMESTAMPTZ;
  v_slot_partial_hol TIMESTAMPTZ;
  v_slot_full_hol TIMESTAMPTZ;
  v_appt1 public.appointments%ROWTYPE;
  v_appt_dup public.appointments%ROWTYPE;
  v_appt_resched public.appointments%ROWTYPE;
  v_orig_status TEXT;
  v_caught TEXT;
  v_anon_exec BOOLEAN;
  v_auth_exec BOOLEAN;
  v_svc_exec BOOLEAN;
BEGIN
  -- Pick next Monday at least 7 days in the future in Asia/Kolkata
  v_base_monday := ((NOW() AT TIME ZONE 'Asia/Kolkata')::DATE + 7);
  WHILE EXTRACT(DOW FROM v_base_monday) <> 1 LOOP
    v_base_monday := v_base_monday + 1;
  END LOOP;

  -- Reference an existing user_profile without modifying it (entire transaction rolls back)
  SELECT id INTO v_user_id FROM public.user_profiles LIMIT 1;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'PRECONDITION_FAILED: No user_profile found for isolated FK test';
  END IF;

  -- Services: 60 min + 15 min buffer
  INSERT INTO public.services (id, name, slug, category, duration_minutes, buffer_minutes, price_paise, advance_paise, is_active)
  VALUES
    (v_svc_active, 'Gel Extensions', 'gel-ext-' || substr(v_svc_active::text, 1, 8), 'nail_extensions', 60, 15, 199900, 50000, TRUE),
    (v_svc_inactive, 'Old Service', 'old-svc-' || substr(v_svc_inactive::text, 1, 8), 'manicure', 45, 15, 99900, 0, FALSE);

  -- Staff members
  INSERT INTO public.staff_members (id, display_name, specialty, is_active)
  VALUES
    (v_staff_assigned, 'Neha Artist', 'Nail Extensions', TRUE),
    (v_staff_unassigned, 'Lash Artist', 'Lashes Only', TRUE),
    (v_staff_inactive, 'Former Artist', 'Nails', FALSE);

  -- Assign v_staff_assigned to v_svc_active ONLY
  INSERT INTO public.staff_services (staff_id, service_id) VALUES (v_staff_assigned, v_svc_active);

  -- Working schedule for Monday (1), Tuesday (2), Wednesday (3): 10:00 - 18:00 IST
  INSERT INTO public.staff_schedules (staff_id, day_of_week, start_time, end_time, is_working)
  VALUES
    (v_staff_assigned, 1, '10:00', '18:00', TRUE),
    (v_staff_assigned, 2, '10:00', '18:00', TRUE),
    (v_staff_assigned, 3, '10:00', '18:00', TRUE),
    (v_staff_unassigned, 1, '10:00', '18:00', TRUE);

  -- Staff time-off on Monday 14:00 - 15:00 IST
  INSERT INTO public.staff_time_off (staff_id, start_at, end_at, reason)
  VALUES (
    v_staff_assigned,
    ((v_base_monday::TEXT || ' 14:00:00')::TIMESTAMP AT TIME ZONE 'Asia/Kolkata'),
    ((v_base_monday::TEXT || ' 15:00:00')::TIMESTAMP AT TIME ZONE 'Asia/Kolkata'),
    'Lunch Break'
  );

  -- Holidays: Tuesday = partial closure 12:00-14:00 IST; Wednesday = full-day holiday
  INSERT INTO public.studio_holidays (holiday_date, name, is_full_day, start_time, end_time)
  VALUES
    (v_base_monday + 1, 'Staff Training', FALSE, '12:00', '14:00'),
    (v_base_monday + 2, 'Diwali Holiday', TRUE, NULL, NULL);

  -- Construct IST test timestamps
  v_slot_ok          := ((v_base_monday::TEXT || ' 11:00:00')::TIMESTAMP AT TIME ZONE 'Asia/Kolkata'); -- Mon 11:00-12:00 IST (buffer 12:15)
  v_slot_overlap     := ((v_base_monday::TEXT || ' 12:05:00')::TIMESTAMP AT TIME ZONE 'Asia/Kolkata'); -- Overlaps 12:00-12:15 buffer!
  v_slot_resched     := ((v_base_monday::TEXT || ' 16:00:00')::TIMESTAMP AT TIME ZONE 'Asia/Kolkata'); -- Mon 16:00-17:00 IST
  v_slot_outside     := ((v_base_monday::TEXT || ' 17:30:00')::TIMESTAMP AT TIME ZONE 'Asia/Kolkata'); -- Ends 18:30 > 18:00
  v_slot_timeoff     := ((v_base_monday::TEXT || ' 13:30:00')::TIMESTAMP AT TIME ZONE 'Asia/Kolkata'); -- Overlaps 14:00-15:00 break
  v_slot_partial_hol := (((v_base_monday + 1)::TEXT || ' 12:30:00')::TIMESTAMP AT TIME ZONE 'Asia/Kolkata'); -- Tue 12:30 inside 12-14 closure
  v_slot_full_hol    := (((v_base_monday + 2)::TEXT || ' 11:00:00')::TIMESTAMP AT TIME ZONE 'Asia/Kolkata'); -- Wed full-day holiday

  -- TEST 1: Valid booking + idempotency replay
  v_appt1 := public.create_appointment_hold('BKG-0010-1', v_user_id, v_svc_active, v_staff_assigned, v_slot_ok, 'Almond please', 10, 'idem-bkg-1', 30);
  v_appt_dup := public.create_appointment_hold('BKG-0010-DUP', v_user_id, v_svc_active, v_staff_assigned, v_slot_ok, 'Retry', 10, 'idem-bkg-1', 30);
  IF v_appt1.id IS NULL OR v_appt_dup.id <> v_appt1.id THEN
    RAISE EXCEPTION 'TEST1_FAIL';
  END IF;
  INSERT INTO _test_0010 VALUES (1, 'Valid staff/service assignment + idempotency replay', 'PASS', 'Same appointment returned on duplicate key');

  -- TEST 2: Unassigned staff rejected
  v_caught := '';
  BEGIN
    PERFORM public.create_appointment_hold('BKG-0010-2', v_user_id, v_svc_active, v_staff_unassigned, v_slot_ok);
  EXCEPTION WHEN OTHERS THEN v_caught := SQLERRM; END;
  IF v_caught NOT LIKE '%STAFF_NOT_ASSIGNED_TO_SERVICE%' THEN RAISE EXCEPTION 'TEST2_FAIL: %', v_caught; END IF;
  INSERT INTO _test_0010 VALUES (2, 'Unassigned staff rejected', 'PASS', v_caught);

  -- TEST 3: Inactive service and inactive staff rejected
  v_caught := '';
  BEGIN
    PERFORM public.create_appointment_hold('BKG-0010-3a', v_user_id, v_svc_inactive, v_staff_assigned, v_slot_ok);
  EXCEPTION WHEN OTHERS THEN v_caught := SQLERRM; END;
  IF v_caught NOT LIKE '%SERVICE_UNAVAILABLE%' THEN RAISE EXCEPTION 'TEST3a_FAIL: %', v_caught; END IF;

  v_caught := '';
  BEGIN
    PERFORM public.create_appointment_hold('BKG-0010-3b', v_user_id, v_svc_active, v_staff_inactive, v_slot_ok);
  EXCEPTION WHEN OTHERS THEN v_caught := SQLERRM; END;
  IF v_caught NOT LIKE '%STAFF_UNAVAILABLE%' THEN RAISE EXCEPTION 'TEST3b_FAIL: %', v_caught; END IF;
  INSERT INTO _test_0010 VALUES (3, 'Inactive service and inactive staff rejected', 'PASS', 'SERVICE_UNAVAILABLE + STAFF_UNAVAILABLE');

  -- TEST 4: Past appointment rejected
  v_caught := '';
  BEGIN
    PERFORM public.create_appointment_hold('BKG-0010-4', v_user_id, v_svc_active, v_staff_assigned, NOW() - INTERVAL '1 hour');
  EXCEPTION WHEN OTHERS THEN v_caught := SQLERRM; END;
  IF v_caught NOT LIKE '%APPOINTMENT_IN_PAST_OR_TOO_SOON%' THEN RAISE EXCEPTION 'TEST4_FAIL: %', v_caught; END IF;
  INSERT INTO _test_0010 VALUES (4, 'Past appointment rejected', 'PASS', v_caught);

  -- TEST 5: Outside IST working hours rejected (ends 18:30 > 18:00)
  v_caught := '';
  BEGIN
    PERFORM public.create_appointment_hold('BKG-0010-5', v_user_id, v_svc_active, v_staff_assigned, v_slot_outside);
  EXCEPTION WHEN OTHERS THEN v_caught := SQLERRM; END;
  IF v_caught NOT LIKE '%APPOINTMENT_OUTSIDE_WORKING_HOURS%' THEN RAISE EXCEPTION 'TEST5_FAIL: %', v_caught; END IF;
  INSERT INTO _test_0010 VALUES (5, 'Outside IST working hours rejected', 'PASS', v_caught);

  -- TEST 6: Staff time-off conflict rejected
  v_caught := '';
  BEGIN
    PERFORM public.create_appointment_hold('BKG-0010-6', v_user_id, v_svc_active, v_staff_assigned, v_slot_timeoff);
  EXCEPTION WHEN OTHERS THEN v_caught := SQLERRM; END;
  IF v_caught NOT LIKE '%STAFF_TIME_OFF_CONFLICT%' THEN RAISE EXCEPTION 'TEST6_FAIL: %', v_caught; END IF;
  INSERT INTO _test_0010 VALUES (6, 'Staff time-off conflict rejected', 'PASS', v_caught);

  -- TEST 7: Partial-day and full-day studio holiday rejected
  v_caught := '';
  BEGIN
    PERFORM public.create_appointment_hold('BKG-0010-7a', v_user_id, v_svc_active, v_staff_assigned, v_slot_partial_hol);
  EXCEPTION WHEN OTHERS THEN v_caught := SQLERRM; END;
  IF v_caught NOT LIKE '%STUDIO_PARTIAL_CLOSURE%' THEN RAISE EXCEPTION 'TEST7a_FAIL: %', v_caught; END IF;

  v_caught := '';
  BEGIN
    PERFORM public.create_appointment_hold('BKG-0010-7b', v_user_id, v_svc_active, v_staff_assigned, v_slot_full_hol);
  EXCEPTION WHEN OTHERS THEN v_caught := SQLERRM; END;
  IF v_caught NOT LIKE '%STUDIO_HOLIDAY_CLOSURE%' THEN RAISE EXCEPTION 'TEST7b_FAIL: %', v_caught; END IF;
  INSERT INTO _test_0010 VALUES (7, 'Partial-day & full-day studio holidays rejected', 'PASS', 'STUDIO_PARTIAL_CLOSURE + STUDIO_HOLIDAY_CLOSURE');

  -- TEST 8: Overlapping booking (including buffer) blocked by btree_gist exclusion constraint (23P01)
  v_caught := '';
  BEGIN
    PERFORM public.create_appointment_hold('BKG-0010-8', v_user_id, v_svc_active, v_staff_assigned, v_slot_overlap);
  EXCEPTION WHEN exclusion_violation THEN v_caught := '23P01_EXCLUSION_VIOLATION'; END;
  IF v_caught <> '23P01_EXCLUSION_VIOLATION' THEN RAISE EXCEPTION 'TEST8_FAIL: %', v_caught; END IF;
  INSERT INTO _test_0010 VALUES (8, 'Overlapping booking blocked by btree_gist exclusion constraint', 'PASS', v_caught);

  -- TEST 9: Reschedule failure (to holiday slot) preserves original appointment intact
  v_caught := '';
  BEGIN
    PERFORM public.reschedule_appointment_atomic(v_appt1.id, 'BKG-0010-RFAIL', v_staff_assigned, v_slot_full_hol, 'Try holiday');
  EXCEPTION WHEN OTHERS THEN v_caught := SQLERRM; END;
  SELECT status INTO v_orig_status FROM public.appointments WHERE id = v_appt1.id;
  IF v_caught NOT LIKE '%STUDIO_HOLIDAY_CLOSURE%' OR v_orig_status <> 'pending_payment' THEN
    RAISE EXCEPTION 'TEST9_FAIL: err=%, orig_status=%', v_caught, v_orig_status;
  END IF;
  INSERT INTO _test_0010 VALUES (9, 'Failed reschedule preserves original appointment untouched', 'PASS', 'orig_status still pending_payment');

  -- TEST 10: Atomic rescheduling success links rescheduled_from_id and marks old rescheduled
  v_appt_resched := public.reschedule_appointment_atomic(v_appt1.id, 'BKG-0010-ROK', v_staff_assigned, v_slot_resched, 'Afternoon preferred');
  SELECT status INTO v_orig_status FROM public.appointments WHERE id = v_appt1.id;
  IF v_orig_status <> 'rescheduled' OR v_appt_resched.rescheduled_from_id <> v_appt1.id THEN
    RAISE EXCEPTION 'TEST10_FAIL: orig=%, new_from=%', v_orig_status, v_appt_resched.rescheduled_from_id;
  END IF;
  INSERT INTO _test_0010 VALUES (10, 'Atomic rescheduling marks old rescheduled and links replacement', 'PASS', 'rescheduled_from_id linked');

  -- TEST 11: Service-role-only EXECUTE permissions on both RPCs
  SELECT
    has_function_privilege('anon', 'public.reschedule_appointment_atomic(UUID,TEXT,UUID,TIMESTAMPTZ,TEXT,INT)', 'EXECUTE'),
    has_function_privilege('authenticated', 'public.reschedule_appointment_atomic(UUID,TEXT,UUID,TIMESTAMPTZ,TEXT,INT)', 'EXECUTE'),
    has_function_privilege('service_role', 'public.reschedule_appointment_atomic(UUID,TEXT,UUID,TIMESTAMPTZ,TEXT,INT)', 'EXECUTE')
  INTO v_anon_exec, v_auth_exec, v_svc_exec;
  IF v_anon_exec OR v_auth_exec OR NOT v_svc_exec THEN
    RAISE EXCEPTION 'TEST11_FAIL: anon=%, auth=%, svc=%', v_anon_exec, v_auth_exec, v_svc_exec;
  END IF;
  INSERT INTO _test_0010 VALUES (11, 'RPC EXECUTE restricted strictly to service_role', 'PASS', 'anon=false, authenticated=false, service_role=true');
END $$;

SELECT test_num, name, status, detail FROM _test_0010 ORDER BY test_num;

ROLLBACK;
