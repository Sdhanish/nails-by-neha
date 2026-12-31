-- ==============================================================================
-- NAILS & LASHES BY NEHA — IDEMPOTENT BOOKING TEST DATA SEED
-- dhanish — 31-12-2026
--
-- IMPORTANT:
--   - Requires Migration 0010 (staff_services & studio_holidays) to be deployed first.
--   - Clearly identifies every test record with deterministic UUIDs (prefix 99000000-...)
--     and 'test-' slugs / '[TEST]' names.
--   - Safe to run repeatedly (ON CONFLICT DO NOTHING). Never overwrites real business data.
--   - Does NOT invent auth.users IDs (staff_members.user_id is left NULL).
--   - Companion cleanup script: supabase/seeds/booking_test_data_cleanup.sql
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. TEST SERVICES (6 Realistic Nail & Lash Services, INR in integer paise)
-- ------------------------------------------------------------------------------
INSERT INTO public.services (
  id, name, slug, category, short_description, description,
  duration_minutes, buffer_minutes, price_paise, advance_paise, currency, is_active, display_order
) VALUES
  (
    '99000000-0001-4000-8000-000000000001',
    '[TEST] Classic Manicure',
    'test-classic-manicure',
    'manicure',
    'Cuticle care, shaping, buffing & nourishing hand massage.',
    'Complete studio classic manicure with gentle cuticle grooming, nail shaping, and hydrating elixir finish.',
    45, 15, 79900, 0, 'INR', TRUE, 101
  ),
  (
    '99000000-0001-4000-8000-000000000002',
    '[TEST] Gel Polish',
    'test-gel-polish',
    'manicure',
    'High-gloss chip-resistant UV gel manicure.',
    'Long-wear salon gel polish application with precision cuticle prep and high-shine top coat.',
    45, 15, 119900, 29900, 'INR', TRUE, 102
  ),
  (
    '99000000-0001-4000-8000-000000000003',
    '[TEST] Nail Extensions',
    'test-nail-extensions',
    'nail_extensions',
    'Soft-gel or sculpted builder extensions in your preferred shape.',
    'Custom-fitted soft-gel or builder nail extensions with balanced apex structure and glossy finish.',
    90, 15, 249900, 50000, 'INR', TRUE, 103
  ),
  (
    '99000000-0001-4000-8000-000000000004',
    '[TEST] Custom Nail Art',
    'test-custom-nail-art',
    'nail_art',
    'Bespoke chrome, French, cat-eye, or hand-painted designs.',
    'Editorial custom nail art session tailored to your inspiration palette, charms, or bridal theme.',
    75, 15, 199900, 50000, 'INR', TRUE, 104
  ),
  (
    '99000000-0001-4000-8000-000000000005',
    '[TEST] Lash Extensions',
    'test-lash-extensions',
    'lash_extensions',
    'Lightweight classic or wispy hybrid lash extension set.',
    'Individually isolated silk lash extensions customized to your eye shape for effortless fullness.',
    90, 15, 279900, 50000, 'INR', TRUE, 105
  ),
  (
    '99000000-0001-4000-8000-000000000006',
    '[TEST] Lash Lift',
    'test-lash-lift',
    'lash_lift',
    'Keratin-infused natural lash lift and tint.',
    'Gentle keratin lash lift that curls and defines natural lashes for 6-8 weeks.',
    60, 15, 169900, 39900, 'INR', TRUE, 106
  )
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 2. TEST STAFF MEMBERS (Separate Nail & Lash Artists; user_id = NULL)
-- ------------------------------------------------------------------------------
INSERT INTO public.staff_members (
  id, user_id, display_name, specialty, bio, is_active
) VALUES
  (
    '99000000-0002-4000-8000-000000000001',
    NULL,
    '[TEST] Riya — Senior Nail Artist',
    'Nail Extensions, Gel & Custom Nail Art',
    'Test artist profile specializing exclusively in manicure, gel polish, extensions, and bespoke nail art.',
    TRUE
  ),
  (
    '99000000-0002-4000-8000-000000000002',
    NULL,
    '[TEST] Kavya — Senior Lash Specialist',
    'Lash Extensions & Keratin Lash Lift',
    'Test artist profile specializing exclusively in lash extensions and lash lift treatments.',
    TRUE
  )
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 3. STAFF-TO-SERVICE ASSIGNMENTS (Nail -> Riya, Lash -> Kavya)
-- ------------------------------------------------------------------------------
INSERT INTO public.staff_services (staff_id, service_id) VALUES
  -- Riya (Nail Artist) -> Nail Services
  ('99000000-0002-4000-8000-000000000001', '99000000-0001-4000-8000-000000000001'),
  ('99000000-0002-4000-8000-000000000001', '99000000-0001-4000-8000-000000000002'),
  ('99000000-0002-4000-8000-000000000001', '99000000-0001-4000-8000-000000000003'),
  ('99000000-0002-4000-8000-000000000001', '99000000-0001-4000-8000-000000000004'),
  -- Kavya (Lash Specialist) -> Lash Services
  ('99000000-0002-4000-8000-000000000002', '99000000-0001-4000-8000-000000000005'),
  ('99000000-0002-4000-8000-000000000002', '99000000-0001-4000-8000-000000000006')
