// dhanish — 31-12-2026: Automated SQL contract & security verification tests for Migration 0010 (unapplied)

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'supabase/migrations/202612300010_booking_availability_and_staff_services.sql'
);
const ROLLBACK_TEST_PATH = path.resolve(process.cwd(), 'tests/booking-migration-0010.sql');

const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');
const rollbackSql = fs.readFileSync(ROLLBACK_TEST_PATH, 'utf8');

test('Migration 0010 creates staff_services with composite PK, FK cascade, RLS, and admin/manage_services writes', () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.staff_services/i);
  assert.match(sql, /PRIMARY KEY \(staff_id, service_id\)/i);
  assert.match(sql, /REFERENCES public\.staff_members\(id\) ON DELETE CASCADE/i);
  assert.match(sql, /REFERENCES public\.services\(id\) ON DELETE CASCADE/i);
  assert.match(sql, /ALTER TABLE public\.staff_services ENABLE ROW LEVEL SECURITY/i);
  assert.match(sql, /public\.is_admin\(\) OR public\.has_permission\('manage_services'\)/i);
});

test('Migration 0010 creates studio_holidays with full/partial closure constraint, RLS, and zero anon SELECT', () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.studio_holidays/i);
  assert.match(sql, /holiday_date DATE NOT NULL UNIQUE/i);
  assert.match(sql, /CONSTRAINT chk_studio_holidays_time_window CHECK/i);
  assert.match(sql, /ALTER TABLE public\.studio_holidays ENABLE ROW LEVEL SECURITY/i);
  assert.match(sql, /REVOKE ALL PRIVILEGES ON TABLE public\.studio_holidays FROM PUBLIC, anon, authenticated/i);
  assert.doesNotMatch(sql, /GRANT SELECT ON TABLE public\.studio_holidays TO anon/i);
});

test('Migration 0010 hardens appointments with internal_notes and customer-scoped partial unique idempotency_key', () => {
  assert.match(sql, /ADD COLUMN IF NOT EXISTS internal_notes TEXT/i);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS idempotency_key TEXT/i);
  assert.match(
    sql,
    /CREATE UNIQUE INDEX IF NOT EXISTS uq_appointments_user_idempotency_key\s+ON public\.appointments\(user_id, idempotency_key\)\s+WHERE idempotency_key IS NOT NULL/i
  );
});

test('Hardened create_appointment_hold enforces IST working hours, lead time, staff_services, holidays, time-off, and idempotency', () => {
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.create_appointment_hold/i);
  assert.match(sql, /AT TIME ZONE 'Asia\/Kolkata'/i);
  assert.match(sql, /APPOINTMENT_IN_PAST_OR_TOO_SOON/);
  assert.match(sql, /SERVICE_UNAVAILABLE/);
  assert.match(sql, /STAFF_UNAVAILABLE/);
  assert.match(sql, /STAFF_NOT_ASSIGNED_TO_SERVICE/);
  assert.match(sql, /APPOINTMENT_OUTSIDE_WORKING_HOURS/);
  assert.match(sql, /STUDIO_HOLIDAY_CLOSURE/);
  assert.match(sql, /STUDIO_PARTIAL_CLOSURE/);
  assert.match(sql, /STAFF_TIME_OFF_CONFLICT/);
  assert.match(sql, /pg_advisory_xact_lock/);
});

test('reschedule_appointment_atomic locks old appointment, validates new slot in IST, and links rescheduled_from_id', () => {
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.reschedule_appointment_atomic/i);
  assert.match(sql, /FROM public\.appointments\s+WHERE id = p_appointment_id\s+FOR UPDATE/i);
  assert.match(sql, /APPOINTMENT_NOT_RESCHEDULABLE/);
  assert.match(sql, /SET status = 'rescheduled'/i);
  assert.match(sql, /rescheduled_from_id/i);
});

test('Both RPCs enforce SECURITY DEFINER, safe search_path, and service_role-only EXECUTE', () => {
  const secDefMatches = sql.match(/SECURITY DEFINER\s+SET search_path = public, pg_temp/gi) || [];
  assert.equal(secDefMatches.length, 2);

  assert.match(
    sql,
    /REVOKE ALL ON FUNCTION public\.create_appointment_hold\(TEXT, UUID, UUID, UUID, TIMESTAMPTZ, TEXT, INT, TEXT, INT\) FROM PUBLIC, anon, authenticated/i
  );
  assert.match(
    sql,
    /GRANT EXECUTE ON FUNCTION public\.create_appointment_hold\(TEXT, UUID, UUID, UUID, TIMESTAMPTZ, TEXT, INT, TEXT, INT\) TO service_role/i
  );
  assert.match(
    sql,
    /REVOKE ALL ON FUNCTION public\.reschedule_appointment_atomic\(UUID, TEXT, UUID, TIMESTAMPTZ, TEXT, INT\) FROM PUBLIC, anon, authenticated/i
  );
  assert.match(
    sql,
    /GRANT EXECUTE ON FUNCTION public\.reschedule_appointment_atomic\(UUID, TEXT, UUID, TIMESTAMPTZ, TEXT, INT\) TO service_role/i
  );
});

test('Rollback database test script wraps all 11 scenarios in BEGIN ... ROLLBACK', () => {
  assert.match(rollbackSql, /^--.*\n--.*\nBEGIN;/);
  assert.match(rollbackSql, /ROLLBACK;\s*$/);
  assert.match(rollbackSql, /23P01_EXCLUSION_VIOLATION/);
  assert.match(rollbackSql, /Failed reschedule preserves original appointment untouched/);
});
