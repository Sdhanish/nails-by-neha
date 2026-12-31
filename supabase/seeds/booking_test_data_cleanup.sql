-- ==============================================================================
-- NAILS & LASHES BY NEHA — BOOKING TEST DATA CLEANUP
-- dhanish — 31-12-2026
--
-- Safely removes ONLY records created by booking_test_data_seed.sql (and any
-- test appointments referencing those deterministic test service/staff UUIDs).
-- Never touches real business services, staff, customers, or bookings.
-- ==============================================================================

BEGIN;

-- 1. Remove any test appointments tied to test services or test staff
DELETE FROM public.appointments
WHERE service_id IN (
    '99000000-0001-4000-8000-000000000001',
    '99000000-0001-4000-8000-000000000002',
    '99000000-0001-4000-8000-000000000003',
    '99000000-0001-4000-8000-000000000004',
    '99000000-0001-4000-8000-000000000005',
    '99000000-0001-4000-8000-000000000006'
  )
  OR staff_id IN (
    '99000000-0002-4000-8000-000000000001',
    '99000000-0002-4000-8000-000000000002'
  )
  OR booking_number LIKE 'TEST-BKG-%';

-- 2. Remove test staff time-off
DELETE FROM public.staff_time_off
WHERE id IN ('99000000-0003-4000-8000-000000000001')
   OR staff_id IN (
     '99000000-0002-4000-8000-000000000001',
     '99000000-0002-4000-8000-000000000002'
   );

-- 3. Remove test studio holidays
DELETE FROM public.studio_holidays
WHERE id IN (
  '99000000-0004-4000-8000-000000000001',
  '99000000-0004-4000-8000-000000000002'
);

-- 4. Remove test staff schedules & service assignments
DELETE FROM public.staff_schedules
WHERE staff_id IN (
  '99000000-0002-4000-8000-000000000001',
  '99000000-0002-4000-8000-000000000002'
);

DELETE FROM public.staff_services
WHERE staff_id IN (
  '99000000-0002-4000-8000-000000000001',
  '99000000-0002-4000-8000-000000000002'
);

-- 5. Remove test staff members & test services
DELETE FROM public.staff_members
WHERE id IN (
  '99000000-0002-4000-8000-000000000001',
  '99000000-0002-4000-8000-000000000002'
);

DELETE FROM public.services
WHERE id IN (
  '99000000-0001-4000-8000-000000000001',
  '99000000-0001-4000-8000-000000000002',
  '99000000-0001-4000-8000-000000000003',
  '99000000-0001-4000-8000-000000000004',
  '99000000-0001-4000-8000-000000000005',
  '99000000-0001-4000-8000-000000000006'
);

COMMIT;