ON CONFLICT (staff_id, service_id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 4. WEEKLY SCHEDULES (Asia/Kolkata wall-clock hours: Mon-Sat 10:00-19:00, Sun OFF)
-- ------------------------------------------------------------------------------
INSERT INTO public.staff_schedules (staff_id, day_of_week, start_time, end_time, is_working)
SELECT s.staff_id, d.dow, '10:00'::TIME, '19:00'::TIME, (d.dow <> 0)
FROM (VALUES
  ('99000000-0002-4000-8000-000000000001'::UUID),
  ('99000000-0002-4000-8000-000000000002'::UUID)
) AS s(staff_id)
CROSS JOIN (VALUES (0), (1), (2), (3), (4), (5), (6)) AS d(dow)
ON CONFLICT (staff_id, day_of_week) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 5. AVAILABILITY SCENARIOS (Break/Time-Off, Partial Closure, Full-Day Holiday)
-- Anchored relative to CURRENT_DATE in Asia/Kolkata (+7..+9 days)
-- ------------------------------------------------------------------------------
-- Riya afternoon break (14:00 - 15:00 IST) on +7 days
INSERT INTO public.staff_time_off (id, staff_id, start_at, end_at, reason)
VALUES (
  '99000000-0003-4000-8000-000000000001',
  '99000000-0002-4000-8000-000000000001',
  ((((NOW() AT TIME ZONE 'Asia/Kolkata')::DATE + 7)::TEXT || ' 14:00:00')::TIMESTAMP AT TIME ZONE 'Asia/Kolkata'),
  ((((NOW() AT TIME ZONE 'Asia/Kolkata')::DATE + 7)::TEXT || ' 15:00:00')::TIMESTAMP AT TIME ZONE 'Asia/Kolkata'),
  '[TEST] Artist Lunch Break'
)
ON CONFLICT (id) DO NOTHING;

-- Partial-day studio closure (12:00 - 14:00 IST) on +8 days
INSERT INTO public.studio_holidays (id, holiday_date, name, is_full_day, start_time, end_time)
VALUES (
  '99000000-0004-4000-8000-000000000001',
  ((NOW() AT TIME ZONE 'Asia/Kolkata')::DATE + 8),
  '[TEST] Studio Team Training (Partial Closure)',
  FALSE,
  '12:00'::TIME,
  '14:00'::TIME
)
ON CONFLICT (holiday_date) DO NOTHING;

-- Full-day studio holiday on +9 days
INSERT INTO public.studio_holidays (id, holiday_date, name, is_full_day, start_time, end_time)
VALUES (
  '99000000-0004-4000-8000-000000000002',
  ((NOW() AT TIME ZONE 'Asia/Kolkata')::DATE + 9),
  '[TEST] Studio Maintenance Holiday',
  TRUE,
  NULL,
  NULL
)
ON CONFLICT (holiday_date) DO NOTHING;

COMMIT;
